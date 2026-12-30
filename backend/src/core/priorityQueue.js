/**
 * Cola de prioridad con montículo binario mínimo (min-heap).
 *
 * La bandeja de cada oficina muestra primero el expediente que vence antes.
 * insert y extractMin cuestan O(log n); peek cuesta O(1).
 *
 * El montículo se guarda en un arreglo: para el nodo i,
 *   padre = ⌊(i - 1) / 2⌋, hijo izquierdo = 2i + 1, hijo derecho = 2i + 2.
 */
export class MinHeap {
  /** @param {(a: any, b: any) => number} compare negativo si a tiene más prioridad que b */
  constructor(compare = (a, b) => a - b) {
    this.compare = compare;
    this.items = [];
  }

  get size() {
    return this.items.length;
  }

  isEmpty() {
    return this.items.length === 0;
  }

  peek() {
    return this.items[0];
  }

  insert(value) {
    this.items.push(value);
    this.#siftUp(this.items.length - 1);
    return this;
  }

  extractMin() {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      this.#siftDown(0);
    }
    return top;
  }

  /** Vacía el montículo en orden de prioridad: O(n log n). */
  drain() {
    const out = [];
    while (!this.isEmpty()) out.push(this.extractMin());
    return out;
  }

  static from(values, compare) {
    const heap = new MinHeap(compare);
    for (const v of values) heap.insert(v);
    return heap;
  }

  #siftUp(i) {
    const a = this.items;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.compare(a[i], a[parent]) >= 0) break;
      [a[i], a[parent]] = [a[parent], a[i]];
      i = parent;
    }
  }

  #siftDown(i) {
    const a = this.items;
    const n = a.length;
    for (;;) {
      const left = 2 * i + 1;
      const right = left + 1;
      let best = i;
      if (left < n && this.compare(a[left], a[best]) < 0) best = left;
      if (right < n && this.compare(a[right], a[best]) < 0) best = right;
      if (best === i) return;
      [a[i], a[best]] = [a[best], a[i]];
      i = best;
    }
  }
}

/**
 * Prioridad de la bandeja: primero los observados al final (esperan al estudiante),
 * luego por fecha de vencimiento ascendente y, a igual fecha, por antigüedad.
 */
export function inboxCompare(a, b) {
  const waitA = a.state === 'observed' ? 1 : 0;
  const waitB = b.state === 'observed' ? 1 : 0;
  if (waitA !== waitB) return waitA - waitB;
  const dueA = a.due_date ? new Date(a.due_date).getTime() : Infinity;
  const dueB = b.due_date ? new Date(b.due_date).getTime() : Infinity;
  if (dueA !== dueB) return dueA - dueB;
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}
