import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from './errors.js';

fs.mkdirSync(config.uploadDir, { recursive: true });

const ALLOWED = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

/** Revisa la firma real del archivo (los primeros bytes), no solo la extensión. */
export function sniffMime(buffer) {
  if (buffer.subarray(0, 4).toString() === '%PDF') return 'application/pdf';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}

export const upload = multer({
  storage: multer.diskStorage({
    destination: config.uploadDir,
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${ALLOWED[file.mimetype] ?? ''}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED[file.mimetype]) return cb(new HttpError(422, 'Solo se aceptan archivos PDF, JPG o PNG.'));
    cb(null, true);
  },
});

/** Tras subir, confirma que el contenido coincide con el tipo declarado. */
export function verifyUploadedFile(req, res, next) {
  if (!req.file) return next(new HttpError(422, 'Adjunta un archivo.'));
  const fd = fs.openSync(req.file.path, 'r');
  const head = Buffer.alloc(8);
  fs.readSync(fd, head, 0, 8, 0);
  fs.closeSync(fd);
  if (sniffMime(head) !== req.file.mimetype) {
    fs.rmSync(req.file.path, { force: true });
    return next(new HttpError(422, 'El archivo no es un PDF, JPG o PNG válido.'));
  }
  next();
}

export function uploadedPath(storedName) {
  const p = path.join(config.uploadDir, path.basename(storedName));
  return p;
}
