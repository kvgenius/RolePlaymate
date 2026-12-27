import { textSimilarity } from './memoryExtraction';
import { repeatedSequenceShare } from './phraseGuard';
import type { OllamaOptions } from './ollamaClient';

/** When a new reply counts as a repeat of earlier ones, shared by automated runs and the chat. */

/** How alike counts as a repeat (word-set overlap). */
const REPEAT_SIMILARITY = 0.8;
/** Very short lines ("Okay.") overlap trivially and are not worth redrafting over. */
const REPEAT_MIN_WORDS = 6;
/** A reply this much of which (by 5-word sequences) was already said in the recent replies counts as a
 * repeat even when no single earlier reply is close by word overlap: a paraphrase loop says the same
 * things in new words, in the same order. Calibrated on a 100-turn run (20 of 99 replies >= 0.5, and the
 * visibly looping ones 0.43 to 0.89). */
const REPEAT_SEQUENCE_SHARE = 0.4;

/** Redrafts an automated run allows before it gives up on a line. The chat itself has no limit. */
export const MAX_REPEAT_RETRIES = 2;
/** How many of the latest replies a new chat reply is held against. */
export const RECENT_REPLY_WINDOW = 6;

export function isRepeat(text: string, recent: string[]): boolean {
  if (text.split(/\s+/).filter(Boolean).length < REPEAT_MIN_WORDS) return false;
  return (
    recent.some((earlier) => textSimilarity(text, earlier) >= REPEAT_SIMILARITY) ||
    repeatedSequenceShare(text, recent) >= REPEAT_SEQUENCE_SHARE
  );
}

const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Redo's test against the other versions of one reply. Unlike isRepeat, a short reply that is word for
 * word an earlier version counts: getting "Yes, of course." back is exactly what a redo was meant to avoid. */
export function isSameAsVariant(text: string, variants: string[]): boolean {
  const plain = bare(text);
  return variants.some((earlier) => bare(earlier) === plain) || isRepeat(text, variants);
}

/** The sampler settings for retry number `attempt` (1-based) of a repeated redo: hotter each time, with a
 * firmer repeat penalty. Never calmer than what the user already had set. */
export function hotterOptions(options: OllamaOptions, attempt: number): OllamaOptions {
  const temperature = options.temperature ?? 0.85;
  return {
    ...options,
    temperature: Math.max(temperature, Math.min(temperature + 0.15 * attempt, 1.3)),
    repeat_penalty: Math.max(options.repeat_penalty ?? 0, 1.25),
    repeat_last_n: Math.max(options.repeat_last_n ?? 0, 512),
    frequency_penalty: Math.max(options.frequency_penalty ?? 0, 0.4),
  };
}

/** A new reply that says again what an earlier turn said: the near-copy test against the recent replies, plus
 * a word-for-word match with the one just before it, however short. `recent` is oldest first. */
export function repeatsEarlierTurn(text: string, recent: string[]): boolean {
  return isRepeat(text, recent) || (recent.length > 0 && isSameAsVariant(text, recent.slice(-1)));
}

const NO_REPEAT_NOTE =
  '[Your last draft repeated one of your earlier replies in this conversation. Do not repeat prior turns: no reusing their lines, gestures or actions. React to what was just said with something new. Never mention or quote this note.]';

/** The request with the note at its very end. Only for a repeat of an earlier turn, which the model can see in
 * the history; it never sees rejected drafts, so a repeat of those gets no note. */
export function withNoRepeatNote<T extends { content: string }>(messages: T[]): T[] {
  const last = messages.at(-1);
  return last ? [...messages.slice(0, -1), { ...last, content: `${last.content}\n\n${NO_REPEAT_NOTE}` }] : messages;
}
