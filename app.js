(() => {
'use strict';

/* ───────── helpers ───────── */
const $ = s => document.querySelector(s);
const cv = $('#scene'), ctx = cv.getContext('2d');
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeBack = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }
const h2 = (i, j, k = 0) => hash((i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ 0x9e3779b9);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const slugify = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th');

/* ───────── family data ───────── */
const FAM_COL = ['#d9694a', '#5b9f47', '#e0a526', '#3f8fbd'];
const ROOT_COL = '#b8863b';
const SIZE = g => ({ R: [46, 40, 34, 30, 27, 25, 24][Math.min(g, 7) - 1] });
const FS = g => [22, 20, 18, 16.5, 15.5, 14.5, 14][Math.min(g, 7) - 1];
const YSTEP = 280, Y0 = 190, STAG = 0;

const all = [];
let rootNode;
(function parse() {
  const stack = [];
  const seen = new Map();
  for (const raw of window.FAMILY_OUTLINE.split('\n')) {
    if (!raw.trim()) continue;
    const depth = (raw.match(/^ */)[0].length) / 2;
    const parts = raw.trim().split('|').map(s => s.trim());
    const mk = (nm) => { const dec = /\(deceased\)/i.test(nm); const name = nm.replace(/\(deceased\)/i, '').replace(/\s+/g, ' ').trim();
      let slug = slugify(name); const c = (seen.get(slug) || 0) + 1; seen.set(slug, c); if (c > 1) slug += '-' + c;
      return { name, deceased: dec, slug }; };
    const person = mk(parts[0]);
    const n = { id: all.length, ...person, spouses: parts.slice(1).map(mk), gen: depth + 1, parent: null, children: [], expanded: false,
      x: 0, y: 0, tx: 0, ty: 0, g: 0, tv: false, dx: 0, dy: 1, tdx: 0, tdy: 1 };
    if (depth > 0) { n.parent = stack[depth - 1]; n.parent.children.push(n); }
    stack[depth] = n; stack.length = depth + 1;
    all.push(n);
  }
  rootNode = all[0];
  for (const n of all) {
    const p = n.parent;
    n.fam = n.gen === 1 ? -1 : (n.gen === 2 ? p.children.indexOf(n) : p.fam);
    n.col = n.fam < 0 ? ROOT_COL : FAM_COL[n.fam % 4];
    const s = SIZE(n.gen); n.R = s.R; n.rs = s.R * .72;
    n.lw = 2 * n.R + 70; n.slw = n.lw; n.offs = [0]; n.ext = [n.lw / 2, n.lw / 2]; n.w = n.lw + 12; n.dim = 1; n.dimT = 1;
    n.people = 1 + n.spouses.length;
  }
  for (let i = all.length - 1; i >= 0; i--) { const n = all[i]; n.total = n.people + n.children.reduce((a, c) => a + c.total, 0); n.desc = n.total - n.people; }
  rootNode.expanded = true;
})();
const TOTAL_PEOPLE = rootNode.total;
const MAXGEN = Math.max(...all.map(n => n.gen));
const famNodes = rootNode.children;

/* ───────── faces ───────── */
const LS_KEY = 'esuerte-faces-v1';
let stored = {}; try { stored = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) {}
const faceCache = new Map();
function faceImg(slug) {
  const src = stored[slug] || (window.FACES || {})[slug];
  if (!src) return null;
  let e = faceCache.get(slug);
  if (!e || e.src !== src) { const im = new Image(); e = { src, im, ok: false }; im.onload = () => e.ok = true; im.src = src; faceCache.set(slug, e); }
  return e.ok ? e.im : null;
}
function saveFace(slug, dataUrl) {
  if (dataUrl) stored[slug] = dataUrl; else delete stored[slug];
  try { localStorage.setItem(LS_KEY, JSON.stringify(stored)); } catch (e) { alert('Browser storage is full, so this face could not be kept.'); }
  faceCache.delete(slug);
}

/* ───────── layout ───────── */
let fullMode = false;
function relayout() {
  for (const n of all) n.tv = false;
  rootNode.tv = true;
  for (const n of all) if (n.tv && n.expanded) for (const c of n.children) c.tv = true;
  const sw = new Map();
  const stag = n => false;
  const width = n => {
    let s = 0;
    if (n.expanded) { const st = stag(n); for (const c of n.children) { const wc = width(c); const own = (st && !c.expanded) ? c.w * .58 : wc; sw.set(c, own); s += own; } }
    const w = Math.max(n.w, s); if (!sw.has(n)) sw.set(n, w); return w;
  };
  if (fullMode) { fanLayout(); return; }
  width(rootNode);
  const place = (n, cx, y) => {
    n.tx = cx; n.ty = y;
    if (!n.expanded) return;
    let tot = 0; for (const c of n.children) tot += sw.get(c);
    let x = cx - tot / 2; const st = stag(n);
    n.children.forEach((c, i) => { place(c, x + sw.get(c) / 2, y + YSTEP + (st && i % 2 ? STAG : 0)); x += sw.get(c); });
  };
  place(rootNode, 0, Y0); updateFocus();
}
const FAN_R0 = 700, FAN_RS = 1200, FAN_SQ = .62;
function fanLayout() {
  const leaves = new Map();
  const cnt = n => { let c = 0; if (n.expanded && n.children.length) for (const k of n.children) c += cnt(k); else c = 1; leaves.set(n, c); return c; };
  cnt(rootNode);
  const A0 = 9 * Math.PI / 180, SPAN = Math.PI - 2 * A0, cx = 0, cy = Y0;
  const place = (n, a0, a1) => {
    const a = (a0 + a1) / 2, r = n.gen === 1 ? 0 : FAN_R0 + (n.gen - 2) * FAN_RS;
    n.tdx = Math.cos(a); n.tdy = Math.sin(a) * FAN_SQ; n.tx = cx + Math.cos(a) * r; n.ty = cy + Math.sin(a) * r * FAN_SQ;
    if (n.gen === 1) { n.tdx = 0; n.tdy = 1; }
    if (!n.expanded) return;
    let s = a0; const tot = leaves.get(n);
    for (const c of n.children) { const w = (a1 - a0) * leaves.get(c) / tot; place(c, s, s + w); s += w; }
  };
  place(rootNode, A0, A0 + SPAN);
}
function updateFocus() {
  const path = new Set(); if (sel && !fullMode) for (let p = sel.n; p; p = p.parent) path.add(p);
  for (const n of all) n.dimT = (fullMode || !sel || path.has(n) || n.parent === sel.n) ? 1 : .5;
  renderCrumbs();
}
function renderCrumbs() {
  const box = $('#crumbs'); document.body.classList.toggle('focus', !!sel || fullMode);
  if (!sel || fullMode) { box.hidden = true; return; }
  const path = []; for (let p = sel.n; p; p = p.parent) path.unshift(p);
  box.innerHTML = ''; box.hidden = false;
  path.forEach((n, i) => {
    if (i) { const sep = document.createElement('span'); sep.textContent = '›'; box.appendChild(sep); }
    const b = document.createElement('button'); b.type = 'button'; b.textContent = n.gen === 1 ? 'Salome & Cayetano' : n.name.split(' ').slice(0, 2).join(' ');
    b.style.setProperty('--c', n.col); if (i === path.length - 1) b.className = 'cur';
    b.onclick = () => n.gen === 1 ? goHome() : reveal(n); box.appendChild(b);
  });
}
function collapse(n) { n.expanded = false; for (const c of n.children) collapse(c); }
function expandAll(n) { if (n.children.length) { n.expanded = true; n.children.forEach(expandAll); } }
function visibleNodes() { return all.filter(n => n.tv); }

/* ───────── camera ───────── */
let W = 0, H = 0, DPR = 1;
const cam = { x: 0, y: -300, z: .5 }, tcam = { x: 0, y: -300, z: .5 };
let userMoving = false;
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
}
function bounds(nodes, pad = 0) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const n of nodes) {
    a = Math.min(a, n.tx - n.w / 2); c = Math.max(c, n.tx + n.w / 2);
    b = Math.min(b, n.ty - n.R - 10); d = Math.max(d, n.ty + n.R + 130);
  }
  return { a: a - pad, b: b - pad, c: c + pad, d: d + pad };
}
const cardOpenM = () => !$('#card').hidden;
function fit(bx, { maxZ = 1.15, minZ = .008, snap = false } = {}) {
  const cardOpen = !$('#card').hidden && W > 700;
  const padT = (sel || fullMode) ? (W < 700 ? 120 : 118) : (W < 700 ? 150 : 190), padB = (W < 700 ? (cardOpenM() ? H * .5 : 130) : 96), padL = 20, padR = cardOpen ? 372 : 20;
  const bw = Math.max(bx.c - bx.a, 200), bh = Math.max(bx.d - bx.b, 200);
  const z = clamp(Math.min((W - padL - padR) / bw, (H - padT - padB) / bh), minZ, maxZ);
  const ucx = (padL + W - padR) / 2, ucy = (padT + H - padB) / 2;
  tcam.z = z; tcam.x = (bx.a + bx.c) / 2 - (ucx - W / 2) / z; tcam.y = (bx.b + bx.d) / 2 - (ucy - H / 2) / z;
  if (snap || reduceMotion) Object.assign(cam, tcam);
}
function heroView(snap) {
  const kids = rootNode.children;
  const b = bounds([rootNode, ...kids]);
  b.b = -900; b.a = Math.min(b.a, -700); b.c = Math.max(b.c, 700);
  fit(b, { maxZ: .8, snap });
}
function focusView(n, snap) {
  const set = [n]; if (n.expanded) set.push(...n.children); if (n.parent) set.push(n.parent);
  if (n.gen === 1) return heroView(snap);
  fit(bounds(set), { maxZ: 1.05, snap });
}
function fullView() {
  let a = 1e9, c = -1e9, d = -1e9;
  for (const n of visibleNodes()) { a = Math.min(a, n.tx); c = Math.max(c, n.tx); d = Math.max(d, n.ty); }
  fit({ a: a - 400, b: -620, c: c + 400, d: d + 500 }, { maxZ: 1, minZ: .004 });
}

/* ───────── selection / interaction state ───────── */
let sel = null;        // {node, who}  who: 0 person, 1.. spouse index
let hoverKey = null;
let hits = [];

function toggle(n) {
  if (fullMode) return;
  if (n.children.length) {
    if (n.expanded && n !== rootNode) { collapse(n); }
    else {
      if (n.parent) for (const s of n.parent.children) if (s !== n) collapse(s);
      n.expanded = true;
    }
  }
  relayout();
  focusView(n.expanded ? n : (n.parent || n));
}
function select(n, who = 0, { fly = true } = {}) {
  sel = { n, who }; updateFocus();
  updateFamPills(); showCard();
  if (fullMode) { if (fly) { const z = Math.max(tcam.z, .7); tcam.x = n.tx; tcam.y = n.ty + 40; tcam.z = Math.min(z, 1.1); } }
  $('#title').classList.add('dim');
}
function reveal(n) {
  if (fullMode) { select(n, 0); return; }
  const path = []; for (let p = n; p; p = p.parent) path.unshift(p);
  collapse(rootNode); rootNode.expanded = true;
  for (const p of path.slice(0, -1)) { p.expanded = true; }
  relayout(); select(n, 0, { fly: false }); focusView(n.children.length ? (n.expanded = true, relayout(), n) : n);
}
function goHome() {
  if (fullMode) exitFull(true);
  collapse(rootNode); rootNode.expanded = true; sel = null; updateFocus(); hideCard(); relayout(); heroView(); updateFamPills();
  $('#title').classList.remove('dim'); $('#sub').textContent = 'Tap a root to watch it grow';
}
function enterFull() {
  fullMode = true; expandAll(rootNode); relayout(); fullView();
  $('#btnFull').textContent = '🌱 Back to the roots'; $('#title').classList.add('dim'); updateFamPills();
}
function exitFull(silent) {
  fullMode = false; collapse(rootNode); rootNode.expanded = true; relayout();
  $('#btnFull').textContent = '🌳 See the whole family tree';
  if (!silent) { sel = null; hideCard(); heroView(); $('#title').classList.remove('dim'); updateFamPills(); }
}

/* ───────── UI: pills, stats, card, search ───────── */
const famBox = $('#families');
famNodes.forEach((n, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fam'; b.style.setProperty('--c', FAM_COL[i % 4]);
  b.innerHTML = `<i></i>${n.name.split(' ')[0]} <small>${n.total}</small>`;
  b.onclick = () => { if (fullMode) { select(n, 0); return; } reveal(n); n.expanded = true; relayout(); select(n, 0, { fly: false }); focusView(n); };
  famBox.appendChild(b);
});
function updateFamPills() {
  [...famBox.children].forEach((b, i) => { const n = famNodes[i]; const cur = sel && sel.n.fam === i; b.classList.toggle('on', !!cur); });
}
$('#stats').textContent = `${TOTAL_PEOPLE} family members · ${MAXGEN} generations · 4 branches`;

const card = $('#card');
function faceSVG() { return `<svg viewBox="0 0 100 100"><defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8ecd3"/><stop offset="1" stop-color="#ead3a9"/></linearGradient></defs><rect width="100" height="100" fill="url(#fg)"/><circle cx="50" cy="40" r="17" fill="#cfb48a"/><path d="M16 100c2-24 16-36 34-36s32 12 34 36z" fill="#cfb48a"/></svg>`; }
function entityOf(s) { // {name, slug, deceased}
  return s.who === 0 ? s.n : s.n.spouses[s.who - 1];
}
function showCard() {
  if (!sel) return;
  const { n, who } = sel, e = entityOf(sel);
  card.hidden = false; card.style.setProperty('--c', n.col);
  const img = faceImg(e.slug);
  const face = $('#cardFace');
  if (img) { face.innerHTML = ''; face.style.backgroundImage = `url(${stored[e.slug] || window.FACES[e.slug]})`; }
  else { face.style.backgroundImage = ''; face.innerHTML = faceSVG(); }
  $('#cardKind').textContent = n.gen === 1 ? 'The roots' : `${ordinal(n.gen)} generation${n.fam >= 0 ? ' · ' + famNodes[n.fam].name.split(' ')[0] + ' branch' : ''}`;
  $('#cardName').textContent = e.name + (e.deceased ? ' †' : '');
  const chips = $('#cardChips'); chips.innerHTML = '';
  const addChip = (label, fn) => { const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.textContent = label; c.onclick = fn; chips.appendChild(c); };
  let line = '';
  if (who === 0) {
    if (n.spouses.length) line += `Married to ${n.spouses.map(s => s.name + (s.deceased ? ' †' : '')).join(' and ')}. `;
    if (n.parent) line += `Child of ${n.parent.name}${n.parent.spouses[0] ? ' & ' + n.parent.spouses[0].name : ''}. `;
    if (n.children.length) line += `${n.children.length} ${n.children.length === 1 ? 'child' : 'children'}, ${n.desc} in all below.`; else line += 'No children listed yet.';
    n.spouses.forEach((sp, i) => addChip('♥ ' + sp.name.split(' ')[0], () => select(n, i + 1, { fly: false })));
    if (n.parent) addChip('↑ ' + n.parent.name.split(' ')[0], () => reveal(n.parent));
    n.children.forEach(c => addChip(c.name.split(' ')[0], () => reveal(c)));
  } else {
    line = `Married to ${n.name}${n.deceased ? ' †' : ''}.`;
    addChip('→ ' + n.name.split(' ')[0], () => select(n, 0, { fly: false }));
  }
  $('#cardLine').textContent = line;
  $('#cardHint').textContent = `Or commit the photo as img/faces/${e.slug}.jpg`;
  $('#faceDel').hidden = !stored[e.slug];
  $('#file').value = '';
}
function hideCard() { card.hidden = true; }
$('#cardClose').onclick = () => { sel = null; hideCard(); updateFamPills(); updateFocus(); };
$('#file').onchange = ev => {
  const f = ev.target.files[0]; if (!f || !sel) return;
  const e = entityOf(sel); const url = URL.createObjectURL(f); const im = new Image();
  im.onload = () => {
    const s = 280, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
    const m = Math.min(im.width, im.height); g.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, s, s);
    saveFace(e.slug, c.toDataURL('image/jpeg', .85)); URL.revokeObjectURL(url); showCard();
  }; im.src = url;
};
$('#faceDel').onclick = () => { if (sel) { saveFace(entityOf(sel).slug, null); showCard(); } };
$('#btnHome').onclick = goHome;
$('#btnFull').onclick = () => fullMode ? (exitFull(false)) : enterFull();

const q = $('#q'), results = $('#results');
const people = [];
for (const n of all) { people.push({ n, who: 0, name: n.name }); n.spouses.forEach((s, i) => people.push({ n, who: i + 1, name: s.name })); }
q.addEventListener('input', () => {
  const v = q.value.trim().toLowerCase(); results.innerHTML = '';
  if (v.length < 2) { results.hidden = true; return; }
  const m = people.filter(p => p.name.toLowerCase().includes(v)).slice(0, 8);
  m.forEach(p => {
    const li = document.createElement('li'); li.innerHTML = `${p.name}<small>${ordinal(p.n.gen)} generation${p.who ? ' · spouse of ' + p.n.name : ''}</small>`;
    li.onclick = () => { q.value = ''; results.hidden = true; q.blur(); reveal(p.n); if (p.who) select(p.n, p.who, { fly: false }); };
    results.appendChild(li);
  });
  results.hidden = !m.length;
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('.search')) results.hidden = true; });

/* ───────── backdrop: sky, hills, ground ───────── */
const surf = x => 5 * Math.sin(x * .0045) + 3 * Math.sin(x * .017 + 1);
const clouds = Array.from({ length: 11 }, (_, i) => ({ x: (i - 5) * 520 + h2(i, 1) * 200, y: -1500 + h2(i, 2) * 700, s: .7 + h2(i, 3) * .9, v: 6 + h2(i, 4) * 10 }));
const birds = Array.from({ length: 6 }, (_, i) => ({ x: (i - 3) * 380, y: -1050 - h2(i, 7) * 360, v: 38 + h2(i, 8) * 24, ph: h2(i, 9) * 6 }));

function drawSky(t) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5fb4ec'); g.addColorStop(.6, '#a9dcf8'); g.addColorStop(1, '#e4f6ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun (parallaxed with the camera)
  const sx = W * .5 + (900 - cam.x * .25) * cam.z * .8, sy = H * .5 + (-1350 - cam.y * .25) * cam.z * .8;
  const sr = clamp(60 * cam.z * 1.4, 26, 90);
  const sg = ctx.createRadialGradient(sx, sy, sr * .3, sx, sy, sr * 4.2); sg.addColorStop(0, 'rgba(255,244,190,.95)'); sg.addColorStop(.25, 'rgba(255,236,150,.4)'); sg.addColorStop(1, 'rgba(255,236,150,0)');
  ctx.fillStyle = sg; ctx.fillRect(sx - sr * 5, sy - sr * 5, sr * 10, sr * 10);
  ctx.fillStyle = '#fff4b8'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe680'; ctx.beginPath(); ctx.arc(sx, sy, sr * .82, 0, TAU); ctx.fill();
}
function worldT(par = 1) { // world transform with horizontal/vertical parallax
  ctx.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (W / 2 - cam.x * cam.z * par), DPR * (H / 2 - cam.y * cam.z * par));
}
function drawCloud(c, t) {
  const x = ((c.x + t * c.v + 4000) % 8000) - 4000;
  ctx.save(); ctx.translate(x, c.y); ctx.scale(c.s * 2, c.s * 2);
  const puffs = [[-40, 6, 30], [-12, -10, 38], [24, -4, 34], [52, 8, 26], [8, 10, 34]];
  ctx.fillStyle = 'rgba(190,220,240,.55)'; for (const p of puffs) { ctx.beginPath(); ctx.arc(p[0], p[1] + 6, p[2], 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.95)'; for (const p of puffs) { ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawHills() {
  const layers = [{ par: .35, col: '#b7dcc0', base: -230, amp: 120, f: .0016, ph: 0 }, { par: .6, col: '#92c98f', base: -130, amp: 80, f: .0026, ph: 2 }, { par: .82, col: '#74b86a', base: -50, amp: 46, f: .004, ph: 4 }];
  for (const L of layers) {
    worldT(L.par);
    const x0 = cam.x * L.par - W / 2 / cam.z - 100, x1 = cam.x * L.par + W / 2 / cam.z + 100, st = Math.max(24, 18 / cam.z);
    ctx.beginPath(); ctx.moveTo(x0, 600);
    for (let x = x0; x <= x1 + st; x += st) ctx.lineTo(x, L.base - L.amp * (.5 + .5 * Math.sin(x * L.f + L.ph)) - L.amp * .35 * Math.sin(x * L.f * 2.7 + L.ph * 2));
    ctx.lineTo(x1 + st, 600); ctx.closePath(); ctx.fillStyle = L.col; ctx.fill();
  }
}
function drawCottage(t) {
  const bx = -760, by = surf(bx) + 6;
  ctx.save(); ctx.translate(bx, by);
  // little shadow + walls
  ctx.fillStyle = 'rgba(40,70,30,.25)'; ctx.beginPath(); ctx.ellipse(10, 4, 150, 14, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff1d2'; ctx.fillRect(-100, -130, 200, 130); ctx.strokeStyle = '#b38a5a'; ctx.lineWidth = 3; ctx.strokeRect(-100, -130, 200, 130);
  // timber lines
  ctx.strokeStyle = 'rgba(138,90,58,.55)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-100, -85); ctx.lineTo(100, -85); ctx.moveTo(0, -130); ctx.lineTo(0, -85); ctx.stroke();
  // roof
  ctx.fillStyle = '#c0553a'; ctx.beginPath(); ctx.moveTo(-124, -126); ctx.lineTo(0, -222); ctx.lineTo(124, -126); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8e3a26'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(80,25,15,.28)'; ctx.lineWidth = 3; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-124 + i * 20, -126 - i * 24); ctx.lineTo(124 - i * 20, -126 - i * 24); ctx.stroke(); }
  // chimney
  ctx.fillStyle = '#9b6a4a'; ctx.fillRect(48, -208, 26, 54); ctx.fillStyle = '#7d5239'; ctx.fillRect(44, -214, 34, 10);
  // door + windows
  ctx.fillStyle = '#7a4a28'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-18, -80, 36, 80, [18, 18, 0, 0]) : ctx.rect(-18, -80, 36, 80); ctx.fill();
  ctx.fillStyle = '#f6c453'; ctx.beginPath(); ctx.arc(9, -38, 3, 0, TAU); ctx.fill();
  for (const wx of [-72, 46]) { ctx.fillStyle = '#ffe9a6'; ctx.fillRect(wx, -112, 28, 34); ctx.strokeStyle = '#7a4a28'; ctx.lineWidth = 3.5; ctx.strokeRect(wx, -112, 28, 34); ctx.beginPath(); ctx.moveTo(wx + 14, -112); ctx.lineTo(wx + 14, -78); ctx.moveTo(wx, -95); ctx.lineTo(wx + 28, -95); ctx.stroke(); }
  // flower boxes
  for (const wx of [-74, 44]) { ctx.fillStyle = '#8a5a3a'; ctx.fillRect(wx, -76, 32, 8); for (let i = 0; i < 4; i++) { ctx.fillStyle = ['#ef6f6c', '#ffd25e', '#ff9ac4', '#ffffff'][i]; ctx.beginPath(); ctx.arc(wx + 5 + i * 7.5, -80, 4, 0, TAU); ctx.fill(); } }
  // smoke
  if (!reduceMotion) for (let i = 0; i < 5; i++) { const k = ((t * .12 + i / 5) % 1); ctx.fillStyle = `rgba(255,255,255,${.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(61 + Math.sin(k * 6 + i) * 10 + k * 26, -222 - k * 100, 8 + k * 16, 0, TAU); ctx.fill(); }
  ctx.restore();
  // fence
  ctx.save();
  for (let x = -600; x <= -380; x += 26) {
    const y = surf(x) + 8;
    ctx.fillStyle = '#fff6e3'; ctx.strokeStyle = '#b38a5a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x - 7, y - 50); ctx.lineTo(x, y - 60); ctx.lineTo(x + 7, y - 50); ctx.lineTo(x + 7, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.strokeStyle = '#d9c29a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-607, surf(-607) - 36); ctx.lineTo(-380, surf(-380) - 36); ctx.moveTo(-607, surf(-607) - 16); ctx.lineTo(-380, surf(-380) - 16); ctx.stroke();
  ctx.restore();
}
function drawGround(x0, x1, yTop, yBot) {
  const st = Math.max(30, 10 / cam.z);
  // soil
  const sg = ctx.createLinearGradient(0, 0, 0, 2800);
  sg.addColorStop(0, '#9a6a40'); sg.addColorStop(.25, '#7d5230'); sg.addColorStop(.6, '#5f3d25'); sg.addColorStop(1, '#43291a');
  ctx.beginPath(); ctx.moveTo(x0, yBot + 50);
  for (let x = x0; x <= x1 + st; x += st) ctx.lineTo(x, surf(x));
  ctx.lineTo(x1 + st, yBot + 50); ctx.closePath(); ctx.fillStyle = sg; ctx.fill();
  // strata
  if (yBot > 40) {
    for (let k = 0; k < 14; k++) {
      const by = 150 + k * 230; if (by < yTop - 40 || by > yBot + 40) continue;
      ctx.beginPath();
      for (let x = x0; x <= x1 + st; x += st) { const y = by + 22 * Math.sin(x * .0031 + k * 1.7) + 12 * Math.sin(x * .011 + k); x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.strokeStyle = 'rgba(50,28,14,.12)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.translate(0, 7); ctx.strokeStyle = 'rgba(230,180,120,.05)'; ctx.lineWidth = 3; ctx.stroke(); ctx.translate(0, -7);
    }
  }
  // rocks, pebbles, worms by cell
  const C = 300, cx0 = Math.floor(x0 / C), cx1 = Math.floor(x1 / C), cy0 = Math.max(0, Math.floor(yTop / C)), cy1 = Math.min(11, Math.floor(yBot / C));
  const cells = (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
  const detail = cells < 160, mid = cells < 900;
  const RC = [['#b9ae9c', '#8b8071', '#6c6154'], ['#c4b59b', '#9a8a70', '#75684f'], ['#a7a39a', '#7b776e', '#5b5851'], ['#c6a98a', '#977a5c', '#6f5640']];
  for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
    const n = h2(cx, cy, 3) < .3 ? 1 : 0, m = h2(cx, cy, 4) < .08 ? 1 : 0;
    for (let k = 0; k < n + m; k++) {
      const rx = (cx + .1 + h2(cx, cy, 10 + k) * .8) * C, ry = Math.max(70, (cy + .1 + h2(cx, cy, 20 + k) * .8) * C);
      const size = 12 + h2(cx, cy, 30 + k) * 38; if (!mid && size < 34) continue;
      const pal = RC[(h2(cx, cy, 40 + k) * 4) | 0], sides = 9;
      ctx.beginPath();
      for (let i = 0; i < sides; i++) { const a = i / sides * TAU, r = size * (.78 + h2(cx * 7 + i, cy, 50 + k) * .38); const px = rx + Math.cos(a) * r * 1.2, py = ry + Math.sin(a) * r * .8; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fillStyle = pal[1]; ctx.fill(); ctx.strokeStyle = pal[2]; ctx.lineWidth = Math.max(2, size * .06); ctx.stroke();
      if (mid) { ctx.beginPath(); ctx.ellipse(rx - size * .22, ry - size * .24, size * .6, size * .3, -.3, 0, TAU); ctx.fillStyle = pal[0]; ctx.globalAlpha = .75; ctx.fill(); ctx.globalAlpha = 1; }
      if (detail && size > 30) { ctx.strokeStyle = pal[2]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(rx - size * .3, ry + size * .1); ctx.lineTo(rx + size * .1, ry + size * .35); ctx.moveTo(rx + size * .2, ry - size * .1); ctx.lineTo(rx + size * .5, ry + size * .12); ctx.stroke(); }
    }
    if (detail) {
      for (let k = 0; k < 3; k++) { // pebbles & grit
        const px = (cx + h2(cx, cy, 60 + k)) * C, py = Math.max(60, (cy + h2(cx, cy, 70 + k)) * C), r = 2 + h2(cx, cy, 80 + k) * 5;
        ctx.fillStyle = h2(cx, cy, 90 + k) < .5 ? 'rgba(210,180,140,.55)' : 'rgba(40,22,10,.4)'; ctx.beginPath(); ctx.ellipse(px, py, r * 1.3, r, 0, 0, TAU); ctx.fill();
      }
      if (h2(cx, cy, 5) < .04) { // earthworm
        const wx = (cx + .2 + h2(cx, cy, 6) * .6) * C, wy = Math.max(90, (cy + .3 + h2(cx, cy, 7) * .5) * C);
        ctx.beginPath(); ctx.moveTo(wx, wy); ctx.bezierCurveTo(wx + 14, wy - 20, wx + 30, wy + 14, wx + 46, wy - 6); ctx.bezierCurveTo(wx + 56, wy - 14, wx + 64, wy + 2, wx + 76, wy - 4);
        ctx.strokeStyle = '#d98a86'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke(); ctx.strokeStyle = 'rgba(255,200,190,.5)'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineCap = 'butt';
      }
      if (h2(cx, cy, 8) < .02) { // buried acorn
        const ax = (cx + .5) * C, ay = Math.max(110, (cy + .5) * C);
        ctx.fillStyle = '#b97a3c'; ctx.beginPath(); ctx.ellipse(ax, ay + 4, 9, 12, .4, 0, TAU); ctx.fill(); ctx.fillStyle = '#7a4a28'; ctx.beginPath(); ctx.ellipse(ax - 1, ay - 6, 11, 6, .4, 0, TAU); ctx.fill();
      }
    }
  }
  // grass band
  const gg = ctx.createLinearGradient(0, -20, 0, 44); gg.addColorStop(0, '#8ed25a'); gg.addColorStop(1, '#4c9a38');
  ctx.beginPath();
  for (let x = x0; x <= x1 + st; x += st) { const y = surf(x) - 2; x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
  for (let x = x1 + st; x >= x0; x -= st) ctx.lineTo(x, surf(x) + 32 + 5 * Math.sin(x * .05));
  ctx.closePath(); ctx.fillStyle = gg; ctx.fill();
  if (cam.z > .1) { // blades
    const bs = Math.max(11, 3 / cam.z);
    for (let x = Math.floor(x0 / bs) * bs; x < x1; x += bs) {
      const r = h2(x | 0, 5), hgt = 9 + r * 15, lean = (h2(x | 0, 6) - .5) * 10, y = surf(x);
      ctx.fillStyle = r < .4 ? '#6cba45' : r < .75 ? '#9bdc62' : '#4c9a38';
      ctx.beginPath(); ctx.moveTo(x - 3, y + 2); ctx.quadraticCurveTo(x + lean * .4, y - hgt * .5, x + lean, y - hgt); ctx.quadraticCurveTo(x + lean * .4 + 2, y - hgt * .4, x + 3, y + 2); ctx.fill();
    }
  }
}
function drawMeadowDetails(x0, x1) {
  if (cam.z < .1) return;
  const gs = 150;
  for (let c = Math.floor(x0 / gs); c <= Math.floor(x1 / gs); c++) {
    const r = h2(c, 99);
    if (r < .62) { // wildflower
      const x = (c + h2(c, 98)) * gs; if (Math.abs(x) < 130 || (x > -620 && x < -360)) continue; const y = surf(x);
      const col = ['#ff7f7f', '#ffd25e', '#ffffff', '#c68cff', '#ff9ac4'][(h2(c, 97) * 5) | 0], hgt = 22 + h2(c, 96) * 20;
      ctx.strokeStyle = '#4c9a38'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.quadraticCurveTo(x + 4, y - hgt / 2, x, y - hgt); ctx.stroke();
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 5, y - hgt + Math.sin(a) * 5, 4.2, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#f6b93b'; ctx.beginPath(); ctx.arc(x, y - hgt, 3, 0, TAU); ctx.fill();
    } else if (r > .93) { // mushroom
      const x = (c + h2(c, 95)) * gs, y = surf(x) + 4;
      ctx.fillStyle = '#fff1d2'; ctx.fillRect(x - 3, y - 12, 6, 12); ctx.fillStyle = '#d9533e'; ctx.beginPath(); ctx.ellipse(x, y - 12, 11, 8, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - 4, y - 15, 1.8, 0, TAU); ctx.arc(x + 3, y - 17, 1.5, 0, TAU); ctx.fill();
    }
  }
  // bushes
  for (const [bx, s] of [[-300, 1], [330, 1.1], [-880, .9], [760, 1.3], [-1050, 1.2], [1000, .9]]) {
    const y = surf(bx) + 6; ctx.fillStyle = '#3f8a3a'; for (const p of [[-30, -16, 28], [0, -26, 34], [32, -14, 26]]) { ctx.beginPath(); ctx.arc(bx + p[0] * s, y + p[1] * s, p[2] * s, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#58a84a'; for (const p of [[-20, -30, 16], [14, -36, 18], [26, -22, 12]]) { ctx.beginPath(); ctx.arc(bx + p[0] * s, y + p[1] * s, p[2] * s, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#e8574f'; for (const p of [[-22, -18], [8, -40], [30, -20], [-4, -24]]) { ctx.beginPath(); ctx.arc(bx + p[0] * s, y + p[1] * s, 3.4, 0, TAU); ctx.fill(); }
  }
}
function drawSign() {
  const x = -230, y = surf(x) + 6;
  ctx.fillStyle = '#7a4a28'; ctx.fillRect(x - 5, y - 86, 10, 90);
  ctx.save(); ctx.translate(x, y - 96); ctx.rotate(-.03);
  ctx.fillStyle = '#c99a5f'; ctx.strokeStyle = '#7a4a28'; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-96, -26, 192, 50, 8) : ctx.rect(-96, -26, 192, 50); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#4b2e1a'; ctx.font = '700 17px Fraunces, Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText('ESUERTE · BADINAS', 0, -3); ctx.font = '600 13px Nunito, sans-serif'; ctx.fillText('our family roots ↓', 0, 15);
  ctx.restore();
}

/* ───────── the oak (pre-rendered sprites) ───────── */
const SPR = { x0: -950, y0: -1100, w: 1900, h: 1200 };
function makeCanvas() { const c = document.createElement('canvas'); c.width = SPR.w; c.height = SPR.h; return c; }
const trunkSpr = makeCanvas(), canopySpr = makeCanvas();
(function buildTree() {
  const R = rng(20261203);
  const t = trunkSpr.getContext('2d'); t.translate(-SPR.x0, -SPR.y0); t.lineCap = 'round'; t.lineJoin = 'round';
  // ground-hugging roots at base
  const flare = (dir, len, thick) => { t.beginPath(); t.moveTo(dir * 30, -24); t.bezierCurveTo(dir * 70, -10, dir * len * .55, 22, dir * len, 18 + R() * 8); t.lineWidth = thick; t.strokeStyle = '#6b4327'; t.stroke(); t.lineWidth = thick * .45; t.strokeStyle = '#8a5a3a'; t.translate(0, -thick * .18); t.stroke(); t.translate(0, thick * .18); };
  flare(-1, 250, 34); flare(1, 280, 36); flare(-1, 170, 22); flare(1, 190, 22);
  // trunk
  const tg = t.createLinearGradient(-70, 0, 70, 0); tg.addColorStop(0, '#5d3a22'); tg.addColorStop(.4, '#8a5a3a'); tg.addColorStop(.7, '#7a4d30'); tg.addColorStop(1, '#52331d');
  t.beginPath(); t.moveTo(-76, 16); t.bezierCurveTo(-52, -40, -50, -160, -44, -330); t.lineTo(-30, -420); t.lineTo(30, -420); t.bezierCurveTo(50, -300, 52, -120, 80, 16); t.closePath(); t.fillStyle = tg; t.fill();
  for (let i = 0; i < 46; i++) { const x = -60 + R() * 120, y0 = -R() * 360, l = 30 + R() * 70; t.beginPath(); t.moveTo(x * (1 - (-y0 / 1500)), y0); t.quadraticCurveTo(x + (R() - .5) * 8, y0 - l / 2, x * (1 - (-y0 / 1300)), y0 - l); t.strokeStyle = R() < .5 ? 'rgba(50,28,14,.4)' : 'rgba(190,140,90,.28)'; t.lineWidth = 2 + R() * 3; t.stroke(); }
  // knot hole
  t.fillStyle = '#3c2413'; t.beginPath(); t.ellipse(-10, -190, 14, 22, 0, 0, TAU); t.fill(); t.strokeStyle = '#6b4327'; t.lineWidth = 4; t.stroke();
  // branches
  const br = (x0, y0, x1, y1, cx, cy, w0, w1) => { for (let i = 0; i < 2; i++) { t.beginPath(); t.moveTo(x0, y0); t.quadraticCurveTo(cx, cy, x1, y1); t.lineWidth = i ? w0 * .3 : w0; t.strokeStyle = i ? '#9a6a46' : '#6b4327'; t.stroke(); } };
  const B = [[-20, -380, -330, -600, -160, -470, 44], [20, -380, 340, -620, 190, -480, 44], [0, -400, -60, -760, -30, -590, 40], [10, -400, 160, -780, 110, -600, 30], [-10, -400, -200, -780, -120, -620, 30],
    [30, -250, 400, -360, 190, -330, 28], [-30, -250, -330, -340, -170, -330, 24]];
  for (const b of B) br(b[0], b[1], b[2], b[3], b[4], b[5], b[6], 6);
  for (const b of B) { const mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2; for (let i = 0; i < 3; i++) { t.beginPath(); t.moveTo(mx + (R() - .5) * 40, my); t.quadraticCurveTo(mx + (R() - .5) * 140, my - 60, mx + (R() - .5) * 240, my - 100 - R() * 80); t.lineWidth = 10; t.strokeStyle = '#6b4327'; t.stroke(); } }
  // canopy
  const c = canopySpr.getContext('2d'); c.translate(-SPR.x0, -SPR.y0);
  const blobs = [];
  for (let i = 0; i < 74; i++) {
    const a = R() * TAU, rr = Math.sqrt(R()), x = Math.cos(a) * rr * 520, y = -690 + Math.sin(a) * rr * 330 - (a > 3.14 ? 0 : -20);
    blobs.push({ x, y: Math.min(y, -430 + R() * 40), r: 70 + R() * 80 });
  }
  blobs.sort((p, q) => p.y - q.y);
  for (const b of blobs) {
    const sh = clamp((b.y + 1000) / 600, 0, 1);
    const g = c.createRadialGradient(b.x - b.r * .25, b.y - b.r * .3, b.r * .1, b.x, b.y, b.r);
    g.addColorStop(0, `hsl(${100 + sh * 8},52%,${48 - sh * 6}%)`); g.addColorStop(.7, `hsl(${108 + sh * 6},50%,${36 - sh * 6}%)`); g.addColorStop(1, `hsl(${112},48%,${24}%)`);
    c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill();
  }
  // individual leaves
  const cols = ['#a9dc6a', '#86c556', '#6bb347', '#4f9a3a', '#c5e57a', '#f1c94f', '#e9893f'];
  for (let i = 0; i < 1500; i++) {
    const a = R() * TAU, rr = Math.sqrt(R()), x = Math.cos(a) * rr * 540, y = -700 + Math.sin(a) * rr * 330;
    const col = R() < .06 ? cols[5 + ((R() * 2) | 0)] : cols[(R() * 5) | 0], s = 8 + R() * 9, rot = R() * TAU;
    c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = col; c.globalAlpha = .55 + R() * .45;
    c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * .75, -s * .1, 0, s); c.quadraticCurveTo(-s * .75, -s * .1, 0, -s); c.fill(); c.restore();
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 26; i++) { const a = R() * TAU, rr = Math.sqrt(R()) * .9, x = Math.cos(a) * rr * 480, y = -640 + Math.sin(a) * rr * 280; c.fillStyle = '#d9392f'; c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(x - 2, y - 2, 2, 0, TAU); c.fill(); }
  // dappled sun
  const sg = c.createRadialGradient(260, -860, 20, 260, -860, 520); sg.addColorStop(0, 'rgba(255,248,190,.4)'); sg.addColorStop(1, 'rgba(255,248,190,0)'); c.fillStyle = sg; c.fillRect(-950, -1100, 1900, 1200);
})();
function drawTree(t) {
  ctx.drawImage(trunkSpr, SPR.x0, SPR.y0);
  const sway = reduceMotion ? 0 : Math.sin(t * .7) * .0045;
  ctx.save(); ctx.translate(0, -420); ctx.rotate(sway); ctx.translate(0, 420); ctx.drawImage(canopySpr, SPR.x0, SPR.y0); ctx.restore();
  // rope swing
  const sa = reduceMotion ? 0 : Math.sin(t * 1.1) * .22 + .1, bx = 330, by = -372, L = 250;
  const px = bx + Math.sin(sa) * L, py = by + Math.cos(sa) * L;
  ctx.strokeStyle = '#e0c48a'; ctx.lineWidth = 4;
  for (const o of [-26, 26]) { ctx.beginPath(); ctx.moveTo(bx + o * .3, by); ctx.lineTo(px + o, py); ctx.stroke(); }
  ctx.save(); ctx.translate(px, py); ctx.rotate(sa); ctx.fillStyle = '#b07b45'; ctx.strokeStyle = '#6b4327'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-38, -4, 76, 14, 4) : ctx.rect(-38, -4, 76, 14); ctx.fill(); ctx.stroke(); ctx.restore();
}
function drawBirds(t) {
  ctx.strokeStyle = '#3d5568'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const b of birds) {
    const x = ((b.x + t * b.v + 3000) % 6000) - 3000, y = b.y + Math.sin(t * .6 + b.ph) * 20, f = Math.sin(t * 6 + b.ph) * 9;
    ctx.beginPath(); ctx.moveTo(x - 20, y - 6 + f * .6); ctx.quadraticCurveTo(x - 8, y - 12 + f, x, y); ctx.quadraticCurveTo(x + 8, y - 12 + f, x + 20, y - 6 + f * .6); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

/* ───────── falling leaves ───────── */
const LEAF_COLS = ['#8ac85a', '#6bb347', '#b6d95f', '#f1c94f', '#e9893f', '#d4572f', '#c9a14a'];
const leaves = [];
function spawnLeaf(initial) {
  const x = (Math.random() - .5) * 1000, y = initial ? -420 - Math.random() * 520 : -480 - Math.random() * 300;
  leaves.push({ x, y, vy: 26 + Math.random() * 30, ph: Math.random() * 6, sw: 24 + Math.random() * 40, rot: Math.random() * TAU, vr: (Math.random() - .5) * 2.4, s: 8 + Math.random() * 8, col: LEAF_COLS[(Math.random() * LEAF_COLS.length) | 0], landed: 0, gy: 0, t0: 0 });
}
for (let i = 0; i < 46; i++) spawnLeaf(true);
function updateLeaves(dt, t) {
  if (!reduceMotion && leaves.length < 60 && Math.random() < dt * 9) spawnLeaf(false);
  for (let i = leaves.length - 1; i >= 0; i--) {
    const l = leaves[i];
    if (l.landed) { l.landed += dt; if (l.landed > 9) leaves.splice(i, 1); continue; }
    if (reduceMotion) continue;
    l.y += l.vy * dt; l.x += Math.sin(t * 1.3 + l.ph) * l.sw * dt + 6 * dt; l.rot += l.vr * dt;
    const gy = surf(l.x) + 6 + (l.ph % 1) * 24;
    if (l.y >= gy) { l.y = gy; l.landed = .01; l.rot = (l.ph % 1) * TAU; }
  }
}
function drawLeaves() {
  for (const l of leaves) {
    const a = l.landed ? clamp(1 - (l.landed - 6) / 3, 0, 1) : 1;
    ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.rot); ctx.globalAlpha = a;
    const sy = l.landed ? .45 : Math.abs(Math.cos(l.rot * 1.7)) * .6 + .4, s = l.s;
    ctx.scale(1, sy); ctx.fillStyle = l.col; ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * .8, -s * .1, 0, s); ctx.quadraticCurveTo(-s * .8, -s * .1, 0, -s); ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,10,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke();
    ctx.restore();
  }
}

/* ───────── roots (edges) ───────── */
const RW = g => [34, 24, 16, 11, 8, 6.5, 5.5][Math.min(g, 7) - 1];
const lineCache = new Map();
function wrap(text, font, maxW) {
  const key = font + '|' + maxW + '|' + text; let r = lineCache.get(key); if (r) return r;
  ctx.font = font; const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  r = { lines, w: Math.max(...lines.map(l => ctx.measureText(l).width)) }; lineCache.set(key, r); return r;
}
function busPath(px, py, cx, cy, by) {
  const dx = cx - px, pts = [[px, py]];
  if (Math.abs(dx) < 6) { pts.push([px, by], [cx, cy]); return pts; }
  const dir = Math.sign(dx), r = Math.max(1, Math.min(30, Math.abs(dx) / 2 - 1, (by - py) * .5, (cy - by) * .6));
  pts.push([px, by - r]);
  for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2; pts.push([px + dir * r - dir * r * Math.cos(a), by - r + r * Math.sin(a)]); }
  pts.push([cx - dir * r, by]);
  for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2; pts.push([cx - dir * r + dir * r * Math.sin(a), by + r - r * Math.cos(a)]); }
  pts.push([cx, cy]); return pts;
}
function addTrunc(pts, p) {
  let L = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; }
  let rem = L * p; ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) { if (rem >= seg[i - 1]) { ctx.lineTo(pts[i][0], pts[i][1]); rem -= seg[i - 1]; } else { const t = seg[i - 1] ? rem / seg[i - 1] : 0; ctx.lineTo(lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)); break; } }
}
function drawBuses() {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const par of all) {
    if (par.g <= 0) continue;
    const kids = par.children.filter(c => c.g > .001); if (!kids.length) continue;
    const dyAvg = Math.max(60, kids.reduce((a, c) => a + c.y, 0) / kids.length - par.y), by = par.y + dyAvg * .7;
    const paths = kids.map(c => ({ p: easeOut(clamp(c.g, 0, 1)), pts: busPath(par.x, par.y, c.x, c.y, by) }));
    const wk = RW(kids[0].gen), ws = (RW(par.gen) + wk) / 2, alpha = Math.max(...kids.map(c => c.dim));
    const pmax = Math.max(...paths.map(q => q.p));
    ctx.globalAlpha = alpha;
    const pass = (stemW, barW, col, off) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(stemW, 1.2 / cam.z); ctx.beginPath(); addTrunc([[par.x, par.y], [par.x, by]], Math.min(1, pmax * 1.6)); ctx.stroke();
      ctx.lineWidth = Math.max(barW, 1.2 / cam.z); ctx.beginPath(); for (const q of paths) addTrunc(q.pts, q.p); ctx.stroke();
    };
    pass(ws + 4, wk + 4, '#5a3820'); pass(ws, wk, par.gen <= 2 ? '#8a5a37' : '#976541'); if (cam.z > .12) pass(ws * .3, wk * .3, 'rgba(255,226,182,.3)');
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
function drawEdge(par, ch) {
  const p = easeOut(clamp(ch.g, 0, 1)); if (p <= .001) return;
  const px = par.x, py = par.y, cx = ch.x, cy = ch.y, dist = Math.max(Math.hypot(cx - px, cy - py), 40);
  const pm = Math.hypot(par.dx, par.dy) || 1, cm = Math.hypot(ch.dx, ch.dy) || 1, f1 = dist * (fullK > .5 ? .42 : .38), f2 = dist * (fullK > .5 ? .42 : .45);
  const x1 = px + par.dx / pm * f1, y1 = py + par.dy / pm * f1, x2 = cx - ch.dx / cm * f2, y2 = cy - ch.dy / cm * f2;
  const seed = ch.id * 7 + 3, amp = 0, ph = h2(seed, 2) * 6;
  const N = cam.z < .08 ? 8 : 16, L = [], Rr = [], pts = [];
  const w0 = RW(par.gen), w1 = RW(ch.gen), minW = 1.1 / cam.z;
  for (let k = 0; k <= N; k++) {
    const t = p * k / N, u = 1 - t;
    let x = u * u * u * px + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * cx;
    let y = u * u * u * py + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * cy;
    const wob = Math.sin(t * 7 + ph) * amp * Math.sin(t * Math.PI); x += wob;
    pts.push([x, y, Math.max(lerp(w0, w1, Math.pow(t, .8)) , minW) / 2]);
  }
  for (let k = 0; k <= N; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(N, k + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
    L.push([pts[k][0] - ty * pts[k][2], pts[k][1] + tx * pts[k][2]]); Rr.push([pts[k][0] + ty * pts[k][2], pts[k][1] - tx * pts[k][2]]);
  }
  ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); for (let k = 1; k <= N; k++) ctx.lineTo(L[k][0], L[k][1]); for (let k = N; k >= 0; k--) ctx.lineTo(Rr[k][0], Rr[k][1]); ctx.closePath();
  ctx.fillStyle = par.gen <= 2 ? '#8a5a37' : par.gen <= 4 ? '#9a6840' : '#a97a4c'; ctx.fill();
  if (cam.z > .05) { ctx.strokeStyle = 'rgba(60,32,14,.55)'; ctx.lineWidth = Math.max(1.2, w1 * .16); ctx.stroke(); }
  // highlight along the top-left edge
  if (cam.z > .08) { ctx.beginPath(); ctx.moveTo(L[0][0] * .6 + pts[0][0] * .4, L[0][1]); for (let k = 1; k <= N; k++) ctx.lineTo(L[k][0] * .55 + pts[k][0] * .45, L[k][1] * .55 + pts[k][1] * .45); ctx.strokeStyle = 'rgba(255,225,180,.3)'; ctx.lineWidth = Math.max(1, lerp(w0, w1, .5) * .22); ctx.stroke(); }
  // rootlets
  if (false) {
    ctx.strokeStyle = 'rgba(95,60,32,.85)'; ctx.lineCap = 'round';
    const hairs = ch.gen <= 3 ? 6 : 4;
    for (let i = 0; i < hairs; i++) {
      const tt = .18 + h2(seed, 10 + i) * .7; if (tt > p) continue;
      const idx = Math.min(N - 1, Math.round(tt / p * N)), pt = pts[idx], side = i % 2 ? 1 : -1, len = 22 + h2(seed, 20 + i) * 40 * (ch.gen <= 3 ? 1.4 : 1);
      const ex = pt[0] + side * len * (.8 + h2(seed, 30 + i)), ey = pt[1] + len * (.6 + h2(seed, 40 + i));
      ctx.lineWidth = Math.max(1, pt[2] * .5); ctx.beginPath(); ctx.moveTo(pt[0], pt[1]); ctx.quadraticCurveTo(pt[0] + side * len * .2, pt[1] + len * .7, ex, ey); ctx.stroke();
      ctx.lineWidth = Math.max(.8, pt[2] * .22); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + side * 7, ey + 10); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  ch._tip = pts[N]; ch._p = p;
}

/* ───────── people (nodes) ───────── */
function roundRect(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function drawFaceCircle(x, y, r, slug, col, opts) {
  const { selected, hover, deceased, badge } = opts;
  const rr = Math.max(r, 3 / cam.z);
  if (r * cam.z < 4.5) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill(); return; }
  ctx.fillStyle = 'rgba(40,22,8,.28)'; ctx.beginPath(); ctx.ellipse(x + 2, y + r * .95, r * .95, r * .26, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, TAU); ctx.fillStyle = col; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r + 1.5, 0, TAU); ctx.fillStyle = '#fff6e3'; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  const im = faceImg(slug);
  if (im) { const m = Math.min(im.width, im.height); ctx.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, x - r, y - r, r * 2, r * 2); }
  else {
    const g = ctx.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, '#f8ecd3'); g.addColorStop(1, '#ead3a9'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = '#cfb48a'; ctx.beginPath(); ctx.arc(x, y - r * .18, r * .34, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y + r * .95, r * .72, r * .62, 0, Math.PI, TAU); ctx.fill();
  }
  ctx.restore();
  if (deceased) { ctx.fillStyle = '#fff6e3'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + r * .75, y - r * .75, 9, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#4b2e1a'; ctx.font = '700 12px Nunito'; ctx.textAlign = 'center'; ctx.fillText('†', x + r * .75, y - r * .75 + 4.5); }
  if (hover) { ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 8, 0, TAU); ctx.stroke(); }
  if (selected) { ctx.save(); ctx.setLineDash([8, 6]); ctx.lineDashOffset = -performance.now() / 60; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(x, y, r + 11, 0, TAU); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore(); }
  if (badge) {
    const bx = x + r * .72, by = y + r * .72; ctx.fillStyle = '#fff6e3'; ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(bx, by, 11.5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#4b2e1a'; ctx.font = '800 12px Nunito'; ctx.textAlign = 'center'; ctx.fillText(badge, bx, by + 4.3);
  }
}
function drawTag(x, y, text, font, maxW, fs, strong, col, hit) {
  const { lines, w } = wrap(text, font, maxW), lh = fs * 1.17, tw = w + 16, th = lines.length * lh + 8;
  roundRect(x - tw / 2, y, tw, th, 8); ctx.fillStyle = 'rgba(255,246,227,.94)'; ctx.fill(); ctx.strokeStyle = strong ? col : 'rgba(120,80,40,.4)'; ctx.lineWidth = strong ? 2 : 1.2; ctx.stroke();
  ctx.fillStyle = strong ? '#4b2e1a' : '#7a5a3f'; ctx.textAlign = 'center'; ctx.font = font;
  lines.forEach((l, i) => ctx.fillText(l, x, y + 4 + fs * .9 + i * lh));
  hit({ x: x - tw / 2, y, w: tw, h: th });
}
function drawFanNode(n, sc) {
  const k = fullK, R = lerp(n.R, Math.min(n.R, n.gen <= 3 ? 30 : 17), k);
  const key = n.id + ':0', isSel = sel && sel.n === n && sel.who === 0, isHov = hoverKey === key;
  ctx.save(); ctx.translate(n.x, n.y); ctx.scale(sc, sc); ctx.translate(-n.x, -n.y);
  drawFaceCircle(n.x, n.y, R * (isHov ? 1.08 : 1), n.slug, n.col, { selected: isSel, hover: isHov, deceased: n.deceased, badge: 0 });
  hits.push({ type: 'c', x: n.x, y: n.y, r: R + 6, n, who: 0, key, sc, ax: n.x, ay: n.y });
  const fs = clamp(15 * (.5 / cam.z), 15, 30);
  if (fs * cam.z >= 5 && sc > .6) {
    const a = Math.atan2(n.dy, n.dx), flip = Math.cos(a) < 0;
    ctx.save(); ctx.translate(n.x, n.y); ctx.rotate(flip ? a + Math.PI : a);
    const off = (R + 9) * (flip ? -1 : 1);
    ctx.textAlign = flip ? 'right' : 'left'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,246,227,.92)'; ctx.lineWidth = fs * .3;
    const nm = n.name + (n.deceased ? ' †' : ''), sp = n.spouses.length ? '  ♥ ' + n.spouses.map(x => x.name + (x.deceased ? ' †' : '')).join(' & ') : '';
    ctx.font = `700 ${fs}px Fraunces, Georgia, serif`; const w1 = ctx.measureText(nm).width;
    const draw = (t, x, font, col) => { ctx.font = font; ctx.strokeText(t, x, fs * .34); ctx.fillStyle = col; ctx.fillText(t, x, fs * .34); };
    if (!flip) { draw(nm, off, `700 ${fs}px Fraunces, Georgia, serif`, '#4b2e1a'); if (sp) draw(sp, off + w1, `600 ${fs * .86}px Fraunces, Georgia, serif`, '#8a5a3a'); }
    else { draw(nm, off, `700 ${fs}px Fraunces, Georgia, serif`, '#4b2e1a'); if (sp) { ctx.font = `600 ${fs * .86}px Fraunces, Georgia, serif`; draw(sp, off - w1, `600 ${fs * .86}px Fraunces, Georgia, serif`, '#8a5a3a'); } }
    ctx.restore();
  }
  ctx.restore();
}
function drawCard(x, y, n, fs, hit) {
  const maxW = n.lw - 12, f1 = `700 ${fs}px Fraunces, Georgia, serif`, f2 = `italic 600 ${fs * .84}px Fraunces, Georgia, serif`;
  const a = wrap(n.name + (n.deceased ? ' †' : ''), f1, maxW), lh = fs * 1.18;
  const spT = n.spouses.length ? '& ' + n.spouses.map(s => s.name + (s.deceased ? ' †' : '')).join(' & ') : '';
  const b = spT ? wrap(spT, f2, maxW) : null, lh2 = fs * .84 * 1.2;
  const tw = Math.max(a.w, b ? b.w : 0) + 20, th = a.lines.length * lh + (b ? b.lines.length * lh2 + 7 : 0) + 11;
  roundRect(x - tw / 2, y, tw, th, 10); ctx.fillStyle = 'rgba(255,248,232,.97)'; ctx.fill(); ctx.strokeStyle = n.col; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#4b2e1a'; ctx.font = f1;
  a.lines.forEach((l, i) => ctx.fillText(l, x, y + 6 + fs * .88 + i * lh));
  if (b) {
    const sy = y + 6 + a.lines.length * lh + 1; ctx.strokeStyle = 'rgba(120,80,40,.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - tw * .3, sy); ctx.lineTo(x + tw * .3, sy); ctx.stroke();
    ctx.fillStyle = '#7a5a3f'; ctx.font = f2; b.lines.forEach((l, i) => ctx.fillText(l, x, sy + 3 + fs * .84 * .9 + i * lh2));
  }
  hit({ x: x - tw / 2, y, w: tw, h: th });
}
function drawNode(n, ls) {
  const s = easeBack(clamp((n.g - .5) / .5, 0, 1)); if (n.g < .52 && n !== rootNode) return;
  const sc = n === rootNode ? 1 : s; if (sc <= .02) return;
  if (fullK > .5 && n !== rootNode) return drawFanNode(n, sc);
  const ax = n.x;
  ctx.save(); ctx.globalAlpha = n.dim; ctx.translate(ax, n.y); ctx.scale(sc, sc); ctx.translate(-ax, -n.y);
  const fs = FS(n.gen) * Math.min(1.35, ls), showText = fs * cam.z > 5.2 && sc > .6;
  const key = n.id + ':0', isSel = sel && sel.n === n, isHov = hoverKey === key, badge = n.children.length && !n.expanded ? n.children.length : 0;
  drawFaceCircle(ax, n.y, n.R * (isHov ? 1.05 : 1), n.slug, n.col, { selected: isSel, hover: isHov, deceased: n.deceased, badge });
  hits.push({ type: 'c', x: ax, y: n.y, r: n.R + 6, n, who: 0, key, sc, ax, ay: n.y });
  if (showText) drawCard(ax, n.y + n.R + 10, n, fs, r => hits.push({ type: 'r', ...r, n, who: 0, key, sc, ax, ay: n.y }));
  ctx.restore();
}

if (document.fonts) { document.fonts.ready.then(() => lineCache.clear()); document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => lineCache.clear()); ['700 20px Fraunces', '600 16px Fraunces', '700 12px Nunito'].forEach(f => document.fonts.load(f).then(() => lineCache.clear()).catch(() => {})); }
/* ───────── frame ───────── */
let last = performance.now(), T = 0, fullK = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
  // camera easing
  if (!userMoving) { const k = 1 - Math.exp(-dt * (reduceMotion ? 60 : 3.6)); cam.x += (tcam.x - cam.x) * k; cam.y += (tcam.y - cam.y) * k; cam.z *= Math.pow(tcam.z / cam.z, k); }
  // node animation
  const kp = 1 - Math.exp(-dt * 5.5);
  for (const n of all) {
    const p = n.parent;
    if (n.tv) {
      const cap = p ? (p.g > (fullMode ? .12 : .55) ? 1 : 0) : 1;
      if (n.g === 0 && p) { n.x = p.x; n.y = p.y; }
      if (n.g < cap) n.g = Math.min(cap, n.g + dt / (reduceMotion ? .05 : fullMode ? .45 : .8));
      n.x += (n.tx - n.x) * kp; n.y += (n.ty - n.y) * kp; n.dx += (n.tdx - n.dx) * kp; n.dy += (n.tdy - n.dy) * kp;
      if (!p) { n.x = n.tx; n.y = n.ty; }
    } else if (n.g > 0) {
      n.g = Math.max(0, n.g - dt / (reduceMotion ? .05 : .6));
      if (p) { n.x += (p.x - n.x) * kp * .8; n.y += (p.y - n.y) * kp * .8; }
    } else if (p) { n.x = p.x; n.y = p.y; }
  }
  for (const n of all) n.dim += (n.dimT - n.dim) * kp;
  fullK += ((fullMode ? 1 : 0) - fullK) * (1 - Math.exp(-dt * 3));
  updateLeaves(dt, T);

  hits = [];
  drawSky(T);
  for (const c of clouds) { worldT(.5); drawCloud(c, T); }
  worldT(.7); drawBirds(T);
  drawHills();
  worldT(1);
  const x0 = cam.x - W / 2 / cam.z - 60, x1 = cam.x + W / 2 / cam.z + 60, yTop = cam.y - H / 2 / cam.z, yBot = cam.y + H / 2 / cam.z;
  if (yTop < 80) { drawCottage(T); }
  drawGround(x0, x1, yTop, yBot);
  if (yTop < 60) { drawMeadowDetails(x0, x1); drawTree(T); drawSign(); }
  // roots
  const ls = clamp(.5 / cam.z, 1, 1.35);
  if (fullK < .04) drawBuses(); else for (const n of all) if (n.parent && n.g > 0 && (n.parent.g > 0 || !n.parent.parent)) drawEdge(n.parent, n);
  // trunk base → root couple
  if (rootNode) {
    ctx.fillStyle = '#7a4a28'; const r = rootNode;
    const w = 56; ctx.beginPath(); ctx.moveTo(-w / 2, -2); ctx.bezierCurveTo(-w / 2 + 6, r.y * .4, -w / 2 - 4, r.y * .6, -w * .35, r.y); ctx.lineTo(w * .35, r.y); ctx.bezierCurveTo(w / 2 + 4, r.y * .6, w / 2 - 6, r.y * .4, w / 2, -2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,32,14,.6)'; ctx.lineWidth = 2; ctx.stroke();
  }
  const order = all.filter(n => n.g > 0.01).sort((a, b) => a.gen - b.gen);
  for (const n of order) { const pad = fullK > .5 ? 600 : 100; if (n.x + n.w / 2 < x0 - pad || n.x - n.w / 2 > x1 + pad || n.y < yTop - 300 - pad || n.y > yBot + 300 + pad) continue; drawNode(n, ls); }
  drawLeaves();
  // soft vignette
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .5, W / 2, H / 2, Math.max(W, H) * .8); vg.addColorStop(0, 'rgba(60,35,15,0)'); vg.addColorStop(1, 'rgba(60,35,15,.22)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  requestAnimationFrame(frame);
}

/* ───────── input ───────── */
function toWorld(sx, sy) { return [(sx - W / 2) / cam.z + cam.x, (sy - H / 2) / cam.z + cam.y]; }
function hitTest(sx, sy) {
  const [wx, wy] = toWorld(sx, sy);
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i], px = h.ax + (wx - h.ax) / h.sc, py = h.ay + (wy - h.ay) / h.sc;
    if (h.type === 'c') { if (Math.hypot(px - h.x, py - h.y) <= Math.max(h.r, 5 / cam.z)) return h; }
    else if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) return h;
  }
  return null;
}
const ptrs = new Map(); let down = null, pinch0 = null;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z }; down && (down.moved = true); }
  userMoving = true; cv.classList.add('drag');
});
cv.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId);
  if (!p) { const h = hitTest(e.clientX, e.clientY); hoverKey = h ? h.key : null; cv.classList.toggle('pointer', !!h); return; }
  if (ptrs.size === 2 && pinch0) {
    p.x = e.clientX; p.y = e.clientY; const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [wx, wy] = toWorld(mx, my);
    cam.z = clamp(pinch0.z * d / pinch0.d, .006, 3); cam.x = wx - (mx - W / 2) / cam.z; cam.y = wy - (my - H / 2) / cam.z; Object.assign(tcam, cam); return;
  }
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true;
  if (down && down.moved) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; Object.assign(tcam, cam); }
});
function endPtr(e) {
  const had = ptrs.delete(e.pointerId); if (!had) return;
  if (ptrs.size < 2) pinch0 = null;
  if (ptrs.size === 0) {
    userMoving = false; cv.classList.remove('drag');
    if (down && !down.moved && performance.now() - down.t < 600) onTap(e.clientX, e.clientY);
    down = null;
  }
}
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('pointerleave', () => { hoverKey = null; });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const f = Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014)), [wx, wy] = toWorld(e.clientX, e.clientY);
  const z = clamp(cam.z * f, .006, 3); cam.z = z; cam.x = wx - (e.clientX - W / 2) / z; cam.y = wy - (e.clientY - H / 2) / z; Object.assign(tcam, cam);
}, { passive: false });
function onTap(x, y) {
  const h = hitTest(x, y);
  if (!h) {
    const [wx, wy] = toWorld(x, y);
    if (Math.abs(wx) < 560 && wy < 20 && wy > -1000) { for (let i = 0; i < 28; i++) { spawnLeaf(false); const l = leaves[leaves.length - 1]; l.x = (Math.random() - .5) * 900; l.y = -430 - Math.random() * 380; } if (sel || fullMode) goHome(); }
    return;
  }
  if (h.who === 0) { select(h.n, 0, { fly: false }); toggle(h.n); } else select(h.n, h.who, { fly: false });
}
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!card.hidden) { sel = null; hideCard(); updateFamPills(); } else if (fullMode) exitFull(false); else goHome(); } });
addEventListener('resize', () => { resize(); if (fullMode) fullView(); else if (sel) focusView(sel.n.expanded ? sel.n : (sel.n.parent || sel.n), true); else heroView(true); });

/* ───────── go ───────── */
resize(); relayout();
for (const n of all) if (n.tv) { n.x = n.tx; n.y = n.ty; n.g = n.parent ? 0 : 1; }
heroView(true);
requestAnimationFrame(frame);
// deep links: #full, #natividad, #james-lloyd-mina …
function openHash() {
  const h = decodeURIComponent(location.hash.slice(1)).toLowerCase(); if (!h) return;
  if (h === 'full') { enterFull(); Object.assign(cam, tcam); return; }
  const n = all.find(x => x.slug === h || slugify(x.name).startsWith(h + '-')); if (n) { reveal(n); Object.assign(cam, tcam); }
}
openHash(); addEventListener('hashchange', openHash);
if (/snap/.test(location.search)) { for (const n of all) { if (n.tv) { n.g = 1; n.x = n.tx; n.y = n.ty; n.dx = n.tdx; n.dy = n.tdy; } n.dim = n.dimT; } fullK = fullMode ? 1 : 0; Object.assign(cam, tcam); }
window.__tree = { all, select, reveal, enterFull, exitFull, goHome, cam, get fullMode() { return fullMode; } };
})();
