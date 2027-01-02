import fs from 'node:fs';
import path from 'node:path';

const PUBLIC_THUMBS_DIR = path.join(process.cwd(), 'public', 'images', 'thumbs');

/**
 * Resolves a local image path (`/images/...`, `/circuitflow/...`, `/antimony/...`, etc.)
 * to its compact pre-generated WebP thumbnail under `/images/thumbs/...` when available.
 * Falls back cleanly to the original path for SVGs, remote URLs, or unindexed images.
 */
export function getThumbSrc(src?: string): string {
  if (!src || !src.startsWith('/')) return src || '';
  if (src.endsWith('.svg') || src.startsWith('/images/thumbs/')) return src;

  const trimmed = src.startsWith('/images/') ? src.slice('/images/'.length) : src.slice(1);
  const rel = trimmed.replace(/\.[^.]+$/, '.webp');
  const thumbDiskPath = path.join(PUBLIC_THUMBS_DIR, rel);
  if (fs.existsSync(thumbDiskPath)) {
    return `/images/thumbs/${rel.replace(/\\/g, '/')}`;
  }
  return src;
}
