// Stage: a small renderer built on three.js for scenes that spend most of their life standing still.
//
// While something moves, every frame is a normal real-time frame.
// When it stops, each further frame adds one jittered sample: sub-pixel offset, a new point on the
// key light's area, a new rotation of the sky directions, a new point on the lens. The running mean
// converges on soft shadows, sky occlusion, depth of field and clean edges. Then the GPU goes idle.
import * as THREE from 'three';

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smoother = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export const params = new URLSearchParams(location.search);
export const CAPTURE = params.has('capture');
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches && !params.has('motion');
export const COARSE = matchMedia('(pointer: coarse)').matches;

/* ---------- sky visibility: N depth maps from N directions, one atlas ---------- */
const lowPower = COARSE || (navigator.hardwareConcurrency || 8) <= 4;
export const SKY_N = CAPTURE ? 8 : lowPower ? 4 : 8;
const SKY_COLS = SKY_N === 8 ? 4 : 2, SKY_ROWS = 2;

export const shared = {
  uSkyMap: { value: null },
  uSkyM: { value: Array.from({ length: SKY_N }, () => new THREE.Matrix4()) },
  uSkyD: { value: Array.from({ length: SKY_N }, () => new THREE.Vector3(0, 1, 0)) },
  uSkyOff: { value: 0.01 },
  uSkyR: { value: 1 },
  uBounce: { value: new THREE.Color(0, 0, 0) },
  uSkyAmt: { value: 1 },
  uTime: { value: 0 },
};

// meshes with a simple stand-in ({ mesh, lo }) for passes that only need a silhouette
export const standins = [];
export const coarse = (on) => { for (const s of standins) { s.hi ??= s.mesh.geometry; s.mesh.geometry = on ? s.lo : s.hi; } };

class Sky {
  constructor({ size = 512, axis = new THREE.Vector3(0, 1, 0), spread = 1 } = {}) {
    this.size = CAPTURE ? size : lowPower ? Math.min(size, 512) : size;
    this.axis = axis.clone().normalize();
    this.spread = spread;
    const depth = new THREE.DepthTexture(this.size * SKY_COLS, this.size * SKY_ROWS, THREE.UnsignedIntType);
    depth.format = THREE.DepthFormat;
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    this.rt = new THREE.WebGLRenderTarget(this.size * SKY_COLS, this.size * SKY_ROWS, { depthTexture: depth, depthBuffer: true });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    this.cam.layers.set(0);
    this.mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.center = new THREE.Vector3(); this.radius = 1;
    this.dirs = Array.from({ length: SKY_N }, () => new THREE.Vector3());
    this.base = [];
    const g = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < SKY_N; i++) {
      const z = 1 - ((i + 0.5) / SKY_N) * this.spread;
      const r = Math.sqrt(1 - z * z);
      this.base.push(new THREE.Vector3(Math.cos(i * g) * r, Math.sin(i * g) * r, z));
    }
    this.frame = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.axis);
    this.q = new THREE.Quaternion(); this.v = new THREE.Vector3();
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    shared.uSkyMap.value = depth;
  }
  render(renderer, scene, sample) {
    // sample 0 is the resting pattern; later samples rotate it about the axis and shift its polar bands
    const spin = sample === 0 ? 0.35 : halton(sample, 2) * Math.PI * 2;
    const shift = sample === 0 ? 0.5 : halton(sample, 3);
    const R = this.radius, S = this.size;
    shared.uSkyOff.value = R * 2 / S; shared.uSkyR.value = R * 5;
    const bg = scene.background, env = scene.environment, om = scene.overrideMaterial, sm = renderer.shadowMap.autoUpdate;
    coarse(true); scene.background = null; scene.environment = null; scene.overrideMaterial = this.mat; renderer.shadowMap.autoUpdate = false;
    this.rt.scissorTest = false; renderer.setRenderTarget(this.rt); renderer.autoClear = false; renderer.clear();
    this.rt.scissorTest = true;
    for (let i = 0; i < SKY_N; i++) {
      const g = Math.PI * (3 - Math.sqrt(5)), z = 1 - ((i + shift) / SKY_N) * this.spread, r = Math.sqrt(Math.max(0, 1 - z * z));
      const d = this.dirs[i].set(Math.cos(i * g + spin) * r, Math.sin(i * g + spin) * r, z).applyQuaternion(this.frame).normalize();
      const c = this.cam;
      c.left = c.bottom = -R; c.right = c.top = R; c.near = 0; c.far = R * 5;
      c.position.copy(this.center).addScaledVector(d, R * 2.5);
      c.up.set(Math.abs(d.y) > 0.95 ? 1 : 0, Math.abs(d.y) > 0.95 ? 0 : 1, 0);
      c.lookAt(this.center); c.updateProjectionMatrix(); c.updateMatrixWorld();
      const tx = i % SKY_COLS, ty = Math.floor(i / SKY_COLS);
      this.rt.viewport.set(tx * S, ty * S, S, S); this.rt.scissor.set(tx * S + 1, ty * S + 1, S - 2, S - 2);
      renderer.setRenderTarget(this.rt);
      renderer.render(scene, c);
      shared.uSkyM.value[i].copy(this.bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
      shared.uSkyD.value[i].copy(d);
    }
    coarse(false); scene.background = bg; scene.environment = env; scene.overrideMaterial = om; renderer.shadowMap.autoUpdate = sm;
    renderer.autoClear = true; renderer.setRenderTarget(null);
  }
}

/* ---------- material tuning: sky occlusion, object-space grain, brushed metal ---------- */
const NOISE = /* glsl */`
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
`;
let tuneId = 0;
export function tune(mat, o = {}) {
  const id = o.key || `t${tuneId++}`;
  const uni = o.uniforms || {};
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSkyMap: shared.uSkyMap, uSkyM: shared.uSkyM, uSkyD: shared.uSkyD, uSkyOff: shared.uSkyOff, uSkyR: shared.uSkyR, uBounce: shared.uBounce, uSkyAmt: shared.uSkyAmt, uTime: shared.uTime }, uni);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos; varying vec3 vOPos; varying vec3 vONor; varying float vSeed;\n${o.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vOPos=position; vONor=normal; vSeed=0.;
        #ifdef USE_INSTANCING
          vSeed=fract(sin(float(gl_InstanceID)*12.9898)*43758.5453);
        #endif
        ${o.vertex || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp;
        #endif
        vWPos=(modelMatrix*wp).xyz; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        #define SKY_N ${SKY_N}
        uniform highp sampler2DShadow uSkyMap; uniform mat4 uSkyM[SKY_N]; uniform vec3 uSkyD[SKY_N]; uniform float uSkyOff; uniform float uSkyR; uniform vec3 uBounce; uniform float uSkyAmt; uniform float uTime;
        varying vec3 vWPos; varying vec3 vOPos; varying vec3 vONor; varying float vSeed;
        ${NOISE}\n${o.pars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.color || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${o.grain ? `roughnessFactor=clamp(roughnessFactor+(fbm(vOPos*${(o.grain[0]).toFixed(3)})-.47)*${(o.grain[1]).toFixed(3)},.03,1.);` : ''}
        ${o.rough || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${o.brush ? `{ vec3 bp=${o.brush.coord || `vOPos*vec3(${o.brush.scale.map((v) => v.toFixed(3)).join(',')})`};
          float fw=max(length(dFdx(bp)),length(dFdy(bp))), f1=1.-smoothstep(.4,1.5,fw), f2=1.-smoothstep(.15,.6,fw);
          vec3 j=(vec3(vn(bp),vn(bp+19.3),vn(bp+41.7))-.5)*f1+.6*(vec3(vn(bp*2.7),vn(bp*2.7+13.1),vn(bp*2.7+29.9))-.5)*f2;
          normal=normalize(normal+j*${o.brush.amount.toFixed(4)}); }` : ''}
        ${o.normal || ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { vec3 wN=inverseTransformDirection(normal,viewMatrix); vec3 gN=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
          vec3 wR=reflect(normalize(vWPos-cameraPosition),wN);
          float sA=0.,tA=0.,sS=0.,tS=0.;
          for(int i=0;i<SKY_N;i++){ vec3 d=uSkyD[i]; float c=dot(gN,d); if(c<=.1) continue;
            vec3 q=(uSkyM[i]*vec4(vWPos+gN*uSkyOff*1.2,1.)).xyz;
            vec2 e=abs(q.xy-.5); float v=1.;
            if(max(e.x,e.y)<.496&&q.z<1.){ vec2 t=(q.xy+vec2(float(i%${SKY_COLS}),float(i/${SKY_COLS})))/vec2(${SKY_COLS}.,${SKY_ROWS}.); v=mix(texture(uSkyMap,vec3(t,q.z-uSkyOff*(.4+1.1*min(sqrt(1.-c*c)/c,8.))/uSkyR)),1.,smoothstep(.40,.495,max(e.x,e.y))); }
            float w=max(dot(wN,d),0.); sA+=w*v; tA+=w; float r=max(dot(wR,d),0.); r=r*r*r*mix(1.,r*r,.5)+.02; sS+=r*v; tS+=r; }
          float ao=tA>.01?sA/tA:1., so=tS>.0?sS/tS:1.;
          ao=mix(1.,ao,uSkyAmt); so=mix(1.,so,uSkyAmt*${(o.specOcc ?? 0.92).toFixed(2)});
          vec3 al=diffuseColor.rgb; vec3 a3=2.0404*al-.3324, b3=-4.7951*al+.6417, c3=2.7552*al+.6903;
          reflectedLight.indirectDiffuse*=max(vec3(ao),((ao*a3+b3)*ao+c3)*ao);
          reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*so+(1.-so)*uBounce*material.specularColorBlended;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect*=so;
          #endif
          ${o.light || ''} }`);
  };
  mat.customProgramCacheKey = () => id;
  return mat;
}

/* ---------- environment made of light panels, no HDR download ---------- */
export function makeEnv(renderer, { sky = 0x888888, ground = 0x444444, gain = 1, panels = [] }) {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(sky) }, b: { value: new THREE.Color(ground) }, g: { value: gain } },
    vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; uniform vec3 a,b; uniform float g; void main(){ float h=smoothstep(-.35,.45,normalize(p).y); gl_FragColor=vec4(mix(b,a,h)*g,1.); }',
  }));
  s.add(dome);
  for (const { at, size, color = 0xffffff, power = 5, soft = 0.12 } of panels) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, f: { value: soft } },
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float f; void main(){ vec2 e=smoothstep(vec2(0.),vec2(f),u)*smoothstep(vec2(0.),vec2(f),1.-u); gl_FragColor=vec4(c,e.x*e.y); }',
    }));
    m.position.set(...at); m.lookAt(0, 0, 0); s.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0, 0.1, 100).texture; pm.dispose();
  return t;
}

/* ---------- post ---------- */
const quadGeo = new THREE.BufferGeometry()
  .setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export class Quad {
  constructor(frag, uniforms, extra = {}) {
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 vUv;\n${frag}`, ...extra });
    this.mesh = new THREE.Mesh(quadGeo, this.m); this.mesh.frustumCulled = false; this.u = uniforms;
  }
  draw(r, target) { r.setRenderTarget(target); r.render(this.mesh, quadCam); }
}
export const TONE = {
  // keeps saturated paint saturated (after Khronos PBR Neutral)
  neutral: `vec3 tone(vec3 c){ const float S=.76, D=.15; float x=min(c.r,min(c.g,c.b)); float o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<S) return c; float d=1.-S; float n=1.-d*d/(p+d-S); c*=n/p; float g=1.-1./(D*(p-n)+1.); return mix(c,vec3(n),g); }`,
  // filmic shoulder for night scenes
  film: `vec3 tone(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537; vec3 b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }`,
};

export class Stage {
  constructor(canvas, o = {}) {
    this.o = { samples: 64, tone: 'neutral', exposure: 1, fov: 30, bloom: 0, live: false, ...o };
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.o.fov, 1, 0.1, 500);
    this.pose = { target: new THREE.Vector3(), az: 0, el: 0, dist: 10, fov: this.o.fov, roll: 0, sx: 0, sy: 0, focus: 0, lens: 0 };
    this.sky = new Sky(this.o.sky); this.skyDirty = true;
    this.count = 0; this.dirty = true; this.scale = 1;
    this.key = null; this.updaters = [];
    this.exposure = { value: this.o.exposure };
    const canFloat = r.extensions.has('EXT_float_blend') && r.extensions.has('EXT_color_buffer_float') && r.extensions.has('OES_texture_float_linear');
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: CAPTURE ? 0 : 4 });
    if (this.o.depth) { const d = this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.minFilter = d.magFilter = THREE.NearestFilter; }
    this.acc = new THREE.WebGLRenderTarget(4, 4, { type: canFloat ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false });
    if (this.o.bloom) this.bloomRT = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.qAdd = new Quad(`uniform sampler2D t; uniform sampler2D b; uniform float bl; uniform float k; uniform float e; ${TONE[this.o.tone]}
      void main(){ vec3 c=texture2D(t,vUv).rgb; if(bl>0.) c=mix(c,texture2D(b,vUv).rgb,bl); gl_FragColor=vec4(tone(max(c,0.)*e),k); }`,
    { t: { value: this.rt.texture }, b: { value: this.bloomRT?.[0].texture || null }, bl: { value: this.o.bloom }, k: { value: 1 }, e: this.exposure },
    { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor });
    this.grade = { value: new THREE.Vector4(0, 1, 0, 0) };
    this.qOut = new Quad(`uniform sampler2D t; uniform vec4 g; float n(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ vec3 c=texture2D(t,vUv).rgb; vec2 q=vUv-.5; c*=1.-g.x*dot(q,q)*2.;
        c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); c+=(n(gl_FragCoord.xy)-.5)/255.; gl_FragColor=vec4(c,1.); }`, { t: { value: this.acc.texture }, g: this.grade });
    if (this.o.bloom) {
      this.qDown = new Quad(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; if(first>0.) c/=1.+max(c.r,max(c.g,c.b))*.08; return c; }
        void main(){ vec3 a=s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)); vec3 b=s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)); vec3 d=s(vec2(0,-2))+s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2));
        gl_FragColor=vec4(a*.125+b*.03125+d*.0625+s(vec2(0))*.125,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
      this.qUp = new Quad(`uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; c+=w*texture2D(t,vUv+vec2(x,y)*px).rgb; } gl_FragColor=vec4(c,k); }`,
        { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.6 } }, { transparent: true, blending: THREE.NormalBlending });
    }
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    if (!COARSE && !REDUCED) addEventListener('pointermove', (e) => { this.pointer.tx = e.clientX / innerWidth * 2 - 1; this.pointer.ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); document.documentElement.classList.add('no-gl'); });
    new ResizeObserver(() => this.resize()).observe(canvas); this.resize();
  }
  setKey({ color = 0xffffff, power = 3, dir = [1, 2, 3], size = 0.12, map = 2048 }) {
    const l = this.key = new THREE.DirectionalLight(color, power);
    l.castShadow = true; l.shadow.mapSize.set(CAPTURE || !lowPower ? map : 1024, CAPTURE || !lowPower ? map : 1024); l.shadow.radius = 2.2; l.shadow.bias = -0.0004;
    l.userData = { dir: new THREE.Vector3(...dir).normalize(), size };
    this.scene.add(l, l.target); return l;
  }
  // what the shadow and sky maps have to cover
  cover(center, radius) {
    if (this.sky.center.distanceTo(center) > radius * 0.002 || Math.abs(this.sky.radius - radius) > radius * 0.002) { this.sky.center.copy(center); this.sky.radius = radius; this.touch(); }
  }
  touch() { this.dirty = true; }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const dpr = CAPTURE ? +(params.get('dpr') || 1) : Math.min(devicePixelRatio || 1, COARSE ? 2 : 2) * this.scale;
    const W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
    if (this.W === W && this.H === H) return;
    this.w = w; this.h = h; this.W = W; this.H = H; this.aspect = w / h;
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    this.rt.setSize(W, H); this.acc.setSize(W, H);
    if (this.bloomRT) { let a = W, b = H; for (const t of this.bloomRT) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); } }
    this.onresize?.(w, h); this.touch();
    if (this.started && !CAPTURE) this.frame();
  }
  applyCamera(i) {
    const p = this.pose, c = this.camera, ce = Math.cos(p.el), se = Math.sin(p.el);
    const fwd = _a.set(Math.sin(p.az) * ce, se, Math.cos(p.az) * ce);
    c.position.copy(p.target).addScaledVector(fwd, p.dist);
    c.up.set(0, 1, 0); c.fov = p.fov; c.aspect = this.W / this.H; c.near = Math.max(p.dist * 0.02, 0.02); c.far = p.dist * 12 + (this.o.far || 200);
    c.lookAt(p.target); if (p.roll) c.rotateZ(p.roll);
    let ox = -p.sx * this.W, oy = p.sy * this.H; // window offset in pixels, x right, y down
    if (i > 0) {
      ox += halton(i, 2) - 0.5; oy += halton(i, 3) - 0.5;
      if (p.lens > 0) {
        c.updateMatrix(); _r.setFromMatrixColumn(c.matrix, 0); _u.setFromMatrixColumn(c.matrix, 1);
        const a = halton(i, 5) * Math.PI * 2, q = Math.sqrt(halton(i, 7)) * p.lens, dx = Math.cos(a) * q, dy = Math.sin(a) * q;
        c.position.addScaledVector(_r, dx).addScaledVector(_u, dy);
        // shear the frustum so the plane in focus does not move
        const hh = Math.tan(THREE.MathUtils.degToRad(p.fov) / 2) * (p.dist + p.focus);
        ox -= dx / (hh * c.aspect) * this.W / 2; oy += dy / hh * this.H / 2;
      }
    }
    c.setViewOffset(this.W, this.H, ox, oy, this.W, this.H);
    c.updateMatrixWorld();
  }
  renderSample(i) {
    const r = this.renderer, s = this.scene;
    this.applyCamera(i);
    if (this.key) {
      const k = this.key, d = _a.copy(k.userData.dir), R = this.sky.radius * (this.keyCover || 1);
      if (i > 0) {
        const a = halton(i, 3) * Math.PI * 2, q = Math.sqrt(halton(i, 2)) * k.userData.size;
        _r.set(-d.z, 0, d.x).normalize(); _u.crossVectors(d, _r);
        d.addScaledVector(_r, Math.cos(a) * q).addScaledVector(_u, Math.sin(a) * q).normalize();
      }
      k.target.position.copy(this.sky.center); k.position.copy(this.sky.center).addScaledVector(d, R * 3);
      const c = k.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 0; c.far = R * 6; c.updateProjectionMatrix();
      k.shadow.normalBias = (R * 2 / k.shadow.mapSize.x) * 1.4; k.shadow.radius = i > 0 ? 1.2 : 2.4;
      k.target.updateMatrixWorld(); k.updateMatrixWorld();
      if (i > 0 || this.skyDirty) r.shadowMap.needsUpdate = true;
    }
    if (i > 0 || this.skyDirty) { this.sky.render(r, s, i); this.skyDirty = i > 0; }
    this.prerender?.(i);
    r.setRenderTarget(this.rt); r.render(s, this.camera);
    if (this.o.bloom) {
      let src = this.rt;
      this.bloomRT.forEach((t, n) => { this.qDown.u.t.value = src.texture; this.qDown.u.px.value.set(1 / src.width, 1 / src.height); this.qDown.u.first.value = n === 0 ? 1 : 0; this.qDown.draw(r, t); src = t; });
      r.autoClear = false;
      for (let n = this.bloomRT.length - 1; n > 0; n--) { const a = this.bloomRT[n], b = this.bloomRT[n - 1]; this.qUp.u.t.value = a.texture; this.qUp.u.px.value.set(1 / a.width, 1 / a.height); this.qUp.draw(r, b); }
      r.autoClear = true;
    }
    this.qAdd.u.k.value = 1 / (this.count + 1);
    r.autoClear = false; this.qAdd.draw(r, this.acc); r.autoClear = true;
    this.count++;
  }
  present(dt = 0) {
    this.qOut.draw(this.renderer, null);
    // anything that never rests is drawn over the settled picture, tested against its depth
    if (this.overlay) { const r = this.renderer; this.applyCamera(0); r.autoClear = false; r.setRenderTarget(null); this.overlay.draw(r, this.camera, dt); r.autoClear = true; }
  }
  // one tick: call updaters, draw whatever the state needs
  frame(dt = 1 / 60) {
    shared.uTime.value += dt;
    const p = this.pointer; const px = p.x, py = p.y; p.x = damp(p.x, p.tx, 4, dt); p.y = damp(p.y, p.ty, 4, dt);
    if (Math.abs(p.x - px) + Math.abs(p.y - py) < 0.0004) { p.x = px; p.y = py; }
    for (const f of this.updaters) if (f(dt)) this.dirty = true;
    if (this.dirty) { this.count = 0; this.dirty = false; this.skyDirty = true; this.renderSample(0); this.adapt(dt); }
    else if (this.count < this.o.samples) { this.skyDirty = true; this.renderSample(this.count); }
    else if (!this.overlay?.live()) return;
    this.present(dt); this.renderer.info.reset();
  }
  adapt(dt) {
    if (CAPTURE || document.hidden) return;
    this.slow = (this.slow ?? 16) * 0.94 + Math.min(dt * 1000, 100) * 0.06; this.seen = (this.seen || 0) + 1;
    if (this.seen < 40) return;
    if (this.slow > 24 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale * 0.82); this.seen = 0; this.resize(); }
    else if (this.slow < 12 && this.scale < 1) { this.scale = Math.min(1, this.scale * 1.1); this.seen = 0; this.resize(); }
  }
  start() {
    this.started = true; let last = performance.now();
    if (CAPTURE) {
      window.__shot = (samples = 1) => { for (let k = 0; k < 3; k++) this.updaters.forEach((f) => f(CAPTURE ? 10 : 0.1)); this.count = 0; this.dirty = false; this.skyDirty = true; for (let i = 0; i < samples; i++) { this.skyDirty = true; this.renderSample(i); } this.present(); return this.renderer.info.render; };
      return;
    }
    const loop = (n) => { requestAnimationFrame(loop); const dt = Math.min((n - last) / 1000, 0.1); last = n; if (!document.hidden) this.frame(dt); };
    requestAnimationFrame(loop);
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
