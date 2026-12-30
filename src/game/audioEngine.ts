class DeadAirAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private staticGain: GainNode | null = null;
  private staticFilter: BiquadFilterNode | null = null;
  private carrierOsc: OscillatorNode | null = null;
  private carrierGain: GainNode | null = null;
  private carrierPan: StereoPannerNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private nextChimeAt = 0;
  private nextBeatAt = 0;
  private enabled = true;
  private unlocked = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(on ? 0.52 : 0, this.ctx.currentTime, 0.04);
    }
    if (on) {
      this.unlock();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.52 : 0;
      this.masterGain.connect(this.ctx.destination);

      // Persistent subtle radio static bed
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noiseSource = this.ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      this.staticFilter = this.ctx.createBiquadFilter();
      this.staticFilter.type = 'bandpass';
      this.staticFilter.frequency.value = 1200;
      this.staticFilter.Q.value = 1.6;

      this.staticGain = this.ctx.createGain();
      this.staticGain.gain.value = 0;

      noiseSource.connect(this.staticFilter);
      this.staticFilter.connect(this.staticGain);
      this.staticGain.connect(this.masterGain);
      noiseSource.start();

      // Continuous listener carrier lock tone
      this.carrierOsc = this.ctx.createOscillator();
      this.carrierOsc.type = 'sine';
      this.carrierOsc.frequency.value = 260;

      this.carrierPan = this.ctx.createStereoPanner();
      this.carrierPan.pan.value = 0;

      this.carrierGain = this.ctx.createGain();
      this.carrierGain.gain.value = 0;

      this.carrierOsc.connect(this.carrierPan);
      this.carrierPan.connect(this.carrierGain);
      this.carrierGain.connect(this.masterGain);
      this.carrierOsc.start();

      // Quiet scary 8-bit horror drone (detuned low tritone through muffled lowpass filter)
      this.droneOscA = this.ctx.createOscillator();
      this.droneOscA.type = 'triangle';
      this.droneOscA.frequency.value = 65.41; // C2

      this.droneOscB = this.ctx.createOscillator();
      this.droneOscB.type = 'sawtooth';
      this.droneOscB.frequency.value = 92.5; // F#2 (creepy tritone!)
      this.droneOscB.detune.value = -9;

      this.droneFilter = this.ctx.createBiquadFilter();
      this.droneFilter.type = 'lowpass';
      this.droneFilter.frequency.value = 195;
      this.droneFilter.Q.value = 2.4;

      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0;

      this.droneOscA.connect(this.droneFilter);
      this.droneOscB.connect(this.droneFilter);
      this.droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.masterGain);
      this.droneOscA.start();
      this.droneOscB.start();

      this.nextChimeAt = this.ctx.currentTime + 2.8;
      this.nextBeatAt = this.ctx.currentTime + 0.8;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;
  }

  private playHorrorGhostChime(danger: boolean): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const t = this.ctx.currentTime;
    // Haunted minor-second / tritone late-night station notes
    const motifs = [
      [261.63, 246.94], // C4 -> B3 eerie fall
      [185.0, 174.61],  // F#3 -> F3
      [220.0, 155.56],  // A3 -> Eb3 tritone
      [293.66, 277.18], // D4 -> C#4
    ];
    const motif = motifs[Math.floor(Math.random() * motifs.length)];
    motif.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + idx * 0.42;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, start + 0.85);

      filter.type = 'lowpass';
      filter.frequency.value = danger ? 920 : 620;

      const peak = danger ? 0.052 : 0.032;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.05);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 1.1);
    });
  }

  private playHeartbeat(danger: boolean): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const t = this.ctx.currentTime;
    const pulses = [0, 0.19];
    pulses.forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 64 : 52, start);
      osc.frequency.exponentialRampToValueAtTime(28, start + 0.14);
      const peak = danger ? (idx === 0 ? 0.18 : 0.12) : 0.06;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  public updateRadioBed(
    active: boolean,
    signalStrength: number,
    pan: number,
    distance: number,
    freqDelta: number,
    inDanger = false,
  ): void {
    if (
      !this.ctx ||
      !this.staticGain ||
      !this.carrierGain ||
      !this.carrierOsc ||
      !this.carrierPan ||
      !this.staticFilter ||
      !this.droneGain ||
      !this.droneFilter ||
      !this.droneOscB
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    if (!active || !this.enabled) {
      this.staticGain.gain.setTargetAtTime(0, t, 0.08);
      this.carrierGain.gain.setTargetAtTime(0, t, 0.08);
      this.droneGain.gain.setTargetAtTime(0, t, 0.15);
      return;
    }

    const proximity = Math.max(0, Math.min(1, 1 - distance / 14));
    const staticVol = (0.018 + (1 - signalStrength) * 0.04) * (0.45 + proximity * 0.55);
    this.staticGain.gain.setTargetAtTime(staticVol, t, 0.08);
    this.staticFilter.frequency.setTargetAtTime(860 + (1 - signalStrength) * 1350, t, 0.08);

    // Subtle pitch detune reflects how close the dial is to the listener's MHz
    const targetHz = 280 + proximity * 110 + freqDelta * 26;
    const carrierVol = signalStrength * proximity * 0.12;
    this.carrierOsc.frequency.setTargetAtTime(Math.max(120, Math.min(680, targetHz)), t, 0.06);
    this.carrierPan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, pan)), t, 0.06);
    this.carrierGain.gain.setTargetAtTime(carrierVol, t, 0.08);

    // Slowly breathing scary 8-bit ambient bed
    const breathe = 0.5 + 0.5 * Math.sin(t * 0.42);
    const droneVol = inDanger ? 0.065 + breathe * 0.025 : 0.032 + breathe * 0.014;
    this.droneGain.gain.setTargetAtTime(droneVol, t, 0.25);
    this.droneFilter.frequency.setTargetAtTime(
      inDanger ? 260 + breathe * 120 : 165 + breathe * 60,
      t,
      0.25,
    );
    this.droneOscB.detune.setTargetAtTime(inDanger ? -22 : -9 + Math.sin(t * 0.28) * 5, t, 0.2);

    // Sparse eerie distant 8-bit ghost chimes
    if (t >= this.nextChimeAt) {
      this.playHorrorGhostChime(inDanger);
      this.nextChimeAt = t + (inDanger ? 4.2 + Math.random() * 2.5 : 6.5 + Math.random() * 4.5);
    }

    // Subtle 8-bit heartbeat when a listener is chasing you or composure is low
    if (inDanger && t >= this.nextBeatAt) {
      this.playHeartbeat(true);
      this.nextBeatAt = t + 0.92;
    } else if (!inDanger && proximity > 0.72 && t >= this.nextBeatAt) {
      this.playHeartbeat(false);
      this.nextBeatAt = t + 1.55;
    }
  }

  public playFootstep(sneaking: boolean): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    if (!this.unlocked) this.unlock();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = sneaking ? 82 : 108;
    osc.frequency.setValueAtTime(base + Math.random() * 14, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.065);
    gain.gain.setValueAtTime(sneaking ? 0.045 : 0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public playPing(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    if (!this.unlocked) this.unlock();
    const t = this.ctx.currentTime;

    // Primary 8-bit sonar chirp + quiet reflection echo
    const delays = [0, 0.19, 0.36];
    const gains = [0.2, 0.075, 0.032];
    delays.forEach((d, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'square' : 'sine';
      const startF = idx === 0 ? 740 : 690;
      osc.frequency.setValueAtTime(startF, t + d);
      osc.frequency.exponentialRampToValueAtTime(410, t + d + 0.12);
      gain.gain.setValueAtTime(0.001, t + d);
      gain.gain.linearRampToValueAtTime(gains[idx], t + d + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + d + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + d);
      osc.stop(t + d + 0.19);
    });
  }

  public playPacifyChord(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const t = this.ctx.currentTime;
    const notes = [329.63, 493.88, 659.25];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const start = t + i * 0.055;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  public playProvokeBurst(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.linearRampToValueAtTime(92, t + 0.18);
    osc.frequency.linearRampToValueAtTime(165, t + 0.28);
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.34);
  }

  public playLogPickup(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const t = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      const s = t + idx * 0.07;
      osc.frequency.setValueAtTime(f, s);
      gain.gain.setValueAtTime(0.09, s);
      gain.gain.exponentialRampToValueAtTime(0.001, s + 0.11);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(s);
      osc.stop(s + 0.12);
    });
  }

  public playDialClick(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1100, t);
    gain.gain.setValueAtTime(0.035, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  public playSectorClear(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const t = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const s = t + idx * 0.1;
      osc.frequency.setValueAtTime(f, s);
      gain.gain.setValueAtTime(0.18, s);
      gain.gain.exponentialRampToValueAtTime(0.001, s + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(s);
      osc.stop(s + 0.48);
    });
  }

  public playHit(): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public silenceAll(): void {
    this.updateRadioBed(false, 0, 0, 99, 0, false);
  }
}

export const audioEngine = new DeadAirAudioEngine();
