import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Stage, shared, tune, makeEnv, clamp, mix, smooth, smoother, damp, standins, REDUCED, CAPTURE } from '../lib/stage.js';
import { Track, poseAt } from '../lib/track.js';
import { Rain } from './rain.js';
import { Sound } from './sound.js';

const $ = (s) => document.querySelector(s), base = import.meta.env.BASE_URL === './' ? '../' : '/', root = document.documentElement;
let stage;
try { stage = new Stage($('#gl'), { fov: 26, samples: 64, tone: 'film', bloom: 0.055, depth: true, sky: { size: 1024, axis: new THREE.Vector3(-0.1, 1, 0.1), spread: 1.04 }, far: 400 }); }
catch (e) { root.classList.add('no-gl'); throw e; }
const { scene, renderer } = stage, V3 = THREE.Vector3, Col = (r, g, b) => new THREE.Color(r, g, b);
stage.grade.value.x = 0.35;

/* weather: two skies, one number between them */
const DUSK = { fog: Col(0.118, 0.150, 0.170), top: Col(0.040, 0.054, 0.068), glow: Col(0.13, 0.155, 0.165) }, DAWN = { fog: Col(0.205, 0.198, 0.212), top: Col(0.034, 0.078, 0.128), glow: Col(0.92, 0.47, 0.20) };
scene.fog = new THREE.Fog(DUSK.fog.clone(), 20, 70); shared.uBounce.value.setRGB(0.03, 0.036, 0.04);
scene.environment = makeEnv(renderer, { sky: 0x8fa9b8, ground: 0x1c2226, gain: 0.74, panels: [
  { at: [-9, 5, -8], size: [16, 5], power: 2.6, color: 0xc4dbe6, soft: 0.45 }, { at: [2, 12, 3], size: [18, 12], power: 0.62, color: 0xbfd2dc, soft: 0.5 }, { at: [10, 5, 8], size: [5, 8], power: 0.75, color: 0xcfe0e8, soft: 0.45 },
] });
stage.setKey({ color: 0xbfd6e4, power: 1.9, dir: [-0.5, 1, 0.42], size: 0.34 });
const dome = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: DUSK.fog.clone() }, b: { value: DUSK.top.clone() }, c: { value: DUSK.glow.clone() }, k: { value: 0 } },
  vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 p; uniform vec3 a,b,c; uniform float k; float h(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); } float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } float f(vec2 q){ float s=0.,w=.5; for(int i=0;i<5;i++){ s+=w*n(q); q=q*2.03+3.1; w*=.5; } return s; }
    void main(){ vec3 d=normalize(p); float y=max(d.y,0.); vec3 s=mix(a,b,pow(smoothstep(0.,.62,y),.72)); vec2 q=d.xz/(y+.22); float cl=f(q*1.35+vec2(1.7,.3)); float band=smoothstep(.02,.28,y);
      s*=mix(1.,mix(.74,1.30,smoothstep(.30,.72,cl)),band*(1.-k*.4)); float g=pow(max(dot(d,normalize(vec3(-.52,.10,-.84))),0.),mix(3.,15.,k)); s+=c*g*mix(.18,.62,k)*(1.-smoothstep(0.,.5,y)*.6); s=mix(s,mix(s,c*.8,.5),k*smoothstep(.52,.75,cl)*band*g); gl_FragColor=vec4(s,1.); }` }));
dome.renderOrder = -10; dome.layers.set(1); stage.camera.layers.enable(1); scene.add(dome);

/* materials */
const std = (o) => new THREE.MeshPhysicalMaterial(o), lamp = { value: Col(1.0, 0.52, 0.2) }, lampAt = { value: new V3(2.92, 3.52, -0.32) }, open = { value: 0 }, glow = { value: 1 }, fogN = { value: 20 }, fogF = { value: 70 };
const inside = { uniforms: { uLamp: lamp, uLampAt: lampAt, uOpen: open }, pars: 'uniform vec3 uLamp,uLampAt; uniform float uOpen;', light: `{ vec3 l=uLampAt-vWPos; float d2=dot(l,l); l/=sqrt(d2); vec3 wn=inverseTransformDirection(normal,viewMatrix); reflectedLight.directDiffuse+=diffuseColor.rgb*uLamp*(max(dot(wn,l),0.)*.8+.10)*1.9/(d2+.5)*uOpen; }` };
const GRAIN = (along, across) => `{ float n=fbm(${along}*.9+vec3(2.)); float g=fbm(vec3(${across}*46.,dot(vOPos,vec3(0.,.7,-.7))*2.2,n*3.)); diffuseColor.rgb*=.62+.72*g; }`;
const M = {
  render: tune(std({ color: Col(0.80, 0.775, 0.70), roughness: 0.82 }), { key: 'e-render', brush: { scale: [22, 22, 22], amount: 0.10 },
    color: '{ float n=fbm(vOPos*vec3(1.3,.55,1.3)); float wet=smoothstep(1.1,.1,vOPos.y-n*.9)*.5+smoothstep(.45,.75,fbm(vOPos*vec3(3.1,.35,3.1)+4.))*.22; diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.44,.42),wet)*(.90+.2*n); }' }),
  stone: tune(std({ color: Col(0.23, 0.225, 0.21), roughness: 0.55 }), { key: 'e-stone', grain: [7, 0.3], brush: { scale: [18, 18, 18], amount: 0.14 }, color: 'diffuseColor.rgb*=.72+.6*fbm(vOPos*5.);' }),
  brick: tune(std({ color: Col(0.30, 0.115, 0.07), roughness: 0.6 }), { key: 'e-brick', brush: { scale: [24, 24, 24], amount: 0.12 },
    color: `{ vec3 an=abs(vONor); float u=an.x>an.z?vOPos.z:vOPos.x; float r=floor(vOPos.y/.078), v=fract(vOPos.y/.078); u=u/.226+.5*mod(r,2.); float c=floor(u); u=fract(u); float w=max(fwidth(vOPos.y)/.078,.02); float m=smoothstep(.10-w,.10+w,v)*smoothstep(.035-w*.4,.035+w*.4,u); if(an.y>.6) m=1.;
      float t=h31(vec3(c,r,an.x>an.z?3.:7.)); vec3 b=diffuseColor.rgb*(.55+.85*t)*mix(vec3(1.),vec3(.62,.75,.9),step(.86,t)); b*=.8+.45*fbm(vOPos*14.); diffuseColor.rgb=mix(vec3(.20,.19,.175),b,m)*mix(1.,.55,smoothstep(5.9,6.4,vOPos.y)); }` }),
  slate: tune(std({ color: Col(0.060, 0.072, 0.086), roughness: 0.36, clearcoat: 0.75, clearcoatRoughness: 0.16 }), { key: 'e-slate', ...inside, brush: { scale: [16, 7, 40], amount: 0.13 }, grain: [11, 0.2],
    color: `{ float s=vSeed; vec3 t=mix(vec3(.90,1.,1.10),mix(vec3(1.12,.98,1.10),vec3(.92,1.08,1.),step(.6,fract(s*7.))),step(.62,fract(s*13.))); diffuseColor.rgb*=t*(.58+.95*fract(s*31.))*(.78+.45*fbm(vOPos*9.+s*40.)); }` }),
  clay: tune(std({ color: Col(0.20, 0.085, 0.052), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25 }), { key: 'e-clay', grain: [9, 0.2], color: 'diffuseColor.rgb*=(.7+.5*fbm(vOPos*7.+vSeed*20.))*(.75+.5*fract(vSeed*17.));' }),
  lead: tune(std({ color: Col(0.30, 0.325, 0.35), metalness: 0.7, roughness: 0.42 }), { key: 'e-lead', grain: [6, 0.3] }),
  iron: tune(std({ color: Col(0.020, 0.024, 0.028), roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 }), { key: 'e-iron' }),
  timber: tune(std({ color: Col(0.50, 0.315, 0.165), roughness: 0.68 }), { key: 'e-timber', ...inside, color: GRAIN('vOPos', 'vOPos.x') }),
  batten: tune(std({ color: Col(0.54, 0.345, 0.185), roughness: 0.68 }), { key: 'e-batten', ...inside, color: 'diffuseColor.rgb*=.66+.66*fbm(vec3(vOPos.x*1.6,vOPos.y*70.,vOPos.z*70.));' }),
  joinery: tune(std({ color: Col(0.56, 0.565, 0.53), roughness: 0.42, clearcoat: 0.3 }), { key: 'e-join' }),
  door: tune(std({ color: Col(0.018, 0.050, 0.066), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 }), { key: 'e-door' }),
  wool: tune(std({ color: Col(0.72, 0.50, 0.17), roughness: 1 }), { key: 'e-wool', ...inside, brush: { scale: [60, 60, 60], amount: 0.8 }, color: 'diffuseColor.rgb*=.62+.7*fbm(vOPos*24.);' }),
  felt: tune(std({ color: Col(0.20, 0.265, 0.30), roughness: 0.5, side: THREE.DoubleSide }), { key: 'e-felt', ...inside, grain: [9, 0.2], color: 'diffuseColor.rgb*=.86+.24*fbm(vOPos*vec3(2.,7.,7.));' }),
  brass: tune(std({ color: Col(0.86, 0.6, 0.26), metalness: 1, roughness: 0.3 }), { key: 'e-brass' }),
  // a lit room behind each pane: brighter low in the middle, curtains at the sides
  lit: new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), k: glow }, vertexShader: 'varying vec3 o; varying float vFogDepth; void main(){ o=position; vec4 m=modelViewMatrix*vec4(position,1.); vFogDepth=-m.z; gl_Position=projectionMatrix*m; }',
    fragmentShader: `varying vec3 o; varying float vFogDepth; uniform float k; uniform vec3 fogColor; uniform float fogNear,fogFar; void main(){ bool side=abs(o.x)>3.; vec2 c=side?vec2(0.,o.y>2.8?3.72:1.42):vec2(abs(o.x)<.8?0.:sign(o.x)*2.35,abs(o.x)<.8?1.9:1.42); vec2 q=vec2((side?o.z:o.x)-c.x,o.y-c.y); float hw=side?(o.y>2.8?.43:.55):.47;
      float cur=smoothstep(hw*.50,hw*.86,abs(q.x)+.02*sin(o.y*9.)); float fold=.75+.25*sin(q.x*95.); vec3 room=mix(vec3(3.9,1.75,.56),vec3(1.7,.62,.17),smoothstep(-.1,.55,q.y+.25*abs(q.x))); vec3 col=mix(room,vec3(1.55,.60,.19)*fold,cur); if(!side&&abs(o.x)<.8) col=vec3(2.5,1.1,.36); gl_FragColor=vec4(mix(col*k,fogColor,smoothstep(fogNear,fogFar,vFogDepth)),1.); }` }),
  ground: tune(std({ color: Col(0.050, 0.054, 0.055), roughness: 0.62, envMapIntensity: 0.9, transparent: true, fog: false }), { key: 'e-ground', brush: { scale: [7, 7, 7], amount: 0.3 }, uniforms: { uGlow: glow, uNear: fogN, uFarF: fogF }, pars: 'uniform float uGlow,uNear,uFarF;', color: 'diffuseColor.rgb*=.55+.9*fbm(vOPos*vec3(1.,1.,1.)*2.2);',
    // what the windows throw across the wet ground
    light: `{ vec3 e=vec3(0.); vec4 W[4]=vec4[4](vec4(-2.35,1.42,2.62,1.1),vec4(2.35,1.42,2.62,1.1),vec4(0.,1.9,2.62,.35),vec4(3.52,1.42,0.,1.25)); for(int i=0;i<4;i++){ vec3 l=W[i].xyz-vWPos; float d2=dot(l,l); l/=sqrt(d2); float c=max(i==3?-l.x:-l.z,0.); e+=W[i].w*c*c*max(l.y,0.)/d2; } reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.50,.17)*e*9.*uGlow; diffuseColor.a=1.-smoothstep(uNear*.9,uFarF,distance(vWPos,cameraPosition)); }` }),
  water: tune(std({ color: Col(0.55, 0.78, 0.88), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, emissive: Col(0.42, 0.72, 0.86), emissiveIntensity: 1.15 }), { key: 'e-water' }),
};

/* geometry of the slope: s runs up from the eaves, n out of the roof */
const R2 = Math.SQRT1_2, SL = 4.313, N = new V3(0, R2, R2), sl = (x, s, n, side = 1) => new V3(x, 2.25 + (s + n) * R2, side * (3.05 + (n - s) * R2));
const L = {}, slates = [], ridge = { y: 5.4 }; const SX = 0.2505, HOLE = { c: 18, x: 0 };
const ground = new THREE.Mesh(new THREE.PlaneGeometry(320, 320).rotateX(-Math.PI / 2), M.ground); ground.receiveShadow = true; scene.add(ground);
const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(90210);

async function build() {
  const load = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tex = new THREE.TextureLoader();
  const [h, r, t] = await Promise.all([load.loadAsync(`${base}models/house.glb`), load.loadAsync(`${base}models/room.glb`), tex.loadAsync(`${base}textures/room.webp`)]);
  const P = {}; for (const o of [...h.scene.children]) { o.removeFromParent(); P[o.name] = o; o.traverse((m) => { if (m.isMesh) { m.material = (o.name === 'battens' && M.batten) || M[m.material.name] || M.stone; m.castShadow = m.receiveShadow = true; } }); }
  for (const n of ['walls', 'joinery', 'panes', 'chimney', 'gutters', 'boards', 'rafters']) scene.add(P[n]);
  for (const n of ['battens', 'membrane', 'insulation']) { L[n] = P[n]; scene.add(P[n]); P[n].userData.x = []; P[n].traverse((m) => { if (m.isMesh) { m.frustumCulled = false; P[n].userData.x.push([m.geometry.attributes.position, m.geometry.attributes.position.array.slice()]); } }); }
  // the flashing on the opening side leaves with the slates
  const f = P.flashing, src = f.geometry.toNonIndexed(), pa = src.attributes.position, na = src.attributes.normal, half = [[[], []], [[], []]];
  for (let i = 0; i < pa.count; i += 3) { const k = pa.getZ(i) + pa.getZ(i + 1) + pa.getZ(i + 2) > 0 ? 0 : 1; for (let j = 0; j < 3; j++) { half[k][0].push(pa.getX(i + j), pa.getY(i + j), pa.getZ(i + j)); half[k][1].push(na.getX(i + j), na.getY(i + j), na.getZ(i + j)); } }
  L.flash = half.map(([p, n]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); const m = new THREE.Mesh(g, M.lead); m.castShadow = m.receiveShadow = true; scene.add(m); return m; });
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; L.room = r.scene.children[0]; L.room.removeFromParent(); L.room.material = new THREE.MeshBasicMaterial({ map: t, color: Col(2.5, 2.35, 2.2) }); L.room.material.onBeforeCompile = (q) => {
    // the saucepan bakes to a white blob beside the lamp; give it back its metal
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 o;').replace('#include <begin_vertex>', '#include <begin_vertex>\no=position;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 o;').replace('#include <map_fragment>', `#include <map_fragment>\n{ vec2 p=o.xz-vec2(1.77,.86); float r=length(p); if(r<.1365&&o.y>3.2205&&o.y<3.37){ float a=atan(p.y,p.x); float s=.5+.5*sin(a*2.+1.1); float wall=smoothstep(.110,.120,r); vec3 m=mix(vec3(.020,.026,.030),vec3(.10,.085,.068)+vec3(.42,.27,.14)*s*s*s,wall); m+=vec3(.5,.36,.2)*smoothstep(.121,.128,r)*smoothstep(3.350,3.358,o.y); diffuseColor.rgb=m; } }`);
  }; scene.add(L.room);
  // slates: laid course by course, each tail resting on the two courses under it
  const k = 0.0375, bins = [[], [], []];
  for (const side of [1, -1]) for (let c = 0; c < 22; c++) { const tail = -0.05 + 0.2 * c, len = Math.min(0.5, SL - 0.008 - tail), odd = c % 2; for (let i = -16; i <= 16; i++) {
    let x = i * SX + (odd ? SX / 2 : 0), w = 1; const e = 3.76; if (Math.abs(x) - SX / 2 > e - 0.03) continue; if (Math.abs(x) + SX / 2 > e + 0.01) { const a = Math.sign(x) * (Math.abs(x) - SX / 2), b = Math.sign(x) * e; w = Math.abs(b - a) / SX; x = (a + b) / 2; if (w < 0.15) continue; }
    if (x > -2.87 && x < -2.13 && tail > SL - 0.52) continue; const kind = Math.floor(rnd() * 3), o = { side, c, x, s: tail + len / 2, w, h: len / 0.5, n: 0.037 + k * len / 2, j: [(rnd() - 0.5) * 0.005, (rnd() - 0.5) * 0.007, (rnd() - 0.5) * 0.016, rnd() * 0.0016], r: rnd(), r2: rnd() }; if (side > 0 && c === HOLE.c && Math.abs(x - 0.62) < SX / 2) { HOLE.x = x; o.slip = true; } bins[kind].push(o); } }
  bins.forEach((b, i) => { const m = new THREE.InstancedMesh(P[`slate${i}`].geometry, M.slate, b.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; b.forEach((o, j) => { o.m = m; o.i = j; slates.push(o); }); scene.add(m); });
  L.slates = [...new Set(slates.map((o) => o.m))]; const card = new THREE.BoxGeometry(0.248, 0.5, 0.0075).translate(0, 0, 0.00375); for (const mesh of L.slates) standins.push({ mesh, lo: card });
  L.ridge = new THREE.InstancedMesh(P.ridge.geometry, M.clay, 17); L.ridge.castShadow = L.ridge.receiveShadow = true; L.ridge.frustumCulled = false; scene.add(L.ridge);
  leak();
}

/* the leak: one path, in the order water would take it */
const RX = -3.54 + 0.4425 * 12, LEAK = {};
function leak() {
  const x = HOLE.x, p = [sl(x, 3.72, 0.055), sl(x, 3.69, 0.03), sl(x, 3.655, 0.017), sl(x + 0.02, 3.628, 0.016)];
  for (let i = 1; i < 12; i++) p.push(sl(mix(x + 0.02, RX, i / 12), 3.624 + 0.004 * Math.sin(i * 2.3), 0.018));
  p.push(sl(RX, 3.622, 0.017), sl(RX + 0.008, 3.60, 0.004), sl(RX + 0.03, 3.56, -0.02), sl(RX + 0.034, 3.50, -0.075), sl(RX + 0.034, 3.43, -0.118), sl(RX + 0.034, 3.38, -0.134)); for (let i = 1; i <= 7; i++) p.push(sl(RX + 0.034, mix(3.38, 2.95, i / 7), -0.14 + 0.007 * Math.sin(i * 1.7) - (i === 7 ? 0.012 : 0)));
  const c = new THREE.CatmullRomCurve3(p, false, 'centripetal'); LEAK.curve = c; LEAK.seg = 420; LEAK.tube = new THREE.Mesh(new THREE.TubeGeometry(c, LEAK.seg, 0.0145, 10), M.water); LEAK.tube.castShadow = true; LEAK.tube.frustumCulled = false; const ball = new THREE.SphereGeometry(0.03, 24, 16);
  const glass = tune(M.water.clone(), { key: 'e-glass' }); glass.emissiveIntensity = 0.42; glass.color.setRGB(0.34, 0.5, 0.58); LEAK.head = new THREE.Mesh(ball, M.water); LEAK.drops = [0, 1, 2].map(() => { const m = new THREE.Mesh(ball, glass); scene.add(m); return m; }); LEAK.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 48).rotateX(Math.PI / 2), M.water); LEAK.from = p[p.length - 1].clone(); LEAK.to = 3.285; scene.add(LEAK.tube, LEAK.head, LEAK.ring);
  const d = Math.hypot(LEAK.from.x - p[0].x, LEAK.from.z - p[0].z); $('#far').textContent = `${d.toFixed(1)} metres`;
}
function drip(u) {
  const run = clamp(u / 0.74), on = u > 0.001; LEAK.tube.visible = on; LEAK.tube.geometry.setDrawRange(0, Math.floor(run * LEAK.seg) * 60); LEAK.head.visible = on; LEAK.head.position.copy(LEAK.curve.getPointAt(Math.max(run, 0.0001)));
  // it gathers under the rafter, lets go, and falls the last metre
  const f = (u - 0.76) / 0.24; LEAK.drops.forEach((m, i) => { const g = f * 1.7 - i * 0.34; m.visible = g > 0 && g < 1; const y = g * g; m.position.set(LEAK.from.x, mix(LEAK.from.y - 0.03, LEAK.to, y), LEAK.from.z); m.scale.set(1 - 0.14 * g, 1 + 0.35 * g, 1 - 0.14 * g); });
  const r = clamp((f * 1.7 - 1) / 0.6); LEAK.ring.visible = r > 0 && r < 1; LEAK.ring.position.set(LEAK.from.x, LEAK.to + 0.004, LEAK.from.z); LEAK.ring.scale.setScalar(Math.max(0.105 * r, 1e-3));
}

/* pose the roof: how far each layer has risen, and how far across each has been cut back */
const m4 = new THREE.Matrix4(), bas = new THREE.Matrix4(), q0 = [1, -1].map((s) => new THREE.Quaternion().setFromRotationMatrix(bas.makeBasis(new V3(s, 0, 0), new V3(0, R2, -s * R2), new V3(0, R2, s * R2)))), q1 = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new V3(), v0 = new V3();
let was = '';
function clip(o, cut) { if (o.userData.cut === cut) return; o.userData.cut = cut; for (const [a, src] of o.userData.x) { const d = a.array; for (let i = 0; i < d.length; i += 3) d[i] = Math.min(src[i], cut); a.needsUpdate = true; } }
function roof(e, cut, mend) {
  const key = [e, cut, mend].map((v) => v.toFixed(5)).join(); if (key === was) return false; const first = was === ''; was = key;
  const rise = (a, b) => smoother(a, b, e);
  for (const o of slates) {
    let s = o.s + o.j[1], x = o.x + o.j[0], n = o.n + o.j[3], rz = o.j[2], tx = 0, k = 1; if (o.side < 0 && !first) continue;
    if (o.slip) { const g = 1 - mend; s -= 0.33 * g; rz += 0.21 * g; x += 0.05 * g; n += 0.024 * g; }
    if (o.side > 0) {
      const d = o.c / 22 * 0.42 + o.r * 0.08, a = smoother(d * 0.6, d * 0.6 + 0.62, e); n += a * 2.55; tx = Math.sin(a * Math.PI) * (o.r - 0.5) * 0.5; rz += Math.sin(a * Math.PI) * (o.r2 - 0.5) * 0.35;
      // cut back: slates beyond the line are lifted off one by one, nearest the edge last
      if (cut > 0) { const far = (o.x - 0.80) / 3; if (far > 0) { const g = smoother(0.02 + (1 - far) * 0.38, 0.42 + (1 - far) * 0.42, cut); n += g * (1.9 + o.r); s += g * 0.7; tx += g * (o.r2 - 0.5) * 1.6; rz += g * (o.r - 0.5) * 1.2; k = 1 - smoother(0.45, 1, g); } }
    }
    eu.set(-0.0375 + tx, 0, rz); q1.copy(q0[o.side > 0 ? 0 : 1]).multiply(_q.setFromEuler(eu)); o.m.setMatrixAt(o.i, m4.compose(sl(x, s, n, o.side), q1, sc.set(o.w * k, o.h * k, k || 1e-4)));
  }
  for (const m of L.slates) m.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < 17; i++) { const a = smoother(i / 17 * 0.25, i / 17 * 0.25 + 0.6, e), x = -3.55 + i * 0.4438, b = cut * smooth(0.6, 1.0, x); eu.set(0, 0, 0); L.ridge.setMatrixAt(i, m4.compose(v0.set(x, ridge.y + a * 2.35 + b * 1.6, a * 0.9), q1.setFromEuler(eu), sc.setScalar(1 - smoother(0.5, 1, b)))); } L.ridge.instanceMatrix.needsUpdate = true;
  L.flash[0].position.copy(N).multiplyScalar(rise(0, 0.75) * 2.55);
  L.battens.position.copy(N).multiplyScalar(rise(0.10, 0.86) * 1.95); L.membrane.position.copy(N).multiplyScalar(rise(0.18, 0.93) * 1.36); L.insulation.position.copy(N).multiplyScalar(rise(0.26, 1) * 0.752 - 0.034);
  clip(L.battens, mix(3.71, 2.35, smoother(0.2, 0.8, cut))); clip(L.membrane, mix(3.61, RX, smoother(0.25, 0.9, cut))); clip(L.insulation, mix(3.60, 1.31, smoother(0.3, 1, cut)));
  open.value = Math.max(e, cut); L.room.visible = open.value > 0.001; return true;
}
const _q = new THREE.Quaternion();

/* rain, drawn live over all of it */
const rain = new Rain(stage), sound = new Sound(); stage.overlay = rain; stage.prerender = (i) => { if (i === 0) rain.reflect(renderer, scene, stage.camera, [ground]); };

/* the headline is painted into the sky so rain can fall in front of it */
const pad = 24, ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const signs = [...document.querySelectorAll('.sky')].map((el, i) => { const cv = document.createElement('canvas'), t = new THREE.CanvasTexture(cv); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; rain.u.uText.value[i] = t; return { el, cv, t }; }); let painted = false;
function paint() {
  const k = stage.H / stage.h; painted = true;
  for (const { el, cv, t } of signs) {
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el), g = cv.getContext('2d'), W = Math.ceil((b.width + pad * 2) * k), H = Math.ceil((b.height + pad * 2) * k); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; t.dispose(); } else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); }
    g.setTransform(k, 0, 0, k, 0, 0); g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; const n = el.firstChild, s = n.data, r = document.createRange(), fm = g.measureText('Rg'), asc = fm.fontBoundingBoxAscent, h = asc + fm.fontBoundingBoxDescent;
    // glyph by glyph, where the page itself has set them
    for (let i = 0; i < s.length; i++) { if (s[i] === ' ') continue; r.setStart(n, i); r.setEnd(n, i + 1); const c = r.getBoundingClientRect(); g.fillText(s[i], c.left - b.left + pad, c.top - b.top + pad + (c.height - h) / 2 + asc); }
    t.needsUpdate = true;
  }
  ink.fillStyle = getComputedStyle(root).getPropertyValue('--chalk'); ink.fillRect(0, 0, 1, 1); const p = ink.getImageData(0, 0, 1, 1).data; rain.u.uInk.value.setRGB(p[0] / 255, p[1] / 255, p[2] / 255, THREE.LinearSRGBColorSpace);
}
function placeSigns() { const k = stage.H / stage.h, on = rain.u.uTextOn.value; signs.forEach(({ el }, i) => { const b = el.getBoundingClientRect(); rain.u.uRect.value[i].set((b.left - pad) * k, (b.top - pad) * k, (b.width + pad * 2) * k, (b.height + pad * 2) * k); on.setComponent(i, b.bottom > -pad && b.top < stage.h + pad ? +(el._o ?? 1) : 0); }); }

// drops keep off the words
const texts = [...document.querySelectorAll('.bar a, .bar button, main p, main h2:not(.sky), dl, .layers li, .acts > *')];
function hush() { const k = stage.H / stage.h, q = rain.u.uQuiet.value; let n = 0; for (const el of texts) { if (n > 7) break; const b = el.getBoundingClientRect(); if (b.bottom < 0 || b.top > stage.h || !b.width) continue; q[n++].set(b.left * k, b.top * k, b.width * k, b.height * k); } for (; n < 8; n++) q[n].set(-1e5, -1e5, 0, 0); }

/* camera */
const fit = (w, h) => Math.max(w / (0.46174 * stage.aspect), h / 0.46174); let list, tall = 0;
function frame() {
  const k = tall = smooth(1.3, 0.72, stage.aspect);
  list = [
    { at: [0.1, 3.2, 0], az: 0.56, el: 0.060, dist: mix(fit(16.4, 11.8), fit(9.4, 13.5), k), fov: 26, sx: 0, sy: mix(-0.024, -0.03, k), lens: 0.03, cover: [0, 3.1, 0, 6.1] },
    { at: [0.7, 3.7, 0.4], az: 0.86, el: 0.015, dist: mix(fit(12.4, 7.6), fit(8.2, 9), k), fov: 26, sx: mix(0.135, 0, k), sy: mix(-0.02, -0.115, k), lens: 0.03, cover: [0, 3.1, 0, 6.1] },
    { at: [0, 4.45, 1.3], az: 0.98, el: 0.20, dist: mix(fit(14.6, 9.6), fit(10.4, 13), k), fov: 26, sx: mix(-0.02, -0.075, k), sy: mix(0.035, 0.07, k), lens: 0, cover: [0, 3.9, 0.9, 7.3] },
    { at: [1.35, 4.12, 0.75], az: 0.50, el: 0.50, dist: mix(fit(5.0, 3.5), fit(2.9, 4.4), k), fov: 26, sx: mix(0.075, 0, k), sy: mix(0.05, 0.19, k), lens: 0.012, cover: [0.3, 3.4, 0.3, 5.9] },
    { at: [0.1, 3.2, 0], az: 0.40, el: 0.10, dist: mix(fit(16.2, 10.6), fit(9.4, 13.5), k), fov: 26, sx: mix(-0.185, 0, k), sy: mix(-0.06, 0.235, k), lens: 0.03, cover: [0, 3.1, 0, 6.1] },
    { at: [0.1, 3.2, 0], az: 0.72, el: 0.055, dist: mix(fit(17.5, 11), fit(10.4, 14), k), fov: 26, sx: mix(0.15, 0, k), sy: mix(-0.10, -0.02, k), lens: 0.03, cover: [0, 3.1, 0, 6.1] },
  ];
}
frame(); stage.onresize = () => { frame(); if (painted) paint(); };

/* you can stop the rain: hold the picture, or press the button. While it hangs, drag to walk round the house */
const hand = { down: false, held: false, stop: false, az: 0, v: 0, el: 0, x: 0, y: 0, moved: 0 }, canvas = stage.canvas, stopB = $('#stop');
const stopped = () => hand.stop || hand.held; const say = () => { stopB.textContent = hand.stop ? 'Let it rain' : 'Stop the rain'; stopB.setAttribute('aria-pressed', String(hand.stop)); };
canvas.addEventListener('pointerdown', (e) => { if (e.button) return; Object.assign(hand, { down: true, held: true, x: e.clientX, y: e.clientY, v: 0 }); canvas.setPointerCapture(e.pointerId); canvas.classList.add('held'); });
canvas.addEventListener('pointermove', (e) => { if (!hand.down) return; const dx = (e.clientX - hand.x) / stage.w; hand.x = e.clientX; hand.az -= dx * 3.4; hand.v = mix(hand.v, -dx * 3.4 * 60, 0.4); hand.el = clamp(hand.el + (e.clientY - hand.y) / stage.h * 0.9, -0.05, 0.55); hand.y = e.clientY; stage.touch(); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, () => { hand.down = hand.held = false; canvas.classList.remove('held'); });
if (REDUCED) stopB.remove(); // it already hangs still
stopB.addEventListener('click', () => { hand.stop = !hand.stop; say(); });
$('#sound').addEventListener('click', (e) => { const on = sound.toggle(); e.currentTarget.setAttribute('aria-pressed', String(on)); e.currentTarget.textContent = on ? 'Mute the rain' : 'Hear the rain'; });

/* one clock */
const track = new Track(), labels = [...document.querySelectorAll('.layers li')], cc = new V3(), pv = new V3(); let ang = '', sun = -1;
const TAGS = { slate: 2.55, batten: 1.95, membrane: 1.36, wool: 0.66, rafter: -0.08 };
function tick(dt) {
  let moved = track.step(dt); const t = track.t, u = track.u, p = stage.pointer, P = stage.pose; poseAt(list, t, P);
  // hand on the house: free turn while near the top, eased home as the story takes over
  if (!hand.down) { hand.az += hand.v * dt; hand.v *= Math.exp(-dt * 3.2); if (Math.abs(hand.v) < 1e-3) hand.v = 0; if (!stopped()) { hand.az = Math.atan2(Math.sin(hand.az), Math.cos(hand.az)); hand.az = damp(hand.az, 0, 1.5, dt); hand.el = damp(hand.el, 0, 1.5, dt); if (Math.abs(hand.az) < 2e-4) hand.az = 0; if (Math.abs(hand.el) < 2e-4) hand.el = 0; } }
  const reach = 1 - smooth(0.1, 0.8, t) * (1 - smooth(4.2, 4.9, t)); P.az += hand.az * reach + p.x * 0.05; P.el = clamp(P.el + hand.el * reach - p.y * 0.018, 0.008, 1.4);
  const a = `${P.az.toFixed(5)},${P.el.toFixed(5)}`; if (a !== ang) { ang = a; moved = true; }
  if (hand.stop && t > 0.6) { hand.stop = false; say(); }
  // roof
  const e = smoother(0.02, 0.62, u[2]) * (t >= 1.9 ? 1 : 0) * (1 - smoother(2.08, 2.8, t)), cut = smoother(2.25, 2.98, t) * (1 - smoother(3.1, 3.72, t)), mend = smoother(3.05, 3.4, t);
  if (roof(e, cut, mend)) moved = true; const du = t > 2.9 && t < 3.6 ? smooth(0.04, 0.92, u[3]) * (1 - smooth(3.02, 3.16, t)) : 0; if (du !== LEAK.was) { LEAK.was = du; drip(du); moved = true; }
  // time runs, slows to nothing, and picks up again once the roof is shut
  const slow = smoother(0.35, 1.0, t) * 0.86 + 0.14 * smooth(0.0, 0.35, u[1]), go = REDUCED ? 0 : Math.max(1 - slow, smoother(3.55, 4.0, t)), wantF = stopped() ? 0 : go;
  rain.flow = damp(rain.flow, wantF, CAPTURE ? 99 : stopped() ? 7 : 4, dt); if (Math.abs(rain.flow - wantF) < 1e-3) { if (rain.flow !== wantF) moved = true; rain.flow = wantF; }
  const clear = smoother(4.15, 4.95, t); rain.amount = (1 - clear) * (1 - 0.72 * smooth(2.3, 2.9, t) * (1 - smooth(3.1, 3.6, t))); rain.lift = e * 2.55; rain.wet = 1; rain.skins[0].visible = open.value < 0.004;
  if (clear !== sun) {
    sun = clear; const k = clear, f = scene.fog.color.lerpColors(DUSK.fog, DAWN.fog, k), D = dome.material.uniforms; D.a.value.copy(f); D.b.value.lerpColors(DUSK.top, DAWN.top, k); D.c.value.lerpColors(DUSK.glow, DAWN.glow, k); D.k.value = k;
    stage.key.color.setRGB(mix(0.52, 1, k), mix(0.67, 0.66, k), mix(0.77, 0.38, k)); stage.key.intensity = mix(1.9, 3.4, k); stage.key.userData.dir.set(mix(-0.5, -0.95, k), mix(1, 0.42, k), mix(0.42, 0.55, k)).normalize(); stage.key.userData.size = mix(0.34, 0.06, k); scene.environmentIntensity = mix(1, 1.35, k); glow.value = mix(1, 0.42, k); rain.u.uTint.value.setRGB(mix(0.62, 0.8, k), mix(0.74, 0.72, k), mix(0.8, 0.68, k)); moved = true;
  }
  scene.fog.near = fogN.value = P.dist * 0.95; scene.fog.far = fogF.value = P.dist + 46;
  const i = Math.min(Math.floor(t), list.length - 1), j = Math.min(i + 1, list.length - 1), f = t - i, A = list[i].cover, B = list[j].cover; cc.set(mix(A[0], B[0], f), mix(A[1], B[1], f), mix(A[2], B[2], f)); stage.cover(cc, mix(A[3], B[3], f));
  // words in the sky
  signs[1].el._o = 1 - smooth(1.02, 1.3, t); placeSigns(); hush();
  // names on the layers
  const show = smooth(0.35, 0.62, u[2]) * (t > 1.9 ? 1 : 0) * (1 - smooth(2.03, 2.25, t));
  if (show > 0 || labels.on) {
    stage.applyCamera(0); labels.on = show > 0; const lead = tall > 0.5 ? 26 : 50; let low = -1e3;
    labels.forEach((el, q) => {
      pv.copy(sl(3.82, 4.25, TAGS[el.dataset.l] * e)).project(stage.camera); const x = Math.min((pv.x * 0.5 + 0.5) * stage.w + lead, stage.w - el.offsetWidth - 14), y = Math.max((0.5 - pv.y * 0.5) * stage.h, low + el.offsetHeight * 1.18); low = y;
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateY(-50%)`; el.style.opacity = clamp(show * 1.6 - q * 0.12);
    });
  }
  sound.update(rain.flow, rain.amount, smooth(2.5, 3, t) * (1 - smooth(3.1, 3.7, t)));
  return moved;
}

await Promise.all([build(), document.fonts.load('680 80px "Piazzolla Variable"')]).catch((e) => { root.classList.add('no-gl'); throw e; });
paint(); root.classList.add('painted', 'placed'); stage.updaters.push(tick); tick(10); stage.start(); if (!CAPTURE) stage.frame(1 / 60); root.classList.add('ready');
window.__ready = true; window.__goto = (v) => track.goto(v); window.__s = { stage, track, rain, hand, HOLE, LEAK, scene, M, L };
