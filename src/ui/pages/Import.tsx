import { Clock, Download, Plus, Trash2, Upload } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { detectFormat, estimateWords, formatClock, LyricError, parseClock, parseJson, parseLyrics, toJson, validate } from "../../core/parsers";
import type { Line, LyricFormat, Lyrics } from "../../core/types";
import { useT } from "../../i18n";
import { saveFile } from "../../platform";
import { resolveLyrics } from "../../state/controller";
import { useStore, type SavedLyrics } from "../../state/store";
import { Empty, Field, FileButton, Panel } from "../components/controls";
import { Preview } from "../components/Preview";

interface Draft { lyrics: Lyrics; title: string; artist: string; duration: number; format: LyricFormat; source: string }

const fromSaved = (row: SavedLyrics): Draft | null => {
  try {
    return { lyrics: parseJson(row.content), title: row.title, artist: row.artist, duration: row.duration, format: row.format, source: row.source };
  } catch { return null; }
};

function TimeInput({ label, value, onChange }: { label: string; value: number; onChange(v: number): void }) {
  const [text, setText] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  return (
    <input className={`input w-24 font-mono ${bad ? "border-bad" : ""}`} aria-label={label} aria-invalid={bad} value={text ?? formatClock(value)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text === null) return;
        try { onChange(parseClock(text)); setText(null); setBad(false); } catch { setBad(true); }
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
  );
}

export function Import({ id }: { id?: string }) {
  const t = useT();
  const { library, playback, saveLyrics, deleteLyrics, fail } = useStore();
  const [draft, setDraft] = useState<Draft | null>(() => {
    const row = library.find((l) => l.id === id);
    return row ? fromSaved(row) : null;
  });
  const [error, setError] = useState("");
  const [shift, setShift] = useState(0);
  const [saved, setSaved] = useState(false);
  const [over, setOver] = useState(false);
  const position = useRef(0);
  const onTime = useCallback((time: number) => { position.current = time; }, []);

  const open = async (file: File) => {
    setError("");
    try {
      if (file.size > 2_000_000) throw new LyricError("invalid", "file too large");
      const format = detectFormat(file.name);
      const lyrics = parseLyrics(await file.text(), format);
      const base = file.name.replace(/\.[^.]+$/, "").split(/\s+-\s+/);
      setDraft({
        lyrics, format, source: "import",
        title: lyrics.title ?? (base.length > 1 ? base.slice(1).join(" - ") : base[0]),
        artist: lyrics.artist ?? (base.length > 1 ? base[0] : ""),
        duration: lyrics.duration ?? 0,
      });
      setSaved(false);
    } catch (e) {
      const code = e instanceof LyricError ? e.code : "invalid";
      setError(`${t(`error.${code}`)}: ${file.name} (${e instanceof Error ? e.message : e})`);
    }
  };

  const change = (patch: Partial<Draft>) => { setDraft((d) => d && { ...d, ...patch }); setSaved(false); };
  const setLines = (lines: Line[]) => change({ lyrics: { ...draft!.lyrics, lines }, source: draft!.source === "import" ? "import" : "edited" });
  const editLine = (i: number, patch: Partial<Line>) => {
    const line = { ...draft!.lyrics.lines[i], ...patch };
    // Editing text or times invalidates the word timing, which is then estimated again.
    line.words = estimateWords(line.text, line.start, line.end);
    line.exactWords = false;
    setLines(draft!.lyrics.lines.map((l, k) => (k === i ? line : l)));
  };
  const moveAll = () => {
    const move = (v: number) => Math.max(0, v + shift);
    setLines(draft!.lyrics.lines.map((l) => ({ ...l, start: move(l.start), end: move(l.end), words: l.words.map((w) => ({ ...w, start: move(w.start), end: move(w.end) })) })));
    setShift(0);
  };

  const problems = draft ? validate(draft.lyrics.lines) : [];
  const total = draft ? Math.max(1, ...draft.lyrics.lines.map((l) => l.end)) : 1;

  const save = async () => {
    const d = draft!;
    await saveLyrics(d.lyrics, { title: d.title.trim(), artist: d.artist.trim(), duration: d.duration, format: d.format, source: d.source });
    setSaved(true);
    await resolveLyrics();
  };

  return (
    <div className="space-y-4">
      <div className={`panel flex flex-wrap items-center gap-3 border-dashed ${over ? "border-accent" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) open(f); }}>
        <Upload size={18} />
        <span className="text-sm">{t("import.drop")}</span>
        <FileButton accept=".lrc,.yrc,.srt,.vtt,.json,.ttml,.yaml" className="btn-primary ml-auto" onFile={open}>{t("act.browse")}</FileButton>
        <p className="w-full text-xs text-muted">{t("import.local")}</p>
      </div>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      {draft && (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="space-y-4">
            <Panel actions={
              <>
                <button className="btn" onClick={() => saveFile(`${draft.title || "lyrics"}.json`, toJson({ ...draft.lyrics, title: draft.title, artist: draft.artist, duration: draft.duration })).catch(fail)}><Download size={14} /> {t("import.exportJson")}</button>
                <button className="btn-primary" disabled={!draft.title.trim() || problems.length > 0} onClick={save}>{t(saved ? "import.saved" : "act.save")}</button>
              </>
            }>
              <Field label={t("import.title")}><input className="input w-64" value={draft.title} onChange={(e) => change({ title: e.target.value })} /></Field>
              <Field label={t("import.artist")}><input className="input w-64" value={draft.artist} onChange={(e) => change({ artist: e.target.value })} /></Field>
              <Field label={t("import.duration")}><input type="number" min={0} className="input w-64" value={draft.duration} onChange={(e) => change({ duration: Number(e.target.value) || 0 })} /></Field>
              <Field label={t("import.offset")}><input type="number" step={0.1} className="input w-64" value={draft.lyrics.offset} onChange={(e) => change({ lyrics: { ...draft.lyrics, offset: Number(e.target.value) || 0 } })} /></Field>
              {playback && <button className="btn mt-2" onClick={() => change({ title: playback.track.title, artist: playback.track.artist, duration: playback.track.duration })}>{t("import.useCurrent")}</button>}
              {!draft.title.trim() && <p className="mt-2 text-xs text-muted">{t("import.needTitle")}</p>}
            </Panel>
            <Preview lyrics={draft.lyrics} onTime={onTime} />
            <Panel title={t("import.timeline")}>
              <div className="relative h-8 rounded bg-raised">
                {draft.lyrics.lines.map((l, i) => (
                  <span key={i} title={`${formatClock(l.start)} ${l.text}`} className="absolute top-1 bottom-1 border-l-2 border-accent bg-accent/30" style={{ left: `${(l.start / total) * 100}%`, width: `${(Math.max(0, l.end - l.start) / total) * 100}%` }} />
                ))}
              </div>
              <div className="mt-1 flex justify-between text-xs text-muted"><span>00:00.000</span><span>{formatClock(total)}</span></div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className="text-muted">{t("import.shift")}</span>
                <input type="number" step={0.1} className="input w-24" aria-label={t("import.shift")} value={shift} onChange={(e) => setShift(Number(e.target.value))} />
                <button className="btn" disabled={!shift} onClick={moveAll}>{t("import.applyShift")}</button>
              </div>
            </Panel>
          </div>
          <Panel title={t("now.lyrics")} actions={
            <button className="btn" onClick={() => setLines([...draft.lyrics.lines, { start: total, end: total + 3, text: "...", words: [{ text: "...", start: total, end: total + 3 }], exactWords: false }])}><Plus size={14} /> {t("import.addLine")}</button>
          }>
            {problems.map((p, i) => <p key={i} role="alert" className="text-sm text-bad">{t("import.line")} {p.line + 1} {t(`import.problem.${p.problem}`)}</p>)}
            <ul className="max-h-[75vh] space-y-1 overflow-y-auto">
              {draft.lyrics.lines.map((l, i) => (
                <li key={`${i}-${draft.lyrics.lines.length}`} className="flex gap-1">
                  <TimeInput label={`${t("import.start")} ${i + 1}`} value={l.start} onChange={(start) => editLine(i, { start })} />
                  <TimeInput label={`${t("import.end")} ${i + 1}`} value={l.end} onChange={(end) => editLine(i, { end })} />
                  <input className="input min-w-0 flex-1" aria-label={`${t("import.text")} ${i + 1}`} value={l.text} onChange={(e) => editLine(i, { text: e.target.value })} />
                  <button className="btn-icon" title={t("import.stamp")} aria-label={`${t("import.stamp")} ${i + 1}`} onClick={() => editLine(i, { start: position.current, end: Math.max(l.end, position.current + 0.5) })}><Clock size={14} /></button>
                  <button className="btn-icon" aria-label={`${t("act.delete")} ${i + 1}`} onClick={() => setLines(draft.lyrics.lines.filter((_, k) => k !== i))}><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      <Panel title={t("import.library")}>
        {library.length ? (
          <ul className="space-y-1">
            {library.map((l) => (
              <li key={l.id} className="flex items-center gap-2 text-sm">
                <button className="flex-1 truncate text-left hover:underline" onClick={() => { setDraft(fromSaved(l)); setSaved(false); }}>{l.title} <span className="text-muted">{l.artist}  |  {l.source}</span></button>
                <button className="btn-icon" aria-label={`${t("act.delete")} ${l.title}`} onClick={() => deleteLyrics(l.id)}><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
        ) : <Empty>{t("home.noImported")}</Empty>}
      </Panel>
    </div>
  );
}
