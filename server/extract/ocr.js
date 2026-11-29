import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { DATA_DIR, ROOT } from '../config.js';
import { parseMenuText } from './parse.js';

// English model ships inside node_modules, so OCR works fully offline.
const LANG_PATH = path.join(ROOT, 'node_modules', '@tesseract.js-data', 'eng', '4.0.0_best_int');

/** Offline fallback: Tesseract OCR + line heuristics. Less accurate than Claude, always available. */
export async function extractWithOcr(filePaths, onProgress = () => {}) {
  const cachePath = path.join(DATA_DIR, 'ocr-cache');
  fs.mkdirSync(cachePath, { recursive: true });
  const worker = await createWorker('eng', 1, { langPath: LANG_PATH, cachePath, gzip: true });
  try {
    await worker.setParameters({ preserve_interword_spaces: '1' });
    const texts = [];
    for (let i = 0; i < filePaths.length; i++) {
      onProgress(`Reading photo ${i + 1} of ${filePaths.length}`);
      // Grayscale + contrast stretch + upscale small photos: big accuracy win for phone shots.
      const img = await sharp(fs.readFileSync(filePaths[i]))
        .rotate()
        .resize({ width: 2000, withoutEnlargement: false })
        .grayscale()
        .normalize()
        .sharpen()
        .png()
        .toBuffer();
      const { data } = await worker.recognize(img);
      texts.push(data.text);
    }
    return parseMenuText(texts.join('\n\n'));
  } finally {
    await worker.terminate();
  }
}
