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
  private propGain: GainNode | null = null;
  private propOsc: OscillatorNode | null = null;
  private propFilter: BiquadFilterNode | null = null;
  private convoyGain: GainNode | null = null;
  private convoyOsc: OscillatorNode | null = null;
  private convoyFilter: BiquadFilterNode | null = null;
  private hqActive = false;
  private clockTimer: number | null = null;
  private birdTimer: number | null = null;
  private windActive = false;
  private engineActive = false;
  private engineProfile: "sherman" | "jeep" | "truck" = "sherman";
  private muted = false;
  private masterVolume = 0.8;

  // Sprint 22 real CC0 Freesound audio buffers (synth stays as automatic fallback!)
  private buffers = new Map<string, AudioBuffer>();
  private loopMeta = new Map<string, { start: number; seconds: number }>();
  private loadingStarted = false;
  private lastStepTake = new Map<string, number>();
  private sampleWindGain: GainNode | null = null;
  private sampleArtilleryFarGain: GainNode | null = null;
  private sampleLanternGain: GainNode | null = null;
  private artilleryTimer: number | null = null;

  private ensureSamplesLoaded(ctx: AudioContext): void {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    fetch("/assets/audio/manifest.json")
      .then((r) => (r.ok ? r.json() : []))
      .then(async (entries: Array<{ id: string; file: string; loop_start?: number; loop_seconds?: number; status?: string }>) => {
        for (const e of entries) {
          if (e.loop_start !== undefined && e.loop_seconds !== undefined) {
            this.loopMeta.set(e.id, { start: e.loop_start, seconds: e.loop_seconds });
          }
          // Skip unapproved draft synth cues unless explicitly opted in
          if (e.status === "draft_synth") continue;
          try {
            const resp = await fetch(`/assets/audio/${e.file}`);
            if (!resp.ok) continue;
            const arr = await resp.arrayBuffer();
            const buf = await ctx.decodeAudioData(arr);
            this.buffers.set(e.id, buf);
          } catch {
            // Keep procedural fallback silently if decode fails
          }
        }
        this.startLoadedAmbience();
      })
      .catch(() => {});
  }

  private startSampleLoop(ctx: AudioContext, id: string, initialGain: number): GainNode | null {
    const buf = this.buffers.get(id);
    if (!buf || !this.masterGain) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const meta = this.loopMeta.get(id);
    if (meta) {
      src.loopStart = meta.start;
      src.loopEnd = Math.min(buf.duration, meta.start + meta.seconds);
      src.start(0, meta.start);
    } else {
      src.start(0);
    }
    const gain = ctx.createGain();
    gain.gain.value = initialGain;
    src.connect(gain);
    gain.connect(this.masterGain);
    return gain;
  }

  // Sprint 22.1 tuned ambient bed levels (wind attenuated ~-8 dB outdoors, muted indoors over 150 ms)
  private readonly windOutdoorGain = 0.095;
  private readonly windDuckGain = 0.065;
  private readonly windIndoorGain = 0.0001;
  private readonly artilleryOutdoorGain = 0.11;
  private readonly artilleryIndoorGain = 0.014;
  private readonly lanternIndoorGain = 0.024;

  private startLoadedAmbience(): void {
    if (!this.ctx || !this.masterGain) return;
    if (!this.sampleWindGain && this.buffers.has("amb_wind_leaves")) {
      this.sampleWindGain = this.startSampleLoop(
        this.ctx,
        "amb_wind_leaves",
        this.windActive && !this.hqActive ? this.windOutdoorGain : this.windActive ? this.windIndoorGain : 0.0001
      );
      if (this.windGain && this.windActive) {
        // Crossfade synth wind down once real Brittany wind recording is live
        this.windGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.5);
      }
    }
    if (!this.sampleArtilleryFarGain && this.buffers.has("amb_artillery_far")) {
      this.sampleArtilleryFarGain = this.startSampleLoop(
        this.ctx,
        "amb_artillery_far",
        this.windActive && !this.hqActive ? this.artilleryOutdoorGain : this.windActive ? this.artilleryIndoorGain : 0.0001
      );
    }
    if (!this.sampleLanternGain && this.buffers.has("hq_lantern_hiss")) {
      this.sampleLanternGain = this.startSampleLoop(
        this.ctx,
        "hq_lantern_hiss",
        this.hqActive ? this.lanternIndoorGain : 0.0001
      );
      // Real lantern hiss is live — silence any fallback periodic clock tick timer indoors
      if (this.clockTimer !== null) {
        window.clearInterval(this.clockTimer);
        this.clockTimer = null;
      }
    }
    if (this.artilleryTimer === null && this.buffers.has("amb_artillery_mid")) {
      const schedule = () => {
        const delay = (40 + Math.random() * 50) * 1000;
        this.artilleryTimer = window.setTimeout(() => {
          this.artilleryTimer = null;
          if (!this.hqActive && !this.muted && this.ctx && this.masterGain) {
            const b = this.buffers.get("amb_artillery_mid");
            if (b) {
              const s = this.ctx.createBufferSource();
              s.buffer = b;
              const g = this.ctx.createGain();
              g.gain.value = 0.095;
              s.connect(g);
              g.connect(this.masterGain);
              s.start();
            }
          }
          schedule();
        }, delay);
      };
      schedule();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0001 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Set master audio volume (0..1) from Settings. */
  setVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
    }
  }

  getVolume(): number {
    return this.masterVolume;
  }

  /** Unlock audio cleanly after first user interaction (used by title screen ambience). */
  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx) this.ensureSamplesLoaded(ctx);
  }

  /** Soft realistic footstep crunch/thud synced to walking cadence (real CC0 Freesound takes w/ synth fallback). */
  footstep(surface: "wood" | "gravel" | "grass" = "grass"): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.ensureSamplesLoaded(ctx);
    const now = ctx.currentTime;

    // Prefer real normalized Freesound footsteps when loaded (never repeat same take back-to-back)
    const prefix = surface === "wood" ? "step_oak" : surface === "gravel" ? "step_gravel" : "step_mud";
    const available: number[] = [];
    for (let i = 1; i <= 6; i++) {
      if (this.buffers.has(`${prefix}_0${i}`)) available.push(i);
    }
    if (available.length > 0) {
      const last = this.lastStepTake.get(prefix) ?? -1;
      const pool = available.length > 1 ? available.filter((n) => n !== last) : available;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.lastStepTake.set(prefix, pick);
      const buf = this.buffers.get(`${prefix}_0${pick}`)!;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 0.95 + Math.random() * 0.1;
      const g = ctx.createGain();
      g.gain.value = surface === "wood" ? 0.27 : surface === "gravel" ? 0.26 : 0.24;
      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);

      // Gently duck outdoor wind bed briefly on each step so boots stay crisp while moving/jogging
      if (!this.hqActive && this.windActive && this.sampleWindGain) {
        this.sampleWindGain.gain.setTargetAtTime(this.windDuckGain, now, 0.04);
        this.sampleWindGain.gain.setTargetAtTime(this.windOutdoorGain, now + 0.32, 0.28);
      }
      return;
    }

    if (surface === "wood") {
      // Warm hollow plank thud inside Farmhouse Field HQ or on bridge
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.075);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);
      return;
    }

    // Filtered short noise burst for gravel crunch or meadow grass step
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = surface === "gravel" ? 950 : 520;
    filter.Q.value = surface === "gravel" ? 1.1 : 1.6;

    const gain = ctx.createGain();
    gain.gain.value = surface === "gravel" ? 0.085 : 0.055;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  /** Crisp mechanical camera shutter click for the OP-4 Field Camera snapshot. */
  shutter(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.065);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1200;
    const gain = ctx.createGain();
    gain.gain.value = 0.18;
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  /** Short WWII Morse-code + gentle radio static weather dispatch audio sequence. */
  playRadioBroadcast(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Gentle filtered static bed (~2.6s)
    const len = Math.floor(ctx.sampleRate * 2.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.35;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1400;
    bp.Q.value = 2.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.032, now + 0.15);
    ng.gain.setValueAtTime(0.032, now + 2.2);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 2.55);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // Classic Morse sequence ("EASY 8" -> .  .-  ...  -.--)
    const pattern = [0.06, 0.06, 0.18, 0.06, 0.06, 0.06, 0.18, 0.06, 0.18, 0.18];
    let t = now + 0.22;
    for (const dur of pattern) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 740;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.01);
      gain.gain.setValueAtTime(0.075, t + dur - 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.015);
      t += dur + 0.075;
    }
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

  /** Select vehicle engine sound character (Sherman V8, Willys 4-cyl, Supply Truck diesel). */
  setEngineProfile(profile: "sherman" | "jeep" | "truck"): void {
    this.engineProfile = profile;
    this.setEngineSpeed(0);
  }

  /** Modulate vehicle engine rumble smoothly with normalized speed (0 = idle, 1 = top speed). */
  setEngineSpeed(speedNorm: number): void {
    if (!this.engineActive || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineChug) {
      return;
    }
    const s = Math.max(0, Math.min(1, speedNorm));
    const t = this.ctx.currentTime;
    if (this.engineProfile === "jeep") {
      // Nimble higher-RPM 4-cylinder Go-Devil buzz
      this.engineOsc1.frequency.setTargetAtTime(62 + s * 98, t, 0.08);
      this.engineOsc2.frequency.setTargetAtTime(124 + s * 176, t, 0.08);
      this.engineFilter.frequency.setTargetAtTime(240 + s * 390, t, 0.08);
      this.engineChug.frequency.setTargetAtTime(10.5 + s * 19, t, 0.08);
      this.engineGain?.gain.setTargetAtTime(0.32 + s * 0.24, t, 0.1);
    } else if (this.engineProfile === "truck") {
      // Heavy inline-6 diesel low grunt
      this.engineOsc1.frequency.setTargetAtTime(40 + s * 54, t, 0.14);
      this.engineOsc2.frequency.setTargetAtTime(80 + s * 102, t, 0.14);
      this.engineFilter.frequency.setTargetAtTime(140 + s * 185, t, 0.14);
      this.engineChug.frequency.setTargetAtTime(5.6 + s * 10.5, t, 0.14);
      this.engineGain?.gain.setTargetAtTime(0.4 + s * 0.26, t, 0.12);
    } else {
      // Sherman M4A3E8 heavy Ford GAA V8 rumble + tread weight
      this.engineOsc1.frequency.setTargetAtTime(34 + s * 44, t, 0.12);
      this.engineOsc2.frequency.setTargetAtTime(68 + s * 88, t, 0.12);
      this.engineFilter.frequency.setTargetAtTime(115 + s * 225, t, 0.12);
      this.engineChug.frequency.setTargetAtTime(6.2 + s * 11.8, t, 0.12);
      this.engineGain?.gain.setTargetAtTime(0.46 + s * 0.3, t, 0.12);
    }
  }

  private setupPropPlane(ctx: AudioContext): void {
    if (this.propGain || !this.masterGain) return;
    // Faint distant Merlin V12 prop-plane hum passing overhead
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc.type = "sawtooth";
    osc2.type = "triangle";
    osc.frequency.value = 92;
    osc2.frequency.value = 46;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;
    filter.Q.value = 1.2;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 11.5; // faint prop beat
    lfoGain.gain.value = 0.016;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc2.start();
    lfo.start();

    this.propOsc = osc;
    this.propFilter = filter;
    this.propGain = gain;
  }

  /** Update distant P-51 prop-plane audio volume/doppler pitch based on 3D distance (meters). */
  setPlaneProximity(distanceM: number, active: boolean): void {
    if (!active) {
      if (this.ctx && this.propGain) {
        this.propGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.35);
      }
      return;
    }
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.setupPropPlane(this.ctx);
    if (!this.propGain || !this.propOsc || !this.propFilter) return;

    const prox = Math.max(0, 1 - distanceM / 210);
    const vol = prox * prox * 0.048; // very subtle, pleasant distant drone
    this.propGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.25);
    this.propOsc.frequency.setTargetAtTime(84 + prox * 16, this.ctx.currentTime, 0.25);
    this.propFilter.frequency.setTargetAtTime(125 + prox * 130, this.ctx.currentTime, 0.25);
  }

  private setupConvoyHum(ctx: AudioContext): void {
    if (this.convoyGain || !this.masterGain) return;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc.type = "sawtooth";
    osc2.type = "triangle";
    osc.frequency.value = 42;
    osc2.frequency.value = 84;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 135;
    filter.Q.value = 1.2;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 6.8;
    lfoGain.gain.value = 0.022;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc2.start();
    lfo.start();

    this.convoyOsc = osc;
    this.convoyFilter = filter;
    this.convoyGain = gain;
  }

  /** Subtle passing diesel hum for ambient AI supply trucks based on nearest distance (meters). */
  setConvoyProximity(distanceM: number, active: boolean): void {
    if (!active) {
      if (this.ctx && this.convoyGain) {
        this.convoyGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      }
      return;
    }
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.setupConvoyHum(this.ctx);
    if (!this.convoyGain || !this.convoyOsc || !this.convoyFilter) return;

    const prox = Math.max(0, 1 - distanceM / 48);
    const vol = prox * prox * 0.085;
    this.convoyGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.2);
    this.convoyOsc.frequency.setTargetAtTime(38 + prox * 12, this.ctx.currentTime, 0.2);
    this.convoyFilter.frequency.setTargetAtTime(105 + prox * 115, this.ctx.currentTime, 0.2);
  }

  /** Cozy indoor Farmhouse HQ ambience: subtle lantern hiss + wooden wall-clock tick & outdoor fade. */
  setIndoorAmbience(inside: boolean): void {
    if (this.hqActive === inside) return;
    this.hqActive = inside;

    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (this.sampleLanternGain) {
        this.sampleLanternGain.gain.setTargetAtTime(inside ? this.lanternIndoorGain : 0.0001, t, 0.15);
      }
      if (this.sampleWindGain) {
        this.sampleWindGain.gain.setTargetAtTime(
          inside ? this.windIndoorGain : this.windActive ? this.windOutdoorGain : 0.0001,
          t,
          0.15
        );
      }
      if (this.windGain) {
        this.windGain.gain.setTargetAtTime(inside ? 0.0001 : this.windActive && !this.sampleWindGain ? 0.06 : 0.0001, t, 0.15);
      }
      if (this.sampleArtilleryFarGain) {
        this.sampleArtilleryFarGain.gain.setTargetAtTime(
          inside ? this.artilleryIndoorGain : this.windActive ? this.artilleryOutdoorGain : 0.0001,
          t,
          0.15
        );
      }
    }

    if (this.clockTimer !== null) {
      window.clearInterval(this.clockTimer);
      this.clockTimer = null;
    }

    if (inside && !this.buffers.has("hq_lantern_hiss")) {
      // Quiet ticking wooden clock fallback only if real `hq_lantern_hiss.m4a` hasn't loaded yet
      let tickPhase = false;
      this.clockTimer = window.setInterval(() => {
        if (!this.hqActive || this.muted || !this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(tickPhase ? 680 : 540, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.022);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.042, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.032);
        tickPhase = !tickPhase;
      }, 1000);
    }
  }

  /** Occasional subtle outdoor European meadow birdsong chirp (never busy or loud). */
  setOutdoorNature(active: boolean): void {
    if (active && this.birdTimer === null) {
      this.birdTimer = window.setInterval(() => {
        if (this.hqActive || this.muted || !this.ctx || !this.masterGain) return;
        if (Math.random() > 0.36) return;
        const now = this.ctx.currentTime;
        const base = 1850 + Math.random() * 650;
        const playNote = (offset: number, f0: number, f1: number) => {
          if (!this.ctx || !this.masterGain) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(f0, now + offset);
          osc.frequency.exponentialRampToValueAtTime(f1, now + offset + 0.09);
          gain.gain.setValueAtTime(0.0001, now + offset);
          gain.gain.linearRampToValueAtTime(0.018, now + offset + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.11);
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.13);
        };
        playNote(0, base, base * 1.24);
        playNote(0.14, base * 1.18, base * 0.96);
      }, 3200);
    } else if (!active && this.birdTimer !== null) {
      window.clearInterval(this.birdTimer);
      this.birdTimer = null;
    }
  }

  setWind(on: boolean): void {
    this.windActive = on;
    if (on) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.ensureSamplesLoaded(ctx);
      if (this.sampleWindGain) {
        this.sampleWindGain.gain.setTargetAtTime(this.hqActive ? this.windIndoorGain : this.windOutdoorGain, ctx.currentTime, 0.35);
      } else {
        this.setupWind(ctx);
        this.windGain?.gain.setTargetAtTime(0.06, ctx.currentTime, 0.35);
      }
      if (this.sampleArtilleryFarGain) {
        this.sampleArtilleryFarGain.gain.setTargetAtTime(
          this.hqActive ? this.artilleryIndoorGain : this.artilleryOutdoorGain,
          ctx.currentTime,
          0.45
        );
      }
    } else if (this.ctx) {
      this.windGain?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      this.sampleWindGain?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      this.sampleArtilleryFarGain?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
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
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : this.masterVolume, this.ctx.currentTime, 0.1);
    }
  }
}
