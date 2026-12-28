import { Upload } from "lucide-react";
import { useT } from "../../i18n";
import { useStore } from "../../state/store";
import { importFont, useFonts, BUILTIN_FONTS } from "../fonts";
import { FileButton, More, Panel, Select, Slider, Toggle } from "../components/controls";

export function TextSettings() {
  const t = useT();
  const { settings, setTypography: patch, setAnimation, fail } = useStore();
  const ty = settings.look.typography;
  const a = settings.look.animation;
  const custom = useFonts();
  const fonts: [string, string][] = [...BUILTIN_FONTS, ...custom.map((n) => [`'${n}'`, n] as [string, string])];
  const range = (label: Parameters<typeof t>[0], key: "weight" | "size" | "letterSpacing" | "lineSpacing" | "wordSpacing" | "outline" | "shadow" | "opacity" | "maxWidth" | "margin", min: number, max: number, step = 1) =>
    <Slider label={t(label)} value={ty[key]} min={min} max={max} step={step} onChange={(v) => patch({ [key]: v })} />;
  return (
    <Panel>
        <Select label={t("set.font")} value={ty.family} options={fonts} onChange={(family) => patch({ family })} />
        <FileButton accept=".ttf,.otf,.woff,.woff2" onFile={(f) => importFont(f).then((n) => patch({ family: `'${n}'` })).catch(fail)}><Upload size={14} /> {t("set.importFont")}</FileButton>
        {range("set.weight", "weight", 100, 900, 100)}
        {range("set.size", "size", 40, 200)}
        <Select label={t("set.case")} value={ty.textCase} options={[["none", t("set.caseNone")], ["upper", t("set.upper")], ["lower", t("set.lower")]]} onChange={(textCase) => patch({ textCase })} />
        <Select label={t("set.align")} value={ty.align} options={[["left", t("set.left")], ["center", t("set.center")], ["right", t("set.right")]]} onChange={(align) => patch({ align })} />
        <Toggle label={t("set.highlight")} checked={ty.highlightWord} onChange={(highlightWord) => patch({ highlightWord })} />
      <More label={t("set.moreText")}>
        <Toggle label={t("set.italic")} checked={ty.italic} onChange={(italic) => patch({ italic })} />
        {range("set.letterSpacing", "letterSpacing", -5, 20)}
        {range("set.lineSpacing", "lineSpacing", 0.8, 2, 0.05)}
        {range("set.wordSpacing", "wordSpacing", -10, 80)}
        {range("set.outline", "outline", 0, 10, 0.5)}
        {range("set.shadow", "shadow", 0, 40)}
        {range("set.opacity", "opacity", 0.1, 1, 0.05)}
        <Toggle label={t("set.contrast")} checked={ty.minContrast} onChange={(minContrast) => patch({ minContrast })} />
        <Toggle label={t("set.autoScale")} checked={ty.autoScale} onChange={(autoScale) => patch({ autoScale })} />
        {range("set.maxWidth", "maxWidth", 30, 100)}
        {range("set.margin", "margin", 0, 20)}
      </More>
      <More label={t("set.Animations")}>
        <Slider label={t("set.speed")} value={a.speed} min={0.25} max={3} step={0.05} onChange={(speed) => setAnimation({ speed })} />
        <Slider label={t("set.transition")} value={a.transition} min={0.05} max={1.5} step={0.05} onChange={(transition) => setAnimation({ transition })} />
        <Slider label={t("set.intensity")} value={a.intensity} min={0} max={2} step={0.05} onChange={(intensity) => setAnimation({ intensity })} />
        <Slider label={t("set.maxWords")} value={a.maxWords} min={1} max={30} onChange={(maxWords) => setAnimation({ maxWords })} />
        <Slider label={t("set.maxLines")} value={a.maxLines} min={1} max={7} onChange={(maxLines) => setAnimation({ maxLines })} />
        <Select label={t("set.direction")} value={a.direction} options={[["left", t("set.left")], ["right", t("set.right")], ["up", t("set.up")], ["down", t("set.down")]]} onChange={(direction) => setAnimation({ direction })} />
        <Toggle label={t("set.particles")} checked={a.particles} onChange={(particles) => setAnimation({ particles })} />
      </More>
    </Panel>
  );
}
