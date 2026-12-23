// A roller chain of fixed length around chainring, tension pulley, guide pulley and cog.
// Nothing here is keyframed: pick a gear and the cage swings to whatever angle uses up the slack.
import B from './bike.json';

export const PITCH = B.pitch, radius = (n) => PITCH / (2 * Math.sin(Math.PI / n));
const R_RING = radius(42), R_JOCKEY = radius(11);
const V = (x, y) => ({ x, y });
const REST = Math.atan2(B.j1[1] - B.j0[1], B.j1[0] - B.j0[0]), ARM = Math.hypot(B.j1[0] - B.j0[0], B.j1[1] - B.j0[1]);

// Travel direction is the way the chain is pulled. s = +1 when a wheel turns clockwise seen from the drive side.
function loop(rc, zc, cage) {
  const j0 = V(...B.j0), j1 = V(j0.x + ARM * Math.cos(cage), j0.y + ARM * Math.sin(cage));
  const c = [[V(0, 0), R_RING, 1, B.ringZ], [j1, R_JOCKEY, 1, zc], [j0, R_JOCKEY, -1, zc], [V(...B.axR), rc, 1, zc]];
  const t = c.map((a, i) => { const b = c[(i + 1) % 4], dx = b[0].x - a[0].x, dy = b[0].y - a[0].y, l = Math.hypot(dx, dy); const psi = Math.atan2(dy, dx) - Math.asin((a[2] * a[1] - b[2] * b[1]) / l); const L = V(-Math.sin(psi), Math.cos(psi)); return { psi, p: V(a[0].x + a[2] * a[1] * L.x, a[0].y + a[2] * a[1] * L.y), q: V(b[0].x + b[2] * b[1] * L.x, b[0].y + b[2] * b[1] * L.y), z0: a[3], z1: b[3] }; });
  const seg = []; let s = 0;
  for (let i = 0; i < 4; i++) {
    const inn = t[(i + 3) % 4], out = t[i], [o, r, d, z] = c[i];
    let turn = (inn.psi - out.psi) * d; while (turn < 0) turn += Math.PI * 2; while (turn >= Math.PI * 2) turn -= Math.PI * 2;
    const a0 = Math.atan2(inn.q.y - o.y, inn.q.x - o.x); seg.push({ s, l: turn * r, arc: 1, o, r, d, a0, z }); s += turn * r;
    const l = Math.hypot(out.q.x - out.p.x, out.q.y - out.p.y); seg.push({ s, l, p: out.p, q: out.q, z0: out.z0, z1: out.z1 }); s += l;
  }
  return { seg, len: s, j1, cage };
}
const gearAt = (g) => { const i = Math.min(Math.floor(g), 6), f = g - i, e = f * f * (3 - 2 * f); return [radius(B.cogs[i]) + (radius(B.cogs[i + 1]) - radius(B.cogs[i])) * e, B.cogZ[i] + (B.cogZ[i + 1] - B.cogZ[i]) * e]; };
export const LINKS = 2 * Math.round(loop(radius(28), B.cogZ[7], REST + 0.30).len / PITCH / 2);

export function solve(gear) {
  const [rc, zc] = gearAt(gear), want = LINKS * PITCH; let a = REST - 1.9, b = REST + 0.75;
  // swinging the cage back takes up chain, swinging it forward gives chain
  for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (loop(rc, zc, m).len > want) a = m; else b = m; }
  const L = loop(rc, zc, (a + b) / 2); L.rc = rc; L.zc = zc; L.swing = L.cage - REST; return L;
}
export function at(L, s, out) {
  s = ((s % L.len) + L.len) % L.len; let g = L.seg[7]; for (let i = 0; i < 8; i++) if (s < L.seg[i].s + L.seg[i].l) { g = L.seg[i]; break; }
  const u = s - g.s;
  if (g.arc) { const a = g.a0 - g.d * u / g.r; out.x = g.o.x + g.r * Math.cos(a); out.y = g.o.y + g.r * Math.sin(a); out.z = g.z; }
  else { const k = u / g.l; out.x = g.p.x + (g.q.x - g.p.x) * k; out.y = g.p.y + (g.q.y - g.p.y) * k; out.z = g.z0 + (g.z1 - g.z0) * k; }
  return out;
}
// rotation that drops a tooth valley of an n-tooth wheel under the pins riding on arc i
export function mesh(L, i, n, off) { const g = L.seg[i], k = Math.ceil((g.s + g.l * 0.5 - off) / PITCH), s = k * PITCH + off - g.s, a = g.a0 - g.d * s / g.r, st = Math.PI * 2 / n; return ((a % st) + st) % st; }
