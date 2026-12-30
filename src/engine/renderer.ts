import { ensureContrast, hexToRgb, backdropColor, haloPalette } from "../core/color";
import { lineIndexAt } from "../core/sync";
import type { Look, Lyrics } from "../core/types";
import { paramsFor, styleById, type StyleDef } from "./styles";
import { QUAD_VS, FRAG, PART_VS, PART_FS } from "./shaders";
import { clamp, easeInOut, font, text, type Frame, type WordState } from "./util";

export interface Scene {
  look: Look;
  lyrics: Lyrics | null;
  /** Lyric time in seconds. */
  time: number;
  message?: string;
}

export interface RenderOptions { quality: number; gpu: boolean; transition?: "fade" | "zoom" | "slide" }

export class LyricRenderer {
  private gl: WebGL2RenderingContext | null = null;
  private layer: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private main: WebGLProgram | null = null;
  private parts: WebGLProgram | null = null;
  private tex: WebGLTexture | null = null;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private styleId = "";
  private switchedAt = -10;
  private lost = false;

  constructor(private canvas: HTMLCanvasElement, private options: RenderOptions = { quality: 1, gpu: true }) {
    this.gl = options.gpu ? canvas.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false }) : null;
    if (this.gl) {
      this.layer = document.createElement("canvas");
      this.initGl();
      canvas.addEventListener("webglcontextlost", this.onLost);
      canvas.addEventListener("webglcontextrestored", this.onRestored);
    } else this.layer = canvas;
    const ctx = this.layer.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
  }

  private onLost = (e: Event) => { e.preventDefault(); this.lost = true; };
  private onRestored = () => { this.lost = false; this.uniforms.clear(); this.initGl(); };

  setOptions(o: RenderOptions) { this.options = o; }

  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    const gl = this.gl;
    if (gl) { gl.deleteProgram(this.main); gl.deleteProgram(this.parts); gl.deleteTexture(this.tex); }
  }

  private program(vs: string, fs: string) {
    const gl = this.gl!;
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    return p;
  }

  private initGl() {
    const gl = this.gl!;
    this.main = this.program(QUAD_VS, FRAG);
    this.parts = this.program(PART_VS, PART_FS);
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  private u(p: WebGLProgram, name: string) {
    const key = (p === this.main ? "m" : "p") + name;
    if (!this.uniforms.has(key)) this.uniforms.set(key, this.gl!.getUniformLocation(p, name));
    return this.uniforms.get(key)!;
  }

  render(scene: Scene, clock: number) {
    if (this.lost) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.options.quality;
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    for (const c of [this.canvas, this.layer]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }

    const { halo } = scene.look;
    const haloColors = haloPalette(scene.look);
    const backdrop = halo ? haloColors[3] : backdropColor(scene.look);
    if (backdrop) {
      const palette = { ...scene.look.palette, background: backdrop };
      scene = { ...scene, look: { ...scene.look, palette, backgroundOpacity: 1 } };
    }
    const { look } = scene;
    const style = styleById(look.styleId);
    if (style.id !== this.styleId) { this.switchedAt = this.styleId ? clock : -10; this.styleId = style.id; }

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.gl && look.backgroundOpacity > 0) {
      ctx.globalAlpha = look.backgroundOpacity;
      ctx.fillStyle = look.palette.background;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (!this.gl && halo) this.halo2d(haloColors, w, h);
    const k = clamp((clock - this.switchedAt) / Math.max(0.05, look.animation.transition));
    ctx.save();
    if (k < 1) {
      const e = easeInOut(k);
      ctx.globalAlpha = e;
      if (this.options.transition === "zoom") { ctx.translate(w / 2, h / 2); ctx.scale(0.7 + 0.3 * e, 0.7 + 0.3 * e); ctx.translate(-w / 2, -h / 2); }
      if (this.options.transition === "slide") ctx.translate((1 - e) * w * 0.25, 0);
    }
    this.drawText(scene, style, clock, w, h);
    ctx.restore();
    if (!this.gl && look.grain > 0) this.grain2d(look.grain, w, h);
    if (this.gl) this.composite(scene, style, clock, w, h, dpr);
  }

  private halo2d(colors: string[], w: number, h: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(w / 2, h * 0.95);
    ctx.scale(1 / 0.62, 1);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, h * 1.15);
    for (const [stop, i] of [[0, 3], [0.33, 3], [0.5, 2], [0.74, 1], [1, 0]]) g.addColorStop(stop, colors[i]);
    ctx.fillStyle = g;
    ctx.fillRect(-w, -h * 1.2, w * 2, h * 1.5);
    ctx.restore();
  }

  private noise: CanvasPattern | null = null;

  private grain2d(amount: number, w: number, h: number) {
    if (!this.noise) {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 128;
      const t = tile.getContext("2d")!;
      const data = t.createImageData(128, 128);
      for (let i = 0; i < data.data.length; i += 4) {
        data.data[i] = data.data[i + 1] = data.data[i + 2] = Math.random() * 255;
        data.data[i + 3] = 255;
      }
      t.putImageData(data, 0, 0);
      this.noise = this.ctx.createPattern(tile, "repeat");
    }
    this.ctx.save();
    this.ctx.globalCompositeOperation = "source-atop";
    this.ctx.globalAlpha = (amount / 100) * 0.3;
    this.ctx.fillStyle = this.noise!;
    this.ctx.fillRect(0, 0, w, h);
    this.ctx.restore();
  }

  private drawText(scene: Scene, style: StyleDef, clock: number, w: number, h: number) {
    const { lyrics } = scene;
    let look = scene.look;
    const dur = Math.max(0.05, look.animation.transition / look.animation.speed);
    // Entrances start early so a word is already readable when it is sung.
    const t = scene.time + dur * 0.7;
    if (look.typography.minContrast) {
      const p = look.palette;
      const fix = (c: string) => ensureContrast(c, p.background);
      look = { ...look, palette: { ...p, primary: fix(p.primary), secondary: ensureContrast(p.secondary, p.background, 3), highlight: fix(p.highlight) } };
    }
    const unit = (Math.min(w / 1024, h / 576) * look.typography.size) / 100;
    const base = { ctx: this.ctx, w, h, t, clock, look, unit, params: paramsFor(style, look.styleParams[style.id]) };
    let index = lyrics ? lineIndexAt(lyrics.lines, t) : -1;
    const stays = !!style.persistent && !!lyrics?.lines.length;
    if (stays) index = Math.max(0, index);
    const line = lyrics?.lines[index];
    // A line stays up briefly after its end, then the screen clears for instrumentals.
    const next = lyrics?.lines[index + 1];
    const hold = line ? Math.min(next?.start ?? line.end + 2.5, line.end + 2.5) : 0;
    if (!lyrics || !line || (t >= hold && !stays)) {
      const f = base as unknown as Frame;
      if (scene.message) {
        font(f, Math.max(14, 30 * unit));
        text(f, scene.message, w / 2, h / 2, { color: look.palette.secondary });
      } else if (lyrics && next && next.start - t < 3) {
        for (let i = 0; i < Math.ceil(next.start - t); i++) {
          this.ctx.fillStyle = look.palette.secondary;
          this.ctx.fillRect(w / 2 - 36 * unit + i * 30 * unit, h / 2, 12 * unit, 12 * unit);
        }
      }
      return;
    }
    const words: WordState[] = line.words.map((word, i) => ({
      ...word,
      i,
      age: Math.max(0, t - word.start),
      started: t >= word.start,
      active: t >= word.start && t < (line.words[i + 1]?.start ?? word.end + 0.25),
      in: clamp((t - word.start) / dur),
      sung: clamp((t - word.start) / Math.max(0.05, word.end - word.start)),
    }));
    const enter = clamp((t - line.start) / dur);
    const exit = clamp(1 - (hold - t) / Math.min(dur, 0.35));
    this.ctx.save();
    style.draw({ ...base, lines: lyrics.lines, index, line, words, enter, exit });
    this.ctx.restore();
  }

  private composite(scene: Scene, style: StyleDef, clock: number, w: number, h: number, dpr: number) {
    const gl = this.gl!;
    const { look } = scene;
    const { glow, palette, animation } = look;
    const p = this.main!;
    const params = paramsFor(style, look.styleParams[style.id]);
    const color = (name: string, hex: string, prog = p) => gl.uniform3fv(this.u(prog, name), hexToRgb(hex).map((v) => v / 255));
    gl.viewport(0, 0, w, h);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.layer);
    gl.uniform1i(this.u(p, "uText"), 0);
    gl.uniform2f(this.u(p, "uRes"), w, h);
    gl.uniform1f(this.u(p, "uTime"), clock % 1000);
    const modes = { none: 0, warp: 1, fisheye: 2, prism: 3, ripple: 4 };
    gl.uniform1i(this.u(p, "uMode"), modes[style.distortion ?? "none"]);
    gl.uniform1f(this.u(p, "uAmount"), (params.amount ?? 1) * animation.intensity);
    color("uBg", palette.background);
    gl.uniform1f(this.u(p, "uBgAlpha"), look.backgroundOpacity);
    const balance = { main: 0.25, balanced: 0.5, secondary: 0.75 }[glow.balance];
    const grad = palette.gradient.length > 1 ? palette.gradient : [palette.highlight, palette.secondary];
    color("uGlowA", grad[0]);
    color("uGlowB", grad[grad.length - 1]);
    // The halo replaces the edge glow, which would muddy its colors.
    const lit = glow.enabled && !look.halo;
    gl.uniform1f(this.u(p, "uGlow"), lit ? glow.brightness / 100 : 0);
    gl.uniform1i(this.u(p, "uHalo"), look.halo ? 1 : 0);
    haloPalette(look).forEach((c, i) => color(`uHaloColor${i}`, c));
    gl.uniform1f(this.u(p, "uGrain"), (look.grain / 100) * 0.34);
    // Glow width is expressed for a 1080p screen so previews match the real display.
    const reach = (glow.width * h) / 1080;
    gl.uniform1f(this.u(p, "uGlowWidth"), reach);
    gl.uniform1f(this.u(p, "uGlowSpeed"), glow.speed);
    gl.uniform1f(this.u(p, "uGlowBlur"), glow.blur / 200);
    gl.uniform1f(this.u(p, "uBalance"), balance);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const count = lit && animation.particles ? Math.round(glow.particles * 2) : 0;
    if (count) {
      const q = this.parts!;
      gl.useProgram(q);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(this.u(q, "uTime"), clock % 1000);
      gl.uniform1f(this.u(q, "uSpeed"), glow.speed);
      gl.uniform1f(this.u(q, "uWidth"), (reach * 2) / Math.min(w, h));
      gl.uniform1f(this.u(q, "uScale"), Math.max(0.5, Math.min(dpr, h / 540)));
      color("uA", grad[0], q);
      color("uB", grad[grad.length - 1], q);
      gl.uniform1f(this.u(q, "uAlpha"), Math.min(1, glow.brightness / 100));
      gl.drawArrays(gl.POINTS, 0, count);
    }
  }
}
