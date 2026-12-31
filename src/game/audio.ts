import type { LaneIndex } from './types';

export interface MusicSlotStatus {
  loaded: boolean;
  label: string | null;
  playing: boolean;
  volume: number;
}

const MUSIC_VOLUME_STORAGE_KEY = 'buna_bolt_music_volume';

function loadSavedMusicVolume(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0.5;
    const raw = window.localStorage.getItem(MUSIC_VOLUME_STORAGE_KEY);
    if (raw === null) return 0.5;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 0.5;
    return Math.max(0, Math.min(1, parsed));
  } catch {
    return 0.5;
  }
}

function saveMusicVolume(vol: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, String(vol));
  } catch {
    // Ignore storage quota or restricted WebView errors
  }
}

class BunaAudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private pannerCache = new Map<number, StereoPannerNode>();
  private ambientPanner: StereoPannerNode | null = null;
  private ambientTimer = 0;
  private muted = false;
  private sfxVolume = 0.75;
  private siniStreak = 0;
  private lastSiniPickupMs = 0;
  private lastSiniAudioMs = 0;

  // Developer/Player-supplied Background Music integration (Section 10.3)
  // Does NOT synthesize or invent replacement music.
  private musicAudio: HTMLAudioElement | null = null;
  private musicLabel: string | null = null;
  private musicVolume = loadSavedMusicVolume();
  private onStatusChange: ((status: MusicSlotStatus) => void) | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);

      if (typeof this.ctx.createStereoPanner === 'function') {
        this.ambientPanner = this.ctx.createStereoPanner();
        this.ambientPanner.connect(this.sfxGain);
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private laneToPan(laneOrX: LaneIndex | number): number {
    // Subtle horizontal spatial positioning capped at ~15 degrees (approx ±0.26 stereo pan)
    const maxPan = Math.sin((15 * Math.PI) / 180); // ~0.2588
    if (laneOrX === 0) return -maxPan;
    if (laneOrX === 2) return maxPan;
    if (laneOrX === 1) return 0;
    return Math.max(-maxPan, Math.min(maxPan, laneOrX * maxPan));
  }

  private createPannedNode(pan: number): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;
    if (typeof ctx.createStereoPanner === 'function') {
      const clamped = Math.max(-0.26, Math.min(0.26, pan));
      const bucket = Math.round(clamped * 20) / 20; // <= 11 reusable nodes
      let panner = this.pannerCache.get(bucket);
      if (!panner) {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(bucket, ctx.currentTime);
        panner.connect(this.sfxGain);
        this.pannerCache.set(bucket, panner);
      }
      return panner;
    }
    return this.sfxGain;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 1, this.ctx.currentTime);
    }
    if (this.musicAudio) {
      this.musicAudio.muted = muted;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setSfxVolume(vol: number) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setValueAtTime(this.sfxVolume, this.ctx.currentTime);
    }
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  /**
   * Slowly drifts subtle ambient street-life spatial pan within +/- 15 degrees (Section 10.1).
   */
  public tickSpatialDrift(dt: number) {
    this.ambientTimer += dt;
    if (this.ambientPanner && this.ctx) {
      const maxPan = Math.sin((15 * Math.PI) / 180);
      const pan = Math.sin(this.ambientTimer * 0.35) * maxPan;
      this.ambientPanner.pan.setValueAtTime(pan, this.ctx.currentTime);
    }
  }

  public resetSiniStreak() {
    this.siniStreak = 0;
    this.lastSiniPickupMs = 0;
    this.lastSiniAudioMs = 0;
  }

  public playSiniPickup(lane: LaneIndex | number = 1) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastSiniPickupMs > 620) {
      this.siniStreak = 0;
    }
    const step = Math.min(this.siniStreak, 10);
    this.siniStreak += 1;
    this.lastSiniPickupMs = nowMs;

    // Rate-limit overlapping audio voices during magnet clusters to protect slow mobile audio threads
    if (nowMs - this.lastSiniAudioMs < 28) {
      return;
    }
    this.lastSiniAudioMs = nowMs;

    const ctx = this.ensureContext();
    const out = this.createPannedNode(this.laneToPan(lane));
    if (!ctx || !out) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();
    const harmonicGain = ctx.createGain();

    // Ascending micro-pitch ladder across consecutive Sini pickups (~1 semitone per step)
    const streakPitch = Math.pow(2, step / 12);
    const startFreq = 920 * streakPitch;
    const endFreq = 1380 * streakPitch;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.085);

    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(startFreq * 2.02, now);
    harmonic.frequency.exponentialRampToValueAtTime(endFreq * 1.98, now + 0.075);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    harmonicGain.gain.setValueAtTime(0.001, now);
    harmonicGain.gain.linearRampToValueAtTime(0.065, now + 0.008);
    harmonicGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    harmonic.connect(harmonicGain);
    gain.connect(out);
    harmonicGain.connect(out);
    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 0.19);
    harmonic.stop(now + 0.12);
  }

  public playRekebotPickup(lane: LaneIndex | number = 1) {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(this.laneToPan(lane));
    if (!ctx || !out) return;

    // Ethiopian pentatonic krar-like 3-note pluck (< 0.45s)
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.055;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playAgelgelPickup(lane: LaneIndex | number = 1) {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(this.laneToPan(lane));
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [587.33, 783.99, 1174.66, 1567.98].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.05;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playJump() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playSlide() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.22);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playLaneSwitch(dir: -1 | 1) {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(dir * 0.22);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(dir < 0 ? 290 : 330, now);
    osc.frequency.exponentialRampToValueAtTime(dir < 0 ? 240 : 390, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playPowerupStart() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.06;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playPowerupExpire() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.26);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playDistanceMilestone() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // Clean D5 -> A5 fifth chime
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.065;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playCollision() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Comedic thud + cartoon slide whistle drop (< 0.6s)
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sawtooth';
    thud.frequency.setValueAtTime(160, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.35);
    thudGain.gain.setValueAtTime(0.3, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(now);
    thud.stop(now + 0.4);

    const boing = ctx.createOscillator();
    const boingGain = ctx.createGain();
    boing.type = 'sine';
    boing.frequency.setValueAtTime(420, now + 0.08);
    boing.frequency.exponentialRampToValueAtTime(140, now + 0.48);
    boingGain.gain.setValueAtTime(0.16, now + 0.08);
    boingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    boing.connect(boingGain);
    boingGain.connect(out);
    boing.start(now + 0.08);
    boing.stop(now + 0.52);
  }

  public playWoodenWhack() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0.12);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.11);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playShieldBounce() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.3);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playReviveShockwave() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Warm sub-bass shockwave pulse
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(195, now);
    boom.frequency.exponentialRampToValueAtTime(52, now + 0.32);
    boomGain.gain.setValueAtTime(0.001, now);
    boomGain.gain.linearRampToValueAtTime(0.32, now + 0.015);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    boom.connect(boomGain);
    boomGain.connect(out);
    boom.start(now);
    boom.stop(now + 0.4);

    // Ascending Ethiopian golden triad shimmer
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.045;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playIntroCelebrate() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    [392, 523.25, 659.25].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.07;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playEmoteCue() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0.12);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.linearRampToValueAtTime(640, now + 0.1);
    osc.frequency.linearRampToValueAtTime(540, now + 0.2);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playMenuClick() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playMissionComplete() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    // Soft warm ascending triad chime (< 0.42s), honors mute & SFX volume
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.065;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playDoorLatchCreak() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(-0.2);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Soft metallic latch click
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1420, now);
    clickOsc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.linearRampToValueAtTime(0.16, now + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    clickOsc.connect(clickGain);
    clickGain.connect(out);
    clickOsc.start(now);
    clickOsc.stop(now + 0.045);

    // Subtle wooden creak slide
    const creak = ctx.createOscillator();
    const creakFilter = ctx.createBiquadFilter();
    const creakGain = ctx.createGain();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(210, now + 0.03);
    creak.frequency.linearRampToValueAtTime(305, now + 0.14);
    creakFilter.type = 'bandpass';
    creakFilter.frequency.setValueAtTime(520, now + 0.03);
    creakFilter.Q.value = 6.5;
    creakGain.gain.setValueAtTime(0.001, now + 0.03);
    creakGain.gain.linearRampToValueAtTime(0.08, now + 0.06);
    creakGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    creak.connect(creakFilter);
    creakFilter.connect(creakGain);
    creakGain.connect(out);
    creak.start(now + 0.03);
    creak.stop(now + 0.18);
  }

  public playDoorBurstThud() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(-0.22);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Punchy wooden swing thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(148, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(now);
    thud.stop(now + 0.22);

    // Crisp puff of air rushing through frame
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.22);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.2);
    filter.Q.value = 1.1;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.18, now + 0.015);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.23);
  }

  public playStreetAmbienceSwell() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(-0.12);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Distant Addis night traffic hum swell
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 1.65);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, now);
    lp.frequency.linearRampToValueAtTime(480, now + 0.45);
    lp.frequency.exponentialRampToValueAtTime(210, now + 1.6);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.62);
    noise.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 1.65);
  }

  public playTileFootstep(side: -1 | 1) {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(side * 0.14);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Sharp glossy ceramic tile click
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const pitch = side < 0 ? 540 : 600;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.04);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.08, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.042);
  }

  public playAsphaltFootstep(side: -1 | 1) {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(side * 0.12);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Duller outdoor asphalt thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const pitch = side < 0 ? 128 : 142;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.068);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playCameraWhoosh() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.56);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(1180, now + 0.22);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.52);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 0.56);
  }

  public playAuntieShout() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(0.2);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Playful comic scolding shout ("EYYY-YAA!") using formant-like pitched sawtooth + bandpass sweep
    const voice = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(360, now);
    voice.frequency.exponentialRampToValueAtTime(640, now + 0.08);
    voice.frequency.exponentialRampToValueAtTime(490, now + 0.19);
    voice.frequency.exponentialRampToValueAtTime(720, now + 0.27);
    voice.frequency.exponentialRampToValueAtTime(390, now + 0.42);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, now);
    bp.frequency.exponentialRampToValueAtTime(1950, now + 0.12);
    bp.frequency.exponentialRampToValueAtTime(1420, now + 0.3);
    bp.frequency.exponentialRampToValueAtTime(860, now + 0.42);
    bp.Q.value = 3.2;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.025);
    gain.gain.setValueAtTime(0.24, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    voice.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    voice.start(now);
    voice.stop(now + 0.45);

    // Quick wooden mamaseya whoosh accent
    const swish = ctx.createBufferSource();
    swish.buffer = this.createNoiseBuffer(ctx, 0.18);
    const sFilter = ctx.createBiquadFilter();
    sFilter.type = 'bandpass';
    sFilter.frequency.setValueAtTime(900, now);
    sFilter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
    sFilter.Q.value = 1.8;
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    swish.connect(sFilter);
    sFilter.connect(sGain);
    sGain.connect(out);
    swish.start(now);
    swish.stop(now + 0.18);
  }

  public playBeanSpill() {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(-0.14);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    // Rapid dry rattle of roasted coffee beans bouncing off glossy tile
    const delays = [0, 0.032, 0.058, 0.088, 0.125, 0.155, 0.195, 0.24];
    for (let i = 0; i < delays.length; i++) {
      const t = now + delays[i];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = 1650 + ((i * 347) % 920);
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, t + 0.022);
      const amp = 0.075 * (1 - i * 0.075);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(Math.max(0.02, amp), t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.026);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.03);
    }
  }

  public playAuntieHeavyStep(side: -1 | 1) {
    const ctx = this.ensureContext();
    const out = this.createPannedNode(side * 0.16);
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(side < 0 ? 112 : 124, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.095);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  // --- Original Soundtrack Slot (Section 10.3) ---
  public subscribeMusicStatus(cb: (status: MusicSlotStatus) => void) {
    this.onStatusChange = cb;
    cb(this.getMusicStatus());
  }

  public getMusicStatus(): MusicSlotStatus {
    return {
      loaded: Boolean(this.musicAudio),
      label: this.musicLabel,
      playing: Boolean(this.musicAudio && !this.musicAudio.paused),
      volume: this.musicVolume,
    };
  }

  public registerSoundtrack(src: string, label = 'Custom Buna Bolt Soundtrack') {
    if (this.musicAudio) {
      this.musicAudio.pause();
      this.musicAudio = null;
    }
    const audio = new Audio(src);
    audio.loop = true;
    audio.volume = this.musicVolume;
    audio.muted = this.muted;
    this.musicAudio = audio;
    this.musicLabel = label;
    this.onStatusChange?.(this.getMusicStatus());
  }

  public playMusic() {
    if (!this.musicAudio) return;
    this.musicAudio.play().catch(() => {});
    this.onStatusChange?.(this.getMusicStatus());
  }

  public pauseMusic() {
    if (!this.musicAudio) return;
    this.musicAudio.pause();
    this.onStatusChange?.(this.getMusicStatus());
  }

  public setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    saveMusicVolume(this.musicVolume);
    if (this.musicAudio) {
      this.musicAudio.volume = this.musicVolume;
    }
    this.onStatusChange?.(this.getMusicStatus());
  }

  public clearSoundtrack() {
    if (this.musicAudio) {
      this.musicAudio.pause();
      this.musicAudio = null;
    }
    this.musicLabel = null;
    this.onStatusChange?.(this.getMusicStatus());
  }
}

export const audioManager = new BunaAudioManager();

if (typeof window !== 'undefined') {
  (window as unknown as { BunaBoltAudio?: BunaAudioManager }).BunaBoltAudio = audioManager;
}
