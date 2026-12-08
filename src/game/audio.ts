export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private stepIndex = 0;
  private musicEnabled = true;
  private sfxEnabled = true;
  private isPlayingMusic = false;
  private noiseBuffer: AudioBuffer | null = null;

  public setSettings(musicEnabled: boolean, sfxEnabled: boolean): void {
    this.musicEnabled = musicEnabled;
    this.sfxEnabled = sfxEnabled;
    if (!musicEnabled) {
      this.stopMusic();
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const length = this.ctx.sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public startMusic(): void {
    if (!this.musicEnabled || this.isPlayingMusic) return;
    this.unlock();
    if (!this.ctx) return;
    this.isPlayingMusic = true;
    this.stepIndex = 0;

    // 136 BPM driving jungle adventure groove (16th-note step = ~110ms)
    const stepMs = 115;
    const melodyNotes = [
      392.0, 0, 440.0, 523.25, 0, 587.33, 523.25, 0,
      659.25, 0, 587.33, 523.25, 440.0, 0, 392.0, 440.0,
    ];
    const bassNotes = [
      98.0, 0, 98.0, 0, 130.81, 0, 146.83, 0,
      98.0, 0, 110.0, 0, 130.81, 0, 146.83, 130.81,
    ];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicEnabled || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const idx = this.stepIndex % 16;

      // Tribal Drum Kick on beats 0, 4, 8, 12 + syncopated 10
      if (idx % 4 === 0 || idx === 10) {
        this.triggerDrum(now, idx === 0 ? 115 : 88, 0.14);
      }
      // Wooden Shaker on off-beats
      if (idx % 2 === 1) {
        this.triggerShaker(now, 0.025);
      }
      // Deep Marimba Bass
      const bass = bassNotes[idx];
      if (bass > 0) {
        this.triggerTone(now, bass, 'triangle', 0.16, 0.085);
      }
      // Jungle Kalimba Lead
      const lead = melodyNotes[idx];
      if (lead > 0) {
        this.triggerTone(now, lead, 'sine', 0.14, 0.055);
      }

      this.stepIndex++;
    }, stepMs);
  }

  public stopMusic(): void {
    this.isPlayingMusic = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playCoin(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.triggerTone(now, 987.77, 'sine', 0.09, 0.15); // B5
    this.triggerTone(now + 0.055, 1318.51, 'sine', 0.18, 0.16); // E6
  }

  public playJump(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playSlide(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.22);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playLaneSwitch(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.triggerTone(now, 320, 'sine', 0.05, 0.045);
  }

  public playFootstep(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.06);
  }

  public playCollision(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Heavy thud
    this.triggerDrum(now, 140, 0.34);
    // Zombie snarl
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now + 0.04);
    osc.frequency.linearRampToValueAtTime(88, now + 0.36);
    gain.gain.setValueAtTime(0.15, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now + 0.04);
    osc.stop(now + 0.4);
  }

  public playGameOver(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [330, 293.66, 246.94, 196];
    notes.forEach((freq, i) => {
      this.triggerTone(now + i * 0.14, freq, 'sawtooth', 0.22, 0.12);
    });
    this.triggerDrum(now, 95, 0.35);
  }

  private triggerTone(
    when: number,
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }

  private triggerDrum(when: number, startFreq: number, volume: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.12);
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(when);
    osc.stop(when + 0.15);
  }

  private triggerShaker(when: number, volume: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4500;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.035);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(when);
    src.stop(when + 0.04);
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
