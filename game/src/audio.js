// NOVA DRIFT — WebAudio oscillator synth only. No audio files anywhere.
// The context is created lazily on the first user gesture so browsers
// allow it; every effect is a short oscillator + gain envelope.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.beamOsc = null;
    this.beamGain = null;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopBeamHum();
    return this.muted;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
      gain.gain.setValueAtTime(vol || 0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Audio is cosmetic; never let it break the game.
    }
  }

  // Short blip when the player starts / a UI action lands.
  blip() {
    this._tone(660, 0.09, 'square', 0.05);
  }

  // Two-note chime when a scan completes.
  scanChime() {
    this._tone(880, 0.16, 'sine', 0.1);
    setTimeout(() => this._tone(1318, 0.22, 'sine', 0.09), 90);
  }

  // Metallic clink while mining (called at intervals, not every frame).
  clink() {
    this._tone(1900 + Math.random() * 500, 0.06, 'triangle', 0.06, 900);
  }

  // Rising arpeggio for the warp jump.
  warpArp() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.22, 'sine', 0.1), i * 85);
    });
  }

  // Low thump for a hull hit / explosion.
  thump() {
    this._tone(110, 0.35, 'sine', 0.22, 38);
    this._tone(55, 0.3, 'triangle', 0.15, 30);
  }

  // Descending line for game over.
  gameOverDescent() {
    [392, 330, 262, 196].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.4, 'sawtooth', 0.07), i * 220);
    });
  }

  // Continuous beam hum while the survey/mining beam is firing.
  startBeamHum() {
    if (!this.ctx || this.muted || this.beamOsc) return;
    try {
      this.beamOsc = this.ctx.createOscillator();
      this.beamGain = this.ctx.createGain();
      this.beamOsc.type = 'sawtooth';
      this.beamOsc.frequency.value = 82;
      this.beamGain.gain.value = 0.035;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 420;
      this.beamOsc.connect(filt).connect(this.beamGain).connect(this.ctx.destination);
      this.beamOsc.start();
    } catch {
      this.beamOsc = null;
    }
  }

  stopBeamHum() {
    if (!this.beamOsc) return;
    try {
      this.beamOsc.stop();
    } catch {
      // already stopped
    }
    this.beamOsc = null;
    this.beamGain = null;
  }
}
