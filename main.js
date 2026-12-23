// aCe portfolio: one long scroll through six scenes. Everything to change (texts, projects, links) is in content.js
import * as THREE from 'three';
import { HERO, PROJECTS, ABOUT, CLIENTS, LINKS } from './content.js';
import { createShatter } from './shatter.js';
import { createCRT } from './crt.js';
import { createHero } from './hero/hero.js';
import { createWork } from './work/work.js';
import { createAlley } from './alley/alley.js';
import { small, sweep } from './media.js';

const $ = s => document.querySelector(s), cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true; renderer.shadowMap.enabled = true;
const crt = createCRT(renderer), shatter = createShatter(renderer), work = createWork(renderer, { projects: PROJECTS, crt }), mouse = { x: 0, y: 0, active: false };
let hero = null, alley = null, factory = null, city = null, w = 1, h = 1, dpr = 1;

/* ---------- the scroll, in pages ---------- */
const N = PROJECTS.length, FAC = work.END, CITY = FAC + 4.2, ALLEY = CITY + 8.8, GATE = 3.2, LAST = ALLEY + 2.4, WIPE = .75;      // GATE = how long the window to the alley takes to open
let target = 0, S = 0, idle = 9, lock = true, menu = false;
const go = (p, fast) => { target = cl(p, 0, LAST); idle = 0; if (fast) S = target; };
const nudge = d => { if (lock || menu) return; if (work.open >= 0) return; target = cl(target + d, 0, LAST); idle = 0; };
let pull = 0;
addEventListener('wheel', e => { e.preventDefault(); if (menu) return; const d = cl(e.deltaY * (e.deltaMode ? 33 : 1), -170, 170);
  if (work.open >= 0) { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { pull += e.deltaX; if (Math.abs(pull) > 90) { work.room.go(Math.sign(pull)); pull = 0; } } else if (work.inside) { pull += d; if (Math.abs(pull) > 150) { pull = 0; shut(); } } return; }
  nudge(d * .0021); }, { passive: false });
let ty = 0, tx = 0; addEventListener('touchstart', e => { ty = e.touches[0].clientY; tx = e.touches[0].clientX; }, { passive: true });
addEventListener('touchmove', e => { const y = e.touches[0].clientY; if (work.open < 0) nudge((ty - y) * .0060); ty = y; }, { passive: true });
addEventListener('keydown', e => { const k = e.key; if (k === 'Escape') { if (menu) setMenu(false); else if (work.open >= 0) shut(); } if (work.open >= 0) { if (k === 'ArrowRight') work.room.go(1); if (k === 'ArrowLeft') work.room.go(-1); return; } if (k === 'ArrowDown' || k === ' ' || k === 'PageDown') nudge(.5); if (k === 'ArrowUp' || k === 'PageUp') nudge(-.5); if (k === 'Home') go(0); if (k === 'End') go(LAST); if (k === 'Enter') { const i = Math.round(S) - 1; if (i >= 0 && i < N && Math.abs(S - i - 1) < .3) enter(i); } });

/* ---------- projects: open, turn, close ---------- */
const slug = p => p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), uvm = { x: 0, y: 0 }; let down = null, moved = 0;
function enter(i) { if (work.open >= 0 || lock) return; go(i + 1); work.enter(i); const p = PROJECTS[i]; $('#p-name').textContent = p.name; $('#p-info').textContent = p.info; const by = p.by || p.with || [], tag = b => b.name + (b.tag ? ` <em>${b.tag}</em>` : ''); $('#p-with').innerHTML = by.length ? `<small>${p.by ? 'By' : 'With'}</small>` + by.map(b => b.href ? `<a href="${b.href}" target="_blank" rel="noopener">${tag(b)}</a>` : `<span>${tag(b)}</span>`).join('') : ''; $('#p-part').textContent = p.by ? 'My part' : 'Role'; $('#p-row').classList.toggle('by', !!p.by); $('#p-role').innerHTML = p.role.map(r => `<li>${r}</li>`).join(''); $('#p-thumbs').innerHTML = p.pics.map((f, j) => `<button aria-label="Picture ${j + 1}" data-i="${j}" style="background-image:url(${small(f)})"></button>`).join(''); seat(); crt.glitch(.25); history.replaceState(null, '', '#' + slug(p)); }
function seat() { const row = $('#p-row'), u = 1 / innerHeight; row.style.marginTop = 0; const b = row.getBoundingClientRect(), over = Math.max(0, b.bottom + 14 - innerHeight), top = b.top - over; row.style.marginTop = -over + 'px'; $('#proj').style.setProperty('--pt', Math.min(innerHeight * .58, top - 34) + 'px'); work.room.lift(top * u, 24 * u, 92 * u, innerWidth * u); }      // the picture in a room goes up until it is clear of the texts, and the dark behind them starts with them
function shut() { if (work.open < 0) return; work.leave(); crt.glitch(.2); history.replaceState(null, '', location.pathname); }
$('#p-close').onclick = shut; $('#p-thumbs').onclick = e => { const b = e.target.closest('button'); if (b) work.room.to(+b.dataset.i); };
const pic = e => { uvm.x = e.clientX / innerWidth; uvm.y = 1 - e.clientY / innerHeight; return crt.bend({ x: uvm.x, y: uvm.y }); }, gl = $('#gl');
addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; mouse.active = e.pointerType !== 'touch' || mouse.active; if (down) { const d = (e.clientX - down.x) / innerWidth; moved = Math.max(moved, Math.abs(d)); if (work.inside && moved > .008) { work.room.drag(d); down.v = (e.clientX - down.lx) / innerWidth; down.lx = e.clientX; } }
  cur.x = e.clientX; cur.y = e.clientY; cur.touch = e.pointerType === 'touch'; cur.over = e.target === gl && !cur.touch; });
gl.addEventListener('webglcontextlost', e => { e.preventDefault(); window.__flat('graphics stopped'); });
addEventListener('pointerout', e => { if (!e.relatedTarget) cur.over = false; });
gl.addEventListener('pointerdown', e => { cur.press = 1; if (e.pointerType === 'touch') { cur.touch = true; cur.over = false; } down = { x: e.clientX, lx: e.clientX, v: 0 }; moved = 0; if (work.inside) work.room.grab(); });
addEventListener('pointerup', e => { cur.press = 0; if (!down) return; const d = down; down = null; if (work.inside) { if (moved > .008) work.room.drop(d.v * 6); else { const k = work.room.hit(pic(e)); if (k) work.room.go(k); } return; } if (moved < .012 && e.target === gl && work.open < 0) { const i = work.hit(pic(e), S); if (i >= 0) enter(i); } });

/* ---------- own cursor, and the frame around the screen you can open: only on the project page and in the rooms ---------- */
const cur = { x: -99, y: -99, over: false, touch: matchMedia('(hover:none)').matches, press: 0, p: 0, hot: 0, a: 0, fa: 0, k: 0 }, fr = $('#sight .fr'), cr = $('#sight .cr'), chip = $('#chip');
const unbend = p => { let x = p.x, y = p.y; for (let i = 0; i < 4; i++) { const b = crt.bend({ x, y }); x += p.x - b.x; y += p.y - b.y; } return { x: x * innerWidth, y: (1 - y) * innerHeight }; };
const nrm = (a, b) => { const x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l, l }; }, P2 = (x, y) => x.toFixed(1) + ' ' + y.toFixed(1);
function aim(dt, t) {
  const inWork = part === 'work' && work.open < 0 && !menu && !lock, inRoom = work.inside && !menu, uv = crt.bend({ x: cur.x / innerWidth, y: 1 - cur.y / innerHeight }), own = cur.over && (inWork || inRoom);
  const i = cur.over && inWork ? work.hit(uv, S) : -1, k = cur.over && inRoom ? work.room.hit(uv) : null; work.hot = i; work.room.hot = k; gl.style.cursor = own ? 'none' : '';
  const n = Math.round(S) - 1, ok = inWork && n >= 0 && n < N, hot = ok && i === n, L = (a, b, s) => a + (b - a) * (1 - Math.exp(-dt * s));
  cur.hot = L(cur.hot, hot || k ? 1 : 0, 12); cur.a = L(cur.a, own ? 1 : 0, 16); cur.p = L(cur.p, cur.press, 22); cur.fa = L(cur.fa, ok ? 1 - ss(.16, .40, Math.abs(S - n - 1)) : 0, 10);
  if (cur.fa > .01 && ok) {                                                 // corners that sit on the screen like a viewfinder, and small marks on its edges that follow the pointer
    const c = work.frame(n).map(unbend), u = Math.min(1, innerWidth / 900), g = (14 + 7 * cur.hot - 13 * cur.p + (1 - cur.hot) * 2.5 * Math.sin(t * 2.6)) * u, len = (26 + 22 * cur.hot) * u; let d = '';
    c.forEach((q, j) => { const a = nrm(q, c[(j + 3) % 4]), b = nrm(q, c[(j + 1) % 4]), o = { x: q.x - (a.x + b.x) * g, y: q.y - (a.y + b.y) * g }; d += `M${P2(o.x + a.x * len, o.y + a.y * len)}L${P2(o.x, o.y)}L${P2(o.x + b.x * len, o.y + b.y * len)}`; });
    if (cur.hot > .05) c.forEach((q, j) => { const e = nrm(q, c[(j + 1) % 4]), s = nrm(c[(j + 1) % 4], c[(j + 2) % 4]), m = cl(((cur.x - q.x) * e.x + (cur.y - q.y) * e.y), len, e.l - len), x = q.x + e.x * m - s.x * (g - 3), y = q.y + e.y * m - s.y * (g - 3); d += `M${P2(x, y)}L${P2(x - s.x * 9 * cur.hot, y - s.y * 9 * cur.hot)}`; });
    fr.setAttribute('d', d); const w = nrm(c[0], c[1]), v = nrm(c[3], c[0]); chip.style.transform = `translate(${P2(Math.max(12, c[0].x - w.x * g + v.x * (g + 11)), c[0].y - w.y * g + v.y * (g + 11)).replace(' ', 'px,')}px) rotate(${Math.atan2(w.y, w.x).toFixed(4)}rad)`;
  }
  fr.style.opacity = (cur.fa * (.62 + .38 * cur.hot)).toFixed(3); chip.style.opacity = cur.fa.toFixed(3); chip.classList.toggle('hot', hot); document.body.classList.toggle('touch', cur.touch);
  if (cur.a > .01) {                                                         // the pointer: a cross with an open middle. Over a screen it turns and opens, at the sides of a room it becomes an arrow
    const h = cur.hot, r0 = 5 + 5 * h - 4 * cur.p, r1 = r0 + 9 - 2 * h, an = k ? 0 : h * Math.PI / 4, side = k ? Math.sign(k) : 0; let d = '';
    if (side) d = `M${P2(cur.x - side * 5, cur.y - 11)}L${P2(cur.x + side * 6, cur.y)}L${P2(cur.x - side * 5, cur.y + 11)}M${P2(cur.x - side * 14, cur.y - 11)}L${P2(cur.x - side * 3, cur.y)}L${P2(cur.x - side * 14, cur.y + 11)}`;
    else for (let j = 0; j < 4; j++) { const a = an + j * Math.PI / 2, x = Math.cos(a), y = Math.sin(a); d += `M${P2(cur.x + x * r0, cur.y + y * r0)}L${P2(cur.x + x * r1, cur.y + y * r1)}`; }
    if (!side) d += `M${P2(cur.x - 1, cur.y)}L${P2(cur.x + 1, cur.y)}`; cr.setAttribute('d', d);
  } cr.style.opacity = cur.a.toFixed(3);
}

/* ---------- a short note at the bottom, for example after the email was copied ---------- */
let noteT = 0; const say = (t, more = '') => { $('#note b').textContent = t; $('#note span').textContent = more; $('#note').classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => $('#note').classList.remove('on'), 5200); };
const onLink = l => { if (!l.copy) return; try { navigator.clipboard.writeText(l.copy).then(() => say(l.copy, 'copied'), () => say(l.copy)); } catch (e) { say(l.copy); } };

/* ---------- texts ---------- */
const list = $('#worklist'), no = i => String(i + 1).padStart(2, '0'); PROJECTS.forEach((p, i) => { const li = document.createElement('li'); li.innerHTML = `<i><s>[</s>${no(i)}<s>]</s></i> <span></span>`; li.lastChild.textContent = p.name; li.tabIndex = 0; li.setAttribute('role', 'button'); li.setAttribute('aria-label', p.name); li.onclick = () => { if (Math.abs(S - i - 1) < .3) enter(i); else go(i + 1); }; li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); li.onclick(); } }; list.appendChild(li); }); const lis = [...list.children];
const fill = (id, c) => { $(id).innerHTML = `<i class="rail"></i><h3>${c.title}</h3>${c.text.map(t => `<p>${t}</p>`).join('')}<dl>${c.rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>${c.button[1][0] === '#' ? `<button class="more">&gt; ${c.button[0]}</button>` : `<a class="more" href="${c.button[1]}" target="_blank" rel="noopener">&gt; ${c.button[0]}</a>`}`; const b = $(id + ' button.more'); if (b) b.onclick = () => jump(LAST); }; fill('#about', ABOUT); fill('#clients', CLIENTS);
const team = p => { const t = p.by || p.with; return t ? (p.by ? 'By ' : 'With ') + t.map(b => b.name.replace(/ /g, '\u00a0')).join(' and ') : ''; }, did = p => (p.by ? 'My part: ' : '') + p.role.join(', '), tale = { i: -1, p: 0, n: -1 }, esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function tell(dt) {                                                        // types itself in when a screen comes to rest, fades while you scroll on
  const i = Math.round(S) - 1, ok = part === 'work' && i >= 0 && i < N, near = ok ? 1 - ss(.12, .32, Math.abs(S - i - 1)) : 0;
  if (ok && i !== tale.i) { tale.i = i; tale.p = 0; tale.n = -1; const p = PROJECTS[i]; $('#w-name').textContent = p.name; $('#w-with').textContent = team(p); $('#w-role').textContent = did(p); }
  if (tale.i < 0) return; if (near > .35) tale.p = Math.min(1, tale.p + dt * 2.4); else if (near < .02) tale.p = 0;
  const t = PROJECTS[tale.i].info, n = Math.ceil(t.length * tale.p); if (n !== tale.n) { tale.n = n; $('#w-text').innerHTML = esc(t.slice(0, n)) + '<i>' + esc(t.slice(n)) + '</i>'; } $('#winfo').style.opacity = near.toFixed(2);
}
const travel = (el, q) => { const on = q > 0 && q < 1; el.classList.toggle('on', on); if (on) { const H = el.offsetHeight; el.style.transform = `translateY(${(h * .90 - (h * .90 + H) * (q < .5 ? .5 * Math.pow(q * 2, .72) : 1 - .5 * Math.pow((1 - q) * 2, .72))).toFixed(1)}px)`; } };
const MENU = [['Home', 0], ['Work', 1], ['About', FAC + 1.4], ['Clients', CITY + 1.6], ['Contact', LAST]]; $('#menulist').innerHTML = MENU.map((m, i) => `<button data-p="${m[1]}"><span>${m[0]}</span><em>0${i + 1}</em></button>`).join(''); $('#menusoc').innerHTML = LINKS.map((l, i) => l.href ? `<a data-i="${i}" href="${l.href}"${l.href.startsWith('mailto:') ? '' : ' target="_blank" rel="noopener"'}>${l.label}</a>` : `<span>${l.label}</span>`).join(''); $('#menusoc').onclick = e => { const a = e.target.closest('a'); if (a) onLink(LINKS[+a.dataset.i]); };
$('#flatbtn').onclick = () => { setMenu(false); window.__flat('asked for'); };
function setMenu(o) { menu = o; document.body.classList.toggle('menu', o); $('#burger').textContent = o ? 'Close' : 'Menu'; crt.glitch(.15); } $('#burger').onclick = () => setMenu(!menu);
const jump = p => { setMenu(false); if (work.open >= 0) shut(); cut = 1; cutTo = p; }; $('#menulist').onclick = e => { const b = e.target.closest('button'); if (b) jump(+b.dataset.p); }; $('#talk').onclick = () => jump(LAST); $('#brand').onclick = () => jump(0);
let cut = 0, cutTo = 0;                                                       // jumping far = a short tape cut instead of racing through every scene

/* ---------- size ---------- */
function fit() {                                                             // the longest project text decides the height of the block, so nothing jumps from project to project
  const wk = $('#work'), box = $('#winfo'), m = box.cloneNode(true); m.style.cssText = `position:absolute;visibility:hidden;min-height:0;width:${box.clientWidth}px`; wk.appendChild(m); let H = 0;
  for (const p of PROJECTS) { const [a, b, c, d] = m.children; a.textContent = p.name; b.textContent = p.info; c.textContent = team(p); d.textContent = did(p); H = Math.max(H, m.offsetHeight); }
  m.remove(); box.style.minHeight = H + 'px'; wk.style.setProperty('--wh', wk.offsetHeight + 'px'); const u = 1 / innerHeight; work.lift(innerWidth <= 1180 ? 1 - (20 + wk.offsetHeight) * u : 9, 56 * u, 44 * u); if (work.open >= 0) seat();
}
function resize() { w = innerWidth; h = innerHeight; dpr = renderer.getPixelRatio(); const W = Math.round(w * dpr), H = Math.round(h * dpr); renderer.setSize(w, h, false); crt.resize(W, H); work.resize(W, H); for (const s of [hero, alley, factory, city]) if (s) s.resize(w, h, dpr); fit(); } addEventListener('resize', resize);

/* ---------- slower machines get fewer pixels, not fewer frames ---------- */
const full = renderer.getPixelRatio(); let q = 1, slow = 0, fine = 0; const pace = ms => { if (ms > 150 || document.hidden) return; if (ms > 24) { slow++; fine = Math.max(0, fine - 2); } else { fine++; slow = Math.max(0, slow - 1.5); } if (slow > 50 && q > .55) { q = Math.max(.55, q - .16); slow = fine = 0; renderer.setPixelRatio(full * q); resize(); } }; window.__q = () => q;

/* ---------- loading ---------- */
const need = 5; let got = 0; const step = () => { got++; window.__alive = Date.now(); $('#pre i').style.setProperty('--p', got / need); if (got === need) start(); }, bad = n => e => { console.error('[' + n + ']', e); step(); };
function start() { resize(); for (const s of [factory, city]) if (s) for (const k of [0, .5, 1]) s.render({ target: crt.rt, k, t: 0, dt: .016, mouse: { x: 0, y: 0 }, open: 0 });          // compile and upload everything behind the loading bar, so no scene stutters when it first appears
  if (alley) { alley.render({ t: 0, dt: .016, k: 0, mouse: { x: 0, y: 0, active: false }, gate: { x: 9, y: 9, w: 0, h: 0, a: 0, z: 1 } }); alley.hide(); } $('#pre').classList.add('out'); lock = false; for (const x of document.querySelectorAll('#plain a,#plain button')) x.tabIndex = -1; const i = PROJECTS.findIndex(p => '#' + slug(p) === location.hash); if (i >= 0) { hero && hero.skip(); go(i + 1, true); setTimeout(() => enter(i), 250); } else if (hero) hero.replay(); window.__ready = true; window.__load = Math.round(performance.now()); }
createHero(renderer, { ui: HERO, bend: crt.bend, face: new URLSearchParams(location.search).get('face') || HERO.face }).then(x => { hero = x; work.hero = x; step(); }).catch(bad('hero'));
createAlley(renderer, { shatter, links: LINKS, onLink }).then(x => { alley = x; step(); }).catch(bad('alley'));
import('./factory/factory.js').then(m => m.createFactory(renderer, { projects: PROJECTS })).then(x => { factory = x; step(); }).catch(bad('factory'));
import('./city/city.js').then(m => m.createCity(renderer, { projects: PROJECTS })).then(x => { city = x; step(); }).catch(bad('city'));
document.fonts.load('800 15px Doto').then(step, step);

/* ---------- every frame ---------- */
const clip = (a, b) => { if (a <= 0 && b >= 1) renderer.setScissorTest(false); else { renderer.setScissorTest(true); renderer.setScissor(0, Math.round(a * h), w, Math.max(1, Math.round(b * h) - Math.round(a * h))); } };
const clock = new THREE.Clock(); let last = -1, fN = 0, fT = 0, nav = '', part = '';
const plain = { tape: .85, vig: 1, glow: .9 }, dark = (sc, k, a, b, dt, t, open = 0) => { if (!sc) return; sc.render({ target: crt.rt, k, t, dt, mouse, open }); clip(a, b); crt.render(crt.rt.texture, { t, dt, ...plain, ...(sc.mood || {}) }); clip(0, 1); };
function frame() {
  requestAnimationFrame(frame); const now = performance.now(); if (now - last < 13.3 || window.__freeze) return; if (window.__ready) pace(now - last); last = now; const dt = Math.min(clock.getDelta(), .1), t = clock.elapsedTime; if (!window.__ready) return;
  idle += dt; if (window.__hold != null) target = S = window.__hold;
  const rest = Math.round(target); if (idle > .16 && rest >= 1 && rest <= N && Math.abs(target - rest) < .46 && window.__hold == null) target += (rest - target) * (1 - Math.exp(-dt * 4.2));   // screens settle in the middle
  if (cut) { if (cut === 1) crt.glitch(1.1); cut += dt * 6; if (cut > 2) { go(cutTo, true); cut = 0; crt.glitch(1.1); } }
  S += (target - S) * (1 - Math.exp(-dt * 4.4)); if (Math.abs(target - S) < 1e-4) S = target;

  if (S < FAC) {
    if (hero && S < 1.4 && work.open < 0) { hero.group.updateMatrixWorld(true); hero.update({ t, dt, mouse, camera: work.camera, bend: crt.bend, k: S }); }
    const m = work.render({ S, t, dt, mouse, factory: factory && (rt => factory.render({ target: rt, k: 0, t, dt, mouse, gate: true })) }); if (alley) alley.hide();
    crt.render(crt.rt.texture, { t, dt, ui: hero && hero.uiTex, uiA: m.ui, tape: m.tape, vig: m.vig, glow: m.glow });
  } else {
    const a = ss(CITY - WIPE, CITY, S), g = cl((S - ALLEY + GATE) / GATE);         // the city slides in from below; the alley opens as a turned window in the middle of it
    if (a < 1) dark(factory, (S - FAC) / (CITY - FAC), a, 1, dt, t);
    if (a > 0 && g < 1) dark(city, (S - CITY + WIPE) / (ALLEY - CITY + WIPE), 0, a, dt, t, g);
    if (alley) { if (g > 0) { const k = cl((S - ALLEY + GATE) / (LAST - ALLEY + GATE)), as = w / h, e = g * g * (3 - 2 * g), G = city && city.gate, o = 1 - ss(.55, 1, g), grow = Math.pow(e, 1.12); alley.text(k > .66);
      alley.render({ t, dt, k, mouse: g < 1 ? { x: 0, y: 0, active: false } : mouse, gate: g < 1 && G ? { x: G.x * o, y: G.y * o, a: G.a, w: as * .61 * Math.pow(e, 1.62), h: .69 * grow, z: .62 + .38 * e } : null }); } else alley.hide(); }
  }

  const sec = work.open >= 0 ? 'room' : S < .74 ? 'hero' : S < N + .50 ? 'work' : S < CITY - WIPE * .5 ? 'about' : S < ALLEY - GATE * .35 ? 'clients' : 'contact';
  if (sec !== part) { if (part && (sec === 'clients' || sec === 'contact')) crt.glitch(.2); part = sec; document.body.dataset.part = sec; if (sec === 'contact' && alley) alley.glitch(.5); }
  $('#hint').style.opacity = S < .05 && !lock ? 1 : 0; const light = S > .52 && S < N + 1.12 && !(work.open >= 0 && work.k > .45) && !menu ? 'light' : ''; if (light !== nav) { nav = light; document.body.classList.toggle('light', !!light); }
  const cur = Math.round(S) - 1; lis.forEach((l, i) => l.classList.toggle('on', i === cur)); document.body.classList.toggle('inroom', work.open >= 0 && work.k > .80);
  if (work.open >= 0) { const i = work.room.index; [...$('#p-thumbs').children].forEach((b, j) => b.classList.toggle('on', i === j)); }
  travel($('#about'), (S - FAC - .35) / (CITY - FAC - .5)); travel($('#clients'), (S - CITY - .05) / 3.9); aim(dt, t); tell(dt); sweep();
  fN++; if (now - fT > 1000) { window.__fps = Math.round(fN * 1000 / (now - fT)); fN = 0; fT = now; } window.__ms = performance.now() - now;
}
resize(); frame();
window.__site = { get S() { return S; }, get hero() { return hero; }, get alley() { return alley; }, get factory() { return factory; }, get city() { return city; }, work, crt, mouse, enter, shut, go, marks: { N, FAC, CITY, ALLEY, LAST } };
