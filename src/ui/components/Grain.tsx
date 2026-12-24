import { useStore } from "../../state/store";

let tile = "";
function noiseTile() {
  if (tile) return tile;
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const ctx = c.getContext("2d")!;
  const data = ctx.createImageData(160, 160);
  for (let i = 0; i < data.data.length; i += 4) {
    data.data[i] = data.data[i + 1] = data.data[i + 2] = Math.random() * 255;
    data.data[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  return (tile = c.toDataURL());
}

/** The same grain as the lyric window, laid over the album cover. */
export function Grain() {
  const amount = useStore((s) => s.settings.look.grain);
  if (!amount) return null;
  return <span aria-hidden className="pointer-events-none absolute inset-0 mix-blend-overlay" style={{ backgroundImage: `url(${noiseTile()})`, opacity: (amount / 100) * 0.8 }} />;
}
