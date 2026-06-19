// Procedural audio engine (Web Audio API). All SFX + BGM are SYNTHESISED in
// code — no sample files — so there are ZERO copyright concerns. Real CC0
// tracks can be layered in later via loadTrack(); see README audio notes.

// BGM moods. Each is a 4-bar chord progression (MIDI) + tempo + pad level.
//   menu      — anthemic, mid-energy title theme
//   prebattle — dark, tense "calm before the storm" (drone + heartbeat + ticking)
//   battle    — driving combat
const MOODS = {
  menu: {
    tempo: 108,
    padGain: 0.05,
    prog: [
      { root: 33, notes: [45, 48, 52] }, // Am
      { root: 29, notes: [41, 45, 48] }, // F
      { root: 36, notes: [48, 52, 55] }, // C
      { root: 31, notes: [43, 47, 50] }, // G
    ],
  },
  prebattle: {
    tempo: 82,
    padGain: 0.085,
    prog: [
      { root: 33, notes: [45, 48, 52] }, // Am
      { root: 33, notes: [45, 48, 52] }, // Am
      { root: 38, notes: [50, 53, 57] }, // Dm
      { root: 28, notes: [52, 56, 59] }, // E (E G# B) — leading tension
    ],
  },
  battle: {
    tempo: 150,
    padGain: 0.04,
    prog: [
      { root: 33, notes: [45, 48, 52] }, // Am
      { root: 36, notes: [48, 52, 55] }, // C
      { root: 38, notes: [50, 53, 57] }, // Dm
      { root: 28, notes: [52, 56, 59] }, // E
    ],
  },
};

class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.muted = false;
    this._noise = null;
    this._bgm = null;
    this._bgmName = null;
    this._desired = null;
  }

  _ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.85;
    this.sfxGain.connect(this.master);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.38;
    this.musicGain.connect(this.master);
    // 2s of white noise reused by all noise-based SFX
    const len = this.ctx.sampleRate * 2;
    this._noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this._noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  // Resume the context on a user gesture (required by browser autoplay policy).
  resume() {
    this._ensure();
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') {
      this.ctx.resume().then(() => this._syncBgm()).catch(() => {});
    } else {
      this._syncBgm();
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // ---- low-level synth helpers --------------------------------------------
  _tone({ type = 'sine', freq, freqEnd = null, dur = 0.2, gain = 0.3, attack = 0.004, dest, detune = 0, when = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(Math.max(1, freq), t0);
    if (freqEnd != null) o.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(dest || this.sfxGain);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  _noiseBurst({ dur = 0.2, gain = 0.4, type = 'bandpass', freq = 2000, freqEnd = null, q = 1, dest, when = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (freqEnd != null) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(dest || this.sfxGain);
    src.start(t0, Math.random() * 1.0, dur + 0.05);
    src.stop(t0 + dur + 0.05);
  }

  // ---- SFX -----------------------------------------------------------------
  ui(kind = 'click') {
    this.resume();
    const f = kind === 'select' ? 760 : kind === 'back' ? 320 : 540;
    this._tone({ type: 'triangle', freq: f, freqEnd: f * 1.25, dur: 0.07, gain: 0.16, attack: 0.002 });
  }

  launchCharge() {
    this.resume();
    this._tone({ type: 'sawtooth', freq: 120, freqEnd: 700, dur: 0.9, gain: 0.12 });
  }

  launchRelease(zone) {
    this.resume();
    // ripcord zip
    this._noiseBurst({ dur: 0.3, gain: 0.3, type: 'bandpass', freq: 600, freqEnd: 3200, q: 1.2 });
    if (zone === 'perfect') {
      [784, 1047, 1319].forEach((f, i) => this._tone({ type: 'triangle', freq: f, dur: 0.25, gain: 0.2, when: i * 0.06 }));
    } else if (zone === 'slip') {
      this._tone({ type: 'square', freq: 220, freqEnd: 140, dur: 0.3, gain: 0.18 });
    } else {
      this._tone({ type: 'triangle', freq: 660, dur: 0.18, gain: 0.18 });
    }
  }

  clash(intensity = 0.5) {
    this.resume();
    const v = 0.22 + intensity * 0.5;
    this._noiseBurst({ dur: 0.11, gain: v * 0.5, type: 'highpass', freq: 1900 });
    [3100, 4500, 5900].forEach((f, i) =>
      this._tone({ type: 'square', freq: f * (0.95 + Math.random() * 0.1), dur: 0.17 - i * 0.03, gain: v * 0.1, attack: 0.002 })
    );
    this._tone({ type: 'sine', freq: 190, freqEnd: 80, dur: 0.12, gain: v * 0.32 });
  }

  crit() {
    this.resume();
    // electric zap + boom
    this._tone({ type: 'sawtooth', freq: 1500, freqEnd: 280, dur: 0.26, gain: 0.26 });
    this._noiseBurst({ dur: 0.3, gain: 0.26, type: 'bandpass', freq: 5200, freqEnd: 1400, q: 0.7 });
    this._tone({ type: 'square', freq: 95, freqEnd: 48, dur: 0.22, gain: 0.32 });
  }

  knockback() {
    this.resume();
    this._tone({ type: 'sine', freq: 170, freqEnd: 60, dur: 0.18, gain: 0.36 });
    this._noiseBurst({ dur: 0.26, gain: 0.22, type: 'bandpass', freq: 400, freqEnd: 1700, q: 0.8 });
  }

  ringout() {
    this.resume();
    this._noiseBurst({ dur: 0.45, gain: 0.32, type: 'bandpass', freq: 300, freqEnd: 3200, q: 0.9 });
    this._tone({ type: 'sine', freq: 240, freqEnd: 900, dur: 0.4, gain: 0.18 });
    this._tone({ type: 'sine', freq: 140, freqEnd: 50, dur: 0.3, gain: 0.3, when: 0.32 });
  }

  burst() {
    this.resume();
    this._noiseBurst({ dur: 0.6, gain: 0.5, type: 'lowpass', freq: 1400, freqEnd: 220 });
    this._tone({ type: 'sine', freq: 130, freqEnd: 30, dur: 0.55, gain: 0.5 });
    for (let i = 0; i < 5; i++) this._noiseBurst({ dur: 0.08, gain: 0.13, type: 'highpass', freq: 3200, when: i * 0.04 });
  }

  spinout() {
    this.resume();
    this._tone({ type: 'sawtooth', freq: 420, freqEnd: 55, dur: 0.9, gain: 0.22 });
    this._noiseBurst({ dur: 0.9, gain: 0.12, type: 'lowpass', freq: 900, freqEnd: 200 });
  }

  cheer() {
    this.resume();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.28, t0 + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(t0, Math.random());
    src.stop(t0 + 1.7);
  }

  victory() {
    this.resume();
    [523, 659, 784, 1047].forEach((f, i) => this._tone({ type: 'triangle', freq: f, dur: 0.32, gain: 0.22, when: i * 0.12 }));
  }
  defeat() {
    this.resume();
    [440, 349, 262].forEach((f, i) => this._tone({ type: 'sawtooth', freq: f, dur: 0.4, gain: 0.18, when: i * 0.16 }));
  }

  // ---- BGM (procedural lookahead sequencer) --------------------------------
  playBgm(name) {
    this._desired = name;
    this._syncBgm();
  }
  stopBgm() {
    if (this._bgm) {
      this._bgm.stop();
      this._bgm = null;
    }
    this._bgmName = null;
  }
  _syncBgm() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this._bgmName === this._desired) return;
    if (this._bgm) {
      this._bgm.stop();
      this._bgm = null;
    }
    if (this._desired) {
      this._bgm = this._startSequencer(this._desired);
      this._bgmName = this._desired;
    }
  }

  _m2f(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  _kick(when, gain = 0.9) {
    this._tone({ type: 'sine', freq: 150, freqEnd: 45, dur: 0.18, gain: 0.5 * gain, attack: 0.002, dest: this.musicGain, when });
  }
  _hat(when, gain = 1) {
    this._noiseBurst({ dur: 0.035, gain: 0.06 * gain, type: 'highpass', freq: 8200, dest: this.musicGain, when });
  }
  _tom(when, gain = 1) {
    this._tone({ type: 'sine', freq: 210, freqEnd: 80, dur: 0.24, gain: 0.3 * gain, attack: 0.003, dest: this.musicGain, when });
  }
  _pluck(when, midi, { type = 'triangle', dur = 0.2, gain = 0.12 } = {}) {
    this._tone({ type, freq: this._m2f(midi), dur, gain, attack: 0.006, dest: this.musicGain, when });
  }
  _padChord(when, midis, dur, gain) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(460, t0);
    filt.frequency.linearRampToValueAtTime(1500, t0 + dur * 0.7); // opening filter = rising tension
    filt.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.3);
    g.gain.setValueAtTime(gain, t0 + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    filt.connect(g).connect(this.musicGain);
    for (const m of midis) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = this._m2f(m);
      o.detune.value = (Math.random() - 0.5) * 9;
      o.connect(filt);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    }
  }

  _startSequencer(mood) {
    const ctx = this.ctx;
    const cfg = MOODS[mood] || MOODS.menu;
    const beat = 60 / cfg.tempo;
    const step = beat / 4; // 16th note
    const barLen = beat * 4;
    let i = 0;
    let arp = 0;
    let next = ctx.currentTime + 0.1;
    let stopped = false;

    const tick = () => {
      if (stopped) return;
      while (next < ctx.currentTime + 0.2) {
        const s = i % 16;
        const bar = Math.floor(i / 16);
        const chord = cfg.prog[bar % cfg.prog.length];
        const when = next - ctx.currentTime;
        if (s === 0) this._padChord(when, chord.notes, barLen * 0.96, cfg.padGain);

        if (mood === 'battle') {
          if (s % 4 === 0) this._kick(when);
          if (s % 2 === 1) this._hat(when, 0.8);
          if (s % 2 === 0) this._pluck(when, chord.root + 12, { type: 'sawtooth', dur: 0.2, gain: 0.14 });
          this._pluck(when, chord.notes[arp % chord.notes.length] + 12, { type: 'square', dur: 0.12, gain: 0.06 });
          arp++;
        } else if (mood === 'prebattle') {
          if (s % 2 === 0) this._hat(when, 0.45); // ticking tension
          if (s === 0) this._kick(when, 0.7);
          if (s === 3) this._kick(when, 0.4); // heartbeat echo
          if (s === 8) this._tom(when, 0.5);
          if (s === 0) this._pluck(when, chord.root, { type: 'sawtooth', dur: barLen * 0.55, gain: 0.13 }); // low drone
          if (s === 6 || s === 12) this._pluck(when, chord.notes[(bar + (s === 12 ? 1 : 0)) % chord.notes.length] + 12, { type: 'triangle', dur: 0.5, gain: 0.06 });
        } else {
          if (s === 0 || s === 8) this._kick(when, 0.5);
          if (s % 4 === 0) this._pluck(when, chord.root, { type: 'triangle', dur: 0.5, gain: 0.13 });
          if (s % 2 === 0) {
            this._pluck(when, chord.notes[arp % chord.notes.length] + 12, { type: 'triangle', dur: 0.3, gain: 0.07 });
            arp++;
          }
        }
        next += step;
        i++;
      }
    };
    const id = setInterval(tick, 40);
    tick();
    return { stop: () => { stopped = true; clearInterval(id); } };
  }
}

export const audio = new AudioManager();
