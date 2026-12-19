// Procedural spatial-ish ambience (Web Audio API). No samples: everything is synthesised, so there are no licence concerns.
// Vehicle engine/exhaust audio is NOT implemented (it depends on drivable vehicles).
class Engine {
  ctx: AudioContext | null = null; master!: GainNode; amb!: GainNode; fx!: GainNode; vm = 0.8; va = 0.7; vf = 0.8; river!: GainNode; wind!: GainNode; leaves!: GainNode; murmur!: GainNode; enabled = false
  private lastStep = 0; private nextBird = 0; private nextBoat = 0
  private noise(ctx: AudioContext, seconds = 4) { const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5 + w * 0.15 } return b }
  private layer(type: BiquadFilterType, freq: number, q: number, gain: number, lfo?: { rate: number; depth: number }) {
    const c = this.ctx!, src = c.createBufferSource(); src.buffer = this.noise(c); src.loop = true
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q
    const g = c.createGain(); g.gain.value = gain; src.connect(f).connect(g).connect(this.amb); src.start()
    if (lfo) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = lfo.rate; og.gain.value = lfo.depth; o.connect(og).connect(g.gain); o.start() }
    return g
  }
  start() {
    if (this.ctx) { this.ctx.resume(); return }
    const c = this.ctx = new AudioContext(); this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination); this.amb = c.createGain(); this.fx = c.createGain(); this.amb.connect(this.master); this.fx.connect(this.master); this.amb.gain.value = this.va; this.fx.gain.value = this.vf
    this.river = this.layer('lowpass', 900, 0.5, 0.2, { rate: 0.17, depth: 0.04 })
    this.layer('bandpass', 1800, 0.8, 0.05, { rate: 0.4, depth: 0.02 })
    this.wind = this.layer('bandpass', 420, 0.6, 0.07, { rate: 0.07, depth: 0.05 })
    this.leaves = this.layer('highpass', 3800, 0.5, 0.03, { rate: 0.23, depth: 0.02 })
    this.murmur = this.layer('bandpass', 520, 2.5, 0.02, { rate: 0.5, depth: 0.012 })
    this.setEnabled(this.enabled)
  }
  setEnabled(on: boolean) { this.enabled = on; if (!this.ctx) { if (on) this.start(); return } this.master.gain.cancelScheduledValues(0); this.master.gain.linearRampToValueAtTime(on ? 1.1 * this.vm : 0, this.ctx.currentTime + 0.8) }
  setVolumes(m: number, a: number, f: number) { this.vm = m; this.va = a; this.vf = f; if (!this.ctx) return; const t = this.ctx.currentTime; this.amb.gain.setTargetAtTime(a, t, 0.1); this.fx.gain.setTargetAtTime(f, t, 0.1); if (this.enabled) this.master.gain.setTargetAtTime(1.1 * m, t, 0.1) }
  update(px: number, pz: number, bz: number) {
    if (!this.ctx || !this.enabled) return
    const t = this.ctx.currentTime, d = Math.max(0, bz - pz)       // metres from the embankment
    this.river.gain.setTargetAtTime(0.28 * Math.exp(-d / 28) + 0.05, t, 0.3)
    this.murmur.gain.setTargetAtTime(0.012 + 0.022 * Math.min(1, d / 20), t, 0.5)
    if (t > this.nextBird) { this.nextBird = t + 4 + Math.random() * 9; this.bird() }
    if (t > this.nextBoat) { this.nextBoat = t + 35 + Math.random() * 40; this.boat() }
  }
  private bird() {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); p.pan.value = Math.random() * 2 - 1
    const t = c.currentTime, base = 2600 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4)
    o.type = 'sine'; g.gain.value = 0; for (let i = 0; i < n; i++) { const s = t + i * 0.13; o.frequency.setValueAtTime(base, s); o.frequency.exponentialRampToValueAtTime(base * 1.35, s + 0.08); g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(0.018, s + 0.02); g.gain.linearRampToValueAtTime(0.0001, s + 0.1) }
    o.connect(g).connect(p).connect(this.amb); o.start(t); o.stop(t + n * 0.13 + 0.2)
  }
  private boat() {
    const c = this.ctx!, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), t = c.currentTime
    o.type = 'sawtooth'; o.frequency.value = 52; f.type = 'lowpass'; f.frequency.value = 160
    p.pan.setValueAtTime(-0.9, t); p.pan.linearRampToValueAtTime(0.9, t + 24)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 8); g.gain.linearRampToValueAtTime(0, t + 24)
    o.connect(f).connect(g).connect(p).connect(this.amb); o.start(t); o.stop(t + 25)
  }
  private lastPhase = 0
  stepSound(phase: number, speed: number, onWood: boolean) {
    if (!this.ctx || !this.enabled || speed < 0.4) return
    const i = Math.floor(phase * 2 / Math.PI * 1.0), j = Math.floor(this.lastPhase * 2 / Math.PI)
    this.lastPhase = phase; if (i === j) return
    const c = this.ctx, t = c.currentTime; if (t - this.lastStep < 0.12) return; this.lastStep = t
    const b = c.createBufferSource(); const buf = c.createBuffer(1, c.sampleRate * 0.12, c.sampleRate), d = buf.getChannelData(0)
    for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.exp(-k / (c.sampleRate * (onWood ? 0.03 : 0.012)))
    b.buffer = buf; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = onWood ? 380 : 1900 + Math.random() * 500; f.Q.value = 1.1
    const g = c.createGain(); g.gain.value = Math.min(0.5, 0.18 + speed * 0.06); b.connect(f).connect(g).connect(this.fx); b.start()
  }
}
export const audio = new Engine()
