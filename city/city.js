// Two cities hanging face to face, closing in on each other while you scroll; night falls, the view rolls over until one city is the ground and the other the sky. Left: old brick and plaster houses. Right: concrete and tiles.
// Geometry, bounced light and pictures come from blender/city.py + assets/tools/pack_city.py (kits and textures: Poly Haven, CC0)
import * as THREE from 'three';
import { mixed, file } from '../media.js';

const T = 36, LAYERS = 18, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };

async function loadCity(url) {                          // gzip -> planar arrays -> geometry
  const r = await Promise.all([].concat(url).map(u => fetch(u))); for (const x of r) if (!x.ok) throw new Error(x.url + ' ' + x.status);      // one file, or a list of its parts
  const b = await new Response(new Blob(await Promise.all(r.map(x => x.arrayBuffer()))).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), hl = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl)).trim()), base = 4 + hl;
  return H.parts.map(p => {
    const n = p.v; let o = base + p.o; const take = (A, len) => { const s = b.slice(o, o + len * A.BYTES_PER_ELEMENT); o += len * A.BYTES_PER_ELEMENT; return new A(s); };
    const q = take(Uint16Array, n * 5), nn = take(Int8Array, n * 3), u = take(Uint8Array, n * 13), d = take(Int32Array, p.i), I = new Uint32Array(p.i); let a = 0; for (let i = 0; i < p.i; i++) I[i] = a += d[i];
    const P = new Uint16Array(n * 4), U = new Uint16Array(n * 2), N = new Int8Array(n * 4), L = new Uint8Array(n * 4), M = new Uint8Array(n * 4), C = new Uint8Array(n * 4), K = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const j = i * 4; for (let k = 0; k < 3; k++) { P[j + k] = q[k * n + i]; N[j + k] = nn[k * n + i]; L[j + k] = u[k * n + i]; C[j + k] = u[(7 + k) * n + i]; K[j + k] = u[(10 + k) * n + i]; } U[i * 2] = q[3 * n + i]; U[i * 2 + 1] = q[4 * n + i]; M[j] = u[3 * n + i]; M[j + 1] = u[4 * n + i]; L[j + 3] = u[5 * n + i]; M[j + 2] = u[6 * n + i]; }
    const g = new THREE.BufferGeometry(), at = (name, arr, s) => g.setAttribute(name, new THREE.BufferAttribute(arr, s, true)); at('position', P, 4); at('uvq', U, 2); at('nrm', N, 4); at('lm', L, 4); at('mt', M, 4); at('tint', C, 4); at('ln', K, 4); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    return { g, lo: new THREE.Vector3(...p.lo), span: new THREE.Vector3(...p.hi).sub(new THREE.Vector3(...p.lo)), uv: new THREE.Vector4(p.ulo[0], p.ulo[1], p.uhi[0] - p.ulo[0], p.uhi[1] - p.ulo[1]), lmax: H.lmax, nmax: H.nmax };
  });
}
async function stack(renderer, pre, srgb, S) {          // pictures straight into one layered texture on the card
  const rt = new THREE.WebGLArrayRenderTarget(S, S, LAYERS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace }), t = rt.texture;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  const pics = await Promise.all([...Array(LAYERS).keys()].map(i => fetch(`./city/${pre}${String(i).padStart(2, '0')}.webp`).then(r => { if (!r.ok) throw new Error(pre + i); return r.blob(); }).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(S < 1024 ? { resizeWidth: S, resizeHeight: S, resizeQuality: 'high' } : {}) }))));
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt, 0); renderer.setRenderTarget(old); const gl = renderer.getContext(), id = renderer.properties.get(t).__webglTexture;
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, id); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  pics.forEach((p, i) => { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); p.close(); }); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, null); return t;
}

const COMMON = `
  uniform float t,night,red;uniform vec3 axis;
  // the mist in the slot: a tall bright line of light, dark above and below. At night only a deep blue rest of it stays, plus the red of the alley
  vec3 mist(vec3 d,float soft){float x=d.x*d.x,y=d.y*d.y;float f=smoothstep(-.35,.75,-d.z);float core=exp(-x*mix(30.,2.2,soft)-y*mix(7.,2.4,soft)),wide=exp(-x*mix(4.5,1.4,soft)-y*mix(5.5,2.,soft));
    vec3 day=(vec3(.0030,.010,.021)+vec3(.045,.20,.37)*wide+vec3(.46,.80,.96)*core*1.05)*(.10+.90*f),dark=(vec3(.0010,.0030,.0062)+vec3(.0035,.016,.034)*wide+vec3(.006,.030,.060)*core)*(.25+.75*f);
    vec3 c=mix(day,dark,night);float q=1.-dot(d,axis);return c+red*vec3(.60,.050,.016)*(exp(-q*55.)*.50+exp(-q*7.)*.085);}`;
const VERT = `
  attribute vec2 uvq;attribute vec4 nrm,lm,ln,mt,tint;uniform vec3 lo,span;uniform vec4 uvb;uniform float lmax,nmax;varying vec3 vL,vLn,vP,vN,vW,vV,vC;varying vec2 vU;varying vec4 vM;varying float vG,vR;varying vec3 vUp;
  void main(){vec3 p=lo+position.xyz*span;vP=p;vN=nrm.xyz;vL=lm.rgb*lm.rgb*lmax;vLn=ln.rgb*ln.rgb*nmax;vG=lm.w;vM=mt*255.;vC=tint.rgb*2.;vU=uvb.xy+uvq*uvb.zw;vec4 w=instanceMatrix*vec4(p,1.);vW=w.xyz;vV=transpose(mat3(instanceMatrix))*(w.xyz-cameraPosition);vR=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*43758.5);vUp=instanceMatrix[1].xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG = `
  precision highp sampler2DArray;uniform sampler2DArray cmap,nmap;uniform sampler2D ads;uniform float flip;varying vec3 vL,vLn,vP,vN,vW,vV,vC;varying vec2 vU;varying vec4 vM;varying float vG,vR;varying vec3 vUp;${COMMON}
  float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(vec3(i,1.)),h1(vec3(i+vec2(1,0),1.)),f.x),mix(h1(vec3(i+vec2(0,1),1.)),h1(vec3(i+vec2(1,1),1.)),f.x),f.y);}
  // a small room behind every pane: walls, ceiling lamp, furniture, curtains
  vec3 room(vec3 n,out float lit){
    vec3 r=normalize(vV),in_=-n;bool side=abs(n.x)>.5;float a=max(dot(r,in_),.02),tx=side?vP.z:vP.x,rt=side?r.z:r.x;float cx=floor(tx/3.)*3.,cy=floor((vP.y-.75)/3.)*3.+.75;vec3 cell=vec3(cx,cy,side?vP.x:vP.z);float h=h1(cell+vR*7.),h2=h1(cell.zxy+3.1);
    float on=vG>.05&&h>.25?.55+.45*night:0.;if(on<.01){float q=night*.60-h1(cell.yzx+vR*3.+5.7);on=clamp(q*16.,0.,1.);if(q>0.&&q<.05)on*=step(.45,fract(sin(floor(t*17.)+h*90.)*437.));}lit=on;vec3 LL=vL*(1.-.93*night)*vec3(.74,.93,1.12)+vLn*(.35+.9*night);float D=3.1,tb=D/a,ty=((r.y>0.?cy+2.75:cy+.02)-vP.y)/(abs(r.y)<1e-4?1e-4:r.y),tt=((rt>0.?cx+2.96:cx+.04)-tx)/(abs(rt)<1e-4?1e-4:rt),k=min(tb,min(ty,tt));
    float u=(tx+rt*k-cx)/3.,v=(vP.y+r.y*k-cy)/2.75,d=a*k;vec3 wall=mix(vec3(.66,.58,.47),mix(vec3(.50,.57,.55),vec3(.72,.68,.62),step(.6,h2)),step(.4,h2)),c=wall;
    #define BX(X,Y,W,H) (smoothstep(.012,0.,abs(u-(X))-(W))*smoothstep(.012,0.,abs(v-(Y))-(H)))
    if(k==tb){c=mix(c,vec3(.20,.17,.15),BX(.30+.34*h2,.64,.13,.10));c=mix(c,mix(vec3(.36,.30,.24),vec3(.24,.30,.34),h),BX(.30+.34*h2,.64,.115,.085));   // a picture
      c=mix(c,vec3(.24,.17,.12),BX(.34,.10,.24,.17));c=mix(c,vec3(.34,.22,.17)*(.8+.4*h),BX(.34,.22,.20,.06));c=mix(c,vec3(.26,.20,.15),BX(.87,.36,.095,.37));}      // sofa, door
    else if(k==ty)c=r.y>0.?vec3(.82,.80,.76):vec3(.26,.18,.13)*(.85+.15*step(.5,fract(u*12.)));
    else{c*=.82;c=mix(c,vec3(.22,.16,.12),smoothstep(.03,0.,v-.62)*smoothstep(1.35,1.4,d)*smoothstep(2.35,2.3,d));}
    vec3 q=vec3(u*3.-1.5,v*2.75-2.2,d-1.5);float L=1./(.55+dot(q,q));vec3 hue=(vG>.05?vG>.7:fract(h2*5.3)<.80)?mix(vec3(1.,.60,.29),vec3(1.,.76,.50),h2):vec3(.70,.90,1.);hue*=1.+.75*night;
    c*=on*hue*(.34+L*1.75)*(.72+.6*h)+LL*.10;
    vec3 lc=vec3(side?0.:1.5,0.,0.);float bt=dot(vec3(cx+1.5-tx,cy+2.2-vP.y,1.5),vec3(rt,r.y,a));vec3 cp=vec3(rt,r.y,a)*bt-vec3(cx+1.5-tx,cy+2.2-vP.y,1.5);float ld=length(cp);if(bt<k)c+=on*hue*(smoothstep(.17,.13,ld)*3.6+.06/(.05+ld*ld)*.35);            // the lamp itself
    float w=fract(tx/3.),cu=.17+.26*h1(cell+9.),cl_=h2>.46?max(smoothstep(cu+.008,cu,w),smoothstep(1.-cu-.008,1.-cu,w)):0.;if(h2>.88)cl_=1.;float fold=.74+.17*sin(w*96.+2.*sin(vP.y*1.3))+.09*sin(w*210.);vec3 cc=mix(vec3(.82,.77,.66),mix(vec3(.60,.36,.27),vec3(.42,.50,.52),step(.85,fract(h2*7.))),step(.7,fract(h2*7.)));c=mix(c,cc*fold*(on*hue*.80+LL*.60),cl_*.95);return c;}
  void main(){
    int id=int(vM.y+.5);float ly=floor(vM.x+.5);vec2 uv=vec2(vU.x,1.-vU.y);vec4 tx=texture(cmap,vec3(uv,ly));if(ly==10.&&tx.a<.45)discard;vec3 nt=texture(nmap,vec3(uv,ly)).xyz;
    vec3 ng=normalize(vN),V=normalize(vV);if(dot(ng,V)>0.)ng=-ng;vec3 n=ng;float rough=clamp(nt.z*mix(.55,1.25,vM.z/255.),.12,1.);
    vec3 dp1=dFdx(vP),dp2=dFdy(vP);vec2 du1=dFdx(vU),du2=dFdy(vU);vec3 q1=cross(dp2,ng),q0=cross(ng,dp1),Tn=q1*du1.x+q0*du2.x,Bn=q1*du1.y+q0*du2.y;float im=inversesqrt(max(max(dot(Tn,Tn),dot(Bn,Bn)),1e-20));vec2 nx=(nt.xy*2.-1.)*1.15;if(id!=1&&id!=3)n=normalize(Tn*(nx.x*im)+Bn*(nx.y*im)+ng*sqrt(max(.05,1.-dot(nx,nx))));
    vec3 Ls=vec3(-.5*flip,.60,.62);float dirf=clamp((max(dot(n,Ls),0.)+.30)/(max(dot(ng,Ls),0.)+.30),.35,1.9);vec3 dl=vL*(1.-.93*night)*mix(vec3(.74,.93,1.12),vec3(.40,.80,1.45),night),nl=vLn*(.40+1.15*night),lmc=dl*mix(1.,dirf,.85)*(.80+.68*dot(vL,vec3(.3,.5,.2)))+nl,base=tx.rgb*vC;float lum=dot(vL,vec3(.3,.5,.2)),occ=clamp(lum*2.6,0.,1.);
    if(id==2){base=vC*mix(vec3(1.),tx.rgb/.25,.55);rough=clamp(vM.z/255.*.9,.2,1.);}
    // grime: darker near the ground, streaks under ledges
    float gr=vn(vec2(vP.x+vP.z,vP.y*.35)*1.7)*.6+vn(vec2(vP.x+vP.z,vP.y*.12)*6.)*.4;if(id!=1)base*=.62+.62*gr;
    mat3 toW=mat3(cross(vUp,vec3(0,0,1)),vUp,vec3(0,0,1));vec3 wn=toW*n,wv=normalize(vW-cameraPosition),rf=reflect(wv,wn);float nv=clamp(-dot(wn,wv),0.,1.);vec3 col;
    if(id==1){float lit;col=room(ng,lit);vec3 w2=normalize(wn+.012*vec3(vn(vP.xy*2.+vP.z),vn(vP.yx*2.3+vP.z),0.)-.006);float F=.05+.95*pow(1.-nv,5.);vec3 rr=reflect(wv,w2);col+=mist(rr,.35)*F*1.5*(.25+.75*occ)+(dl+nl)*.012;}
    else if(id==4){float ph=t*.12+vR*9.+floor(vP.x/9.)*3.,n0=floor(ph),fr=fract(ph);vec2 g=clamp(vU,.004,.996);float sl=step(1.-smoothstep(0.,.10,fr),fract(g.x*9.));float pi_=mod(mix(n0+3.,n0+4.,sl)*3.,16.);col=texture2D(ads,(vec2(mod(pi_,4.),3.-floor(pi_/4.))+g)/4.).rgb*(.50+.5*smoothstep(.2,1.,g.y))*(.85+.35*night)+mist(rf,.5)*.05;}
    else if(id==3)col=vC*vec3(1.,.95,.9)*(4.5+3.*night);
    else{float F=.04+.96*pow(1.-nv,5.)*(1.-rough)*(1.-rough*.5);if(ly==14.)F=max(F,.22*(1.-rough*.6));vec3 spec=mist(rf,.25+.75*rough)*F*occ*1.6;col=base*lmc*1.62+spec;}
    float dist=length(vW-cameraPosition),m=vn(vW.yz*.045+t*.05)*.5+.75;float f=1.-exp(-pow(dist*mix(.0215,.0125,night)*m,1.55));vec3 fogc=mist(wv,0.);col=mix(col,fogc,f)+fogc*.030*(1.-f)*smoothstep(4.,30.,dist);if(!(col.r+col.g+col.b<1e4))col=fogc;gl_FragColor=vec4(col,1.);}`;

export async function createCity(renderer, { projects = [] } = {}) {
  const small = Math.min(screen.width, screen.height) < 700, S = small ? 512 : 1024, [A, B, cmap, nmap] = await Promise.all([loadCity(['./city/a1.bin', './city/a2.bin']), loadCity('./city/b.bin'), stack(renderer, 'c', true, S), stack(renderer, 'n', false, S)]);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .3, 400), U = { cmap: { value: cmap }, nmap: { value: nmap }, ads: { value: null }, t: { value: 0 }, night: { value: 0 }, red: { value: 0 }, axis: { value: new THREE.Vector3(0, 0, -1) } };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, inv: { value: new THREE.Matrix4() } }, vertexShader: 'uniform mat4 inv;varying vec3 d;void main(){vec4 p=inv*vec4(position.xy,1.,1.);d=p.xyz/p.w-cameraPosition;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: `varying vec3 d;${COMMON}void main(){gl_FragColor=vec4(mist(normalize(d),0.),1.);}` })); sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
  const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 1152; const cx = cv.getContext('2d'); cx.fillStyle = '#0a0c0e'; cx.fillRect(0, 0, 2048, 1152); const atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8; U.ads.value = atlas;
  mixed(projects, 2).slice(0, 16).forEach((f, i) => { const im = new Image(); im.onload = () => { cx.drawImage(im, (i % 4) * 512 + 2, (i >> 2) * 288 + 2, 508, 284); atlas.needsUpdate = true; }; im.src = file(f); });
  const NI = 64, mk = (p, flip) => { const m = new THREE.InstancedMesh(p.g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, lo: { value: p.lo }, span: { value: p.span }, uvb: { value: p.uv }, lmax: { value: p.lmax }, nmax: { value: p.nmax }, flip: { value: flip } }, vertexShader: VERT, fragmentShader: FRAG }), NI); m.frustumCulled = false; scene.add(m); return m; };
  const sides = [{ s: -1, hi: mk(A[0], 1), lo: mk(A[1], 1), R: new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)) }, { s: 1, hi: mk(B[0], -1), lo: mk(B[1], -1), R: new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1)) }];
  const M = new THREE.Matrix4(), par = { x: 0, y: 0 }, P = new THREE.Vector3(), q = new THREE.Quaternion(), look = { G0: 24.5, G1: 19.6, travel: 74, front: 3, ahead: .5, fov: 60, tall: 74, rows: 4, near: 26, r0: .28, r1: .985, n0: .34, n1: .66, bow: 1.45 }, D = Math.PI / 180;
  return {
    scene, camera, look, U, mood: { tape: .75, vig: 1, glow: 1.0 }, gate: { x: 0, y: 0, a: 0 }, resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); },
    // k: 0..1 the whole way. open: 0..1 how far the window to the next scene is open
    render({ target, k = 0, t, dt, mouse, open = 0 }) {
      const e = 1 - Math.exp(-dt * 2.2); par.x += (mouse.x - par.x) * e; par.y += (mouse.y - par.y) * e; U.t.value = t; const fv = camera.aspect < 1 ? look.tall : look.fov; if (camera.fov !== fv) { camera.fov = fv; camera.updateProjectionMatrix(); } U.night.value = ss(look.n0, look.n1, k); U.red.value = ss(0, .30, open) * (1 - .5 * ss(.6, 1, open));
      const roll = 90 * ss(look.r0, look.r1, k), rr = roll * D, y = 6 - look.travel * (1 - Math.pow(1 - k, look.bow)), G = look.G0 + (look.G1 - look.G0) * ss(.05, .90, k), z = -2 * k - look.ahead * ss(.48, 1, k), mx = par.x * Math.cos(rr) + par.y * Math.sin(rr), my = par.y * Math.cos(rr) - par.x * Math.sin(rr);
      camera.position.set(mx * .8 + Math.sin(t * .23) * .10, y + my * .5, z); q.setFromAxisAngle(P.set(0, 0, 1), -rr); camera.rotation.set((par.y * 1.2 + (5 - 8 * k) * (1 - ss(.4, .8, k)) - 1.5 * ss(.6, 1, k)) * D, -par.x * 2.4 * D, (2.2 * (1 - k) - par.x * .5) * D, 'YXZ'); camera.quaternion.premultiply(q); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); sky.material.uniforms.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      P.set(camera.position.x * .0, camera.position.y, z - 60).project(camera); this.gate.x = P.x * .5 * camera.aspect; this.gate.y = P.y * .5; this.gate.a = rr - Math.PI / 2;
      const tan = Math.tan(camera.fov * D / 2) * 1.16 * Math.hypot(1, camera.aspect * Math.sin(rr)) , j0 = Math.max(0, Math.floor((-look.front - z) / T - .02));
      for (const c of sides) { let a = 0, b = 0; for (let j = j0; j < j0 + look.rows; j++) { const zf = -look.front - j * T, reach = Math.min((z - zf + T) * tan + 4, 130), i0 = Math.floor((y - reach) / T) - 1, i1 = Math.ceil((y + reach) / T) + 1; for (let i = i0; i <= i1; i++) { const lo = i * T; if (lo > y + reach || lo + T < y - reach) continue; M.copy(c.R).setPosition(c.s * G, c.s < 0 ? lo + T : lo, zf); if ((j === j0 || (j === j0 + 1 && z - zf < look.near)) && a < NI) c.hi.setMatrixAt(a++, M); else if (b < NI) c.lo.setMatrixAt(b++, M); } } c.hi.count = a; c.lo.count = b; c.hi.instanceMatrix.needsUpdate = c.lo.instanceMatrix.needsUpdate = true; }
      renderer.setRenderTarget(target); renderer.render(scene, camera);
    },
  };
}
