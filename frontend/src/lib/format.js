const pen = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', minimumFractionDigits: 2 });
export const money = (n) => (Number(n) === 0 ? 'Gratuito' : pen.format(Number(n)));

function toDate(v) {
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(v);
}
export const date = (v) => (v ? toDate(v).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const dateLong = (v) => (v ? toDate(v).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }) : '—');
export const dateTime = (v) =>
  v ? toDate(v).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
export const size = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const plural = (n, one, many) => `${n} ${Math.abs(n) === 1 ? one : many}`;

export const ACTION_LABELS = {
  register: 'Solicitud registrada',
  confirm_payment: 'Pago validado',
  observe: 'Observado',
  resubmit: 'Corrección enviada',
  derive: 'Derivado',
  receive: 'Recibido',
  approve: 'Aprobado',
  reject: 'Denegado',
  issue: 'Documento emitido',
};

export const KIND_LABELS = { document: 'Documento para adjuntar', payment: 'Pago', auto_check: 'Lo verifica el sistema' };

/** Texto del plazo para listas y bandejas. */
export function deadlineText(item) {
  if (item.deadline === 'done') return 'Concluido';
  if (item.deadline === 'paused') return 'Plazo en pausa';
  if (item.state === 'registered') return 'Falta el pago';
  if (item.days_left == null) return '—';
  if (item.days_left < 0) return `Vencido hace ${plural(-item.days_left, 'día hábil', 'días hábiles')}`;
  if (item.days_left === 0) return 'Vence hoy';
  return `Quedan ${plural(item.days_left, 'día hábil', 'días hábiles')}`;
}
