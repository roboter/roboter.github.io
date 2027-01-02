// Shared content-quality rules used by both page templates and astro.config.mjs (sitemap filter).
// Keep this file plain JS so astro.config.mjs can import it without TS tooling.

/** Minimum description length (words) for a /videos/[id] page to be indexable. */
export const THIN_VIDEO_MIN_WORDS = 150;

export function countWords(text = '') {
  return String(text)
    .replace(/https?:\/\/\S+/g, ' ')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** A video page is "thin" when it is basically just an embed with a short description. */
export function isThinVideo(video) {
  return countWords(video?.description || '') < THIN_VIDEO_MIN_WORDS;
}
