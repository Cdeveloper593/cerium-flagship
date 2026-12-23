// Rain, made of noise. Time slows, and so does the sound: the hiss drops and closes up, and the drips spread out.
export class Sound {
  constructor() { this.on = false; }
  start() {
    const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), out = this.out = c.createGain(); out.gain.value = 0; out.connect(c.destination);
    const n = c.sampleRate * 4, b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let p = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; p = 0.86 * p + 0.14 * w; d[i] = w * 0.35 + p * 0.9; } for (let k = 0; k < 2200; k++) { const at = Math.random() * (n - 900) | 0, a = Math.random() ** 3 * 0.8; for (let i = 0; i < 700; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 70); } }
    const s = this.s = c.createBufferSource(); s.buffer = b; s.loop = true; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 240; const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000; this.g = c.createGain(); this.g.gain.value = 0.4; s.connect(hp).connect(lp).connect(this.g).connect(out); s.start(); this.next = c.currentTime + 0.5;
  }
  toggle() { if (!this.c) this.start(); this.on = !this.on; this.c.resume(); this.out.gain.setTargetAtTime(this.on ? 0.55 : 0, this.c.currentTime, 0.35); return this.on; }
  drip(v) { const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), f = 620 + Math.random() * 520; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.07); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.24); p.pan.value = Math.random() * 1.2 - 0.6; o.connect(g).connect(p).connect(this.out); o.start(t); o.stop(t + 0.3); }
  update(flow, amount, indoors) { if (!this.on) return; const t = this.c.currentTime, k = 0.25; this.s.playbackRate.setTargetAtTime(0.22 + 0.78 * flow, t, k); this.lp.frequency.setTargetAtTime((260 + 7200 * flow) * (1 - 0.7 * indoors), t, k); this.g.gain.setTargetAtTime(amount * (0.16 + 0.3 * flow), t, k); if (t > this.next) { this.drip(0.05 + 0.13 * indoors); this.next = t + (indoors ? 0.9 : 1.6) + Math.random() * 1.8; } }
}
