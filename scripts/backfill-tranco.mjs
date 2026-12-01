// Tranco 날짜별 공개 목록(상위 100만)에서 후보 도메인의 과거 순위를 채운다(최근 N일, 없는 날짜만).
// 목록 전체는 저장하지 않고 스트림으로 읽으며 필요한 도메인만 남긴다. 요청 간격 1초 이상.
import fs from 'node:fs';
import readline from 'node:readline';
import { Readable } from 'node:stream';

const DAYS = +(process.env.BACKFILL_DAYS || 90), MAX = +(process.env.BACKFILL_MAX || 60);
const V = JSON.parse(fs.readFileSync('data/vendors.json', 'utf8'));
const path = 'data/tranco.json';
const tranco = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, 'utf8')) : {};
const want = new Map(V.map(v => [v.domain, v.domain]));
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; rank-collector)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = new Date();
const dates = [...Array(DAYS)].map((_, i) => new Date(today - (i + 1) * 864e5).toISOString().slice(0, 10));
const missing = dates.filter(d => V.some(v => !(d in (tranco[v.domain] || {})))).slice(0, MAX);
let done = 0, failed = 0;
for (const d of missing) {
  try {
    const meta = await (await fetch(`https://tranco-list.eu/api/lists/date/${d}`, { headers: UA })).json();
    await sleep(1100);
    if (!meta.available) { failed++; continue; }
    const res = await fetch(meta.download, { headers: UA });
    const rl = readline.createInterface({ input: Readable.fromWeb(res.body) });
    const found = {};
    for await (const line of rl) {
      const [rank, dom] = line.split(',');
      if (want.has(dom)) found[dom] = +rank;
    }
    for (const v of V) { const h = (tranco[v.domain] ||= {}); if (!(d in h) && found[v.domain]) h[d] = found[v.domain]; }
    done++;
  } catch { failed++; }
  await sleep(1100);
}
for (const k of Object.keys(tranco)) {
  tranco[k] = Object.fromEntries(Object.keys(tranco[k]).sort().slice(-400).map(x => [x, tranco[k][x]]));
}
fs.writeFileSync(path, JSON.stringify(tranco));
console.log(`backfill: 대상 ${missing.length}일, 성공 ${done}, 실패 ${failed}`);
