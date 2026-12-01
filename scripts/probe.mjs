// 설계 검증용 1회 수집(운영 결과 아님)
import fs from 'node:fs';
const V = JSON.parse(fs.readFileSync('data/vendors.json','utf8'));
const UA = 'Mozilla/5.0 (compatible; rank-collector)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const out = {};
for (const v of V) {
  const o = out[v.id] = {};
  try {
    const r = await fetch(`https://tranco-list.eu/api/ranks/domain/${v.domain}`, {headers:{'User-Agent':UA}});
    const j = await r.json(); o.tranco = j.ranks?.length ? {n:j.ranks.length, last:j.ranks[0]} : 'absent';
  } catch (e) { o.tranco = 'failed'; }
  await sleep(1100);
  if (!v.play) { o.play = 'absent'; continue; }
  try {
    const h = await (await fetch(`https://play.google.com/store/apps/details?id=${v.play}&hl=ko&gl=KR`,
      {headers:{'User-Agent':UA}})).text();
    const m = h.match(/\["([0-9,]+\+)",(\d+),\d+/);
    const rt = h.match(/"ratingValue":"([\d.]+)".*?"ratingCount":"(\d+)"/s);
    o.play = m ? {bucket:m[1], min:+m[2], rating:rt?.[1]??null, count:rt?.[2]??null} : 'failed';
  } catch (e) { o.play = 'failed'; }
  await sleep(1100);
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(process.argv[2] ?? '/dev/null', JSON.stringify(out));
