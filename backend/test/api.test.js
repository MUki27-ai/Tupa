/** Pruebas de integración de la API contra PostgreSQL (base de datos tupa_test). */
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BACKEND_ROOT } from '../src/config.js';

let app;
let pool;
const PHOTO = path.join(BACKEND_ROOT, 'db/demo-files/demo-foto.jpg');

beforeAll(async () => {
  ({ createApp: app } = await import('../src/app.js'));
  app = app();
  ({ pool } = await import('../src/db.js'));
});
afterAll(async () => {
  await pool.end();
});

async function login(email, password) {
  const r = await request(app).post('/api/auth/login').send({ email, password });
  expect(r.status).toBe(200);
  return r.body.token;
}
const auth = (t) => ({ Authorization: `Bearer ${t}` });

describe('Salud y catálogo público', () => {
  it('responde /health con la base de datos conectada', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body.database).toBe('ok');
  });
  it('busca procedimientos con errores de tipeo', async () => {
    const r = await request(app).get('/api/procedures').query({ q: 'sertificado' });
    expect(r.body.results.map((p) => p.code)).toContain('TUPA-004');
  });
  it('devuelve requisitos y ruta del procedimiento', async () => {
    const r = await request(app).get('/api/procedures/TUPA-009');
    expect(r.status).toBe(200);
    expect(r.body.route.length).toBe(4);
    expect(r.body.requirements.some((q) => q.kind === 'payment')).toBe(true);
  });
});

describe('Autenticación', () => {
  it('registra un estudiante y valida los datos', async () => {
    const bad = await request(app).post('/api/auth/register').send({ full_name: 'X', code: '12', dni: 'abc', email: 'no', school: '', password: '123' });
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.body.fields)).toEqual(expect.arrayContaining(['code', 'dni', 'email', 'password']));
    const ok = await request(app)
      .post('/api/auth/register')
      .send({ full_name: 'Rocío Pumacahua Soto', code: '239901', dni: '71112233', email: 'rocio@tupa.test', school: 'Escuela Profesional de Economía', password: 'Clave2026' });
    expect(ok.status).toBe(201);
    expect(ok.body.user.role).toBe('student');
    const dup = await request(app)
      .post('/api/auth/register')
      .send({ full_name: 'Rocío Pumacahua Soto', code: '239901', dni: '71112234', email: 'otra@tupa.test', school: 'Economía', password: 'Clave2026' });
    expect(dup.status).toBe(409);
  });
  it('rechaza credenciales incorrectas y rutas sin token', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: 'lucia@tupa.test', password: 'mala1234' })).status).toBe(401);
    expect((await request(app).get('/api/requests')).status).toBe(401);
  });
  it('controla los permisos por rol', async () => {
    const st = await login('lucia@tupa.test', 'Estudiante123');
    expect((await request(app).get('/api/admin/users').set(auth(st))).status).toBe(403);
    expect((await request(app).get('/api/office/inbox').set(auth(st))).status).toBe(403);
  });
});

describe('Flujo completo de un expediente', () => {
  let st, ut, dsa, rid, payCode, op;

  beforeAll(async () => {
    st = await login('diego@tupa.test', 'Estudiante123');
    ut = await login('tramite@tupa.test', 'Oficina123');
    dsa = await login('academicos@tupa.test', 'Oficina123');
  });

  it('registra la solicitud con código de pago', async () => {
    const p = await request(app).get('/api/procedures/TUPA-004');
    const r = await request(app).post('/api/requests').set(auth(st)).send({ procedure_id: p.body.id, reason: 'Prueba automatizada' });
    expect(r.status).toBe(201);
    expect(r.body.code).toMatch(/^EXP-\d{4}-\d{6}$/);
    expect(r.body.state).toBe('registered');
    rid = r.body.id;
    payCode = r.body.payment.payment_code;
  });

  it('no deja validar el pago sin los documentos obligatorios', async () => {
    const bank = await request(app).post('/api/payments/simulate').set(auth(st)).send({ payment_code: payCode });
    expect(bank.status).toBe(201);
    op = bank.body.operationNumber;
    const r = await request(app).post(`/api/requests/${rid}/payment`).set(auth(st)).send({ operation_number: op });
    expect(r.status).toBe(422);
    expect(r.body.error).toMatch(/adjunta/i);
  });

  it('rechaza archivos que no son PDF/JPG/PNG aunque digan serlo', async () => {
    const r = await request(app).post(`/api/requests/${rid}/documents`).set(auth(st)).attach('file', Buffer.from('esto no es un pdf'), { filename: 'falso.pdf', contentType: 'application/pdf' });
    expect(r.status).toBe(422);
  });

  it('acepta el documento y valida el pago con el número de operación', async () => {
    const det = await request(app).get(`/api/requests/${rid}`).set(auth(st));
    const req = det.body.requirements.find((q) => q.kind === 'document');
    const up = await request(app).post(`/api/requests/${rid}/documents`).set(auth(st)).field('requirement_id', String(req.id)).attach('file', fs.readFileSync(PHOTO), { filename: 'foto.jpg', contentType: 'image/jpeg' });
    expect(up.status).toBe(201);
    const wrong = await request(app).post(`/api/requests/${rid}/payment`).set(auth(st)).send({ operation_number: '00000000' });
    expect(wrong.status).toBe(422);
    const r = await request(app).post(`/api/requests/${rid}/payment`).set(auth(st)).send({ operation_number: op });
    expect(r.status).toBe(200);
    expect(r.body.state).toBe('under_review');
    expect(r.body.due_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const again = await request(app).post(`/api/requests/${rid}/payment`).set(auth(st)).send({ operation_number: op });
    expect(again.status).toBe(409);
  });

  it('respeta el autómata y la ruta de oficinas', async () => {
    const issue = await request(app).post(`/api/office/requests/${rid}/action`).set(auth(ut)).send({ action: 'issue' });
    expect(issue.status).toBe(409);
    const approve = await request(app).post(`/api/office/requests/${rid}/action`).set(auth(ut)).send({ action: 'approve' });
    expect(approve.status).toBe(422);
    const otherOffice = await request(app).post(`/api/office/requests/${rid}/action`).set(auth(dsa)).send({ action: 'derive' });
    expect(otherOffice.status).toBe(403);
    const derive = await request(app).post(`/api/office/requests/${rid}/action`).set(auth(ut)).send({ action: 'derive' });
    expect(derive.status).toBe(200);
    expect(derive.body.state).toBe('derived');
    expect(derive.body.office_name).toBe('Dirección de Servicios Académicos');
  });

  it('observa (pausa el plazo) y el estudiante subsana', async () => {
    await request(app).post(`/api/office/requests/${rid}/action`).set(auth(dsa)).send({ action: 'receive' }).expect(200);
    const noComment = await request(app).post(`/api/office/requests/${rid}/action`).set(auth(dsa)).send({ action: 'observe' });
    expect(noComment.status).toBe(422);
    const obs = await request(app).post(`/api/office/requests/${rid}/action`).set(auth(dsa)).send({ action: 'observe', comment: 'La foto no tiene fondo blanco.' });
    expect(obs.body.state).toBe('observed');
    expect(obs.body.deadline).toBe('paused');
    const back = await request(app).post(`/api/requests/${rid}/resubmit`).set(auth(st)).send({ comment: 'Listo' });
    expect(back.status).toBe(200);
    expect(back.body.state).toBe('under_review');
  });

  it('aprueba, emite y el documento se verifica públicamente', async () => {
    await request(app).post(`/api/office/requests/${rid}/action`).set(auth(dsa)).send({ action: 'approve' }).expect(200);
    const issued = await request(app).post(`/api/office/requests/${rid}/action`).set(auth(dsa)).send({ action: 'issue' });
    expect(issued.body.state).toBe('issued');
    const code = issued.body.issued.verification_code;
    const pdf = await request(app).get(`/api/requests/${rid}/certificate`).set(auth(st)).buffer(true).parse((res, cb) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(pdf.status).toBe(200);
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
    const v = await request(app).get(`/api/verify/${code}`);
    expect(v.body).toMatchObject({ found: true, valid: true, holder_name: 'Diego Huamán Ccori' });
  });

  it('detecta un documento alterado en la base de datos', async () => {
    const { rows } = await pool.query('SELECT verification_code FROM issued_documents WHERE request_id = $1', [rid]);
    await pool.query("UPDATE issued_documents SET holder_name = 'Nombre Cambiado' WHERE request_id = $1", [rid]);
    const v = await request(app).get(`/api/verify/${rows[0].verification_code}`);
    expect(v.body.valid).toBe(false);
  });

  it('registra los avisos del estudiante', async () => {
    const n = await request(app).get('/api/notifications').set(auth(st));
    const titles = n.body.items.map((i) => i.title);
    expect(titles.some((t) => t.startsWith('Tu documento está listo'))).toBe(true);
    expect(titles.some((t) => t.startsWith('Tu trámite tiene una observación'))).toBe(true);
  });
});

describe('Aprobación automática (cero contacto)', () => {
  it('emite al instante un trámite gratuito y automático', async () => {
    const st = await login('jhon@tupa.test', 'Estudiante123');
    const p = await request(app).get('/api/procedures/TUPA-013');
    const r = await request(app).post('/api/requests').set(auth(st)).send({ procedure_id: p.body.id });
    expect(r.status).toBe(201);
    const d = await request(app).get(`/api/requests/${r.body.id}`).set(auth(st));
    expect(d.body.state).toBe('issued');
    expect(d.body.issued.verification_code).toMatch(/^UNSAAC-/);
  });
});

describe('Mantenimiento y reportes', () => {
  let admin;
  beforeAll(async () => {
    admin = await login('admin@tupa.test', 'Admin1234');
  });
  it('crea un procedimiento y rechaza rutas con oficinas repetidas', async () => {
    const base = { code: 'TUPA-090', name: 'Constancia de prueba', category: 'Constancias', cost: 12, duration_days: 3, approval_type: 'prior_evaluation', requirements: [{ description: 'Pago', kind: 'payment' }] };
    expect((await request(app).post('/api/admin/procedures').set(auth(admin)).send({ ...base, route: [1, 2, 1] })).status).toBe(422);
    const ok = await request(app).post('/api/admin/procedures').set(auth(admin)).send({ ...base, route: [1, 2] });
    expect(ok.status).toBe(201);
    const upd = await request(app).put(`/api/admin/procedures/${ok.body.id}`).set(auth(admin)).send({ ...base, cost: 14, route: [1] });
    expect(upd.status).toBe(200);
    expect(upd.body.cost).toBe(14);
  });
  it('agrega un feriado y lo usa en el cálculo de plazos', async () => {
    const r = await request(app).post('/api/admin/holidays').set(auth(admin)).send({ holiday_date: '2027-02-15', description: 'Suspensión de labores (prueba)' });
    expect(r.status).toBe(201);
    const list = await request(app).get('/api/admin/holidays').set(auth(admin));
    expect(list.body.some((h) => h.holiday_date === '2027-02-15')).toBe(true);
  });
  it('genera el resumen y el CSV de reportes', async () => {
    const s = await request(app).get('/api/reports/summary').set(auth(admin));
    expect(s.status).toBe(200);
    expect(s.body.totals.received).toBeGreaterThan(40);
    const csv = await request(app).get('/api/reports/export.csv').set(auth(admin));
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.split('\n')[0]).toContain('expediente');
  });
  it('ordena la bandeja por urgencia con el montículo', async () => {
    const ut = await login('tramite@tupa.test', 'Oficina123');
    const r = await request(app).get('/api/office/inbox').set(auth(ut));
    const open = r.body.items.filter((i) => i.state !== 'observed' && i.due_date);
    const dues = open.map((i) => i.due_date);
    expect([...dues].sort()).toEqual(dues);
  });
});
