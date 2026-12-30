export type DevicePerformanceTier = 'software' | 'low' | 'mid' | 'high';

export type GraphicsQualityPreference = 'auto' | 'low' | 'mid' | 'high';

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
  environmentIntensity: number;
  contactShadowOpacity: number;
  fogNear: number;
  fogFar: number;
  trafficDensityRatio: number;
  trafficDrawDistance: number;
  trafficHeadlightPoolEnabled: boolean;
  particleScale: number;
  maxActiveParticles: number;
  backgroundUpdateInterval: number;
  ikUpdateStride: number;
  secondaryStarLayerVisible: boolean;
  streetFillIntensityScale: number;
}

export interface DeviceHardwareHints {
  isSoftwareGl?: boolean;
  rendererString?: string;
  maxTextureSize?: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  devicePixelRatio?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  saveData?: boolean;
  initialFrameTimeMs?: number;
}

export const GRAPHICS_QUALITY_STORAGE_KEY = 'buna_bolt_graphics_quality_v1';

const SOFTWARE_GL_REGEX = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;
const LOW_END_GPU_REGEX =
  /Mali-G[345]\d|Mali-T|Adreno\s*\(TM\)\s*[345]\d\d|Adreno\s*\(TM\)\s*61\d|PowerVR|Vivante|VideoCore|Intel\(R\)\s*(UHD|HD)\s*Graphics\s*(4|5|60\d|61\d)/i;

export function isSoftwareRendererString(rendererString: string): boolean {
  return SOFTWARE_GL_REGEX.test(rendererString);
}

export function normalizeGraphicsQualityPreference(raw: unknown): GraphicsQualityPreference {
  if (raw === 'low' || raw === 'mid' || raw === 'high' || raw === 'auto') return raw;
  if (raw === 'medium' || raw === 'balanced') return 'mid';
  return 'auto';
}

export function loadGraphicsQualityPreference(): GraphicsQualityPreference {
  if (typeof localStorage === 'undefined') return 'auto';
  try {
    return normalizeGraphicsQualityPreference(localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

export function saveGraphicsQualityPreference(pref: GraphicsQualityPreference): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, normalizeGraphicsQualityPreference(pref));
  } catch {
    // Ignore storage quota or WebView sandbox errors
  }
}

export function getProfileForTier(tier: DevicePerformanceTier): DevicePerformanceProfile {
  switch (tier) {
    case 'software':
      // Software WebGL keeps full scene composition so verification matches GPU output;
      // cost is controlled via DPR=1, no AA, no dynamic shadows, and afterDraw pacing.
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
        environmentIntensity: 1.0,
        contactShadowOpacity: 0.56,
        fogNear: 108,
        fogFar: 305,
        trafficDensityRatio: 1.0,
        trafficDrawDistance: 220,
        trafficHeadlightPoolEnabled: true,
        particleScale: 1.0,
        maxActiveParticles: 60,
        backgroundUpdateInterval: 1,
        ikUpdateStride: 1,
        secondaryStarLayerVisible: true,
        streetFillIntensityScale: 1.0,
      };
    case 'low':
      return {
        tier: 'low',
        isSoftwareGl: false,
        pixelRatioCap: 1.0,
        minPixelRatio: 0.75,
        antialias: false,
        shadowsEnabled: true,
        shadowMapSize: 512,
        shadowType: 'pcf',
        textureScale: 0.5,
        anisotropyCap: 1,
        environmentIntensity: 0.62,
        contactShadowOpacity: 0.42,
        fogNear: 82,
        fogFar: 235,
        trafficDensityRatio: 0.5,
        trafficDrawDistance: 120,
        trafficHeadlightPoolEnabled: false,
        particleScale: 0.45,
        maxActiveParticles: 24,
        backgroundUpdateInterval: 2,
        ikUpdateStride: 2,
        secondaryStarLayerVisible: false,
        streetFillIntensityScale: 0.78,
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
        environmentIntensity: 0.85,
        contactShadowOpacity: 0.5,
        fogNear: 98,
        fogFar: 280,
        trafficDensityRatio: 0.78,
        trafficDrawDistance: 168,
        trafficHeadlightPoolEnabled: true,
        particleScale: 0.75,
        maxActiveParticles: 42,
        backgroundUpdateInterval: 1,
        ikUpdateStride: 1,
        secondaryStarLayerVisible: true,
        streetFillIntensityScale: 0.92,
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
        environmentIntensity: 1.0,
        contactShadowOpacity: 0.56,
        fogNear: 108,
        fogFar: 305,
        trafficDensityRatio: 1.0,
        trafficDrawDistance: 220,
        trafficHeadlightPoolEnabled: true,
        particleScale: 1.0,
        maxActiveParticles: 60,
        backgroundUpdateInterval: 1,
        ikUpdateStride: 1,
        secondaryStarLayerVisible: true,
        streetFillIntensityScale: 1.0,
      };
  }
}

export function resolveEffectiveProfile(
  autoProfile: DevicePerformanceProfile,
  preference: GraphicsQualityPreference,
): DevicePerformanceProfile {
  if (preference === 'auto') {
    return autoProfile;
  }
  const chosen = getProfileForTier(preference);
  if (autoProfile.isSoftwareGl) {
    // Keep software-WebGL frame pacing safe even if the user overrides quality in Settings.
    return {
      ...chosen,
      isSoftwareGl: true,
      pixelRatioCap: 1,
      minPixelRatio: 1,
      antialias: false,
    };
  }
  return chosen;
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
  const maxTex =
    typeof hints.maxTextureSize === 'number' && hints.maxTextureSize > 0
      ? hints.maxTextureSize
      : null;
  const initFrameMs =
    typeof hints.initialFrameTimeMs === 'number' && Number.isFinite(hints.initialFrameTimeMs)
      ? hints.initialFrameTimeMs
      : null;
  const vw = hints.viewportWidth ?? 1024;
  const vh = hints.viewportHeight ?? 768;
  const isCompactViewport = Math.min(vw, vh) <= 520;
  const isLowGpu = LOW_END_GPU_REGEX.test(renderer);

  if (
    isLowGpu ||
    cores <= 3 ||
    (mem !== null && mem <= 2) ||
    (maxTex !== null && maxTex <= 2048) ||
    (initFrameMs !== null && initFrameMs >= 32) ||
    (isCompactViewport && cores <= 4 && (mem === null || mem <= 4))
  ) {
    return getProfileForTier('low');
  }

  if (
    hints.saveData ||
    cores <= 6 ||
    (mem !== null && mem <= 4) ||
    (maxTex !== null && maxTex <= 4096) ||
    (initFrameMs !== null && initFrameMs >= 22) ||
    isCompactViewport
  ) {
    return getProfileForTier('mid');
  }

  return getProfileForTier('high');
}

export function detectDevicePerformanceProfile(
  viewportWidth: number,
  viewportHeight: number,
): { profile: DevicePerformanceProfile; rendererString: string; maxTextureSize: number } {
  let rendererString = '';
  let isSoftwareGl = false;
  let maxTextureSize = 4096;

  if (typeof document !== 'undefined') {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) {
        isSoftwareGl = true;
      } else {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        rendererString = String(gl.getParameter(param) || '');
        const rawMaxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
        if (Number.isFinite(rawMaxTex) && rawMaxTex > 0) {
          maxTextureSize = rawMaxTex;
        }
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
    maxTextureSize,
    hardwareConcurrency: nav?.hardwareConcurrency,
    deviceMemoryGb: nav?.deviceMemory,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
    viewportWidth,
    viewportHeight,
    saveData: nav?.connection?.saveData,
  });

  return { profile, rendererString, maxTextureSize };
}

export interface WatchdogUpdate {
  changed: boolean;
  pixelRatio: number;
  shadowsEnabled: boolean;
  trafficDrawDistance: number;
  particleScale: number;
  qualityStep: number;
}

export interface WatchdogSnapshot extends Omit<WatchdogUpdate, 'changed'> {
  estimatedFps: number;
  tier: DevicePerformanceTier;
}

export class AdaptiveFpsWatchdog {
  private profile: DevicePerformanceProfile;
  private nativeDpr: number;
  private currentPixelRatio: number;
  private shadowsEnabled: boolean;
  private qualityStep = 0; // 0 = full tier quality, 1 = mild trim, 2 = deep trim

  private windowElapsed = 0;
  private sampleCount = 0;
  private slowFrames = 0;
  private totalTime = 0;
  private lastDowngradeAt = -100;
  private lowStreak = 0;
  private highStreak = 0;
  private estimatedFps = 60;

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

  public getTrafficDrawDistance(): number {
    const scale = this.qualityStep >= 2 ? 0.72 : this.qualityStep === 1 ? 0.86 : 1.0;
    return Math.max(95, Math.round(this.profile.trafficDrawDistance * scale));
  }

  public getParticleScale(): number {
    const scale = this.qualityStep >= 2 ? 0.55 : this.qualityStep === 1 ? 0.78 : 1.0;
    return Math.max(0.3, Math.round(this.profile.particleScale * scale * 100) / 100);
  }

  public getSnapshot(): WatchdogSnapshot {
    return {
      pixelRatio: this.currentPixelRatio,
      shadowsEnabled: this.shadowsEnabled,
      trafficDrawDistance: this.getTrafficDrawDistance(),
      particleScale: this.getParticleScale(),
      qualityStep: this.qualityStep,
      estimatedFps: this.estimatedFps,
      tier: this.profile.tier,
    };
  }

  public applyProfile(profile: DevicePerformanceProfile): WatchdogUpdate {
    this.profile = profile;
    this.currentPixelRatio = this.getMaxPixelRatio();
    this.shadowsEnabled = profile.shadowsEnabled;
    this.qualityStep = 0;
    this.windowElapsed = 0;
    this.sampleCount = 0;
    this.slowFrames = 0;
    this.lowStreak = 0;
    this.highStreak = 0;
    this.lastDowngradeAt = -100;
    return {
      changed: true,
      pixelRatio: this.currentPixelRatio,
      shadowsEnabled: this.shadowsEnabled,
      trafficDrawDistance: this.getTrafficDrawDistance(),
      particleScale: this.getParticleScale(),
      qualityStep: this.qualityStep,
    };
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

  public getQualityStep(): number {
    return this.qualityStep;
  }

  public recordFrame(rawDtSeconds: number, activeSimulation: boolean): WatchdogUpdate {
    if (this.profile.isSoftwareGl || !activeSimulation) {
      return {
        changed: false,
        pixelRatio: this.currentPixelRatio,
        shadowsEnabled: this.shadowsEnabled,
        trafficDrawDistance: this.getTrafficDrawDistance(),
        particleScale: this.getParticleScale(),
        qualityStep: this.qualityStep,
      };
    }

    // Ignore tab-resume or pause spikes above 200ms
    if (!Number.isFinite(rawDtSeconds) || rawDtSeconds <= 0 || rawDtSeconds > 0.2) {
      return {
        changed: false,
        pixelRatio: this.currentPixelRatio,
        shadowsEnabled: this.shadowsEnabled,
        trafficDrawDistance: this.getTrafficDrawDistance(),
        particleScale: this.getParticleScale(),
        qualityStep: this.qualityStep,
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
        trafficDrawDistance: this.getTrafficDrawDistance(),
        particleScale: this.getParticleScale(),
        qualityStep: this.qualityStep,
      };
    }

    const avgFps = this.sampleCount / this.windowElapsed;
    this.estimatedFps = Math.round(avgFps);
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
        if (this.lowStreak >= 2 && this.qualityStep < 1) {
          this.qualityStep = 1;
        }
        this.lastDowngradeAt = this.totalTime;
        changed = true;
      } else if (this.shadowsEnabled && avgFps < 36 && this.lowStreak >= 2) {
        this.shadowsEnabled = false;
        this.qualityStep = 2;
        this.lastDowngradeAt = this.totalTime;
        changed = true;
      } else if (this.qualityStep < 2) {
        this.qualityStep = Math.min(2, this.qualityStep + 1);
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
          if (this.qualityStep > 0) {
            this.qualityStep -= 1;
          }
          this.highStreak = 0;
          changed = true;
        } else if (this.qualityStep > 0) {
          this.qualityStep -= 1;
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
      trafficDrawDistance: this.getTrafficDrawDistance(),
      particleScale: this.getParticleScale(),
      qualityStep: this.qualityStep,
    };
  }
}
