// Tidechart sound: tiny WebAudio oscillator voices, created lazily after the
// first user gesture so the browser never blocks or warns about autoplay.

export class TideAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
  }

  ensureStarted() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(frequency, seconds, { type = 'sine', volume = 0.18, slideTo = null, delay = 0 } = {}) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  splash() {
    // A soft downward blip reads as an oar dip without needing samples.
    this.tone(320 + Math.random() * 90, 0.11, { type: 'sine', volume: 0.045, slideTo: 150 });
  }

  bellDing(step = 0) {
    const base = [880, 1046.5, 1318.5][Math.min(step, 2)];
    this.tone(base, 0.55, { type: 'sine', volume: 0.22 });
    this.tone(base * 2.76, 0.28, { type: 'sine', volume: 0.06 });
    this.tone(base * 1.5, 0.4, { type: 'triangle', volume: 0.08, delay: 0.03 });
  }

  gateOpen() {
    [523.25, 659.25, 783.99, 1046.5].forEach((note, i) =>
      this.tone(note, 0.42, { type: 'triangle', volume: 0.16, delay: i * 0.09 }),
    );
  }

  crabHit() {
    this.tone(210, 0.22, { type: 'square', volume: 0.1, slideTo: 90 });
    this.tone(140, 0.3, { type: 'sawtooth', volume: 0.06, slideTo: 70, delay: 0.05 });
  }

  currentPush() {
    this.tone(240, 0.28, { type: 'sine', volume: 0.09, slideTo: 520 });
  }

  levelComplete() {
    [659.25, 783.99, 987.77].forEach((note, i) =>
      this.tone(note, 0.4, { type: 'triangle', volume: 0.15, delay: i * 0.11 }),
    );
  }

  winFanfare() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((note, i) =>
      this.tone(note, 0.55, { type: 'triangle', volume: 0.17, delay: i * 0.13 }),
    );
    this.tone(261.63, 1.1, { type: 'sine', volume: 0.1, delay: 0.1 });
  }
}
