// Pictures and short silent loops. A picture that ends in "#loop" has a film beside it (.webm, or .mp4 where AV1 is missing).
// The film is fetched only when its screen comes near, plays only while it is on screen, and the still stands in until then.
import * as THREE from 'three';

const loader = new THREE.TextureLoader(), cache = {}, films = {}, calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !!(navigator.connection && navigator.connection.saveData);
const ext = '.mp4';
export const file = s => s.split('#')[0], small = s => file(s);
export const picture = src => { const f = file(src); if (!cache[f]) { const t = cache[f] = loader.load(f, undefined, undefined, () => console.error('[picture]', f)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; } return cache[f]; };
export function live(src, play = true) {
  if (calm || !src.endsWith('#loop')) return picture(src); let f = films[src];
  if (!f) {
    if (!play) return picture(src); const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.src = file(src).replace('.webp', ext);
    const t = new THREE.VideoTexture(v); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; f = films[src] = { v, t, seen: 0, ok: false, busy: false }; v.addEventListener('timeupdate', () => { f.ok = true; }, { once: true }); v.addEventListener('error', () => { f.busy = true; console.error('[film]', v.src); });
  }
  if (play) { f.seen = performance.now(); if (f.v.paused && !f.busy) { f.busy = true; f.v.play().then(() => { f.busy = false; }, () => { setTimeout(() => { f.busy = false; }, 1500); }); } }
  return f.ok ? f.t : picture(src);
}
export const isFilm = t => t && t.isVideoTexture ? 1 : 0;                    // films arrive undecoded: the shaders turn them linear (LIN)
export const LIN = 'vec3 lin(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}';
export function sweep() { const n = performance.now(); for (const k in films) { const f = films[k]; if (!f.v.paused && n - f.seen > 350) f.v.pause(); } }
export const playing = () => Object.values(films).filter(f => !f.v.paused).length;
// one picture of every project, then the second of every project ...: neighbours never come from the same place
export const mixed = (projects, per) => { const out = []; for (let j = 0; j < per; j++) for (const p of projects) out.push(p.pics[j % p.pics.length]); return out; };
