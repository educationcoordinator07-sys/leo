import { WeaponCategory } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public volume = 0.7;
  public muted = false;

  public unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private getGain(): number {
    return this.muted ? 0 : Math.max(0, Math.min(1, this.volume));
  }

  public playUiClick() {
    this.unlock();
    if (!this.ctx || this.getGain() <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
    gain.gain.setValueAtTime(0.12 * this.getGain(), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playGunshot(category: WeaponCategory, distanceFactor = 1) {
    this.unlock();
    const master = this.getGain() * Math.max(0.08, Math.min(1, distanceFactor));
    if (!this.ctx || !this.noiseBuffer || master <= 0.01) return;
    const now = this.ctx.currentTime;

    // Noise burst for crack/blast
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';

    const noiseGain = this.ctx.createGain();

    // Low-end punch oscillator
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';

    let duration = 0.16;
    if (category === 'sniper') {
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(0.7, now);
      noiseGain.gain.setValueAtTime(0.65 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
      oscGain.gain.setValueAtTime(0.55 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      duration = 0.36;
    } else if (category === 'shotgun') {
      filter.frequency.setValueAtTime(900, now);
      filter.Q.setValueAtTime(0.5, now);
      noiseGain.gain.setValueAtTime(0.7 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.18);
      oscGain.gain.setValueAtTime(0.6 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      duration = 0.28;
    } else if (category === 'smg') {
      filter.frequency.setValueAtTime(2200, now);
      filter.Q.setValueAtTime(1.1, now);
      noiseGain.gain.setValueAtTime(0.32 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.06);
      oscGain.gain.setValueAtTime(0.28 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      duration = 0.1;
    } else if (category === 'pistol') {
      filter.frequency.setValueAtTime(1850, now);
      filter.Q.setValueAtTime(0.9, now);
      noiseGain.gain.setValueAtTime(0.38 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.08);
      oscGain.gain.setValueAtTime(0.35 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      duration = 0.14;
    } else {
      // Assault rifle
      filter.frequency.setValueAtTime(1600, now);
      filter.Q.setValueAtTime(0.85, now);
      noiseGain.gain.setValueAtTime(0.45 * master, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.1);
      oscGain.gain.setValueAtTime(0.42 * master, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      duration = 0.16;
    }

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);

    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);

    noise.start(now);
    noise.stop(now + duration);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playReload() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    [0, 0.25].forEach((offset, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 480 : 720, now + offset);
      osc.frequency.exponentialRampToValueAtTime(
        idx === 0 ? 220 : 940,
        now + offset + 0.05
      );
      gain.gain.setValueAtTime(0.1 * master, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  public playHitmarker(isKill = false) {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isKill ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isKill ? 980 : 1400, now);
    osc.frequency.exponentialRampToValueAtTime(
      isKill ? 1560 : 880,
      now + (isKill ? 0.12 : 0.04)
    );
    gain.gain.setValueAtTime(0.22 * master, now);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      now + (isKill ? 0.14 : 0.05)
    );
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playPickup() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    gain.gain.setValueAtTime(0.15 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playHeal() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.28);
    gain.gain.setValueAtTime(0.16 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playParachuteOpen() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || !this.noiseBuffer || master <= 0) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(550, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.35);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.35 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.42);
  }

  public playFootstep() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || !this.noiseBuffer || master <= 0) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.07);
  }

  public playGlooWall() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.14);
    gain.gain.setValueAtTime(0.22 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playGlooBreak() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || !this.noiseBuffer || master <= 0) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(900, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.28);
  }

  public playEmote() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    [440, 554, 659].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.12 * master, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.14);
    });
  }

  public playDoorToggle(open: boolean) {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(open ? 180 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 320 : 120, now + 0.14);
    gain.gain.setValueAtTime(0.14 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playHeadshot() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(2400, now + 0.07);
    gain.gain.setValueAtTime(0.28 * master, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playRepair() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    [320, 480].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.09 * master, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.08);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.09);
    });
  }

  public playExplosion(distanceFactor = 1) {
    this.unlock();
    const master = this.getGain() * Math.max(0.12, Math.min(1, distanceFactor));
    if (!this.ctx || !this.noiseBuffer || master <= 0.01) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + 0.65);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.85 * master, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.5);
    sGain.gain.setValueAtTime(0.75 * master, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.ctx.destination);
    sub.connect(sGain);
    sGain.connect(this.ctx.destination);

    noise.start(now);
    noise.stop(now + 0.75);
    sub.start(now);
    sub.stop(now + 0.6);
  }

  public playAirdropChime() {
    this.unlock();
    const master = this.getGain();
    if (!this.ctx || master <= 0) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      gain.gain.setValueAtTime(0.11 * master, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.28);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });
  }

  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;

  public startAmbient() {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer || this.ambientSource) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.032 * this.getGain();

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.ambientSource = src;
    this.ambientGain = gain;
  }

  public syncAmbientVolume() {
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(
        0.032 * this.getGain(),
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public stopAmbient() {
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
        this.ambientSource.disconnect();
      } catch {
        // ignore already stopped
      }
      this.ambientSource = null;
      this.ambientGain = null;
    }
  }
}

export const soundEngine = new SoundEngine();
