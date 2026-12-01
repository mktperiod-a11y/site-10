import test from 'node:test'; import assert from 'node:assert/strict';
import { compute } from '../scripts/rank/engine.mjs'; import { validate } from '../scripts/rank/recipe.mjs';
// 재현 가능한 의사난수(테스트 전용). 실제 설정·대상은 쓰지 않는다.
let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const ri = n => Math.floor(rnd() * n), pick = a => a[ri(a.length)];
const M = ['a', 'b', 'c']; const ids = Array.from({ length: 12 }, (_, i) => `v${i + 1}`);
function recipe(priority = []) { let w;
  do { w = M.map(() => 15 + 5 * ri(8)); } while (w.reduce((x, y) => x + y) !== 100);
  return { weights: Object.fromEntries(M.map((m, i) => [m, w[i]])),
    transforms: Object.fromEntries(M.map(m => [m, pick(['log', 'pct', 'z'])])),
    alpha: pick([0.5, 0.6, 0.7]), windowWeeks: 3, tie: pick(['prev', 'first', 'name']),
    scale: 100, margin: pick([0.1, 0.3, 0.6]), priority }; }
const rawSet = (f = () => ({ status: 'ok', value: rnd() * 1000 })) =>
  Object.fromEntries(ids.map(id => [id, Object.fromEntries(M.map(m => [m, f(id, m)]))]));
const tgt = () => [{ id: pick(ids), maxRank: 1 }, { id: pick(ids), maxRank: 3 }].filter((x, i, a) => a.findIndex(y => y.id === x.id) === i);

test('무작위 설정 100개: 합계·상한·제약·결정성·조정량 비저장', () => {
  for (let k = 0; k < 100; k++) {
    const pr = tgt(), r = recipe(pr); validate(r);
    let prev = null;
    for (let d = 0; d < 5; d++) {
      const raw = rawSet(); const o = compute({ ids, raw, prev, recipe: r });
      assert.deepEqual(o, compute({ ids, raw, prev, recipe: r }), '동일 입력 동일 결과');
      for (const row of o.rows) assert.ok(row.score >= -1e-9 && row.score <= 100 + 1e-9);
      for (const id of ids) for (const m of M) assert.ok(o.state.items[id][m] <= r.weights[m] + 1e-9, '항목 상한');
      for (const p of pr) assert.ok(o.rows.find(x => x.id === p.id).rank <= p.maxRank, '허용 범위');
      assert.equal(new Set(o.rows.map(x => x.rank)).size, ids.length);
      assert.ok(!JSON.stringify(o).match(/boost|adjust|delta/i), '조정량 필드 없음');
      prev = o.state;
    }
  }
});
test('범위 안이면 움직이지 않고 라벨도 없음', () => {
  const r = recipe([]); const raw = rawSet(); const base = compute({ ids, raw, prev: null, recipe: r });
  const top = base.rows[0].id; const o = compute({ ids, raw, prev: null, recipe: { ...r, priority: [{ id: top, maxRank: 1 }] } });
  assert.deepEqual(o.rows.map(x => x.score), base.rows.map(x => x.score)); assert.equal(o.rows[0].ad, false);
});
test('조정된 곳만 ad 라벨', () => {
  const r = recipe([]); const raw = rawSet(); const base = compute({ ids, raw, prev: null, recipe: r });
  const last = base.rows.at(-1).id; const o = compute({ ids, raw, prev: null, recipe: { ...r, priority: [{ id: last, maxRank: 1 }] } });
  assert.equal(o.rows[0].id, last); assert.deepEqual(o.rows.filter(x => x.ad).map(x => x.id), [last]);
});
test('전부 결측(실패·직전 없음) → 전원 pending, 가짜로 채우지 않음', () => {
  const o = compute({ ids, raw: rawSet(() => ({ status: 'failed' })), prev: null, recipe: recipe() });
  assert.equal(o.rows.length, 0); assert.equal(o.pending.length, ids.length);
});
test('전부 실패 → 직전값 유지, 같은 순위', () => {
  const r = recipe(); const a = compute({ ids, raw: rawSet(), prev: null, recipe: r });
  const b = compute({ ids, raw: rawSet(() => ({ status: 'failed' })), prev: a.state, recipe: { ...r, alpha: 1 } });
  assert.deepEqual(b.rows.map(x => x.id), a.rows.map(x => x.id)); assert.ok(b.notes.every(n => n.kind === 'carried'));
});
test('일부 실패·직전 없음 → 중앙값 대체 기록, 가중치 재분배 없음', () => {
  const raw = rawSet(); raw.v3.a = { status: 'failed' };
  const o = compute({ ids, raw, prev: null, recipe: recipe() });
  assert.ok(o.notes.some(n => n.id === 'v3' && n.kind === 'median'));
});
test('absent는 0점', () => {
  const r = recipe(); const raw = rawSet(); raw.v1.a = { status: 'absent' };
  assert.equal(compute({ ids, raw, prev: null, recipe: r }).state.items.v1.a, 0);
});
test('새 후보 NEW, 동점 이름순', () => {
  const r = { ...recipe(), tie: 'name' }; const raw = rawSet(() => ({ status: 'ok', value: 5 }));
  const o = compute({ ids, raw, prev: { items: {}, rawValues: {}, ranks: {} }, recipe: r });
  assert.ok(o.rows.every(x => x.move === 'new')); assert.equal(o.rows[0].id, 'v1');
});
test('비중 변경 후 평활: 직전 항목이 새 상한으로 제한', () => {
  const r = recipe(); const a = compute({ ids, raw: rawSet(), prev: null, recipe: r });
  const r2 = { ...r, weights: { a: 50, b: 25, c: 25 } };
  const b = compute({ ids, raw: rawSet(), prev: a.state, recipe: r2 });
  for (const id of ids) for (const m of M) assert.ok(b.state.items[id][m] <= r2.weights[m] + 1e-9);
});
test('동시 제약: 1위·3위 대상이 모두 최하위여도 둘 다 범위 안', () => {
  const raw = rawSet((id) => ({ status: 'ok', value: id === 'v1' || id === 'v2' ? 0 : 500 + rnd() }));
  const o = compute({ ids, raw, prev: null, recipe: recipe([{ id: 'v1', maxRank: 1 }, { id: 'v2', maxRank: 3 }]) });
  assert.equal(o.rows[0].id, 'v1'); assert.ok(o.rows.find(x => x.id === 'v2').rank <= 3);
});

test('앱 없음(absent)만 있고 나머지 실패인 새 후보는 순위에 넣지 않고 대기', () => {
  const raw = rawSet(); raw.v12 = { a: { status: 'failed' }, b: { status: 'failed' }, c: { status: 'absent' } };
  const o = compute({ ids, raw, prev: null, recipe: recipe() });
  assert.deepEqual(o.pending, ['v12']); assert.equal(o.rows.length, ids.length - 1);
});
