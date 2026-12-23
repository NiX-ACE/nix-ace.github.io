// Cursor effect for the whole site: the picture is cut into small blocks. The mouse knocks them loose,
// they swirl away, then every block springs back to its own place. Where nothing moves the image is untouched.
// const fx = createShatter(renderer); fx.resize(W,H); fx.update(mouse, dt, mapUv); tex = fx.apply(tex);
import * as THREE from 'three';

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const DEPTH = `
uniform highp sampler2D dep;uniform float useD,cn,cf;
float distAt(vec2 u){float z=texture2D(dep,u).r;return cn*cf/(cf-z*(cf-cn));}
float nearK(vec2 u){return useD>.5?clamp(5.5/distAt(u),.30,1.9):1.;}   // 1.9 = right in front of you, .3 = far down the alley`;
const VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export function createShatter(renderer, { cell = 9, radius = .105 } = {}) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false; scene.add(quad);
  const opt = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
  let A = new THREE.WebGLRenderTarget(2, 2, opt), B = new THREE.WebGLRenderTarget(2, 2, opt);
  const out = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const grid = { value: new THREE.Vector2(1, 1) }, px = { value: new THREE.Vector2(1, 1) }, as = { value: 1 }, st = { value: null };
  const dep = { value: null }, useD = { value: 0 }, cn = { value: .1 }, cf = { value: 100 }, inv = { value: new THREE.Matrix4() }, pvp = { value: new THREE.Matrix4() }, par = { value: new THREE.Vector2() };

  const sim = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { s: st, px, as, m0: { value: new THREE.Vector2() }, m1: { value: new THREE.Vector2() }, mv: { value: new THREE.Vector2() }, dt: { value: 0 }, t: { value: 0 }, R: { value: radius }, guard: { value: new THREE.Vector4(0, 0, -9, -9) }, amp: { value: 1 }, spring: { value: 1 }, dep, useD, cn, cf, inv, pvp }, vertexShader: VS,
    fragmentShader: `precision highp float;uniform sampler2D s;uniform vec2 px,m0,m1,mv;uniform float as,dt,t,R,amp,spring;uniform vec4 guard;uniform mat4 inv,pvp;varying vec2 vUv;${NOISE}${DEPTH}
    void main(){
      vec4 q=texture2D(s,vUv);vec2 id=floor(gl_FragCoord.xy),hu=min(gl_FragCoord.xy*px,.999),hm=hu;hm.x*=as;
      float nf=nearK(hu);
      if(useD>.5&&dot(q.xy,q.xy)>1e-6){                          // loose pieces travel with the scene while the camera moves
        vec4 w=inv*vec4(hu*2.-1.,texture2D(dep,hu).r*2.-1.,1.);w=pvp*vec4(w.xyz/w.w,1.);vec2 fl=(hu-(w.xy/w.w*.5+.5))*vec2(as,1.);
        q.xy+=clamp(fl,-.02,.02)*smoothstep(.018,.075,length(q.xy))*.75;}
      vec2 p=hm+q.xy;
      float r1=h21(id*.731+3.1),r2=h21(id*1.37+8.7);
      vec2 ab=m1-m0;float u=clamp(dot(p-m0,ab)/max(dot(ab,ab),1e-6),0.,1.);vec2 d=p-(m0+ab*u);float r=length(d)+1e-5;vec2 n=d/r;
      float sp=length(mv),RR=R*(.75+.5*vn(p*9.+t))*(.62+.42*nf);float f=exp(-r*r/(RR*RR))*min(sp,2.6)*mix(.30,1.,smoothstep(.05,.55,r/RR))*(.22+.72*nf);   // calm right under the pointer, strongest in a ring around it
      vec2 gd=max(abs(hm-guard.xy)-guard.zw,0.);f*=smoothstep(0.,.035,length(gd));   // links stay put
      vec2 dir=mv/max(sp,1e-4);float side=sign(dir.x*n.y-dir.y*n.x);
      vec2 a=f*(dir*1.15+n*mix(-.15,.75,r2)+vec2(-n.y,n.x)*side*.95)*mix(.10,1.9,r1*r1)*5.2*amp;
      float L=length(q.xy);float an=vn(p*6.5+vec2(t*.35,-t*.2))*12.566;
      a+=vec2(cos(an),sin(an))*L*mix(1.,3.6,r2)*smoothstep(.04,.16,L);
      a-=(q.xy*mix(5.5,11.,r2)+q.xy/max(L,.004)*.075)*spring;
      q.zw=(q.zw+a*dt)*exp(-2.1*dt);float V=length(q.zw);if(V>1.8)q.zw*=1.8/V;
      q.xy+=q.zw*dt;L=length(q.xy);if(L>.42)q.xy*=.42/L;
      if(L<.0009&&V<.004)q=vec4(0.);
      gl_FragColor=q;}` });
  const base = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { src: { value: null }, s: st, px, grid, hole: { value: 0 } }, vertexShader: VS,
    fragmentShader: `precision highp float;uniform sampler2D src,s;uniform vec2 px,grid;uniform float hole;varying vec2 vUv;void main(){
      float L=length(texture2D(s,(floor(vUv/px)+.5)/grid).xy);vec3 c=texture2D(src,vUv).rgb;gl_FragColor=vec4(mix(c,mix(min(c*.10,vec3(.0055)),c*.42,hole),smoothstep(.005,.040,L)),1.);}` });
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.BoxGeometry(1, 1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('normal', q.attributes.normal);
  const tiles = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, side: THREE.FrontSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { src: base.uniforms.src, s: st, px, grid, as, dep, useD, cn, cf, par },
    vertexShader: `precision highp float;uniform highp sampler2D s;uniform vec2 px,grid,par;uniform float as;varying vec2 vUv;varying float vE,vK,vL;${NOISE}${DEPTH}
    vec3 rot(vec3 v,vec3 a,float t){return v*cos(t)+cross(a,v)*sin(t)+a*dot(a,v)*(1.-cos(t));}
    void main(){int w=int(grid.x);ivec2 c=ivec2(gl_InstanceID%w,gl_InstanceID/w);vec4 q=texelFetch(s,c,0);float L=length(q.xy);
      if(L<.0009){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec2 hm=(vec2(c)+.5)*px;float nf=nearK(min(hm,.999)),sp=length(q.zw),k=smoothstep(0.,.035,L),r=h21(vec2(c)*.917),r2=fract(r*7.31),r3=fract(r*13.7);
      vec3 l=position;l.z-=.5;                                                       // front face is the picture itself
      l*=vec3(px.x*as,px.y,px.y)*mix(1.03,mix(.60,1.12,r)*(.72+.38*nf),k);
      vec3 ax=normalize(vec3(r2-.5,r3-.5,(r-.5)*.7)+.001);float an=k*L*(9.+13.*r)*(r2>.5?1.:-1.);l=rot(l,ax,an);vec3 n=rot(normal,ax,an);
      float zz=k*L*(.25+1.9*r3*r3)*1.7*nf;                                            // pieces come out toward you
      vec2 mid=vec2(as*.5,.5),p=vec2(hm.x*as,hm.y)+q.xy;p=mid+(p-mid)*(1.+zz*.60)-par*zz*.55;
      p+=l.xy*(1.+zz*1.9)*(1.+l.z*2.);
      gl_Position=vec4(p.x/as*2.-1.,p.y*2.-1.,0.,1.);
      vUv=hm+position.xy*px*.98;vE=min(sp,1.2);vK=k;vL=mix(1.,.20+1.05*max(dot(n,normalize(vec3(-.35,.62,.70))),0.),k);}`,
    fragmentShader: `precision highp float;uniform sampler2D src;varying vec2 vUv;varying float vE,vK,vL;void main(){
      vec3 c=texture2D(src,vUv).rgb;float l=min(max(c.r,max(c.g,c.b)),.55);
      c=c*vL*(1.+vK*.30)+l*vec3(.20,.11,.05)*vK*vE*vL;gl_FragColor=vec4(c,1.);}` }));
  tiles.frustumCulled = false; const tScene = new THREE.Scene(); tScene.add(tiles);

  const cur = new THREE.Vector2(.5, .5), prev = new THREE.Vector2(.5, .5), v = new THREE.Vector2(), tmp = new THREE.Vector2();
  let quiet = 99, first = true, time = 0, vpOk = false; const vp = new THREE.Matrix4(), last = new THREE.Matrix4();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = (sc, target, clear) => { const ac = renderer.autoClear; renderer.autoClear = clear; renderer.setRenderTarget(target); renderer.render(sc, cam); renderer.autoClear = ac; };
  const wipe = () => { for (const t of [A, B]) { renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); } };

  return {
    get active() { return quiet < 6; },
    // give it the scene depth so near things break harder than far ones; null = flat picture
    depth(tex, camera) {
      if (!tex) { useD.value = 0; dep.value = null; vpOk = false; return; }
      dep.value = tex; useD.value = 1; cn.value = camera.near; cf.value = camera.far;
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); inv.value.copy(vp).invert(); pvp.value.copy(vpOk ? last : vp); last.copy(vp); vpOk = true;
    },
    // how strong: amp = push, radius = brush size, spring = how fast it heals, hole = how much picture stays behind (0..1)
    set({ amp = 1, radius: rr = radius, spring = 1, hole = 0 } = {}) { const u = sim.uniforms; u.amp.value = amp; u.R.value = rr; u.spring.value = spring; base.uniforms.hole.value = hole; },
    // keep a box of the picture still (uv centre + half size), or null
    guard(x, y, hw, hh) { const g = sim.uniforms.guard.value; if (x == null) g.set(0, 0, -9, -9); else g.set(x * as.value, y, hw * as.value, hh); },
    resize(W, H) {
      const c = Math.max(5, Math.round(cell * H / Math.max(innerHeight, 1))), cols = Math.ceil(W / c), rows = Math.ceil(H / c);
      grid.value.set(cols, rows); px.value.set(c / W, c / H); as.value = W / H;
      A.setSize(cols, rows); B.setSize(cols, rows); out.setSize(W, H); g.instanceCount = cols * rows; wipe(); quiet = 99;
    },
    // mouse in -1..1, map: screen uv -> uv of the undistorted picture (undoes the fisheye)
    update(mouse, dt, map) {
      if (calm || !mouse.active) return; dt = Math.min(dt, .033); time += dt;
      tmp.set(mouse.x * .5 + .5, mouse.y * .5 + .5); if (map) map(tmp); tmp.x *= as.value;
      if (first) { cur.copy(tmp); first = false; }
      prev.copy(cur); cur.copy(tmp); v.set(cur.x - prev.x, cur.y - prev.y); if (v.length() > .9) { prev.copy(cur); v.set(0, 0); }
      const moved = v.length() > .0006; v.divideScalar(Math.max(dt, .004));
      if (moved) { if (quiet >= 6) wipe(); quiet = 0; } else quiet += dt; if (quiet >= 6) return;
      const u = sim.uniforms; u.m0.value.copy(prev); u.m1.value.copy(cur); u.mv.value.lerp(v, .6); if (!moved) u.mv.value.set(0, 0); u.dt.value = dt; u.t.value = time; par.value.lerp(tmp.set(cur.x - as.value * .5, cur.y - .5), .12);
      st.value = A.texture; quad.material = sim; draw(scene, B, false); [A, B] = [B, A]; st.value = A.texture;
    },
    apply(tex) { if (quiet >= 6) return tex; base.uniforms.src.value = tex; quad.material = base; draw(scene, out, false); draw(tScene, out, false); return out.texture; },
  };
}
