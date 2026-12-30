/**
 * Lightweight procedural Web Audio synthesizer for museum/recon UI feedback
 * and cozy ambient audio (outdoor wind + low-RPM V8 engine idle).
 * Zero external audio assets required; respects browser autoplay gesture rules.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Ambient nodes
  private windGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineChug: OscillatorNode | null = null;
  private windActive = false;
  private engineActive = false;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.8;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Soft mechanical toggle click. */
  click(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.045);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Vintage field-radio double chirp when a mission prompt arrives. */
  radioChirp(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const playPip = (offset: number, freq: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.075, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.01);
    };

    playPip(0, 880, 0.065);
    playPip(0.085, 1175, 0.085);
  }

  /** Warm ascending bell chime on correct discovery or quiz answer. */
  success(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Gentle encouraging muted low tone on incorrect attempt (never harsh). */
  tryAgain(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.linearRampToValueAtTime(195, now + 0.16);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  /** Celebratory chord arpeggio on unlocking the Recon Specialist badge. */
  badgeUnlock(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.78);
    });
  }

  private setupWind(ctx: AudioContext): void {
    if (this.windGain || !this.masterGain) return;
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Soft brownian noise for natural outdoor breeze
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 340;
    filter.Q.value = 0.7;

    // Slow gust modulation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 135;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0001;

    noise.connect(filter);
    filter.connect(this.windGain);
    this.windGain.connect(this.masterGain);

    noise.start();
    lfo.start();
  }

  private setupEngineIdle(ctx: AudioContext): void {
    if (this.engineGain || !this.masterGain) return;
    // Warm muffled Ford GAA V8 idle: low triangle + detuned saw through deep low-pass
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc2.type = "triangle";
    osc1.frequency.value = 34; // ~500 RPM feel
    osc2.frequency.value = 68;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.65;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 115;
    lp.Q.value = 1.4;

    // Gentle rhythmic chug modulation
    const chug = ctx.createOscillator();
    const chugDepth = ctx.createGain();
    chug.frequency.value = 6.2;
    chugDepth.gain.value = 0.032;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    const postGain = ctx.createGain();
    postGain.gain.value = 0.11;
    chug.connect(chugDepth);
    chugDepth.connect(postGain.gain);

    osc1.connect(lp);
    osc2.connect(subGain);
    subGain.connect(lp);
    lp.connect(postGain);
    postGain.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineFilter = lp;
    this.engineChug = chug;

    osc1.start();
    osc2.start();
    chug.start();
  }

  /** Modulate Ford GAA V8 idle rumble smoothly with tank speed (0 = idle, 1 = full speed). */
  setEngineSpeed(speedNorm: number): void {
    if (!this.engineActive || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineChug) {
      return;
    }
    const s = Math.max(0, Math.min(1, speedNorm));
    const t = this.ctx.currentTime;
    this.engineOsc1.frequency.setTargetAtTime(34 + s * 44, t, 0.12);
    this.engineOsc2.frequency.setTargetAtTime(68 + s * 88, t, 0.12);
    this.engineFilter.frequency.setTargetAtTime(115 + s * 225, t, 0.12);
    this.engineChug.frequency.setTargetAtTime(6.2 + s * 11.8, t, 0.12);
    this.engineGain?.gain.setTargetAtTime(0.42 + s * 0.28, t, 0.12);
  }

  setWind(on: boolean): void {
    this.windActive = on;
    if (on) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.setupWind(ctx);
      this.windGain?.gain.setTargetAtTime(0.11, ctx.currentTime, 0.35);
    } else if (this.ctx && this.windGain) {
      this.windGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
    }
  }

  setEngine(on: boolean): void {
    this.engineActive = on;
    if (on) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.setupEngineIdle(ctx);
      this.engineGain?.gain.setTargetAtTime(0.42, ctx.currentTime, 0.45);
    } else if (this.ctx && this.engineGain) {
      this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
    }
  }

  get isWindOn(): boolean {
    return this.windActive;
  }

  get isEngineOn(): boolean {
    return this.engineActive;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.8, this.ctx.currentTime, 0.1);
    }
  }
}
