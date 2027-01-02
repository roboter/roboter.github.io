import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const THUMBS_ROOT = path.join(PUBLIC_DIR, 'images', 'thumbs');
const BLOG_DIR = path.join(ROOT, 'src', 'content', 'blog');
const TOOLS_DATA = path.join(ROOT, 'src', 'data', 'tools.ts');
const SOFTWARE_DATA = path.join(ROOT, 'src', 'data', 'software.ts');

const RASTER_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const OPTIMIZE_DIRS = [
  path.join(PUBLIC_DIR, 'images'),
  path.join(PUBLIC_DIR, 'circuitflow', 'images'),
  path.join(PUBLIC_DIR, 'opensharpcad'),
  path.join(PUBLIC_DIR, 'antimony'),
  path.join(PUBLIC_DIR, 'avrsimulator'),
];
const MIN_OPTIMIZE_BYTES = 180 * 1024;

function walkImages(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (full.startsWith(THUMBS_ROOT)) continue;
    if (entry.isDirectory()) {
      walkImages(full, out);
    } else if (RASTER_EXT.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

async function optimizeOversizedImages() {
  const files = OPTIMIZE_DIRS.flatMap((d) => walkImages(d));
  let savedTotal = 0;
  let optimizedCount = 0;

  for (const filePath of files) {
    const origSize = fs.statSync(filePath).size;
    if (origSize < MIN_OPTIMIZE_BYTES) continue;

    const ext = path.extname(filePath).toLowerCase();
    const tmpPath = filePath + '.opt.tmp';

    try {
      const pipeline = sharp(filePath).rotate().resize({ width: 1600, withoutEnlargement: true });
      if (ext === '.jpg' || ext === '.jpeg') {
        await pipeline.jpeg({ quality: 82, progressive: true, mozjpeg: true }).toFile(tmpPath);
      } else if (ext === '.png') {
        await pipeline.png({ compressionLevel: 9, palette: true, quality: 85, effort: 8 }).toFile(tmpPath);
      } else if (ext === '.webp') {
        await pipeline.webp({ quality: 82, effort: 5 }).toFile(tmpPath);
      } else {
        continue;
      }

      const newSize = fs.statSync(tmpPath).size;
      if (newSize < origSize * 0.95) {
        fs.renameSync(tmpPath, filePath);
        savedTotal += origSize - newSize;
        optimizedCount++;
        console.log(
          `[opt] ${path.relative(PUBLIC_DIR, filePath)}: ${(origSize / 1024).toFixed(0)} KB -> ${(newSize / 1024).toFixed(0)} KB`
        );
      } else {
        fs.unlinkSync(tmpPath);
      }
    } catch (err) {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      console.warn(`[opt] Skipped ${path.relative(PUBLIC_DIR, filePath)}: ${err.message}`);
    }
  }

  console.log(
    `Optimized ${optimizedCount} oversized images, saved ${(savedTotal / 1024 / 1024).toFixed(2)} MB\n`
  );
}

function collectImagePaths() {
  const paths = new Set();

  if (fs.existsSync(BLOG_DIR)) {
    for (const file of fs.readdirSync(BLOG_DIR)) {
      if (!file.endsWith('.md') && !file.endsWith('.mdx')) continue;
      const content = fs.readFileSync(path.join(BLOG_DIR, file), 'utf8');
      const m = content.match(/^heroImage:\s*['"]([^'"]+)['"]/m);
      if (m && m[1].startsWith('/')) paths.add(m[1]);
    }
  }

  for (const dataFile of [TOOLS_DATA, SOFTWARE_DATA]) {
    if (!fs.existsSync(dataFile)) continue;
    const content = fs.readFileSync(dataFile, 'utf8');
    const re = /previewImage:\s*['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(content)) !== null) {
      if (m[1].startsWith('/')) paths.add(m[1]);
    }
  }

  return [...paths];
}

async function main() {
  await optimizeOversizedImages();

  const imgPaths = collectImagePaths();
  let totalOrig = 0;
  let totalThumb = 0;
  let count = 0;

  for (const webPath of imgPaths) {
    const relFromPublic = webPath.slice(1);
    const srcFile = path.join(PUBLIC_DIR, relFromPublic);
    if (!fs.existsSync(srcFile)) continue;

    const ext = path.extname(srcFile).toLowerCase();
    if (!RASTER_EXT.has(ext)) continue;

    const relThumbBase = webPath.startsWith('/images/')
      ? webPath.slice('/images/'.length)
      : relFromPublic;
    const thumbRel = relThumbBase.replace(/\.[^.]+$/, '.webp');
    const outFile = path.join(THUMBS_ROOT, thumbRel);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });

    const origSize = fs.statSync(srcFile).size;
    await sharp(srcFile)
      .rotate()
      .resize(480, 270, { fit: 'cover', position: 'attention' })
      .webp({ quality: 78, effort: 5 })
      .toFile(outFile);

    const thumbSize = fs.statSync(outFile).size;
    totalOrig += origSize;
    totalThumb += thumbSize;
    count++;
    console.log(
      `[thumb] ${relFromPublic} (${(origSize / 1024).toFixed(0)} KB) -> images/thumbs/${thumbRel} (${(thumbSize / 1024).toFixed(1)} KB)`
    );
  }

  const savedPct = totalOrig > 0 ? ((1 - totalThumb / totalOrig) * 100).toFixed(1) : '0';
  console.log(
    `\nGenerated ${count} WebP previews: ${(totalOrig / 1024 / 1024).toFixed(2)} MB -> ${(totalThumb / 1024).toFixed(1)} KB (${savedPct}% smaller)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
