/**
 * Datos de ejemplo para probar la plataforma en local.
 * Los montos y plazos son referenciales: el administrador los actualiza desde
 * «Mantenimiento» con los valores del TUPA vigente.
 * Cada expediente de ejemplo se construye aplicando el mismo autómata y el mismo
 * grafo de oficinas que usa la aplicación, así que todos los historiales son válidos.
 */
import bcrypt from 'bcryptjs';
import { transition, ACTIONS, STATES } from '../src/core/automata.js';
import { RouteGraph } from '../src/core/routeGraph.js';
import { addBusinessDays, businessDaysBetween, toISODate, isBusinessDay } from '../src/core/businessDays.js';
import { seal, newVerificationCode } from '../src/core/integrity.js';
import { config } from '../src/config.js';

export const DEMO_ACCOUNTS = {
  admin: { email: 'admin@tupa.test', password: 'Admin1234' },
  office: { email: 'tramite@tupa.test', password: 'Oficina123' },
  student: { email: 'lucia@tupa.test', password: 'Estudiante123' },
};

const OFFICES = [
  ['Unidad de Trámite Documentario', 'Trámite Documentario', 'tramite@tupa.test'],
  ['Dirección de Servicios Académicos', 'Servicios Académicos', 'academicos@tupa.test'],
  ['Unidad de Centro de Cómputo', 'Centro de Cómputo', 'computo@tupa.test'],
  ['Escuela Profesional de Ingeniería Informática y de Sistemas', 'Escuela de Informática', 'escuela.informatica@tupa.test'],
  ['Facultad de Ingeniería Eléctrica, Electrónica, Informática y Mecánica', 'Facultad FIEEIM', 'facultad.fieeim@tupa.test'],
  ['Secretaría General', 'Secretaría General', 'secretaria@tupa.test'],
  ['Escuela de Posgrado', 'Posgrado', 'posgrado@tupa.test'],
];
// Índices de oficina (1-based, coinciden con el id SERIAL)
const UTD = 1, DSA = 2, UCC = 3, EPIIS = 4, FAC = 5, SG = 6, EPG = 7;

const PAY = { description: 'Pago por derecho de trámite (se valida en la plataforma)', kind: 'payment' };

const PROCEDURES = [
  { code: 'TUPA-001', name: 'Constancia de matrícula', category: 'Constancias', cost: 16, days: 3, approval: 'automatic',
    description: 'Acredita que estás matriculado en el semestre académico vigente. Se emite al instante con código QR.',
    reqs: [PAY, { description: 'Estar matriculado en el semestre vigente (se verifica en el sistema)', kind: 'auto_check' }], route: [UTD] },
  { code: 'TUPA-002', name: 'Constancia de estudios', category: 'Constancias', cost: 16, days: 3, approval: 'automatic',
    description: 'Acredita los semestres que cursaste en la universidad.',
    reqs: [PAY, { description: 'Tener al menos un semestre cursado (se verifica en el sistema)', kind: 'auto_check' }], route: [UTD] },
  { code: 'TUPA-003', name: 'Constancia de tercio, quinto o décimo superior', category: 'Constancias', cost: 20, days: 5, approval: 'prior_evaluation',
    description: 'Indica tu ubicación en el cuadro de méritos de tu promoción.',
    reqs: [PAY], route: [DSA] },
  { code: 'TUPA-004', name: 'Certificado de estudios', category: 'Certificados', cost: 38, days: 7, approval: 'prior_evaluation',
    description: 'Detalla las asignaturas aprobadas, con notas y créditos, por semestre.',
    reqs: [PAY, { description: 'Fotografía tamaño carné, a color y con fondo blanco', kind: 'document' }], route: [UTD, DSA] },
  { code: 'TUPA-005', name: 'Ficha de seguimiento académico', category: 'Certificados', cost: 10, days: 1, approval: 'automatic',
    description: 'Historial de tus notas por semestre, emitido por el Centro de Cómputo.',
    reqs: [PAY], route: [UCC] },
  { code: 'TUPA-006', name: 'Convalidación de asignaturas', category: 'Matrícula', cost: 15, days: 10, approval: 'prior_evaluation',
    description: 'Reconoce asignaturas aprobadas en otra carrera o universidad.',
    reqs: [PAY, { description: 'Sílabos visados de las asignaturas a convalidar', kind: 'document' },
      { description: 'Certificado de estudios de la institución de origen', kind: 'document' }], route: [UTD, EPIIS, FAC] },
  { code: 'TUPA-007', name: 'Reserva de matrícula', category: 'Matrícula', cost: 20, days: 5, approval: 'prior_evaluation',
    description: 'Conserva tu vacante cuando no puedes matricularte en un semestre.',
    reqs: [PAY, { description: 'Documento que sustenta el motivo (constancia de trabajo, certificado médico u otro)', kind: 'document' }], route: [UTD, DSA] },
  { code: 'TUPA-008', name: 'Reactualización de matrícula', category: 'Matrícula', cost: 25, days: 5, approval: 'prior_evaluation',
    description: 'Retoma tus estudios después de una reserva o de un semestre sin matrícula.',
    reqs: [PAY], route: [UTD, DSA] },
  { code: 'TUPA-009', name: 'Grado académico de bachiller', category: 'Grados y títulos', cost: 450, days: 30, approval: 'prior_evaluation',
    description: 'Otorga el grado de bachiller al concluir el plan de estudios.',
    reqs: [PAY, { description: 'Constancia de egresado', kind: 'document' },
      { description: 'Certificado de conocimiento de idioma extranjero', kind: 'document' },
      { description: 'Trabajo de investigación aprobado (PDF)', kind: 'document' }], route: [UTD, EPIIS, FAC, SG] },
  { code: 'TUPA-010', name: 'Título profesional', category: 'Grados y títulos', cost: 520, days: 30, approval: 'prior_evaluation',
    description: 'Otorga el título profesional tras la sustentación de tesis o la modalidad aprobada.',
    reqs: [PAY, { description: 'Diploma o constancia de grado de bachiller', kind: 'document' },
      { description: 'Tesis aprobada y acta de sustentación (PDF)', kind: 'document' }], route: [UTD, EPIIS, FAC, SG] },
  { code: 'TUPA-011', name: 'Duplicado de carné universitario', category: 'Servicios', cost: 15, days: 10, approval: 'prior_evaluation',
    description: 'Nuevo carné por pérdida o deterioro.',
    reqs: [PAY, { description: 'Fotografía tamaño carné, a color y con fondo blanco', kind: 'document' }], route: [UCC] },
  { code: 'TUPA-012', name: 'Constancia de egresado', category: 'Constancias', cost: 30, days: 5, approval: 'prior_evaluation',
    description: 'Acredita que concluiste el plan de estudios de tu escuela profesional.',
    reqs: [PAY], route: [UTD, EPIIS] },
  { code: 'TUPA-013', name: 'Constancia de no adeudo a biblioteca', category: 'Servicios', cost: 0, days: 2, approval: 'automatic',
    description: 'Acredita que no tienes libros pendientes de devolución. Trámite gratuito.',
    reqs: [{ description: 'No tener préstamos pendientes (se verifica en el sistema)', kind: 'auto_check' }], route: [UTD] },
  { code: 'TUPA-014', name: 'Grado académico de maestro', category: 'Posgrado', cost: 980, days: 30, approval: 'prior_evaluation',
    description: 'Otorga el grado de maestro tras la sustentación de la tesis de maestría.',
    reqs: [PAY, { description: 'Tesis de maestría aprobada (PDF)', kind: 'document' }], route: [EPG, SG] },
];

/** Feriados nacionales del Perú 2026-2027 y el regional del Cusco (Inti Raymi). */
const HOLIDAYS = [
  ['2026-01-01', 'Año Nuevo'], ['2026-04-02', 'Jueves Santo'], ['2026-04-03', 'Viernes Santo'], ['2026-05-01', 'Día del Trabajo'],
  ['2026-06-07', 'Batalla de Arica y Día de la Bandera'], ['2026-06-24', 'Inti Raymi (Cusco)'], ['2026-06-29', 'San Pedro y San Pablo'],
  ['2026-07-23', 'Día de la Fuerza Aérea del Perú'], ['2026-07-28', 'Fiestas Patrias'], ['2026-07-29', 'Fiestas Patrias'],
  ['2026-08-06', 'Batalla de Junín'], ['2026-08-30', 'Santa Rosa de Lima'], ['2026-10-08', 'Combate de Angamos'],
  ['2026-11-01', 'Día de Todos los Santos'], ['2026-12-08', 'Inmaculada Concepción'], ['2026-12-09', 'Batalla de Ayacucho'],
  ['2026-12-25', 'Navidad'], ['2027-01-01', 'Año Nuevo'], ['2027-03-25', 'Jueves Santo'], ['2027-03-26', 'Viernes Santo'],
  ['2027-05-01', 'Día del Trabajo'], ['2027-06-07', 'Batalla de Arica y Día de la Bandera'], ['2027-06-24', 'Inti Raymi (Cusco)'],
  ['2027-06-29', 'San Pedro y San Pablo'], ['2027-07-23', 'Día de la Fuerza Aérea del Perú'], ['2027-07-28', 'Fiestas Patrias'],
  ['2027-07-29', 'Fiestas Patrias'], ['2027-08-06', 'Batalla de Junín'], ['2027-08-30', 'Santa Rosa de Lima'],
  ['2027-10-08', 'Combate de Angamos'], ['2027-11-01', 'Día de Todos los Santos'], ['2027-12-08', 'Inmaculada Concepción'],
  ['2027-12-09', 'Batalla de Ayacucho'], ['2027-12-25', 'Navidad'],
];

const SCHOOLS = [
  'Escuela Profesional de Ingeniería Informática y de Sistemas',
  'Escuela Profesional de Ingeniería Civil',
  'Escuela Profesional de Derecho',
  'Escuela Profesional de Economía',
  'Escuela Profesional de Enfermería',
];

const STUDENTS = [
  { full_name: 'Emmi Daniela Huaman Tairo', code: '200101', dni: '70011223', email: 'lucia@tupa.test', school: SCHOOLS[0], phone: '987654321', whatsapp: true },
  { full_name: 'Diego Huamán Ccori', code: '190245', dni: '70022334', email: 'diego@tupa.test', school: SCHOOLS[1], phone: null, whatsapp: false },
  { full_name: 'Valeria Condori Apaza', code: '210377', dni: '70033445', email: 'valeria@tupa.test', school: SCHOOLS[0], phone: '912345678', whatsapp: true },
  { full_name: 'Renzo Mamani Quispe', code: '180512', dni: '70044556', email: 'renzo@tupa.test', school: SCHOOLS[2], phone: null, whatsapp: false },
  { full_name: 'Milagros Ttito Huallpa', code: '200688', dni: '70055667', email: 'milagros@tupa.test', school: SCHOOLS[3], phone: null, whatsapp: false },
  { full_name: 'Jhon Ccahuana Puma', code: '220154', dni: '70066778', email: 'jhon@tupa.test', school: SCHOOLS[4], phone: null, whatsapp: false },
];

const STAFF = [
  ['Marcus Geuseppe Meza Zamalloa', 'tramite@tupa.test', UTD],
  ['Orlando Clemente Lopez', 'academicos@tupa.test', DSA],
  ['Karina Loayza Cusi', 'computo@tupa.test', UCC],
  ['Wilber Chávez Rojas', 'escuela.informatica@tupa.test', EPIIS],
  ['Elena Pacheco Zúñiga', 'facultad.fieeim@tupa.test', FAC],
  ['Héctor Salas Cárdenas', 'secretaria@tupa.test', SG],
  ['Nancy Ochoa Farfán', 'posgrado@tupa.test', EPG],
];

/** Generador pseudoaleatorio determinista para que los datos de ejemplo sean siempre los mismos. */
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Fecha y hora en un día hábil a `daysAgo` días hábiles de hoy. */
function businessDayAgo(daysAgo, holidays, hour = 9, minute = 0) {
  const d = new Date();
  let n = 0;
  while (n < daysAgo) {
    d.setDate(d.getDate() - 1);
    if (isBusinessDay(d, holidays)) n++;
  }
  d.setHours(hour, minute, 0, 0);
  return d;
}

function plusBusinessDays(date, n, holidays, hour) {
  if (n === 0) {
    const d = new Date(date);
    if (hour !== undefined) d.setHours(hour, d.getMinutes() + 7);
    return d;
  }
  const iso = addBusinessDays(toISODate(date), n, holidays);
  const [y, m, dd] = iso.split('-').map(Number);
  return new Date(y, m - 1, dd, hour ?? 10, 15 + (n % 40));
}

export async function seed(client, { log = console.log } = {}) {
  const holidaySet = new Set(HOLIDAYS.map((h) => h[0]));
  const rand = rng(20262);

  for (const [name, short, email] of OFFICES) {
    await client.query('INSERT INTO offices (name, short_name, email) VALUES ($1,$2,$3)', [name, short, email]);
  }
  for (const [date, desc] of HOLIDAYS) await client.query('INSERT INTO holidays VALUES ($1,$2)', [date, desc]);

  const procIds = {};
  for (const p of PROCEDURES) {
    const { rows } = await client.query(
      `INSERT INTO procedures (code, name, description, category, cost, duration_days, approval_type, legal_basis)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [p.code, p.name, p.description, p.category, p.cost, p.days, p.approval, 'TUPA de la UNSAAC (monto y plazo referenciales)'],
    );
    procIds[p.code] = rows[0].id;
    for (const [i, r] of p.reqs.entries()) {
      await client.query('INSERT INTO requirements (procedure_id, position, description, kind) VALUES ($1,$2,$3,$4)', [rows[0].id, i + 1, r.description, r.kind]);
    }
    for (const [i, office] of p.route.entries()) {
      await client.query('INSERT INTO procedure_routes VALUES ($1,$2,$3)', [rows[0].id, i + 1, office]);
    }
  }

  const hashAdmin = await bcrypt.hash(DEMO_ACCOUNTS.admin.password, 10);
  const hashOffice = await bcrypt.hash(DEMO_ACCOUNTS.office.password, 10);
  const hashStudent = await bcrypt.hash(DEMO_ACCOUNTS.student.password, 10);

  await client.query(
    `INSERT INTO users (full_name, email, role, password_hash) VALUES ('Administración TUPA', $1, 'admin', $2)`,
    [DEMO_ACCOUNTS.admin.email, hashAdmin],
  );
  const staffIds = {};
  for (const [name, email, office] of STAFF) {
    const { rows } = await client.query(
      `INSERT INTO users (full_name, email, role, office_id, password_hash) VALUES ($1,$2,'office',$3,$4) RETURNING id`,
      [name, email, office, hashOffice],
    );
    staffIds[office] = rows[0].id;
  }
  const studentIds = [];
  for (const s of STUDENTS) {
    const { rows } = await client.query(
      `INSERT INTO users (full_name, code, dni, email, school, phone, role, password_hash)
       VALUES ($1,$2,$3,$4,$5,$6,'student',$7) RETURNING id`,
      [s.full_name, s.code, s.dni, s.email, s.school, s.phone, hashStudent],
    );
    studentIds.push(rows[0].id);
    await client.query(
      `INSERT INTO notification_preferences (user_id, email_enabled, whatsapp_enabled, whatsapp_consent_at)
       VALUES ($1, TRUE, $2, CASE WHEN $2 THEN NOW() END)`,
      [rows[0].id, s.whatsapp],
    );
  }
  const userIds = await client.query('SELECT id FROM users WHERE role = $1', ['admin']);
  for (const id of [userIds.rows[0].id, ...Object.values(staffIds)]) {
    await client.query('INSERT INTO notification_preferences (user_id) VALUES ($1)', [id]);
  }

  let seq = 4800;
  const summary = [];

  /**
   * Crea un expediente aplicando una secuencia de acciones.
   * steps: [{ a: acción, d: días hábiles después del registro, c: comentario }]
   */
  async function makeRequest({ student, proc, ago, steps = [], reason = 'Trámite personal', notify = false, docs = [] }) {
    const p = PROCEDURES.find((x) => x.code === proc);
    const graph = RouteGraph.fromSteps(p.route.map((office_id, i) => ({ step: i + 1, office_id })));
    const created = businessDayAgo(ago, holidaySet, 8 + Math.floor(rand() * 8), Math.floor(rand() * 59));
    const code = `EXP-${created.getFullYear()}-${String(seq++).padStart(6, '0')}`;
    const userId = studentIds[student];

    let state = STATES.REGISTERED;
    let office = graph.start;
    let started = null, due = null, pausedSince = null, pausedDays = 0, finished = null, observation = null;
    const movements = [{ action: 'register', from: null, to: state, fo: null, too: office, at: created, actor: userId }];
    let paymentConfirmedAt = null;
    let issuedAt = null;

    for (const step of steps) {
      const at = plusBusinessDays(created, step.d, holidaySet, step.d === 0 ? undefined : 9 + Math.floor(rand() * 7));
      const next = transition(state, step.a);
      const fromOffice = office;
      let actor = staffIds[office];
      switch (step.a) {
        case ACTIONS.CONFIRM_PAYMENT:
          started = toISODate(at);
          due = addBusinessDays(started, p.days, holidaySet);
          paymentConfirmedAt = at;
          actor = userId;
          break;
        case ACTIONS.OBSERVE:
          pausedSince = toISODate(at);
          observation = step.c;
          break;
        case ACTIONS.RESUBMIT: {
          const paused = Math.max(0, businessDaysBetween(pausedSince, toISODate(at), holidaySet));
          pausedDays += paused;
          due = addBusinessDays(due, paused, holidaySet);
          pausedSince = null;
          observation = null;
          actor = userId;
          break;
        }
        case ACTIONS.DERIVE:
          office = graph.next(office);
          break;
        case ACTIONS.REJECT:
          finished = at;
          break;
        case ACTIONS.ISSUE:
          finished = at;
          issuedAt = at;
          break;
        default:
          break;
      }
      movements.push({ action: step.a, from: state, to: next, fo: fromOffice, too: office, at, actor, comment: step.c ?? null });
      state = next;
    }

    const { rows } = await client.query(
      `INSERT INTO requests (code, user_id, procedure_id, current_office_id, state, reason, observation, started_at, due_date,
                             paused_since, paused_days, finished_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [code, userId, procIds[proc], office, state, reason, observation, started, due, pausedSince, pausedDays, finished,
        created, movements.at(-1).at],
    );
    const requestId = rows[0].id;
    for (const m of movements) {
      await client.query(
        `INSERT INTO request_movements (request_id, action, from_state, to_state, from_office_id, to_office_id, actor_id, comment, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [requestId, m.action, m.from, m.to, m.fo, m.too, m.actor, m.comment ?? (m.action === 'confirm_payment' ? 'Pago validado con la recaudación' : null), m.at],
      );
    }

    if (p.cost > 0) {
      const payCode = `TUPA-${String(10000000 + Math.floor(rand() * 89999999))}`;
      let op = null;
      if (paymentConfirmedAt) {
        op = String(10000000 + Math.floor(rand() * 89999999));
        await client.query('INSERT INTO bank_operations VALUES ($1,$2,$3,$4,$5)', [op, payCode, p.cost, 'Agencia bancaria', paymentConfirmedAt]);
      }
      await client.query(
        `INSERT INTO payments (request_id, payment_code, operation_number, amount, status, expires_at, confirmed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [requestId, payCode, op, p.cost, op ? 'confirmed' : 'pending',
          paymentConfirmedAt ? new Date(created.getTime() + 72 * 3600e3) : new Date(Date.now() + 72 * 3600e3), paymentConfirmedAt],
      );
      summary.push({ code, state, payCode: op ? null : payCode });
    } else {
      summary.push({ code, state });
    }

    // Todo expediente con pago validado tiene sus documentos completos (regla de la plataforma).
    if (!docs.length && paymentConfirmedAt !== null) {
      p.reqs.forEach((r, i) => {
        if (r.kind !== 'document') return;
        const photo = /foto/i.test(r.description);
        docs.push(photo
          ? { position: i + 1, name: 'foto_carne.jpg', stored: 'demo-foto.jpg', mime: 'image/jpeg', size: 182340 }
          : { position: i + 1, name: `${r.description.split(' ').slice(0, 3).join('_').toLowerCase()}.pdf`, stored: 'demo-certificado.pdf', mime: 'application/pdf', size: 402880 });
      });
    }
    for (const d of docs) {
      const reqRow = await client.query('SELECT id FROM requirements WHERE procedure_id = $1 AND position = $2', [procIds[proc], d.position]);
      await client.query(
        `INSERT INTO request_documents (request_id, requirement_id, file_name, stored_name, mime_type, file_size, uploaded_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [requestId, reqRow.rows[0]?.id ?? null, d.name, d.stored, d.mime, d.size, created],
      );
    }

    if (issuedAt) {
      const u = STUDENTS[student];
      const doc = {
        verification_code: newVerificationCode(), request_code: code, procedure_name: p.name,
        holder_name: u.full_name, holder_id: u.code, issued_at: issuedAt,
      };
      const s = seal(doc, config.sealSecret);
      await client.query(
        `INSERT INTO issued_documents (request_id, verification_code, sha256, signature, holder_name, holder_id, procedure_name, issued_by, issued_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [requestId, doc.verification_code, s.sha256, s.signature, doc.holder_name, doc.holder_id, doc.procedure_name, staffIds[office] ?? null, issuedAt],
      );
      summary.at(-1).verification = doc.verification_code;
    }

    if (notify) {
      const titles = {
        register: ['Solicitud registrada', `Registramos tu solicitud de ${p.name}.`],
        confirm_payment: ['Pago confirmado', `Confirmamos tu pago. El plazo legal corre desde hoy (${p.days} días hábiles).`],
        derive: ['Tu trámite pasó a otra oficina', 'Tu trámite avanzó a la siguiente oficina de la ruta.'],
        observe: ['Tu trámite tiene una observación', 'Revisa la observación y corrígela desde la plataforma.'],
        resubmit: ['Corrección recibida', 'Tu trámite volvió a revisión.'],
        approve: ['Trámite aprobado', `Tu trámite de ${p.name} fue aprobado.`],
        issue: ['Tu documento está listo', 'Ya puedes descargar tu documento con código QR.'],
        reject: ['Trámite denegado', 'Revisa el motivo en el detalle del trámite.'],
      };
      for (const m of movements) {
        const t = titles[m.action];
        if (!t) continue;
        const message = m.action === 'observe' ? `${t[1]} «${m.comment}»` : t[1];
        for (const channel of ['in_app', 'email', ...(STUDENTS[student].whatsapp ? ['whatsapp'] : [])]) {
          await client.query(
            `INSERT INTO notifications (user_id, request_id, channel, title, message, status, is_read, created_at, sent_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)`,
            [userId, requestId, channel, `${t[0]}: ${code}`, message, channel === 'in_app' ? 'sent' : 'simulated', m.at < businessDayAgo(3, holidaySet), m.at],
          );
        }
      }
    }
    return { requestId, code };
  }

  const C = ACTIONS;
  const pay = (d = 0) => ({ a: C.CONFIRM_PAYMENT, d });

  // --- Historial de meses anteriores (alimenta los reportes) ---
  const historicPlans = [
    ['TUPA-001', [pay(0), { a: C.APPROVE, d: 0, c: 'Aprobación automática según TUPA' }, { a: C.ISSUE, d: 0 }]],
    ['TUPA-002', [pay(0), { a: C.APPROVE, d: 0, c: 'Aprobación automática según TUPA' }, { a: C.ISSUE, d: 0 }]],
    ['TUPA-004', [pay(1), { a: C.DERIVE, d: 2 }, { a: C.RECEIVE, d: 3 }, { a: C.APPROVE, d: 6 }, { a: C.ISSUE, d: 7 }]],
    ['TUPA-004', [pay(0), { a: C.DERIVE, d: 1 }, { a: C.RECEIVE, d: 1 }, { a: C.OBSERVE, d: 2, c: 'La fotografía adjunta no cumple el fondo blanco. Sube una foto tamaño carné con fondo blanco.' }, { a: C.RESUBMIT, d: 4 }, { a: C.APPROVE, d: 6 }, { a: C.ISSUE, d: 7 }]],
    ['TUPA-005', [pay(0), { a: C.APPROVE, d: 0, c: 'Aprobación automática según TUPA' }, { a: C.ISSUE, d: 0 }]],
    ['TUPA-003', [pay(1), { a: C.APPROVE, d: 3 }, { a: C.ISSUE, d: 4 }]],
    ['TUPA-007', [pay(0), { a: C.DERIVE, d: 1 }, { a: C.RECEIVE, d: 2 }, { a: C.APPROVE, d: 4 }, { a: C.ISSUE, d: 5 }]],
    ['TUPA-006', [pay(1), { a: C.DERIVE, d: 2 }, { a: C.RECEIVE, d: 3 }, { a: C.DERIVE, d: 7 }, { a: C.RECEIVE, d: 8 }, { a: C.APPROVE, d: 12 }, { a: C.ISSUE, d: 13 }]],
    ['TUPA-012', [pay(0), { a: C.DERIVE, d: 1 }, { a: C.RECEIVE, d: 2 }, { a: C.APPROVE, d: 5 }, { a: C.ISSUE, d: 5 }]],
    ['TUPA-008', [pay(0), { a: C.DERIVE, d: 1 }, { a: C.RECEIVE, d: 1 }, { a: C.REJECT, d: 3, c: 'No registra una reserva de matrícula vigente.' }]],
    ['TUPA-011', [pay(1), { a: C.APPROVE, d: 8 }, { a: C.ISSUE, d: 11 }]],
    ['TUPA-013', [pay(0), { a: C.APPROVE, d: 0, c: 'Aprobación automática según TUPA' }, { a: C.ISSUE, d: 0 }]],
  ];
  for (let i = 0; i < 46; i++) {
    const [proc, steps] = historicPlans[Math.floor(rand() * historicPlans.length)];
    await makeRequest({ student: 1 + Math.floor(rand() * 5), proc, ago: 25 + Math.floor(rand() * 95), steps });
  }

  // --- Expedientes en curso para la bandeja de las oficinas ---
  await makeRequest({ student: 1, proc: 'TUPA-004', ago: 9, steps: [pay(0)], reason: 'Postulación a beca' }); // vencido en Trámite Documentario
  await makeRequest({ student: 3, proc: 'TUPA-004', ago: 6, steps: [pay(0)] }); // por vencer
  await makeRequest({ student: 4, proc: 'TUPA-007', ago: 2, steps: [pay(0)] }); // a tiempo
  await makeRequest({ student: 5, proc: 'TUPA-012', ago: 1, steps: [pay(0)] });
  await makeRequest({ student: 2, proc: 'TUPA-009', ago: 14, steps: [pay(0), { a: C.DERIVE, d: 2 }, { a: C.RECEIVE, d: 3 }, { a: C.DERIVE, d: 8 }], reason: 'Obtención del grado' }); // derivado a la Facultad
  await makeRequest({ student: 1, proc: 'TUPA-006', ago: 5, steps: [pay(0), { a: C.DERIVE, d: 1 }, { a: C.RECEIVE, d: 2 }] });
  await makeRequest({ student: 3, proc: 'TUPA-003', ago: 3, steps: [pay(0)] });

  // --- Expedientes de Lucía (cuenta de estudiante de prueba) ---
  const lucia = 0;
  await makeRequest({ student: lucia, proc: 'TUPA-001', ago: 20, notify: true, reason: 'Prácticas preprofesionales',
    steps: [pay(0), { a: C.APPROVE, d: 0, c: 'Aprobación automática según TUPA' }, { a: C.ISSUE, d: 0 }] });
  await makeRequest({ student: lucia, proc: 'TUPA-004', ago: 6, notify: true, reason: 'Postulación a beca',
    docs: [{ position: 2, name: 'foto_carne.jpg', stored: 'demo-foto.jpg', mime: 'image/jpeg', size: 182340 }],
    steps: [pay(0), { a: C.DERIVE, d: 1 }, { a: C.RECEIVE, d: 1 },
      { a: C.OBSERVE, d: 4, c: 'La fotografía adjunta no cumple el fondo blanco. Sube una foto tamaño carné con fondo blanco.' }] });
  await makeRequest({ student: lucia, proc: 'TUPA-006', ago: 8, notify: true, reason: 'Traslado interno',
    docs: [{ position: 2, name: 'silabos_visados.pdf', stored: 'demo-silabos.pdf', mime: 'application/pdf', size: 845120 },
      { position: 3, name: 'certificado_origen.pdf', stored: 'demo-certificado.pdf', mime: 'application/pdf', size: 402880 }],
    steps: [pay(0), { a: C.DERIVE, d: 1 }, { a: C.RECEIVE, d: 2 }] });
  await makeRequest({ student: lucia, proc: 'TUPA-007', ago: 0, notify: true, reason: 'Motivos de trabajo', steps: [] }); // espera pago

  await client.query(`SELECT setval('request_code_seq', $1)`, [seq]);
  log(`[seed] ${OFFICES.length} oficinas, ${PROCEDURES.length} procedimientos, ${STUDENTS.length + STAFF.length + 1} usuarios, ${summary.length} expedientes.`);
  return summary;
}
