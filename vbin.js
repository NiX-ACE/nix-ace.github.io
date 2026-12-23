// Reads the small binaries made by blender/bake.py and gives them one physical material:
// col = colour (stored as square root) + baked soft shadow, mt = roughness, metal, surface id, glow
import * as THREE from 'three';

export async function loadParts(url) {
  const b = await fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); }), hl = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl)).trim()), base = 4 + hl, out = {};
  for (const p of H.parts) {
    let o = base + p.o; const n = p.v, q = new Uint16Array(b, o, n * 4), pos = new Float32Array(n * 3); o += n * 8; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = p.lo[k] + q[i * 4 + k] / 65535 * (p.hi[k] - p.lo[k]);
    const g = new THREE.BufferGeometry(), at = (T, s, norm) => { const a = new THREE.BufferAttribute(new T(b, o, n * s), s, norm); o += n * s * T.BYTES_PER_ELEMENT; return a; };
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', at(Int8Array, 4, true)); g.setAttribute('col', at(Uint8Array, 4, true)); g.setAttribute('mt', at(Uint8Array, 4, true)); if (H.uv) g.setAttribute('uv', at(Float32Array, 2, false));
    g.setIndex(new THREE.BufferAttribute(new (p.w ? Uint32Array : Uint16Array)(b, o, p.i), 1)); g.computeBoundingSphere(); out[p.n] = g;
  }
  return out;
}

// frag: extra GLSL. In it: id (surface), lp (position inside the part), wp (world position), base, rough, metal, glow (vec3), ao can be changed
export function surface({ uniforms = {}, vertHead = '', fragHead = '', vert = '', frag = '', ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, ...o });
  const id = vertHead + vert + fragHead + frag; m.customProgramCacheKey = () => id;      // without this three.js reuses the first shader for all of them
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 col,mt;varying vec4 vCol,vMt;varying vec3 vLp,vWp;' + vertHead + '\nvoid main() {').replace('#include <project_vertex>', `vCol=col;vMt=mt;vLp=position;vec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;${vert}\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec4 vCol,vMt;varying vec3 vLp,vWp;float gAo;
      float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}${fragHead}\nvoid main() {`)
      .replace('#include <map_fragment>', `vec3 lp=vLp,wp=vWp,base=vCol.rgb*vCol.rgb,glow=base*vMt.w;float ao=vCol.a,rough=vMt.x,metal=vMt.y;int id=int(vMt.z*255.+.5);${frag}\ngAo=ao;diffuseColor.rgb=base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=glow;')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gAo;reflectedLight.directDiffuse*=.45+.55*gAo;reflectedLight.directSpecular*=smoothstep(.05,.6,gAo);
        #if defined( USE_ENVMAP ) && defined( STANDARD )
        {float nv=saturate(dot(normal,geometryViewDir));reflectedLight.indirectSpecular*=computeSpecularOcclusion(nv,gAo,material.roughness);}
        #endif`); };
  return m;
}
