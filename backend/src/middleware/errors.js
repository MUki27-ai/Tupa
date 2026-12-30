import { ZodError } from 'zod';
import multer from 'multer';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function notFound(req, res) {
  res.status(404).json({ error: 'No existe esa ruta de la API.' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const fields = {};
    for (const issue of err.issues) fields[issue.path.join('.') || 'form'] = issue.message;
    return res.status(422).json({ error: 'Revisa los datos marcados.', fields });
  }
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'El archivo pesa más de 5 MB.' : 'No se pudo recibir el archivo.';
    return res.status(422).json({ error: msg });
  }
  if (err?.code === '23505') {
    return res.status(409).json({ error: 'Ese dato ya está registrado.', detail: err.detail });
  }
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 ? 'Ocurrió un error en el servidor. Inténtalo de nuevo.' : err.message,
    ...(err.details ? { details: err.details } : {}),
  });
}

/** Envuelve un controlador async para pasar los errores a errorHandler. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
