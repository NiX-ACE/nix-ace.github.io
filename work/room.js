// The dark room behind a project screen: a Blender render unfolded with its own depth, and a ring of screens that turns.
import * as THREE from 'three';
import { picture, live, isFilm, small, LIN } from '../media.js';

const GW = 276, GH = 125, ASP = 2.208, T25 = Math.tan(25 * Math.PI / 180), EYE = 1.5;
const HS = 1.5, WS = HS * 16 / 9, DS = 4.5, YS = .20, RR = 9, STEP = .36;            // screen size, distance, height over the eye, ring radius, angle between screens

export function createRoom() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .05, 80);
  // the room picture on a depth grid
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(GW * GH * 3), 3), uv = new Float32Array(GW * GH * 2), idx = [];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * GW + x; uv[i * 2] = x / (GW - 1); uv[i * 2 + 1] = 1 - y / (GH - 1); if (x < GW - 1 && y < GH - 1) idx.push(i, i + GW, i + 1, i + 1, i + GW, i + GW + 1); }
  geo.setAttribute('position', pos); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const u = { map: { value: null }, tint: { value: new THREE.Color(1, 1, 1) }, dim: { value: 1 } };
  const plate = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform sampler2D map;uniform vec3 tint;uniform float dim;void main(){vec3 c=texture2D(map,v).rgb;float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,.98)*tint;c=c*(.58+.80*l)*1.10;gl_FragColor=vec4(c*dim,1.);}` })); plate.frustumCulled = false; scene.add(plate);
  function depth(buf) { const q = new Uint16Array(buf), p = pos.array; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * GW + x, z = 1 / Math.max(q[i] / 65535 * 2, .02); p[i * 3] = (x / (GW - 1) - .5) * 2 * T25 * ASP * z; p[i * 3 + 1] = (.5 - y / (GH - 1)) * 2 * T25 * z; p[i * 3 + 2] = -z; } pos.needsUpdate = true; }

  // the ring
  const sg = new THREE.PlaneGeometry(WS, HS, 24, 14); { const a = sg.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, -.022 * (x * x + y * y)); } }
  const bg = new THREE.BoxGeometry(WS + .035, HS + .035, .05, 20, 12, 1); { const a = bg.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, a.getZ(i) - .03 - .022 * (x * x + y * y)); } }
  const body = new THREE.MeshBasicMaterial({ color: 0x020202 }), slots = [-2, -1, 0, 1, 2].map(k => {
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, vid: { value: 0 }, lit: { value: 1 }, hot: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform sampler2D map;uniform float lit,hot,vid;${LIN}void main(){vec3 c=texture2D(map,v).rgb;if(vid>.5)c=lin(c);vec2 e=min(v,1.-v)*vec2(16.,9.);c*=lit*(1.+hot*.18)*.90*(.72+.28*smoothstep(0.,.5,min(e.x,e.y)));gl_FragColor=vec4(c,1.);}` });
    const g = new THREE.Group(), s = new THREE.Mesh(sg, m); g.add(new THREE.Mesh(bg, body), s); g.userData = { k, s, m }; s.userData.k = k; scene.add(g); return g; });

  const lens = a => T25 * Math.min(1, ASP / a * .965), back = a => a < 1.1 ? 1.6 : 0; let up = 0;      // phones stand further back
  let P = null, s = 0, sT = 0, base = 0, ready = Promise.resolve(); const par = { x: 0, y: 0 }, avg = new THREE.Color(1, 1, 1), want = new THREE.Color(1, 1, 1), av = {}, cv = document.createElement('canvas'); cv.width = 16; cv.height = 9;
  function mean(src) { if (av[src]) return av[src]; const im = new Image(), c = av[src] = new THREE.Color(1, 1, 1); im.onload = () => { const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 16, 9); const d = x.getImageData(0, 0, 16, 9).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const m = Math.max(r, g, b, 1); c.setRGB(.55 + .45 * r / m, .55 + .45 * g / m, .55 + .45 * b / m); }; im.src = src; return c; }
  const mod = (a, n) => ((a % n) + n) % n;

  return {
    scene, camera, get index() { return P ? mod(Math.round(sT), P.pics.length) : 0; }, get spin() { return sT - s; }, get project() { return P; },
    // p = { key, pics: [files] }
    load(p) { if (P === p) return ready; P = p; s = sT = 0; p.pics.forEach(f => picture(f)); u.map.value = picture(`./rooms/${p.key}.webp`); return ready = fetch(`./rooms/${p.key}.bin`).then(r => r.arrayBuffer()).then(depth).catch(e => console.error('[room]', e)); },
    go(d) { sT = Math.round(sT + d); }, to(i) { const n = P.pics.length, c = mod(Math.round(sT), n); let d = i - c; if (d > n / 2) d -= n; if (d < -n / 2) d += n; sT = Math.round(sT) + d; }, drag(dx) { sT = base - dx * 3.0; }, grab() { base = sT; }, drop(v) { sT = Math.round(sT - v * .8); },
    // the pointer (picture uv) -> which slot is under it: -2..2 or null
    hit(uvp) { const r = this._r || (this._r = new THREE.Raycaster()); r.setFromCamera(new THREE.Vector2(uvp.x * 2 - 1, uvp.y * 2 - 1), camera); const h = r.intersectObjects(slots.map(g => g.userData.s))[0]; return h ? h.object.userData.k : null; }, hot: null,
    // where the texts begin, the gap to them, the room for the bar on top, all as shares of the height. Gives back top and bottom of the middle screen
    lift(top, gap, bar, a) { const q = 1 / (2 * lens(a) * (DS + back(a))), hi = .5 - (YS + HS / 2) * q, lo = .5 - (YS - HS / 2) * q; up = Math.min(Math.max(0, lo + gap - top), Math.max(0, hi - bar)); return [hi - up, lo - up]; },
    // k: 0 = nose on the middle screen (it fills the picture), 1 = standing back in the room
    update({ k, dt, t, mouse, aspect }) {
      if (!P) return; s += (sT - s) * (1 - Math.exp(-dt * 5.2)); const e = 1 - Math.exp(-dt * 2.4); par.x += (mouse.x - par.x) * e; par.y += (mouse.y - par.y) * e;
      const f = lens(aspect); camera.fov = Math.atan(f) * 360 / Math.PI; const dn = aspect >= 16 / 9 ? HS / (2 * f) : WS / (2 * f * aspect);
      const z = (-(DS - dn)) * (1 - k) + back(aspect) * k, y = YS * (1 - k); camera.position.set(par.x * .16 * k + Math.sin(t * .23) * .02 * k, y + par.y * .06 * k, z); camera.rotation.set(par.y * .012 * k, -par.x * .035 * k, 0); camera.setViewOffset(aspect, 1, 0, up * k, aspect, 1); camera.updateMatrixWorld();
      const r0 = Math.round(s), n = P.pics.length;
      for (const g of slots) { const q = g.userData.k, a = (q + r0 - s) * STEP, i = mod(r0 + q, n), m = g.userData.m; g.position.set(RR * Math.sin(a), YS + Math.sin(t * .6 + q) * .006 * k, -DS - RR * (1 - Math.cos(a))); g.rotation.y = a; const tx = live(P.pics[i], Math.abs(q) < 2); m.uniforms.map.value = tx; m.uniforms.vid.value = isFilm(tx); m.uniforms.lit.value = 1 - .30 * Math.min(1, Math.abs(q + r0 - s)) * k; m.uniforms.hot.value += ((this.hot === q && q ? 1 : 0) - m.uniforms.hot.value) * Math.min(1, dt * 10); }
      want.copy(mean(small(P.pics[mod(Math.round(sT), n)]))); avg.lerp(want, 1 - Math.exp(-dt * 3)); u.tint.value.copy(avg); u.dim.value = .55 + .45 * k;
    },
  };
}
