// The content factory: two rows of robot arms working a line that carries small screens with the projects on them.
// Endless in both directions, everything is instanced. Arms: Franka Panda meshes (Apache-2.0). Line: blender/factory.py
import * as THREE from 'three';
import { mixed, file } from '../media.js';
import { loadParts, surface } from '../vbin.js';

const PITCH = .64, L = 1.28, ROWS = 27, HI = 7, BASEX = 1.36, LINKS = ['link0', 'link1', 'link2', 'link3', 'link4', 'link5', 'link6', 'link7', 'hand', 'left_finger', 'right_finger'], JOINT = [-1, 0, 1, 2, 3, 4, 5, 6, -1, -1, -1], PAR = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8];
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };

export async function createFactory(renderer, { projects = [] } = {}) {
  const [rob, deck, rig] = await Promise.all([loadParts('./factory/robot.bin'), loadParts('./factory/deck.bin'), fetch('./factory/robot.json').then(r => r.json())]);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .03, 40), BG = new THREE.Color(.0012, .0019, .0030); scene.background = BG; scene.fog = new THREE.FogExp2(BG, .118);

  /* light: two long lamps overhead, seen in every shiny surface */
  const env = new THREE.Scene(), card = (w, h, x, y, z, rx, ry, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m); };
  env.add(new THREE.Mesh(new THREE.BoxGeometry(40, 40, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(.0045, .0062, .0095), side: THREE.BackSide })));
  for (const s of [-1, 1]) { card(.30, 30, s * 1.5, 2.6, 0, Math.PI / 2, 0, [1, .97, .91], 15); card(30, 1.1, s * 9, .8, 0, 0, Math.PI / 2, [.40, .62, .88], .34); card(30, .16, s * 5, -.6, 0, 0, Math.PI / 2, [1, .45, .10], 1.6); }
  card(6, 3.2, 0, 3.2, 12, 0, 0, [.75, .88, 1], .85); card(9, 9, 0, 7, 0, Math.PI / 2, 0, [.6, .72, .85], .10);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0, .1, 60).texture;
  const key = new THREE.DirectionalLight(0xfff0dc, 2.1); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); const sc = key.shadow.camera; sc.left = -2.4; sc.right = 2.4; sc.top = 4.6; sc.bottom = -4.6; sc.near = .5; sc.far = 9; key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 3; scene.add(key, key.target);
  const back = new THREE.DirectionalLight(0x7fb4ff, .75); scene.add(back, back.target);

  /* the pictures that travel on the line */
  const cv = document.createElement('canvas'); cv.width = 2304; cv.height = 1296; const cx = cv.getContext('2d'); cx.fillStyle = '#0a0c0e'; cx.fillRect(0, 0, 2304, 1296); const atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8;
  mixed(projects, 4).slice(0, 36).forEach((f, i) => { const im = new Image(); im.onload = () => { cx.drawImage(im, (i % 6) * 384 + 2, (i / 6 | 0) * 216 + 2, 380, 212); atlas.needsUpdate = true; }; im.src = file(f); });
  const uT = { value: 0 }, tex = { value: atlas }, uZ = { value: 0 }, IMG = `uniform sampler2D atlas;uniform float uT,uZ;vec3 pic(float i,vec2 u){i=mod(i+.5,36.);i=floor(i);u=clamp(u,.01,.99);return texture2D(atlas,(vec2(mod(i,6.),5.-floor(i/6.))+u)/6.).rgb;}`;
  const deckM = surface({ envMapIntensity: .52, uniforms: { atlas: tex, uT, uZ }, fragHead: IMG, frag: `
      if(id==1){vec2 g=lp.xz/.0205;vec2 c=fract(g)-.5;float d=length(c),fw=max(fwidth(g.x),fwidth(g.y)),h=1.-smoothstep(.20-fw,.24+fw,d);h*=1.-smoothstep(.35,.9,fw);base*=.40;base=mix(base,vec3(.0004),h*.92);rough=mix(rough,.95,h);metal*=1.-h;float q=vn(lp.xz*31.)*.6+vn(lp.xz*90.)*.4;rough+=.26*(q-.5)-.10;base*=.80+.40*q;}
      else if(id==2){float z=wp.z-uZ;float r=abs(fract(z/.0145)-.5)*2.,fw=fwidth(z)/.0145;r=mix(smoothstep(.72,1.,r),.14,smoothstep(.3,.8,fw));base*=1.-.75*r;base+=.006*(1.-r);rough+=.1*r;}
      else if(id==3){float r=sin(lp.z*430.);base*=.62+.38*r;ao*=.80+.20*r;}
      else if(id==5){float b=step(.5,h21(vec2(floor(lp.y*900.),floor(lp.z*4.))));base*=mix(1.,.12,b*step(.12,abs(fract(lp.y*28.)-.5)));}
      else if(id==7){float s=sign(lp.x),kk=floor(-wp.z/.64+1.);vec3 q=lp-vec3(s*.605,.322,-(floor(-lp.z/.64+1.)*.64-.32));vec2 u=vec2(q.x/.232,dot(q,vec3(0.,.6157,-.788))/.1305)+.5;
        float w=uT*.115-kk*.062,f=fract(w),n=floor(w)*3.+kk*5.+(s>0.?7.:0.);vec3 im=pic(n,u);im=mix(vec3(1.4,1.25,1.),im,smoothstep(.0,.05,f));im*=im*.35+.65;im*=.80+.20*step(.5,fract(u.y*46.));float scan=smoothstep(.05,.0,abs(u.y-1.+fract(f*7.)*1.2))*(1.-smoothstep(.0,.16,f));
        base=vec3(.01);glow=im*.92+scan*vec3(1.,.7,.3);rough=.12;}
      else if(vMt.w>.5)glow*=lp.y>2.4?5.5:3.2;
      else{float q=vn(lp.xz*57.+lp.y*41.);rough+=.10*(q-.5);}` });
  const slabM = surface({ uniforms: { atlas: tex, uT, uZ }, vertHead: 'attribute float instId;varying float vI;', vert: 'vI=instId;', fragHead: IMG + 'varying float vI;', frag: `if(id==7){vec2 u=vec2(lp.x/.146,-lp.z/.0822)+.5;glow=pic(floor(vI+.5)*7.+3.,u)*.80;base=vec3(.01);rough=.10;}` });
  const armM = surface({ frag: `if(id==6){float q=vn(lp.xy*19.+lp.z*13.);base*=(.80+.10*q)*vec3(.94,.98,1.04);ao*=ao;rough+=.10*(q-.5);}` });

  const MODS = 15, dm = new THREE.InstancedMesh(deck.deck, deckM, MODS); dm.frustumCulled = false; dm.receiveShadow = true; scene.add(dm);
  const NS = 104, sg = deck.slab, ids = new THREE.InstancedBufferAttribute(new Float32Array(NS), 1); sg.setAttribute('instId', ids); const sm = new THREE.InstancedMesh(sg, slabM, NS); sm.frustumCulled = false; sm.receiveShadow = sm.castShadow = true; scene.add(sm);
  const hi = LINKS.map(n => { const m = new THREE.InstancedMesh(rob[n], armM, HI * 2); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; }), lo = LINKS.map(n => { const m = new THREE.InstancedMesh(rob[n + '_lo'], armM, (ROWS - HI) * 2); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; });

  /* the arm: forward kinematics in the converted (y up) frames */
  const fix = LINKS.map(n => { const r = rig.find(q => q.n === n), p = r.p, q = r.q; return new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[2], -p[1]), new THREE.Quaternion(q[0], q[2], -q[1], q[3]), new THREE.Vector3(1, 1, 1)); });
  const W = LINKS.map(() => new THREE.Matrix4()), J = new THREE.Matrix4(), v = new THREE.Vector3();
  function pose(root, q, grip) { for (let i = 0; i < LINKS.length; i++) { const w = W[i]; w.copy(PAR[i] < 0 ? root : W[PAR[i]]).multiply(fix[i]); if (JOINT[i] >= 0) w.multiply(J.makeRotationY(q[JOINT[i]])); else if (i > 8) w.multiply(J.makeTranslation(0, 0, -grip)); } return W; }
  const I = new THREE.Matrix4(), tip = (a, b) => { pose(I, [0, a, 0, b, 0, a - b, .785], 0); return v.set(0, .105, 0).applyMatrix4(W[8]); };      // where the tool ends when it points straight down
  function reach(r, h) { let a = .2, b = -1.8; for (let n = 0; n < 60; n++) { const p0 = tip(a, b).clone(), ex = r - p0.x, ey = h - p0.y, d = 1e-3, p1 = tip(a + d, b).clone(), p2 = tip(a, b + d).clone(), A = (p1.x - p0.x) / d, B = (p2.x - p0.x) / d, C = (p1.y - p0.y) / d, D = (p2.y - p0.y) / d, det = A * D - B * C; if (Math.abs(det) < 1e-6) break; a += cl((D * ex - B * ey) / det, -.2, .2) * .7; b += cl((-C * ex + A * ey) / det, -.2, .2) * .7; } return [0, a, 0, b, 0, a - b, .785]; }
  const DOWN = reach(BASEX - .605, .335), OVER = reach(BASEX - .66, .56), UP = [0, -.62, 0, -1.62, 0, 1.75, .785], FOLD = [.34, -.30, .10, -2.35, -.10, 2.35, .785], q = new Array(7);
  const mixq = (A, B, k) => { for (let i = 0; i < 7; i++) q[i] = A[i] + (B[i] - A[i]) * k; };
  function work(c, seed) {                              // c: 0..1 one cycle, the tool touches at 0 (and 1)
    if (c < .10) mixq(DOWN, OVER, ss(0, .10, c)); else if (c < .30) mixq(OVER, UP, ss(.10, .30, c)); else if (c < .62) mixq(UP, FOLD, ss(.30, .56, c)); else if (c < .88) mixq(FOLD, OVER, ss(.62, .88, c)); else mixq(OVER, DOWN, ss(.88, .985, c));
    const b = Math.sin(uT.value * .9 + seed) * .008; q[1] += b; q[3] -= b; return .004 + .030 * ss(.08, .2, Math.min(c, 1 - c)); }
  const root = new THREE.Matrix4(), rr = { [-1]: new THREE.Matrix4().makeRotationY(0), 1: new THREE.Matrix4().makeRotationY(Math.PI) }, tm = new THREE.Matrix4(), par = { x: 0, y: 0 };

  return {
    scene, camera, key, mood: { tape: .8, vig: 1, glow: .62 }, reach: { DOWN, OVER }, resize(w, h) { camera.aspect = w / h; camera.fov = w / h < 1 ? 62 : 50; camera.updateProjectionMatrix(); },
    render({ target, k = 0, t, dt, mouse }) {
      const e = 1 - Math.exp(-dt * 2.4); par.x += (mouse.x - par.x) * e; par.y += (mouse.y - par.y) * e; uT.value = t + k * 9;
      const z = 2 - k * 12.5, D = Math.PI / 180, y = 1.66 - .52 * ss(0, .36, k) - .30 * ss(.36, .70, k) - .30 * ss(.70, 1, k), px = -34 + 9 * ss(0, .36, k) + 3 * ss(.4, .72, k) + 8 * ss(.72, 1, k);
      camera.position.set(par.x * .10, y + par.y * .035 + Math.sin(t * .4) * .006, z); camera.rotation.set((px + par.y * 1.4) * D, -par.x * 2.2 * D, par.x * -.3 * D, 'YXZ'); camera.updateMatrixWorld();
      key.position.set(-.9, 4.2, z - .6); key.target.position.set(.1, 0, z - 2.7); key.target.updateMatrixWorld(); back.position.set(0, 1.6, z - 14); back.target.position.set(0, .4, z); back.target.updateMatrixWorld();
      const m0 = Math.floor(-z / L) - 1; for (let i = 0; i < MODS; i++) dm.setMatrixAt(i, tm.makeTranslation(0, 0, -(m0 + i) * L)); dm.instanceMatrix.needsUpdate = true;
      const run = t * .085 + k * 1.2; uZ.value = run; const s0 = Math.floor((-z + run) / .32) - 3; for (let i = 0; i < NS; i++) { const j = s0 + (i >> 1), s = i & 1 ? 1 : -1; sm.setMatrixAt(i, tm.makeTranslation(s * .118, .0455, -(j * .32) + run)); ids.array[i] = j * 2 + (i & 1); } sm.instanceMatrix.needsUpdate = true; ids.needsUpdate = true;
      const k0 = Math.floor(-z / PITCH) - 1; let a = 0, b = 0;
      for (let i = 0; i < ROWS; i++) for (const s of [-1, 1]) { const n = k0 + i, w = uT.value * .115 - n * .062, c = ((w % 1) + 1) % 1; root.makeTranslation(s * BASEX, .053, -(n * PITCH - .32)).multiply(rr[s]); const g = work(c, n * 1.7 + s); if (s > 0) { q[0] = -q[0]; q[2] = -q[2]; q[4] = -q[4]; } pose(root, q, g); const near = i < HI, set = near ? hi : lo, x = near ? a++ : b++; for (let l = 0; l < LINKS.length; l++) set[l].setMatrixAt(x, W[l]); }
      for (const m of hi) m.instanceMatrix.needsUpdate = true; for (const m of lo) m.instanceMatrix.needsUpdate = true;
      renderer.setRenderTarget(target); renderer.render(scene, camera);
    },
  };
}
