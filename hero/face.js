// The face behind the block wall, made from one photo: a relief that turns a little, and its blur band is alive.
// Same interface as head.js (rt: rgb = light, a = how near, 0 = nobody there), so the wall does not care which one it gets.
// face.webp = four grey pictures side by side: light, depth, cut-out, blur (assets/tools/prep_face.py)
import * as THREE from 'three';

const PW = 510, PH = 333, H = 8.69 * .915, W = H * PW / PH, CY = 1.02, DY = -.34;      // the photo hangs in front of the same camera as the 3D head, a little smaller so the hair stays in the picture

export async function createFace(renderer, { w, h, aspect, base = './hero/' }) {
  const map = await new THREE.TextureLoader().loadAsync(base + 'face.webp'); map.generateMipmaps = false; map.minFilter = map.magFilter = THREE.LinearFilter; map.colorSpace = THREE.NoColorSpace;
  const u = { map: { value: map }, rot: { value: new THREE.Vector3() }, t: { value: 0 }, wild: { value: 0 }, pull: { value: 0 }, reach: { value: new THREE.Vector2(-9, 9) } };
  const LIB = `uniform sampler2D map;uniform float t,wild,pull;const vec2 px=vec2(1./${PW}.,1./${PH}.);
    float pic(vec2 q,float k){q=clamp(q,px,1.-px);return texture2D(map,vec2((q.x+k)*.25,q.y)).r;}
    float hs(float n){return fract(sin(n*127.1+31.7)*43758.545);}
    float ns(float a,float b){float i=floor(b),f=fract(b);f=f*f*(3.-2.*f);return mix(hs(a*17.3+i),hs(a*17.3+i+1.),f)-.5;}
    // every row of the blur slides on its own: slow drift, now and then a jump, a longer pull towards the mouse
    float slide(vec2 q){float r=floor(q.y*83.),b=pic(vec2(.5,q.y),3.);float j=step(.90,hs(r*3.1+floor(t*1.7)*7.7))*ns(r+9.,t*5.);
      return b*(ns(r,t*.55)*.050+j*.085+pull*(.35+.65*hs(r+4.))*.045+wild*ns(r+3.,t*2.+2.)*.62);}`;
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: false,
    vertexShader: `varying vec2 v,vP;varying float vZ;uniform vec3 rot;${LIB}
      void main(){v=uv;float d=min(pic(uv,1.),.86);vec3 p=vec3((uv.x-.5)*${W.toFixed(3)},(uv.y-.5)*${H.toFixed(3)}+${(CY + DY).toFixed(2)},(d-.34)*4.3);
        float k=smoothstep(-.95,.15,p.y);vec3 c=vec3(-.35,-.6,-.2),q=p-c;float a=rot.x*k,b=rot.y*k*k,g=rot.z*k*k;      // the head turns, the shoulders stay
        q.xy=mat2(cos(g),sin(g),-sin(g),cos(g))*q.xy;q.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*q.yz;q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz;
        p=q+c;vZ=p.z;vP=p.xy;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `precision highp float;varying vec2 v,vP;varying float vZ;uniform vec3 rot;uniform vec2 reach;${LIB}
      void main(){float b=pic(vec2(.5,v.y),3.);vec2 q=vec2(v.x-slide(v),v.y);float a=pic(q,2.),rr=.8*hs(floor(v.y*83.)+2.);
        a*=mix(1.,smoothstep(reach.x,reach.x+.6,vP.x-rr)*(1.-smoothstep(reach.y-.6,reach.y,vP.x+rr)),b*(1.-smoothstep(.75,1.35,abs(vP.y-.95))));if(a<.30)discard;       // beside the texts the streaks stay short
        float g=pic(q,0.),l=pow(g,2.2),e=3.;vec2 dz=vec2(pic(q+vec2(e*px.x,0.),1.)-pic(q-vec2(e*px.x,0.),1.),pic(q+vec2(0.,e*px.y),1.)-pic(q-vec2(0.,e*px.y),1.))*4.3/(2.*e*${(H / PH).toFixed(5)});
        vec3 n=normalize(vec3(-dz*.75,1.));n.xz=mat2(cos(rot.x),-sin(rot.x),sin(rot.x),cos(rot.x))*n.xz;
        float key=max(dot(n,normalize(vec3(.80,.16,.50))),0.),fill=max(dot(n,normalize(vec3(-.65,.14,.75))),0.),edge=smoothstep(.30,.85,1.-n.z)*max(n.x,0.);
        float str=b*smoothstep(.30,1.,a);l=mix(l,pow(g,2.)*1.25,str*.8);                                        // the streaks carry more light than the skin around them
        vec3 c=l*(vec3(1.02,1.,.94)*(.16+2.5*key)+vec3(.50,.62,.50)*.20*fill);
        c+=vec3(.04,.11,.27)*edge*1.2+vec3(.0066,.0064,.0056)*(.3+key);
        float end=smoothstep(.30,.92,a);gl_FragColor=vec4(c*mix(1.,end,b),clamp(.08+(vZ+1.9)/4.4*.92,.05,1.)*mix(1.,.35+.65*end,b));}` });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 170, 111), mat); mesh.frustumCulled = false; scene.add(mesh);
  const cam = new THREE.PerspectiveCamera(17.9, aspect, 5, 60); cam.position.set(-.16, CY, 27.6); cam.lookAt(-.16, CY, 0);
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }), col = new THREE.Color();
  return {
    rt, scene, cam, mesh, u, room(l, r) { u.reach.value.set(l * 8.69 / 6.2 - .16, r * 8.69 / 6.2 - .16); },      // free space between the texts, in wall units
    render({ yaw = 0, pitch = 0, roll = 0, gx = 0, t = 0, age = 9 }) {
      const cl = v => Math.max(-.30, Math.min(.30, v)); u.rot.value.set(cl(yaw * .55), pitch * .55, roll * .5); u.t.value = t; u.pull.value = gx; u.wild.value = Math.exp(-Math.max(age - .35, 0) * 2.1);      // arrives torn apart, then locks in
      const a = renderer.getClearAlpha(); renderer.getClearColor(col); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.setClearColor(col, a);
    },
  };
}
