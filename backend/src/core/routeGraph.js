/**
 * Grafo dirigido de oficinas.
 *
 * Cada procedimiento define una ruta: una secuencia de oficinas (nodos) unidas por
 * aristas dirigidas (derivaciones). La ruta prevista es un camino del grafo; el
 * seguimiento que ve el estudiante es el recorrido real sobre ese grafo.
 */
export class RouteGraph {
  constructor() {
    this.adj = new Map(); // nodo -> Set de sucesores
  }

  addNode(node) {
    if (!this.adj.has(node)) this.adj.set(node, new Set());
    return this;
  }

  addEdge(from, to) {
    this.addNode(from).addNode(to);
    this.adj.get(from).add(to);
    return this;
  }

  successors(node) {
    return [...(this.adj.get(node) ?? [])];
  }

  hasEdge(from, to) {
    return this.adj.get(from)?.has(to) ?? false;
  }

  /** Construye el grafo a partir de los pasos ordenados de un procedimiento. */
  static fromSteps(steps) {
    const ordered = [...steps].sort((a, b) => a.step - b.step);
    const g = new RouteGraph();
    ordered.forEach((s) => g.addNode(s.office_id));
    for (let i = 0; i + 1 < ordered.length; i++) g.addEdge(ordered[i].office_id, ordered[i + 1].office_id);
    g.start = ordered[0]?.office_id ?? null;
    g.end = ordered.at(-1)?.office_id ?? null;
    g.order = ordered.map((s) => s.office_id);
    return g;
  }

  /** Siguiente oficina prevista desde `office` (o null si es la última). */
  next(office) {
    return this.successors(office)[0] ?? null;
  }

  /** Búsqueda en anchura: ¿se puede llegar de `from` a `to`? */
  reachable(from, to) {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
      const n = queue.shift();
      if (n === to) return true;
      for (const m of this.successors(n)) {
        if (!seen.has(m)) {
          seen.add(m);
          queue.push(m);
        }
      }
    }
    return false;
  }

  /** Detecta ciclos con DFS (una ruta de trámite no debería tenerlos). */
  hasCycle() {
    const WHITE = 0, GRAY = 1, BLACK = 2;
    const color = new Map([...this.adj.keys()].map((k) => [k, WHITE]));
    const visit = (n) => {
      color.set(n, GRAY);
      for (const m of this.successors(n)) {
        if (color.get(m) === GRAY) return true;
        if (color.get(m) === WHITE && visit(m)) return true;
      }
      color.set(n, BLACK);
      return false;
    };
    return [...this.adj.keys()].some((n) => color.get(n) === WHITE && visit(n));
  }
}
