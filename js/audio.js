(function (global) {
  'use strict';

  const ML = (global.MermaidLagoon = global.MermaidLagoon || {});

  // C major pentatonic notes across sweet upper octaves
  const PENTATONIC = [
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.0,  // A5
    1046.5, // C6
    1174.66,// D6
    1318.51 // E6
  ];

  const AMBIENT_NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 659.25];

  class OceanAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.swellGain = null;
      this.muted = false;
      this.initialized = false;
      this.ambientTimer = 2.8;
    }

    init() {
      if (this.initialized) return true;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.master.connect(this.ctx.destination);

        this._startOceanSwell();
        this.initialized = true;
        return true;
      } catch (_err) {
        return false;
      }
    }

    resume() {
      if (!this.initialized) {
        this.init();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    unlock() {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      try {
        const buffer = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch (_err) {
        // Ignore silent unlock fallback errors
      }
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master && this.ctx) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.08);
      }
    }

    isMuted() {
      return this.muted;
    }

    setPaused(paused) {
      if (!this.ctx) return;
      if (paused) {
        if (this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      } else if (!this.muted) {
        this.ctx.resume().catch(() => {});
      }
    }

    _startOceanSwell() {
      const ctx = this.ctx;
      const sampleRate = ctx.sampleRate;
      const len = sampleRate * 4;
      const buffer = ctx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);

      // Gentle pink-ish noise
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.35;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 250;
      filter.Q.value = 0.7;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 90;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      this.swellGain = ctx.createGain();
      this.swellGain.gain.value = 0.045;

      source.connect(filter);
      filter.connect(this.swellGain);
      this.swellGain.connect(this.master);

      source.start();
      lfo.start();
    }

    update(dt, isPlaying) {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      if (!isPlaying) return;
      this.ambientTimer -= dt;
      if (this.ambientTimer <= 0) {
        this.ambientTimer = 4.2 + Math.random() * 3.4;
        const freq = AMBIENT_NOTES[(Math.random() * AMBIENT_NOTES.length) | 0];
        this._tone(freq, 0.032, 1.5, 'sine', 0);
      }
    }

    _tone(freq, peakGain, duration, type = 'sine', delay = 0, glideTo = null) {
      if (!this.initialized || this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime + delay;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (glideTo) {
        osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + duration * 0.85);
      }

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      osc.connect(gain);
      gain.connect(this.master);

      osc.start(t0);
      osc.stop(t0 + duration + 0.04);
    }

    playShellPickup(comboIndex = 0) {
      this.resume();
      const note = PENTATONIC[comboIndex % PENTATONIC.length];
      this._tone(note, 0.14, 0.42, 'sine', 0, note * 1.02);
      this._tone(note * 2, 0.04, 0.28, 'triangle', 0.02);
    }

    playStarPickup(comboIndex = 0) {
      this.resume();
      const idx = comboIndex % (PENTATONIC.length - 1);
      const n1 = PENTATONIC[idx];
      const n2 = PENTATONIC[idx + 2 < PENTATONIC.length ? idx + 2 : PENTATONIC.length - 1];
      this._tone(n1, 0.11, 0.45, 'triangle', 0);
      this._tone(n2, 0.09, 0.52, 'sine', 0.055);
    }

    playPearlPickup() {
      this.resume();
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (let i = 0; i < chord.length; i++) {
        this._tone(chord[i], 0.09, 0.65, 'sine', i * 0.055);
      }
    }

    playTwirl() {
      this.resume();
      this._tone(340, 0.075, 0.34, 'sine', 0, 740);
      this._tone(580, 0.055, 0.14, 'sine', 0.06, 920);
      this._tone(720, 0.045, 0.14, 'sine', 0.14, 1140);
    }

    playArchBoost() {
      this.resume();
      this._tone(392.0, 0.07, 0.75, 'sine', 0);
      this._tone(493.88, 0.06, 0.75, 'sine', 0.05);
      this._tone(587.33, 0.06, 0.85, 'triangle', 0.1);
    }

    playMilestone() {
      this.resume();
      const fanfare = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < fanfare.length; i++) {
        this._tone(fanfare[i], 0.095, 0.55, 'triangle', i * 0.085);
      }
    }

    playStartChime() {
      this.unlock();
      const notes = [523.25, 659.25, 783.99];
      for (let i = 0; i < notes.length; i++) {
        this._tone(notes[i], 0.09, 0.48, 'sine', i * 0.07);
      }
    }

    playEndChime() {
      this.resume();
      const notes = [783.99, 659.25, 523.25];
      for (let i = 0; i < notes.length; i++) {
        this._tone(notes[i], 0.08, 0.55, 'sine', i * 0.08);
      }
    }
  }

  ML.Audio = new OceanAudio();
})(window);
