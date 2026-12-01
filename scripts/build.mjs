// 정적 사이트 빌드: data → dist. 사이트 주소는 BASE_URL(배포 시 Pages base_url)로만 받는다.
import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path';
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const V = read(process.env.VENDORS || 'data/vendors.json'), B = read(process.env.BENEFITS || 'data/benefits.json').items;
const RES = process.env.RESULTS || 'data/results/latest.json';
const R = fs.existsSync(RES) ? read(RES) : null;
const OUT = 'dist'; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const kst = iso => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')} `
    + `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const todayKst = () => kst(new Date().toISOString()).slice(0, 10);
const asset = (name, body) => { const h = crypto.createHash('sha256').update(body).digest('hex').slice(0, 10);
  const f = name.replace('.', `.${h}.`); fs.writeFileSync(path.join(OUT, f), body); return f; };
const css = asset('site.css', fs.readFileSync('src/site.css'));
fs.mkdirSync(`${OUT}/i`, { recursive: true });
for (const v of V) for (const d of ['icons', 'logos']) { const f = `assets/${d}/${v.id}.webp`;
  if (fs.existsSync(f)) fs.copyFileSync(f, `${OUT}/i/${d[0]}-${v.id}.webp`); }
const icon = v => fs.existsSync(`assets/icons/${v.id}.webp`)
  ? `<img src="i/i-${v.id}.webp" alt="" width="24" height="24" loading="lazy">` : `<span class="ini" aria-hidden="true">${esc(v.name[0])}</span>`;
const visible = id => (B[id] || []).filter(b => b.status !== 'ended' && !(b.expiresAt && b.expiresAt < todayKst()));
const move = m => m === 'new' ? '<span class="new">NEW</span>' : m > 0 ? `<span class="up">▲${m}<span class="sr">칸 상승</span></span>`
  : m < 0 ? `<span class="dn">▼${-m}<span class="sr">칸 하락</span></span>` : '<span class="eq" aria-label="변동 없음">–</span>';
const spark = h => { if (!h || h.length < 2) return '<span class="eq">기록 쌓는 중</span>';
  const mx = Math.max(...h), mn = Math.min(...h), W = 72, H = 20;
  const pts = h.map((r, i) => `${(i * W / (h.length - 1)).toFixed(1)},${(mx === mn ? H / 2 : 2 + (r - mn) * (H - 4) / (mx - mn)).toFixed(1)}`);
  return `<svg class="spark" width="${W}" height="${H}" role="img" aria-label="최근 ${h.length}회 순위 ${h.join('→')}위">`
    + `<polyline points="${pts.join(' ')}"/></svg>`; };
const pct = x => { const s = x.toFixed(1); return s === '-0.0' || s === '0.0' ? '0.0%' : (x > 0 ? '+' : '') + s + '%'; };
const ym = d => `${d.slice(0, 4)}년 ${+d.slice(5, 7)}월`;
function page({ title, desc, body }) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; form-action 'none'; base-uri 'self'">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="stylesheet" href="${css}"></head><body><a class="skip" href="#main">본문 바로가기</a>
<header class="bar"><div class="wrap"><a class="brand" href="./">웹하드인덱스</a>
<nav class="nav" aria-label="주요 메뉴"><a href="./">순위</a><a href="benefits.html">혜택</a><a href="method.html">계산 기준</a></nav></div></header>
<main id="main">${body}</main>
<footer class="foot"><div class="wrap">점수는 공개 지표(웹 트래픽 순위·Google Play 다운로드 구간)를 10점 만점으로 환산한 값이며 앱 평점이 아닙니다.
혜택은 업체 공식 화면에서 다시 확인해 주세요.</div></footer></body></html>`;
}
const cls = x => x > 0 ? 'up' : x < 0 ? 'dn' : 'eq';
const signed = (x, d) => (x > 0 ? '▲' : x < 0 ? '▼' : '') + Math.abs(x).toFixed(d);
function shownScores(rows) { const one = rows.map(r => r.scores.at(-1).toFixed(1));
  return rows.map((r, i) => (one[i] === one[i - 1] || one[i] === one[i + 1]) ? r.scores.at(-1).toFixed(2) : one[i]); }
const spark2 = s => { if (!s || s.length < 2) return '<span class="eq">기록 쌓는 중</span>';
  const mx = Math.max(...s), mn = Math.min(...s), span = Math.max(mx - mn, 0.5), mid = (mx + mn) / 2, W = 72, H = 22;
  const pts = s.map((v, i) => `${(i * W / (s.length - 1)).toFixed(1)},${(H / 2 - (v - mid) * (H - 4) / span).toFixed(1)}`);
  const dir = s.at(-1) - s[0], c = dir > 0.005 ? 'u' : dir < -0.005 ? 'd' : 'z';
  return `<svg class="spark ${c}" width="${W}" height="${H}" role="img" aria-label="최근 ${s.length}회 점수 ${s[0]}에서 ${s.at(-1)}">`
    + `<polyline points="${pts.join(' ')}"/></svg>`; };
function board(rows) {
  const d = rows.map(r => ({ r, sd: +(r.scores.at(-1) - r.scores.at(-2)).toFixed(2),
    wp: r.web && r.webPrev ? (r.webPrev - r.web) / r.webPrev * 100 : null }));
  const up = d.filter(x => x.sd > 0).length, dn = d.filter(x => x.sd < 0).length, eq = d.length - up - dn;
  const nm = id => esc(V.find(v => v.id === id).name);
  const li = (x, k) => `<li><a href="v/${x.r.id}.html">${nm(x.r.id)}</a><span class="${x.wp > 0 ? 'u' : 'd'}">${k(x)}</span></li>`;
  const byW = d.filter(x => x.wp != null && x.wp !== 0).sort((a, b) => b.wp - a.wp);
  const wtxt = x => `${x.wp > 0 ? '▲' : '▼'}${Math.abs(x.wp).toFixed(1)}% <small>(${Math.abs(x.r.webPrev - x.r.web).toLocaleString()}계단)</small>`;
  return `<section class="board" aria-label="오늘의 등락"><div class="m0"><h2>전일 대비 점수</h2><div class="mkt">
<span class="u"><b>${up}</b>상승</span><span class="z"><b>${eq}</b>보합</span><span class="d"><b>${dn}</b>하락</span></div></div>
<div><h2>웹 순위 급등 (전일비)</h2><ol class="mov">${byW.filter(x => x.wp > 0).slice(0, 3).map(x => li(x, wtxt)).join('')}</ol></div>
<div><h2>웹 순위 급락 (전일비)</h2><ol class="mov">${byW.filter(x => x.wp < 0).reverse().slice(0, 3).map(x => li(x, wtxt)).join('')}</ol></div></section>`; }
function home() {
  const now = new Date();
  const stale = R && (now - new Date(R.nextAt)) > 3 * 3600e3;
  const status = !R ? `<p class="status stale" role="status"><span><span class="dot"></span><b>갱신 준비 중</b> · 첫 순위 계산 전이에요</span></p>`
    : `<p class="status${stale ? ' stale' : ''}"><span><span class="dot"></span>마지막 갱신 <b><time datetime="${R.updatedAt}">${kst(R.updatedAt)}</time></b></span>`
    + `<span>${R.checkedAt !== R.updatedAt ? `최근 확인 ${kst(R.checkedAt)} · 변동 없음` : ''}</span>`
    + `<span>${stale ? '<b>예정 갱신이 늦어지고 있어요</b>' : `다음 예정 <time datetime="${R.nextAt}">${kst(R.nextAt)}</time>`} · 매일 1회</span></p>`;
  const month = ym(R ? kst(R.updatedAt) : todayKst());
  const sd = r => +(r.scores.at(-1) - r.scores.at(-2)).toFixed(2);
  const wd = r => !r.web || !r.webPrev || r.web === r.webPrev ? '<span class="wd c-eq">–</span>'
    : `<span class="wd c-${r.web < r.webPrev ? 'up' : 'dn'}">${r.web < r.webPrev ? '▲' : '▼'}${Math.abs(r.webPrev - r.web).toLocaleString()}</span>`;
  const shown = R ? shownScores(R.rows) : [];
  const rows = (R?.rows || []).map((r, ri) => { const v = V.find(x => x.id === r.id), ben = visible(r.id);
    const b0 = ben.find(b => b.kind === 'join') || ben[0];
    const benTxt = b0 ? `${esc(b0.text)}${b0.status !== 'verified' ? ' <span class="chk">(확인 필요)</span>' : ''}` : '<span class="eq">미확인</span>';
    return `<tr class="${r.rank <= 3 ? 'top' : ''}"><td class="rk"><span>${r.rank}</span></td><td class="mv">${move(r.move)}</td>
<td><div class="vend">${icon(v)}<div><a class="nm" href="v/${v.id}.html">${esc(v.name)}</a>${r.ad ? ' <span class="ad">광고·제휴</span>' : ''}
<div class="sub">웹 ${r.web ? '#' + r.web.toLocaleString() : '–'} · 앱 ${esc(r.dl ?? '없음')}</div></div></div></td>
<td class="num sc fl-${cls(sd(r))}">${shown[ri]}<small>/10</small><span class="chg c-${cls(sd(r))}">${sd(r) ? signed(sd(r), 2) : '0.00'}</span></td><td class="num c-web">${r.web ? '#' + r.web.toLocaleString() : '–'}${wd(r)}</td>
<td class="num c-tr">${r.trendPct == null ? '–' : pct(r.trendPct)}</td>
<td class="num c-dl">${esc(r.dl ?? '앱 없음')}</td><td class="c-sp">${spark2(r.scores)}</td><td class="ben c-ben">${benTxt}</td>
<td class="c-go"><a class="go" href="v/${v.id}.html" aria-label="${esc(v.name)} 상세">상세</a></td></tr>`; }).join('\n');
  const anyAd = R?.rows?.some(r => r.ad);
  const body = `<div class="wrap">${status}<h1>${month} 웹하드 순위</h1>
${R ? board(R.rows) : ''}<p class="lede">웹하드 ${R ? R.rows.length : V.length}곳을 공개 지표로 매일 비교해요. <a href="method.html">계산 기준 보기</a></p>
${R ? `<table class="grid"><caption class="sr">${month} 웹하드 순위표</caption><thead><tr><th scope="col">순위</th><th scope="col">변동</th>
<th scope="col">업체</th><th scope="col" class="num">점수 · 전일비</th><th scope="col" class="num c-web">웹 순위</th><th scope="col" class="num c-tr">3주 상승세</th>
<th scope="col" class="num c-dl">Play 다운로드</th><th scope="col" class="c-sp">점수 추이(14회)</th><th scope="col" class="c-ben">가입 혜택</th>
<th scope="col" class="c-go"><span class="sr">상세</span></th></tr></thead><tbody>${rows}</tbody></table>` : ''}
${anyAd ? '<p class="note"><span class="ad">광고·제휴</span> 표시 업체는 운영 기준을 일부 더한 참고 순위입니다.</p>' : '<p class="note"></p>'}</div>`;
  fs.writeFileSync(`${OUT}/index.html`, page({ title: `${month} 웹하드 순위 · 추천 비교 | 웹하드인덱스`,
    desc: `${month} 웹하드 순위를 웹 트래픽과 앱 다운로드 지표로 매일 비교해요. 업체별 점수 변동과 가입 혜택·이벤트를 한 표에서 확인하세요.`, body }));
}
home();
console.log('built', fs.readdirSync(OUT).length, 'entries', R ? `rows=${R.rows.length}` : 'no results');
