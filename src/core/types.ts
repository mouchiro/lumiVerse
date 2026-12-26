export interface Word { text: string; start: number; end: number }
export interface Line { start: number; end: number; text: string; words: Word[]; exactWords: boolean }
export interface Lyrics { lines: Line[]; synced: boolean; offset: number; title?: string; artist?: string; duration?: number }
export type LyricFormat = "lrc" | "yrc" | "srt" | "vtt" | "json" | "ttml" | "yaml";

export interface Track {
  title: string;
  artist: string;
  album: string;
  duration: number;
  artwork: string | null;
}

export interface Playback {
  source: string;
  sourceName: string;
  track: Track;
  playing: boolean;
  position: number;
  rate: number;
  /** Epoch milliseconds at which `position` was sampled. */
  sampledAt: number;
  controls?: { toggle: boolean; next: boolean; previous: boolean; seek: boolean; shuffle: boolean; repeat: boolean };
  shuffle?: boolean;
  /** 0 off, 1 current track, 2 whole list. */
  repeat?: number;
}

export interface Palette {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  highlight: string;
  background: string;
  gradient: string[];
  builtin?: boolean;
}

export interface Typography {
  family: string;
  weight: number;
  size: number;
  italic: boolean;
  textCase: "none" | "upper" | "lower";
  letterSpacing: number;
  lineSpacing: number;
  wordSpacing: number;
  outline: number;
  shadow: number;
  opacity: number;
  align: "left" | "center" | "right";
  highlightWord: boolean;
  minContrast: boolean;
  autoScale: boolean;
  maxWidth: number;
  margin: number;
}

export interface Animation {
  speed: number;
  transition: number;
  intensity: number;
  maxWords: number;
  maxLines: number;
  direction: "up" | "down" | "left" | "right";
  particles: boolean;
}

export interface Glow {
  enabled: boolean;
  brightness: number;
  width: number;
  speed: number;
  blur: number;
  balance: "main" | "balanced" | "secondary";
  particles: number;
}

export interface Look {
  styleId: string;
  palette: Palette;
  typography: Typography;
  animation: Animation;
  glow: Glow;
  /** Per style parameter overrides, keyed by style id. */
  styleParams: Record<string, Record<string, number>>;
  backgroundOpacity: number;
  /** Opaque color chosen by the user, independent of the palette. */
  backdrop: string | null;
  /** The solid color is a dark shade of the palette highlight instead of `backdrop`. */
  backdropFollow: boolean;
  /** Arched color background, listed from the outer edge to the center. */
  halo: boolean;
  haloColors: string[];
  /** The arches use shades of the palette highlight instead of `haloColors`. */
  haloFollow: boolean;
  /** Noise over the background and the lyrics, 0 to 100. */
  grain: number;
}
