// 매일 지표 수집: Tranco 순위 이력(병합), Google Play 다운로드 구간.
// 결과: data/tranco.json(도메인별 날짜→순위), data/observations.json(이번 실행 관측값·상태·출처).
// 수집 실패는 failed로 남기고 값을 지어내지 않는다. 요청 간격 1초 이상. User-Agent에 운영자 정보 없음.
import fs from 'node:fs';

const V = JSON.parse(fs.readFileSync('data/vendors.json', 'utf8'));
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; rank-collector)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = (p, d) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : d);
const tranco = readJson('data/tranco.json', {});
const now = new Date().toISOString();
const obs = { at: now, vendors: {} };

async function get(url, type = 'text') {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return { status: 404 };
      if (r.ok) return { status: 200, body: await r[type]() };
    } catch { /* 재시도 */ }
    await sleep(2000 * (i + 1));
  }
  return { status: 0 };
}

for (const v of V) {
  const o = (obs.vendors[v.id] = {});
  // Tranco: 응답의 최근 이력을 저장소 이력에 병합(이미 있는 날짜는 덮어쓰지 않음)
  const t = await get(`https://tranco-list.eu/api/ranks/domain/${v.domain}`, 'json');
  if (t.status === 200) {
    const h = (tranco[v.domain] ||= {});
    for (const { date, rank } of t.body.ranks || []) if (!(date in h)) h[date] = rank;
    const dates = Object.keys(h).sort();
    o.web = t.body.ranks?.length
      ? { status: 'ok', date: dates.at(-1), value: h[dates.at(-1)], source: 'tranco' }
      : { status: 'absent', source: 'tranco' };
  } else o.web = { status: 'failed', source: 'tranco' };
  await sleep(1100);

  if (!v.play) o.dl = { status: 'absent', source: 'play' };
  else {
    const p = await get(`https://play.google.com/store/apps/details?id=${v.play}&hl=ko&gl=KR`);
    const m = p.body?.match(/\["([0-9,]+\+)",(\d+),\d+/);
    o.dl = m ? { status: 'ok', value: +m[2], label: m[1], source: 'play' }
      : { status: 'failed', http: p.status, source: 'play' };
    await sleep(1100);
  }
}

// 도메인별 이력은 최근 400일만 유지
for (const d of Object.keys(tranco)) {
  const keep = Object.keys(tranco[d]).sort().slice(-400);
  tranco[d] = Object.fromEntries(keep.map(k => [k, tranco[d][k]]));
}
fs.writeFileSync('data/tranco.json', JSON.stringify(tranco, null, 0));
fs.writeFileSync('data/observations.json', JSON.stringify(obs, null, 1));
const s = Object.values(obs.vendors);
const count = (k, st) => s.filter(x => x[k].status === st).length;
console.log(`web ok ${count('web', 'ok')} failed ${count('web', 'failed')} | dl ok ${count('dl', 'ok')} `
  + `failed ${count('dl', 'failed')} absent ${count('dl', 'absent')}`);
