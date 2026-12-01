// 순위 계산 엔진: 변환 → 가중 → 평활 → 총점 → 재정렬 → 운영 조정 → 변동 표시. 난수 없음.
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y);
  if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const TF = {
  pct(v) { const ok = v.filter(Number.isFinite); const n = ok.length;
    return v.map(x => !Number.isFinite(x) ? null : n < 2 ? 1 :
      (ok.filter(y => y < x).length + (ok.filter(y => y === x).length - 1) / 2) / (n - 1)); },
  log(v) { const ok = v.filter(Number.isFinite).map(x => Math.sign(x) * Math.log1p(Math.abs(x)));
    const lo = Math.min(...ok), hi = Math.max(...ok);
    return v.map(x => !Number.isFinite(x) ? null : hi === lo ? 1 :
      (Math.sign(x) * Math.log1p(Math.abs(x)) - lo) / (hi - lo)); },
  z(v) { const ok = v.filter(Number.isFinite); const m = ok.reduce((a, b) => a + b, 0) / (ok.length || 1);
    const sd = Math.sqrt(ok.reduce((a, b) => a + (b - m) ** 2, 0) / (ok.length || 1));
    return v.map(x => !Number.isFinite(x) ? null : sd === 0 ? 0.5 : (Math.max(-2.5, Math.min(2.5, (x - m) / sd)) + 2.5) / 5); },
};

/** 입력 raw: {id: {metric: {status:'ok'|'absent'|'failed', value}}}, prev: 직전 상태 또는 null */
export function compute({ ids, raw, prev, recipe }) {
  const notes = [], metrics = Object.keys(recipe.weights);
  // 실제 관측값(ok)도, 이어 쓸 직전 값도 하나 없는 후보는 대기(absent만으로는 비교할 수 없음)
  const pending = ids.filter(id => metrics.every(m => raw[id]?.[m]?.status !== 'ok'
    && !Number.isFinite(prev?.rawValues?.[id]?.[m])));
  const live = ids.filter(id => !pending.includes(id));
  const rawValues = {}, items = {};
  for (const id of live) { rawValues[id] = {}; items[id] = {}; }
  for (const m of metrics) {
    const vals = live.map(id => { const r = raw[id]?.[m];
      if (r?.status === 'ok') return r.value;
      if (r?.status === 'absent') return 'absent';
      const carried = prev?.rawValues?.[id]?.[m];
      if (Number.isFinite(carried)) { notes.push({ id, m, kind: 'carried' }); return carried; }
      return null; });
    const numeric = vals.map(v => (typeof v === 'number' ? v : null));
    const med = median(numeric);
    const filled = numeric.map((v, j) => { if (vals[j] === 'absent') return null;
      if (v === null) { notes.push({ id: live[j], m, kind: 'median' }); return med; } return v; });
    const t = TF[recipe.transforms[m]](filled);
    live.forEach((id, j) => { rawValues[id][m] = filled[j] ?? (vals[j] === 'absent' ? null : null);
      const w = recipe.weights[m], now = (t[j] ?? 0) * w; // absent=0
      const p = prev?.items?.[id]?.[m];
      items[id][m] = Number.isFinite(p) ? recipe.alpha * now + (1 - recipe.alpha) * Math.min(p, w) : now; });
  }
  const total = id => metrics.reduce((s, m) => s + items[id][m], 0);
  const prevRank = prev?.ranks ?? {};
  const tie = (a, b) => recipe.tie === 'prev' ? (prevRank[a] ?? 1e9) - (prevRank[b] ?? 1e9) || a.localeCompare(b)
    : recipe.tie === 'first' ? items[b][metrics[0]] - items[a][metrics[0]] || a.localeCompare(b) : a.localeCompare(b);
  const sortIds = () => [...live].sort((a, b) => total(b) - total(a) || tie(a, b));
  let order = sortIds();
  const adjusted = new Set(); let forced = [];
  for (const { id, maxRank } of [...(recipe.priority ?? [])].sort((a, b) => a.maxRank - b.maxRank)) {
    if (!live.includes(id) || order.indexOf(id) < maxRank) continue;
    const target = total(order[maxRank - 1]) + recipe.margin, need = target - total(id);
    const room = metrics.map(m => recipe.weights[m] - items[id][m]), roomSum = room.reduce((a, b) => a + b, 0);
    adjusted.add(id);
    if (roomSum >= need) metrics.forEach((m, k) => { items[id][m] += need * room[k] / roomSum; });
    else forced.push({ id, maxRank });
    order = sortIds();
  }
  // 동시 제약 위반·여유 부족은 표시 순서 제약으로 처리(원천값 불변)
  for (const { id, maxRank } of [...(recipe.priority ?? [])].sort((a, b) => a.maxRank - b.maxRank)) {
    if (!live.includes(id)) continue; const i = order.indexOf(id);
    if (i >= maxRank) { order.splice(i, 1); order.splice(maxRank - 1, 0, id); adjusted.add(id); }
  }
  const ranks = Object.fromEntries(order.map((id, i) => [id, i + 1]));
  const rows = order.map(id => ({ id, rank: ranks[id], score: total(id),
    move: prevRank[id] == null ? 'new' : prevRank[id] - ranks[id], ad: adjusted.has(id) }));
  return { rows, pending, notes, state: { items, rawValues, ranks } };
}
export const formatScore = (s, scale) => scale === 10 ? (s / 10).toFixed(1) : scale === 1000 ? Math.round(s * 10).toString() : s.toFixed(1);
