// aCe portfolio - contact scene: a real 3D alley rebuilt from one photo + its depth map.
// Usage: const alley = await createAlley(renderer,{links}); alley.resize(w,h,dpr); alley.text(true); alley.render({t,dt,k,mouse});
import * as THREE from 'three';
import { mergeGeometries } from '../utils/BufferGeometryUtils.js';
import { createShatter } from '../shatter.js';

const LIB = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;
const LIGHTS = /* glsl */`
uniform vec4 uL[NL];
vec3 lanternLight(vec3 P,vec3 N){float s=0.;
  for(int i=0;i<NL;i++){vec3 d=uL[i].xyz-P;float r2=dot(d,d);
    s+=uL[i].w*(.30+.70*max(dot(N,d)*inversesqrt(r2),0.))/(.35+r2*(1.+r2*.10));}
  return s*vec3(1.,.135,.036);}
uniform vec4 uS[5];uniform vec3 uSC[5];
vec3 signLight(vec3 P,vec3 N){vec3 s=vec3(0.);
  for(int i=0;i<5;i++){vec3 d=uS[i].xyz-P;float r2=dot(d,d);s+=uSC[i]*uS[i].w*(.35+.65*max(dot(N,d)*inversesqrt(r2),0.))/(.30+r2*(1.+r2*.12));}
  return s;}`;
const FOG = /* glsl */`
vec3 fogIt(vec3 c,float d){float f=1.-exp(-d*d*.0017);return mix(c,mix(vec3(.026,.0040,.0034),vec3(.0030,.021,.027),smoothstep(6.,17.,d)),f);}`;

/* rows of lanterns: z depth, cable height, x range, count, lantern size (body height in m) */
const ROWS = [
  { z: -3.6,  y: 2.35, x0: -2.3, x1: 2.5,  n: 4, s: .58, skipMid: true },
  { z: -5.6,  y: 2.95, x0: -2.2, x1: 2.3,  n: 5, s: .58 },
  { z: -7.4,  y: 3.55, x0: -1.9, x1: 2.1,  n: 6, s: .60 },
  { z: -9.2,  y: 3.05, x0: -1.8, x1: 2.1,  n: 5, s: .52 },
  { z: -11.2, y: 3.45, x0: -1.6, x1: 2.0,  n: 6, s: .54 },
  { z: -13.6, y: 3.00, x0: -1.4, x1: 1.9,  n: 5, s: .50 },
  { z: -16.4, y: 3.30, x0: -1.3, x1: 1.8,  n: 5, s: .50 },
  { z: -20.0, y: 3.05, x0: -1.2, x1: 1.7,  n: 5, s: .50 },
];

export async function createAlley(renderer, { base = './alley/', links = [], onLink = null, headline = ['GOT A PROJECT?', "LET'S MAKE IT MOVE."], sub = 'SEND ME THE IDEA AND THE DEADLINE.', shatter = createShatter(renderer) } = {}) {
  const tl = new THREE.TextureLoader();
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const [cfg, buf, bg, emblem] = await Promise.all([
    fetch(base + 'alley.json').then(r => r.json()),
    fetch(base + 'invz.bin').then(r => r.arrayBuffer()),
    tl.loadAsync(base + 'bg.webp'),
    loadImg(base + 'emblem.svg'),
  ]);
  bg.colorSpace = THREE.SRGBColorSpace; bg.anisotropy = 8;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 2, .05, 90);
  const rand = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(20261222);

  /* ---------------- lantern layout ---------------- */
  const L = [];
  const cables = [];
  for (const r of ROWS) {
    const sag = .16 + rand() * .12, xa = r.x0 - 1.5, xb = r.x1 + 1.5;
    const cy = x => { const u = (x - xa) / (xb - xa); return r.y + sag * (4 * (u - .5) * (u - .5) - 1) + .25 * (u - .5) * (rand.k ||= .3); };
    cables.push(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const x = xa + (xb - xa) * i / 12; return new THREE.Vector3(x, cy(x), r.z); })));
    for (let i = 0; i < r.n; i++) {
      let x = r.x0 + (r.x1 - r.x0) * (i / (r.n - 1)) + (rand() - .5) * .16;
      if (r.skipMid && Math.abs(x) < 1.0) x += Math.sign(x || 1) * .55;
      const round = rand() < .28;
      L.push({ p: new THREE.Vector3(x, cy(x), r.z + (rand() - .5) * .1), s: r.s * (.92 + rand() * .16), w: round ? 1.55 : 1, h: round ? .82 : 1,
        seed: rand(), yaw: -Math.PI / 2 + (rand() - .5) * 1.1, ax: 0, az: 0, vx: 0, vz: 0, mark: rand() < .5 ? 1 : 0 });
    }
  }
  const NL = L.length;
  const uL = { value: L.map(() => new THREE.Vector4()) };
  const uTime = { value: 0 };
  const uS = { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uSC = { value: Array.from({ length: 5 }, () => new THREE.Vector3()) };
  const defines = { NL };

  /* ---------------- the photo as 3D space ---------------- */
  {
    const q = new Uint16Array(buf), { gw, gh, theta, aspect } = cfg, P = 34;
    const nx = gw + 2 * P, ny = gh + 2 * P, tanH = Math.tan(cfg.hfov * Math.PI / 360);
    const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), ct = Math.cos(theta), st = Math.sin(theta);
    for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
      const u = (i - P) / (gw - 1), v = (j - P) / (gh - 1);
      const ci = Math.min(gw - 1, Math.max(0, i - P)), cj = Math.min(gh - 1, Math.max(0, j - P));
      const Z = 65535 / Math.max(q[cj * gw + ci], 1);
      const x = (2 * u - 1) * tanH * Z, y = (1 - 2 * v) * tanH / aspect * Z;
      pos[o * 3] = x; pos[o * 3 + 1] = y * ct + Z * st; pos[o * 3 + 2] = y * st - Z * ct;
      uv[o * 2] = u; uv[o * 2 + 1] = 1 - v;
    }
    const idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
    for (let j = 0, k = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + nx, c = a + 1, d = b + 1;
      idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = c; idx[k++] = b; idx[k++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({ defines, uniforms: { map: { value: bg }, uL, uS, uSC, uTime, uFloor: { value: cfg.floor } }, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv;varying vec3 vW,vN;void main(){vUv=uv;vW=position;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `precision highp float;varying vec2 vUv;varying vec3 vW,vN;uniform sampler2D map;uniform float uTime,uFloor;
      ${LIB}${LIGHTS}${FOG}
      void main(){
        vec3 N=normalize(vN),V=normalize(vW-cameraPosition);
        vec3 a=texture2D(map,clamp(vUv,.001,.999)).rgb;
        vec2 o=max(abs(vUv-.5)-.5,0.);a*=exp(-60.*(o.x+o.y));
        vec3 lit=lanternLight(vW,N);
        vec3 c=a*vec3(.95,1.02,1.06)+(a*vec3(1.2,1.5,1.7)+.0022)*lit*.92+(a*1.5+.0045)*signLight(vW,N);
        float fl=smoothstep(.45,.8,N.y)*(1.-smoothstep(uFloor+.45,uFloor+1.15,vW.y));
        if(fl>.001){
          float pud=smoothstep(.25,.72,fbm(vW.xz*vec2(1.9,.16)+3.7));
          vec2 w=vec2(vn(vW.xz*vec2(8.,5.)+uTime*.25)-.5+.6*(vn(vW.xz*vec2(23.,14.)-uTime*.4)-.5),vn(vW.xz*vec2(6.,7.)-uTime*.2+9.)-.5);
          vec3 n=normalize(vec3(w.x*mix(.09,.030,pud),1.,w.y*mix(.16,.07,pud)));
          vec3 R=reflect(V,n);float s=0.;float rl=max(length(R.xz),.05),sl=R.y/rl;vec2 h=R.xz/rl;float ka=mix(12.,30.,pud),kb=mix(.05,.09,pud);
          for(int i=0;i<NL;i++){vec3 d=uL[i].xyz-vW;float t=dot(d.xz,h);if(t<0.)continue;float lat=d.x*h.y-d.z*h.x;float up=d.y-sl*t;
            s+=uL[i].w*exp(-lat*lat*ka-up*up*kb)*smoothstep(.1,3.8,t);}
          float F=.05+.95*pow(1.-max(dot(-V,n),0.),4.);
          vec3 sg=vec3(0.);for(int i=0;i<5;i++){vec3 d=uS[i].xyz-vW;float t=dot(d.xz,h);if(t<0.)continue;float lat=d.x*h.y-d.z*h.x,up=d.y-sl*t;sg+=uSC[i]*uS[i].w*exp(-lat*lat*(i<2?9.:5.)-up*up*.10)*smoothstep(.1,2.2,t);}
          c=mix(c,c*.55,fl*pud)+fl*F*mix(.42,1.,pud)*(s*vec3(1.,.105,.026)*1.15+sg*.55);
        }
        gl_FragColor=vec4(fogIt(c,length(vW-cameraPosition)),1.);}` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh);
  }

  /* ---------------- lanterns ---------------- */
  const tag = (g, part) => { g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); return g.index ? g.toNonIndexed() : g; };
  const body = [];
  for (let i = 0; i <= 96; i++) { const v = i / 96, e = Math.pow(Math.sin(Math.PI * (.045 + .91 * v)), .42);
    body.push(new THREE.Vector2(.292 * e * (1 + .016 * Math.cos(v * Math.PI * 2 * 17)), -1.2 + v)); }
  const cap = (y, r, h) => { const c = new THREE.CylinderGeometry(r * .94, r, h, 28); c.translate(0, y, 0); return c; };
  const ring = y => { const c = new THREE.TorusGeometry(.128, .012, 8, 28); c.rotateX(Math.PI / 2); c.translate(0, y, 0); return c; };
  const string = new THREE.CylinderGeometry(.006, .006, .2, 5); string.translate(0, -.1, 0);
  const tas = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, c = new THREE.CylinderGeometry(.009, .016, .30, 5); c.translate(Math.cos(a) * .022, -1.50, Math.sin(a) * .022); tas.push(tag(c, 2)); }
  const knot = new THREE.SphereGeometry(.036, 12, 10); knot.translate(0, -1.33, 0);
  const lg = mergeGeometries([tag(new THREE.LatheGeometry(body, 40), 0), tag(cap(-.185, .128, .05), 1), tag(cap(-1.215, .128, .05), 1),
    tag(ring(-.212), 3), tag(ring(-1.188), 3), tag(string, 1), tag(knot, 3), ...tas]);
  lg.setAttribute('iSeed', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap(l => [l.seed, l.mark])), 2));

  const mk = document.createElement('canvas'); mk.width = 1024; mk.height = 512;
  { const x = mk.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 512); x.fillStyle = '#fff';
    for (const cx of [256, 768]) { x.save(); x.translate(cx, 262); x.scale(1.06, 1.02); x.beginPath();       // the ace of spades mark
      x.moveTo(0, -92); x.bezierCurveTo(18, -48, 86, -18, 86, 34); x.bezierCurveTo(86, 78, 30, 86, 10, 48);
      x.quadraticCurveTo(12, 84, 34, 100); x.lineTo(-34, 100); x.quadraticCurveTo(-12, 84, -10, 48);
      x.bezierCurveTo(-30, 86, -86, 78, -86, 34); x.bezierCurveTo(-86, -18, -18, -48, 0, -92); x.fill(); x.restore(); } }
  const markTex = new THREE.CanvasTexture(mk); markTex.anisotropy = 4;

  const lm = new THREE.ShaderMaterial({ defines, uniforms: { uL, uS, uSC, uTime, uMark: { value: markTex } },
    vertexShader: `attribute float part;attribute vec2 iSeed;varying vec3 vW,vN,vO;varying vec2 vUv,vS;varying float vP;
      void main(){vP=part;vS=iSeed;vUv=uv;vO=position;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;
        vN=normalize(mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `precision highp float;varying vec3 vW,vN,vO;varying vec2 vUv,vS;varying float vP;uniform float uTime;uniform sampler2D uMark;
      ${LIB}${LIGHTS}${FOG}
      void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float f=max(dot(N,V),0.);
        float fl=.94+.06*sin(uTime*(2.+vS.x*3.)+vS.x*40.)-.10*step(.985,vn(vec2(uTime*7.,vS.x*90.)));vec3 c;
        if(vP<.5){
          float y=vO.y+1.2;float rib=abs(fract(y*17.+.5)-.5)*2.;
          float bulb=exp(-pow((y-.52)/.30,2.));
          float paper=.86+.28*vn(vec2(vUv.x*60.,y*46.)+vS.x*30.);
          float core=pow(f,5.)*bulb;
          float am=step(.80,vS.x);c=mix(mix(vec3(.085,.0025,.0012),vec3(.10,.012,.002),am),mix(vec3(.62,.024,.007),vec3(.74,.105,.010),am),pow(f,.9)*(.30+.70*bulb));
          c+=core*vec3(.95,.20,.035)*.75+pow(f,26.)*pow(bulb,1.6)*vec3(1.5,.95,.42)*.85;
          c*=paper*mix(1.,.52,smoothstep(.70,1.,rib));
          c*=smoothstep(0.,.10,y)*.55+.45;c*=smoothstep(1.,.90,y)*.6+.4;
          float mk=texture2D(uMark,vec2(vUv.x,vUv.y)).r*vS.y;c*=1.-mk*.93;
          c*=fl;
        }else{
          vec3 al=vP<1.5?vec3(.030,.018,.014):(vP<2.5?vec3(.20,.008,.006):vec3(.62,.33,.09));
          float sp=pow(f,8.);c=al*(lanternLight(vW,N)*1.4+signLight(vW,N)*1.5+.25)+al*sp*.6;
        }
        gl_FragColor=vec4(fogIt(c,length(vW-cameraPosition)),1.);}` });
  const lanterns = new THREE.InstancedMesh(lg, lm, NL); lanterns.frustumCulled = false; lanterns.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(lanterns);
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x0a0302 });
  for (const c of cables) scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, .008, 5), cableMat));

  /* soft glow around every lantern */
  const hg = new THREE.BufferGeometry(); const hp = new Float32Array(NL * 3); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3).setUsage(THREE.DynamicDrawUsage));
  const uPx = { value: 1000 };
  const halo = new THREE.Points(hg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx },
    vertexShader: `uniform float uPx;varying float vF;void main(){vec4 m=viewMatrix*vec4(position,1.);m.z+=.35;gl_Position=projectionMatrix*m;float d=-m.z;vF=smoothstep(.6,2.6,d)*exp(-d*.05);gl_PointSize=min(uPx*2.3/max(d,.1),900.);}`,
    fragmentShader: `varying float vF;void main(){float r=length(gl_PointCoord-.5)*2.;float a=pow(max(1.-r,0.),2.6);gl_FragColor=vec4(vec3(.42,.034,.008)*a*vF*.17,1.);}` }));
  halo.frustumCulled = false; halo.renderOrder = 5; scene.add(halo);

  /* ---------------- neon boards: UNIQUE / ARTWORK ---------------- */
  await Promise.all([document.fonts.load('900 60px Doto'), document.fonts.load('700 60px "Ace Display"')]).catch(() => {});
  const DISPLAY = '"Ace Display", "Helvetica Neue", Arial, sans-serif';
  const fat = (x, str, cx, cy, size, k = .030) => { x.font = `900 ${size}px Doto, monospace`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = size * k; x.lineJoin = 'miter'; x.fillText(str, cx, cy); x.strokeText(str, cx, cy); };
  // black lacquer, thin brass line, ivory letters, lit from a small lamp on top
  function board(word, y0, size, step, lion) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 1792; const x = c.getContext('2d');
    x.fillStyle = '#0b0807'; x.fillRect(0, 0, 512, 1792);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,220,180,${rand() * .022})`; x.fillRect(rand() * 512, 0, 1 + rand() * 2, 1792); }
    x.strokeStyle = '#b98a4a'; x.lineWidth = 5; x.strokeRect(34, 34, 444, 1724); x.strokeStyle = 'rgba(185,138,74,.45)'; x.lineWidth = 2; x.strokeRect(50, 50, 412, 1692);
    if (lion) { const e = document.createElement('canvas'); e.width = 300; e.height = 277; const y = e.getContext('2d'); y.drawImage(emblem, 398, 176, 256, 236, 0, 0, 300, 277); y.globalCompositeOperation = 'source-atop'; y.globalAlpha = .55; y.fillStyle = '#d49a4e'; y.fillRect(0, 0, 300, 277); y.globalAlpha = 1; y.globalCompositeOperation = 'multiply'; y.drawImage(emblem, 398, 176, 256, 236, 0, 0, 300, 277); y.globalCompositeOperation = 'destination-in'; y.drawImage(emblem, 398, 176, 256, 236, 0, 0, 300, 277); x.drawImage(e, 106, 112); }
    x.fillStyle = '#f3e7d2'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${size}px ${DISPLAY}`; [...word].forEach((ch, i) => x.fillText(ch, 256, y0 + i * step));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const boards = [
    { x: -1.68, z: -9.4, ry: .30, tex: board('UNIQUE', 548, 196, 210, true) },
    { x: 1.98, z: -9.7, ry: -.32, tex: board('ARTWORK', 218, 196, 227, false) },
  ];
  const dark = new THREE.MeshBasicMaterial({ color: 0x030405 });
  boards.forEach((b, i) => {
    const w = .55, h = 1.925, top = 1.34, o = b.o = new THREE.Group(); o.position.set(b.x, top + .22, b.z); o.rotation.y = b.ry; scene.add(o);
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, .09), dark); box.position.y = -h / 2 - .22; o.add(box);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { map: { value: b.tex }, uTime, uK: { value: i * 7.7 } },
      vertexShader: `varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `precision highp float;varying vec2 vUv;varying vec3 vW;uniform sampler2D map;uniform float uTime,uK;${LIB}${FOG}
        void main(){vec3 c=texture2D(map,vUv).rgb;float l=max(c.r,max(c.g,c.b));
          float y=1.-vUv.y,lamp=mix(1.,.40,smoothstep(0.,1.,y))*(.80+.20*exp(-pow((vUv.x-.5)*2.4,2.)))+.55*exp(-y*13.);
          c=c*vec3(1.06,.90,.69)*lamp*1.02+vec3(.012,.0075,.004)*exp(-y*7.);gl_FragColor=vec4(mix(c,fogIt(c,length(vW-cameraPosition)),.35),1.);}` }));
    face.position.set(0, -h / 2 - .22, .047); o.add(face);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(w * .78, .035, .10), dark); hood.position.set(0, -.185, .115); o.add(hood);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(w * .72, .012, .05), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, .66, .26) })); bulb.position.set(0, -.206, .118); o.add(bulb);
    for (const s of [-1, 1]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .5, 6), dark); rod.position.set(s * w * .36, .02, 0); o.add(rod); }
    uS.value[i].set(b.x * .90, top - .15, b.z + .40, .55); uSC.value[i].set(.85, .50, .22);
  });

  /* ---------------- the headline is a lit sign inside the scene (nothing to select or copy) ---------------- */
  const signs = new THREE.Group(); scene.add(signs); const uOn = { value: 0 }; let onT = 0, onNow = 0;
  function signTex(lines, size, w, h, step, display) {     // r = letters, g = soft shadow behind them
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = display ? `700 ${size}px ${DISPLAY}` : `800 ${size}px Doto, monospace`; if ('letterSpacing' in x) x.letterSpacing = display ? `${(-.022 * size).toFixed(1)}px` : `${(.04 * size).toFixed(1)}px`;
    const put = (col, blur, n) => { x.filter = blur ? `blur(${blur}px)` : 'none'; x.fillStyle = x.strokeStyle = col; x.lineWidth = size * .004; for (let j = 0; j < n; j++) lines.forEach((l, i) => { const y = h / 2 + (i - (lines.length - 1) / 2) * step; x.fillText(l, w / 2, y); if (!display) x.strokeText(l, w / 2, y); }); };
    put('#00ff00', size * .30, 3); put('#ff0000', 0, 1);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.userData = { tw: Math.max(...lines.map(l => x.measureText(l).width)) }; return t;
  }
  function sign(lines, size, w, h, { step = 0, display = false, dimmed = 1, chev = 0 } = {}) {
    const map = signTex(lines, size, w, h, step, display);
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { map: { value: map }, uOn, uTime, uHot: { value: 0 }, uDimmed: { value: dimmed }, uChev: { value: chev } },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `precision highp float;varying vec2 vUv;uniform sampler2D map;uniform float uOn,uTime,uHot,uDimmed,uChev;
        void main(){vec2 m=texture2D(map,vUv).rg;
          float on=smoothstep(0.,1.,clamp(uOn*1.9-vUv.x*.9,0.,1.));                     // light travels across the letters once
          float edge=on*(1.-on)*4.;
          float a=m.r*on;vec3 ink=mix(vec3(.90,.755,.545),vec3(.76,.61,.415),1.-vUv.y)*uDimmed;
          if(vUv.x<uChev)ink=vec3(1.05,.20,.055);
          ink=mix(ink,vec3(1.25,.74,.26),uHot)+edge*vec3(.9,.45,.15);
          gl_FragColor=vec4(ink*a,clamp(a+m.g*.80*on,0.,1.));}` });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1, h / w), m); o.renderOrder = 20; o.userData.px = w / size; o.userData.tw = map.userData.tw / size; signs.add(o); return o;
  }
  const head = sign(headline, 176, 2048, 560, { step: 172, display: true }), subS = sign([sub], 60, 1700, 200, { dimmed: .86 });
  const linkS = links.map(l => { const w = Math.round((l.label.length + 2) * 60 * .66 + 120); return { ...l, w, o: sign(['\u203A ' + l.label.toUpperCase()], 60, w, 200, { chev: (60 + 46) / w }) }; });
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uOn }, vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float uOn;void main(){vec2 p=(vUv-.5)*2.;float a=1.-smoothstep(.15,1.,length(p));gl_FragColor=vec4(.003,.002,.002,a*.66*uOn);}` }));
  shade.renderOrder = 19; signs.add(shade);
  // invisible hit areas for the links + text for screen readers
  const css = document.createElement('style'); css.textContent = `#alley-ui{position:fixed;inset:0;z-index:18;pointer-events:none;visibility:hidden;user-select:none;-webkit-user-select:none}#alley-ui.on{visibility:visible}#alley-ui a,#alley-ui span{position:absolute;left:0;top:0;pointer-events:auto;font-size:0;color:transparent;-webkit-user-drag:none;outline-offset:2px}#alley-ui a{cursor:pointer}#alley-ui a:focus-visible{outline:1px solid #d9a65a}#alley-ui h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`;
  document.head.append(css); const ui = document.createElement('div'); ui.id = 'alley-ui'; const h2 = document.createElement('h2'); h2.textContent = headline.join(' ') + ' ' + sub; ui.append(h2);
  for (const l of linkS) { const a = l.el = document.createElement(l.href ? 'a' : 'span'); if (l.href) { a.href = l.href; a.draggable = false; if (!l.href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; } a.onclick = e => { if (onLink) onLink(l, e); }; } a.textContent = l.label; a.onpointerenter = a.onfocus = () => { l.hot = 1; }; a.onpointerleave = a.onblur = () => { l.hot = 0; }; ui.append(a); }
  document.body.append(ui);

  /* ---------------- drifting smoke ---------------- */
  for (let i = 0; i < 8; i++) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uS: { value: i * 7.3 } },
      vertexShader: `varying vec2 vUv;varying float vD;void main(){vUv=uv;vec4 m=modelViewMatrix*vec4(position,1.);vD=-m.z;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `precision highp float;varying vec2 vUv;varying float vD;uniform float uTime,uS;${LIB}
        void main(){vec2 p=vUv*vec2(3.2,1.7)+vec2(uTime*.035+uS,-uTime*.02);float n=fbm(p+fbm(p*1.7+uTime*.04)*1.4);
          float a=smoothstep(.40,.95,n)*smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x)*smoothstep(0.,.2,vUv.y)*smoothstep(1.,.45,vUv.y);
          gl_FragColor=vec4(vec3(.30,.044,.024)*a*.085*smoothstep(.4,2.5,vD),1.);}` });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.6), m); o.position.set((i % 2 ? .6 : -.6), .1 + (i % 3) * .25, -5 - i * 1.9); o.renderOrder = 6; scene.add(o);
  }

  /* ---------------- embers the mouse can gather ---------------- */
  const NP = 720, pp = new Float32Array(NP * 3), pv = new Float32Array(NP * 3), ps = new Float32Array(NP);
  const spawn = i => { pp[i * 3] = (rand() - .5) * 5.4; pp[i * 3 + 1] = -1.5 + rand() * 4.6; pp[i * 3 + 2] = -1.5 - rand() * 14; };
  for (let i = 0; i < NP; i++) { spawn(i); ps[i] = rand(); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3).setUsage(THREE.DynamicDrawUsage)); pg.setAttribute('seed', new THREE.BufferAttribute(ps, 1));
  const embers = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx, uTime },
    vertexShader: `attribute float seed;uniform float uPx,uTime;varying float vA;void main(){vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;float d=-m.z;
      vA=smoothstep(.3,1.2,d)*exp(-d*.10)*(.45+.55*sin(uTime*(1.+seed*3.)+seed*50.));gl_PointSize=clamp(uPx*(.006+.012*seed*seed)/max(d,.2),1.2,14.);}`,
    fragmentShader: `varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.1,.34,.09)*max(1.-r,0.)*max(vA,0.),1.);}` }));
  embers.frustumCulled = false; embers.renderOrder = 7; scene.add(embers);

  /* ---------------- bloom + CRT pass ---------------- */
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const quadScene = new THREE.Scene(); quadScene.add(quad);
  const rtOpt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const rt = new THREE.WebGLRenderTarget(4, 4, { ...rtOpt, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const lv = [0, 1, 2, 3].map(() => [new THREE.WebGLRenderTarget(4, 4, { ...rtOpt, depthBuffer: false }), new THREE.WebGLRenderTarget(4, 4, { ...rtOpt, depthBuffer: false })]);
  const VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
  const down = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } }, vertexShader: VS,
    fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=(texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px).rgb)*.25;
      c=min(c,vec3(6.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*(th>0.?smoothstep(th*.6,th*1.8,l):1.),1.);}` });
  const blur = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VS,
    fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,vUv).rgb*.227;c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316;c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}` });
  const crt = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: rt.texture }, b0: { value: lv[0][0].texture }, b1: { value: lv[1][0].texture }, b2: { value: lv[2][0].texture }, b3: { value: lv[3][0].texture },
      uTime, uGlitch: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGate: { value: new THREE.Vector4(0, 0, 9, 9) }, uTurn: { value: new THREE.Vector3(1, 0, 1) } }, vertexShader: VS,
    fragmentShader: `precision highp float;varying vec2 vUv;uniform sampler2D t,b0,b1,b2,b3;uniform float uTime,uGlitch;uniform vec2 uRes;uniform vec4 uGate;uniform vec3 uTurn;${LIB}
      vec3 bloom(vec2 u){return texture2D(b0,u).rgb*.30+texture2D(b1,u).rgb*.34+texture2D(b2,u).rgb*.36+texture2D(b3,u).rgb*.40;}
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec2 c=vUv-.5;float as=uRes.x/uRes.y;vec2 q=c*vec2(as,1.);float m=dot(vec2(as,1.)*.5,vec2(as,1.)*.5),r2=dot(q,q)/m;
        vec2 gp=c*(1.+.17*r2)/1.17*vec2(as,1.)-uGate.xy;gp=mat2(uTurn.x,-uTurn.y,uTurn.y,uTurn.x)*gp;if(abs(gp.x)>uGate.z||abs(gp.y)>uGate.w)discard;       // the window: centre, half size, turn
        vec2 uv=.5+gp/uTurn.z/vec2(as,1.);
        float row=floor(uv.y*90.),tick=floor(uTime*14.);
        float band=step(1.-.42*uGlitch,h21(vec2(row,tick)))*uGlitch;
        float roll=smoothstep(.035,0.,abs(fract(uv.y+uTime*.07)-.5))*.0011;
        uv.x+=band*(h21(vec2(tick,row))-.5)*.14+roll+(vn(vec2(uv.y*uRes.y*.4,uTime*30.))-.5)*.0007;
        float s=(.0006+.0021*r2)+uGlitch*.010;vec2 dir=vec2(s,0.);
        vec3 a;a.r=texture2D(t,uv+dir).r;a.g=texture2D(t,uv).g;a.b=texture2D(t,uv-dir).b;
        a+=bloom(uv)*.30;
        a=aces(a*1.32);a=mix(vec3(dot(a,vec3(.3,.6,.1))),a,1.08);
        a+=vec3(.0003,.0008,.0011);
        float sl=.5+.5*cos(uv.y*uRes.y*3.14159*2./3.);a*=1.-.13*sl;
        a*=1.-.62*pow(r2,1.35);
        a=pow(max(a,0.),vec3(1./2.2));
        a+=(h21(vUv*uRes+fract(uTime)*311.)-.5)*(.046-.018*a.r);
        a+=band*vec3(.10,.02,.03);
        gl_FragColor=vec4(a,1.);}` });
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };

  /* ---------------- per-frame ---------------- */
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), v = new THREE.Vector3(), ray = new THREE.Vector3(), rgt = new THREE.Vector3();
  const mo = { x: 0, y: 0, sx: 0, sy: 0, vx: 0, vy: 0 }; let W = 4, H = 4;
  const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  // the CRT pass bends the picture; these go screen -> picture and back
  const BK = .17, bend = u => { const a = W / H, x = u.x - .5, y = u.y - .5, r = (x * x * a * a + y * y) / ((a * a + 1) / 4), f = (1 + BK * r) / (1 + BK); u.x = .5 + x * f; u.y = .5 + y * f; return u; };
  const unbend = u => { const a = W / H, sx = u.x - .5, sy = u.y - .5; let x = sx, y = sy; for (let i = 0; i < 4; i++) { const r = (x * x * a * a + y * y) / ((a * a + 1) / 4), f = (1 + BK * r) / (1 + BK); x = sx / f; y = sy / f; } u.x = .5 + x; u.y = .5 + y; return u; };
  const c0 = new THREE.PerspectiveCamera();
  function layout() {                                   // hang the sign in front of where the camera ends up
    const D = 4.2, vis = 2 * D * Math.tan(camera.fov * Math.PI / 360) * camera.aspect, wide = camera.aspect > 1.1, tw = vis * (wide ? .42 : .84), u = tw / head.userData.tw;   // u = world size of one headline em
    c0.position.set(.10 * Math.sin(3), -.10, -4.75); c0.rotation.set(4.9 * Math.PI / 180, .5 * Math.PI / 180, 0, 'YXZ'); c0.updateMatrixWorld();
    signs.position.set(0, 0, -D).applyMatrix4(c0.matrixWorld); signs.quaternion.copy(c0.quaternion);
    const put = (o, em, x, y) => { o.scale.setScalar(o.userData.px * em); o.position.set(x, y, 0); };
    put(head, u, 0, u * .50); const e2 = Math.max(u * .295, wide ? 0 : u * .36), y2 = u * .50 - u * 1.52; put(subS, e2, 0, y2);
    const e3 = e2 * (wide ? 1.10 : 1.28), gap = e3 * (wide ? 1.1 : 1.6), rows = wide || linkS.length < 4 ? [linkS] : [linkS.slice(0, 2), linkS.slice(2)];      // on a phone two and two, big enough for a thumb
    rows.forEach((row, j) => { const ws = row.map(l => (l.w - 120) / 60 * e3), tot = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1); let x = -tot / 2; row.forEach((l, i) => { put(l.o, e3, x + ws[i] / 2, y2 - e3 * (2.1 + j * 2.5)); l.hw = ws[i] / 2 + gap * .3; l.hh = e3 * (wide ? .95 : 1.2); x += ws[i] + gap; }); });
    shade.scale.set(tw * 1.55, u * 5.4, 1); shade.position.set(0, -u * .15, -.01);
    [-1, 0, 1].forEach((s, i) => { const v = new THREE.Vector3(s * tw * .33, u * .3, .2).applyMatrix4(signs.matrixWorld.compose(signs.position, signs.quaternion, signs.scale)); uS.value[2 + i].set(v.x, v.y, v.z, 0); uSC.value[2 + i].set(.80, .48, .24); });
  }

  function step(dt, t, k, mouse) {
    uTime.value = t;
    const nvx = (mouse.x - mo.x) / Math.max(dt, .008), nvy = (mouse.y - mo.y) / Math.max(dt, .008);
    mo.vx += (nvx - mo.vx) * .35; mo.vy += (nvy - mo.vy) * .35; mo.x = mouse.x; mo.y = mouse.y;
    const e = 1 - Math.exp(-dt * 3.2); mo.sx += (mouse.x - mo.sx) * e; mo.sy += (mouse.y - mo.sy) * e;
    const kk = ss(0, 1, k), D = Math.PI / 180, px = 1 - .62 * onNow;   // calmer mouse parallax once there is something to click
    camera.position.set(.10 * Math.sin(k * 3) + mo.sx * .16 * px + Math.sin(t * .31) * .025, .12 - .22 * kk + mo.sy * .07 * px + Math.sin(t * .43) * .018, .15 - 4.9 * kk);
    camera.rotation.set((15.5 - 10.6 * kk + mo.sy * 1.3 * px + Math.sin(t * .37) * .22) * D, (-mo.sx * 2.0 * px + .5 + Math.sin(t * .27) * .25) * D, Math.sin(t * .23) * .15 * D, 'YXZ');
    camera.updateMatrixWorld();
    onNow += Math.sign(onT - onNow) * Math.min(Math.abs(onT - onNow), dt * (onT ? 1.25 : 3)); uOn.value = onNow; signs.visible = onNow > .001;
    for (let i = 2; i < 5; i++) uS.value[i].w = .12 * onNow;
    boards.forEach((b, i) => { b.o.rotation.z = Math.sin(t * .8 + i * 2) * .012; b.o.rotation.x = Math.sin(t * .63 + i * 3) * .016; });
    ui.classList.toggle('on', onNow > .6);
    if (onNow > .5 && linkS.length) { const f = Math.min(...linkS.map(l => l.o.position.x - l.hw)), g = Math.max(...linkS.map(l => l.o.position.x + l.hw)), lo = Math.min(...linkS.map(l => l.o.position.y - l.hh)), hi = Math.max(...linkS.map(l => l.o.position.y + l.hh)); v.set(f, lo, 0); signs.localToWorld(v).project(camera); const x0 = v.x * .5 + .5, y0 = v.y * .5 + .5; v.set(g, hi, 0); signs.localToWorld(v).project(camera); const x1 = v.x * .5 + .5, y1 = v.y * .5 + .5; shatter.guard((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2 * .8); } else shatter.guard(null);
    if (onNow > .5) for (const l of linkS) { const u = l.o.material.uniforms.uHot; u.value += ((l.hot && l.href ? 1 : 0) - u.value) * Math.min(1, dt * 12);
      v.copy(l.o.position); v.x -= l.hw; v.y += l.hh; signs.localToWorld(v).project(camera); const a = unbend({ x: v.x * .5 + .5, y: v.y * .5 + .5 }); v.copy(l.o.position); v.x += l.hw; v.y -= l.hh; signs.localToWorld(v).project(camera); const b = unbend({ x: v.x * .5 + .5, y: v.y * .5 + .5 });
      l.el.style.cssText = `transform:translate(${(a.x * innerWidth).toFixed(1)}px,${((1 - a.y) * innerHeight).toFixed(1)}px);width:${((b.x - a.x) * innerWidth).toFixed(1)}px;height:${((a.y - b.y) * innerHeight).toFixed(1)}px`; }

    // pendulums: wind travels down the alley, the mouse pushes whatever it sweeps past
    const sp = Math.min(Math.hypot(mo.vx, mo.vy), 9), h = Math.min(dt, .033);
    for (let i = 0; i < NL; i++) {
      const l = L[i], om = 7.2 / l.s * .62;
      const gust = .5 + .5 * Math.sin(t * .33 + l.p.z * .21);
      let fx = Math.sin(t * 1.15 + l.p.z * .55 + l.seed * 2) * (.10 + .30 * gust), fz = Math.sin(t * .92 + l.p.z * .42 + l.seed * 5) * (.12 + .42 * gust);
      if (sp > .15) { v.copy(l.p); v.y -= l.s * .7; v.project(camera);
        if (v.z < 1) { const a = camera.aspect, dx = (v.x - mo.x) * a * .5, dy = (v.y - mo.y) * .5, w = Math.exp(-(dx * dx + dy * dy) * 26); fz += w * mo.vx * 5.5; fx -= w * mo.vy * 4; } }
      l.vx += (-om * l.ax - .85 * l.vx + fx) * h; l.vz += (-om * l.az - .85 * l.vz + fz) * h;
      l.ax = Math.max(-.9, Math.min(.9, l.ax + l.vx * h)); l.az = Math.max(-.9, Math.min(.9, l.az + l.vz * h));
      E.set(l.ax, 0, l.az); Q.setFromEuler(E); const sq = new THREE.Quaternion().setFromAxisAngle(rgt.set(0, 1, 0), l.yaw + Math.sin(t * .4 + l.seed * 9) * .22);
      Q.multiply(sq); S.set(l.s * l.w, l.s * l.h, l.s * l.w); M.compose(l.p, Q, S); lanterns.setMatrixAt(i, M);
      v.set(0, -.70, 0).applyMatrix4(M); hp[i * 3] = v.x; hp[i * 3 + 1] = v.y; hp[i * 3 + 2] = v.z;
      uL.value[i].set(v.x, v.y, v.z, (l.s / .56) * (.95 + .05 * Math.sin(t * (2 + l.seed * 3) + l.seed * 40)));
    }
    lanterns.instanceMatrix.needsUpdate = true; hg.attributes.position.needsUpdate = true;

    // embers: slow drift, pulled into a swirl around the cursor
    ray.set(mo.sx, mo.sy, .5).unproject(camera).sub(camera.position).normalize();
    const cp = camera.position, damp = Math.exp(-dt * 1.6), pull = mouse.active ? 1 : 0;
    for (let i = 0; i < NP; i++) {
      const a = i * 3, x = pp[a] - cp.x, y = pp[a + 1] - cp.y, z = pp[a + 2] - cp.z, d = x * ray.x + y * ray.y + z * ray.z;
      let ax = Math.sin(t * .5 + ps[i] * 60 + pp[a + 1]) * .05, ay = .035 + .03 * Math.sin(t * .7 + ps[i] * 33), az = Math.cos(t * .4 + ps[i] * 20) * .04;
      if (pull && d > .5 && d < 9) { const rx = ray.x * d - x, ry = ray.y * d - y, rz = ray.z * d - z, r = Math.hypot(rx, ry, rz) + 1e-4, R = .16 + .11 * d;
        const w = Math.exp(-(r * r) / (R * R * 5)); ax += (rx / r * (r - R * .55) * 5 - ry / r * 1.5) * w; ay += (ry / r * (r - R * .55) * 5 + rx / r * 1.5) * w; az += rz * 3 * w; }
      pv[a] = (pv[a] + ax * dt) * damp; pv[a + 1] = (pv[a + 1] + ay * dt) * damp; pv[a + 2] = (pv[a + 2] + az * dt) * damp;
      pp[a] += pv[a] * dt * 2.2; pp[a + 1] += pv[a + 1] * dt * 2.2; pp[a + 2] += pv[a + 2] * dt * 2.2;
      if (pp[a + 1] > 3.4 || z > .2) { spawn(i); if (z <= .2) pp[a + 1] = -1.5; pv[a] = pv[a + 1] = pv[a + 2] = 0; }
    }
    pg.attributes.position.needsUpdate = true;
  }

  return {
    scene, camera, lanternCount: NL,
    benchmark() { const gl = renderer.getContext(), px = new Uint8Array(4), one = () => { this.render({ t: 1, dt: .016, k: 1, mouse: { x: 0, y: 0, active: false } }); renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      let best = 99; for (let i = 0; i < 14; i++) { const t = performance.now(); one(); if (i > 3) best = Math.min(best, performance.now() - t); } return best; },
    glitch(a = 1) { crt.uniforms.uGlitch.value = a; },
    text(on) { onT = on ? 1 : 0; },
    hide() { onT = onNow = 0; shatter.guard(null); ui.classList.remove('on'); },
    shatter,
    resize(w, h, dpr) {
      W = Math.round(w * dpr); H = Math.round(h * dpr); rt.setSize(W, H); crt.uniforms.uRes.value.set(W, H);
      lv.forEach((p, i) => p.forEach(r => r.setSize(Math.max(2, W >> (i + 2)), Math.max(2, H >> (i + 2)))));
      camera.aspect = w / h; const hf = 57 * Math.PI / 180;
      camera.fov = Math.min(2 * Math.atan(Math.tan(hf / 2) / camera.aspect) * 180 / Math.PI, 40); camera.updateProjectionMatrix();
      uPx.value = H / (2 * Math.tan(camera.fov * Math.PI / 360)); shatter.resize(W, H); layout();
    },
    render({ t, dt, k, mouse, gate = null }) {                 // gate {x,y,w,h,a,z}: seen through a window; null = full screen
      crt.uniforms.uGate.value.set(gate ? gate.x : 0, gate ? gate.y : 0, gate ? gate.w : 9, gate ? gate.h : 9); crt.uniforms.uTurn.value.set(gate ? Math.cos(gate.a) : 1, gate ? Math.sin(gate.a) : 0, gate ? gate.z : 1);
      step(Math.min(dt, .05), t, k, mouse);
      const ac = renderer.autoClear; renderer.autoClear = true;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x050101, 1); renderer.render(scene, camera);
      const e = ss(.30, .85, k), mx = (a, b) => a + (b - a) * e;                       // hard on the lanterns, gentle once the text is there
      shatter.set({ amp: mx(.80, .50), radius: mx(.128, .094), spring: mx(1.5, 1.75), hole: mx(.55, 1) });
      shatter.depth(rt.depthTexture, camera); shatter.update(mouse, dt, bend); const pic = shatter.apply(rt.texture); crt.uniforms.t.value = pic;
      let src = pic, pw = W, ph = H;
      lv.forEach(([a, b], i) => {
        down.uniforms.t.value = src; down.uniforms.px.value.set(1 / pw, 1 / ph); down.uniforms.th.value = i === 0 ? .50 : 0; pass(down, a);
        for (let n = 0; n < 2; n++) { blur.uniforms.t.value = a.texture; blur.uniforms.d.value.set((1 + n) / a.width, 0); pass(blur, b); blur.uniforms.t.value = b.texture; blur.uniforms.d.value.set(0, (1 + n) / a.height); pass(blur, a); }
        src = a.texture; pw = a.width; ph = a.height;
      });
      crt.uniforms.uGlitch.value *= Math.exp(-dt * 4.2); if (crt.uniforms.uGlitch.value < .004) crt.uniforms.uGlitch.value = 0;
      if (gate) renderer.autoClear = false; pass(crt, null); renderer.autoClear = ac;
    },
  };
}
