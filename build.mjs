// Builds the Reflect with Thayyil website into _site/ from the files in content/.
// Run with: npm run build   (set SITE_DATE=YYYY-MM-DD to preview the site as on another day)
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import yaml from 'js-yaml';
import { marked } from 'marked';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, '_site');
const SITE = 'https://reflectwiththayyil.com';
const STR = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/strings.json'), 'utf8'));
const { L, LANGS, LANGNAME, WD, MO, MS, TR } = STR;

const LAUNCH = '2027-01-01'; // public launch day, shown on the home page until the first message appears
// "Today" is the date in India when the site is built. The site rebuilds every morning.
// A new day starts at 5 am, so a change saved during the night doesn't publish that day's messages early.
// Launch day alone starts at midnight.
const indiaDate = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(ms);
const now = Date.now();
const TODAY = process.env.SITE_DATE || (indiaDate(now) === LAUNCH ? LAUNCH : indiaDate(now - 5 * 3600e3));
const YEAR = TODAY.slice(0, 4);

/* ---------- reading content ---------- */
const readYaml = f => yaml.load(fs.readFileSync(f, 'utf8'), { schema: yaml.CORE_SCHEMA }) || {};
const readFront = f => {
  const s = fs.readFileSync(f, 'utf8');
  const m = s.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return m ? (yaml.load(m[1], { schema: yaml.CORE_SCHEMA }) || {}) : {};
};
const files = (dir, ext) => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => ext.some(e => f.endsWith(e))).sort().map(f => path.join(dir, f)) : [];
const str = v => (v === null || v === undefined) ? '' : String(v).trim();
const dateOf = v => str(v).slice(0, 10);

const settings = fs.existsSync(path.join(ROOT, 'content/settings.yml')) ? readYaml(path.join(ROOT, 'content/settings.yml')) : {};
const WA_CHANNEL = str(settings.whatsapp_channel);
// Visitor counts, read at https://reflectwiththayyil.goatcounter.com. No cookies. static/assets/count.js is GoatCounter's own script, kept here so no outside code runs on the pages.
const COUNTER = 'https://reflectwiththayyil.goatcounter.com/count';
const FORMS_KEY = str(settings.forms_access_key);

const SECS = { guided: 'guided-by-god', rooted: 'rooted-in-promise', renewed: 'renewed-in-covenant', guest: 'guest-voice' };
const SEC_OF_DIR = Object.fromEntries(Object.entries(SECS).map(([k, v]) => [v, k]));

// People
const P = {};
const byName = {};
for (const f of files(path.join(ROOT, 'content/people'), ['.yml', '.yaml'])) {
  const o = readYaml(f), key = path.basename(f).replace(/\.ya?ml$/, '');
  if (!str(o.name)) continue;
  P[key] = { n: [str(o.name), str(o.name_ml), str(o.name_hi)], r: [str(o.role), str(o.role_ml), str(o.role_hi)], img: str(o.photo), ini: str(o.initials) };
  if (!P[key].r[0]) P[key].r = null;
  byName[str(o.name).toLowerCase()] = key;
}
const personKey = name => {
  const n = str(name);
  if (byName[n.toLowerCase()]) return byName[n.toLowerCase()];
  const key = 'p-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (!P[key]) P[key] = { n: [n || 'Mathew K Thayyil', '', ''], r: null, img: '', ini: '' };
  return key;
};

// Messages
const youtubeId = link => {
  const s = str(link);
  const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/);
  return m ? m[1] : (/^[A-Za-z0-9_-]{11}$/.test(s) ? s : '');
};
const md = s => str(s) ? marked.parse(str(s), { breaks: false }) : '';
const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
// The site puts its own quotation marks around a verse, so drop a pair typed around the whole verse in the editor
const unquote = v => {
  const m = str(v).match(/^(?:"([^"]*)"|“([^“”]*)”)$/);
  return m ? (m[1] ?? m[2]).trim() : str(v);
};
const langPart = (o, isGuest) => {
  o = o || {};
  const body = md(o.message);
  return { t: str(o.title), v: unquote(o.verse), ref: str(o.reference), s: isGuest ? str(o.summary) : '', b: body, p: str(o.prayer), audio: str(o.audio) };
};
const M = [];
for (const [dir, sec] of Object.entries(SEC_OF_DIR)) {
  for (const f of files(path.join(ROOT, 'content', dir), ['.md'])) {
    const o = readFront(f);
    if (o.draft === true || o.draft === 'true') continue;
    const d = dateOf(o.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !str(o.title)) continue;
    const id = path.basename(f, '.md').replace(/^\d{4}-\d{2}-\d{2}-/, '');
    const isGuest = sec === 'guest';
    const v = o.video || {};
    // Malayalam and Hindi stay hidden until "Translations checked" is ticked in the editor
    const ok = o.translations_checked === true || o.translations_checked === 'true';
    const vid = str(v.link) ? { id: youtubeId(v.link), link: str(v.link), k: str(v.kind), t: [str(v.title), ok ? str(v.title_ml) : '', ok ? str(v.title_hi) : ''] } : null;
    M.push({ id, sec, d, by: personKey(o.author), vid,
      en: langPart(o, isGuest), ml: langPart(ok && o.malayalam, isGuest), hi: langPart(ok && o.hindi, isGuest), file: f });
  }
}
// Slugs must be unique within a section
for (const sec of Object.keys(SECS)) {
  const seen = {};
  for (const m of M.filter(x => x.sec === sec).sort((a, b) => a.d.localeCompare(b.d))) {
    if (seen[m.id]) m.id = m.id + '-' + m.d; seen[m.id] = 1;
  }
}
const pub = () => M.filter(m => m.d <= TODAY).sort((a, b) => b.d.localeCompare(a.d) || a.sec.localeCompare(b.sec));

// Reflections
const C = [];
for (const f of files(path.join(ROOT, 'content/reflections'), ['.yml', '.yaml'])) {
  const o = readYaml(f);
  if (!str(o.reflection) || o.hidden === true) continue;
  const about = str(o.about).replace(/^https?:\/\/[^/]+/, '').replace(/^\/(ml|hi)\//, '/');
  const am = about.match(/^\/?([a-z-]+)\/([^/?#]+)/);
  const mm = am ? M.find(m => SECS[m.sec] === am[1] && m.id === am[2]) : null;
  C.push({ id: path.basename(f).replace(/\.ya?ml$/, ''), m: mm ? mm.id : '', ms: mm ? mm.sec : '', k: ['peace', 'challenged', 'answered', 'other'].includes(str(o.kind)) ? str(o.kind) : 'other', d: dateOf(o.date) || TODAY, n: str(o.name), q: str(o.reflection) });
}
const msgOf = c => c.m ? M.find(m => m.id === c.m && m.sec === c.ms) : null;
const pubC = () => C.filter(c => c.d <= TODAY && (!c.m || (msgOf(c) && msgOf(c).d <= TODAY))).sort((a, b) => b.d.localeCompare(a.d));

/* ---------- language helpers (same names as the prototype) ---------- */
let lang = 'en';
let HERE = '';           // current page path without the language prefix, e.g. "guided-by-god/"
const LI = () => lang === 'ml' ? 1 : lang === 'hi' ? 2 : 0;
const t = k => (L[k] ? (L[k][LI()] || L[k][0]) : k);
const pick = arr => (arr && (arr[LI()] || arr[0])) || '';
const PFX = lg => lg === 'en' ? '/' : `/${lg}/`;
const u = p => PFX(lang) + p;
const msgPath = m => `${SECS[m.sec]}/${m.id}/`;
const mu = m => u(msgPath(m));
const W = m => {
  const x = m[lang];
  if (!x || !x.t) return m.en;
  return { ...m.en, ...Object.fromEntries(Object.entries(x).filter(([, v]) => v)) , b: x.b, p: x.p, audio: x.audio, s: x.s || '' };
};
const hasBody = (m, lg) => !!(m[lg] && m[lg].b);
const exc = m => { const x = W(m); const first = plain((x.b || '').split('</p>')[0] || ''); return (m.sec === 'guest' ? (x.s || first) : (first || x.s)) || ''; };
const refShort = r => str(r).split(' · ')[0];
const dp = d => { const x = new Date(d + 'T00:00:00Z'); return { w: x.getUTCDay(), n: x.getUTCDate(), m: x.getUTCMonth(), y: x.getUTCFullYear() }; };
const dLong = d => { const p = dp(d); return `${WD[LI()][p.w]}, ${p.n} ${MO[LI()][p.m]} ${p.y}`; };
const dShort = d => { const p = dp(d); return `${p.n} ${MS[LI()][p.m]} ${p.y}`; };
const ini = id => P[id].ini || P[id].n[0].replace(/^(Rt\.?|Rev\.?|Dr\.?|Fr\.?|Pr\.?|Mr\.?|Mrs\.?|Ms\.?)\s+/gi, '').split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const av = id => `<span class="av">${P[id].img ? `<img src="${P[id].img}" alt="" loading="lazy">` : ini(id)}</span>`;
const esc = s => String(s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]));
const langHas = (m, lg) => !!(m[lg] && m[lg].t);
const fmList = m => { const w = W(m); return ['text', 'video', 'audio'].filter(k => k === 'text' ? !!w.b : k === 'video' ? !!m.vid : !!(hasBody(m, lang) && w.audio)); };
const vtitle = m => (m.vid && pick(m.vid.t)) || W(m).t;
const KINDS = { 'A short explanation': 'vExplain', 'An added reflection': 'vMore', 'This message on video': 'vVersion', 'A greeting': 'vGreeting' };
const vkind = m => t(KINDS[m.vid && m.vid.k] || 'vVersion');

/* ---------- icons ---------- */
const ICON = {
  guided: '<path d="M24 4.5c2.8 3.4 3.9 6.1 3.9 8.2a3.9 3.9 0 0 1-7.8 0c0-2.1 1.1-4.8 3.9-8.2z"/><path d="M24 16.6v3.4"/><path d="M18 20h12v18H18z"/><path d="M18 25c2 0 2.5 2.5 4 2.5"/><path d="M11 42h26"/><path d="M14 38h20"/>',
  rooted: '<path d="M24 27V11"/><path d="M24 15c-5.5 0-9-3-9-7.5 4.5 0 8 2.5 9 7.5z"/><path d="M24 19c5.5 0 9-3 9-7.5-4.5 0-8 2.5-9 7.5z"/><path d="M7 27h34"/><path d="M24 27v13"/><path d="M24 31c-3 1-6 3.5-8 7"/><path d="M24 31c3 1 6 3.5 8 7"/><path d="M24 29c-4.5-.5-9 .5-12 2.5"/><path d="M24 29c4.5-.5 9 .5 12 2.5"/>',
  renewed: '<path d="M6 34a18 18 0 0 1 36 0"/><path d="M12 34a12 12 0 0 1 24 0"/><path d="M18 34a6 6 0 0 1 12 0"/><path d="M3 39h42"/>',
  guest: '<path d="M24 8a6 6 0 1 1 0 12a6 6 0 0 1 0-12z"/><path d="M12 38c0-7 5.4-12 12-12s12 5 12 12"/><path d="M36 12c3 1.5 4.5 4 4.5 7"/><path d="M38 9c4.5 2.5 6.5 6 6.5 10.5"/>'
};
const ic = (k, s, c) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 48 48" fill="none" stroke="${c || '#8C6A2A'}" stroke-width="${s < 30 ? 2.6 : 1.8}" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
const FI = {
  video: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10.5l5-3v9l-5-3z"/></svg>',
  audio: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
  text: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5v13"/></svg>'
};
const WAI = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>';
const PLAY = s => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE = s => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>`;
const mainAct = m => `${FI.text}${t(m.sec === 'guest' ? 'readMsg' : 'readMore')}`;
const waBtn = (cls, label) => WA_CHANNEL ? `<a class="btn ${cls}" href="${esc(WA_CHANNEL)}" target="_blank" rel="noopener">${WAI}${t(label || 'waCh')}</a>` : '';

/* ---------- page shell ---------- */
const PAGEMAP = { guided: SECS.guided + '/', rooted: SECS.rooted + '/', renewed: SECS.renewed + '/', guest: SECS.guest + '/', reflections: 'reflections/', prayer: 'prayer-drop/', about: 'about/', story: 'about/my-story/', messages: 'messages/', privacy: 'privacy/', 'guest-share': SECS.guest + '/share/', home: '' };
const pu = k => u(PAGEMAP[k]);
let ALT_LANGS = ['en', 'ml', 'hi'];   // languages this page exists in

function langSwitch() {
  return `<div class="lang" role="group" aria-label="${t('aLang')}">${LANGS.map(([c, l]) => `<a class="${c}" href="${PFX(c) + (ALT_LANGS.includes(c) ? HERE : PAGEMAP.about)}" lang="${c}" hreflang="${c}" aria-current="${lang === c ? 'true' : 'false'}" data-setlang="${c}">${l}</a>`).join('')}</div>`;
}
const NAV = ['guided', 'rooted', 'renewed', 'guest', 'reflections', 'prayer', 'about'];
const LOGO = (lg = 'lg') => `<img class="${lg}" src="/img/rt-logo.webp" alt="" width="43" height="52">`;
function header(active) {
  return `<div class="kas"></div>
  <div class="wrap bar">
    <a class="logo" href="${pu('home')}" aria-label="Reflect with Thayyil">${LOGO()}<span class="wm" lang="en"><span class="wm1">Reflect</span><span class="wm2">with Thayyil</span></span></a>
    <div class="ctl">${langSwitch()}<button type="button" class="menu" data-act="menu" aria-label="${t('menu')}" aria-expanded="false" aria-controls="sheet"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></div>
  </div>
  <div class="wrap langbar">${langSwitch()}</div>
  <div class="wrap"><nav class="nav" aria-label="${t('aMain')}">${NAV.map(k => `<a href="${pu(k)}" class="${active === k ? 'on' : ''}"${active === k ? ' aria-current="page"' : ''}>${t(k)}</a>`).join('')}</nav></div>
  <div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="${t('menu')}">
    <div class="wrap bar"><a class="logo" href="${pu('home')}">${LOGO()}<span class="wm" lang="en"><span class="wm1">Reflect</span><span class="wm2">with Thayyil</span></span></a>
    <button type="button" class="menu" style="display:flex" data-act="close" aria-label="${t('close')}"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <nav aria-label="${t('menu')}"><a href="${pu('home')}">${t('home')}</a>${NAV.map(k => `<a href="${pu(k)}">${t(k)}</a>`).join('')}<a href="${pu('messages')}">${t('messages')}</a></nav>
  </div>`;
}
function footer() {
  return `<footer class="foot"><div class="kas"></div><div class="wrap fin">
    <div style="max-width:380px"><img src="/img/rt-logo.webp" alt="${t('aLogo')}" width="58" height="70" style="margin-bottom:14px" loading="lazy"><span lang="en" style="font:400 28px 'Libre Caslon Display',Georgia,serif;color:#fff">Reflect <span style="font:italic 400 18px 'Libre Caslon Text',Georgia,serif;color:var(--gold)">with Thayyil</span></span>
    <p lang="en" style="font-family:var(--txt)"><span style="white-space:nowrap">Guided by God.</span> <span style="white-space:nowrap">Rooted in Promise.</span> <span style="white-space:nowrap">Renewed in Covenant.</span></p><p lang="ml" style="font-family:Manjari,sans-serif"><span style="white-space:nowrap">ദൈവത്താൽ നയിക്കപ്പെട്ട്.</span> <span style="white-space:nowrap">വാഗ്ദാനത്തിൽ വേരൂന്നി.</span> <span style="white-space:nowrap">ഉടമ്പടിയിൽ പുതുക്കപ്പെട്ട്.</span></p><p lang="hi" style="font-family:Mukta,sans-serif"><span style="white-space:nowrap">परमेश्वर द्वारा मार्गदर्शित।</span> <span style="white-space:nowrap">प्रतिज्ञा में जड़ पकड़े।</span> <span style="white-space:nowrap">वाचा में नवीनीकृत।</span></p></div>
    <nav class="fnav" aria-label="${t('aFooter')}"><a href="${pu('guided')}">${t('guided')}</a><a href="${pu('reflections')}">${t('reflections')}</a><a href="${pu('rooted')}">${t('rooted')}</a><a href="${pu('prayer')}">${t('prayer')}</a><a href="${pu('renewed')}">${t('renewed')}</a><a href="${pu('about')}">${t('about')}</a><a href="${pu('guest')}">${t('guest')}</a><a href="${pu('messages')}">${t('messages')}</a><a href="${pu('guest-share')}">${t('shareGuest')}</a><a href="${pu('privacy')}">${t('privacy')}</a></nav>
  </div><div class="wrap fbot"><span>© ${YEAR} Reflect with Thayyil</span><a href="${pu('privacy')}">${t('privacy')}</a></div></footer>`;
}
const top = (active, inner) => `<div class="top">${header(active)}${inner || ''}<div class="kas r"></div></div>`;

let ASSET_V = '';
const FONTS = 'https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Figtree:wght@400;500;600&family=Noto+Serif+Malayalam:wght@400;600&family=Manjari:wght@400;700&family=Tiro+Devanagari+Hindi&family=Mukta:wght@400;500;600&display=swap';
function page({ title, desc, body, image, type, count = true }) {
  const full = title ? `${title} · Reflect with Thayyil` : 'Reflect with Thayyil';
  const url = SITE + PFX(lang) + HERE;
  const img = SITE + (image || '/img/share.jpg');
  const alts = ALT_LANGS.map(lg => `<link rel="alternate" hreflang="${lg}" href="${SITE + PFX(lg) + HERE}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${SITE + '/' + HERE}">`;
  const cfg = { lang, key: FORMS_KEY, s: Object.fromEntries(['copied', 'copyLink', 'needReq', 'needAgree', 'rNeed', 'rNeedC', 'gNeed', 'gNeedC', 'play', 'pause', 'amen', 'amened', 'sending', 'sendErr'].map(k => [k, t(k)])) };
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc || t('lead'))}">
<link rel="canonical" href="${url}">${alts}
<meta property="og:site_name" content="Reflect with Thayyil">
<meta property="og:type" content="${type || 'website'}">
<meta property="og:title" content="${esc(title || 'Reflect with Thayyil')}">
<meta property="og:description" content="${esc(desc || t('lead'))}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#16203B">
<link rel="icon" href="/img/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="Reflect with Thayyil" href="/feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="/assets/style.css?v=${ASSET_V}">
<script>window.RWT=${JSON.stringify(cfg)}</script>
<script src="/assets/app.js?v=${ASSET_V}" defer></script>${count ? `
<script data-goatcounter="${COUNTER}" src="/assets/count.js" async></script>` : ''}
</head>
<body>
<a class="skip" href="#main">${t('aSkip')}</a>
${body}
<div class="toast" id="toast" role="status" aria-live="polite"></div>
</body>
</html>`;
}

/* ---------- pieces ---------- */
function truths() {
  return ['guided', 'rooted', 'renewed'].map(k => `<div class="truth">${ic(k, 52)}<h3 class="d">${t(k)}</h3><p>${TR[k][LI()][0]}</p><span class="tags">${TR[k][LI()][1]}</span><a class="more" href="${pu(k)}">${t('readThese')}</a></div>`).join('');
}
function portrait(id, cls) {
  const p = P[id];
  return `<div class="gp ${cls || ''}">${p.img ? `<img src="${p.img}" alt="${esc(pick(p.n))}" loading="lazy">` : `<span class="gpi" lang="en">${ini(id)}</span>`}</div>`;
}
function vcard(m) {
  const v = m.vid, ttl = vtitle(m);
  const inner = v.id
    ? `<button type="button" class="vid vthumb" data-yt="${v.id}" aria-label="${t('play')}: ${esc(ttl)}" style="background-image:url(https://i.ytimg.com/vi/${v.id}/hqdefault.jpg)"><span class="vplay">${PLAY(28)}</span></button>`
    : `<a class="vid" href="${esc(v.link)}" target="_blank" rel="noopener"><span class="vbg">${ic(m.sec, 160, '#C9A45C')}</span><span class="vplay">${PLAY(28)}</span></a>`;
  return `<div class="vc"><span class="lab">${FI.video} ${t('video')} · ${vkind(m)}</span><h3 class="d">${esc(ttl)}</h3>${inner}
   ${v.id ? `<a class="hint ytl" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">${t('ytOpen')} ↗</a>` : ''}</div>`;
}
function lbar(src) {
  return `<div class="lbar" data-audio><button type="button" class="play" data-act="aplay" aria-label="${t('play')}">${PLAY(20)}</button>
   <div class="lmid"><div class="ltop"><span>${t('listenTo')}</span><span class="tm"><span class="ael">0:00</span> / <span class="adur">–:––</span></span></div>
   <div class="track" data-act="seek" role="slider" aria-label="${t('aPos')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0"><i class="abar" style="width:0%"></i></div></div>
   <button type="button" class="speed" data-act="speed" aria-label="${t('aSpeed')}">1×</button><audio preload="metadata" src="${esc(src)}"></audio></div>
   <p class="hint" style="margin-top:6px">${t('listenHint')}</p>`;
}
function gfeature(g, h2) {
  const p = P[g.by], w = W(g);
  return `<div class="gf2">${portrait(g.by, 'big')}
   <div><p class="lab">${t('featured')} · ${dShort(g.d)}</p>
    <div class="gname"><b>${pick(p.n)}</b>${p.r ? `<span>${pick(p.r)}</span>` : ''}</div>
    <${h2 ? 'h2' : 'h3'} class="d gtitle">${w.t}</${h2 ? 'h2' : 'h3'}>
    ${w.ref ? `<p class="ref" style="margin:0 0 10px">${refShort(w.ref)}</p>` : ''}<p style="margin:0 0 18px;color:#4A5163">${exc(g)}</p>
    <div class="row"><a class="btn b-ind" href="${mu(g)}">${mainAct(g)}</a></div></div></div>`;
}
function gcard(m) {
  const p = P[m.by], w = W(m);
  return `<a class="gcard" href="${mu(m)}"><div class="gtop">${av(m.by)}<div class="gname"><b>${pick(p.n)}</b>${p.r ? `<span>${pick(p.r)}</span>` : ''}</div></div>
   <h3 class="d">${w.t}</h3>${w.ref ? `<span class="ref">${refShort(w.ref)}</span>` : ''}<p class="gex">${exc(m)}</p><span class="dt">${dShort(m.d)}</span></a>`;
}
function row(m) {
  const p = dp(m.d), w = W(m), fl = fmList(m);
  return `<a class="item" href="${mu(m)}"><span class="inum"><b>${p.n}</b><span>${MS[LI()][p.m]} ${p.y}</span></span>
  <span class="ib"><span class="sec">${ic(m.sec, 20)}${t(m.sec)}</span><span class="it">${w.t}</span><span class="au" style="font-size:14px">${pick(P[m.by].n)}${w.ref ? ` · <span class="ref" style="font-size:15px">${refShort(w.ref)}</span>` : ''}</span></span>
  <span class="ifm">${fl.map(k => `<span title="${t(k)}" style="display:inline-flex">${FI[k]}</span>`).join('')}<span>${fl.map(k => t(k)).join(' · ')}</span></span></a>`;
}
function rcard(c) {
  const m = msgOf(c);
  return `<article class="rc"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span class="ptag">${t(c.k)}</span></div>
   <p class="q">“${esc(c.q)}”</p>
   <span class="on">${t('on')}: ${m ? `<a href="${mu(m)}">${W(m).t}</a>` : t('elsewhere')}</span>
   <div class="ft"><span>${esc(c.n || t('anonymous'))} · ${dShort(c.d)}</span><button type="button" class="amen" data-amen="${c.id}" aria-pressed="false">${t('amen')}</button></div></article>`;
}
const thanks = (img, inner, id) => `<div class="thanks" role="status" id="${id}" hidden><img src="${img}" alt="" width="${img.includes('prayer') ? 90 : 50}" height="${img.includes('prayer') ? 135 : 61}">${inner}</div>`;
// Text that has been written in the current language only. Empty until a translation is filled in (strings.json).
const own = k => (L[k] && L[k][LI()]) || '';
const headVerse = (v, ref) => own(v) ? `<blockquote class="verse hv">“${own(v)}”<cite class="vref">${own(ref)}</cite></blockquote>` : '';
const honeypot = '<input type="checkbox" name="botcheck" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">';

// A quiet countdown to midnight in India on launch day, at the foot of the launch card. It leaves with the card once the first
// message is published. It needs script, so it stays hidden without it. After midnight app.js shows cdDone and looks for the new page.
const countdown = () => own('cdLab') && own('cdDone') ? `<div class="cd" data-countdown="${LAUNCH}T00:00:00+05:30" hidden>
      <div class="cdt" role="timer"><span class="cdl">${t('cdLab')}</span><div class="cdr">${['cdH', 'cdM', 'cdS'].map(k => `<span class="cdu" data-one="${esc(t(k + '1'))}" data-many="${esc(t(k))}"><b>–</b> <i>${t(k)}</i></span>`).join(' ')}</div></div>
      <p class="cdd" role="status" data-done="${esc(t('cdDone'))}"></p>
    </div><script>document.querySelector("[data-countdown]").hidden=false</script>` : '';

/* ---------- views ---------- */
const lead = () => { const ps = pub(); return ps.find(m => m.sec === 'guided') || ps[0]; };

function vHome() {
  const L0 = lead(), ps = pub(), cs = pubC().slice(0, 3), g = ps.filter(m => m.sec === 'guest')[0];
  let hero;
  if (L0) {
    const w = W(L0), p = P[L0.by], isToday = L0.d === TODAY, pd = dp(L0.d);
    // Ten messages go up on launch day, so that day's list shows only the guests' messages. Every other day lists everything new.
    const also = ps.filter(m => m.d === TODAY && m !== L0 && (TODAY !== LAUNCH || !/^Mathew/.test(P[m.by].n[0])));
    const card = `<article class="today3">
    <a class="t3" href="${mu(L0)}" aria-label="${esc(w.t)}">
      <span class="t3h"><span class="t3n">${pd.n}</span><span class="t3m"><b>${isToday ? t('today') : WD[LI()][pd.w]}</b><span>${isToday ? WD[LI()][pd.w] + ' · ' : ''}${MO[LI()][pd.m]} ${pd.y}</span></span></span>
      <span class="sec t3s">${ic(L0.sec, 20)}${t(L0.sec)}</span>
      <span class="d t3t">${w.t}</span>
      ${w.v ? `<blockquote class="verse t3v">“${w.v}”</blockquote>` : ''}
      <span class="t3f"><span class="vref">${w.ref}</span><span class="t3by">${av(L0.by)}${pick(p.n)}</span></span>
      <span class="t3r">${t('readMore')} <i aria-hidden="true">→</i></span>
    </a>
    ${also.length ? `<div class="also"><span>${t('alsoToday')}</span>${also.map(m => `<a href="${mu(m)}">${ic(m.sec, 18)}${W(m).t}</a>`).join('')}</div>` : ''}
  </article>`;
    hero = `<div class="wrap hero1">
    <div class="h1t"><p class="lab">${t('eyebrow')}</p><h1 class="d">${t('tag')}</h1><p class="lead">${t('lead')}</p>
      <div class="row"><a class="btn b-gold" href="${mu(L0)}">${t(isToday ? 'readToday2' : 'readMsg')}</a>${waBtn('b-ghost', 'wa')}</div></div>
    <div class="glow">${card}</div>
  </div>`;
  } else {
    // Before the first message is published (launch on 1 Jan 2027), show a launch card in the same place as today's message.
    // It only shows in a language whose launch-card text has been filled in (strings.json, pc*); otherwise the page stays as before.
    const pre = !!(L.pcTitle && L.pcTitle[LI()]);
    const pd = dp(LAUNCH), me = Object.keys(P).find(k => /^Mathew/.test(P[k].n[0])) || Object.keys(P)[0];
    const card = pre ? `<article class="today3">
    <div class="t3">
      <span class="t3h"><span class="t3n">${pd.n}</span><span class="t3m"><b>${t('pcWhen')}</b><span>${WD[LI()][pd.w]} · ${MO[LI()][pd.m]} ${pd.y}</span></span></span>
      <span class="sec t3s">${ic('guided', 20)}${t('pcLab')}</span>
      <span class="d t3t">${t('pcTitle')}</span>
      <blockquote class="verse t3v">“${t('pcVerse')}”</blockquote>
      <span class="t3f"><span class="vref">${t('pcRef')}</span>${me ? `<span class="t3by">${av(me)}${pick(P[me].n)}</span>` : ''}</span>
    </div>
    ${countdown()}
  </article>` : '';
    const soonLine = pre && L.soonDate[LI()] ? t('soonDate') : t('soon');
    hero = `<div class="wrap hero1"><div class="h1t"><p class="lab">${t('eyebrow')}</p><h1 class="d">${t('tag')}</h1><p class="lead">${t('lead')}</p><p class="lead" style="margin-top:-10px">${soonLine}</p><div class="row">${waBtn('b-gold', 'wa')}</div></div>${pre ? `<div class="glow">${card}</div>` : ''}</div>`;
  }
  const nonGuest = ps.filter(m => m.sec !== 'guest');
  const lists = ['all', 'guided', 'rooted', 'renewed'].map(k => {
    const items = nonGuest.filter(m => k === 'all' || m.sec === k).slice(0, 5);
    return `<div class="list" data-list="${k}"${k === 'all' ? '' : ' hidden'}>${items.length ? items.map(row).join('') : `<p class="empty">${t('none')}</p>`}</div>`;
  }).join('');
  return top('', hero) + `<main id="main">
  <section class="wrap sect"><div class="sh"><div><h2 class="d">${t('recentH')}</h2><p>${t('recentP')}</p></div><a class="more" href="${pu('messages')}">${t('allArrow')}</a></div>
    <div class="chips" role="group" aria-label="${t('aFilter')}">${['all', 'guided', 'rooted', 'renewed'].map(k => `<button type="button" class="chip" data-hf="${k}" aria-pressed="${k === 'all'}">${k === 'all' ? t('allChip') : t(k)}</button>`).join('')}</div>
    ${nonGuest.length ? lists : `<p class="empty">${t('soon')}</p>`}</section>
  ${g ? `<section class="mist"><div class="wrap sect"><div class="sh"><div><p class="lab">${t('guest')}</p><h2 class="d">${t('gH')}</h2><p>${t('gP')}</p></div><a class="more" href="${pu('guest')}">${t('allGuests')}</a></div>${gfeature(g, false)}</div></section>` : ''}
  <section class="band"><div class="wrap sect pband"><div><p class="lab">${t('prayer')}</p><h2 class="d">${t('pH')}</h2><p>${t('pP')}</p><a class="btn b-gold" href="${pu('prayer')}">${t('pBtn')}</a></div>
    <div class="pbox"><img src="/img/prayer-drop-box.webp" alt="${t('aBox')}" width="657" height="984" loading="lazy"></div></div></section>
  <section class="wrap sect"><div class="sh"><div><p class="lab">${t('reflections')}</p><h2 class="d">${t('rTag')}</h2><p>${t('rSub')} ${t('rIntro')}</p></div></div>
    ${cs.length ? `<div class="rgrid">${cs.map(rcard).join('')}</div>` : `<p class="empty">${t('rEmpty')}</p>`}
    <div class="row" style="margin-top:26px;align-items:center"><a class="btn b-ind" href="${pu('reflections')}#rform">${t('rShare')}</a><a class="more" href="${pu('reflections')}">${t('rAll')}</a></div></section>
  <section class="wrap sect" id="subscribe" style="padding-top:0"><div class="ab"><a href="${pu('about')}"><img src="/img/mathew-close.jpg" alt="${t('aMathew')}" width="400" height="500" loading="lazy"></a>
    <div><p class="lab">${t('about')}</p><h2 class="d">${t('hi')}</h2><p>${t('bioShort')}</p><a class="more" href="${pu('about')}">${t('moreAbout')}</a></div>
    ${WA_CHANNEL ? `<div class="frame sub"><h3 class="d">${t('subH')}</h3><p style="margin:0;color:#4A5163">${t('subP')}</p>${waBtn('b-ind')}</div>` : ''}</div></section>
  </main>${footer()}`;
}

const PER = 24;
function vList(sec, items, pageNo, pages, base) {
  const head = !sec ? `<p class="lab">${t('eyebrow')}</p><h1 class="d">${t('messages')}</h1><p>${t('allP')}</p>`
    : `<p class="lab">${ic(sec, 26, '#C9A45C')}${t('messages')}</p><h1 class="d">${t(sec)}</h1><p>${TR[sec][LI()][0]}</p>`;
  const pager = pages > 1 ? `<nav class="pager" aria-label="${t('pageN')}">${pageNo > 1 ? `<a class="btn b-line" href="${u(base + (pageNo === 2 ? '' : `page/${pageNo - 1}/`))}">${t('newerPage')}</a>` : '<span></span>'}<span class="hint">${t('pageN')} ${pageNo} / ${pages}</span>${pageNo < pages ? `<a class="btn b-line" href="${u(base + `page/${pageNo + 1}/`)}">${t('olderPage')}</a>` : '<span></span>'}</nav>` : '';
  return top(sec || '', `<div class="wrap ph">${head}</div>`) + `<main id="main" class="wrap sect">
  <div class="chips" role="group" aria-label="${t('aFilter')}">${[['messages', 'allChip'], ['guided', 'guided'], ['rooted', 'rooted'], ['renewed', 'renewed'], ['guest', 'guest']].map(([h, k]) => `<a class="chip" href="${pu(h)}" style="display:inline-flex;align-items:center;text-decoration:none" aria-pressed="${(sec || 'messages') === h}">${t(k)}</a>`).join('')}</div>
  ${items.length ? `<div class="list">${items.map(row).join('')}</div>` : `<p class="empty">${t('none')}</p>`}${pager}</main>${footer()}`;
}

function vGuest() {
  const gs = pub().filter(m => m.sec === 'guest'), g = gs[0], rest = gs.slice(1);
  return top('guest', `<div class="wrap ph phx"><div><p class="lab">${ic('guest', 26, '#C9A45C')}${t('guest')}</p><h1 class="d">${t('gH')}</h1><p>${t('gP')}</p></div><img src="/img/guest-voice-pulpit.webp" alt="${t('aPulpit')}" width="609" height="790"></div>`) + `<main id="main">
  <section class="wrap sect">${g ? gfeature(g, true) : `<p class="empty">${t('none')}</p>`}</section>
  <section class="mist"><div class="wrap sect">${rest.length ? `<div class="sh"><h2 class="d">${t('moreGuests')}</h2></div><div class="ggrid">${rest.map(gcard).join('')}</div>` : ''}
    <div class="cta" style="margin-top:${rest.length ? 40 : 0}px"><div><h3 class="d">${t('beGuestH')}</h3><p>${t('beGuestP')}</p></div><a class="btn b-ind" href="${pu('guest-share')}">${t('beGuestBtn')}</a></div></div></section>
  </main>${footer()}`;
}

function vMessage(m) {
  const w = W(m), here = hasBody(m, lang), isGuest = m.sec === 'guest', p = P[m.by];
  const same = pub().filter(x => x.sec === m.sec), i = same.indexOf(m), older = same[i + 1], newer = same[i - 1];
  const others = ['en', 'ml', 'hi'].filter(lg => lg !== lang && hasBody(m, lg));
  const note = !here ? `<div class="note"><p>${t('notInLang')}</p><div class="row">${others.map(lg => `<a class="btn b-ind" href="${PFX(lg) + msgPath(m)}" lang="${lg}" data-setlang="${lg}">${t('readIn')}: ${LANGS.find(x => x[0] === lg)[2]}</a>`).join('')}</div></div>` : '';
  const words = here ? `<div class="sz" role="group" aria-label="${t('textSize')}"><span>${t('textSize')}</span>${[1, 1.15, 1.3].map((z, j) => `<button type="button" data-size="${z}" aria-pressed="${z === 1}" style="font-size:${15 + j * 3}px">A</button>`).join('')}</div><article class="art">${w.b}</article>${w.p ? `<div class="pray"><span class="lab">${t('prayerFor')}</span><p>${esc(w.p)}</p></div>` : ''}` : note;
  const video = m.vid ? vcard(m) : '';
  const bio = isGuest ? `<div class="bio2">${portrait(m.by, '')}<div><span class="lab">${t('aboutGuest')}</span><b>${pick(p.n)}</b>${p.r ? `<span>${pick(p.r)}</span>` : ''}</div></div>` : '';
  const cs = pubC().filter(c => c.m === m.id && c.ms === m.sec);
  const url = SITE + mu(m);
  return top(isGuest ? 'guest' : m.sec) + `<main id="main"><div class="det"><div class="dmain">
    <a class="back" href="${pu(m.sec)}">${t('back')}</a>
    <a class="sec" href="${pu(m.sec)}" style="display:flex;margin-top:6px">${ic(m.sec, 22)}${t(m.sec)}</a>
    <h1 class="d">${w.t}</h1>
    <div class="by2">${av(m.by)}<div><b>${pick(p.n)}</b><span>${p.r ? pick(p.r) + ' · ' : ''}${dLong(m.d)}</span></div></div>
    ${here && w.audio ? lbar(w.audio) : ''}
    ${w.v ? `<div class="frame scr"><span class="lab">${t('scripture')}</span><blockquote class="verse">“${w.v}”</blockquote><span class="vref">${w.ref}</span></div>` : ''}
    ${words}
    ${video ? `<div class="only-m" style="margin-top:34px">${video}</div>` : ''}
    ${bio ? `<div class="only-m" style="margin-top:28px">${bio}</div>` : ''}
    <div class="share"><b>${t('shareH')}</b><div class="row"><a class="btn b-ind" href="https://wa.me/?text=${encodeURIComponent(w.t + ' — ' + url + '?ref=whatsapp')}" target="_blank" rel="noopener">${WAI}WhatsApp</a><button type="button" class="btn b-line" data-act="copy" data-url="${url}">${t('copyLink')}</button></div></div>
    ${WA_CHANNEL ? `<div class="follow"><div><b>${t('followH')}</b><span>${t('followP')}</span></div>${waBtn('b-gold')}</div>` : ''}
    <section class="respond"><p class="lab">${t('reflections')}</p><h2 class="d">${t('onThis')}</h2><p>${t('whatStood')}</p>
      ${cs.length ? `<div class="rgrid" style="grid-template-columns:minmax(0,1fr)">${cs.map(rcard).join('')}</div>` : ''}
      <div class="row" style="margin-top:16px"><a class="btn b-ind" href="${pu('reflections')}?about=${encodeURIComponent(SECS[m.sec] + '/' + m.id)}#rform">${t('rShare')}</a></div></section>
    ${isGuest ? `<div class="cta" style="margin-top:32px"><div><h3 class="d">${t('beGuestH')}</h3><p>${t('beGuestP')}</p></div><a class="btn b-line" href="${pu('guest-share')}">${t('beGuestBtn')}</a></div>`
      : `<a class="nudge" href="${pu('prayer')}"><strong>${t('weigh')}</strong><span>${t('glad')}</span><em>${t('leave')}</em></a>`}
    <nav class="pn" aria-label="${t('aMore')}">${older ? `<a href="${mu(older)}"><small>${t('prev')}</small><span>${W(older).t}</span></a>` : '<div></div>'}${newer ? `<a href="${mu(newer)}"><small>${t('next')}</small><span>${W(newer).t}</span></a>` : `<div><small>${t(m.sec)}</small><span style="font:400 15px/1.5 var(--fu);color:var(--mut)">${t('newest')}</span></div>`}</nav>
  </div>${video || bio ? `<aside class="daside only-d"><div class="dstick">${bio}${video}</div></aside>` : ''}</div><div style="height:clamp(56px,8vw,96px)"></div></main>${footer()}`;
}

function vReflections() {
  const cs = pubC(), ms = pub().slice(0, 40);
  const form = `<form data-form="refl" novalidate><div><h2 class="d">${t('rShare')}</h2><p class="hint" style="margin-top:6px">${t('rReviewed')}</p></div>
    <div class="fld"><label for="r-about">${t('rAbout')}</label><select class="inp" id="r-about" name="about">${ms.map(m => `<option value="${SECS[m.sec]}/${m.id}">${esc(W(m).t)} · ${t(m.sec)}</option>`).join('')}<option value="">${t('elsewhere')}</option></select></div>
    <fieldset><legend>${t('rKind')}</legend><div class="pills">${['peace', 'challenged', 'answered', 'other'].map((k, j) => `<label class="pill"><input type="radio" name="kind" value="${k}" ${j === 0 ? 'checked' : ''}><span>${t(k)}</span></label>`).join('')}</div></fieldset>
    <div class="fld"><label for="r-text">${t('rText')}</label><textarea class="inp" id="r-text" name="reflection" rows="6" placeholder="${t('rTextPh')}"></textarea><p class="hint">${t('anyLang')}</p></div>
    <div class="fld"><label for="r-name">${t('rName')} <small>${t('opt')}</small></label><input class="inp" id="r-name" name="name" type="text" placeholder="${t('rNamePh')}"><p class="hint">${t('anon')}</p></div>
    <label class="chk"><input type="checkbox" id="r-consent" name="consent" value="yes"><span>${t('rConsent')}</span></label>
    <p class="err" id="r-err" role="alert"></p>${honeypot}
    <button type="submit" class="btn b-ind">${t('rSend')}</button></form>
    ${thanks('/img/rt-logo.webp', `<h2 class="d">${t('rSentH')}</h2><p>${t('rSentP')}</p><button type="button" class="btn b-line" data-act="again">${t('rShare')}</button>`, 'r-thanks')}`;
  return top('reflections', `<div class="wrap ph"><p class="lab">${t('reflections')}</p><h1 class="d">${t('rTag')}</h1><p>${t('rSub')}</p>${headVerse('rVerse', 'rRef')}<p style="font-size:17px;margin-top:14px">${t('rIntro')}</p></div>`) + `<main id="main" class="mist"><div class="wrap sect">
    <div class="rlay"><div class="rfeed"><div class="row" style="justify-content:space-between;align-items:center"><h2 class="d" style="font-size:calc(var(--ds)*30px)">${t('rShared')}</h2><a class="btn b-ind jump" href="#rform">${t('rShare')}</a></div>${cs.length ? cs.map(rcard).join('') : `<p class="empty">${t('rEmpty')}</p>`}
      <div class="cta"><div><h3 class="d">${t('longer')}</h3><p>${t('beGuestP')}</p></div><a class="btn b-line" href="${pu('guest-share')}">${t('beGuestBtn')}</a></div></div>
    <div class="rform frame" id="rform">${form}</div></div></div></main>${footer()}`;
}

function vGuestShare() {
  const form = `<form data-form="guest" novalidate><div><h2 class="d">${t('gsH')}</h2><p class="hint" style="margin-top:6px">${t('gsP')}</p></div>
    <div class="f2"><div class="fld"><label for="g-name">${t('gName')}</label><input class="inp" id="g-name" name="name" type="text" autocomplete="name"></div>
    <div class="fld"><label for="g-contact">${t('gEmail')}</label><input class="inp" id="g-contact" name="contact" type="text"></div></div>
    <div class="f2"><div class="fld"><label for="g-about">${t('gAbout')} <small>${t('opt')}</small></label><input class="inp" id="g-about" name="about_them" type="text" placeholder="${t('gAboutPh')}"></div>
    <div class="fld"><label for="g-pass">${t('gPassage')}</label><input class="inp" id="g-pass" name="passage" type="text" placeholder="${t('gPassPh')}"></div></div>
    <fieldset><legend>${t('gFormat')}</legend><div class="pills">${['video', 'audio', 'text'].map((k, j) => `<label class="pill"><input type="radio" name="format" value="${k}" ${j === 0 ? 'checked' : ''}><span>${t(k)}</span></label>`).join('')}</div></fieldset>
    <div class="fld"><label for="g-link">${t('gLink')}</label><input class="inp" id="g-link" name="link" type="url" placeholder="https://"><p class="hint">${t('gLinkHint')}</p></div>
    <div class="fld"><label for="g-text">${t('gText')} <small>${t('opt')}</small></label><textarea class="inp" id="g-text" name="message" rows="6"></textarea><p class="hint">${t('gTextHint')}</p></div>
    <label class="chk"><input type="checkbox" id="g-agree" name="agree" value="yes"><span>${t('gAgree')}</span></label>
    <p class="err" id="g-err" role="alert"></p>${honeypot}
    <button type="submit" class="btn b-ind" style="align-self:flex-start">${t('gSend')}</button></form>
    ${thanks('/img/rt-logo.webp', `<h2 class="d">${t('gSentH')}</h2><p>${t('gSentP')}</p><div class="row"><a class="btn b-ind" href="${pu('guest')}">${t('guest')}</a></div>`, 'g-thanks')}`;
  return top('guest', `<div class="wrap ph"><p class="lab">${t('guest')}</p><h1 class="d">${t('gsH')}</h1><p>${t('gsP')}</p></div>`) + `<main id="main" class="mist"><div class="wrap sect fwrap"><div class="fbox frame">${form}</div>
  <aside class="aside"><div><h2 class="d">${t('gWhat')}</h2><ul class="dots"><li>${t('g1')}</li><li>${t('g2')}</li><li>${t('g3')}</li></ul></div></aside></div></main>${footer()}`;
}

function vPrayer() {
  const form = `<form data-form="prayer" novalidate><div><h2 class="d">${t('yourReq')}</h2><p class="hint" style="margin-top:6px">${t('onlyReq')}</p></div>
    <div class="f2"><div class="fld"><label for="pd-name">${t('fname')} <small>${t('opt')}</small></label><input class="inp" id="pd-name" name="name" type="text" autocomplete="given-name" placeholder="${t('anon')}"></div>
    <div class="fld"><label for="pd-contact">${t('contact')} <small>${t('opt')}</small></label><input class="inp" id="pd-contact" name="contact" type="text" placeholder="${t('reply')}"></div></div>
    <div class="fld"><label for="pd-req">${t('what')}</label><textarea class="inp" id="pd-req" name="request" rows="6" placeholder="${t('anyLang')}"></textarea></div>
    <fieldset><legend>${t('who')}</legend>
      <label class="opt"><input type="radio" name="sharing" value="Keep this private" checked><span><b>${t('o1')}</b><span>${t('o1s')}</span></span></label>
      <label class="opt"><input type="radio" name="sharing" value="May be shared without my name"><span><b>${t('o2')}</b><span>${t('o2s')}</span></span></label></fieldset>
    <label class="chk"><input type="checkbox" id="pd-agree" name="agree" value="yes"><span>${t('agree')} <a href="${pu('privacy')}">${t('pnote')}</a>.</span></label>
    <p class="err" id="pd-err" role="alert"></p>${honeypot}
    <div class="row" style="align-items:center"><button type="submit" class="btn b-ind">${t('sendReq')}</button><span class="hint">${t('straight')}</span></div></form>
    ${thanks('/img/prayer-drop-box.webp', `<h2 class="d">${t('sentH')}</h2><p>${t('sentP')}</p><p class="sos">${t('danger')}</p><div class="row"><a class="btn b-ind" href="${pu('home')}">${t('readLatest')}</a><button type="button" class="btn b-line" data-act="again">${t('another')}</button></div>`, 'pd-thanks')}`;
  return top('prayer', `<div class="wrap ph phx"><div><h1 class="d">${t('prayer')}</h1>${headVerse('prVerse', 'prRef')}<p>${t('prP')}</p></div><img src="/img/prayer-drop-box.webp" alt="${t('aBox')}" width="657" height="984"></div>`) + `<main id="main" class="mist"><div class="wrap sect fwrap"><div class="fbox frame">${form}</div>
  <aside class="aside"><div><h2 class="d">${t('cared')}</h2><ul class="dots"><li>${t('c1')}</li><li>${t('c2')}</li><li>${t('c4')}</li></ul></div></aside></div></main>${footer()}`;
}

function vAbout() {
  return `<div class="top">${header('about')}<div class="wrap abt"><div class="portrait"><img src="/img/mathew-portrait.jpg" alt="${t('aPortrait')}" width="560" height="700" style="width:100%;aspect-ratio:4/5;object-fit:cover"></div>
  <div class="txt"><p class="lab">${t('eyebrow')}</p><h1 class="d">${t('abH')}</h1><p>${t('bio1')}</p>${own('bio1b') ? `<p>${own('bio1b')}</p>` : ''}${own('story') ? `<a class="btn b-gold" href="${pu('story')}">${own('storyLink')}</a>` : ''}</div></div><div class="kas r"></div></div>
  <main id="main"><section class="wrap sect"><div class="sh"><h2 class="d">${t('truthsAbout')}</h2></div><div class="truths">${truths()}</div>
  <p style="max-width:40em;margin:clamp(40px,5vw,64px) 0 8px;font-size:20px;color:var(--body)">${t('bio2')}</p><p style="margin:0 0 28px;font-size:20px;color:var(--body)">${t('bio3')}</p>
  <div class="row"><a class="btn b-ind" href="${pu('home')}">${t('readLatest')}</a><a class="btn b-line" href="${pu('prayer')}">${t('pBtn')}</a></div></section></main>${footer()}`;
}

// Mathew's full life story, opened from the About page. A language gets this page once its text is in strings.json.
function vStory() {
  return top('about', `<div class="wrap ph"><p class="lab">${t('abH')}</p><h1 class="d">${own('storyH')}</h1><p>${own('storyRole')}</p></div>`) + `<main id="main" class="wrap sect"><a class="back" href="${pu('about')}">${t('back')}</a>
  <article class="art" style="max-width:720px">${md(own('story'))}</article>
  <div class="row"><a class="btn b-ind" href="${pu('home')}">${t('readLatest')}</a><a class="btn b-line" href="${pu('prayer')}">${t('pBtn')}</a></div></main>${footer()}`;
}

// The publishers' credit lines must stay in their own English wording in every language
const CREDITS = 'Scripture quotations marked NIV are taken from the Holy Bible, New International Version®, NIV®. Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.™ Used by permission. All rights reserved worldwide. Scripture quotations marked NKJV are taken from the New King James Version®. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved. Scripture quotations marked ESV are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. ESV Text Edition: 2025. The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be translated in whole or in part into any other language. Used by permission. All rights reserved.';
const PRIVACY = [
  [['What we collect', 'When you send a prayer request, a reflection or a guest message, we receive what you choose to write, plus your name or contact details if you add them. The website itself stores nothing. Our form service, Web3Forms, delivers your message to us by email and keeps a copy for a limited time. It also records a few technical details: your IP address (a number that identifies your internet connection), your browser, the time and the page you sent it from.'], ['Counting visits', 'We count visits so that we can see which messages people read. We use a service called GoatCounter, which sets no cookies and does not follow you to other websites. It notes the page you opened, the website or link that brought you here, your country and region, browser and device type, and screen size. It uses your IP address for a moment to work out your country and region and to avoid counting you twice, but does not store it. We see only totals, never who you are.'], ['Who sees it', 'Mathew reads every prayer request himself. Requests arrive in an email inbox that Haritha, who helps look after the website, can also open. Reflections and guest messages appear on the site only after Mathew has read them and only with your permission. We never sell or share your details.'], ['How long we keep it', 'We keep prayer requests until you ask us to remove them.'], ['Your choices', 'You can ask for anything you have sent to be removed at any time by writing to Mathew through the website.'], ['Bible quotations', CREDITS], ['Malayalam and Hindi Bible verses', 'Malayalam: <a href="https://ebible.org/mal2015/">സത്യവേദപുസ്തകം 1910, പരിഷ്കരിച്ച പതിപ്പ്</a>, © 2015 The Free Bible Foundation, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Hindi: <a href="https://ebible.org/hin2017/">इंडियन रिवाइज्ड वर्जन (IRV) हिंदी 2019</a>, © 2017, 2018, 2019 Bridge Connectivity Solutions, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Sometimes only part of a verse is quoted.']],
  [['ഞങ്ങൾ ശേഖരിക്കുന്നത്', 'പ്രാർത്ഥനാ അപേക്ഷയോ കുറിപ്പോ അതിഥി സന്ദേശമോ അയയ്ക്കുമ്പോൾ, നിങ്ങൾ എഴുതുന്നതും, നൽകിയാൽ പേരും വിലാസവും ഞങ്ങൾക്കു ലഭിക്കും. വെബ്സൈറ്റ് ഒന്നും സൂക്ഷിക്കുന്നില്ല. Web3Forms എന്ന ഫോം സേവനം നിങ്ങളുടെ സന്ദേശം ഇമെയിലായി ഞങ്ങൾക്ക് എത്തിക്കുകയും ഒരു പകർപ്പ് പരിമിതമായ കാലത്തേക്കു സൂക്ഷിക്കുകയും ചെയ്യുന്നു. ചില സാങ്കേതിക വിവരങ്ങളും അതു രേഖപ്പെടുത്തുന്നു: നിങ്ങളുടെ IP വിലാസം (നിങ്ങളുടെ ഇന്റർനെറ്റ് കണക്ഷൻ തിരിച്ചറിയുന്ന ഒരു നമ്പർ), ബ്രൗസർ, സമയം, സന്ദേശം അയച്ച പേജ്.'], ['സന്ദർശനങ്ങളുടെ എണ്ണം', 'ആളുകൾ ഏതെല്ലാം സന്ദേശങ്ങൾ വായിക്കുന്നു എന്നറിയാൻ ഞങ്ങൾ സന്ദർശനങ്ങൾ എണ്ണുന്നു. ഇതിനായി GoatCounter എന്ന സേവനമാണ് ഉപയോഗിക്കുന്നത്. അതു കുക്കികൾ ഉപയോഗിക്കുന്നില്ല, മറ്റു വെബ്സൈറ്റുകളിൽ നിങ്ങളെ പിന്തുടരുന്നുമില്ല. നിങ്ങൾ തുറന്ന പേജ്, ഇവിടെ എത്തിച്ച വെബ്സൈറ്റ് അല്ലെങ്കിൽ ലിങ്ക്, രാജ്യവും സംസ്ഥാനവും, ബ്രൗസർ, ഉപകരണത്തിന്റെ തരം, സ്ക്രീനിന്റെ വലുപ്പം എന്നിവ അതു രേഖപ്പെടുത്തുന്നു. സ്ഥലം ഏകദേശം മനസ്സിലാക്കാനും ഒരാളെ രണ്ടു തവണ എണ്ണാതിരിക്കാനും നിങ്ങളുടെ IP വിലാസം അല്പസമയത്തേക്ക് ഉപയോഗിക്കുന്നു, പക്ഷേ അതു സൂക്ഷിക്കുന്നില്ല. ആകെ എണ്ണം മാത്രമേ ഞങ്ങൾ കാണൂ, നിങ്ങൾ ആരാണെന്ന് ഒരിക്കലും അറിയില്ല.'], ['ആർക്കു കാണാം', 'എല്ലാ പ്രാർത്ഥനാ അപേക്ഷകളും മാത്യു തന്നെ വായിക്കും. അവ എത്തുന്ന ഇമെയിൽ ഇൻബോക്സ്, വെബ്സൈറ്റിന്റെ കാര്യങ്ങളിൽ സഹായിക്കുന്ന ഹരിതയ്ക്കും തുറക്കാനാകും. കുറിപ്പുകളും അതിഥി സന്ദേശങ്ങളും മാത്യു വായിച്ച ശേഷം, നിങ്ങളുടെ അനുവാദത്തോടെ മാത്രമേ പ്രസിദ്ധീകരിക്കൂ. നിങ്ങളുടെ വിവരങ്ങൾ ഒരിക്കലും വിൽക്കുകയോ പങ്കുവെക്കുകയോ ചെയ്യില്ല.'], ['എത്ര കാലം സൂക്ഷിക്കും', 'നീക്കം ചെയ്യാൻ നിങ്ങൾ ആവശ്യപ്പെടുന്നതുവരെ പ്രാർത്ഥനാ അപേക്ഷകൾ ഞങ്ങൾ സൂക്ഷിക്കും.'], ['നിങ്ങളുടെ അവകാശങ്ങൾ', 'നിങ്ങൾ അയച്ച എന്തും നീക്കം ചെയ്യാൻ എപ്പോൾ വേണമെങ്കിലും വെബ്സൈറ്റ് വഴി മാത്യുവിനോട് ആവശ്യപ്പെടാം.'], ['ബൈബിൾ വാക്യങ്ങൾ', 'മലയാളം ബൈബിൾ വാക്യങ്ങൾ: <a href="https://ebible.org/mal2015/">സത്യവേദപുസ്തകം 1910, പരിഷ്കരിച്ച പതിപ്പ്</a>, © 2015 The Free Bible Foundation, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. ചിലപ്പോൾ വാക്യത്തിന്റെ ഒരു ഭാഗം മാത്രമാണ് ഉദ്ധരിക്കുന്നത്.'], ['ഇംഗ്ലീഷ് ബൈബിൾ വാക്യങ്ങൾ', `ഇംഗ്ലീഷ് വാക്യങ്ങൾക്കുള്ള അറിയിപ്പ് പ്രസാധകർ നൽകിയ ഇംഗ്ലീഷ് രൂപത്തിൽത്തന്നെ ചേർക്കുന്നു: <span lang="en">${CREDITS}</span>`]],
  [['हम क्या लेते हैं', 'जब आप प्रार्थना अनुरोध, चिंतन या अतिथि संदेश भेजते हैं, तो हमें वह मिलता है जो आप लिखते हैं, और यदि आप जोड़ें तो आपका नाम या संपर्क। वेबसाइट स्वयं कुछ भी नहीं रखती। हमारी फ़ॉर्म सेवा, Web3Forms, आपका संदेश ईमेल द्वारा हम तक पहुँचाती है और उसकी एक प्रति सीमित समय तक रखती है। वह कुछ तकनीकी जानकारी भी दर्ज करती है: आपका IP पता (एक संख्या जो आपके इंटरनेट कनेक्शन की पहचान करती है), आपका ब्राउज़र, समय और वह पृष्ठ जहाँ से आपने संदेश भेजा।'], ['विज़िट की गिनती', 'लोग कौन-से संदेश पढ़ते हैं, यह जानने के लिए हम विज़िट गिनते हैं। इसके लिए हम GoatCounter नाम की सेवा का उपयोग करते हैं, जो कुकी नहीं लगाती और दूसरी वेबसाइटों पर आपका पीछा नहीं करती। वह आपका खोला हुआ पृष्ठ, आपको यहाँ लाने वाली वेबसाइट या लिंक, आपका देश और राज्य, ब्राउज़र, डिवाइस का प्रकार और स्क्रीन का आकार दर्ज करती है। देश और राज्य जानने और आपको दो बार न गिनने के लिए वह आपके IP पते का थोड़ी देर उपयोग करती है, पर उसे सहेजती नहीं। हमें केवल कुल संख्या दिखती है, यह कभी नहीं कि आप कौन हैं।'], ['इसे कौन देखता है', 'हर प्रार्थना अनुरोध मैथ्यू स्वयं पढ़ते हैं। अनुरोध जिस ईमेल इनबॉक्स में आते हैं, उसकी पहुँच वेबसाइट की देखभाल में मदद के लिए हरिता के पास भी है। चिंतन और अतिथि संदेश मैथ्यू के पढ़ने के बाद और केवल आपकी अनुमति से साइट पर दिखते हैं। हम आपकी जानकारी कभी बेचते या साझा नहीं करते।'], ['हम इसे कब तक रखते हैं', 'जब तक आप हटाने के लिए न कहें, हम प्रार्थना अनुरोध रखते हैं।'], ['आपके विकल्प', 'आप कभी भी वेबसाइट के माध्यम से मैथ्यू से अपनी भेजी कोई भी चीज़ हटाने के लिए कह सकते हैं।'], ['बाइबल के वचन', 'हिंदी बाइबल के वचन: <a href="https://ebible.org/hin2017/">इंडियन रिवाइज्ड वर्जन (IRV) हिंदी 2019</a>, © 2017, 2018, 2019 Bridge Connectivity Solutions, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. कभी-कभी वचन का केवल एक भाग उद्धृत किया जाता है।'], ['अंग्रेज़ी बाइबल के वचन', `अंग्रेज़ी वचनों की सूचना प्रकाशकों के मूल अंग्रेज़ी शब्दों में ही दी गई है: <span lang="en">${CREDITS}</span>`]]
];
function vPrivacy() {
  return top('', `<div class="wrap ph"><h1 class="d">${t('prvH')}</h1><p>${t('prvP')}</p></div>`) + `<main id="main" class="wrap sect"><div class="legal">${PRIVACY[LI()].map(([h, p]) => `<h2 class="d">${h}</h2><p>${p}</p>`).join('')}</div></main>${footer()}`;
}
function v404() {
  return top('', `<div class="wrap ph"><h1 class="d">${t('nfH')}</h1><p>${t('nfP')}</p><div class="row" style="margin-top:24px"><a class="btn b-gold" href="${pu('home')}">${t('readLatest')}</a></div></div>`) + `<main id="main"></main>${footer()}`;
}

/* ---------- write everything ---------- */
const written = [];
function write(rel, html) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
  if (rel.endsWith('index.html')) written.push(rel.replace(/index\.html$/, ''));
}
function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    e.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
copyDir(path.join(ROOT, 'static'), OUT);
copyDir(path.join(ROOT, 'media'), path.join(OUT, 'media'));
const css = fs.readFileSync(path.join(ROOT, 'src/style.css'), 'utf8');
const js = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
ASSET_V = crypto.createHash('md5').update(css + js).digest('hex').slice(0, 8);
fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'assets/style.css'), css);
fs.writeFileSync(path.join(OUT, 'assets/app.js'), js);

const descOf = m => { const w = W(m); return w.v ? `“${w.v}” ${refShort(w.ref)}` : exc(m); };
for (const lg of ['en', 'ml', 'hi']) {
  lang = lg; ALT_LANGS = ['en', 'ml', 'hi'];
  const at = (p, view, meta = {}) => { HERE = p; write(path.join(PFX(lg).slice(1), p, 'index.html'), page({ ...meta, body: view() })); };
  at('', vHome);
  const paged = (key, sec, items) => {
    const base = PAGEMAP[key], pages = Math.max(1, Math.ceil(items.length / PER));
    for (let n = 1; n <= pages; n++) {
      const p = n === 1 ? base : `${base}page/${n}/`;
      at(p, () => vList(sec, items.slice((n - 1) * PER, n * PER), n, pages, base), { title: sec ? t(sec) : t('messages'), desc: sec ? TR[sec][LI()][0] : t('allP') });
    }
  };
  paged('messages', null, pub());
  for (const sec of ['guided', 'rooted', 'renewed']) paged(sec, sec, pub().filter(m => m.sec === sec));
  at(PAGEMAP.guest, vGuest, { title: t('guest'), desc: t('gP') });
  at(PAGEMAP['guest-share'], vGuestShare, { title: t('gsH'), desc: t('gsP') });
  at(PAGEMAP.reflections, vReflections, { title: t('reflections'), desc: t('rSub') });
  at(PAGEMAP.prayer, vPrayer, { title: t('prayer'), desc: t('prP') });
  at(PAGEMAP.about, vAbout, { title: t('abH'), desc: t('bioShort'), image: '/img/share.jpg' });
  if (own('story')) {
    ALT_LANGS = ['en', 'ml', 'hi'].filter((_, i) => L.story[i]);
    at(PAGEMAP.story, vStory, { title: own('storyH'), desc: t('bio1') });
    ALT_LANGS = ['en', 'ml', 'hi'];
  }
  at(PAGEMAP.privacy, vPrivacy, { title: t('prvH'), desc: t('prvP') });
  for (const m of pub()) at(msgPath(m), () => vMessage(m), { title: W(m).t, desc: descOf(m), type: 'article' });
}
// 404 (links work from any folder; not counted, because its canonical address is the home page's). The web host only shows /404.html, so a missing Malayalam or Hindi address is sent on to that language's page.
HERE = '';
for (const lg of ['ml', 'hi', 'en']) {
  lang = lg;
  const send = lg === 'en' ? '<script>(function(){var m=location.pathname.match(/^\\/(ml|hi)\\//);if(m)location.replace("/"+m[1]+"/404.html")})()</script>' : '';
  fs.writeFileSync(path.join(OUT, PFX(lg).slice(1), '404.html'), page({ title: t('nfH'), body: send + v404(), count: false }));
}

// Sitemap, robots, feed
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${written.map(p => `<url><loc>${SITE}/${p}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
lang = 'en';
const xesc = s => esc(s).replace(/'/g, '&#39;');
fs.writeFileSync(path.join(OUT, 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Reflect with Thayyil</title><link>${SITE}/</link><description>${xesc(t('lead'))}</description><language>en</language>
${pub().slice(0, 30).map(m => { const w = W(m); return `<item><title>${xesc(w.t)}</title><link>${SITE + mu(m)}</link><guid>${SITE + mu(m)}</guid><pubDate>${new Date(m.d + 'T05:00:00+05:30').toUTCString()}</pubDate><category>${xesc(t(m.sec))}</category><description>${xesc((w.v ? '“' + w.v + '” ' + w.ref + ' — ' : '') + exc(m))}</description></item>`; }).join('\n')}
</channel></rss>\n`);
if (fs.existsSync(path.join(ROOT, 'CNAME'))) fs.copyFileSync(path.join(ROOT, 'CNAME'), path.join(OUT, 'CNAME'));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

console.log(`Built ${written.length} pages for ${TODAY}: ${pub().length} messages published, ${M.length - pub().length} scheduled, ${pubC().length} reflections.`);
