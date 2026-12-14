/**
 * Gentle synthesized tactile audio using Web Audio API (no external audio assets).
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
  }

  ensureCtx() {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, duration = 0.06, type = 'sine', gainPeak = 0.08, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  place() {
    this.tone(520, 0.055, 'triangle', 0.07);
  }

  note() {
    this.tone(760, 0.032, 'sine', 0.035);
  }

  erase() {
    this.tone(320, 0.045, 'sine', 0.045);
  }

  error() {
    this.tone(190, 0.09, 'sawtooth', 0.045);
    this.tone(155, 0.12, 'triangle', 0.04, 0.06);
  }

  unitComplete() {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.05, i * 0.055));
  }

  victory() {
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, 0.24, 'triangle', 0.065, i * 0.08));
  }
}

export const sound = new SoundEngine();
