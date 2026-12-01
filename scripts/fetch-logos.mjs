// 공식 아이콘·로고를 받아 메타데이터 없는 WebP로 저장(원본은 커밋하지 않음)
import fs from 'node:fs'; import sharp from 'sharp';
const V = JSON.parse(fs.readFileSync('data/vendors.json','utf8'));
const LOGO = {filebogo:'https://wimg.filebogo.com/images_bogo/common/logo.png',
 yesfile:'https://www.yesfile.com/img/main/top_logo.png',
 wedisk:'https://www.wedisk.co.kr/common/html/2017_mobile/images/top_logo.png',
 filesun:'https://img.filesun.com/common/header/logo/sun_logo200x72v4.png',
 filejo:'https://wimg.filejo.com/top/logo.gif',
 filestar:'https://filestar.co.kr/_static/web/images/common/logo_new.png'};
const UA = {'User-Agent':'Mozilla/5.0'}; const sleep = ms => new Promise(r=>setTimeout(r,ms));
const buf = async u => Buffer.from(await (await fetch(u,{headers:UA})).arrayBuffer());
const report = {};
for (const v of V) {
  const r = report[v.id] = {};
  let src = null;
  if (v.ios) { const j = await (await fetch(`https://itunes.apple.com/lookup?id=${v.ios}&country=kr`)).json();
    src = j.results?.[0]?.artworkUrl512; r.iconFrom = src ? 'appstore' : null; }
  if (!src && v.play) { const h = await (await fetch(`https://play.google.com/store/apps/details?id=${v.play}&hl=ko`,{headers:UA})).text();
    src = h.match(/og:image" content="([^"]+)/)?.[1]; r.iconFrom = src ? 'play' : null; }
  if (src) { const b = await buf(src); const m = await sharp(b).metadata(); const s = Math.min(192, m.width);
    await sharp(b).resize(s,s).webp({quality:90}).toFile(`assets/icons/${v.id}.webp`); r.icon = `${m.width}x${m.height}→${s}`; }
  if (LOGO[v.id]) { try { const b = await buf(LOGO[v.id]); const m = await sharp(b).metadata();
    await sharp(b).webp({quality:92,lossless:true}).toFile(`assets/logos/${v.id}.webp`); r.logo = `${m.width}x${m.height}`;
      } catch(e){ r.logo='failed'; } }
  await sleep(1000);
}
console.table(report);
