/**
 * Autómata finito determinista (AFD) del expediente.
 *
 * M = (Q, Σ, δ, q0, F)
 *   Q  = estados del expediente
 *   Σ  = acciones (eventos) que pueden ocurrir sobre él
 *   δ  = función de transición: δ(estado, acción) -> estado
 *   q0 = 'registered'
 *   F  = estados finales: 'rejected', 'issued'
 *
 * Cualquier par (estado, acción) que no esté en δ es inválido y se rechaza.
 * Así ningún expediente puede saltarse la revisión ni "volver" de un estado final.
 */

export const STATES = Object.freeze({
  REGISTERED: 'registered',
  UNDER_REVIEW: 'under_review',
  OBSERVED: 'observed',
  DERIVED: 'derived',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  ISSUED: 'issued',
});

export const ACTIONS = Object.freeze({
  CONFIRM_PAYMENT: 'confirm_payment',
  OBSERVE: 'observe',
  RESUBMIT: 'resubmit',
  DERIVE: 'derive',
  RECEIVE: 'receive',
  APPROVE: 'approve',
  REJECT: 'reject',
  ISSUE: 'issue',
});

export const INITIAL_STATE = STATES.REGISTERED;
export const FINAL_STATES = new Set([STATES.REJECTED, STATES.ISSUED]);

/** δ: tabla de transiciones. */
const DELTA = {
  [STATES.REGISTERED]: {
    [ACTIONS.CONFIRM_PAYMENT]: STATES.UNDER_REVIEW,
  },
  [STATES.UNDER_REVIEW]: {
    [ACTIONS.OBSERVE]: STATES.OBSERVED,
    [ACTIONS.DERIVE]: STATES.DERIVED,
    [ACTIONS.APPROVE]: STATES.APPROVED,
    [ACTIONS.REJECT]: STATES.REJECTED,
  },
  [STATES.OBSERVED]: {
    [ACTIONS.RESUBMIT]: STATES.UNDER_REVIEW,
    [ACTIONS.REJECT]: STATES.REJECTED,
  },
  [STATES.DERIVED]: {
    [ACTIONS.RECEIVE]: STATES.UNDER_REVIEW,
  },
  [STATES.APPROVED]: {
    [ACTIONS.ISSUE]: STATES.ISSUED,
  },
  [STATES.REJECTED]: {},
  [STATES.ISSUED]: {},
};

export class InvalidTransitionError extends Error {
  constructor(state, action) {
    super(`Transición no permitida: desde "${state}" no se puede "${action}".`);
    this.name = 'InvalidTransitionError';
    this.status = 409;
    this.state = state;
    this.action = action;
  }
}

/** δ(q, a). Lanza InvalidTransitionError si la transición no existe. */
export function transition(state, action) {
  const row = DELTA[state];
  if (!row) throw new InvalidTransitionError(state, action);
  const next = row[action];
  if (!next) throw new InvalidTransitionError(state, action);
  return next;
}

export function canTransition(state, action) {
  return Boolean(DELTA[state]?.[action]);
}

/** Acciones disponibles desde un estado (útil para mostrar solo los botones válidos). */
export function availableActions(state) {
  return Object.keys(DELTA[state] ?? {});
}

export function isFinal(state) {
  return FINAL_STATES.has(state);
}

/** Función de transición extendida δ*: procesa una cadena de acciones. */
export function run(actions, start = INITIAL_STATE) {
  return actions.reduce((q, a) => transition(q, a), start);
}

/** Acepta la cadena si termina en un estado final. */
export function accepts(actions) {
  try {
    return isFinal(run(actions));
  } catch {
    return false;
  }
}

export const STATE_LABELS = Object.freeze({
  registered: 'Registrado',
  under_review: 'En revisión',
  observed: 'Observado',
  derived: 'Derivado',
  approved: 'Aprobado',
  rejected: 'Denegado',
  issued: 'Emitido',
});
