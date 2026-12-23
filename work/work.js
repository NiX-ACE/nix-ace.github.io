// The white tube: the hero wall and the project screens hang in it one under the other. Scrolling pulls the chain past the camera,
// a click goes through the screen into that project's room, and the last screen is the factory itself.
import * as THREE from 'three';
import { createRoom } from './room.js';
import { picture, live, isFilm, LIN } from '../media.js';

const RW = 11, RH = RW * 9 / 16, STEP = 8.35, D = 10.4, B = .0125, FOV = 52, T = Math.tan(FOV * Math.PI / 360);
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

export function createWork(renderer, { projects, crt }) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, .08, 200), N = projects.length, room = createRoom();
  const rtO = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: 4 }, portal = new THREE.WebGLRenderTarget(4, 4, rtO), gateRT = new THREE.WebGLRenderTarget(4, 4, rtO); let W = 4, H = 4, A = 1;

  /* ---------- the tube ---------- */
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { k: { value: 0 }, s: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `varying vec2 v;uniform float k,s;void main(){vec2 e=min(v,1.-v);float a=smoothstep(0.,.20,e.x),b=smoothstep(0.,.34,v.y);
      vec3 w=vec3(1.04,1.04,1.025),g=vec3(.50,.545,.555);float x=abs(v.x-.5)*2.,m=mix(b,1.,.15)*mix(.80,1.,a)*(1.-.18*x*x*(1.-v.y));
      vec3 c=mix(g,w,clamp(m*1.12-.06,0.,1.));c*=mix(.32,1.,smoothstep(0.,.85,k));gl_FragColor=vec4(c,1.);}` })); wall.renderOrder = -10; wall.frustumCulled = false; scene.add(wall);
  const LOG = ['ace@unique-artwork:~$ open portfolio', 'hero ........ 23232 pillars ready', 'alley ....... 41 lanterns, wind on', '', '[00:00:14] berlin: lights down, crowd up', '[00:00:15] cut on the kick, never on the clap', '[00:00:41] type follows the hands', '', '[00:01:12] palm: seed, soil, root, palm', '[00:02:40] tamlux: indigo, gold, turquoise', '[00:02:41] menu 7 pages, card, website, film', '', 'ace@unique-artwork:~$ render --city --collide', 'left  .... tehran', 'right .... everywhere else', '', 'ace@unique-artwork:~$ agentic start', 'lead finder ....... awake', 'sample maker ...... awake', 'message writer .... awake', 'your approval ..... waiting', '', '[00:03:20] doomsday: internet off, brain on', '[00:03:58] tracker: 26 orders, 6 boosters', '[00:04:20] freight: 31 loads, no phone calls', '[00:06:00] factory: 44 arms, one line', '[00:06:30] scroll idle for 2.4 s, still here', '', 'ace@unique-artwork:~$ _'];
  const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 1536; const cx = cv.getContext('2d'), tt = new THREE.CanvasTexture(cv); tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.anisotropy = 8;
  const write = () => { cx.clearRect(0, 0, 2048, 1536); cx.fillStyle = '#fff'; cx.font = '800 35px Doto,monospace'; LOG.forEach((l, i) => { cx.fillText(l.toUpperCase(), 60, 60 + i * 52); cx.fillText(LOG[(i + 14) % LOG.length].toUpperCase(), 1130, 60 + i * 52); }); tt.needsUpdate = true; }; document.fonts.load('800 35px Doto', 'ACE').then(write, write);
  const R = 13.5, tube = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 44, 72, 1, true, Math.PI * .5, Math.PI), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { t: { value: tt }, o: { value: new THREE.Vector2() }, a: { value: 0 } },
    vertexShader: 'varying vec2 v;varying vec4 p;void main(){v=uv;p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p;}',
    fragmentShader: `varying vec2 v;varying vec4 p;uniform sampler2D t;uniform vec2 o;uniform float a;void main(){vec2 u=vec2(1.-v.x,v.y)*vec2(1.62,2.62)+o;float q=texture2D(t,u).a,h=texture2D(t,u+vec2(-.0016,.0030)).a,y=p.y/p.w*.5+.5;float f=(1.-smoothstep(.22,.66,y))*a;
      vec3 c=mix(vec3(.60,.65,.66),vec3(1.06),q);gl_FragColor=vec4(c,max(q*.92,h*(1.-q)*.42)*f);}` })); tube.position.z = D - 1.0; tube.renderOrder = -9; scene.add(tube);

  /* ---------- screens ---------- */
  const bend = (g, dz = 0) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, a.getZ(i) + dz - B * (x * x + y * y)); } g.computeVertexNormals(); return g; };
  const face = bend(new THREE.PlaneGeometry(RW, RH, 44, 26)), body = bend(new THREE.BoxGeometry(RW + .16, RH + .16, .34, 34, 20, 1), -.18), black = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 n;void main(){n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 n;void main(){vec3 m=normalize(n);gl_FragColor=vec4(vec3(.006)+max(m.x,0.)*vec3(.70,.72,.72)+max(m.y,0.)*vec3(.30)+max(-m.x,0.)*vec3(.02),1.);}' });
  const shadowM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: VS, fragmentShader: 'varying vec2 v;void main(){vec2 q=abs(v-.5)*2.;vec2 e=smoothstep(vec2(1.),vec2(.62),q);gl_FragColor=vec4(.10,.12,.13,.34*e.x*e.y);}' }), shadowG = new THREE.PlaneGeometry(RW * 1.32, RH * 1.42);
  const mk = (map, rt = portal) => { const u = { map: { value: map }, vid: { value: 0 }, room: { value: rt.texture }, port: { value: 0 }, e: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, asp: { value: 1 }, hot: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: `varying vec2 v;uniform sampler2D map,room;uniform float port,e,asp,hot,vid;${LIN}uniform vec2 res;
      void main(){vec3 c;if(port>.5){vec2 q=v-.5;q=asp>1.7778?q*vec2(1.7778/asp,1.):q*vec2(1.,asp/1.7778);c=texture2D(room,mix(q+.5,gl_FragCoord.xy/res,e)).rgb;}else{c=texture2D(map,v).rgb;if(vid>.5)c=lin(c);}
        vec2 d=min(v,1.-v)*vec2(16.,9.);c*=mix(.60+.40*smoothstep(0.,.55,min(d.x,d.y)),1.,e)*(1.+.10*hot);gl_FragColor=vec4(c,1.);}` });
    const g = new THREE.Group(), f = new THREE.Mesh(face, m), s = new THREE.Mesh(shadowG, shadowM); s.position.set(.45, -.55, -1.5); g.add(s, new THREE.Mesh(body, black), f); g.userData = { u, f }; scene.add(g); return g; };
  const panels = projects.map((p, i) => { const g = mk(picture(p.pics[0])); g.userData.f.userData.i = i; return g; }), gate = mk(null, gateRT); gate.userData.u.port.value = 1;
  let heroG = null;

  // where a screen sits when it is o steps away from the middle: up-left when it leaves, down-right when it comes, tilted on the way
  function place(g, o, t = 0, amt = 1) { const e = Math.abs(o); g.position.set(1.85 * o * (e < 1.6 ? 1 : 1.1), -STEP * o, -1.5 * ss(0, 1, e)); g.rotation.set(.13 * o, -.20 * o, .40 * (1 - Math.exp(-e * e * 2.6)), 'ZYX'); if (amt) { g.rotation.x += Math.sin(t * .5 + g.id) * .008 * amt; g.rotation.y += Math.sin(t * .37 + g.id * 2) * .011 * amt; } g.visible = e < 1.75; }

  /* ---------- in and out of a room ---------- */
  let open = -1, k = 0, dir = 0; const cv3 = new THREE.Vector3(), par = { x: 0, y: 0 }, ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  const dFill = () => Math.min(RH * .955, RW * .955 / A) / (2 * T), io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const midA = () => (1 - ss(1.42, 1.56, A)) * (A < 1.05 ? 0 : 1), restA = () => D * (A < 1.05 ? Math.min(2.45, 1.14 / Math.max(A, .3)) : 1 + .24 * midA()); let up = 0;
  const api = {
    // where the texts under the picture begin, the room for its label and for the top bar, all as shares of the height: the picture goes up until it is clear of them
    lift(top, label, bar) { const u = 1 / (2 * T * restA()), half = RH * .55 * u; up = cl(.5 + half + label - .95 * midA() * u - top, 0, Math.max(0, .5 - half - bar)) / u; },
    scene, camera, room, portal, panels, get open() { return open; }, get k() { return k; }, get inside() { return open >= 0 && k > .995; }, get busy() { return dir !== 0; }, END: N + 1.45,
    set hero(h) { heroG = h.group; scene.add(heroG); },
    resize(w, h) { W = w; H = h; A = w / h; camera.aspect = A; camera.updateProjectionMatrix(); portal.setSize(w, h); gateRT.setSize(w, h); for (const g of [...panels, gate]) { g.userData.u.res.value.set(w, h); g.userData.u.asp.value = A; } },
    enter(i) { if (open >= 0) return; open = i; k = 0; dir = 1; room.load(projects[i]); }, leave() { if (open >= 0) dir = -1; },
    // pointer (picture uv) -> project under it
    hit(uv, S) { if (S < .55 || S > N + .5) return -1; nd.set(uv.x * 2 - 1, uv.y * 2 - 1); ray.setFromCamera(nd, camera); const h = ray.intersectObjects(panels.filter(p => p.visible).map(p => p.userData.f))[0]; return h ? h.object.userData.i : -1; }, hot: -1,
    // the four corners of a project screen in the picture, for the frame around it
    frame(i) { const g = panels[i]; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = a * RW / 2, y = b * RH / 2; cv3.set(x, y, -B * (x * x + y * y)).applyMatrix4(g.matrixWorld).project(camera); return { x: cv3.x * .5 + .5, y: cv3.y * .5 + .5 }; }); },
    // S: 0 hero, 1..N projects, N+1 the factory gate, END = through it. Draws into crt.rt, returns the mood for the screen pass.
    render({ S, t, dt, mouse, factory }) {
      const e = 1 - Math.exp(-dt * 2.6); par.x += (mouse.x - par.x) * e; par.y += (mouse.y - par.y) * e;
      if (dir) { k = cl(k + dir * dt / 1.35); if (k === 1 && dir > 0) dir = 0; if (k === 0 && dir < 0) { dir = 0; open = -1; } }
      const kz = open >= 0 ? io(cl(k / .72)) : 0, kr = open >= 0 ? io(cl((k - .22) / .78)) : 0, ke = open >= 0 ? ss(.42, .70, k) : 0;
      if (open >= 0) { room.update({ k: kr, dt, t, mouse, aspect: A }); if (k > .74) { renderer.setRenderTarget(crt.rt); renderer.render(room.scene, room.camera); return { tape: .9, vig: 1, glow: .8, ui: 0 }; } renderer.setRenderTarget(portal); renderer.render(room.scene, room.camera); }
      const gz = ss(N + .55, N + 1.42, S), ge = ss(N + 1.02, N + 1.40, S), near = Math.min(6.2 * .885, 13 * .875 / A) / (2 * T), mid = midA(), rest = restA();
      let z = near + (rest - near) * ss(.05, .82, S); z += (dFill() - z) * Math.max(kz, gz);
      const c = 1 - Math.max(kz, gz), side = -1.28 * ss(1.25, 1.55, A) * c * ss(.25, .95, S), hx = par.x * .32 * c, low = -(.95 * mid + up) * c * ss(.25, .95, S), hy = par.y * .15 * c + low; camera.position.set(side + hx + .029 * (1 - ss(0, .3, S)), hy + .043 * (1 - ss(0, .3, S)), z); camera.lookAt(side + hx * .45, low + (hy - low) * .45, 0); camera.updateMatrixWorld();
      if (heroG) { const o = -Math.pow(cl((S - .10) / .90, 0, 2), 1.35); place(heroG, o, 0, 0); heroG.position.z = -1.5 * ss(0, 1, -o); heroG.visible = S < 1.35; }
      panels.forEach((g, i) => { place(g, i + 1 - S, t); const u = g.userData.u; if (g.visible) { const tx = live(projects[i].pics[0], Math.abs(i + 1 - S) < 1.25 && (open < 0 || open === i)); u.map.value = tx; u.vid.value = isFilm(tx); } u.port.value = open === i ? 1 : 0; u.e.value = open === i ? ke : 0; u.hot.value += ((this.hot === i ? 1 : 0) - u.hot.value) * Math.min(1, dt * 8); if (open === i) { g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); } });
      place(gate, Math.max(0, N + 1 - S), t, c); gate.userData.u.e.value = ge;
      if (gate.visible && factory && open < 0) factory(gateRT);                       // its own picture: sharing one with the room made the factory flash up while a project opened
      wall.material.uniforms.k.value = ss(.10, .75, S); tube.material.uniforms.o.value.set(S * .11, -S * STEP * 2.62 / 44 * 1.0); tube.material.uniforms.a.value = ss(.5, .9, S); wall.visible = tube.visible = S > .02;
      renderer.setRenderTarget(crt.rt); renderer.render(scene, camera);
      const w = ss(.10, .62, S) * (1 - Math.max(ge, ke)); return { tape: 1 - w * .72, vig: 1 - w * .86, glow: 1 - w * .85, ui: 1 - ss(.03, .16, S), white: w };
    },
  };
  return api;
}
