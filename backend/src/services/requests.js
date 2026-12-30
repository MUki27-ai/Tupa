/**
 * Servicio de expedientes: aquí se aplican juntos el autómata de estados,
 * el grafo de oficinas, los plazos en días hábiles y los avisos.
 */
import crypto from 'node:crypto';
import { query, tx } from '../db.js';
import { config } from '../config.js';
import { ACTIONS, STATES, STATE_LABELS, transition, availableActions } from '../core/automata.js';
import { RouteGraph } from '../core/routeGraph.js';
import { addBusinessDays, businessDaysBetween, deadlineStatus, toISODate } from '../core/businessDays.js';
import { seal, newVerificationCode } from '../core/integrity.js';
import { getHolidays } from './holidays.js';
import { notify } from './notifications.js';
import { HttpError } from '../middleware/errors.js';

const today = () => toISODate(new Date());

async function loadRoute(client, procedureId) {
  const { rows } = await client.query(
    `SELECT r.step, r.office_id, o.name, o.short_name
       FROM procedure_routes r JOIN offices o ON o.id = r.office_id
      WHERE r.procedure_id = $1 ORDER BY r.step`,
    [procedureId],
  );
  return rows;
}

async function lockRequest(client, id) {
  const { rows } = await client.query(
    `SELECT r.*, p.name AS procedure_name, p.cost, p.duration_days, p.approval_type
       FROM requests r JOIN procedures p ON p.id = r.procedure_id
      WHERE r.id = $1 FOR UPDATE OF r`,
    [id],
  );
  if (!rows[0]) throw new HttpError(404, 'No encontramos ese expediente.');
  return rows[0];
}

async function addMovement(client, m) {
  await client.query(
    `INSERT INTO request_movements (request_id, action, from_state, to_state, from_office_id, to_office_id, actor_id, comment)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [m.requestId, m.action, m.fromState, m.toState, m.fromOffice, m.toOffice, m.actorId ?? null, m.comment ?? null],
  );
}

function randomDigits(n) {
  return Array.from(crypto.randomBytes(n), (b) => String(b % 10)).join('');
}

/** Mensajes de aviso para cada evento del expediente. */
function noticeFor(event, r, extra = {}) {
  const exp = r.code;
  switch (event) {
    case 'registered':
      return {
        title: `Solicitud registrada: ${exp}`,
        message:
          Number(r.cost) > 0
            ? `Registramos tu solicitud de ${r.procedure_name}. Para que empiece a correr el plazo, paga S/ ${Number(r.cost).toFixed(2)} con el código ${extra.paymentCode}.`
            : `Registramos tu solicitud de ${r.procedure_name}. Ya está en revisión.`,
      };
    case 'paid':
      return {
        title: `Pago confirmado: ${exp}`,
        message: `Confirmamos tu pago. Tu trámite está en ${extra.office}. Plazo legal: hasta el ${extra.due} (${r.duration_days} días hábiles).`,
      };
    case 'observed':
      return {
        title: `Tu trámite tiene una observación: ${exp}`,
        message: `${extra.office} observó tu trámite: «${extra.comment}». Corrígelo desde la plataforma; el plazo está en pausa hasta que lo hagas.`,
      };
    case 'resubmitted':
      return {
        title: `Corrección recibida: ${exp}`,
        message: `Recibimos tu corrección. Tu trámite volvió a revisión en ${extra.office}. Nuevo plazo: ${extra.due}.`,
      };
    case 'derived':
      return {
        title: `Tu trámite pasó a otra oficina: ${exp}`,
        message: `Tu trámite pasó de ${extra.from} a ${extra.to}.`,
      };
    case 'approved':
      return { title: `Trámite aprobado: ${exp}`, message: `Tu trámite de ${r.procedure_name} fue aprobado. Estamos emitiendo tu documento.` };
    case 'rejected':
      return { title: `Trámite denegado: ${exp}`, message: `Tu trámite de ${r.procedure_name} fue denegado. Motivo: «${extra.comment}».` };
    case 'issued':
      return {
        title: `Tu documento está listo: ${exp}`,
        message: `Ya puedes descargar tu documento de ${r.procedure_name}. Código de verificación: ${extra.verificationCode}.`,
      };
    default:
      return { title: `Actualización de ${exp}`, message: STATE_LABELS[r.state] };
  }
}

// ---------------------------------------------------------------------------
// Estudiante
// ---------------------------------------------------------------------------

export async function createRequest(user, { procedureId, reason }) {
  const result = await tx(async (client) => {
    const { rows: procs } = await client.query('SELECT * FROM procedures WHERE id = $1 AND is_active', [procedureId]);
    const proc = procs[0];
    if (!proc) throw new HttpError(404, 'Ese procedimiento no existe o no está disponible.');
    const route = await loadRoute(client, proc.id);
    if (route.length === 0) throw new HttpError(422, 'Este procedimiento no tiene una ruta de oficinas configurada.');

    const { rows: seq } = await client.query("SELECT nextval('request_code_seq') AS n");
    const code = `EXP-${new Date().getFullYear()}-${String(seq[0].n).padStart(6, '0')}`;
    const firstOffice = route[0].office_id;

    const { rows } = await client.query(
      `INSERT INTO requests (code, user_id, procedure_id, current_office_id, reason)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [code, user.id, proc.id, firstOffice, reason ?? null],
    );
    const request = { ...rows[0], procedure_name: proc.name, cost: proc.cost, duration_days: proc.duration_days };
    await addMovement(client, {
      requestId: request.id, action: 'register', fromState: null, toState: STATES.REGISTERED,
      fromOffice: null, toOffice: firstOffice, actorId: user.id,
    });

    let paymentCode = null;
    if (Number(proc.cost) > 0) {
      paymentCode = `TUPA-${randomDigits(8)}`;
      await client.query(
        `INSERT INTO payments (request_id, payment_code, amount, expires_at) VALUES ($1,$2,$3, NOW() + INTERVAL '72 hours')`,
        [request.id, paymentCode, proc.cost],
      );
    }
    return { request, paymentCode, free: Number(proc.cost) === 0 };
  });

  await notify(user.id, result.request.id, noticeFor('registered', result.request, { paymentCode: result.paymentCode }));
  // Trámite gratuito: el plazo empieza de inmediato.
  if (result.free) await startProcessing(result.request.id, user.id, null);
  return result.request;
}

/**
 * Pasarela de pago simulada (representa al sistema de recaudación).
 * Registra la operación como lo haría el banco y devuelve el número de operación.
 */
export async function simulateBankPayment(paymentCode) {
  const { rows } = await query(`SELECT * FROM payments WHERE payment_code = $1`, [paymentCode]);
  const payment = rows[0];
  if (!payment) throw new HttpError(404, 'Ese código de pago no existe.');
  if (payment.status !== 'pending') throw new HttpError(409, 'Ese código de pago ya fue usado.');
  if (new Date(payment.expires_at) < new Date()) throw new HttpError(410, 'El código de pago venció. Genera uno nuevo desde tu trámite.');
  // Si ya se pagó en la caja pero aún no se validó en la plataforma, se devuelve la misma operación.
  const prev = await query('SELECT operation_number FROM bank_operations WHERE payment_code = $1 ORDER BY paid_at DESC LIMIT 1', [paymentCode]);
  if (prev.rows[0]) return { operationNumber: prev.rows[0].operation_number, amount: payment.amount, paymentCode, repeated: true };
  const operationNumber = randomDigits(8);
  await query(`INSERT INTO bank_operations (operation_number, payment_code, amount) VALUES ($1,$2,$3)`, [
    operationNumber,
    paymentCode,
    payment.amount,
  ]);
  return { operationNumber, amount: payment.amount, paymentCode };
}

/** Valida el pago contra la recaudación (sin voucher) e inicia el plazo legal. */
export async function confirmPayment(user, requestId, operationNumber) {
  await tx(async (client) => {
    const r = await lockRequest(client, requestId);
    if (r.user_id !== user.id) throw new HttpError(403, 'Este expediente no es tuyo.');
    const { rows: pays } = await client.query('SELECT * FROM payments WHERE request_id = $1 FOR UPDATE', [r.id]);
    const payment = pays[0];
    if (!payment) throw new HttpError(422, 'Este trámite no requiere pago.');
    if (payment.status === 'confirmed') throw new HttpError(409, 'El pago ya fue confirmado.');

    // El plazo legal solo debe empezar con el expediente completo.
    const { rows: missing } = await client.query(
      `SELECT q.description FROM requirements q
        WHERE q.procedure_id = $1 AND q.kind = 'document' AND q.is_required
          AND NOT EXISTS (SELECT 1 FROM request_documents d WHERE d.request_id = $2 AND d.requirement_id = q.id)
        ORDER BY q.position`,
      [r.procedure_id, r.id],
    );
    if (missing.length) {
      throw new HttpError(422, `Antes de validar el pago, adjunta: ${missing.map((m) => m.description.toLowerCase()).join('; ')}.`);
    }

    const { rows: ops } = await client.query('SELECT * FROM bank_operations WHERE operation_number = $1', [operationNumber]);
    const op = ops[0];
    if (!op || op.payment_code !== payment.payment_code) {
      throw new HttpError(422, 'No encontramos ese número de operación para tu código de pago. Revisa el número e inténtalo de nuevo.');
    }
    if (Number(op.amount) !== Number(payment.amount)) {
      throw new HttpError(422, `El monto pagado (S/ ${Number(op.amount).toFixed(2)}) no coincide con el del trámite (S/ ${Number(payment.amount).toFixed(2)}).`);
    }
    const { rows: used } = await client.query('SELECT 1 FROM payments WHERE operation_number = $1', [operationNumber]);
    if (used.length) throw new HttpError(409, 'Ese número de operación ya se usó en otro trámite.');

    await client.query(
      `UPDATE payments SET status = 'confirmed', operation_number = $1, confirmed_at = NOW() WHERE id = $2`,
      [operationNumber, payment.id],
    );
  });
  await startProcessing(requestId, user.id, 'Pago validado con la recaudación');
}

/** Transición registered -> under_review: fija inicio y vencimiento del plazo. */
async function startProcessing(requestId, actorId, comment) {
  const holidays = await getHolidays();
  const ctx = await tx(async (client) => {
    const r = await lockRequest(client, requestId);
    const next = transition(r.state, ACTIONS.CONFIRM_PAYMENT);
    const start = today();
    const due = addBusinessDays(start, r.duration_days, holidays);
    await client.query(
      `UPDATE requests SET state = $1, started_at = $2, due_date = $3, updated_at = NOW() WHERE id = $4`,
      [next, start, due, r.id],
    );
    await addMovement(client, {
      requestId: r.id, action: ACTIONS.CONFIRM_PAYMENT, fromState: r.state, toState: next,
      fromOffice: r.current_office_id, toOffice: r.current_office_id, actorId, comment,
    });
    const { rows: off } = await client.query('SELECT name FROM offices WHERE id = $1', [r.current_office_id]);
    const { rows: docReqs } = await client.query(
      `SELECT COUNT(*) AS n FROM requirements WHERE procedure_id = $1 AND kind = 'document' AND is_required`,
      [r.procedure_id],
    );
    return { r, due, office: off[0].name, needsDocs: docReqs[0].n > 0 };
  });
  await notify(ctx.r.user_id, requestId, noticeFor('paid', ctx.r, { office: ctx.office, due: formatDate(ctx.due) }));

  // Aprobación automática (cero contacto): si el TUPA la permite y no exige documentos.
  if (ctx.r.approval_type === 'automatic' && !ctx.needsDocs) {
    await officeAction(null, requestId, ACTIONS.APPROVE, { comment: 'Aprobación automática según TUPA' });
    await officeAction(null, requestId, ACTIONS.ISSUE, {});
  }
}

export async function addDocument(user, requestId, file, requirementId) {
  const { rows } = await query('SELECT * FROM requests WHERE id = $1', [requestId]);
  const r = rows[0];
  if (!r) throw new HttpError(404, 'No encontramos ese expediente.');
  if (r.user_id !== user.id) throw new HttpError(403, 'Este expediente no es tuyo.');
  if (![STATES.REGISTERED, STATES.UNDER_REVIEW, STATES.OBSERVED].includes(r.state)) {
    throw new HttpError(409, 'Ya no se pueden agregar documentos a este expediente.');
  }
  if (requirementId) {
    const { rows: req } = await query('SELECT 1 FROM requirements WHERE id = $1 AND procedure_id = $2', [requirementId, r.procedure_id]);
    if (!req.length) throw new HttpError(422, 'Ese requisito no corresponde a este procedimiento.');
  }
  const { rows: doc } = await query(
    `INSERT INTO request_documents (request_id, requirement_id, file_name, stored_name, mime_type, file_size)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, file_name, mime_type, file_size, requirement_id, uploaded_at`,
    [r.id, requirementId ?? null, file.originalname.slice(0, 200), file.filename, file.mimetype, file.size],
  );
  return doc[0];
}

/** El estudiante corrige lo observado: observed -> under_review, se descuenta la pausa. */
export async function resubmit(user, requestId, comment) {
  const holidays = await getHolidays();
  const ctx = await tx(async (client) => {
    const r = await lockRequest(client, requestId);
    if (r.user_id !== user.id) throw new HttpError(403, 'Este expediente no es tuyo.');
    const next = transition(r.state, ACTIONS.RESUBMIT);
    const paused = r.paused_since ? Math.max(0, businessDaysBetween(r.paused_since, today(), holidays)) : 0;
    const due = r.due_date ? addBusinessDays(r.due_date, paused, holidays) : null;
    await client.query(
      `UPDATE requests SET state = $1, paused_since = NULL, paused_days = paused_days + $2,
              due_date = $3, observation = NULL, updated_at = NOW() WHERE id = $4`,
      [next, paused, due, r.id],
    );
    await addMovement(client, {
      requestId: r.id, action: ACTIONS.RESUBMIT, fromState: r.state, toState: next,
      fromOffice: r.current_office_id, toOffice: r.current_office_id, actorId: user.id,
      comment: comment || 'Corrección enviada por el estudiante',
    });
    const { rows: off } = await client.query('SELECT name FROM offices WHERE id = $1', [r.current_office_id]);
    return { r, due, office: off[0].name };
  });
  await notify(ctx.r.user_id, requestId, noticeFor('resubmitted', ctx.r, { office: ctx.office, due: formatDate(ctx.due) }));
}

// ---------------------------------------------------------------------------
// Oficina
// ---------------------------------------------------------------------------

/**
 * Acción de una oficina sobre un expediente.
 * staff = null significa acción automática del sistema.
 */
export async function officeAction(staff, requestId, action, { comment, toOfficeId } = {}) {
  const holidays = await getHolidays();
  const ctx = await tx(async (client) => {
    const r = await lockRequest(client, requestId);
    if (staff && staff.role === 'office' && staff.office_id !== r.current_office_id) {
      throw new HttpError(403, 'Este expediente no está en tu oficina.');
    }
    const next = transition(r.state, action); // AFD: rechaza cualquier transición inválida
    const route = await loadRoute(client, r.procedure_id);
    const graph = RouteGraph.fromSteps(route);
    const officeName = (id) => route.find((s) => s.office_id === id)?.name;
    const upd = { state: next, current_office_id: r.current_office_id };
    let event = action;
    const extra = { comment, office: officeName(r.current_office_id) };

    switch (action) {
      case ACTIONS.OBSERVE:
        if (!comment?.trim()) throw new HttpError(422, 'Escribe qué debe corregir el estudiante.');
        upd.paused_since = today();
        upd.observation = comment.trim();
        event = 'observed';
        break;
      case ACTIONS.DERIVE: {
        const target = toOfficeId ? Number(toOfficeId) : graph.next(r.current_office_id);
        if (!target) throw new HttpError(422, 'Esta es la última oficina de la ruta: aprueba o deniega el trámite.');
        if (!graph.hasEdge(r.current_office_id, target) && staff?.role !== 'admin') {
          throw new HttpError(422, 'Esa oficina no es la siguiente en la ruta de este procedimiento.');
        }
        upd.current_office_id = target;
        extra.from = officeName(r.current_office_id);
        extra.to = officeName(target) ?? 'otra oficina';
        event = 'derived';
        break;
      }
      case ACTIONS.RECEIVE:
        event = null; // movimiento interno, sin aviso
        break;
      case ACTIONS.APPROVE:
        if (graph.next(r.current_office_id) && staff && staff.role !== 'admin') {
          throw new HttpError(422, 'Antes de aprobar, deriva el trámite a la siguiente oficina de la ruta.');
        }
        event = 'approved';
        break;
      case ACTIONS.REJECT:
        if (!comment?.trim()) throw new HttpError(422, 'Escribe el motivo por el que se deniega.');
        upd.finished_at = new Date();
        upd.observation = null;
        upd.paused_since = null;
        event = 'rejected';
        break;
      case ACTIONS.ISSUE: {
        const { rows: holder } = await client.query('SELECT full_name, dni, code FROM users WHERE id = $1', [r.user_id]);
        const doc = {
          verification_code: newVerificationCode(),
          request_code: r.code,
          procedure_name: r.procedure_name,
          holder_name: holder[0].full_name,
          holder_id: holder[0].code ?? holder[0].dni ?? '-',
          issued_at: new Date(),
        };
        const s = seal(doc, config.sealSecret);
        await client.query(
          `INSERT INTO issued_documents (request_id, verification_code, sha256, signature, holder_name, holder_id, procedure_name, issued_by, issued_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [r.id, doc.verification_code, s.sha256, s.signature, doc.holder_name, doc.holder_id, doc.procedure_name, staff?.id ?? null, doc.issued_at],
        );
        upd.finished_at = new Date();
        extra.verificationCode = doc.verification_code;
        event = 'issued';
        break;
      }
      default:
        throw new HttpError(422, 'Acción no reconocida.');
    }

    const sets = Object.keys(upd).map((k, i) => `${k} = $${i + 1}`);
    await client.query(`UPDATE requests SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${sets.length + 1}`, [
      ...Object.values(upd),
      r.id,
    ]);
    await addMovement(client, {
      requestId: r.id, action, fromState: r.state, toState: next,
      fromOffice: r.current_office_id, toOffice: upd.current_office_id, actorId: staff?.id ?? null,
      comment: comment ?? null,
    });
    return { r, event, extra };
  });

  if (ctx.event) await notify(ctx.r.user_id, requestId, noticeFor(ctx.event, ctx.r, ctx.extra));
  return ctx;
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** Detalle completo del expediente para el estudiante o la oficina. */
export async function getRequestDetail(id) {
  const holidays = await getHolidays();
  const { rows } = await query(
    `SELECT r.*, p.code AS procedure_code, p.name AS procedure_name, p.cost, p.duration_days, p.approval_type,
            o.name AS office_name, u.full_name AS applicant_name, u.code AS applicant_code, u.email AS applicant_email,
            u.school AS applicant_school
       FROM requests r
       JOIN procedures p ON p.id = r.procedure_id
       JOIN offices o ON o.id = r.current_office_id
       JOIN users u ON u.id = r.user_id
      WHERE r.id = $1`,
    [id],
  );
  const r = rows[0];
  if (!r) return null;

  const [movements, documents, payment, route, requirements, issued] = await Promise.all([
    query(
      `SELECT m.*, fo.name AS from_office, tof.name AS to_office, a.full_name AS actor_name
         FROM request_movements m
         LEFT JOIN offices fo ON fo.id = m.from_office_id
         LEFT JOIN offices tof ON tof.id = m.to_office_id
         LEFT JOIN users a ON a.id = m.actor_id
        WHERE m.request_id = $1 ORDER BY m.created_at, m.id`,
      [id],
    ),
    query(
      `SELECT d.id, d.file_name, d.mime_type, d.file_size, d.uploaded_at, d.requirement_id, q.description AS requirement
         FROM request_documents d LEFT JOIN requirements q ON q.id = d.requirement_id
        WHERE d.request_id = $1 ORDER BY d.uploaded_at`,
      [id],
    ),
    query('SELECT payment_code, operation_number, amount, status, expires_at, confirmed_at FROM payments WHERE request_id = $1', [id]),
    query(
      `SELECT r.step, r.office_id, o.name, o.short_name FROM procedure_routes r JOIN offices o ON o.id = r.office_id
        WHERE r.procedure_id = $1 ORDER BY r.step`,
      [r.procedure_id],
    ),
    query('SELECT id, position, description, kind, is_required FROM requirements WHERE procedure_id = $1 ORDER BY position', [
      r.procedure_id,
    ]),
    query('SELECT verification_code, issued_at FROM issued_documents WHERE request_id = $1', [id]),
  ]);

  const paused = r.state === STATES.OBSERVED;
  const daysLeft =
    r.due_date && !r.finished_at ? businessDaysBetween(paused ? r.paused_since : today(), r.due_date, holidays) : null;
  const graph = RouteGraph.fromSteps(route.rows);

  return {
    ...r,
    state_label: STATE_LABELS[r.state],
    days_left: daysLeft,
    deadline: r.finished_at ? 'done' : paused ? 'paused' : deadlineStatus(r.due_date, new Date(), holidays),
    available_actions: availableActions(r.state),
    next_office_id: graph.next(r.current_office_id),
    movements: movements.rows,
    documents: documents.rows,
    payment: payment.rows[0] ?? null,
    route: route.rows,
    requirements: requirements.rows,
    issued: issued.rows[0] ?? null,
  };
}
