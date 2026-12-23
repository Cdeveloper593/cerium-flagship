// The working parts that change shape: key blade, pins, springs. Units are centimetres, plug axis is Z.
import * as THREE from 'three';

export const PIN_Z = [0, 1, 2, 3, 4].map((i) => -0.62 - 0.42 * i);
export const SHEAR = 0.65, DRIVER = 0.5, CEIL = 1.97, STEP = 0.04;
const TIP = -2.66, FACE = 0.70, TOP = 0.36, FLOOR = -0.16;
export const cutHeight = (d) => 0.32 - d * STEP;

export function bladeTop(cuts, z) {
  if (z < TIP) return -9;
  let h = TOP;
  for (let i = 0; i < 5; i++) h = Math.min(h, cutHeight(cuts[i]) + Math.max(0, Math.abs(z - PIN_Z[i]) - 0.065) * 1.05);
  return Math.min(h, -0.2 + (z - TIP) * 1.15);
}
// how high the key holds pin i when the key has been pulled out by `off`
export function pinRest(cuts, i, off) {
  let y = FLOOR;
  for (let k = -7; k <= 7; k++) { const d = (k / 7) * 0.145; y = Math.max(y, bladeTop(cuts, PIN_Z[i] + d - off) - Math.max(0, Math.abs(d) - 0.045) * 0.8); }
  return y;
}

export class Blade {
  constructor(mat) {
    this.n = 300; this.sec = 14;
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array((this.n * this.sec * 2 + (this.sec - 2) * 2) * 9);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.pos.length), 3));
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  section(z, cuts) {
    const h = Math.max(bladeTop(cuts, z), -0.2), t = Math.max(0, 0.16 - (z - TIP)), b = -0.48 + t, cl = (y) => Math.max(y, b), c = 0.012;
    return [[-0.1 + c, b], [0.1 - c, b], [0.1, b + c], [0.1, cl(-0.24)], [0.035, cl(-0.21)], [0.035, cl(-0.11)], [0.1, cl(-0.08)], [0.1, h - c], [0.1 - c, h], [-0.1 + c, h], [-0.1, h - c], [-0.1, cl(-0.27)], [-0.03, cl(-0.31)], [-0.1, cl(-0.40)]];
  }
  set(cuts) {
    const p = this.pos, n = this.n, m = this.sec; let k = 0; const put = (s, z) => { p[k++] = s[0]; p[k++] = s[1]; p[k++] = z; };
    let A = this.section(FACE, cuts), za = FACE;
    const cap = (s, z, flip) => { for (let j = 1; j < m - 1; j++) { put(s[0], z); put(s[flip ? j + 1 : j], z); put(s[flip ? j : j + 1], z); } };
    cap(A, za, false);
    for (let i = 1; i <= n; i++) {
      const z = FACE + (TIP + 0.001 - FACE) * (i / n), B = this.section(z, cuts);
      for (let j = 0; j < m; j++) { const j2 = (j + 1) % m; put(A[j], za); put(B[j], z); put(B[j2], z); put(A[j], za); put(B[j2], z); put(A[j2], za); }
      A = B; za = z;
    }
    cap(A, za, true);
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
}

const lathe = (pts, mat) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 40), mat); m.castShadow = m.receiveShadow = true; return m; };
export const keyPinGeo = (len) => { const r = 0.146; return new THREE.LatheGeometry([[0, 0], [0.045, 0], [r - 0.006, 0.078], [r, 0.09], [r, len - 0.022], [r - 0.018, len - 0.002], [0, len]].map((p) => new THREE.Vector2(...p)), 40); };
export const driverPin = (mat) => { const r = 0.146, L = DRIVER; return lathe([[0, 0], [r - 0.018, 0.002], [r, 0.022], [r, 0.15], [r - 0.045, 0.18], [r - 0.045, 0.32], [r, 0.35], [r, L - 0.03], [r - 0.03, L], [0, L]], mat); };

export class Spring {
  constructor(mat) {
    this.turns = 7; this.seg = this.turns * 18; this.side = 8; const g = new THREE.BufferGeometry(), V = (this.seg + 1) * this.side;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const ix = []; for (let i = 0; i < this.seg; i++) for (let j = 0; j < this.side; j++) { const a = i * this.side + j, b = i * this.side + (j + 1) % this.side; ix.push(a, b, a + this.side, b, b + this.side, a + this.side); }
    g.setIndex(ix); this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.h = -1;
  }
  set(h) {
    if (Math.abs(h - this.h) < 1e-5) return; this.h = h;
    const R = 0.112, w = 0.0165, P = this.mesh.geometry.attributes.position.array, N = this.mesh.geometry.attributes.normal.array; let k = 0;
    for (let i = 0; i <= this.seg; i++) {
      const s = i / this.seg, a = s * this.turns * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), e = s < 0.12 ? s * 0.3 : s > 0.88 ? 1 - (1 - s) * 0.3 : 0.036 + (s - 0.12) / 0.76 * 0.928, y = w + e * (h - 2 * w);
      for (let j = 0; j < this.side; j++) { const b = j / this.side * Math.PI * 2, cr = Math.cos(b), cy = Math.sin(b); P[k] = ca * (R + w * cr); P[k + 1] = y + w * cy; P[k + 2] = sa * (R + w * cr); N[k] = ca * cr; N[k + 1] = cy; N[k + 2] = sa * cr; k += 3; }
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}
