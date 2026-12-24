import { createRoot } from "react-dom/client";
import "@fontsource-variable/mona-sans/wdth.css";
import "./styles.css";
import { startController } from "./state/controller";
import { App } from "./ui/App";
import { loadFonts } from "./ui/fonts";
import { Overlay } from "./ui/Overlay";

const overlay = new URLSearchParams(location.search).get("overlay");
const root = createRoot(document.getElementById("root")!);

if (overlay !== null) {
  root.render(<Overlay displayId={overlay} />);
} else {
  loadFonts().catch(console.warn);
  startController();
  root.render(<App />);
}
