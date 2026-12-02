/**
 * Procedural Web Audio synthesizer & dynamic BPM soundtrack sequencer.
 * Adapts tempo & harmonic intensity to combat state and exposes beat phase
 * for the Rhythmic Combat system.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private muted = false;
  private running = false;
  private currentBpm = 112;
  private targetBpm = 112;
  private combatIntensity = 0.2; // 0..1
  private isBossMode = false;
  private isSuperMode = false;
  private beatStep = 0;
  private beatOriginTime = 0;
  private nextStepTime = 0;
  private schedulerId: number | null = null;
  private bossAudio: HTMLAudioElement | null = null;
  private bossTrackActive = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public getCurrentBpm(): number {
    return Math.round(this.currentBpm);
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
    if (this.bossAudio) {
      this.bossAudio.muted = mute;
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureBossAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.bossAudio) {
      const audio = new Audio('/assets/aistudio/megalovania_d71dac0d.mp3');
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0.65;
      audio.muted = this.muted;
      this.bossAudio = audio;
    }
    return this.bossAudio;
  }

  public ensureUnlocked(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.34;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.65;
      this.sfxGain.connect(this.masterGain);

      this.beatOriginTime = this.ctx.currentTime;
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.bossTrackActive) {
      const bossAudio = this.ensureBossAudio();
      if (bossAudio && bossAudio.paused) {
        void bossAudio.play().catch(() => {});
      }
    }
  }

  public startMusic(baseBpm: number): void {
    this.targetBpm = baseBpm;
    this.currentBpm = baseBpm;
    const activated =
      typeof navigator === 'undefined' ||
      !('userActivation' in navigator) ||
      navigator.userActivation.hasBeenActive;
    if (activated) {
      this.ensureUnlocked();
    }
    if (this.running) return;
    this.running = true;
    if (this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
      this.beatOriginTime = this.nextStepTime;
    }
    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(() => this.scheduleSteps(), 30);
    }
  }

  public stopMusic(): void {
    this.running = false;
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.stopBossTrack();
  }

  public stopBossTrack(): void {
    this.bossTrackActive = false;
    if (this.bossAudio) {
      this.bossAudio.pause();
      this.bossAudio.currentTime = 0;
    }
  }

  public updateMusicState(params: {
    baseBpm: number;
    intensity: number;
    isBoss: boolean;
    isSuper: boolean;
    paused: boolean;
  }): void {
    this.combatIntensity = Math.max(0, Math.min(1, params.intensity));
    this.isBossMode = params.isBoss;
    this.isSuperMode = params.isSuper;

    const bonus = params.isSuper ? 18 : params.isBoss ? 12 : Math.round(this.combatIntensity * 22);
    this.targetBpm = params.baseBpm + bonus;
    this.currentBpm += (this.targetBpm - this.currentBpm) * 0.08;

    this.bossTrackActive = params.isBoss && this.running;
    if (this.bossTrackActive) {
      const bossAudio = this.ensureBossAudio();
      if (bossAudio) {
        bossAudio.muted = this.muted;
        if (params.paused) {
          if (!bossAudio.paused) bossAudio.pause();
        } else if (bossAudio.paused) {
          void bossAudio.play().catch(() => {});
        }
      }
    } else if (this.bossAudio && !this.bossAudio.paused) {
      this.bossAudio.pause();
      this.bossAudio.currentTime = 0;
    }

    if (this.musicGain && this.ctx) {
      const targetVol = this.bossTrackActive
        ? 0
        : params.paused
          ? 0.08
          : 0.24 + this.combatIntensity * 0.14;
      this.musicGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.08);
    }
  }

  /**
   * Returns normalized phase 0..1 relative to the current quarter-note beat.
   */
  public getBeatPhase(): number {
    const secPerBeat = 60 / Math.max(60, this.currentBpm);
    if (!this.ctx) {
      const nowSec = performance.now() / 1000;
      return (nowSec % secPerBeat) / secPerBeat;
    }
    const elapsed = Math.max(0, this.ctx.currentTime - this.beatOriginTime);
    return (elapsed % secPerBeat) / secPerBeat;
  }

  private scheduleSteps(): void {
    if (!this.ctx || !this.musicGain || !this.running || this.ctx.state !== 'running') return;
    const stepDuration = 60 / this.currentBpm / 2; // eighth notes
    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      this.playSequencerStep(this.nextStepTime, this.beatStep);
      if (this.beatStep % 2 === 0) {
        this.beatOriginTime = this.nextStepTime;
      }
      this.nextStepTime += stepDuration;
      this.beatStep = (this.beatStep + 1) % 16;
    }
  }

  private playSequencerStep(time: number, step: number): void {
    if (!this.ctx || !this.musicGain || this.muted || this.bossTrackActive) return;

    // Driving Bassline on downbeats and offbeats
    const bossBass = [146.83, 146.83, 293.66, 220, 207.65, 196, 174.61, 146.83];
    const realmBass = [110, 110, 130.81, 146.83, 164.81, 146.83, 130.81, 98];
    const superBass = [196, 220, 246.94, 293.66, 329.63, 293.66, 246.94, 220];

    const scale = this.isSuperMode ? superBass : this.isBossMode ? bossBass : realmBass;
    const bassFreq = scale[Math.floor(step / 2) % scale.length];

    if (step % 2 === 0 || this.combatIntensity > 0.45 || this.isBossMode) {
      this.triggerNote(time, bassFreq, this.isBossMode ? 'sawtooth' : 'triangle', 0.11, 0.22, this.musicGain);
    }

    // Kick on beats 0, 4, 8, 12
    if (step % 4 === 0) {
      this.triggerKick(time, 0.26);
    }
    // Snare on 4, 12 when combat intensity rises
    if ((step === 4 || step === 12) && (this.combatIntensity > 0.25 || this.isBossMode)) {
      this.triggerSnare(time, 0.14);
    }

    // Lead arpeggio / Megalo-style motif in boss & high intensity
    if (this.isBossMode || this.isSuperMode || this.combatIntensity > 0.35) {
      const leadNotes = this.isSuperMode
        ? [587.33, 659.25, 783.99, 880, 1046.5, 880, 783.99, 659.25]
        : this.isBossMode
          ? [293.66, 293.66, 587.33, 440, 415.3, 392, 349.23, 293.66]
          : [329.63, 392, 440, 493.88, 523.25, 493.88, 440, 392];
      if (step % 2 === 1 || this.isBossMode) {
        const note = leadNotes[step % leadNotes.length];
        this.triggerNote(time, note, this.isSuperMode ? 'square' : 'square', 0.08, 0.11, this.musicGain);
      }
    }
  }

  private triggerNote(
    time: number,
    freq: number,
    type: OscillatorType,
    duration: number,
    gainVal: number,
    dest: AudioNode
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(gainVal, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private triggerKick(time: number, gainVal: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    g.gain.setValueAtTime(gainVal, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  private triggerSnare(time: number, gainVal: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, time);
    osc.frequency.exponentialRampToValueAtTime(95, time + 0.07);
    g.gain.setValueAtTime(gainVal, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.09);
  }

  public playSwing(heavy: boolean, onBeat: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const pitchVar = 0.94 + Math.random() * 0.12;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    const startFreq = (heavy ? 240 : 420) * pitchVar;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 75 : 150, now + (heavy ? 0.18 : 0.09));
    g.gain.setValueAtTime(heavy ? 0.25 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.19 : 0.1));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);

    if (onBeat) {
      this.triggerNote(now, heavy ? 880 : 660, 'sine', 0.12, 0.16, this.sfxGain);
    }
  }

  public playHit(heavy: boolean, onBeat: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(heavy ? 180 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
    g.gain.setValueAtTime(heavy ? 0.28 : 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);

    if (onBeat) {
      this.triggerNote(now, 1046.5, 'triangle', 0.14, 0.14, this.sfxGain);
    }
  }

  public playJump(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.11);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.triggerNote(now, 145, 'sawtooth', 0.16, 0.28, this.sfxGain);
    this.triggerNote(now + 0.05, 98, 'sawtooth', 0.18, 0.24, this.sfxGain);
  }

  public playPickup(isEmerald: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isEmerald ? [523.25, 659.25, 783.99, 1046.5] : [440, 659.25];
    notes.forEach((n, idx) => {
      this.triggerNote(now + idx * 0.06, n, 'triangle', 0.18, 0.2, this.sfxGain!);
    });
  }

  public playSuperTransform(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((n, idx) => {
      this.triggerNote(now + idx * 0.055, n, 'sawtooth', 0.26, 0.2, this.sfxGain!);
    });
  }

  public playGasterBlaster(firing: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (!firing) {
      this.triggerNote(now, 540, 'sine', 0.22, 0.12, this.sfxGain);
    } else {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.35);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.37);
    }
  }

  public playEndSting(victory: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = victory
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [293.66, 261.63, 220, 164.81];
    notes.forEach((n, idx) => {
      this.triggerNote(now + idx * 0.11, n, victory ? 'triangle' : 'sawtooth', 0.3, 0.22, this.sfxGain!);
    });
  }
}
