// Hero: a curved wall of small pillars. The face (head.js) decides how far each pillar comes out and how bright it is,
// empty wall merges into bigger and bigger cells, and the mouse parts the pillars like tall grass.
import * as THREE from 'three';
import { createHead } from './head.js';
import { createFace } from './face.js';

const C = 264, R = 88, W = 13, H = 6.2, cw = W / C, ch = H / R, BULGE = .0125, RELIEF = .95;
const LIB = `
const float C=${C}.,R=${R}.;const vec2 cs=vec2(${cw.toFixed(6)},${ch.toFixed(6)}),WH=vec2(${W.toFixed(3)},${H.toFixed(3)});
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
uniform float uRev;
float rev(vec2 c){vec2 p=(c-vec2(C*.512,R*.56))*cs;float d=length(p*vec2(1.,.82)),n=h21(floor(c/8.)+3.)*.55+h21(floor(c/4.)+9.)*.35;return uRev-d*.62-n*.55;}   // seconds since the reveal reached this cell`;
const VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export async function createHero(renderer, { ui: text, bend: bendUv, face = 'photo' } = {}) {
  const head = await (face === 'photo' ? createFace : createHead)(renderer, { w: C * 4, h: R * 4, aspect: W / H });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
  const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, type: THREE.HalfFloatType }, RT = (w, h) => new THREE.WebGLRenderTarget(w, h, o);
  let mA = RT(C, R), mB = RT(C, R); const m2 = RT(C / 2, R / 2), m4 = RT(C / 4, R / 4), m8 = RT(C / 8, R / 8);
  let pA = RT(C, R), pB = RT(C, R), vA = RT(C, R), vB = RT(C, R);
  const uRev = { value: 0 }, uTime = { value: 0 }, src = { value: head.rt.texture }, tP = { value: null }, tV = { value: null }, tM = { value: null };
  const M = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: VS, fragmentShader: 'precision highp float;varying vec2 vUv;' + fragmentShader });

  // who is standing where: r = near the silhouette (lingers a little), g = face, b = nearness
  const mask = M({ src, old: tM, uRev, dt: { value: 0 } }, `uniform sampler2D src,old;uniform float dt;${LIB}
    float at(ivec2 q){q=clamp(q,ivec2(0),ivec2(${C - 1},${R - 1}));return texelFetch(src,q*4+2,0).a*step(0.,rev(vec2(q)+.5));}
    void main(){ivec2 id=ivec2(gl_FragCoord.xy);float a=0.,s=at(id);for(int y=-1;y<=1;y++)for(int x=-3;x<=3;x++)a=max(a,at(id+ivec2(x,y)));
      gl_FragColor=vec4(max(step(.01,a),texelFetch(old,id,0).r-dt*2.6),step(.01,s),s,1.);}`);
  const grow = M({ t: { value: null } }, `uniform sampler2D t;void main(){ivec2 q=ivec2(gl_FragCoord.xy)*2;gl_FragColor=max(max(texelFetch(t,q,0),texelFetch(t,q+ivec2(1,0),0)),max(texelFetch(t,q+ivec2(0,1),0),texelFetch(t,q+ivec2(1,1),0)));}`);
  // pillar physics: offset of the tip and its speed
  const simU = { tP, tV, uRev, t: uTime, dt: { value: 0 }, m0: { value: new THREE.Vector2() }, m1: { value: new THREE.Vector2() }, mv: { value: new THREE.Vector2() } };
  const simF = out => `uniform sampler2D tP,tV;uniform float dt,t;uniform vec2 m0,m1,mv;${LIB}
    void main(){ivec2 id=ivec2(gl_FragCoord.xy);vec2 g=vec2(id);vec3 P=texelFetch(tP,id,0).xyz,V=texelFetch(tV,id,0).xyz;vec2 c=(g+.5)*cs-WH*.5;
      float r1=h21(g*.731+3.1),r2=h21(g*1.37+8.7),r3=h21(g*2.11+1.3);
      vec2 ab=m1-m0;float k=clamp(dot(c-m0,ab)/max(dot(ab,ab),1e-6),0.,1.);vec2 d=c-(m0+ab*k);float r=length(d)+1e-4;vec2 n=d/r;
      float sp=min(length(mv),13.),RR=.66*(.82+.36*vn(c*1.7+t*.6)),f=exp(-r*r/(RR*RR))*sp;vec2 dir=mv/max(length(mv),1e-4);float side=sign(dir.x*n.y-dir.y*n.x);
      vec3 A=f*vec3(n*1.15+dir*.55+vec2(-n.y,n.x)*side*.55,.10+.55*r2)*mix(.65,1.45,r1)*1.95;
      float L=length(P);A.xy+=(vec2(vn(c*3.+t*.5),vn(c*3.+17.-t*.4))-.5)*L*9.*smoothstep(.15,.7,L);
      A-=(P*mix(6.5,14.,r3)+P/max(L,.02)*.20);
      V=(V+A*dt)*exp(-2.7*dt);float q=length(V);if(q>7.)V*=7./q;P+=V*dt;L=length(P);if(L>1.5)P*=1.5/L;
      if(L<.004&&q<.03){P=vec3(0.);V=vec3(0.);}
      gl_FragColor=vec4(${out},1.);}`;
  const simP = M(simU, simF('P')), simV = M(simU, simF('V'));

  /* ---------- the wall ---------- */
  const group = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', box.attributes.position); g.setAttribute('normal', box.attributes.normal); g.setAttribute('uv', box.attributes.uv);
  g.setIndex(Array.from(box.index.array).filter((_, i) => i < 24 || i >= 30 ? i < 30 : true)); g.instanceCount = C * R;   // no back side
  const uTint = { value: 1 }, uLight = { value: 1 };
  const wall = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { src, tP, tM, t2: { value: m2.texture }, t4: { value: m4.texture }, t8: { value: m8.texture }, uRev, uTime, uTint, uLight },
    vertexShader: `precision highp float;uniform highp sampler2D src,tP,tM,t2,t4,t8;uniform float uTime;varying vec2 vQ,vS;varying vec3 vN,vC;varying float vFace,vFront,vH,vG,vW,vZ;${LIB}
    vec3 rot(vec3 v,vec3 a,float t){return v*cos(t)+cross(a,v)*sin(t)+a*dot(a,v)*(1.-cos(t));}
    void main(){ivec2 id=ivec2(gl_InstanceID%${C},gl_InstanceID/${C}),b8=id/8,b4=id/4,b2=id/2;
      float a8=rev(vec2(b8*8)+4.),a4=rev(vec2(b4*4)+2.),a2=rev(vec2(b2*2)+1.);ivec2 org=id;float s=1.;
      if(texelFetch(t8,b8,0).r<.5||(a8>0.&&a8<.26)){org=b8*8;s=8.;}
      else if(texelFetch(t4,b4,0).r<.5||(a4>0.&&a4<.52)){org=b4*4;s=4.;}
      else if(texelFetch(t2,b2,0).r<.5||(a2>0.&&a2<.80)){org=b2*2;s=2.;}
      if(org!=id){gl_Position=vec4(2.,2.,2.,1.);return;}
      ivec2 mid=id+int(s*.5);vec2 ctr=(vec2(id)+s*.5)*cs-WH*.5,sz=cs*s,uvc=(vec2(id)+s*.5)/vec2(C,R);
      vec4 mk=s>1.5?texelFetch(tM,mid,0):texelFetch(tM,id,0);float face=mk.g,age=rev(vec2(id)+s*.5);
      vec3 P=texelFetch(tP,mid,0).xyz*(face>.5?1.:.42/s);
      float r1=h21(vec2(id)*.917),r2=fract(r1*7.31),r3=fract(r1*13.7);
      float pop=exp(-max(age,0.)*3.4)*step(0.,age);
      float zf=face>.5?.07+(r1-.5)*.075+mk.b*${RELIEF.toFixed(2)}+pop*(.25+.7*r2):.012+pop*(.10+.30*r1)*step(2.,s);
      float L2=length(P.xy),free=face*step(.80,r3)*smoothstep(.12,.55,length(P)),len=max(zf,.02),lift=face*smoothstep(.0,.22,length(P))*max(len-.30,0.);
      len-=lift;vec3 ax=normalize(vec3(P.xy,.42));float k=1./(1.+ax.z);
      mat3 m=mat3(1.-ax.x*ax.x*k,-ax.x*ax.y*k,-ax.x,-ax.x*ax.y*k,1.-ax.y*ax.y*k,-ax.y,ax);
      float zq=position.z+.5;vZ=zq;vec3 l=vec3(position.xy*sz*(face>.5?mix(mix(1.08,.80,zq),.80,smoothstep(0.,.25,L2)):1.),zq*len),n=normal,base=vec3(ctr+P.xy*.50*face,lift+P.z*.45*face);
      if(free>0.){                                                                     // a few let go completely and tumble as little cubes
        float cl=mix(len,sz.x*1.3,smoothstep(0.,.18,free));l.z=(position.z+.5)*cl+(len-cl);vec3 pv=vec3(0.,0.,len-cl*.5),rx=normalize(vec3(r1-.5,r2-.5,.35-r1*.5)+.001);float an=free*length(P)*(5.+9.*r2)*(r1>.5?1.:-1.);
        l=rot(l-pv,rx,an)*(1.+.5*free)+pv;n=rot(n,rx,an);base+=vec3(P.xy,.55+P.z*1.4+.7*r2)*free*vec3(1.05,1.05,length(P)*1.1);}
      vec3 p=base+m*l;p.z-=${BULGE}*dot(p.xy,p.xy);
      vN=normalize(m*n);vFront=step(.5,normal.z);vQ=uv;vS=sz;vFace=face;vH=smoothstep(.03,.55,length(P));vG=pop;vW=s;
      vC=textureLod(src,uvc,s>1.5?log2(s)+2.:1.2).rgb;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `precision highp float;uniform float uTime,uTint,uLight;varying vec2 vQ,vS;varying vec3 vN,vC;varying float vFace,vFront,vH,vG,vW,vZ;
    void main(){vec3 n=normalize(vN),cyan=vec3(.16,.86,.90);vec2 e=min(vQ,1.-vQ)/max(fwidth(vQ),1e-5);vec3 c;   // e = pixels to the edge
      if(vFace>.5){
        float l=dot(vC,vec3(.3,.6,.1));vec3 s=mix(vec3(l),vC,.20)*mix(vec3(.50,.94,1.02),vec3(1.0,1.,.92),smoothstep(.03,.62,l))+vec3(.0006,.0014,.0016)+max(vC.b-vC.r*1.02,0.)*vec3(.05,.30,1.)*1.5;   // cold shadows, bone highlights
        float li=(.26+1.05*max(dot(n,normalize(vec3(.86,.22,.42))),0.))/.70;
        c=s*li*mix(.10+.75*vZ*vZ,1.,vFront);
        if(vFront>.5)c*=(.55+.45*smoothstep(.2,1.8,min(e.x,e.y)))*1.12;
        float a=pow(max(dot(n,normalize(vec3(-.80,-.18,.50))),0.),3.),b=pow(max(dot(n,normalize(vec3(.70,.50,.46))),0.),4.),q=vH*(.07+1.0*sqrt(l))*mix(.35+.65*vZ,1.,vFront);
        c+=q*(a*vec3(.10,.72,.86)*1.5+b*vec3(1.05,.34,.10)*1.25);
        c+=cyan*(vG*vG*2.4+vG*.22);
      }else{
        float x=1.-smoothstep(.35,1.35,e.x),y=1.-smoothstep(.25,1.10,e.y),big=smoothstep(1.,8.,vW);
        vec3 ln=mix(vec3(.155,.165,.158),cyan*.62,uTint);
        c=vec3(.0006,.0009,.0010)+ln*max(x,y*.72)*(.72+.28*big);
        c+=ln*.085*exp(-e.x*.16)*big;                                                    // soft bevel next to the uprights
        c=mix(c,cyan*(.10+.9*max(x,y)),vG*.75)*(vFront>.5?1.:.8);
        c+=vH*(max(-n.x,0.)*vec3(.05,.34,.40)+max(n.x,0.)*vec3(.42,.15,.05));
      }
      gl_FragColor=vec4(c*uLight,1.);}` }));
  wall.frustumCulled = false; group.add(wall);

  // what you see through the hole: the same grid, further back
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H, 48, 24), new THREE.ShaderMaterial({ uniforms: { uRev, uTint, uLight }, vertexShader: `varying vec2 vG;void main(){vec3 p=position;vG=uv*vec2(${C}.,${R}.);p.z-=.03+${BULGE}*dot(p.xy,p.xy);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `precision highp float;varying vec2 vG;uniform float uTint,uLight;${LIB}
    void main(){float s=8.;if(h21(floor(vG/8.)+2.)>.25){s=4.;if(h21(floor(vG/4.)+5.)>.35){s=2.;}}vec2 q=vG/s,f=fract(q),e=min(f,1.-f)/fwidth(vG)*s;float x=1.-smoothstep(.3,1.2,min(e.x,e.y));
      gl_FragColor=vec4((vec3(.0004,.0006,.0007)+mix(vec3(.105,.125,.120),vec3(.1,.5,.55),uTint)*x*.8)*uLight,1.);}` })); group.add(back);
  // the screen has a body and a shadow once you see it from outside
  const rim = new THREE.Mesh(new THREE.BoxGeometry(W + .10, H + .10, .16, 40, 20, 1), new THREE.MeshBasicMaterial({ color: 0x030404 })); { const a = rim.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, a.getZ(i) - .15 - BULGE * (x * x + y * y)); } } group.add(rim);

  /* ---------- text, drawn on a canvas so it goes through the same screen ---------- */
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), uiTex = new THREE.CanvasTexture(cv); uiTex.minFilter = THREE.LinearFilter; uiTex.generateMipmaps = false; uiTex.premultiplyAlpha = true;
  let sw = 1, sh = 1, dpr = 1, drawn = -1; const edge = (x, y) => bendUv ? bendUv({ x, y: 1 - y }).x : x;
  function draw(p) {                                    // p = 0..1, types itself in
    if (p === drawn || !text) return; drawn = p; const u = dpr, w = sw, h = sh, tall = w < h * .95, s = Math.max(.82, Math.min(1.25, w / 1519)), mg = tall ? 20 : 40 * s, m = edge(mg / w, tall ? .8 : .5) * w; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.scale(u, u); x.textBaseline = 'alphabetic';
    const GL = '#/<>+=*%&', scr = (t, q, sd) => { let r = ''; for (let i = 0; i < t.length; i++) { const a = q * (t.length + 7) - i; r += a > 7 ? t[i] : a > 0 ? (t[i] === ' ' ? ' ' : GL[(i * 7 + sd + Math.floor(a * 3)) % GL.length]) : ' '; } return r; };
    let f1 = (tall ? 34 : 38) * s; { x.font = `700 ${f1}px "Ace Display",Arial,sans-serif`; const b = Math.max(...text.name.map(t => x.measureText(t).width)), room = tall ? w - m * 2 : w * .5 - h * .33 - m; if (b > room) f1 *= Math.max(room / b, .58); }
    if (tall) { const q = x.createLinearGradient(0, h * .68, 0, h * .86); q.addColorStop(0, 'rgba(3,4,5,0)'); q.addColorStop(1, 'rgba(3,4,5,.86)'); x.globalAlpha = p; x.fillStyle = q; x.fillRect(0, h * .68, w, h * .32); x.globalAlpha = 1; }
    const y0 = tall ? h * .80 : h * .5 + 14 * s; x.fillStyle = '#efe5d2'; x.font = `700 ${f1}px "Ace Display",Arial,sans-serif`; try { x.fontStretch = 'expanded'; } catch (e) { }
    const big = Math.max(...text.name.map(t => x.measureText(t).width)); text.name.forEach((t, i) => x.fillText(p >= 1 ? t : scr(t, Math.min(1, p * 1.5), 3 + i), m, y0 + (i - (text.name.length - 1)) * f1 * .92));
    const f2 = 14.5 * s; x.font = `800 ${f2}px Doto,monospace`; x.fillStyle = '#d8cdb8'; const y1 = y0 + f2 * 1.45; x.fillText(scr(text.sub[0], Math.min(1, p * 1.5), 1), m, y1); x.fillText(scr(text.sub[1], Math.min(1, p * 1.5), 5), m + big - x.measureText(text.sub[1]).width, y1);
    const bw = tall ? w - m * 2 : 250 * s, bx = tall ? m : w - m - bw, f3 = 15 * s, lh = f3 * 1.12; x.font = `800 ${f3}px Doto,monospace`; x.fillStyle = '#e6dbc6';
    const words = text.body.toUpperCase().split(' '), rows = []; let cur = []; for (const q of words) { if (x.measureText([...cur, q].join(' ')).width > bw && cur.length) { rows.push(cur); cur = []; } cur.push(q); } rows.push(cur);
    const by = tall ? y1 + f3 * 2.0 : h * .5 - (rows.length - 1) * lh * .5 + f3 * .3; rows.forEach((r, i) => { const last = i === rows.length - 1, sum = r.reduce((a, b) => a + x.measureText(b).width, 0), gap = last || r.length < 2 ? x.measureText(' ').width : (bw - sum) / (r.length - 1); let px = bx; r.forEach((q, j) => { x.fillText(scr(q, Math.min(1, Math.max(0, p * 2 - .5 - i * .08)), i * 5 + j), px, by + i * lh); px += x.measureText(q).width + gap; }); });
    if (head.room) { const vw = Math.min(H * .885 * w / h, W * .875), at = p => (p / w - .5) * vw; head.room(tall ? -9 : at(m + big) - .05, tall ? 9 : at(bx) - .12); }
    uiTex.needsUpdate = true;
  }
  await Promise.all(['700 40px "Ace Display"', '800 15px Doto'].map(f => document.fonts.load(f, 'ACE©2026').catch(() => { })));

  /* ---------- per frame ---------- */
  const pass = (mat, t) => { quad.material = mat; renderer.setRenderTarget(t); renderer.render(qs, cam); }, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const t of [mA, mB, pA, pB, vA, vB]) { renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); }
  const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  const ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), nd = new THREE.Vector2(), O = new THREE.Vector3(), D = new THREE.Vector3(), cur = new THREE.Vector2(99, 99), prev = new THREE.Vector2(99, 99), vel = new THREE.Vector2(), tmp = new THREE.Vector2();
  let age = calm ? 9 : 0, yaw = -1.25, pitch = 0, mx = 0, my = 0, first = true;

  return {
    group, head, uiTex, W, H, get age() { return age; }, replay() { age = 0; yaw = -1.25; drawn = -1; }, skip() { age = 9; yaw = 0; },
    resize(w, h, d) { sw = w; sh = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); uiTex.dispose(); drawn = -1; draw(ss(.8, 2.0, age)); },
    // mouse: -1..1, bend: undoes the fisheye, k: 0 = in front of the wall, 1 = left for the work room
    update({ t, dt, mouse, camera, bend, k }) {
      dt = Math.min(dt, .033); age += dt; uTime.value = t; uRev.value = age * 2.3 - .15; uTint.value = 1 - ss(.9, 2.6, age); draw(ss(.8, 2.0, age));
      // he looks around by himself, and towards the mouse
      const e = 1 - Math.exp(-dt * 2.4), act = mouse.active ? 1 : 0; mx += (mouse.x * act - mx) * e; my += (mouse.y * act - my) * e;
      const idle = calm ? 0 : Math.sin(t * .42) * .06 + Math.sin(t * .23 + 1.3) * .09 + .05, inn = ss(.25, 1.9, age), ty = (idle + mx * .34) * inn + (1 - inn) * -1.25; yaw += (ty - yaw) * (1 - Math.exp(-dt * 7)); pitch = (-my * .17 + (calm ? 0 : Math.sin(t * .31 + .6) * .035)) * inn;
      head.render({ yaw, pitch, roll: -yaw * .05, gx: mx * .9, gy: my * .7, t, age });
      tM.value = mA.texture; mask.uniforms.dt.value = dt; pass(mask, mB); [mA, mB] = [mB, mA]; tM.value = mA.texture; grow.uniforms.t.value = mA.texture; pass(grow, m2); grow.uniforms.t.value = m2.texture; pass(grow, m4); grow.uniforms.t.value = m4.texture; pass(grow, m8);
      // mouse on the wall
      if (mouse.active && !calm) {
        tmp.set(mouse.x * .5 + .5, mouse.y * .5 + .5); if (bend) bend(tmp); nd.set(tmp.x * 2 - 1, tmp.y * 2 - 1); ray.setFromCamera(nd, camera); inv.copy(group.matrixWorld).invert(); O.copy(ray.ray.origin).applyMatrix4(inv); D.copy(ray.ray.direction).transformDirection(inv);
        let z = .45, px = 0, py = 0; for (let i = 0; i < 3; i++) { const q = (z - O.z) / D.z; px = O.x + D.x * q; py = O.y + D.y * q; z = .45 - BULGE * (px * px + py * py); }
        prev.copy(cur); cur.set(px, py); if (first || prev.distanceTo(cur) > 5) { prev.copy(cur); first = false; }
        const s = simU; tmp.subVectors(cur, prev).divideScalar(Math.max(dt, .004)); vel.lerp(tmp, .6); if (prev.distanceTo(cur) < 1e-4) vel.set(0, 0); s.m0.value.copy(prev); s.m1.value.copy(cur); s.mv.value.copy(vel).multiplyScalar(ss(.7, 1.6, age));
      } else simU.mv.value.set(0, 0);
      simU.dt.value = dt; tP.value = pA.texture; tV.value = vA.texture; pass(simP, pB); pass(simV, vB); [pA, pB] = [pB, pA]; [vA, vB] = [vB, vA]; tP.value = pA.texture; tV.value = vA.texture;
    },
  };
}
