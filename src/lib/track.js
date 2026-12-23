// Track: turns the document's own scroll into a timeline. Nothing is hijacked.
// Every [data-beat] section is a stop. While a section taller than the screen is passing, the timeline
// holds on its number and `u` runs 0..1; between two sections it eases from one number to the next.
import { clamp, damp, smoother, REDUCED, CAPTURE } from './stage.js';

export class Track {
  constructor(root = document) {
    this.els = [...root.querySelectorAll('[data-beat]')];
    this.t = this.tt = 0; this.u = this.els.map(() => 0); this.uu = this.els.map(() => 0);
    this.measure(); new ResizeObserver(() => this.measure()).observe(document.body);
    addEventListener('resize', () => this.measure());
    this.snap = true;
  }
  measure() {
    const y = scrollY; this.vh = innerHeight;
    this.r = this.els.map((e) => { const b = e.getBoundingClientRect(); const a = b.top + y; return [a, Math.max(a, a + b.height - this.vh)]; });
    if (this.r.length) { const max = document.documentElement.scrollHeight - this.vh; const l = this.r[this.r.length - 1]; if (l[0] > max) l[0] = l[1] = max; }
  }
  read() {
    const y = scrollY, r = this.r; let t = 0;
    for (let i = 0; i < r.length; i++) {
      const [a, b] = r[i];
      this.uu[i] = b > a ? clamp((y - a) / (b - a)) : y >= a ? 1 : 0;
      if (y >= a) t = i + (i < r.length - 1 && y > b ? smoother(0.04, 0.96, (y - b) / Math.max(1, r[i + 1][0] - b)) : 0);
    }
    this.tt = REDUCED ? Math.round(t) : t;
  }
  // "2" stops at section 2, "2:0.5" is halfway through it, "2.5" is halfway to section 3
  goto(v) {
    const [a, u] = String(v).split(':').map(Number), i = Math.floor(a), f = a - i, r = this.r[i]; this.measure();
    const y = u !== undefined ? r[0] + u * (r[1] - r[0]) : f ? r[1] + f * (this.r[i + 1][0] - r[1]) : r[0];
    scrollTo({ top: y, behavior: 'instant' }); this.snap = true;
  }
  // pinned words fade as their scene leaves, so they never cross the next one
  fade() {
    this.pins ??= this.els.map((e) => e.querySelector('.pin.foot'));
    this.pins.forEach((p, i) => { if (!p) return; const d = this.t - i, o = d > 0 ? 1 - clamp((d - 0.02) / 0.3) : 1; if (p._o !== o) { p._o = o; p.style.opacity = o; p.style.visibility = o ? '' : 'hidden'; } });
  }
  // returns true while still settling
  step(dt) {
    const m = this.advance(dt); this.fade(); return m;
  }
  advance(dt) {
    this.read();
    if (this.snap || REDUCED || CAPTURE) { const moved = this.t !== this.tt || this.u.some((v, i) => v !== this.uu[i]) || this.snap; this.t = this.tt; this.u = this.uu.slice(); this.snap = false; return moved; }
    let moved = false;
    const n = damp(this.t, this.tt, 7, dt); if (Math.abs(n - this.t) > 2e-5) { this.t = n; moved = true; } else if (this.t !== this.tt) { this.t = this.tt; moved = true; }
    for (let i = 0; i < this.u.length; i++) { const v = damp(this.u[i], this.uu[i], 8, dt); if (Math.abs(v - this.u[i]) > 2e-5) { this.u[i] = v; moved = true; } else if (this.u[i] !== this.uu[i]) { this.u[i] = this.uu[i]; moved = true; } }
    return moved;
  }
}
// blend a list of poses at fractional index t
export function poseAt(list, t, out) {
  const i = Math.min(Math.floor(t), list.length - 1), j = Math.min(i + 1, list.length - 1), f = t - i, a = list[i], b = list[j];
  for (const k of ['az', 'el', 'fov', 'roll', 'sx', 'sy', 'focus', 'lens']) out[k] = (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * f;
  out.dist = Math.exp(Math.log(a.dist) * (1 - f) + Math.log(b.dist) * f);
  out.target.set(a.at[0] + (b.at[0] - a.at[0]) * f, a.at[1] + (b.at[1] - a.at[1]) * f, a.at[2] + (b.at[2] - a.at[2]) * f);
  return out;
}
