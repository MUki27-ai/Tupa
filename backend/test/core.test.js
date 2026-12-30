/** Pruebas unitarias de la teoría aplicada (src/core). No usan base de datos. */
import { describe, expect, it } from 'vitest';
import { ACTIONS, STATES, accepts, availableActions, canTransition, isFinal, run, transition } from '../src/core/automata.js';
import { MinHeap, inboxCompare } from '../src/core/priorityQueue.js';
import { fuzzySearch, levenshtein, normalize } from '../src/core/fuzzySearch.js';
import { addBusinessDays, businessDaysBetween, deadlineStatus, isBusinessDay } from '../src/core/businessDays.js';
import { RouteGraph } from '../src/core/routeGraph.js';
import { newVerificationCode, seal, verifySeal } from '../src/core/integrity.js';

describe('Autómata finito determinista del expediente', () => {
  it('acepta el camino feliz completo', () => {
    const path = [ACTIONS.CONFIRM_PAYMENT, ACTIONS.DERIVE, ACTIONS.RECEIVE, ACTIONS.APPROVE, ACTIONS.ISSUE];
    expect(run(path)).toBe(STATES.ISSUED);
    expect(accepts(path)).toBe(true);
  });
  it('permite el ciclo observar → subsanar', () => {
    const s = run([ACTIONS.CONFIRM_PAYMENT, ACTIONS.OBSERVE, ACTIONS.RESUBMIT]);
    expect(s).toBe(STATES.UNDER_REVIEW);
  });
  it('rechaza transiciones no definidas con error 409', () => {
    expect(() => transition(STATES.REGISTERED, ACTIONS.APPROVE)).toThrowError(/no permitida/);
    try {
      transition(STATES.ISSUED, ACTIONS.OBSERVE);
    } catch (e) {
      expect(e.status).toBe(409);
    }
    expect(canTransition(STATES.OBSERVED, ACTIONS.APPROVE)).toBe(false);
  });
  it('los estados finales no tienen salidas', () => {
    expect(isFinal(STATES.ISSUED)).toBe(true);
    expect(isFinal(STATES.REJECTED)).toBe(true);
    expect(availableActions(STATES.ISSUED)).toEqual([]);
    expect(availableActions(STATES.UNDER_REVIEW).sort()).toEqual(['approve', 'derive', 'observe', 'reject']);
  });
});

describe('Cola de prioridad (montículo binario mínimo)', () => {
  it('extrae siempre el menor', () => {
    const h = new MinHeap((a, b) => a - b);
    [7, 3, 9, 1, 5, 2, 8].forEach((n) => h.insert(n));
    expect(h.drain()).toEqual([1, 2, 3, 5, 7, 8, 9]);
    expect(h.size).toBe(0);
  });
  it('ordena la bandeja: vence antes primero y los observados al final', () => {
    const items = [
      { code: 'A', state: 'under_review', due_date: '2027-01-20', created_at: '2026-12-01' },
      { code: 'B', state: 'observed', due_date: '2026-12-01', created_at: '2026-11-01' },
      { code: 'C', state: 'under_review', due_date: '2027-01-05', created_at: '2026-12-02' },
      { code: 'D', state: 'derived', due_date: '2027-01-05', created_at: '2026-11-30' },
    ];
    expect(MinHeap.from(items, inboxCompare).drain().map((i) => i.code)).toEqual(['D', 'C', 'A', 'B']);
  });
});

describe('Búsqueda difusa (distancia de Levenshtein)', () => {
  it('calcula la distancia de edición', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('igual', 'igual')).toBe(0);
  });
  it('normaliza tildes y mayúsculas', () => {
    expect(normalize('Matrícula ÁRBOL')).toBe('matricula arbol');
  });
  it('encuentra trámites con errores de tipeo', () => {
    const items = [{ name: 'Constancia de estudios' }, { name: 'Grado académico de bachiller' }, { name: 'Reserva de matrícula' }];
    const names = (q) => fuzzySearch(q, items, (i) => i.name).map((i) => i.name);
    expect(names('constansia')).toContain('Constancia de estudios');
    expect(names('bachiler')).toEqual(['Grado académico de bachiller']);
    expect(names('matricula')).toEqual(['Reserva de matrícula']);
    expect(names('zzzz')).toEqual([]);
  });
});

describe('Aritmética de días hábiles', () => {
  const holidays = new Set(['2026-12-25', '2027-01-01']);
  it('salta fines de semana y feriados', () => {
    expect(isBusinessDay('2026-12-26', holidays)).toBe(false); // sábado
    expect(isBusinessDay('2026-12-25', holidays)).toBe(false); // feriado
    expect(isBusinessDay('2026-12-28', holidays)).toBe(true);
    // Jueves 24 dic + 3 días hábiles: 28, 29, 30
    expect(addBusinessDays('2026-12-24', 3, holidays)).toBe('2026-12-30');
    // 30 dic + 2: 31 dic y 4 ene (1 ene feriado, 2-3 fin de semana)
    expect(addBusinessDays('2026-12-30', 2, holidays)).toBe('2027-01-04');
  });
  it('cuenta días hábiles con signo', () => {
    expect(businessDaysBetween('2026-12-24', '2026-12-30', holidays)).toBe(3);
    expect(businessDaysBetween('2026-12-30', '2026-12-24', holidays)).toBe(-3);
  });
  it('clasifica el plazo como semáforo', () => {
    expect(deadlineStatus('2026-12-28', new Date(2026, 11, 30), holidays)).toBe('overdue');
    expect(deadlineStatus('2026-12-31', new Date(2026, 11, 30), holidays)).toBe('warning');
    expect(deadlineStatus('2027-01-15', new Date(2026, 11, 30), holidays)).toBe('ok');
    expect(deadlineStatus(null, new Date(), holidays)).toBe('none');
  });
});

describe('Grafo dirigido de la ruta de oficinas', () => {
  it('construye la ruta y devuelve la siguiente oficina', () => {
    const g = RouteGraph.fromSteps([
      { step: 1, office_id: 1 },
      { step: 2, office_id: 4 },
      { step: 3, office_id: 5 },
    ]);
    expect(g.start).toBe(1);
    expect(g.end).toBe(5);
    expect(g.next(1)).toBe(4);
    expect(g.next(5)).toBeNull();
    expect(g.reachable(4, 5)).toBe(true);
    expect(g.reachable(5, 1)).toBe(false);
    expect(g.hasCycle()).toBe(false);
  });
  it('detecta ciclos con DFS', () => {
    const g = new RouteGraph();
    g.addEdge(1, 2);
    g.addEdge(2, 3);
    g.addEdge(3, 1);
    expect(g.hasCycle()).toBe(true);
  });
});

describe('Sello de integridad (SHA-256 + HMAC)', () => {
  const doc = {
    verification_code: 'UNSAAC-AAAA-BBBB-CCCC', request_code: 'EXP-2026-000001', procedure_name: 'Constancia de estudios',
    holder_name: 'Ana Pérez', holder_id: '200001', issued_at: '2026-12-30T15:00:00.000Z',
  };
  it('verifica un documento íntegro y detecta alteraciones', () => {
    const s = seal(doc, 'clave');
    expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(verifySeal(doc, s, 'clave').valid).toBe(true);
    expect(verifySeal({ ...doc, holder_name: 'Otra Persona' }, s, 'clave').valid).toBe(false);
    expect(verifySeal(doc, s, 'otra-clave').valid).toBe(false);
  });
  it('genera códigos de verificación con formato fijo', () => {
    expect(newVerificationCode()).toMatch(/^UNSAAC-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  });
});
