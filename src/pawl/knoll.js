// Where every part lies once the bike is in pieces. u runs right, v runs up the page, in decimetres.
import * as THREE from 'three';
const Q = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
const spin = (q, deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg)).multiply(q);
const upright = (deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(deg));
const side = Q([1, 0, 0], [0, 0, -1], [0, 1, 0]), front = Q([0, 1, 0], [0, 0, -1], [-1, 0, 0]), axle = Q([0, -1, 0], [0, 0, -1], [1, 0, 0]), top = new THREE.Quaternion();
const st = upright(-17.5), se = upright(-17);
export const LAY = {
  tyre_f: [side, -8.9, 2.7], rim_f: [side, -8.9, 2.7], tyre_r: [side, 8.9, 2.7], rim_r: [side, 8.9, 2.7],
  hub_f: [axle, -9.35, 4.62], qr_f: [axle, -8.75, 4.12], hub_r: [axle, 8.35, 4.62], qr_r: [axle, 9.0, 4.12],
  frame: [side, 0, 3.0], fork: [spin(front.clone().multiply(st), 90), -1.55, -1.35],
  bar: [front, -9.7, -2.2], lever_r: [side, -6.45, -2.15], lever_l: [side, -5.2, -2.15],
  stem: [side.clone().multiply(st), -11.3, -4.6], headset_lower: [st, -10.0, -4.05], headset_upper: [st, -10.0, -4.95],
  saddle: [top, -7.7, -4.6], seatpost: [spin(side.clone().multiply(se), 90), -3.3, -3.0], collar: [se, -1.35, -3.0],
  brake_f: [front, -5.35, -4.75], brake_r: [front.clone().multiply(upright(0)), -4.0, -4.75],
  crank_r: [spin(side, 90), -1.6, -4.15], crank_l: [spin(side, 90), -1.75, -5.35], chainring: [side, 1.15, -3.9], bb: [axle, 1.15, -5.35],
  pedal_r: [top, 2.75, -3.6], pedal_l: [top, 2.75, -5.0], lockring: [side, 3.75, -1.5],
  derailleur: [side, 4.35, -5.0], cage: [side, 5.35, -5.0], jockey0: [side, 6.2, -4.72], jockey1: [side, 6.2, -5.3],
};
{ const d = [12, 13, 15, 17, 19, 21, 24, 28].map((n) => 0.127 * n / Math.PI + 0.09); let u = 4.25; d.forEach((w, i) => { LAY[`cog${i}`] = [side, u + w / 2, -1.5]; u += w + 0.13; }); }
export const FLOOR = -2.75;
export const COIL = [2.55, -1.75];
export const spokeAt = (w, i) => [(w ? 8.9 : -8.9) + (i - 15.5) * 0.125, 2.15]; // upright, 32 to a wheel
export const nippleAt = (w, i) => [(w ? 8.9 : -8.9) + (i - 15.5) * 0.125, 0.45];
export const boltAt = (i) => [7.25 + (i % 8) * 0.28, -4.62 - Math.floor(i / 8) * 0.36];
export const ballAt = (i) => [9.95 + (i % 10) * 0.2, -4.62 - Math.floor(i / 10) * 0.24];
// the chain laid out in two straight runs and a turn
export function chainAt(s, len, out) {
  const r = 0.36, run = (len - Math.PI * r) / 2, u0 = 4.25, v0 = -2.85;
  if (s < run) { out.x = u0 + s; out.y = v0; } else if (s < run + Math.PI * r) { const a = Math.PI / 2 - (s - run) / r; out.x = u0 + run + r * Math.cos(a); out.y = v0 - r + r * Math.sin(a); } else { out.x = u0 + run - (s - run - Math.PI * r); out.y = v0 - 2 * r; }
  return out;
}
export const SIDE = side;
