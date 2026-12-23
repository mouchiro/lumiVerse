import { estimateWords } from "./parsers";
import type { Lyrics } from "./types";

// Original demonstration text written for the preview.
const TEXTS = {
  short: ["Stay here", "Hold on", "Feel it", "One more", "City lights", "Come back"],
  medium: ["Every light is calling me home", "We were running through the rain", "Say the word and I will stay", "The night is wide awake tonight", "Paint the sky in violet fire"],
  long: ["I keep the radio on low so the quiet never finds me in the dark", "There is a river under every street that carries what we could not say", "Tomorrow we will laugh about the things that kept us up until the morning"],
};
export type SampleLength = keyof typeof TEXTS;

export function sample(length: SampleLength, wordTimed: boolean): Lyrics & { duration: number } {
  let t = 0.4;
  const lines = TEXTS[length].map((text) => {
    const span = text.split(" ").length * 0.38 + 0.8;
    const start = t;
    const words = estimateWords(text, start, start + span);
    t += span + 0.5;
    // Line level preview reveals the whole line at once.
    return { start, end: t - 0.5, text, exactWords: wordTimed, words: wordTimed ? words : words.map((w) => ({ ...w, start })) };
  });
  return { lines, synced: true, offset: 0, duration: t + 0.5 };
}
