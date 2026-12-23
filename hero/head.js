// The face behind the block wall. Draws a lit head into a small picture: rgb = light, a = how near (0 = nobody there).
// Placeholder: a free head scan (see head.json). Later aCe's own face replaces this file, the wall does not care where the picture comes from.
import * as THREE from 'three';

export async function createHead(renderer, { w, h, aspect, base = './hero/' }) {
  const [bin, meta, map] = await Promise.all([fetch(base + 'head.bin').then(r => r.arrayBuffer()), fetch(base + 'head.json').then(r => r.json()), new THREE.TextureLoader().loadAsync(base + 'head.webp')]);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const N = meta.n, qp = new Uint16Array(bin, 0, N * 3), qu = new Uint16Array(bin, N * 6, N * 2), qi = new Uint16Array(bin, N * 10, meta.i), qn = new Int8Array(bin, N * 10 + meta.i * 2, N * 3);
  const P0 = new Float32Array(N * 3), N0 = new Float32Array(N * 3), bone = new Uint8Array(N), BINS = 24;
  const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (let i = 0; i < N * 3; i++) { const k = i % 3; P0[i] = meta.lo[k] + qp[i] / 65535 * (meta.hi[k] - meta.lo[k]); N0[i] = qn[i] / 127; }
  for (let i = 0; i < N; i++) bone[i] = Math.round(ss(-1.95, -.35, P0[i * 3 + 1] - P0[i * 3 + 2] * .12) * (BINS - 1));   // the neck twists, the shoulders stay

  const geo = new THREE.BufferGeometry(), aP = new THREE.BufferAttribute(new Float32Array(P0), 3), aN = new THREE.BufferAttribute(new Float32Array(N0), 3);
  geo.setAttribute('position', aP); geo.setAttribute('normal', aN); geo.setAttribute('uv', new THREE.BufferAttribute(qu, 2, true)); geo.setAttribute('opos', new THREE.BufferAttribute(P0, 3)); geo.setIndex(new THREE.BufferAttribute(qi, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9);

  const depthOut = s => { s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vZ;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvZ=(modelMatrix*vec4(transformed,1.)).z;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vZ;\nvoid main() {').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=clamp(.08+(vZ+1.9)/4.4*.92,.05,1.);'); };
  const skin = new THREE.MeshStandardMaterial({ map, roughness: .60, metalness: 0 });
  const gaze = { value: new THREE.Vector2() };
  skin.onBeforeCompile = s => { depthOut(s); s.uniforms.gaze = gaze;
    s.vertexShader = s.vertexShader.replace('varying float vZ;', 'varying float vZ;attribute vec3 opos;varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=opos;');
    s.fragmentShader = s.fragmentShader.replace('varying float vZ;', `varying float vZ;varying vec3 vO;uniform vec2 gaze;
      float hh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973)*37.);p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb=pow(diffuseColor.rgb,vec3(1.12));
      float n=vn3(vO*3.)*.5+vn3(vO*9.)*.3;
      float line=3.02-.12*vO.x*vO.x-1.25*smoothstep(1.35,-.10,vO.z)-1.7*smoothstep(-.3,-1.5,vO.z);          // hairline: high in front, down behind the ears
      float hair=smoothstep(-.10,.16,vO.y-line+(n-.4)*.22);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0085,.0078,.0080)*(.4+1.2*n),hair*.94);
      float beard=smoothstep(.62,.05,vO.y-.10*abs(vO.x))*smoothstep(-1.1,-.5,vO.y)*smoothstep(.2,1.1,vO.z);diffuseColor.rgb*=1.-.34*beard*(.5+n);
      // the scan has closed eyes, so open ones are painted on the lids
      vec2 ey=vec2(abs(vO.x)-.665,vO.y-1.735);float up=.175*(1.-pow(abs(ey.x)/.33,2.)),lo=-.100*(1.-pow(abs(ey.x)/.33,2.));
      float open=smoothstep(-.012,.014,min(up-ey.y,ey.y-lo))*step(0.,vO.z);
      vec2 ir=vec2(vO.x-sign(vO.x)*.665-gaze.x*.13,ey.y-.030-gaze.y*.06);float ri=length(ir);
      vec3 eye=mix(mix(vec3(.004),vec3(.060,.036,.020),smoothstep(.045,.060,ri)),vec3(.62,.60,.57),smoothstep(.115,.135,ri))*(.55+.45*smoothstep(up,up-.10,ey.y));
      eye+=vec3(1.3)*smoothstep(.052,.030,length(ir-vec2(.055,.050)));
      float lash=smoothstep(.045,.0,abs(ey.y-up-.004))*step(abs(ey.x),.34)*step(0.,vO.z);
      diffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(.012),lash*.85),eye,open);
      float shirt=smoothstep(.05,-.05,vO.y+1.62+.30*smoothstep(-.4,.6,vO.z)-.10*vO.x*vO.x);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0060,.0068,.0078),shirt);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,max(hair,shirt));'); };
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(geo, skin); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);

  // hard light from the right, a breath of teal from the left, a blue edge from behind
  const key = new THREE.SpotLight(0xf4f1e6, 5.2, 0, .42, .5, 0); key.position.set(12.6, 1.9, 6.6); key.target.position.set(0, .4, 0); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 6; key.shadow.camera.far = 28; key.shadow.bias = -.0006; key.shadow.normalBias = .045; key.shadow.radius = 3;
  const fill = new THREE.DirectionalLight(0x4f9aa0, .16); fill.position.set(-7, 1.5, 8);
  const rim = new THREE.DirectionalLight(0x3f86ff, 1.5); rim.position.set(9, 2, -7);
  scene.add(key, key.target, fill, rim, new THREE.AmbientLight(0x35525a, .10));

  const cam = new THREE.PerspectiveCamera(17.9, aspect, 5, 60); cam.position.set(-.16, 1.02, 27.6); cam.lookAt(-.16, 1.02, 0);
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
  const M = Array.from({ length: BINS }, () => new Float32Array(9)), e = new THREE.Euler(), m4 = new THREE.Matrix4(), piv = [0, -.9, -.45];

  function pose(yaw, pitch, roll) {
    for (let b = 0; b < BINS; b++) { const k = b / (BINS - 1); m4.makeRotationFromEuler(e.set(pitch * k * k, yaw * k, roll * k * k, 'YXZ')); const q = m4.elements, a = M[b]; a[0] = q[0]; a[1] = q[4]; a[2] = q[8]; a[3] = q[1]; a[4] = q[5]; a[5] = q[9]; a[6] = q[2]; a[7] = q[6]; a[8] = q[10]; }
    const p = aP.array, n = aN.array;
    for (let i = 0; i < N; i++) { const a = M[bone[i]], j = i * 3, x = P0[j] - piv[0], y = P0[j + 1] - piv[1], z = P0[j + 2] - piv[2], u = N0[j], q = N0[j + 1], r = N0[j + 2];
      p[j] = a[0] * x + a[1] * y + a[2] * z + piv[0]; p[j + 1] = a[3] * x + a[4] * y + a[5] * z + piv[1]; p[j + 2] = a[6] * x + a[7] * y + a[8] * z + piv[2];
      n[j] = a[0] * u + a[1] * q + a[2] * r; n[j + 1] = a[3] * u + a[4] * q + a[5] * r; n[j + 2] = a[6] * u + a[7] * q + a[8] * r; }
    aP.needsUpdate = aN.needsUpdate = true;
  }
  const col = new THREE.Color();
  return {
    rt, scene, cam, key, fill, rim, mesh,
    render({ yaw = 0, pitch = 0, roll = 0, gx = 0, gy = 0 }) {
      pose(yaw, pitch, roll); gaze.value.set(gx, gy);
      const sm = renderer.shadowMap.enabled, a = renderer.getClearAlpha(); renderer.getClearColor(col); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.setClearColor(col, a); renderer.shadowMap.enabled = sm;
    },
  };
}
