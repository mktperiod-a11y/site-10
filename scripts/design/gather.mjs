// 설계 검증용: Tranco 이력·Play·App Store·반복 접속을 1회 수집해 scratch에 저장
import fs from 'node:fs';
const V = JSON.parse(fs.readFileSync('data/vendors.json','utf8'));
const UA = {'User-Agent':'Mozilla/5.0 (compatible; rank-collector)'}; const sl = ms=>new Promise(r=>setTimeout(r,ms));
const out = {};
for (const v of V) {
  const o = out[v.id] = {};
  const t = await (await fetch(`https://tranco-list.eu/api/ranks/domain/${v.domain}`,{headers:UA})).json();
  o.tranco = Object.fromEntries((t.ranks||[]).map(r=>[r.date,r.rank])); await sl(1100);
  if (v.play) { const h = await (await fetch(`https://play.google.com/store/apps/details?id=${v.play}&hl=ko&gl=KR`,{headers:UA})).text();
    const m = h.match(/\["([0-9,]+\+)",(\d+),\d+/), c = h.match(/"ratingCount":"(\d+)"/);
    o.dl = m ? +m[2] : 'failed'; o.playCount = c ? +c[1] : 'failed'; } else { o.dl = o.playCount = 'absent'; }
  if (v.ios) { const j = await (await fetch(`https://itunes.apple.com/lookup?id=${v.ios}&country=kr`)).json();
    o.iosCount = j.results?.[0]?.userRatingCount ?? 'failed'; } else o.iosCount = 'absent';
  let ok = 0; for (let i=0;i<3;i++){ try{ const r = await fetch(v.url,{headers:UA,signal:AbortSignal.timeout(10000)});
    if(r.ok) ok++; }catch{} await sl(1000); }
  o.reach = ok/3;
}
fs.writeFileSync(process.argv[2], JSON.stringify(out));
