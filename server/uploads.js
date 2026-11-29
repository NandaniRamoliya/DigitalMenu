import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
import { nanoid } from 'nanoid';
import { UPLOAD_DIR } from './config.js';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/avif']);

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 60 },
  fileFilter: (_req, file, cb) => cb(null, IMAGE_TYPES.has(file.mimetype)),
});

export const modelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 40 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, /\.(glb|gltf)$/i.test(file.originalname)),
});

function dirFor(restaurantId, kind) {
  const dir = path.join(UPLOAD_DIR, String(restaurantId), kind);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Public URL path for a stored file. */
const urlFor = (restaurantId, kind, name) => `/uploads/${restaurantId}/${kind}/${name}`;

/**
 * Normalises an uploaded photo: fixes EXIF rotation, limits size, converts to a web format.
 * kind: 'menu' (source menu photos, kept sharper for reading text) | 'dish' | 'frames' | 'brand'
 */
export async function saveImage(restaurantId, kind, buffer) {
  const maxEdge = kind === 'menu' ? 2400 : kind === 'frames' ? 1000 : 1600;
  const name = `${nanoid(12)}.${kind === 'menu' ? 'jpg' : 'webp'}`;
  let img = sharp(buffer, { failOn: 'none' }).rotate().resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: true });
  img = kind === 'menu' ? img.jpeg({ quality: 88 }) : img.webp({ quality: 82 });
  await img.toFile(path.join(dirFor(restaurantId, kind), name));
  return urlFor(restaurantId, kind, name);
}

export function saveRaw(restaurantId, kind, buffer, ext) {
  const name = `${nanoid(12)}.${ext}`;
  fs.writeFileSync(path.join(dirFor(restaurantId, kind), name), buffer);
  return urlFor(restaurantId, kind, name);
}

/** Maps a /uploads/... URL back to a file path (only inside UPLOAD_DIR). */
export function fileFromUrl(url) {
  if (!url || !url.startsWith('/uploads/')) return null;
  const p = path.resolve(UPLOAD_DIR, url.slice('/uploads/'.length));
  return p.startsWith(UPLOAD_DIR + path.sep) ? p : null;
}

export function removeFile(url) {
  const p = fileFromUrl(url);
  if (p) fs.rm(p, { force: true }, () => {});
}

export function removeRestaurantFiles(restaurantId) {
  fs.rm(path.join(UPLOAD_DIR, String(restaurantId)), { recursive: true, force: true }, () => {});
}
