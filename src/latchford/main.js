import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Stage, shared, tune, makeEnv, clamp, mix, smooth, smoother, damp, REDUCED, CAPTURE } from '../lib/stage.js';
import { Track, poseAt } from '../lib/track.js';
import { Blade, Spring, driverPin, keyPinGeo, pinRest, cutHeight, PIN_Z, SHEAR, DRIVER, CEIL, STEP } from './lock.js';

const $ = (s) => document.querySelector(s);
const base = import.meta.env.BASE_URL === './' ? '../' : '/';
const canvas = $('#gl');

let stage;
try { stage = new Stage(canvas, { fov: 26, samples: 72, exposure: 1.0, sky: { size: 768, axis: new THREE.Vector3(0.25, 0.35, 1), spread: 1.12 }, far: 1500 }); }
catch (e) { document.documentElement.classList.add('no-gl'); throw e; }
const { scene, renderer } = stage;
const PAINT = new THREE.Color().setRGB(0.066, 0.222, 0.80);
shared.uBounce.value.setRGB(0.09, 0.24, 0.78);
scene.background = new THREE.Color().setRGB(0.098, 0.262, 0.86);
scene.environment = makeEnv(renderer, {
  sky: 0xdfe8ff, ground: 0x2a4f9e, gain: 0.56,
  panels: [
    { at: [-11, 1, 1.5], size: [6, 6], power: 5.5, color: 0xffffff, soft: 0.35 },
    { at: [11, 2.6, 2.4], size: [5, 5], power: 6.5, color: 0xfffaf0, soft: 0.42 },
    { at: [11, -1.5, -4], size: [3, 7], power: 3.6, color: 0xfff4e2, soft: 0.4 },
    { at: [-7, 6, 7], size: [5, 9], power: 9, color: 0xfff4e2, soft: 0.2 },
    { at: [9, 3, 5], size: [2.2, 11], power: 11, color: 0xffffff, soft: 0.2 },
    { at: [0, 11, 1], size: [12, 3], power: 5, color: 0xffffff, soft: 0.25 },
    { at: [3, -4, 9], size: [9, 1.4], power: 2.4, color: 0xbfd2ff, soft: 0.3 },
    { at: [10, 0, -4], size: [5, 3], power: 3, color: 0xffe9c8, soft: 0.3 },
  ],
});
stage.setKey({ color: 0xfff1dc, power: 3.1, dir: [-0.55, 0.9, 0.95], size: 0.10 });

/* materials */
const std = (o) => new THREE.MeshPhysicalMaterial({ envMapIntensity: 1, ...o });
const RAD = 'vec3(length(vOPos.xy)*46.,vOPos.z*46.,atan(vOPos.y,vOPos.x)*1.5)';
// moving frames show single sky directions as hard ghost shadows, so the door skips them until samples can average
const doorSky = { value: 1 };
const M = {
  brass: tune(std({ color: new THREE.Color(0.86, 0.585, 0.225), metalness: 1, roughness: 0.23 }), { key: 'brass', grain: [9, 0.16], brush: { coord: RAD, amount: 0.10 } }),
  cut: tune(std({ color: new THREE.Color(1.0, 0.74, 0.32), metalness: 1, roughness: 0.34, envMapIntensity: 1.2 }), { key: 'cut', brush: { scale: [0, 54, 1.4], amount: 0.10 }, grain: [5, 0.10] }),
  flat: tune(std({ color: new THREE.Color(0.90, 0.61, 0.24), metalness: 1, roughness: 0.26 }), { key: 'flat', grain: [7, 0.12] }),
  ink: tune(std({ color: new THREE.Color(0.012, 0.02, 0.05), roughness: 0.5 }), { key: 'ink' }),
  nickel: tune(std({ color: new THREE.Color(0.90, 0.885, 0.85), metalness: 1, roughness: 0.27 }), { key: 'nickel', brush: { scale: [0, 60, 2.0], amount: 0.045 }, grain: [5, 0.05] }),
  steel: tune(std({ color: new THREE.Color(0.62, 0.63, 0.66), metalness: 1, roughness: 0.24 }), { key: 'steel', grain: [12, 0.12] }),
  pin: tune(std({ color: new THREE.Color(0.035, 0.12, 0.62), metalness: 0.75, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.12 }), { key: 'pin', grain: [12, 0.1] }),
  paint: tune(std({ color: PAINT, roughness: 0.62, clearcoat: 0.10, clearcoatRoughness: 0.42, envMapIntensity: 0.86 }), { key: 'paint', uniforms: { uSkyAmt: doorSky }, brush: { scale: [2.6, 0.5, 2.6], amount: 0.035 }, grain: [1.2, 0.12], specOcc: 0.8 }),
  wall: tune(std({ color: PAINT, roughness: 0.86, envMapIntensity: 0.9 }), { key: 'wall', brush: { scale: [1.6, 1.6, 1.6], amount: 0.12 }, specOcc: 0.8 }),
  timber: tune(std({ color: new THREE.Color(0.55, 0.36, 0.19), roughness: 0.72 }), { key: 'timber', specOcc: 1,
    color: `{ float n=fbm(vec3(vOPos.z*1.1,vOPos.y*.10,3.)); float g=sin((vOPos.z*2.3+n*7.)*3.1)*.5+.5; float f=fbm(vec3(vOPos.z*26.,vOPos.y*1.1,1.));
      diffuseColor.rgb=mix(vec3(.72,.565,.375),vec3(.56,.39,.225),g*.55)*(.80+.34*f);
      float d=min(-vOPos.z,vOPos.z+6.); diffuseColor.rgb=mix(vec3(${PAINT.r},${PAINT.g},${PAINT.b}),mix(vec3(.72,.72,.7),diffuseColor.rgb,smoothstep(.10,.115,d)),smoothstep(.055,.07,d)); }` }),
  glass: std({ color: 0x05070c, roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02 }),
  line: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.006, 0.01, 0.022), transparent: true, opacity: 0, depthTest: false }),
};

/* assembly */
const door = new THREE.Group(), lock = new THREE.Group(), near = new THREE.Group(), plug = new THREE.Group(), key = new THREE.Group(), facade = new THREE.Group(), fittings = new THREE.Group();
const HINGE = new THREE.Vector3(-84.2, 0, -5.8);
door.position.copy(HINGE); const inner = new THREE.Group(); inner.position.copy(HINGE).negate(); door.add(inner);
inner.add(lock, near, fittings); lock.add(plug); plug.add(key); scene.add(door, facade);
const cuts = [3, 5, 2, 6, 4], live = cuts.slice(), code = cuts.slice(), pinLen = code.map((d) => SHEAR - cutHeight(d));
const blade = new Blade(M.nickel); key.add(blade.mesh);
const kp = [], dp = [], sp = [];
for (let i = 0; i < 5; i++) {
  const a = new THREE.Mesh(keyPinGeo(pinLen[i]), M.pin); a.castShadow = a.receiveShadow = true; a.position.z = PIN_Z[i]; plug.add(a); kp.push(a);
  const b = driverPin(M.steel); b.position.z = PIN_Z[i]; lock.add(b); dp.push(b);
  const s = new Spring(M.steel); s.mesh.position.z = PIN_Z[i]; lock.add(s.mesh); sp.push(s);
}
const shear = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 4.5), M.line); shear.position.set(0.3, SHEAR, -1.15); shear.renderOrder = 5; shear.layers.set(1); scene.add(shear); stage.camera.layers.enable(1);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const parts = {}, load = (f) => loader.loadAsync(`${base}models/${f}.glb`).then((g) => { for (const o of [...g.scene.children]) { parts[o.name] = o; o.removeFromParent(); } });
const skin = { bow: M.nickel, brass: M.brass, cut: M.cut, steel: M.steel, paint: M.paint, wall: M.wall, timber: M.timber, glass: M.glass, flat: M.flat, ink: M.ink };
const dress = (o, over) => o.traverse((m) => { if (m.isMesh) { m.material = over || skin[m.material.name] || m.material; m.castShadow = m.receiveShadow = true; } });

const hallMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1) });
const spill = new THREE.SpotLight(0xffb866, 0, 900, 0.85, 0.7, 1.4); spill.position.set(-38, 40, -210); spill.target.position.set(-34, -110, 60);
spill.castShadow = true; spill.shadow.mapSize.set(1024, 1024); spill.shadow.radius = 5; spill.shadow.bias = -0.002; spill.shadow.camera.near = 60; spill.shadow.camera.far = 700;
facade.add(spill, spill.target);

async function build() {
  const tex = new THREE.TextureLoader().loadAsync(`${base}textures/hall.webp`);
  await Promise.all([load('lock'), load('door'), load('hall')]);
  const t = await tex; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; hallMat.map = t;
  Object.values(parts).forEach((o) => dress(o)); parts.bow.traverse((m) => { if (m.material === M.steel) m.material = M.nickel; });
  lock.add(parts.housing_far, parts.collar_far, parts.rose_far); near.add(parts.housing_near, parts.collar_near, parts.rose_near, parts.bolt, parts.edgeplate);
  plug.add(parts.plug_far, parts.tailpiece, parts.thumb); plug.userData.near = parts.plug_near; near.add(parts.plug_near); key.add(parts.bow);
  inner.add(parts.leaf_far, parts.plain_far); near.add(parts.leaf_near, parts.plain_near);
  addBlock(parts.leaf_far); addBlock(parts.plain_far); [...parts.leaf_far.children, ...parts.plain_far.children].forEach((m) => { m.frustumCulled = false; });
  parts.knob.position.set(0, -14.5, 0); parts.letter.position.set(-39, -14.5, 0); parts.flap.position.set(-39, -14.5 + 2.6, 0.1); parts.viewer.position.set(-39, 42, 0); parts.glass.position.set(-39, 42, 0); parts.number.position.set(-39, 64, 0);
  fittings.add(parts.knob, parts.letter, parts.flap, parts.viewer, parts.glass, parts.number);
  facade.add(parts.frame, parts.wall, parts.steps, parts.ground);
  parts.hall.material = hallMat; parts.hall.castShadow = parts.hall.receiveShadow = false; parts.hall.layers.set(1); scene.add(parts.hall);
}

// The door shrinks to a sample block for the cutaway and grows back afterwards. Vertices past the
// block's edge are clamped to it, on the CPU, so shadows agree with what is drawn.
const blocks = []; let blockK = -1;
const addBlock = (o) => o.traverse((m) => { if (m.isMesh) blocks.push([m.geometry.attributes.position, m.geometry.attributes.position.array.slice()]); });
function setBlock(k) {
  if (Math.abs(k - blockK) < 1e-4) return false; blockK = k;
  const e = (a, b) => (k <= 0 ? b : a * Math.pow(b / a, 1 - k)), hi = e(3.25, 120), lo = -e(2.95, 120), xl = -e(5.6, 140);
  for (const [at, src] of blocks) { const a = at.array; for (let i = 0; i < a.length; i += 3) { const x = src[i], y = src[i + 1], z = src[i + 2], cut = x < xl || y > hi || y < lo; a[i] = cut ? Math.max(x, xl) : x; a[i + 1] = cut ? clamp(y, lo, hi) : y; a[i + 2] = cut && z > -3 ? 0 : z; } at.needsUpdate = true; }
  return true;
}

/* the walk */
const L = (o) => o;
const wide = [
  L({ at: [0, 0.2, 2.6], az: -0.66, el: 0.20, dist: 28, fov: 26, sx: 0.13, sy: 0.04, lens: 0.22, focus: 0, cover: 9, key: [-0.55, 0.9, 0.95] }),
  L({ at: [0, 0.2, 0.2], az: 1.34, el: 0.12, dist: 23, fov: 26, sx: 0.0, sy: 0.10, lens: 0.05, focus: 0, cover: 5.6, key: [0.85, 0.95, 0.62] }),
  L({ at: [0, 0.35, -1.0], az: 1.42, el: 0.08, dist: 20, fov: 26, sx: 0.05, sy: 0.10, lens: 0.04, focus: 0, cover: 5.2, key: [0.85, 0.95, 0.62] }),
  L({ at: [0, 0.25, -0.4], az: 1.46, el: 0.07, dist: 25, fov: 26, sx: 0.03, sy: -0.015, lens: 0.03, focus: 0, cover: 5.4, key: [0.85, 0.95, 0.62] }),
  L({ at: [0, 0.1, 1.6], az: -0.42, el: 0.30, dist: 31, fov: 26, sx: 0.20, sy: 0, lens: 0.3, focus: 0, cover: 15, key: [-0.55, 0.9, 0.95] }),
  L({ at: [0, -14.5, 3], az: -0.55, el: 0.16, dist: 42, fov: 26, sx: 0.20, sy: 0, lens: 0.35, focus: 0, cover: 15, key: [-0.55, 0.9, 0.95] }),
  L({ at: [-39, -14.5, 0], az: 0.42, el: -0.10, dist: 76, fov: 26, sx: 0.20, sy: 0, lens: 0.5, focus: 0, cover: 26, key: [-0.55, 0.9, 0.95] }),
  L({ at: [-39, 53, 0], az: -0.44, el: -0.14, dist: 86, fov: 26, sx: 0.20, sy: 0, lens: 0.55, focus: 0, cover: 30, key: [-0.55, 0.9, 0.95] }),
  L({ at: [-39, -14, 0], az: 0.20, el: 0.035, dist: 610, fov: 26, sx: 0.20, sy: 0.0, lens: 0.9, focus: 0, cover: 205, key: [-0.55, 0.9, 0.95] }),
];
const tallShift = [[-0.03, 0.17, 1.75], [0.05, 0.14, 2.2], [0.12, 0.14, 2.3], [0.12, 0.035, 2.05], [0.04, 0.17, 1.5], [0.06, 0.17, 1.3], [0, 0.17, 1.6], [0, 0.15, 1.35], [0.0, -0.085, 2.25]];
const poses = () => { const a = stage.aspect, k = smooth(1.35, 0.75, a); return wide.map((p, i) => ({ ...p, sx: mix(p.sx, tallShift[i][0], k), sy: mix(p.sy, tallShift[i][1], k), dist: p.dist * mix(a < 1.35 ? 1 : 1, tallShift[i][2], k) })); };

const track = new Track(); const out = { target: new THREE.Vector3() }; let list = poses(); stage.onresize = () => { list = poses(); };
stage.prerender = (i) => { doorSky.value = i < 8 ? smooth(1, 1.3, track.t) : 1; };
const st = { turn: 0, wantTurn: 0, wob: 0, bench: 0 }; const cv = new THREE.Vector3();
let lastCuts = '', benchTurn = 0, benchWant = 0, jig = 0;

function pose(dt) {
  let moved = track.step(dt); const t = track.t, u = track.u, p = stage.pointer;
  poseAt(list, t, stage.pose);
  const calm = 1 - smooth(2.6, 3, t) * (1 - smooth(3, 3.4, t)) * 0.8;
  stage.pose.az += p.x * 0.055 * calm; stage.pose.el -= p.y * 0.03 * calm;
  if (Math.abs(p.x - st.px || 0) + Math.abs(p.y - st.py || 0) > 1e-4) moved = true; st.px = p.x; st.py = p.y;

  // cutaway: the near half leaves before the camera comes round, returns after it goes back
  const open = smoother(0.12, 0.72, t) * (1 - smoother(3.30, 3.92, t));
  near.position.x = open * 62; near.visible = open < 0.999;
  if (setBlock(smoother(0.25, 0.95, t) * (1 - smoother(3.05, 3.62, t)))) moved = true;
  const early = t < 2; // until the side view the door is only a colour
  parts.plain_far.visible = parts.plain_near.visible = early; parts.leaf_far.visible = parts.leaf_near.visible = !early;
  fittings.visible = t > 3.2; facade.visible = t > 3.55; parts.bolt.visible = parts.edgeplate.visible = !early;
  parts.hall.visible = t > 7.2;

  // the key: waiting, entering, home
  const enter = smoother(0.06, 0.94, u[1]); let off = t < 1 ? mix(5.4, 3.35, smoother(0.1, 1, t)) : t < 1.0001 ? mix(3.35, 0, enter) : 0;
  if (t > 1) off = mix(3.35, 0, enter) * (1 - smooth(1, 1.3, t));
  key.position.z = off; key.rotation.z = -0.78 * (1 - smoother(0, 0.6, t)); key.position.y = 0.12 * (1 - smoother(0, 0.6, t));

  // turning: shown once while level, then belongs to the visitor, then opens the door
  const show = smoother(0.35, 0.8, u[2]) * (1 - smoother(2.0, 2.5, t)) * 0.95;
  const inBench = smooth(2.75, 2.95, t) * (1 - smooth(3.05, 3.3, t));
  if (inBench < 0.5) benchWant = 0;
  const bt = damp(benchTurn, benchWant, 6, dt); if (Math.abs(bt - benchTurn) > 1e-4) { benchTurn = bt; moved = true; } else if (benchTurn !== benchWant) { benchTurn = benchWant; moved = true; }
  if (jig > 0) { jig = Math.max(0, jig - dt * 1.6); moved = true; }
  const last = smoother(0.05, 0.28, u[8]) * (t > 7.98 ? 1 : 0);
  st.turn = Math.max(show, benchTurn * inBench, last) * Math.PI / 2;
  plug.rotation.z = -st.turn - Math.sin(jig * 40) * jig * 0.05;
  parts.plug_near.rotation.z = plug.rotation.z; parts.bolt.position.x = 2.1 * (1 - clamp(last)) * (t > 3.3 ? 1 : 0);

  // cuts ease to their targets so pins ride up and down the way they would under a file
  for (let i = 0; i < 5; i++) { const v = damp(live[i], cuts[i], 14, dt); if (Math.abs(v - live[i]) > 1e-3) { live[i] = v; moved = true; } else if (live[i] !== cuts[i]) { live[i] = cuts[i]; moved = true; } }
  const sig = live.join(); if (sig !== lastCuts) { lastCuts = sig; blade.set(live); }
  for (let i = 0; i < 5; i++) {
    const want = SHEAR - cutHeight(code[i]), l = damp(pinLen[i], want, 9, dt);
    if (Math.abs(l - pinLen[i]) > 1e-4) { pinLen[i] = l; kp[i].geometry.dispose(); kp[i].geometry = keyPinGeo(l); moved = true; } else if (pinLen[i] !== want) { pinLen[i] = want; kp[i].geometry.dispose(); kp[i].geometry = keyPinGeo(want); moved = true; }
    const y = pinRest(live, i, off); kp[i].position.y = y; const top = Math.max(y + pinLen[i], st.turn > 0.12 ? SHEAR : -9);
    dp[i].position.y = top; sp[i].mesh.position.y = top + DRIVER; sp[i].set(CEIL - top - DRIVER);
  }
  M.line.opacity = smooth(1.35, 1.9, t) * (1 - smooth(3.05, 3.3, t)) * 0.95; shear.visible = M.line.opacity > 0.01;

  // the door
  const swing = smoother(0.24, 0.92, u[8]) * (t > 7.98 ? 1 : 0); door.rotation.y = swing * 1.22;
  spill.intensity = smooth(0.0, 0.7, swing) * 5200; hallMat.color.setScalar(4 * 0.62 * smooth(0, 0.35, swing) + 0.02);

  // light and shadow coverage
  const i = Math.min(Math.floor(t), list.length - 1), j = Math.min(i + 1, list.length - 1), f = t - i, a = list[i], b = list[j];
  const d = stage.key.userData.dir; d.set(mix(a.key[0], b.key[0], f), mix(a.key[1], b.key[1], f), mix(a.key[2], b.key[2], f)).normalize();
  const R = Math.exp(mix(Math.log(a.cover), Math.log(b.cover), f)) * (stage.aspect < 1 ? 1.25 : 1.12); cv.copy(stage.pose.target); if (t > 6.9) cv.lerp(new THREE.Vector3(-39, -10, 20), smooth(7, 7.6, t)); stage.cover(cv, R);
  return moved;
}

/* the bench */
const box = $('.cuts'), status = $('#status'), turn = $('#turn'), rekey = $('#rekey'), rows = [];
cuts.forEach((d, i) => { const l = document.createElement('label'); l.innerHTML = `<span>Cut ${i + 1}</span><output>${d}</output><input type="range" min="0" max="8" step="1" value="${d}" aria-label="Cut ${i + 1} depth">`; box.append(l); const inp = l.querySelector('input'); rows.push([inp, l.querySelector('output')]); inp.addEventListener('input', () => setCut(i, +inp.value)); });
const fits = () => cuts.every((d, i) => d === code[i]);
const worst = () => { let k = 0; cuts.forEach((d, i) => { if (Math.abs(d - code[i]) > Math.abs(cuts[k] - code[k])) k = i; }); return k; };
function read() { rekey.disabled = fits(); if (fits()) { status.textContent = 'All five level. Turn it.'; return; } const n = cuts.filter((d, i) => d !== code[i]).length; status.textContent = n === 1 ? 'One pin is off the line.' : `${['', '', 'Two', 'Three', 'Four', 'Five'][n]} pins are off the line.`; }
function setCut(i, d) { d = clamp(Math.round(d), 0, 8); if (cuts[i] === d) return; cuts[i] = d; rows[i][0].value = d; rows[i][1].textContent = d; benchWant = 0; read(); stage.touch(); }
turn.addEventListener('click', () => {
  if (fits()) { benchWant = benchWant ? 0 : 1; status.textContent = benchWant ? 'It turns. The bolt draws back and the door is open.' : 'Locked again.'; turn.textContent = benchWant ? 'Turn it back' : 'Turn the key'; }
  else { jig = 1; const k = worst(), mm = Math.abs(cuts[k] - code[k]) * STEP * 10; status.textContent = `Stuck. Pin ${k + 1} sits ${mm.toFixed(1)} mm too ${cuts[k] < code[k] ? 'high' : 'low'}.`; }
  stage.touch();
});
rekey.addEventListener('click', () => { cuts.forEach((d, i) => { code[i] = d; }); rekey.disabled = true; status.textContent = 'New pins in. This key works now, and the old one never will again.'; stage.touch(); });
rekey.disabled = true;

// drag the teeth themselves
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), -0.1), hit = new THREE.Vector3(), nd = new THREE.Vector2(); let grab = -1;
const probe = (e) => { nd.set(e.clientX / stage.w * 2 - 1, 1 - e.clientY / stage.h * 2); ray.setFromCamera(nd, stage.camera); return ray.ray.intersectPlane(plane, hit); };
const over = () => { if (track.t < 2.9 || track.t > 3.1) return -1; let k = -1, m = 0.24; PIN_Z.forEach((z, i) => { const d = Math.abs(hit.z - z); if (d < m) { m = d; k = i; } }); return hit.y < 0.75 && hit.y > -0.6 ? k : -1; };
addEventListener('pointerdown', (e) => { if (e.target.closest?.('a,button,input,label') || !probe(e)) return; grab = over(); if (grab >= 0) { e.preventDefault(); document.body.style.userSelect = 'none'; } });
addEventListener('pointermove', (e) => { if (!stage.started || track.t < 2.7 || track.t > 3.3) { if (grab < 0) document.body.style.cursor = ''; return; } if (!probe(e)) return; if (grab >= 0) setCut(grab, (0.32 - hit.y) / STEP); document.body.style.cursor = grab >= 0 || over() >= 0 ? 'ns-resize' : ''; }, { passive: true });
addEventListener('touchmove', (e) => { if (grab >= 0) e.preventDefault(); }, { passive: false });
const drop = () => { grab = -1; document.body.style.userSelect = ''; }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

build().then(() => {
  stage.updaters.push(pose); window.__goto = (v) => track.goto(v); window.__s = { stage, track, setCut, cuts, code, st, parts };
  pose(0); stage.start(); if (!CAPTURE) stage.frame(); document.documentElement.classList.add('ready'); window.__ready = true;
}).catch((e) => { console.error(e); document.documentElement.classList.add('no-gl'); });
