// 계산 설정 생성(최초 1회)·정규 직렬화·해시
import crypto from 'node:crypto';
export const canonical = o => Array.isArray(o) ? `[${o.map(canonical).join(',')}]`
  : o && typeof o === 'object' ? `{${Object.keys(o).sort().map(k => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`
  : JSON.stringify(o);
export const hash = o => crypto.createHash('sha256').update(canonical(o)).digest('hex');
const pick = a => a[crypto.randomInt(a.length)];
export function generate(metrics, priority) {
  let w; do { w = metrics.map(() => 15 + 5 * crypto.randomInt(8)); } while (w.reduce((a, b) => a + b) !== 100);
  return { version: 1, weights: Object.fromEntries(metrics.map((m, i) => [m, w[i]])),
    transforms: Object.fromEntries(metrics.map(m => [m, pick(['log', 'pct', 'z'])])),
    alpha: pick([0.5, 0.55, 0.6, 0.65, 0.7]), windowWeeks: pick([2, 3, 4]),
    tie: pick(['prev', 'first', 'name']), scale: pick([100, 10, 1000]),
    margin: pick([0.1, 0.2, 0.3, 0.4, 0.5, 0.6]), priority };
}
export function validate(r) {
  const w = Object.values(r.weights);
  if (w.reduce((a, b) => a + b, 0) !== 100 || w.some(x => x < 15 || x > 50 || x % 5)) throw new Error('weights');
  if (r.alpha < 0.5 || r.alpha > 0.7) throw new Error('alpha');
  if (![2, 3, 4].includes(r.windowWeeks)) throw new Error('window');
  if (r.margin < 0.1 || r.margin > 0.6) throw new Error('margin');
  return true;
}
