// Old-monitor pass for the hero and the work room: glow, fisheye, scanlines, colour split, tape noise. Text drawn on a canvas can ride along (ui).
import * as THREE from 'three';

const LIB = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export function createCRT(renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const rt = new THREE.WebGLRenderTarget(4, 4, { ...o, samples: 4 }), lv = [0, 1, 2, 3].map(() => [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { ...o, depthBuffer: false })));
  const down = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } }, vertexShader: VS,
    fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=(texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px).rgb)*.25;
      c=min(c,vec3(6.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*(th>0.?smoothstep(th*.6,th*1.8,l):1.),1.);}` });
  const blur = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VS,
    fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,vUv).rgb*.227;c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316;c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}` });
  const BK = .21;
  const u = { t: { value: null }, ui: { value: null }, uiA: { value: 0 }, b0: { value: lv[0][0].texture }, b1: { value: lv[1][0].texture }, b2: { value: lv[2][0].texture }, b3: { value: lv[3][0].texture },
    uTime: { value: 0 }, uGlitch: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uTape: { value: 1 }, uTear: { value: -1 }, uVig: { value: 1 }, uGlow: { value: 1 } };
  const crt = new THREE.ShaderMaterial({ depthTest: false, uniforms: u, vertexShader: VS, fragmentShader: `precision highp float;varying vec2 vUv;uniform sampler2D t,ui,b0,b1,b2,b3;uniform float uiA,uTime,uGlitch,uTape,uTear,uVig,uGlow;uniform vec2 uRes;${LIB}
    vec3 bloom(vec2 p){return texture2D(b0,p).rgb*.30+texture2D(b1,p).rgb*.34+texture2D(b2,p).rgb*.36+texture2D(b3,p).rgb*.40;}
    vec3 soft(vec3 x){return mix(x,.72+.28*(1.-exp(-(x-.72)/.28)),step(.72,x));}
    void main(){vec2 c=vUv-.5;float as=uRes.x/uRes.y,m=(as*as+1.)*.25,r2=dot(c*vec2(as,1.),c*vec2(as,1.))/m;vec2 uv=.5+c*(1.+${BK}*r2)/${1 + BK};
      float line=floor(vUv.y*uRes.y/2.),tick=floor(uTime*24.);
      float row=floor(uv.y*90.),t14=floor(uTime*14.),band=step(1.-.42*uGlitch,h21(vec2(row,t14)))*uGlitch;
      uv.x+=band*(h21(vec2(t14,row))-.5)*.14;
      // tape tracking error: a torn strip that wanders over the picture, and the noisy bottom edge
      float tear=exp(-pow((vUv.y-uTear)/.038,2.))*uTape,foot=smoothstep(.055,.0,vUv.y)*uTape;
      float j=h21(vec2(line,tick))-.5;uv.x+=j*abs(j)*(tear*.075+foot*.055)+(vn(vec2(uv.y*uRes.y*.35,uTime*30.))-.5)*.0012*uTape;
      float s=.00035+.0009*r2+uGlitch*.010+tear*.0014;vec2 d=vec2(s,0.);
      vec4 A=texture2D(ui,uv+d),B=texture2D(ui,uv),C=texture2D(ui,uv-d);
      vec3 a=vec3(texture2D(t,uv+d).r,texture2D(t,uv).g,texture2D(t,uv-d).b)+bloom(uv)*.22*uGlow;
      vec3 al=vec3(A.a,B.a,C.a)*uiA,tx=vec3(A.r,B.g,C.b);a=a*(1.-al)+tx*tx*uiA*1.05;                       // text sits in the picture, so it bends and tears with it
      a=soft(a);
      float dash=step(.9965,h21(vec2(floor(vUv.x*34.+h21(vec2(line,3.))*9.),line+tick*7.)))*(tear*1.0+foot*.5)+step(.99994,h21(vec2(floor(vUv.x*52.),line+floor(uTime*9.)*13.)))*uTape;a+=dash*vec3(.42,.46,.44)*(1.-.6*smoothstep(.3,.8,a.g));
      float sl=.5+.5*cos(vUv.y*uRes.y*3.14159*2./3.);a*=1.-.15*sl*mix(.45,1.,uVig);
      a*=1.-.60*uVig*pow(r2,1.3);
      a=pow(max(a,0.),vec3(1./2.2));
      a+=(h21(vUv*uRes+fract(uTime)*311.)-.5)*(.018+.030*smoothstep(0.,.35,a.g)-.014*a.r);
      gl_FragColor=vec4(a+band*vec3(.03,.06,.06),1.);}` });
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(scene, cam); };
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true; let W = 4, H = 4, tearY = -1, tearV = .2, wait = 2.5;

  return {
    rt, u,
    // screen uv -> picture uv (what the fisheye shows there), and back
    bend(p) { const a = W / H, x = p.x - .5, y = p.y - .5, f = (1 + BK * (x * x * a * a + y * y) / ((a * a + 1) / 4)) / (1 + BK); p.x = .5 + x * f; p.y = .5 + y * f; return p; },
    resize(w, h) { W = w; H = h; rt.setSize(w, h); u.uRes.value.set(w, h); let a = w, b = h; for (const l of lv) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); l[0].setSize(a, b); l[1].setSize(a, b); } },
    glitch(a) { u.uGlitch.value = Math.max(u.uGlitch.value, a); },
    render(tex, { t, dt, ui = null, uiA = 0, tape = 1, vig = 1, glow = 1 }) {
      wait -= dt; if (wait < 0 && tearY < -.5) { tearV = (.16 + Math.random() * .22) * (Math.random() < .5 ? -1 : 1); tearY = tearV > 0 ? -.15 : 1.15; }
      if (tearY > -.5) { tearY += tearV * dt; if (tearY > 1.2 || tearY < -.2) { tearY = -1; wait = 2.5 + Math.random() * 5; } }
      let src = tex, sw = W, sh = H;
      for (let i = 0; i < 4; i++) { const [p, q] = lv[i]; down.uniforms.t.value = src; down.uniforms.px.value.set(.5 / sw, .5 / sh); down.uniforms.th.value = i ? 0 : .30; pass(down, p);
        blur.uniforms.t.value = p.texture; blur.uniforms.d.value.set(1 / p.width, 0); pass(blur, q); blur.uniforms.t.value = q.texture; blur.uniforms.d.value.set(0, 1 / p.height); pass(blur, p); src = p.texture; sw = p.width; sh = p.height; }
      u.t.value = tex; u.ui.value = ui || blank; u.uiA.value = ui ? uiA : 0; u.uTime.value = t; u.uTape.value = tape; u.uTear.value = tearY; u.uVig.value = vig; u.uGlow.value = glow; pass(crt, null); u.uGlitch.value *= Math.exp(-dt * 4.2);
    },
  };
}
