/**
 * Integridad de documentos emitidos (código QR verificable).
 *
 * 1. Se arma un contenido canónico del documento (campos en orden fijo).
 * 2. huella = SHA-256(contenido)
 * 3. firma  = HMAC-SHA256(clave secreta del servidor, huella)
 *
 * Al verificar se recalculan ambas. Si alguien altera un dato (nombre, fecha,
 * procedimiento), la huella cambia y la firma deja de coincidir.
 * No es firma digital con certificado acreditado: es una firma criptográfica
 * con clave del sistema, suficiente para detectar alteraciones.
 */
import crypto from 'node:crypto';

export function canonicalContent(doc) {
  return [
    `codigo=${doc.verification_code}`,
    `expediente=${doc.request_code}`,
    `procedimiento=${doc.procedure_name}`,
    `titular=${doc.holder_name}`,
    `documento_titular=${doc.holder_id}`,
    `emitido=${new Date(doc.issued_at).toISOString()}`,
  ].join('\n');
}

export function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function sign(fingerprint, secret) {
  return crypto.createHmac('sha256', secret).update(fingerprint).digest('hex');
}

export function seal(doc, secret) {
  const fingerprint = sha256(canonicalContent(doc));
  return { sha256: fingerprint, signature: sign(fingerprint, secret) };
}

export function verifySeal(doc, stored, secret) {
  const fingerprint = sha256(canonicalContent(doc));
  const expected = sign(fingerprint, secret);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(String(stored.signature), 'hex');
  const signatureOk = a.length === b.length && crypto.timingSafeEqual(a, b);
  return { valid: signatureOk && fingerprint === stored.sha256, fingerprint };
}

/** Código legible tipo UNSAAC-7F3A-91C2-D004. */
export function newVerificationCode() {
  const hex = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `UNSAAC-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}
