export type PerfTier = 'low' | 'mid' | 'high';

export interface DevicePerfProfile {
  tier: PerfTier;
  isTouch: boolean;
  cores: number;
  memGb: number;
  nativeDpr: number;
  maxGlDpr: number;
  minGlDpr: number;
  maxCanvasDpr: number;
  allowShadowBlur: boolean;
}

export interface PerfSnapshot {
  tier: PerfTier;
  glDpr: number;
  canvasDpr: number;
  effectScale: number; // 0.35..1.0
  allowShadowBlur: boolean;
  fps: number;
}

function detectGpuWeakness(): 'software' | 'weak' | 'normal' {
  try {
    const c = document.createElement('canvas');
    const gl =
      (c.getContext('webgl2') ||
        c.getContext('webgl') ||
        c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'weak';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const ren = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
      if (/swiftshader|llvmpipe|software|mesa offscreen/.test(ren)) return 'software';
      if (/mali-4|mali-t|adreno\s*[234]|powervr|intel.*hd\s*(2|3|4)|geforce\s*(gt|6|7|8)10/.test(ren)) {
        return 'weak';
      }
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // Ignore probe errors
  }
  return 'normal';
}

export function detectDevicePerfProfile(): DevicePerfProfile {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const cores = Math.max(1, nav?.hardwareConcurrency || 4);
  const memGb = Math.max(1, nav?.deviceMemory || 4);
  const isTouch =
    typeof window !== 'undefined' &&
    Boolean(
      window.matchMedia?.('(pointer: coarse)').matches ||
        /Mobi|Android|iPhone|iPad|iPod/i.test(nav?.userAgent || '')
    );
  const nativeDpr = typeof window !== 'undefined' ? Math.max(1, Math.min(3, window.devicePixelRatio || 1)) : 1;
  const gpu = typeof document !== 'undefined' ? detectGpuWeakness() : 'normal';

  let tier: PerfTier = 'high';
  if (gpu === 'software' || memGb <= 2 || cores <= 2 || (isTouch && (gpu === 'weak' || cores <= 4))) {
    tier = 'low';
  } else if (isTouch || gpu === 'weak' || cores <= 4 || memGb <= 4) {
    tier = 'mid';
  }

  if (tier === 'low') {
    return {
      tier,
      isTouch,
      cores,
      memGb,
      nativeDpr,
      maxGlDpr: Math.min(nativeDpr, 1.0),
      minGlDpr: 0.62,
      maxCanvasDpr: Math.min(nativeDpr, 1.25),
      allowShadowBlur: false,
    };
  }
  if (tier === 'mid') {
    return {
      tier,
      isTouch,
      cores,
      memGb,
      nativeDpr,
      maxGlDpr: Math.min(nativeDpr, 1.25),
      minGlDpr: 0.72,
      maxCanvasDpr: Math.min(nativeDpr, 1.5),
      allowShadowBlur: !isTouch,
    };
  }
  return {
    tier,
    isTouch,
    cores,
    memGb,
    nativeDpr,
    maxGlDpr: Math.min(nativeDpr, 1.75),
    minGlDpr: 0.85,
    maxCanvasDpr: Math.min(nativeDpr, 2.0),
    allowShadowBlur: true,
  };
}

/**
 * Adaptive runtime performance governor that tunes WebGL render scale and particle
 * budgets based on measured frame times so gameplay stays smooth on any device.
 */
export class PerfGovernor {
  readonly profile: DevicePerfProfile;
  private emaMs = 16.67;
  private lowAccum = 0;
  private highAccum = 0;
  private changeCooldown = 0;
  private glDpr: number;
  private effectScale: number;

  constructor(profile?: DevicePerfProfile) {
    this.profile = profile ?? detectDevicePerfProfile();
    this.glDpr = this.profile.maxGlDpr;
    this.effectScale = this.profile.tier === 'low' ? 0.55 : this.profile.tier === 'mid' ? 0.8 : 1.0;
  }

  /**
   * Record frame delta in milliseconds. Returns true if render resolution changed
   * significantly enough that the WebGL buffer should be resized.
   */
  recordFrame(rawMs: number): boolean {
    if (!(rawMs > 0 && rawMs < 220)) return false;
    this.emaMs = this.emaMs * 0.9 + rawMs * 0.1;
    const sec = rawMs / 1000;
    if (this.changeCooldown > 0) {
      this.changeCooldown = Math.max(0, this.changeCooldown - sec);
      return false;
    }

    const fps = 1000 / Math.max(1, this.emaMs);
    if (fps < 44) {
      this.lowAccum += sec;
      this.highAccum = 0;
      if (this.lowAccum >= 0.85) {
        this.lowAccum = 0;
        const prevDpr = this.glDpr;
        this.glDpr = Math.max(this.profile.minGlDpr, +(this.glDpr - 0.12).toFixed(2));
        this.effectScale = Math.max(0.35, +(this.effectScale - 0.15).toFixed(2));
        this.changeCooldown = 0.55;
        return Math.abs(this.glDpr - prevDpr) >= 0.05;
      }
    } else if (fps > 56.5) {
      this.highAccum += sec;
      this.lowAccum = 0;
      if (this.highAccum >= 2.2) {
        this.highAccum = 0;
        const prevDpr = this.glDpr;
        const maxEff = this.profile.tier === 'low' ? 0.72 : this.profile.tier === 'mid' ? 0.9 : 1.0;
        this.glDpr = Math.min(this.profile.maxGlDpr, +(this.glDpr + 0.08).toFixed(2));
        this.effectScale = Math.min(maxEff, +(this.effectScale + 0.08).toFixed(2));
        this.changeCooldown = 0.8;
        return Math.abs(this.glDpr - prevDpr) >= 0.05;
      }
    } else {
      this.lowAccum = Math.max(0, this.lowAccum - sec * 0.5);
      this.highAccum = Math.max(0, this.highAccum - sec * 0.5);
    }
    return false;
  }

  getGlDpr(): number {
    return this.glDpr;
  }

  getCanvasDpr(): number {
    return this.profile.maxCanvasDpr;
  }

  getEffectScale(): number {
    return this.effectScale;
  }

  allowShadowBlur(): boolean {
    return this.profile.allowShadowBlur && this.effectScale >= 0.55;
  }

  getSnapshot(): PerfSnapshot {
    return {
      tier: this.profile.tier,
      glDpr: this.glDpr,
      canvasDpr: this.profile.maxCanvasDpr,
      effectScale: this.effectScale,
      allowShadowBlur: this.allowShadowBlur(),
      fps: Math.round(1000 / Math.max(1, this.emaMs)),
    };
  }
}
