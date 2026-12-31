import { SwordTypeId } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayed: Record<string, number> = {};
  private xpPitchStep = 0;
  private lastXpTime = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private throttle(key: string, minMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed[key] || 0;
    if (now - prev < minMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.01, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private playNoise(duration: number, volume: number, highpassHz = 600, lowpassHz = 4500): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.42));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = highpassHz;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lowpassHz;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  public playSwordAttack(typeId: SwordTypeId): void {
    const minMs = typeId === 'gilded' || typeId === 'mythic_rail' ? 45 : 70;
    if (!this.throttle(`atk_${typeId}`, minMs)) return;
    switch (typeId) {
      case 'azure':
        this.playTone(1150, 2400, 0.075, 'triangle', 0.055);
        this.playNoise(0.06, 0.045, 2000, 8000);
        break;
      case 'gilded':
        this.playTone(760, 280, 0.045, 'square', 0.035);
        this.playNoise(0.035, 0.035, 1400, 5500);
        break;
      case 'obsidian':
        this.playTone(1800, 120, 0.24, 'sawtooth', 0.11);
        this.playTone(140, 34, 0.3, 'sine', 0.17);
        this.playNoise(0.18, 0.11, 250, 4200);
        break;
      case 'crimson':
        this.playTone(920, 1480, 0.14, 'sawtooth', 0.065);
        this.playTone(460, 740, 0.16, 'triangle', 0.05, 0.01);
        break;
      case 'violet':
        this.playTone(1480, 390, 0.09, 'sawtooth', 0.055);
        this.playTone(2300, 820, 0.06, 'square', 0.03, 0.02);
        break;
      case 'shotgun':
        this.playTone(190, 48, 0.16, 'sine', 0.15);
        this.playNoise(0.14, 0.13, 180, 2600);
        break;
      case 'mythic_beam':
        this.playTone(1100, 1950, 0.16, 'sawtooth', 0.08);
        this.playTone(2200, 520, 0.14, 'square', 0.04, 0.02);
        break;
      case 'mythic_rail':
        this.playTone(920, 340, 0.05, 'square', 0.042);
        this.playNoise(0.04, 0.04, 1600, 6200);
        break;
      case 'mythic_saw':
        this.playTone(260, 64, 0.16, 'sawtooth', 0.12);
        this.playTone(1300, 2600, 0.09, 'triangle', 0.065);
        this.playNoise(0.12, 0.1, 300, 4500);
        break;
    }
  }

  public playHit(isCrit: boolean): void {
    if (!this.throttle(isCrit ? 'crit' : 'hit', isCrit ? 45 : 55)) return;
    if (isCrit) {
      this.playTone(840, 1680, 0.08, 'triangle', 0.07);
      this.playTone(1680, 2520, 0.065, 'sine', 0.045, 0.012);
    } else {
      this.playTone(260, 120, 0.05, 'triangle', 0.038);
    }
  }

  public playExplosion(isThunder = false): void {
    if (!this.throttle('boom', 70)) return;
    if (isThunder) {
      this.playTone(940, 105, 0.25, 'sawtooth', 0.1);
      this.playNoise(0.22, 0.11, 400, 5200);
    } else {
      this.playTone(165, 42, 0.22, 'sine', 0.12);
      this.playNoise(0.19, 0.09, 200, 1900);
    }
  }

  public playXp(): void {
    if (!this.throttle('xp', 38)) return;
    const now = performance.now();
    if (now - this.lastXpTime > 650) {
      this.xpPitchStep = 0;
    } else {
      this.xpPitchStep = Math.min(10, this.xpPitchStep + 1);
    }
    this.lastXpTime = now;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
    const freq = notes[this.xpPitchStep] || 880;
    this.playTone(freq, freq * 1.04, 0.08, 'sine', 0.05);
  }

  public playGold(): void {
    if (!this.throttle('gold', 45)) return;
    this.playTone(1568, 2093, 0.08, 'sine', 0.055);
    this.playTone(2349, 2637, 0.085, 'triangle', 0.04, 0.02);
  }

  public playPlayerHurt(): void {
    if (!this.throttle('hurt', 180)) return;
    this.playTone(180, 52, 0.22, 'sawtooth', 0.13);
    this.playNoise(0.15, 0.1, 180, 1200);
  }

  public playLevelUp(): void {
    // Non-intrusive crisp SP gained chime
    this.playTone(659.25, 880, 0.14, 'triangle', 0.075);
    this.playTone(987.77, 1318.5, 0.18, 'sine', 0.07, 0.055);
  }

  public playAwaken(): void {
    this.playTone(620, 160, 0.25, 'sawtooth', 0.1);
    this.playTone(220, 880, 0.45, 'triangle', 0.11, 0.1);
    this.playTone(880, 1760, 0.45, 'sine', 0.09, 0.22);
    this.playNoise(0.3, 0.08, 1000, 6500);
  }

  // ===== SWORD MASTER 4 OUTCOME SOUNDS =====
  public playForgeUpgrade(newLevel: number): void {
    const is10 = newLevel > 0 && newLevel % 10 === 0;
    const is5 = newLevel > 0 && newLevel % 5 === 0;
    if (is10) {
      // MASSIVE +10 MECHANICAL BREAKTHROUGH FANFARE!
      const notes = [440, 554.37, 659.25, 880, 1108.7, 1318.5, 1760];
      notes.forEach((f, i) => {
        this.playTone(f, f * 1.03, 0.34, 'triangle', 0.1, i * 0.055);
      });
      this.playTone(220, 220, 0.7, 'sine', 0.15);
    } else if (is5) {
      // +5 VISUAL QUANTUM LEAP CHORD!
      const notes = [523.25, 659.25, 783.99, 1046.5, 1567.98];
      notes.forEach((f, i) => {
        this.playTone(f, f * 1.02, 0.28, 'triangle', 0.095, i * 0.05);
      });
    } else {
      const base = 360 * Math.pow(1.06, Math.min(20, newLevel));
      this.playTone(base, base * 1.24, 0.18, 'triangle', 0.11);
      this.playTone(base * 2, base * 2.25, 0.2, 'sine', 0.075, 0.02);
    }
  }

  public playForgeMaintain(): void {
    this.playTone(320, 290, 0.14, 'triangle', 0.075);
    this.playTone(240, 220, 0.14, 'sine', 0.06, 0.04);
  }

  public playForgeDowngrade(): void {
    this.playTone(420, 190, 0.28, 'sawtooth', 0.095);
    this.playTone(260, 130, 0.28, 'triangle', 0.08, 0.08);
  }

  public playForgeDestroy(): void {
    this.playTone(150, 28, 0.55, 'sawtooth', 0.18);
    this.playTone(720, 95, 0.38, 'square', 0.1, 0.02);
    this.playNoise(0.48, 0.18, 220, 6200);
  }

  public playMythicFusion(): void {
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5, 1567.98];
    notes.forEach((f, i) => {
      this.playTone(f, f * 1.04, 0.42, 'sawtooth', 0.075, i * 0.06);
      this.playTone(f * 2, f * 2.02, 0.36, 'sine', 0.06, i * 0.06);
    });
  }

  public playBossWarn(): void {
    this.playTone(110, 78, 0.65, 'sawtooth', 0.14);
    this.playTone(165, 110, 0.6, 'square', 0.08, 0.18);
  }

  public playBuy(): void {
    this.playTone(660, 990, 0.09, 'triangle', 0.075);
    this.playTone(990, 1320, 0.11, 'sine', 0.055, 0.04);
  }
}

export const sound = new SoundEngine();
