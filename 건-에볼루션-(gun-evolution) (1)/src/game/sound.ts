import { G } from './guns';
import { GunDef } from './types';

interface WeaponSizeProfile {
  sizeNorm: number;
  volScale: number;
  bassScale: number;
  tailScale: number;
  pitchDrop: number;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverb: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private satCurve: Float32Array<ArrayBuffer> | null = null;
  private sizeProfileCache = new Map<number, WeaponSizeProfile>();
  private muted = false;
  private volume = 0.85;
  private lastShotAt = 0;
  private lastHitAt = 0;
  private lastFloorAt = 0;
  private lastOrbAt = 0;
  private orbCombo = 0;
  private bgmEnabled = true;
  private bgmMode: 'off' | 'menu' | 'combat' | 'pvp' | 'boss' = 'menu';
  private bgmDucked = false;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem('gunevo_muted') === '1';
      this.bgmEnabled = localStorage.getItem('gunevo_bgm') !== '0';
      const rawVol = localStorage.getItem('gunevo_volume');
      if (rawVol !== null) {
        const parsed = parseFloat(rawVol);
        if (Number.isFinite(parsed)) this.volume = Math.max(0, Math.min(1, parsed));
      }
    } catch {
      this.muted = false;
      this.bgmEnabled = true;
      this.volume = 0.85;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(v: number): number {
    const next = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.85));
    this.volume = next;
    if (next > 0 && this.muted) {
      this.muted = false;
      try {
        localStorage.setItem('gunevo_muted', '0');
      } catch {
        // ignore
      }
    } else if (next === 0) {
      this.muted = true;
      try {
        localStorage.setItem('gunevo_muted', '1');
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem('gunevo_volume', String(next));
    } catch {
      // ignore storage failure
    }
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
    this.syncBgmGain();
    if (!this.muted && this.bgmEnabled && this.volume > 0) this.unlock();
    return this.volume;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted && this.volume <= 0.01) {
      this.volume = 0.5;
      try {
        localStorage.setItem('gunevo_volume', '0.5');
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem('gunevo_muted', this.muted ? '1' : '0');
    } catch {
      // ignore storage failure
    }
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
    this.syncBgmGain();
    if (!this.muted && this.bgmEnabled) this.unlock();
    return this.muted;
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    try {
      localStorage.setItem('gunevo_bgm', this.bgmEnabled ? '1' : '0');
    } catch {
      // ignore
    }
    this.syncBgmGain();
    if (this.bgmEnabled) {
      this.unlock();
      this.startBgmLoop();
    }
    return this.bgmEnabled;
  }

  setMusicMode(mode: 'off' | 'menu' | 'combat' | 'pvp' | 'boss', ducked = false): void {
    const modeChanged = this.bgmMode !== mode;
    this.bgmMode = mode;
    this.bgmDucked = ducked;
    if (modeChanged && this.ctx) {
      this.bgmStep = 0;
      this.bgmNextNoteTime = Math.max(this.bgmNextNoteTime, this.ctx.currentTime + 0.04);
    }
    this.syncBgmGain();
  }

  private syncBgmGain(): void {
    if (!this.bgmGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const target =
      !this.bgmEnabled || this.bgmMode === 'off' || this.muted || this.volume <= 0
        ? 0.0001
        : this.bgmDucked
        ? 0.09
        : this.bgmMode === 'menu'
        ? 0.2
        : 0.24;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(target, now, 0.08);
    if (this.bgmFilter) {
      this.bgmFilter.frequency.setTargetAtTime(this.bgmDucked ? 950 : 6200, now, 0.12);
    }
  }

  unlock(): void {
    const c = this.ensure();
    if (c && c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    if (c && this.bgmEnabled) {
      this.startBgmLoop();
    }
  }

  private ensure(): AudioContext | null {
    if (this.muted || this.volume <= 0 || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-4, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(3.6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.001, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.11, this.ctx.currentTime);

      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // Build crisp pink-weighted noise buffer (0.8s)
      const len = Math.floor(this.ctx.sampleRate * 0.8);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.045;
        b1 = 0.985 * b1 + w * 0.095;
        b2 = 0.95 * b2 + w * 0.19;
        data[i] = Math.max(-1, Math.min(1, w * 0.65 + (b0 + b1 + b2) * 0.55));
      }
      this.noiseBuf = buf;

      // Build soft-asymmetric waveshaper curve for authentic propellant crack
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 255 - 1;
        curve[i] = Math.tanh(x * 4.4);
      }
      this.satCurve = curve;

      // Procedural outdoor / tactical room Impulse Response for realistic gunshot tails
      const irLen = Math.floor(this.ctx.sampleRate * 0.72);
      const irBuf = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const chData = irBuf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const t = i / this.ctx.sampleRate;
          const env = Math.exp(-t * 5.8) * (t < 0.015 ? t / 0.015 : 1);
          const raw = (Math.random() * 2 - 1) * env;
          lp = lp * 0.62 + raw * 0.38;
          chData[i] = lp * 0.55;
        }
        // Early crisp ground/wall slap reflections
        const tapTimes = ch === 0 ? [0.011, 0.029, 0.054] : [0.014, 0.034, 0.061];
        tapTimes.forEach((tt, idx) => {
          const idxSample = Math.floor(tt * this.ctx!.sampleRate);
          if (idxSample < irLen) chData[idxSample] += 0.32 / (idx + 1);
        });
      }
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = irBuf;
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.34;
      const irFilter = this.ctx.createBiquadFilter();
      irFilter.type = 'lowpass';
      irFilter.frequency.value = 1850;
      this.reverb.connect(irFilter);
      irFilter.connect(this.reverbGain);
      this.reverbGain.connect(this.master);

      // Dedicated duckable BGM bus
      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 6200;
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmEnabled ? (this.bgmMode === 'menu' ? 0.2 : 0.24) : 0.0001;
      this.bgmFilter.connect(this.bgmGain);
      this.bgmGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    if (this.ctx && this.bgmNextNoteTime < this.ctx.currentTime) {
      this.bgmNextNoteTime = this.ctx.currentTime + 0.06;
    }
    this.bgmTimer = window.setInterval(() => this.tickBgm(), 85);
  }

  private bgmNote(
    time: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    cutoff = 2400
  ): void {
    if (!this.ctx || !this.bgmFilter || freq <= 0) return;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cutoff, time);
    flt.frequency.exponentialRampToValueAtTime(Math.max(240, cutoff * 0.45), time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.bgmFilter);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private bgmDrum(time: number, kind: 'kick' | 'snare' | 'hat', vol = 1): void {
    if (!this.ctx || !this.bgmFilter) return;
    if (kind === 'kick') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, time);
      osc.frequency.exponentialRampToValueAtTime(38, time + 0.11);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.42 * vol, time + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      osc.connect(g);
      g.connect(this.bgmFilter);
      osc.start(time);
      osc.stop(time + 0.16);
      return;
    }
    if (!this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    if (kind === 'snare') {
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1950, time);
      flt.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.24 * vol, time + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.bgmFilter);
      src.start(time, 0.05);
      src.stop(time + 0.14);
    } else {
      flt.type = 'highpass';
      flt.frequency.setValueAtTime(6400, time);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.08 * vol, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.bgmFilter);
      src.start(time, 0.12);
      src.stop(time + 0.055);
    }
  }

  private tickBgm(): void {
    if (
      !this.ctx ||
      this.ctx.state !== 'running' ||
      !this.bgmEnabled ||
      this.muted ||
      this.volume <= 0 ||
      this.bgmMode === 'off' ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.bgmNextNoteTime < now - 0.15) {
      this.bgmNextNoteTime = now + 0.04;
    }
    const bpm =
      this.bgmMode === 'pvp'
        ? 138
        : this.bgmMode === 'boss'
        ? 134
        : this.bgmMode === 'combat'
        ? 126
        : 98;
    const stepDur = 60 / bpm / 4; // 16th-note step

    // Frequency tables (Hz) for minor tactical synth progressions
    const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

    while (this.bgmNextNoteTime < now + 0.24) {
      const s = this.bgmStep % 64; // 4-bar phrase
      const bar = (s / 16) | 0;
      const bStep = s % 16;
      const t = this.bgmNextNoteTime;

      if (this.bgmMode === 'menu') {
        const roots = [50, 48, 45, 48]; // D3, C3, A2, C3
        const root = roots[bar];
        const arp = [0, 7, 12, 15, 19, 15, 12, 7];
        if (bStep % 2 === 0) {
          this.bgmNote(t, midiToHz(root + arp[(bStep / 2) % arp.length] + 12), stepDur * 1.7, 'triangle', 0.12, 1800);
        }
        if (bStep === 0 || bStep === 8) {
          this.bgmNote(t, midiToHz(root - 12), stepDur * 7.2, 'sawtooth', 0.13, 620);
        }
        if (bStep % 4 === 0) {
          this.bgmDrum(t, bStep === 0 || bStep === 8 ? 'kick' : 'hat', bStep === 0 ? 0.55 : 0.7);
        } else if (bStep === 12) {
          this.bgmDrum(t, 'snare', 0.38);
        }
      } else if (this.bgmMode === 'combat') {
        // Energetic D minor tactical survival groove
        const roots = [38, 38, 34, 36]; // D2, D2, Bb1, C2
        const root = roots[bar];
        const bassPat = [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1];
        if (bassPat[bStep]) {
          const oct = bStep % 4 === 2 ? 12 : 0;
          this.bgmNote(t, midiToHz(root + oct), stepDur * 0.88, 'sawtooth', 0.22, 920);
        }
        if (bStep === 0 || bStep === 6 || bStep === 8 || bStep === 14) {
          this.bgmDrum(t, 'kick', 0.95);
        }
        if (bStep === 4 || bStep === 12) {
          this.bgmDrum(t, 'snare', 0.85);
        }
        if (bStep % 2 === 1) {
          this.bgmDrum(t, 'hat', 0.85);
        }
        const leadNotes = [62, 0, 65, 0, 69, 67, 65, 0, 62, 0, 64, 65, 69, 0, 72, 69];
        const ln = leadNotes[bStep];
        if (ln > 0 && (bar === 1 || bar === 3 || bStep < 8)) {
          const shift = bar === 2 ? -2 : bar === 3 ? -3 : 0;
          this.bgmNote(t, midiToHz(ln + shift), stepDur * 1.4, 'square', 0.085, 2200);
        }
      } else if (this.bgmMode === 'pvp') {
        // High-tempo E minor competitive duel track
        const roots = [40, 40, 36, 38]; // E2, E2, C2, D2
        const root = roots[bar];
        const octave = bStep % 2 === 1 ? 12 : 0;
        this.bgmNote(t, midiToHz(root + octave), stepDur * 0.78, 'sawtooth', 0.2, 1180);
        if (bStep % 4 === 0 || bStep === 10) this.bgmDrum(t, 'kick', 1.0);
        if (bStep === 4 || bStep === 12) this.bgmDrum(t, 'snare', 0.95);
        this.bgmDrum(t, 'hat', bStep % 2 === 0 ? 0.55 : 0.95);
        const pvpLead = [64, 67, 71, 67, 64, 71, 72, 71, 64, 67, 74, 71, 69, 67, 64, 62];
        if (bStep % 2 === 0 || bar >= 2) {
          const shift = bar === 2 ? -4 : bar === 3 ? -2 : 0;
          this.bgmNote(t, midiToHz(pvpLead[bStep] + shift), stepDur * 0.95, 'sawtooth', 0.08, 2800);
        }
      } else if (this.bgmMode === 'boss') {
        // Intense boss battle theme
        const roots = [38, 39, 36, 34]; // D2, Eb2, C2, Bb1
        const root = roots[bar];
        this.bgmNote(t, midiToHz(root + (bStep % 4 === 2 ? 12 : 0)), stepDur * 0.85, 'sawtooth', 0.24, 1300);
        if (bStep % 4 === 0 || bStep === 2 || bStep === 14) this.bgmDrum(t, 'kick', 1.05);
        if (bStep === 4 || bStep === 12 || (bar === 3 && bStep === 15)) this.bgmDrum(t, 'snare', 1.0);
        if (bStep % 2 === 1) this.bgmDrum(t, 'hat', 0.9);
        if (bStep === 0 || bStep === 6 || bStep === 10) {
          this.bgmNote(t, midiToHz(root + 24), stepDur * 2.2, 'square', 0.1, 2400);
          this.bgmNote(t, midiToHz(root + 31), stepDur * 2.2, 'sawtooth', 0.08, 2600);
        }
      }

      this.bgmStep++;
      this.bgmNextNoteTime += stepDur;
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0
  ): void {
    const c = this.ensure();
    if (!c || !this.master) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, freqEnd), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.0025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.015);
  }

  private playThump(freqStart: number, freqEnd: number, dur: number, vol: number, delay = 0): void {
    const c = this.ensure();
    if (!c || !this.master) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(24, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(22, freqEnd), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.0018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.015);
    // Air-pressure impulse noise burst to strip away "pure sine" artificiality
    if (this.noiseBuf) {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(290, now);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(vol * 0.9, now + 0.0015);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(0.055, dur * 0.9));
      src.connect(lp);
      lp.connect(ng);
      ng.connect(this.master);
      src.start(now);
      src.stop(now + dur + 0.02);
    }
  }

  private playSnap(
    dur: number,
    cutoff: number,
    vol: number,
    q = 0.9,
    filterType: BiquadFilterType = 'bandpass',
    delay = 0,
    saturate = true,
    wetSend = 0.28
  ): void {
    const c = this.ensure();
    if (!c || !this.master || !this.noiseBuf) return;
    const now = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    // Randomize buffer offset slightly so rapid fire sounds organic, never robotic
    const offset = Math.random() * 0.25;

    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(cutoff * (0.94 + Math.random() * 0.12), now);
    filter.Q.value = q;

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (saturate && this.satCurve) {
      const shaper = c.createWaveShaper();
      shaper.curve = this.satCurve;
      shaper.oversample = '2x';
      src.connect(filter);
      filter.connect(shaper);
      shaper.connect(g);
    } else {
      src.connect(filter);
      filter.connect(g);
    }

    g.connect(this.master);
    if (wetSend > 0 && this.reverb) {
      const wg = c.createGain();
      wg.gain.value = wetSend;
      g.connect(wg);
      wg.connect(this.reverb);
    }

    src.start(now, offset);
    src.stop(now + dur + 0.025);
  }

  private playMetalClick(freq: number, dur: number, vol: number, delay = 0): void {
    this.playSnap(Math.min(0.026, dur), Math.min(3400, freq), vol * 0.85, 1.9, 'bandpass', delay, false, 0.03);
    this.playThump(Math.min(300, Math.max(110, freq * 0.075)), 62, 0.014, vol * 0.16, delay);
  }

  private getWeaponSizeProfile(g: GunDef): WeaponSizeProfile {
    const cached = this.sizeProfileCache.get(g.id);
    if (cached) return cached;

    let minX = 999;
    let maxX = -999;
    let minY = 999;
    let maxY = -999;
    for (const pt of g.a) {
      const coords = pt[1];
      for (let k = 0; k + 1 < coords.length; k += 2) {
        if (coords[k] < minX) minX = coords[k];
        if (coords[k] > maxX) maxX = coords[k];
        if (coords[k + 1] < minY) minY = coords[k + 1];
        if (coords[k + 1] > maxY) maxY = coords[k + 1];
      }
    }
    const spanX = Math.max(16, maxX - minX);
    const spanY = Math.max(12, maxY - minY);
    const rawSize = spanX * 0.72 + spanY * 1.15 + (g.ml || 24) * 0.45;

    let catHeft = 0;
    if (g.cat === '중화기') catHeft = 0.28;
    else if (g.cat === '경기관총' || g.cat === '저격소총' || g.cat === '반자동저격소총') catHeft = 0.18;
    else if (g.cat === '분대지원화기' || g.cat === '지정사수소총' || g.cat === '자동저격소총') catHeft = 0.11;
    else if (g.cat === '소총') catHeft = 0.05;
    else if (g.cat === '기관 권총' || g.cat === '자동 권총' || g.cat === '수동 권총') catHeft = -0.04;

    const cal = g.cal || '';
    if (cal.includes('.50 BMG') || cal.includes('12.7') || cal.includes('84×') || cal.includes('105mm') || cal.includes('127mm')) {
      catHeft += 0.16;
    } else if (cal.includes('.50 AE') || cal.includes('.500') || cal.includes('.408') || cal.includes('.338')) {
      catHeft += 0.12;
    }

    const sizeNorm = Math.max(0, Math.min(1.25, (rawSize - 42) / 76 + catHeft));
    const profile: WeaponSizeProfile = {
      sizeNorm,
      volScale: 0.68 + sizeNorm * 1.02,
      bassScale: 0.78 + sizeNorm * 1.12,
      tailScale: 0.78 + sizeNorm * 0.96,
      pitchDrop: 1.08 - sizeNorm * 0.3,
    };
    this.sizeProfileCache.set(g.id, profile);
    return profile;
  }

  /**
   * 4-Layer Firearm Audio Synthesis (L1 Chest Thump, L2 Propellant Crack + Supersonic Whip, L3 Steel Foley, L4 Convolver Tail)
   */
  playShoot(gi: number, shotCount = 0, dist = 0): void {
    const g = G[gi] || G[0];
    const nowMs = performance.now();
    const minInterval = g.gatling ? 24 : g.rpm >= 950 ? 28 : 32;
    if (nowMs - this.lastShotAt < minInterval) return;
    this.lastShotAt = nowMs;

    const distScale = dist > 0 ? Math.max(0.05, 1 / (1 + dist * 0.0022)) : 1.0;

    const sz = this.getWeaponSizeProfile(g);
    const cal = g.cal || '';
    // Deterministic per-weapon timbre variance (0.91 .. 1.09) + organic shot jitter (0.94 .. 1.06)
    const idSeed = (((g.id * 2654435761) >>> 0) % 1000) / 1000;
    const gunVar = 0.91 + idSeed * 0.18;
    const shotJit = 0.94 + Math.random() * 0.12;
    const barrelScale = Math.max(0.7, Math.min(1.25, 28 / Math.max(14, g.ml || 26)));

    const isSuperHeavy =
      cal.includes('.50 BMG') || cal.includes('12.7') || cal.includes('.408') || cal.includes('.338');
    const isMagnumHandgun =
      cal.includes('.50 AE') || cal.includes('.500') || cal.includes('.44') || cal.includes('.30-30');
    const isFullRifle =
      cal.includes('7.62×51') ||
      cal.includes('7.62×54') ||
      cal.includes('.30-06') ||
      cal.includes('7.92×57') ||
      cal.includes('.303') ||
      cal.includes('6.8') ||
      cal.includes('.300');
    const isMidRifle =
      cal.includes('7.62×39') || cal.includes('7.92×33') || cal.includes('.30 Carbine') || cal.includes('9×39');
    const isLightRifle = cal.includes('5.56') || cal.includes('5.45');
    const isHighVelPDW = cal.includes('5.7') || cal.includes('4.6') || cal.includes('.221');
    const isHeavyPistol = cal.includes('.45') || cal.includes('.455') || cal.includes('.41');
    const isTinyCal = cal.includes('.22') || cal.includes('.32');
    const isGrenadeGun = cal.includes('40×');
    const isShotgun = g.b > 1;
    const isBeltFed = g.cat === '분대지원화기' || g.cat === '경기관총';
    const isSubsonic =
      cal.includes('.45') ||
      cal.includes('.38') ||
      cal.includes('.41') ||
      cal.includes('9×39') ||
      cal.includes('9×18') ||
      g.silenced;

    // 1. FGM-148 Javelin: 2-stage soft-launch tube pop -> 190ms main rocket ignition roar (massive heavy launcher)
    if (g.id === 132) {
      this.playThump(128, 36, 0.1, 0.62 * sz.volScale, 0);
      this.playSnap(0.12, 620, 0.56 * sz.volScale, 0.9, 'bandpass', 0, true, 0.25);
      this.playThump(132, 24, 0.34, 0.85 * sz.volScale, 0.19);
      this.playThump(72, 19, 0.3, 0.62 * sz.bassScale, 0.19);
      this.playSnap(0.5, 1180, 0.92 * sz.volScale, 0.7, 'lowpass', 0.19, true, 0.68);
      return;
    }

    // 2. Muzzleloader black powder (flint/match ignite spark -> deep cannon-like boom)
    if (g.mech === 'muzzle') {
      this.playSnap(0.06, 5400 * gunVar, 0.32 * sz.volScale, 1.5, 'highpass', 0, false, 0.08);
      this.playMetalClick(3200, 0.02, 0.22, 0);
      this.playThump(155 * gunVar * sz.pitchDrop, 26, 0.21 * sz.bassScale, 0.72 * sz.volScale, 0.085);
      this.playSnap(0.38 * sz.tailScale, 700 * gunVar, 0.82 * sz.volScale, 0.65, 'lowpass', 0.085, true, 0.55);
      return;
    }

    // 3. Rocket / Recoilless launchers (Carl Gustaf vs RPG-7)
    if (g.mech === 'rocket') {
      if (g.id === 130) {
        // Carl Gustaf 84mm recoilless: earth-shaking cannon breech thump + supersonic shell crack + backblast
        this.playThump(115, 22, 0.28 * sz.bassScale, 0.92 * sz.volScale, 0);
        this.playThump(68, 18, 0.24, 0.65 * sz.bassScale, 0);
        this.playSnap(0.34, 820, 0.95 * sz.volScale, 0.75, 'lowpass', 0, true, 0.7);
        this.playSnap(0.2, 3000, 0.58 * sz.volScale, 1.0, 'bandpass', 0.015, true, 0.42);
        this.playMetalClick(1850, 0.038, 0.28, 0.02);
      } else {
        // RPG-7: heavy booster punch + roaring rocket motor tail
        this.playThump(145, 28, 0.22 * sz.bassScale, 0.84 * sz.volScale, 0);
        this.playThump(75, 20, 0.2, 0.52 * sz.bassScale, 0);
        this.playSnap(0.42, 1020, 0.9 * sz.volScale, 0.85, 'bandpass', 0, true, 0.64);
        this.playSnap(0.38, 2700, 0.54 * sz.volScale, 1.1, 'highpass', 0.03, true, 0.42);
      }
      return;
    }

    // 4. K4 40mm Automatic Grenade Launcher: hollow resonant heavy cannon "THOOMP"
    if (isGrenadeGun) {
      this.playThump(172 * shotJit * sz.pitchDrop, 42, 0.14 * sz.bassScale, 0.84 * sz.volScale, 0);
      this.playTone(215 * shotJit, 98, 0.1, 'triangle', 0.36 * sz.volScale, 0);
      this.playSnap(0.14 * sz.tailScale, 580 * shotJit, 0.72 * sz.volScale, 1.35, 'bandpass', 0, true, 0.42);
      this.playMetalClick(1750, 0.03, 0.28, 0.025);
      return;
    }

    // 5. Suppressed firearms: bigger suppressed weapons produce noticeably deeper, fuller baffle punch
    if (g.silenced) {
      const subBass = (isFullRifle ? 98 : isMidRifle ? 122 : isTinyCal ? 195 : 150) * sz.pitchDrop;
      const baffleFreq = (isFullRifle ? 1020 : isMidRifle ? 1180 : isTinyCal ? 2100 : 1460) * sz.pitchDrop;
      const supGain = 0.82 + sz.sizeNorm * 0.45;
      this.playThump(subBass * gunVar * shotJit, 34, (isFullRifle ? 0.062 : 0.038) * sz.bassScale, 0.44 * supGain, 0);
      this.playSnap((isFullRifle ? 0.07 : 0.044) * sz.tailScale, baffleFreq * gunVar, 0.28 * supGain, 0.95, 'lowpass', 0, false, 0.08 + sz.sizeNorm * 0.08);
      if (g.mech === 'bolt') {
        this.playMetalClick(2700 * sz.pitchDrop, 0.018, 0.2, 0.012);
      } else {
        this.playMetalClick(3250 * gunVar * sz.pitchDrop, 0.022, 0.26, 0.014);
        this.playMetalClick(2200 * gunVar * sz.pitchDrop, 0.018, 0.2, 0.04);
      }
      if (isFullRifle || isLightRifle) {
        // Distant suppressed supersonic crack
        this.playSnap(0.024, 4600 * gunVar, 0.22 * supGain, 1.2, 'highpass', 0.005, false, 0.16);
      }
      return;
    }

    // 6. M134 Minigun: rotary motor whine + fierce 7.62 heavy barrage + brass rain
    if (g.gatling) {
      this.playThump(148 * shotJit, 38, 0.048, 0.6 * sz.volScale, 0);
      this.playSnap(0.052, 1850 * shotJit, 0.68 * sz.volScale, 0.9, 'bandpass', 0, true, 0.34);
      this.playSnap(0.035, 3900 * shotJit, 0.42 * sz.volScale, 1.15, 'highpass', 0.002, true, 0.2);
      this.playTone(300, 240, 0.036, 'sawtooth', 0.11 * sz.volScale, 0);
      this.playMetalClick(3900 * shotJit, 0.018, 0.22, 0.007);
      return;
    }

    // 7. Standard Ballistic Firearms — 4-layer acoustic profile scaled by weapon size, caliber, and class
    let thumpF = 190;
    let thumpEnd = 38;
    let thumpDur = 0.038;
    let thumpVol = 0.46;
    let blastFreq = 2300;
    let blastDur = 0.065;
    let blastVol = 0.48;
    let whipFreq = 4900;
    let tailDur = 0.11;
    let wetSend = 0.22;

    if (isSuperHeavy) {
      thumpF = 88;
      thumpEnd = 20;
      thumpDur = 0.11;
      thumpVol = 0.82;
      blastFreq = 820;
      blastDur = 0.21;
      blastVol = 0.88;
      whipFreq = 3550;
      tailDur = 0.4;
      wetSend = 0.68;
    } else if (isMagnumHandgun) {
      thumpF = 124;
      thumpEnd = 26;
      thumpDur = 0.076;
      thumpVol = 0.68;
      blastFreq = 1240;
      blastDur = 0.145;
      blastVol = 0.72;
      whipFreq = 4150;
      tailDur = 0.25;
      wetSend = 0.48;
    } else if (isFullRifle) {
      thumpF = 132;
      thumpEnd = 30;
      thumpDur = 0.068;
      thumpVol = 0.64;
      blastFreq = 1380;
      blastDur = 0.13;
      blastVol = 0.7;
      whipFreq = 4500;
      tailDur = 0.25;
      wetSend = 0.5;
    } else if (isMidRifle) {
      thumpF = 158;
      thumpEnd = 34;
      thumpDur = 0.052;
      thumpVol = 0.56;
      blastFreq = 1700;
      blastDur = 0.098;
      blastVol = 0.6;
      whipFreq = 4800;
      tailDur = 0.17;
      wetSend = 0.36;
    } else if (isLightRifle) {
      thumpF = 180;
      thumpEnd = 40;
      thumpDur = 0.042;
      thumpVol = 0.5;
      blastFreq = 2240;
      blastDur = 0.08;
      blastVol = 0.56;
      whipFreq = 5350;
      tailDur = 0.15;
      wetSend = 0.34;
    } else if (isHighVelPDW) {
      thumpF = 215;
      thumpEnd = 48;
      thumpDur = 0.03;
      thumpVol = 0.4;
      blastFreq = 3200;
      blastDur = 0.055;
      blastVol = 0.46;
      whipFreq = 6100;
      tailDur = 0.095;
      wetSend = 0.24;
    } else if (isHeavyPistol) {
      thumpF = 152;
      thumpEnd = 34;
      thumpDur = 0.052;
      thumpVol = 0.54;
      blastFreq = 1620;
      blastDur = 0.088;
      blastVol = 0.54;
      tailDur = 0.13;
      wetSend = 0.25;
    } else if (isTinyCal) {
      thumpF = 240;
      thumpEnd = 56;
      thumpDur = 0.025;
      thumpVol = 0.34;
      blastFreq = 3350;
      blastDur = 0.046;
      blastVol = 0.4;
      whipFreq = 5900;
      tailDur = 0.07;
      wetSend = 0.15;
    } else {
      // 9x19mm / .357 Mag / 7.62x25 / .38 Special
      const magBoost = cal.includes('.357') || cal.includes('7.62×25') || cal.includes('7.63') ? 1.18 : 1.0;
      thumpF = 188 / Math.sqrt(magBoost);
      thumpDur = 0.038 * magBoost;
      thumpVol = 0.46 * magBoost;
      blastFreq = 2350 * (cal.includes('.357') ? 0.85 : 1.0);
      blastDur = 0.068 * magBoost;
      blastVol = 0.5 * magBoost;
      whipFreq = 5100;
      tailDur = 0.11 * magBoost;
      wetSend = 0.22 * magBoost;
    }

    if (isShotgun) {
      thumpF *= 0.88;
      thumpDur = Math.max(thumpDur, 0.068);
      thumpVol = Math.max(thumpVol, 0.6);
      blastFreq *= 0.84;
      blastDur = Math.max(blastDur, 0.11);
    }

    if (g.cat === '저격소총' || g.cat === '반자동저격소총') {
      wetSend = Math.max(wetSend, 0.6);
      tailDur = Math.max(tailDur, 0.3);
    }

    // Apply physical weapon size scaling (bigger gun -> louder, deeper chest punch, longer roar)
    const fMult = gunVar * shotJit * barrelScale * sz.pitchDrop;
    const isRapid = g.rpm >= 900;
    const rapidGain = isRapid ? 0.86 : 1.0;
    const gScale = rapidGain * sz.volScale;
    const bDur = thumpDur * sz.bassScale;
    const blDur = blastDur * (0.88 + sz.sizeNorm * 0.45);
    const tDur = tailDur * sz.tailScale;
    const wSend = Math.min(0.85, wetSend * (0.85 + sz.sizeNorm * 0.42));

    // L1: Chest thump (deeper & stronger as gun grows)
    this.playThump(thumpF * gunVar * shotJit * sz.pitchDrop, thumpEnd * sz.pitchDrop, bDur, Math.min(1.15, thumpVol * gScale), 0);

    // L1B: Heavy weapon sub-bass shockwave punch for rifles, LMGs, snipers, magnums & heavy cannons
    if (sz.sizeNorm >= 0.48 || isSuperHeavy || isMagnumHandgun) {
      this.playThump(
        76 * sz.pitchDrop * shotJit,
        20,
        0.09 + sz.sizeNorm * 0.08,
        Math.min(0.72, (0.2 + sz.sizeNorm * 0.34) * rapidGain),
        0
      );
    }
    if (g.mech === 'break' || isSuperHeavy || isMagnumHandgun) {
      this.playTone(thumpF * 1.45 * gunVar * sz.pitchDrop, thumpEnd * 1.4, bDur * 0.9, 'triangle', 0.2 * sz.volScale, 0);
    }

    // L2A: Primary propellant blast
    this.playSnap(blDur, blastFreq * fMult, Math.min(1.2, blastVol * gScale), isRapid ? 1.05 : 0.82, 'bandpass', 0, true, wSend);

    // L2B: Supersonic ballistic crack/whip
    if (!isSubsonic) {
      this.playSnap(0.026 + sz.sizeNorm * 0.012, whipFreq * gunVar * shotJit, Math.min(0.95, blastVol * 0.64 * gScale), 1.2, 'highpass', 0.002, true, wSend * 0.5);
    }

    // L3: Distinct mechanical foley per action type & category
    if (g.mech === 'open') {
      // Heavy open-bolt slam + stamped steel bolt clack
      this.playMetalClick(1950 * gunVar * sz.pitchDrop, 0.02, 0.2 * gScale, 0.004);
      this.playMetalClick(2850 * gunVar * sz.pitchDrop, 0.018, 0.14 * gScale, 0.024);
      if (g.id === 41 || g.id === 43 || g.id === 121) {
        this.playSnap(0.022, 1150 * gunVar * sz.pitchDrop, 0.12 * gScale, 1.4, 'bandpass', 0.005, false, 0.02);
      }
    } else if (g.mech === 'revolver') {
      // Cylinder gap lateral high-pressure hiss + crisp hammer/pawl click
      this.playSnap(0.019, 5200 * gunVar, 0.24 * sz.volScale, 1.3, 'highpass', 0.002, false, 0.06);
      this.playMetalClick(2750 * gunVar * sz.pitchDrop, 0.018, 0.18 * sz.volScale, 0.032);
    } else if (g.mech === 'break') {
      // Crisp locking-lug & hammer strike click
      this.playMetalClick(2900 * gunVar, 0.02, 0.2 * sz.volScale, 0.004);
      this.playMetalClick(1850 * gunVar, 0.018, 0.16 * sz.volScale, 0.018);
    } else if (g.mech === 'closed') {
      this.playMetalClick(2550 * gunVar * shotJit * sz.pitchDrop, 0.018, 0.16 * gScale, 0.014);
    }

    // Belt-fed LMG metallic link rattle
    if (isBeltFed) {
      this.playMetalClick(3200 * shotJit, 0.014, 0.14 * sz.volScale, 0.012);
      this.playMetalClick(2600 * shotJit, 0.014, 0.12 * sz.volScale, 0.03);
    }

    // L4: Low-end barrel punch & distant canyon reflection tail
    this.playSnap(
      tDur,
      (isSuperHeavy ? 560 : isFullRifle || isMagnumHandgun ? 840 : 1140) * gunVar * sz.pitchDrop,
      Math.min(0.75, (isSuperHeavy ? 0.48 : isFullRifle ? 0.34 : 0.24) * sz.volScale),
      0.7,
      'lowpass',
      0.012,
      false,
      wSend * 0.85
    );
    if (isSuperHeavy || g.cat === '저격소총' || g.cat === '반자동저격소총') {
      // Distant canyon/valley echo slap at ~135ms
      this.playSnap(0.32 * sz.tailScale, 580 * gunVar, 0.32 * sz.volScale, 0.8, 'lowpass', 0.135, false, 0.7);
    }

    // M1 Garand (id === 67) subtle En-bloc 8th-shot clip eject chime
    if (g.id === 67 && shotCount > 0 && shotCount % 8 === 0) {
      this.playTone(2550, 2530, 0.24, 'sine', 0.16, 0.03);
      this.playTone(3820, 3790, 0.18, 'sine', 0.09, 0.03);
    }
  }

  /**
   * Synchronized Bolt-Action Manual Reload Foley (called in time with visual bolt pull animation)
   */
  playBoltAction(phase: 'lift' | 'pull' | 'push' | 'lock', gi: number): void {
    const g = G[gi] || G[0];
    const sz = this.getWeaponSizeProfile(g);
    const heavy = (g.cal || '').includes('.50') || (g.cal || '').includes('.408') || (g.cal || '').includes('.338');
    const pitchMult = (heavy ? 0.82 : g.cat === '수동 권총' ? 1.22 : 1.0) * (0.95 + (sz.pitchDrop - 0.9) * 0.4);
    const mechVol = 0.85 + sz.sizeNorm * 0.45;

    if (phase === 'lift') {
      this.playMetalClick(2700 * pitchMult, 0.028, 0.24 * mechVol, 0);
    } else if (phase === 'pull') {
      this.playSnap(0.065, 2400 * pitchMult, 0.2 * mechVol, 2.0, 'bandpass', 0, false, 0.06);
      this.playMetalClick(3100 * pitchMult, 0.022, 0.18 * mechVol, 0.03);
      // Dry brass shell casing clack as it ejects
      this.playSnap(0.022, 3400 * pitchMult, 0.12 * mechVol, 2.0, 'bandpass', 0.06, false, 0.03);
    } else if (phase === 'push') {
      this.playSnap(0.055, 1950 * pitchMult, 0.22 * mechVol, 1.8, 'bandpass', 0, false, 0.06);
      this.playMetalClick(2100 * pitchMult, 0.03, 0.28 * mechVol, 0.035);
    } else if (phase === 'lock') {
      this.playMetalClick(2500 * pitchMult, 0.032, 0.28 * mechVol, 0);
      this.playThump(160 * pitchMult, 75, 0.028, 0.18 * mechVol, 0);
    }
  }

  playJump(jumpNum = 1): void {
    const base = 180 + (jumpNum - 1) * 75;
    this.playThump(base, base * 1.45, 0.075, 0.22);
    if (jumpNum > 1) {
      this.playSnap(0.05, 1800, 0.14, 1.0, 'highpass', 0, false, 0.1);
    }
  }

  playJumpPad(): void {
    this.playTone(260, 740, 0.22, 'triangle', 0.28);
    this.playThump(170, 520, 0.16, 0.24, 0.02);
    this.playSnap(0.09, 2400, 0.16, 1.1, 'highpass', 0.03, false, 0.08);
  }

  playAds(on: boolean): void {
    this.playMetalClick(on ? 2800 : 2100, 0.022, 0.15, 0);
  }

  playToggle(on: boolean): void {
    this.playTone(on ? 520 : 420, on ? 780 : 310, 0.05, 'sine', 0.16);
  }

  playDash(): void {
    this.playThump(210, 75, 0.09, 0.34, 0);
    this.playSnap(0.14, 1750, 0.28, 0.9, 'bandpass', 0, false, 0.25);
  }

  playDryFire(): void {
    this.playMetalClick(3100, 0.018, 0.24, 0);
  }

  playReload(
    phase:
      | 'magout'
      | 'magin'
      | 'rack'
      | 'shell'
      | 'break_open'
      | 'break_close'
      | 'eject'
      | 'cyl_open'
      | 'cyl_close',
    gi = 0
  ): void {
    const g = G[gi] || G[0];
    const sz = this.getWeaponSizeProfile(g);
    const pitchMult = (gi >= 80 ? 0.84 : gi < 20 ? 1.12 : 1.0) * (0.95 + (sz.pitchDrop - 0.9) * 0.35);
    const rv = 0.85 + sz.sizeNorm * 0.45;
    if (phase === 'magout') {
      this.playMetalClick(2200 * pitchMult, 0.032, 0.28 * rv, 0);
      this.playSnap(0.055, 1150 * pitchMult, 0.18 * rv, 1.4, 'bandpass', 0.02, false, 0.05);
    } else if (phase === 'magin') {
      this.playThump(170 * pitchMult, 80, 0.045, 0.3 * rv, 0);
      this.playMetalClick(1850 * pitchMult, 0.036, 0.34 * rv, 0.015);
    } else if (phase === 'shell') {
      this.playMetalClick(2400 * pitchMult, 0.022, 0.24 * rv, 0);
      this.playSnap(0.024, 3000 * pitchMult, 0.14 * rv, 1.8, 'bandpass', 0.01, false, 0.03);
      this.playThump(185 * pitchMult, 90, 0.032, 0.22 * rv, 0.02);
    } else if (phase === 'break_open') {
      this.playMetalClick(2850 * pitchMult, 0.024, 0.26 * rv, 0);
      this.playSnap(0.065, 1300 * pitchMult, 0.2 * rv, 1.6, 'bandpass', 0.02, false, 0.06);
      this.playTone(440 * pitchMult, 250 * pitchMult, 0.075, 'triangle', 0.14 * rv, 0.02);
    } else if (phase === 'break_close') {
      this.playThump(165 * pitchMult, 62, 0.055, 0.34 * rv, 0);
      this.playMetalClick(2250 * pitchMult, 0.028, 0.32 * rv, 0.008);
      this.playMetalClick(2950 * pitchMult, 0.022, 0.24 * rv, 0.032);
    } else if (phase === 'eject') {
      this.playSnap(0.045, 2600 * pitchMult, 0.2 * rv, 1.9, 'bandpass', 0, false, 0.05);
      this.playSnap(0.022, 3300 * pitchMult, 0.12 * rv, 2.0, 'bandpass', 0.02, false, 0.03);
      this.playSnap(0.02, 3700 * pitchMult, 0.1 * rv, 2.0, 'bandpass', 0.065, false, 0.03);
      this.playSnap(0.02, 2900 * pitchMult, 0.09 * rv, 2.0, 'bandpass', 0.11, false, 0.03);
    } else if (phase === 'cyl_open') {
      this.playMetalClick(3100 * pitchMult, 0.022, 0.26 * rv, 0);
      this.playSnap(0.05, 1700 * pitchMult, 0.18 * rv, 1.8, 'bandpass', 0.015, false, 0.05);
    } else if (phase === 'cyl_close') {
      this.playThump(190 * pitchMult, 82, 0.038, 0.28 * rv, 0);
      this.playMetalClick(2650 * pitchMult, 0.028, 0.32 * rv, 0.01);
      // Ratchet cylinder spin clicks
      this.playMetalClick(3800 * pitchMult, 0.014, 0.18 * rv, 0.05);
      this.playMetalClick(4050 * pitchMult, 0.014, 0.16 * rv, 0.085);
      this.playMetalClick(4200 * pitchMult, 0.014, 0.14 * rv, 0.12);
    } else {
      this.playSnap(0.065, 2200 * pitchMult, 0.22 * rv, 1.8, 'bandpass', 0, false, 0.06);
      this.playMetalClick(2900 * pitchMult, 0.034, 0.32 * rv, 0.035);
      this.playThump(150 * pitchMult, 70, 0.03, 0.2 * rv, 0.05);
    }
  }

  playMeleeSwing(heavy = false): void {
    if (heavy) {
      this.playSnap(0.15, 760, 0.32, 1.1, 'bandpass', 0, false, 0.45);
      this.playThump(150, 55, 0.1, 0.28, 0.01);
    } else {
      this.playSnap(0.1, 1450, 0.26, 1.2, 'bandpass', 0, false, 0.35);
      this.playThump(210, 95, 0.055, 0.18, 0);
    }
  }

  playMeleeHit(isCrit: boolean): void {
    this.playThump(isCrit ? 190 : 140, 48, 0.075, isCrit ? 0.38 : 0.28, 0);
    this.playSnap(0.05, isCrit ? 3400 : 1900, 0.3, 1.4, 'bandpass', 0, true, 0.14);
    if (isCrit) {
      this.playMetalClick(4200, 0.03, 0.24, 0.01);
    }
  }

  playBalisongStep(kind: 'release' | 'fan' | 'lock' | 'trick' | 'throw' | 'catch'): void {
    if (kind === 'release') {
      this.playMetalClick(3600, 0.02, 0.22, 0);
      this.playMetalClick(4350, 0.018, 0.16, 0.045);
    } else if (kind === 'fan') {
      this.playSnap(0.055, 2200, 0.13, 1.4, 'bandpass', 0, false, 0.18);
      this.playMetalClick(3100, 0.016, 0.14, 0.02);
    } else if (kind === 'lock') {
      this.playMetalClick(2850, 0.026, 0.28, 0);
      this.playMetalClick(4150, 0.022, 0.24, 0.025);
      this.playThump(260, 120, 0.025, 0.16, 0);
    } else if (kind === 'throw') {
      this.playSnap(0.11, 2900, 0.22, 1.2, 'bandpass', 0, false, 0.22);
      this.playMetalClick(3800, 0.016, 0.18, 0.02);
      this.playMetalClick(4500, 0.014, 0.14, 0.065);
    } else if (kind === 'catch') {
      this.playThump(210, 88, 0.045, 0.24, 0);
      this.playMetalClick(3050, 0.024, 0.28, 0.012);
      this.playMetalClick(4300, 0.02, 0.24, 0.036);
    } else {
      this.playSnap(0.07, 2500, 0.15, 1.3, 'bandpass', 0, false, 0.2);
      this.playMetalClick(3450, 0.018, 0.2, 0.03);
      this.playMetalClick(3900, 0.018, 0.18, 0.085);
    }
  }

  playHit(isCrit: boolean): void {
    const nowMs = performance.now();
    if (nowMs - this.lastHitAt < 40) return;
    this.lastHitAt = nowMs;
    if (isCrit) {
      this.playSnap(0.035, 3600, 0.26, 2.2, 'bandpass', 0, true, 0.1);
      this.playThump(260, 90, 0.04, 0.24, 0);
    } else {
      this.playThump(165, 65, 0.035, 0.2, 0);
      this.playSnap(0.022, 1100, 0.16, 1.0, 'lowpass', 0, false, 0.04);
    }
  }

  playFloorImpact(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastFloorAt < 45) return;
    this.lastFloorAt = nowMs;
    this.playThump(130, 52, 0.03, 0.14, 0);
    this.playSnap(0.024, 1850, 0.11, 1.8, 'bandpass', 0, false, 0.06);
  }

  playExplosion(dist = 0): void {
    const distScale = dist > 0 ? Math.max(0.04, 1 / (1 + dist * 0.0018)) : 1.0;
    this.playThump(110, 24, 0.28, 0.68 * distScale, 0);
    this.playSnap(0.18, 1250, 0.78 * distScale, 0.7, 'lowpass', 0, true, 0.6);
    this.playSnap(0.42, 620, 0.56 * distScale, 0.65, 'lowpass', 0.04, false, 0.65);
    // Crisp debris crackle
    this.playSnap(0.09, 3400, 0.34 * distScale, 1.1, 'bandpass', 0.02, true, 0.25);
  }

  playOrb(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastOrbAt < 45) return;
    if (nowMs - this.lastOrbAt < 380) {
      this.orbCombo = Math.min(8, this.orbCombo + 1);
    } else {
      this.orbCombo = 0;
    }
    this.lastOrbAt = nowMs;
    const f = 500 + this.orbCombo * 40;
    this.playTone(f, f * 1.18, 0.055, 'triangle', 0.12);
  }

  playLevelUp(): void {
    this.playTone(523.25, 523.25, 0.11, 'triangle', 0.32, 0);
    this.playTone(659.25, 659.25, 0.11, 'triangle', 0.32, 0.08);
    this.playTone(783.99, 1046.5, 0.22, 'triangle', 0.36, 0.16);
  }

  playGunUpgrade(): void {
    this.playMetalClick(2800, 0.03, 0.26, 0);
    this.playTone(392, 587.33, 0.14, 'triangle', 0.28, 0.03);
    this.playTone(587.33, 880, 0.22, 'triangle', 0.32, 0.11);
  }

  playBossWarn(): void {
    this.playTone(220, 165, 0.24, 'sawtooth', 0.36, 0);
    this.playTone(220, 165, 0.28, 'sawtooth', 0.36, 0.28);
  }

  playHurt(): void {
    this.playThump(130, 45, 0.12, 0.42);
    this.playSnap(0.08, 700, 0.25, 0.9, 'lowpass', 0, false, 0.05);
  }

  playWin(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.playTone(freq, freq, 0.18, 'triangle', 0.3, idx * 0.1);
    });
  }

  playGameOver(): void {
    this.playTone(330, 220, 0.2, 'sawtooth', 0.3, 0);
    this.playTone(220, 110, 0.35, 'sawtooth', 0.3, 0.18);
  }
}

export const sound = new SoundEngine();
