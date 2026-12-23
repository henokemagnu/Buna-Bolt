export type DevicePerformanceTier = 'software' | 'low' | 'mid' | 'high';

export type ShadowQualityType = 'pcf' | 'pcf_soft';

export interface DevicePerformanceProfile {
  tier: DevicePerformanceTier;
  isSoftwareGl: boolean;
  pixelRatioCap: number;
  minPixelRatio: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: 512 | 1024;
  shadowType: ShadowQualityType;
  textureScale: number;
  anisotropyCap: number;
}

export interface DeviceHardwareHints {
  isSoftwareGl?: boolean;
  rendererString?: string;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  devicePixelRatio?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  saveData?: boolean;
}

const SOFTWARE_GL_REGEX = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;
const LOW_END_GPU_REGEX =
  /Mali-G[345]\d|Mali-T|Adreno\s*\(TM\)\s*[345]\d\d|Adreno\s*\(TM\)\s*61\d|PowerVR|Vivante|VideoCore|Intel\(R\)\s*(UHD|HD)\s*Graphics\s*(4|5|60\d|61\d)/i;

export function isSoftwareRendererString(rendererString: string): boolean {
  return SOFTWARE_GL_REGEX.test(rendererString);
}

export function getProfileForTier(tier: DevicePerformanceTier): DevicePerformanceProfile {
  switch (tier) {
    case 'software':
      return {
        tier: 'software',
        isSoftwareGl: true,
        pixelRatioCap: 1,
        minPixelRatio: 1,
        antialias: false,
        shadowsEnabled: false,
        shadowMapSize: 512,
        shadowType: 'pcf',
        textureScale: 0.5,
        anisotropyCap: 1,
      };
    case 'low':
      return {
        tier: 'low',
        isSoftwareGl: false,
        pixelRatioCap: 1.15,
        minPixelRatio: 0.75,
        antialias: false,
        shadowsEnabled: true,
        shadowMapSize: 512,
        shadowType: 'pcf',
        textureScale: 0.5,
        anisotropyCap: 1,
      };
    case 'mid':
      return {
        tier: 'mid',
        isSoftwareGl: false,
        pixelRatioCap: 1.5,
        minPixelRatio: 0.9,
        antialias: true,
        shadowsEnabled: true,
        shadowMapSize: 512,
        shadowType: 'pcf',
        textureScale: 0.75,
        anisotropyCap: 4,
      };
    case 'high':
    default:
      return {
        tier: 'high',
        isSoftwareGl: false,
        pixelRatioCap: 2,
        minPixelRatio: 1.0,
        antialias: true,
        shadowsEnabled: true,
        shadowMapSize: 1024,
        shadowType: 'pcf_soft',
        textureScale: 1,
        anisotropyCap: 8,
      };
  }
}

export function classifyDevicePerformance(hints: DeviceHardwareHints): DevicePerformanceProfile {
  const renderer = hints.rendererString || '';
  if (hints.isSoftwareGl || isSoftwareRendererString(renderer)) {
    return getProfileForTier('software');
  }

  const cores =
    typeof hints.hardwareConcurrency === 'number' && hints.hardwareConcurrency > 0
      ? hints.hardwareConcurrency
      : 4;
  const mem =
    typeof hints.deviceMemoryGb === 'number' && hints.deviceMemoryGb > 0
      ? hints.deviceMemoryGb
      : null;
  const vw = hints.viewportWidth ?? 1024;
  const vh = hints.viewportHeight ?? 768;
  const isCompactViewport = Math.min(vw, vh) <= 520;
  const isLowGpu = LOW_END_GPU_REGEX.test(renderer);

  if (
    isLowGpu ||
    cores <= 3 ||
    (mem !== null && mem <= 2) ||
    (isCompactViewport && cores <= 4 && (mem === null || mem <= 4))
  ) {
    return getProfileForTier('low');
  }

  if (
    hints.saveData ||
    cores <= 6 ||
    (mem !== null && mem <= 4) ||
    isCompactViewport
  ) {
    return getProfileForTier('mid');
  }

  return getProfileForTier('high');
}

export function detectDevicePerformanceProfile(
  viewportWidth: number,
  viewportHeight: number,
): { profile: DevicePerformanceProfile; rendererString: string } {
  let rendererString = '';
  let isSoftwareGl = false;

  if (typeof document !== 'undefined') {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) {
        isSoftwareGl = true;
      } else {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        rendererString = String(gl.getParameter(param) || '');
        isSoftwareGl = isSoftwareRendererString(rendererString);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      isSoftwareGl = true;
    }
  }

  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & {
          deviceMemory?: number;
          connection?: { saveData?: boolean };
        })
      : undefined;

  const profile = classifyDevicePerformance({
    isSoftwareGl,
    rendererString,
    hardwareConcurrency: nav?.hardwareConcurrency,
    deviceMemoryGb: nav?.deviceMemory,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
    viewportWidth,
    viewportHeight,
    saveData: nav?.connection?.saveData,
  });

  return { profile, rendererString };
}

export interface WatchdogUpdate {
  changed: boolean;
  pixelRatio: number;
  shadowsEnabled: boolean;
}

export class AdaptiveFpsWatchdog {
  private readonly profile: DevicePerformanceProfile;
  private nativeDpr: number;
  private currentPixelRatio: number;
  private shadowsEnabled: boolean;

  private windowElapsed = 0;
  private sampleCount = 0;
  private slowFrames = 0;
  private totalTime = 0;
  private lastDowngradeAt = -100;
  private lowStreak = 0;
  private highStreak = 0;

  constructor(profile: DevicePerformanceProfile, nativeDpr = 1) {
    this.profile = profile;
    this.nativeDpr = Math.max(0.75, nativeDpr || 1);
    this.currentPixelRatio = this.getMaxPixelRatio();
    this.shadowsEnabled = profile.shadowsEnabled;
  }

  public getMaxPixelRatio(): number {
    return this.profile.isSoftwareGl
      ? 1
      : Math.min(this.nativeDpr, this.profile.pixelRatioCap);
  }

  public setNativeDpr(nativeDpr: number): number {
    this.nativeDpr = Math.max(0.75, nativeDpr || 1);
    const ceiling = this.getMaxPixelRatio();
    if (this.currentPixelRatio > ceiling) {
      this.currentPixelRatio = ceiling;
    }
    return this.currentPixelRatio;
  }

  public getCurrentPixelRatio(): number {
    return this.currentPixelRatio;
  }

  public areShadowsEnabled(): boolean {
    return this.shadowsEnabled;
  }

  public recordFrame(rawDtSeconds: number, activeSimulation: boolean): WatchdogUpdate {
    if (this.profile.isSoftwareGl || !activeSimulation) {
      return {
        changed: false,
        pixelRatio: this.currentPixelRatio,
        shadowsEnabled: this.shadowsEnabled,
      };
    }

    // Ignore tab-resume or pause spikes above 200ms
    if (!Number.isFinite(rawDtSeconds) || rawDtSeconds <= 0 || rawDtSeconds > 0.2) {
      return {
        changed: false,
        pixelRatio: this.currentPixelRatio,
        shadowsEnabled: this.shadowsEnabled,
      };
    }

    this.totalTime += rawDtSeconds;
    this.windowElapsed += rawDtSeconds;
    this.sampleCount += 1;
    if (rawDtSeconds > 1 / 34) {
      this.slowFrames += 1;
    }

    if (this.windowElapsed < 2.2 || this.sampleCount < 24) {
      return {
        changed: false,
        pixelRatio: this.currentPixelRatio,
        shadowsEnabled: this.shadowsEnabled,
      };
    }

    const avgFps = this.sampleCount / this.windowElapsed;
    const slowRatio = this.slowFrames / this.sampleCount;
    this.windowElapsed = 0;
    this.sampleCount = 0;
    this.slowFrames = 0;

    let changed = false;

    if (avgFps < 44 || slowRatio > 0.35) {
      this.highStreak = 0;
      this.lowStreak += 1;

      if (this.currentPixelRatio > this.profile.minPixelRatio + 0.01) {
        this.currentPixelRatio = Math.max(
          this.profile.minPixelRatio,
          Math.round((this.currentPixelRatio - 0.25) * 100) / 100,
        );
        this.lastDowngradeAt = this.totalTime;
        changed = true;
      } else if (this.shadowsEnabled && avgFps < 36 && this.lowStreak >= 2) {
        this.shadowsEnabled = false;
        this.lastDowngradeAt = this.totalTime;
        changed = true;
      }
    } else if (avgFps >= 57 && slowRatio < 0.05) {
      this.lowStreak = 0;
      this.highStreak += 1;
      const cooldownPassed = this.totalTime - this.lastDowngradeAt >= 8;

      if (cooldownPassed && this.highStreak >= 2) {
        const ceiling = this.getMaxPixelRatio();
        if (!this.shadowsEnabled && this.profile.shadowsEnabled) {
          this.shadowsEnabled = true;
          this.highStreak = 0;
          changed = true;
        } else if (this.currentPixelRatio < ceiling - 0.01) {
          this.currentPixelRatio = Math.min(
            ceiling,
            Math.round((this.currentPixelRatio + 0.15) * 100) / 100,
          );
          this.highStreak = 0;
          changed = true;
        }
      }
    } else {
      this.lowStreak = 0;
      this.highStreak = 0;
    }

    return {
      changed,
      pixelRatio: this.currentPixelRatio,
      shadowsEnabled: this.shadowsEnabled,
    };
  }
}
