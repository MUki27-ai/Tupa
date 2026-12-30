/**
 * Búsqueda tolerante a errores de tipeo con la distancia de Levenshtein.
 *
 * La distancia entre dos palabras es el número mínimo de inserciones, eliminaciones
 * o sustituciones de un carácter para convertir una en otra. Se calcula con
 * programación dinámica:
 *
 *   D[i][0] = i,  D[0][j] = j
 *   D[i][j] = min( D[i-1][j] + 1,                 (eliminar)
 *                  D[i][j-1] + 1,                 (insertar)
 *                  D[i-1][j-1] + [a_i ≠ b_j] )    (sustituir)
 *
 * Tiempo O(n·m). Solo se guardan dos filas, así que el espacio es O(min(n, m)).
 */

export function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  if (a.length < b.length) [a, b] = [b, a];

  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let curr = new Array(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

/** Errores tolerados según el largo de la palabra buscada. */
export function tolerance(word) {
  if (word.length <= 3) return 0;
  if (word.length <= 6) return 1;
  return 2;
}

const STOPWORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'en', 'para', 'por', 'mi', 'un', 'una', 'quiero', 'tramitar', 'sacar']);

/**
 * Puntúa qué tan bien coincide la consulta con un texto.
 * Devuelve null si alguna palabra significativa de la consulta no aparece.
 * Menor puntaje = mejor coincidencia.
 */
export function matchScore(query, text) {
  const words = normalize(text).split(' ').filter(Boolean);
  const terms = normalize(query)
    .split(' ')
    .filter((t) => t && !STOPWORDS.has(t));
  if (terms.length === 0) return 0;

  let score = 0;
  for (const term of terms) {
    let best = Infinity;
    for (const word of words) {
      if (word.startsWith(term)) {
        best = 0;
        break;
      }
      // Distancia contra la palabra completa y contra su prefijo del mismo largo
      // (así "certific" también encuentra "certificado").
      const d = Math.min(levenshtein(term, word), levenshtein(term, word.slice(0, term.length)));
      if (d < best) best = d;
    }
    if (best > tolerance(term)) return null;
    score += best;
  }
  return score;
}

/** Filtra y ordena elementos por coincidencia aproximada. */
export function fuzzySearch(query, items, getText) {
  if (!normalize(query)) return items;
  return items
    .map((item) => ({ item, score: matchScore(query, getText(item)) }))
    .filter((r) => r.score !== null)
    .sort((x, y) => x.score - y.score)
    .map((r) => r.item);
}
