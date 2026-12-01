// 설계 검증용 14일 재계산. Tranco만 일별 이력이 있고 앱 지표는 현재값 고정(미검증).
import fs from 'node:fs';
const D = JSON.parse(fs.readFileSync(process.argv[2],'utf8')); const ids = Object.keys(D);
const dates = [...new Set(ids.flatMap(i=>Object.keys(D[i].tranco)))].sort();
const days = dates.slice(-14), W = {2:14,3:21,4:28};
const med = a => { const s=a.filter(x=>x!=null).sort((x,y)=>x-y); return s.length? s[s.length>>1] : 0; };
const pct = vals => { const ok = vals.filter(v=>v!=null); return vals.map(v=> v==null?null: ok.filter(x=>x<v).length/(ok.length-1||1)); };
const zc = vals => { const ok=vals.filter(v=>v!=null), m=ok.reduce((a,b)=>a+b,0)/ok.length,
  sd=Math.sqrt(ok.reduce((a,b)=>a+(b-m)**2,0)/ok.length)||1;
    return vals.map(v=>v==null?null:Math.max(-2.5,Math.min(2.5,(v-m)/sd))/5+0.5); };
const lg = vals => { const ok=vals.filter(v=>v!=null).map(Math.log1p), lo=Math.min(...ok), hi=Math.max(...ok);
  return vals.map(v=>v==null?null:(Math.log1p(v)-lo)/(hi-lo||1)); };
const fill = a => { const m = med(a); return a.map(v=>v==null?m:v); };
function raw(day, wk) {
  const i = dates.indexOf(day), past = dates[Math.max(0, i - W[wk])];
  return { web: ids.map(k=>D[k].tranco[day] ? -Math.log(D[k].tranco[day]) : null),
    trend: ids.map(k=>D[k].tranco[day]&&D[k].tranco[past] ? Math.log(D[k].tranco[past]/D[k].tranco[day]) : null),
    dl: ids.map(k=>D[k].dl==='absent'?0: typeof D[k].dl==='number'?D[k].dl:null),
    rc: ids.map(k=>D[k].playCount==='absent'?0: typeof D[k].playCount==='number'?D[k].playCount:null) };
}
const MODELS = {
  A_level:  {w:{web:50,dl:30,rc:20}, tf:{web:'pct',dl:'log',rc:'log'}, a:1, wk:2},
  B_moment: {w:{web:35,trend:30,dl:35}, tf:{web:'z',trend:'z',dl:'pct'}, a:0.6, wk:2},
  C_robust: {w:{web:40,trend:20,dl:25,rc:15}, tf:{web:'pct',trend:'pct',dl:'pct',rc:'pct'}, a:0.7, wk:4},
};
const T = {pct, z: zc, log: v => lg(v.map(x=>x==null?null:Math.max(x,0)))};
export function run(m, drop) {
  let prev = null, prevRank = null; const hist = [];
  for (const day of days) {
    const r = raw(day, m.wk); let tot = ids.map(()=>0); const cur = {};
    for (const [k,w] of Object.entries(m.w)) { if (k===drop) continue;
      const vals = k==='web'? T[m.tf[k]](r[k]).map(v=>v) : T[m.tf[k]](r[k]);
      const t = fill(vals);
      cur[k] = t.map((v,j)=>{ const now=v*w; if(!prev) return now; const p=Math.min(prev[k]?.[j]??now, w);
        return m.a*now+(1-m.a)*p; });
      tot = tot.map((s,j)=>s+cur[k][j]); }
    prev = cur; const order = ids.map((id,j)=>({id,s:tot[j],pr:prevRank?.[id]??99}))
      .sort((x,y)=>y.s-x.s||x.pr-y.pr||x.id.localeCompare(y.id));
    prevRank = Object.fromEntries(order.map((o,j)=>[o.id,j+1])); hist.push(prevRank);
  }
  return hist;
}
function stats(h) { let swaps=0,maxMove=0,boundary=0,still=0;
  for (let d=1; d<h.length; d++){ let moved=0;
    for (const id of ids){ const a=h[d-1][id],b=h[d][id]; if(b<=10&&a!==b){swaps++;} if(a!==b) moved++;
      maxMove=Math.max(maxMove,Math.abs(a-b)); }
    const t10=x=>new Set(ids.filter(i=>x[i]<=10)); const p=t10(h[d-1]); for(const i of t10(h[d])) if(!p.has(i)) boundary++;
    if(!moved) still++; }
  return {swaps,maxMove,boundary,stillDays:still}; }
const dist = (a,b)=> ids.reduce((s,i)=>s+Math.abs(a[i]-b[i]),0);
console.log('기간', days[0], '~', days.at(-1), `(${days.length}일)`);
for (const [n,m] of Object.entries(MODELS)) {
  const h = run(m), last = h.at(-1), s = stats(h);
  const sens = Object.keys(m.w).map(k=>`${k}제거:${dist(last, run(m,k).at(-1))}`).join(' ');
  const k0 = Object.keys(m.w)[0], k1 = Object.keys(m.w)[1];
  const w2 = {...m.w, [k0]: m.w[k0]-5, [k1]: m.w[k1]+5};
  console.log(n, JSON.stringify(s), sens, `가중±5:${dist(last, run({...m,w:w2}).at(-1))}`);
  console.log('  top5', Object.entries(last).sort((a,b)=>a[1]-b[1]).slice(0,5).map(x=>x[0]).join(','));
}
