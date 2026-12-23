import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Stage, shared, tune, makeEnv, clamp, mix, smooth, smoother, damp, REDUCED, CAPTURE } from '../lib/stage.js';
import { Track, poseAt } from '../lib/track.js';
import { solve, at, mesh, radius, LINKS, PITCH } from './chain.js';
import * as K from './knoll.js';
import B from './bike.json';

const $ = (s) => document.querySelector(s), base = import.meta.env.BASE_URL === './' ? '../' : '/';
let stage;
try { stage = new Stage($('#gl'), { fov: 26, samples: 72, sky: { size: 1024, axis: new THREE.Vector3(0.05, 1, 0.12), spread: 1.02 }, far: 300 }); }
catch (e) { document.documentElement.classList.add('no-gl'); throw e; }
const { scene, renderer } = stage, V3 = THREE.Vector3, QT = THREE.Quaternion;
const paper = new THREE.Color(0.738 + 0.04, 0.758 + 0.04, 0.723 + 0.04); // + the offset the tone curve takes away
scene.background = paper.clone(); shared.uBounce.value.setRGB(0.34, 0.35, 0.33);
scene.environment = makeEnv(renderer, {
  sky: 0xf2f5f7, ground: 0x8f938c, gain: 0.6,
  panels: [
    { at: [-7, 9, 5], size: [8, 6], power: 6.5, color: 0xfffaf2, soft: 0.3 }, { at: [8, 6, 6], size: [2.4, 10], power: 8, soft: 0.22 },
    { at: [0, 3, 11], size: [14, 1.2], power: 3.2, soft: 0.3 }, { at: [0, 11, -3], size: [14, 4], power: 4, soft: 0.3 }, { at: [-10, 2, -4], size: [2, 8], power: 5, soft: 0.25 },
    { at: [6, 0.6, 10], size: [5, 3], power: 0.05, color: 0x000000, soft: 0.4 },
  ],
});
stage.setKey({ color: 0xfff6e8, power: 2.9, dir: [-0.42, 1, 0.55], size: 0.13 });

/* materials */
const std = (o) => new THREE.MeshPhysicalMaterial(o);
const M = {
  paint: tune(std({ color: new THREE.Color(0.006, 0.155, 0.075), roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06 }), { key: 'b-paint', grain: [9, 0.05] }),
  alloy: tune(std({ color: new THREE.Color(0.86, 0.865, 0.87), metalness: 1, roughness: 0.24 }), { key: 'b-alloy', grain: [16, 0.14] }),
  steel: tune(std({ color: new THREE.Color(0.52, 0.525, 0.54), metalness: 1, roughness: 0.3 }), { key: 'b-steel', grain: [22, 0.14] }),
  black: tune(std({ color: new THREE.Color(0.018, 0.018, 0.02), roughness: 0.48 }), { key: 'b-black' }),
  leather: tune(std({ color: new THREE.Color(0.36, 0.155, 0.055), roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.35 }), { key: 'b-leather', grain: [10, 0.3], brush: { scale: [30, 30, 30], amount: 0.16 }, color: 'diffuseColor.rgb*=.78+.5*fbm(vOPos*3.);' }),
  tape: tune(std({ color: new THREE.Color(0.38, 0.17, 0.06), roughness: 0.66 }), { key: 'b-tape', brush: { scale: [40, 40, 40], amount: 0.22 }, color: 'diffuseColor.rgb*=.8+.42*fbm(vOPos*5.);' }),
  cream: tune(std({ color: new THREE.Color(0.80, 0.75, 0.58), roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.08 }), { key: 'b-cream' }),
  brass: tune(std({ color: new THREE.Color(0.86, 0.6, 0.26), metalness: 1, roughness: 0.28 }), { key: 'b-brass' }),
};
const flat = { value: 0 }, spinF = { value: 0 };
const TREAD = 'float a=atan(vOPos.y,vOPos.x), zz=vOPos.z; ';
const tyre = (color, k, extra) => tune(std({ color, roughness: 0.8 }), { key: k, uniforms: { uFlat: flat, uSpin: spinF }, vpars: 'uniform float uFlat; uniform float uSpin;',
  // a flat: the bottom of the casing is pushed up to the floor and bulges sideways
  vertex: `{ float c=cos(uSpin), s=sin(uSpin); vec2 w=vec2(c*transformed.x-s*transformed.y, s*transformed.x+c*transformed.y); float lim=-3.45+.235*uFlat, d=max(0.,lim-w.y)*step(.001,uFlat); w.y+=d; float side=smoothstep(-2.4,-3.3,w.y)*uFlat; transformed.z*=1.+side*.42+d*.9; transformed.xy=vec2(c*w.x+s*w.y,-s*w.x+c*w.y); }`, ...extra });
M.gum = tyre(new THREE.Color(0.50, 0.315, 0.155), 'b-gum', { color: 'diffuseColor.rgb*=.86+.26*fbm(vOPos*vec3(6.,6.,14.));' });
M.rubber = tyre(new THREE.Color(0.026, 0.026, 0.028), 'b-rubber', { normal: `{ ${TREAD} float f=1.-smoothstep(.25,.9,fwidth(a*190.)); float g=sin(a*190.+zz*70.*sign(zz)); normal=normalize(normal+.28*f*g*(viewMatrix*vec4(-vONor.y,vONor.x,0.,0.)).xyz*step(abs(zz),.095)); }` });
M.floor = tune(std({ color: 0xffffff, roughness: 1, envMapIntensity: 1 }), { key: 'b-floor', uniforms: { uPaper: { value: paper } }, pars: 'uniform vec3 uPaper;', specOcc: 1,
  light: `{ float e=directionalLights[0].color.g*max(dot(normal,directionalLights[0].direction),0.)*RECIPROCAL_PI; float sh=clamp(reflectedLight.directDiffuse.g/max(e,1e-4),0.,1.);
    float k=mix(.30,1.,ao)*mix(.60,1.,sh); totalEmissiveRadiance=uPaper*mix(vec3(k)*vec3(.985,1.,1.02),vec3(1.),k); reflectedLight.directDiffuse=reflectedLight.indirectDiffuse=reflectedLight.directSpecular=reflectedLight.indirectSpecular=vec3(0.); }` });
M.floor.defines = { ...M.floor.defines };

/* parts */
const P = {}, items = []; const root = new THREE.Group(); scene.add(root);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), M.floor); floor.rotation.x = -Math.PI / 2; floor.position.y = K.FLOOR; floor.receiveShadow = true; scene.add(floor);
const inst = {}; const mkInst = (name, src, n) => { const o = P[src]; const g = new THREE.Group(); o.traverse((m) => { if (m.isMesh) { const i = new THREE.InstancedMesh(m.geometry, m.material, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(i); } }); root.add(g); inst[name] = g.children; };
const put = (name, i, m) => { for (const c of inst[name]) c.setMatrixAt(i, m); };

const FRONT = new Set(['fork', 'headset_upper', 'stem', 'bar', 'lever_r', 'lever_l', 'brake_f', 'tyre_f', 'rim_f', 'hub_f', 'qr_f']);
const RW = new Set(['tyre_r', 'rim_r', 'hub_r', 'lockring', ...B.cogs.map((_, i) => `cog${i}`)]), FW = new Set(['tyre_f', 'rim_f', 'hub_f']);
// the order things come off in a real strip-down: wheels, chain, bars, cranks, then the rest
const ORDER = ['qr_f', 'tyre_f', 'rim_f', 'hub_f', 'qr_r', 'tyre_r', 'rim_r', 'lockring', 'cog0', 'cog1', 'cog2', 'cog3', 'cog4', 'cog5', 'cog6', 'cog7', 'hub_r', 'saddle', 'seatpost', 'collar', 'pedal_r', 'pedal_l', 'crank_l', 'crank_r', 'chainring', 'brake_f', 'brake_r', 'derailleur', 'cage', 'jockey0', 'jockey1', 'lever_r', 'lever_l', 'bar', 'stem', 'headset_upper', 'fork', 'headset_lower', 'bb', 'frame'];
function lay(o, q, u, v) {
  const b = new THREE.Box3(), t = new V3(); o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert();
  o.traverse((m) => { if (!m.isMesh) return; const a = m.geometry.attributes.position, x = inv.clone().multiply(m.matrixWorld); for (let i = 0; i < a.count; i += 3) b.expandByPoint(t.fromBufferAttribute(a, i).applyMatrix4(x).applyQuaternion(q)); });
  const c = b.getCenter(new V3()); return new V3(u - c.x, K.FLOOR - b.min.y + 0.004, -v - c.z);
}
let pieces = 0;
async function build() {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}models/bike.glb`);
  for (const o of [...g.scene.children]) { P[o.name] = o; o.removeFromParent(); o.traverse((m) => { if (m.isMesh) { m.material = M[m.material.name] || M.steel; m.castShadow = m.receiveShadow = true; } }); }
  for (const n of ORDER) { const o = P[n], [q, u, v] = K.LAY[n]; const it = { n, o, home: o.position.clone(), kq: q.clone(), d: ORDER.indexOf(n) / ORDER.length }; o.position.set(0, 0, 0); it.kp = lay(o, q, u, v); items.push(it); root.add(o); }
  root.add(P.cables);
  mkInst('spoke', 'spoke', 64); mkInst('nipple', 'nipple', 64); mkInst('lout', 'link_out', LINKS / 2); mkInst('lin', 'link_in', LINKS / 2); mkInst('ball', 'ball', 40); mkInst('bolt', 'bolt', 24);
  const c = []; for (let i = 0; i <= 260; i++) { const a = i / 260 * Math.PI * 2 * 4.2; c.push(new V3(Math.cos(a) * (0.52 + 0.035 * Math.sin(i * 0.09)), K.FLOOR + 0.03 + 0.045 * (i / 65 % 4) * 0.6, Math.sin(a) * (0.52 + 0.03 * Math.cos(i * 0.07)))); }
  P.coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 500, 0.026, 8), M.black); P.coil.position.set(K.COIL[0], 0, -K.COIL[1]); P.coil.castShadow = P.coil.receiveShadow = true; root.add(P.coil);
  pieces = ORDER.length + 64 * 2 + LINKS + 40 + 24 + 3; $('#pieces').textContent = `All ${pieces} pieces`;
}

/* pose the machine: everything below is a function of a handful of numbers */
const S = { off: 0, gear: 4, rear: 0, front: 0, steer: 0, tilt: 0, rock: 0, buzz: 0, lift: 0 }; let L = solve(4), gearWas = -1;
const steerAxis = new V3(B.steer[0], B.steer[1], 0), steerAt = new V3(...B.crown), qs = new QT(), qz = new QT(), qt = new QT(), qa = new QT(), pa = new V3(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const RR = radius(42); const near = (b, m, st) => { let d = (m - b) % st; if (d > st / 2) d -= st; if (d < -st / 2) d += st; return b + d; };
function assembled(it, p, q) {
  const n = it.n; p.copy(it.home); q.identity();
  if (RW.has(n)) { let a = S.rear; if (n[0] === 'c') { const i = +n[3], g = Math.round(S.gear); if (i === g) a = near(a, mesh(L, 6, B.cogs[i], S.off), Math.PI * 2 / B.cogs[i]); } q.setFromAxisAngle(Z, a); }
  else if (FW.has(n)) { q.setFromAxisAngle(Z, S.front).multiply(qt.setFromAxisAngle(X, S.tilt)); }
  else if (n === 'crank_r' || n === 'chainring' || n === 'crank_l') { const a = near(-S.off / RR, mesh(L, 0, 42, S.off), Math.PI * 2 / 42); q.setFromAxisAngle(Z, a + (n === 'crank_l' ? Math.PI : 0)); if (S.rock) { q.premultiply(qt.setFromAxisAngle(Y, S.rock)); p.applyQuaternion(qt); } }
  else if (n === 'pedal_r' || n === 'pedal_l') { const a = near(-S.off / RR, mesh(L, 0, 42, S.off), Math.PI * 2 / 42), c = Math.cos(a), s = Math.sin(a), x = p.x, y = p.y; p.x = c * x - s * y; p.y = s * x + c * y; if (S.rock) p.applyQuaternion(qt.setFromAxisAngle(Y, S.rock)); }
  else if (n === 'cage') { p.z = L.zc; q.setFromAxisAngle(Z, L.swing); }
  else if (n === 'jockey0') { p.z = L.zc; q.setFromAxisAngle(Z, near(S.off / radius(11), mesh(L, 4, 11, S.off), Math.PI * 2 / 11)); }
  else if (n === 'jockey1') { p.set(L.j1.x, L.j1.y, L.zc); q.setFromAxisAngle(Z, near(-S.off / radius(11), mesh(L, 2, 11, S.off), Math.PI * 2 / 11)); }
  else if (n === 'derailleur') { p.z += (L.zc - 0.52) * 0.62; }
  else if (n === 'brake_f' && S.buzz) { q.setFromAxisAngle(X, S.buzz); }
  if (S.steer && FRONT.has(n)) { p.sub(steerAt).applyQuaternion(qs).add(steerAt); q.premultiply(qs); }
}
const m4 = new THREE.Matrix4(), mw = new THREE.Matrix4(), sc = new V3(), one = new V3(1, 1, 1), h = {}, r2 = {}, dirv = new V3(), pb = new V3(), qb = new QT();
const flight = (e, p, q, kp, kq, lift, side) => { p.lerp(kp, e); q.slerp(kq, e); const a = Math.sin(Math.PI * e); p.y += a * lift; p.z += a * side; };
const HUB = [0.195, 0.2]; const spokes = [];
for (let w = 0; w < 2; w++) for (let i = 0; i < 32; i++) { const s = i % 2 ? 1 : -1, lead = (i >> 1) % 2 ? 1 : -1, ra = (i / 32) * Math.PI * 2, ha = ra + lead * THREE.MathUtils.degToRad(66), z = w ? (s > 0 ? 0.15 : -0.375) : s * 0.34; const a = new V3(Math.cos(ha) * HUB[w], Math.sin(ha) * HUB[w], z + (lead > 0 ? 0.012 : -0.012)), b = new V3(Math.cos(ra) * 2.93, Math.sin(ra) * 2.93, s * 0.02); const d = b.clone().sub(a), l = d.length(); spokes.push({ w, i, a, b, l, q: new QT().setFromUnitVectors(X, d.divideScalar(l)) }); }
const upV = new QT().setFromUnitVectors(X, new V3(0, 0, -1));

let lastKey = '';
function arrange(k) {
  const key = [S.off, S.gear, S.rear, S.front, S.steer, S.tilt, S.rock, S.buzz, flat.value, k].map((v) => v.toFixed(5)).join(); if (key === lastKey) return false; lastKey = key;
  if (Math.abs(S.gear - gearWas) > 1e-5) { L = solve(S.gear); gearWas = S.gear; }
  qs.setFromAxisAngle(steerAxis, S.steer); spinF.value = S.front;
  const T = (d, span = 0.52) => smoother(d * (1 - span), d * (1 - span) + span, k);
  for (const it of items) { assembled(it, pa, qa); const e = T(it.d); if (e > 0) flight(e, pa, qa, it.kp, it.kq, 2.4 + 2.2 * (1 - it.d), it.n.endsWith('_l') ? -2.5 : 2.2); it.o.position.copy(pa); it.o.quaternion.copy(qa); }
  // wheels: spokes and nipples follow their hub until the wheel comes apart
  for (const s of spokes) {
    const F = s.w === 0; qz.setFromAxisAngle(Z, F ? S.front : S.rear); if (F) qz.multiply(qt.setFromAxisAngle(X, S.tilt)); pb.set(...(F ? B.axF : B.axR), 0); if (F && S.steer) { pb.sub(steerAt).applyQuaternion(qs).add(steerAt); qz.premultiply(qs); }
    const idx = s.w * 32 + s.i, d = (F ? 0.02 : 0.10) + s.i / 32 * 0.2, e = T(d, 0.5);
    pa.copy(s.a).applyQuaternion(qz).add(pb); qa.copy(qz).multiply(s.q); if (e > 0) { const [u, v] = K.spokeAt(s.w, s.i); flight(e, pa, qa, dirv.set(u, K.FLOOR + 0.02, -v + s.l / 2), upV, 2.6, 1.6); }
    put('spoke', idx, m4.compose(pa, qa, sc.set(s.l, 1, 1)));
    pa.copy(s.b).applyQuaternion(qz).add(pb); qa.copy(qz).multiply(s.q); if (e > 0) { const [u, v] = K.nippleAt(s.w, s.i); flight(e, pa, qa, dirv.set(u, K.FLOOR + 0.03, -v), upV, 3.2, 1.8); }
    put('nipple', idx, m4.compose(pa, qa, one));
  }
  const total = LINKS * PITCH, mv = S.off;
  for (let i = 0; i < LINKS; i++) {
    const s = i * PITCH + mv; at(L, s, h); at(L, s + PITCH, r2); pa.set((h.x + r2.x) / 2, (h.y + r2.y) / 2, (h.z + r2.z) / 2); dirv.set(r2.x - h.x, r2.y - h.y, r2.z - h.z).normalize(); qa.setFromAxisAngle(Z, Math.atan2(dirv.y, dirv.x));
    if (S.lift) { const near = Math.exp(-((pa.x - B.axR[0]) ** 2 + (pa.y - B.axR[1] - L.rc) ** 2) * 3); pa.y += near * S.lift; }
    const e = T(0.16 + 0.12 * i / LINKS, 0.5); if (e > 0) { K.chainAt(i * PITCH, total, h); K.chainAt(i * PITCH + PITCH * 0.999, total, r2); qb.copy(K.SIDE).multiply(qz.setFromAxisAngle(Z, Math.atan2(r2.y - h.y, r2.x - h.x))); flight(e, pa, qa, dirv.set((h.x + r2.x) / 2, K.FLOOR + 0.05, -(h.y + r2.y) / 2), qb, 1.8, 2.4); }
    put(i % 2 ? 'lin' : 'lout', i >> 1, m4.compose(pa, qa, one));
  }
  for (let i = 0; i < 40; i++) { const e = T(0.42 + 0.3 * i / 40, 0.45), a = i / 10 * Math.PI * 2, c = i < 20 ? B.axF : B.axR, [u, v] = K.ballAt(i); pa.set(c[0] + Math.cos(a) * 0.09, c[1] + Math.sin(a) * 0.09, (i % 20 < 10 ? 1 : -1) * 0.33); qa.identity(); flight(e, pa, qa, dirv.set(u, K.FLOOR + 0.033, -v), qa, 2.4, 1); put('ball', i, m4.compose(pa, qa, sc.setScalar(e > 0 ? smooth(0, 0.15, e) : 1e-4))); }
  for (let i = 0; i < 24; i++) { const e = T(0.4 + 0.35 * i / 24, 0.45), [u, v] = K.boltAt(i), h0 = [[4.2, 4.4], [-2.3, 3], [4.6, 6.4], [-1.5, 5], [0, 0], [-4.2, 0.4]][i % 6]; pa.set(h0[0], h0[1], 0.1); qa.identity(); flight(e, pa, qa, dirv.set(u, K.FLOOR + 0.05, -v), upV, 2.6, 1.4); put('bolt', i, m4.compose(pa, qa, sc.setScalar(e > 0 ? smooth(0, 0.15, e) : 1e-4))); }
  for (const g of Object.values(inst)) for (const c of g) c.instanceMatrix.needsUpdate = true;
  const cv = smooth(0, 0.16, k); P.cables.visible = cv < 1; P.cables.scale.setScalar(1 - cv * 0.999); const co = smoother(0.45, 0.75, k); P.coil.visible = co > 0; P.coil.scale.setScalar(Math.max(co, 1e-3)); P.coil.position.y = (1 - co) * -K.FLOOR * -1 * 0.98 + (K.FLOOR * (1 - co)); P.coil.position.y = K.FLOOR * (1 - co);
  return true;
}

/* what the bike is doing */
const SIGNS = [
  { id: 'brakes', say: 'It squeals', part: 'Brakes', job: 'Brake pads, fitted and set up', cost: 28, why: 'Glazed pads, or pads meeting the rim crooked. New pair, toed in so they bite quietly.', at: [4.62, 3.45, 0.2], view: { az: 2.28, el: 0.13, dist: 11.5 }, run: 2.4, act: (t, e) => { S.front = -9 * (t - t * t / 5.4) * 0.62; S.buzz = Math.sin(t * 95) * 0.022 * e; } },
  { id: 'chain', say: 'It skips', part: 'Chain', job: 'New chain', cost: 38, why: 'A worn chain rides up the teeth and drops. Caught early, the chain is all you need.', at: [-3.7, 0.25, 0.4], view: { az: 0.34, el: 0.12, dist: 11, sx: 0.2 }, run: 3.2, act: (t, e) => { const k = (t * 1.25) % 1, hop = Math.exp(-((k - 0.8) ** 2) * 260); S.off = 5.2 * smoother(0, 3.2, t) - 0.12 * hop * e; S.lift = hop * 0.13 * e; } },
  { id: 'wheel', say: 'It wobbles', part: 'Wheel', job: 'Wheel trued by hand', cost: 32, why: 'Loose spokes let the rim wander into the brakes. We bring it straight, spoke by spoke.', at: [5.9, 0.8, 0], view: { az: 1.22, el: 0.10, dist: 19 }, run: 4, act: (t, e) => { S.front = -16 * (1 - Math.exp(-t * 0.8)); S.tilt = 0.045 * smooth(0, 0.4, t) * (1 - smooth(2.4, 3.9, t)); } },
  { id: 'bb', say: 'It clunks', part: 'Bottom bracket', job: 'Bottom bracket, supplied and fitted', cost: 55, why: 'There’s play in the bearing your cranks turn on. It only gets worse, and louder.', at: [0.1, -0.1, 0.4], view: { az: 0.5, el: 0.17, dist: 12, sx: 0.2 }, run: 3, act: (t, e) => { S.off = 4 * smoother(0, 3, t); S.rock = 0.055 * Math.sign(Math.sin(t * 5)) * smooth(0, 0.12, Math.abs(Math.sin(t * 5))) * e; } },
  { id: 'tube', say: 'It went flat', part: 'Inner tube', job: 'Puncture, new tube', cost: 16, why: 'Usually glass, sometimes the rim tape. We find out which before the new tube goes in.', at: [5.9, -2.1, 0.1], view: { az: 2.62, el: 0.065, dist: 11 }, run: 1.6, act: (t) => { flat.value = smoother(0, 1.5, t); } },
  { id: 'headset', say: 'It steers rough', part: 'Headset', job: 'Headset bearings, cleaned and packed', cost: 45, why: 'Dry or pitted bearings in the steering. Turning the bars should feel like nothing at all.', at: [4.05, 5.1, 0], view: { az: 2.18, el: 0.24, dist: 12 }, run: 3, act: (t, e) => { const a = Math.sin(t * 2.1) * 0.34, st = 0.075; S.steer = mix(Math.round(a / st) * st, a, 0.25) * e; } },
  // the customer's own words: nowhere to point, nothing to act out and no price, so the bike just stands there
  { id: 'tell', say: 'You tell us', part: 'Diagnosis first', job: 'Diagnosis first, price once we’ve seen it', why: 'Price once we’ve seen it.' },
];
const TELL = SIGNS.find((s) => s.id === 'tell');
const FULL = { id: 'full', job: 'Full strip-down', cost: 240 };
let sel = -1, clock = 1e3; const cur = { at: [0, 0, 0], az: 0, el: 0, dist: 1, fov: 26, sx: 0, sy: 0, lens: 0, focus: 0 };

const fit = (w, hgt) => Math.max(w / (0.46174 * stage.aspect), hgt / 0.46174);
let list, tallK;
function frame() {
  const a = stage.aspect; tallK = smooth(1.3, 0.72, a); const k = tallK, wideHero = fit(27, 15.4), tallHero = fit(18.6, 10);
  list = [
    { at: [0.86, 2.0, 0], az: 0.27, el: 0.07, dist: mix(wideHero, tallHero, k), fov: 26, sx: mix(0.14, 0, k), sy: mix(-0.07, 0.03, k), lens: 0.12, key: [-0.42, 1, 0.55], cover: [0.9, 1.6, 0, 11.5] },
    { at: [-2.1, 0.0, 0.4], az: 0.36, el: 0.10, dist: mix(fit(14.5, 8.8), fit(8.6, 9), k), fov: 26, sx: 0.0, sy: mix(0.075, 0.10, k), lens: 0.07, key: [-0.42, 1, 0.55], cover: [-1.8, 0.4, 0, 8] },
    { at: [0, K.FLOOR, -0.25], az: 0, el: 1.5695, dist: mix(fit(26, 15.6), Math.max(26.5 / (0.46174 * 0.68), 13 / (0.46174 * a)), k), fov: 26, roll: k > 0.5 ? Math.PI / 2 : 0, sx: 0, sy: mix(0.066, 0.138, k), lens: 0, key: [-0.5, 1, -0.42], cover: [0, -1.5, -0.25, 14.5] },
    { at: [0.86, 2.0, 0], az: 0.42, el: 0.11, dist: mix(fit(27.2, 15.5), fit(18.6, 10), k), fov: 26, sx: mix(-0.155, 0, k), sy: mix(-0.06, 0.27, k), lens: 0.12, key: [-0.42, 1, 0.55], cover: [0.9, 1.6, 0, 11.5] },
  ];
}
frame(); stage.onresize = () => { frame(); clearing(); aim(1); };
const goal = { v: null };
// on a phone the field takes the bike's usual spot, so the bike rests in what is left between the buttons and the list
let room = null;
function clearing() {
  room = null; if (SIGNS[sel] !== TELL || !tallK) return; const top = $('#act').getBoundingClientRect().bottom + scrollY, low = $('.signs').getBoundingClientRect().top + scrollY;
  room = { sy: 0.4915 - (top + low) / 2 / stage.h, far: Math.max(1, 0.556 * stage.w / Math.max(low - top - 32, 96)) };
}
function want() { const h0 = list[0]; if (sel < 0) return h0; const s = SIGNS[sel], k = tallK; if (s === TELL) return room ? { ...h0, sy: mix(h0.sy, room.sy, k), dist: h0.dist * mix(1, room.far, k) } : h0; return { ...h0, at: s.at, az: s.view.az, el: s.view.el, dist: s.view.dist * mix(1, 1.75, k) * Math.max(1, 1.45 / Math.max(stage.aspect, 1)) ** (1 - k), sx: mix(s.view.sx ?? 0.17, 0, k), sy: mix(-0.01, -0.025, k), lens: 0.09, cover: [s.at[0], s.at[1], 0, s.view.dist * 0.62] }; }
function aim(f) { const w = want(); for (const q of ['az', 'el', 'fov', 'sx', 'sy', 'lens']) cur[q] = mix(cur[q], w[q] ?? 0, f); cur.dist = Math.exp(mix(Math.log(cur.dist), Math.log(w.dist), f)); for (let i = 0; i < 3; i++) cur.at[i] = mix(cur.at[i], w.at[i], f); cur.key = w.key; cur.cover = (cur.cover || w.cover).map((v, i) => mix(v, w.cover[i], f)); const e = Math.abs(cur.az - w.az) + Math.abs(cur.at[0] - w.at[0]) + Math.abs(cur.dist - w.dist) * 0.1 + Math.abs(cur.sy - w.sy) * 10; return e > 2e-3; }
aim(1);

const haze = $('.haze'), track = new Track(), cc = new V3(); let ang = { x: 0, y: 0 };
const STEPS = (u) => { let g = 4; g += 3 * smoother(0.02, 0.16, u); for (let i = 0; i < 5; i++) g -= smoother(0.24 + i * 0.145, 0.31 + i * 0.145, u); return g; };
function tick(dt) {
  let moved = track.step(dt); const t = track.t, u = track.u, p = stage.pointer;
  if (aim(REDUCED || CAPTURE ? 1 : 1 - Math.exp(-dt * 3.4))) moved = true;
  const l2 = [cur, list[1], list[2], list[3]]; poseAt(l2, t, stage.pose);
  haze.style.opacity = SIGNS[sel]?.at ? 1 - smooth(0.05, 0.5, t) : 0;
  const calm = 1 - smooth(1.3, 1.8, t) * (1 - smooth(2.2, 2.7, t)); stage.pose.az += p.x * 0.07 * calm; stage.pose.el = Math.min(stage.pose.el - p.y * 0.025 * calm, 1.5695);
  if (p.x !== ang.x || p.y !== ang.y) { ang = { x: p.x, y: p.y }; moved = true; }
  // resting state first, then whatever the chosen fault is doing, then the scroll
  const keep = { off: S.off, gear: S.gear }; Object.assign(S, { off: 0, front: 0, steer: 0, tilt: 0, rock: 0, buzz: 0, lift: 0 }); flat.value = 0;
  if (SIGNS[sel]?.act) { const s = SIGNS[sel]; if (clock < s.run && !window.__hold) { clock = Math.min(s.run, clock + (REDUCED ? s.run : dt)); moved = true; } const e = smooth(0, 0.25, clock) * (1 - smooth(s.run - 0.7, s.run, clock)); s.act(clock, e); const away = 1 - smooth(0.05, 0.6, t); S.steer *= away; S.tilt *= away; flat.value *= away; }
  const u1 = u[1]; S.gear = STEPS(u1) * 1; S.off += u1 * 17; S.front -= u1 * 17 * 1.6 / 3.4 * 1.4;
  const dOff = S.off - keep.off, rc = L.rc; if (dOff > 0) S.rear -= dOff / rc; else S.rear -= dOff / rc * 0; if (Math.abs(S.rear) > 1e4) S.rear = 0;
  const k = smoother(0.0, 0.62, u[2]) * (t >= 1.98 ? 1 : 0) * 1 + 0, back = smoother(2.02, 2.9, t); const kn = t < 2 ? 0 : t > 2 ? 1 - back : k; arrange(clamp(kn)) && (moved = true);
  const above = smooth(0.7, 1.45, stage.pose.el); scene.environmentRotation.set(above * 1.72, 0, above * 0.22); scene.environmentIntensity = mix(1, 0.86, above);
  const i = Math.min(Math.floor(t), 3), j = Math.min(i + 1, 3), f = t - i, a = l2[i], b = l2[j], d = stage.key.userData.dir; d.set(mix(a.key[0], b.key[0], f), mix(a.key[1], b.key[1], f), mix(a.key[2], b.key[2], f)).normalize();
  cc.set(mix(a.cover[0], b.cover[0], f), mix(a.cover[1], b.cover[1], f), mix(a.cover[2], b.cover[2], f)); stage.cover(cc, mix(a.cover[3], b.cover[3], f) * (kn > 0.02 && kn < 0.98 ? 1.12 : 1));
  return moved;
}

/* the page */
const ul = $('.signs'), title = $('#title'), why = $('#why'), act = $('#act'), add = $('#add'), tell = $('#tell'), words = $('#words'), ticket = new Map(); const T0 = [title.textContent, why.textContent];
ul.replaceChildren(); SIGNS.forEach((s, i) => { const li = document.createElement('li'); li.innerHTML = `<button type="button" aria-pressed="false">${s.say}</button>`; ul.append(li); s.btn = li.firstChild; s.btn.addEventListener('click', () => pick(sel === i ? -1 : i)); });
function pick(i) {
  settle(); sel = i; clock = i < 0 ? 1e3 : 0; stage.touch(); ul.classList.toggle('picked', i >= 0); document.documentElement.classList.toggle('picked', i >= 0); SIGNS.forEach((s, k) => s.btn.setAttribute('aria-pressed', String(k === i))); act.hidden = i < 0;
  if (i < 0) { [title.textContent, why.textContent] = T0; } else { const s = SIGNS[i]; title.textContent = s.cost ? `${s.part}, $${s.cost}` : s.part; why.textContent = s.why; } label();
  const open = SIGNS[i] === TELL; tell.hidden = !open; $('.q').classList.toggle('telling', open); clearing(); if (open) words.focus();
}
// a description that has been emptied comes off the ticket
const said = () => words.value.trim(), settle = () => { if (ticket.has(TELL.id) && !said()) flip(TELL); };
const label = () => { const on = sel >= 0 && ticket.has(SIGNS[sel].id); add.textContent = on ? 'On your ticket' : 'Add to ticket'; add.setAttribute('aria-pressed', String(on)); add.disabled = SIGNS[sel] === TELL && !on && !said(); const f = ticket.has('full'); $('#addfull').textContent = f ? 'On your ticket' : 'Add to ticket'; $('#addfull').setAttribute('aria-pressed', String(f)); };
const flip = (j) => { ticket.has(j.id) ? ticket.delete(j.id) : ticket.set(j.id, j); render(); };
add.addEventListener('click', () => flip(SIGNS[sel])); $('#addfull').addEventListener('click', () => flip(FULL)); $('#back').addEventListener('click', () => { const s = SIGNS[sel]; pick(-1); s?.btn.focus({ preventScroll: true }); });
words.addEventListener('input', () => (ticket.has(TELL.id) ? render() : label())); words.addEventListener('change', settle);
function render() {
  const sum = [...ticket.values()].reduce((a, j) => a + (j.cost || 0), 0), n = ticket.size, open = ticket.has(TELL.id); $('#count').textContent = n ? `Your ticket: ${n} ${n === 1 ? 'job' : 'jobs'}${sum ? `, $${sum}${open ? '+' : ''}` : ''}` : 'Your ticket is empty';
  $('#jobs').replaceChildren(...[...ticket.values()].map((j) => { const li = document.createElement('li'); li.innerHTML = `<span>${j.job}</span>${j.cost ? `<b>$${j.cost}</b>` : ''}<button type="button" aria-label="Remove ${j.job}">Remove</button>`; li.lastChild.addEventListener('click', () => flip(j)); if (j === TELL) { const p = document.createElement('p'); p.textContent = `In your words: “${said()}”`; li.className = 'told'; li.append(p); } return li; }));
  $('#none').hidden = n > 0; $('#sum').textContent = `$${sum}`; $('#sumof').textContent = open ? 'Total so far' : 'Total'; $('#print').disabled = !n; label();
}
['Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d, i) => { const l = document.createElement('label'); l.innerHTML = `<input type="radio" name="day" value="${d}" ${i ? '' : 'checked'}><span>${d}</span>`; $('.days').append(l); });
$('#print').addEventListener('click', () => print()); render();

// point at the bike itself
const pv = new V3(); let hot = -1;
function probe(e) { if (track.t > 0.15 || SIGNS[sel] === TELL) return -1; let k = -1, m = 1; SIGNS.forEach((s, i) => { if (!s.at) return; pv.set(...s.at).project(stage.camera); const r = 0.075 * stage.w * (27 / Math.max(stage.pose.dist, 12)) ** 0.5, d = Math.hypot((pv.x * 0.5 + 0.5) * stage.w - e.clientX, (0.5 - pv.y * 0.5) * stage.h - e.clientY) / Math.max(r, 44); if (d < m) { m = d; k = i; } }); return k; }
const free = (e) => !e.target.closest?.('a,button,input,label,.q');
addEventListener('pointermove', (e) => { const k = stage.started && free(e) ? probe(e) : -1; if (k !== hot) { hot = k; SIGNS.forEach((s, i) => s.btn.classList.toggle('near', i === k)); document.body.style.cursor = k >= 0 ? 'pointer' : ''; } }, { passive: true });
addEventListener('click', (e) => { if (!free(e)) return; const k = probe(e); if (k >= 0) pick(sel === k ? -1 : k); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && sel >= 0) $('#back').click(); });

build().then(() => {
  stage.updaters.push(tick); window.__goto = (v) => track.goto(v); window.__s = { stage, track, S, pick, SIGNS, flip, setClock: (v) => { clock = v; }, get sel() { return sel; } };
  tick(0); stage.start(); if (!CAPTURE) stage.frame(); document.documentElement.classList.add('ready'); window.__ready = true;
}).catch((e) => { console.error(e); document.documentElement.classList.add('no-gl'); });
