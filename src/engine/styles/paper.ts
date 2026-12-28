import { easeOut, rand, cased, type Frame } from "../util";

// Filler text of the printed page, written for this style.
const PROSE = [
  "The square was almost empty when the last shutters came down along the street.",
  "A lamp near the bridge burned steadily, though the wind ruffled the surface of the river.",
  "It was still possible to see where the stones had been taken up and laid again.",
  "Somewhere behind the station a clock struck the quarter and nobody looked up.",
  "By the morning the towers stood nearly level with the clouds over the harbour.",
  "She folded the letter twice, put it away and went to open the window.",
  "The smell of rain came in at intervals with the sound of a chair being moved.",
  "Already a faint brightness showed above the houses on the other bank.",
];
const SERIF = 'Georgia, "Times New Roman", serif';
const PAPER = "#f4f3ee";
const INK = "#26342f";
const YELLOW = "#f5e616";

/** The k-th sentence of a row: stepping through the list keeps neighbors different. */
const sentence = (seed: number, k = 0) => PROSE[(Math.floor(rand(seed) * PROSE.length) + k * 3) % PROSE.length];

/** A pale highlight color would not show on paper: the marker turns yellow instead. */
function marker(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return light > 0.8 ? { fill: YELLOW, ink: INK } : { fill: color, ink: light < 0.45 ? "#ffffff" : INK };
}

export function drawPage(f: Frame) {
  const { ctx } = f;
  const px = f.h * 0.085 * f.params.size;
  const gap = px * 1.32 * f.params.spread;
  const bold = `800 ${px}px ${f.look.typography.family}, system-ui, sans-serif`;

  ctx.save();
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, f.w, f.h);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.letterSpacing = "0px";

  ctx.font = bold;
  const space = ctx.measureText(" ").width;
  let total = -space;
  const words = f.words.map((word) => {
    const s = cased(f, word.text);
    const width = ctx.measureText(s).width;
    const x = total + space;
    total = x + width;
    return { word, s, x, width };
  });

  // The view follows the voice along a line too long to fit.
  let current = -1;
  words.forEach((w, i) => { if (w.word.started) current = i; });
  const middle = (i: number) => words[i].x + words[i].width / 2;
  let focus = total / 2;
  if (total > f.w * 0.84 && words.length) {
    const i = Math.max(0, current);
    const from = middle(Math.max(0, i - 1));
    focus = from + (middle(i) - from) * (current < 0 ? 1 : easeOut(words[i].word.in));
  }
  const start = f.w / 2 - focus;

  // A new line arrives as a quick, blurred turn of the page.
  const arrive = 1 - easeOut(f.enter);
  const slide = arrive * f.h * 0.6;
  if (arrive > 0.02) ctx.filter = `blur(${arrive * px * 0.35}px)`;
  const drift = (f.t % 20) * f.unit * 2;

  const rows = Math.ceil(f.h / 2 / gap) + 1;
  for (let d = -rows; d <= rows; d++) {
    if (!d) continue;
    ctx.font = `${d < -1 ? "italic " : ""}400 ${px}px ${SERIF}`;
    ctx.fillStyle = INK;
    const seed = f.index * 31 + d;
    let s = sentence(seed);
    for (let k = 1; ctx.measureText(s).width < f.w * 1.8 + total; k++) s += " " + sentence(seed, k);
    ctx.fillText(s, -f.w * 0.25 - rand(seed) * f.w * 0.3 + (start - f.w / 2) * 0.35 - drift, f.h / 2 + d * gap + slide);
  }

  const y = f.h / 2 + slide;
  const { fill, ink } = marker(f.look.palette.highlight);
  const spoken = words[current];
  const end = spoken ? spoken.x + spoken.width * (spoken.word.active ? Math.max(0.15, spoken.word.sung) : 1) : 0;
  if (spoken) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(start - px * 0.14, y - px * 0.62, end + px * 0.28, px * 1.2, px * 0.14);
    ctx.fill();
  }

  ctx.font = bold;
  for (const w of words) {
    ctx.fillStyle = spoken && w.x < end ? ink : INK;
    ctx.fillText(w.s, start + w.x, y);
  }

  // The prose runs into the lyric line on both sides.
  ctx.font = `400 ${px}px ${SERIF}`;
  ctx.fillStyle = INK;
  ctx.textAlign = "right";
  ctx.fillText(`${sentence(f.index * 13 + 1)} `, start - space, y);
  ctx.textAlign = "left";
  ctx.fillText(` ${sentence(f.index * 13 + 2)}`, start + total + space, y);
  ctx.restore();
}
