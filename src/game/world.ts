import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { audioManager } from './audio';
import {
  AUNTIE_FULL_STRIDE_METERS,
  clampCameraLookSlope,
  createScalarSpring,
  createVec3Spring,
  evaluateGameOverCameraPose,
  evaluateLaunchTimeline,
  GAMEPLAY_CAMERA_FOV,
  GAMEPLAY_CAMERA_LOOK,
  GAMEPLAY_CAMERA_POS,
  getKitchenLobbyCamera,
  KITCHEN_AUNTIE_START_X,
  KITCHEN_AUNTIE_START_Z,
  KITCHEN_DOOR_CENTER_Z,
  KITCHEN_DOOR_OPEN_ANGLE_RAD,
  KITCHEN_LOBBY_FOV,
  KITCHEN_RUNNER_IDLE_YAW,
  KITCHEN_RUNNER_START_X,
  KITCHEN_RUNNER_START_Y,
  KITCHEN_RUNNER_START_Z,
  LAUNCH_AUDIO_CUE_TIMES,
  LAUNCH_AUNTIE_STEP_MARKS_SEC,
  LAUNCH_STEP_MARKS_SEC,
  resetScalarSpring,
  resetVec3Spring,
  resolveCutsceneCameraClearance,
  RUNNER_FULL_STRIDE_METERS,
  stepScalarSpring,
  stepVec3Spring,
} from './cutscene';
import { createAddisKitchenStage } from './kitchen';
import {
  advanceLobbyHeistState,
  applyLobbyHeistPose,
  createLobbyHeistState,
  resetLobbyHeistState,
} from './lobbyHeistIk';
import {
  createInitialLocomotionState,
  LOCOMOTION_ROLL_CHAIN_WINDOW_SEC,
  resetLocomotionState,
  stepLocomotionController,
  type LocomotionContextProbe,
} from './locomotion';
import {
  animateAgelgelOpen,
  animateChasingAuntieRig,
  animateRunnerRig,
  applySiniMeshMultiplier,
  applyStackedBurlapVariant,
  createAcaciaTree,
  createAddisBuilding,
  createAddisSkyline,
  createAgelgelMesh,
  createAuntieBunaCorner,
  createChasingAuntieRig,
  createCorridorPalmTree,
  createCorridorPineTree,
  createGoldLotusStreetlamp,
  createObstacleMesh,
  createPowerUpMesh,
  createRekebotMesh,
  createRunnerRig,
  createSiniMesh,
  disposeAgelgelCache,
  disposeAgelgelInstanceMaterials,
  disposeStackedBurlapCache,
  resetAgelgelMeshState,
  type ChasingAuntieRig,
  type RunnerRig,
} from './models';
import { createAddisTrafficSystem, type AddisTrafficSystem } from './traffic';
import {
  activatePowerUpInStack,
  AUNTIE_DODGE_DURATION,
  AUNTIE_DODGE_SETTLE_DURATION,
  AUNTIE_LAND_RECOVERY_DURATION,
  AUNTIE_SLIDE_DURATION,
  BASE_SPEED,
  calculateFinalScore,
  canCollectItem,
  canOfferRevive,
  classifyBajajCrashScenario,
  computeSiniIdlePose,
  consumePowerUpInStack,
  createInitialAuntiePursuit,
  createInitialPowerUpStack,
  createInitialRunnerPhysics,
  DEFAULT_PLAYER_UPGRADES,
  DODGE_DURATION,
  DODGE_SETTLE_DURATION,
  doesRunnerCollideWithObstacle,
  evaluateDistanceMilestoneCrossing,
  evaluateSiniFlightBezier,
  evaluateSiniPopScale,
  generateTrackPattern,
  getActivePowerUpTypes,
  getBaseSpeedForDistance,
  getObstacleDensityMultiplier,
  getObstacleSpacingForSpeed,
  getPowerUpDuration,
  getPrimaryActivePowerUp,
  getRekebotSpawnIntervalMeters,
  getSurpriseBoxIntervalMeters,
  hasActivePowerUp,
  IDLE_EMOTE_THRESHOLD_SEC,
  isObstacleInReviveClearZone,
  LAND_RECOVERY_DURATION,
  LANE_POSITIONS,
  MILESTONE_SPEED_STEP_MULTIPLIER,
  pickNextFlirtyEmote,
  pickNextIdleEmote,
  queueAuntieMirroredAction,
  resetAuntieAfterRevive,
  resolveBajajHitOutcome,
  resolveEffectiveRunSpeed,
  resolvePostCountdownInvulnerability,
  resolvePowerUpReplacement,
  resolveUnshieldedObstacleHit,
  SAVE_ME_FLOG_DELAY_SECONDS,
  shiftLane,
  shouldAnimateReviveEffectsForState,
  shouldFreezeSimulationForState,
  shouldIgnoreObstacleCollision,
  SINI_FLIGHT_DURATION,
  SINI_MAGNET_RADIUS,
  SINI_POP_DURATION,
  SINI_SPIN_SPEED_RAD,
  SCORE_PER_POWERUP_SECOND,
  SLIDE_DURATION,
  stepAuntiePursuit,
  stepRunnerPhysics,
  stepSiniMagnetMotion,
  STUMBLE_DURATION,
  STUMBLE_JITTER_DURATION,
  tickPowerUpStack,
  triggerJump,
  triggerSlide,
  triggerStumble,
  type AuntieObstacleSnapshot,
  type AuntiePursuitState,
  type BajajCrashScenario,
} from './rules';
import {
  AdaptiveFpsWatchdog,
  classifyDevicePerformance,
  detectDevicePerformanceProfile,
  loadGraphicsQualityPreference,
  resolveEffectiveProfile,
  saveGraphicsQualityPreference,
  type DevicePerformanceProfile,
  type GraphicsQualityPreference,
} from './performance';
import { createWorldTextures, disposeWorldTextures, type WorldTextures } from './textures';
import {
  RUNNER_CHARACTERS,
  type CollectibleKind,
  type DistanceMilestoneEvent,
  type GameState,
  type IdleEmoteId,
  type LaneIndex,
  type ObstacleKind,
  type PlayerUpgrades,
  type PowerUpType,
  type RunnerId,
  type RunnerOutfitId,
  type RunStats,
  type SiniMultiplierValue,
  type WardrobeHeadProjection,
} from './types';

const SEGMENT_LENGTH = 28;
const SEGMENT_COUNT = 8;

interface ActiveObstacle {
  mesh: THREE.Group;
  lane: LaneIndex;
  kind: ObstacleKind;
  z: number;
  smashed: boolean;
  dodgeCounted: boolean;
}

interface ActiveCollectible {
  mesh: THREE.Group;
  lane: LaneIndex;
  kind: CollectibleKind;
  powerUpType?: PowerUpType;
  siniMultiplier?: SiniMultiplierValue;
  baseY: number;
  z: number;
  collected: boolean;
  phaseOffset: number;
  siniState: 'idle' | 'magnet_pull' | 'popping';
  magnetElapsed: number;
  unlatchDirX: number;
  unlatchDirY: number;
  unlatchDirZ: number;
  trailIdx: number;
  popElapsed: number;
  tiltX: number;
  tiltZ: number;
}

interface TrackSegment {
  group: THREE.Group;
  zStart: number; // back/near edge in world Z (runner moves toward -Z)
}

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  isDust: boolean;
}

interface GlowRingItem {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

const MAGNET_TRAIL_POINTS = 7;

interface MagnetTrailItem {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
  positions: THREE.Vector3[];
  active: boolean;
  attached: boolean;
  fadeLife: number;
  maxFadeLife: number;
  pointCount: number;
}

interface SiniFlightItem {
  mesh: THREE.Group;
  cupRoot: THREE.Group;
  active: boolean;
  elapsed: number;
  duration: number;
  p0x: number;
  p0y: number;
  p2x: number;
  p2y: number;
  startScale: number;
  spinY: number;
  siniMultiplier: SiniMultiplierValue;
}

export interface LaunchOverlayProgress {
  lobbyUiOpacity: number;
  lobbyUiOffsetY: number;
  hudOpacity: number;
  hudOffsetY: number;
  shoutPopVisible?: boolean;
  shoutPopProgress?: number;
}

export interface WorldCallbacks {
  onHudUpdate: (stats: RunStats) => void;
  onSiniArrived?: () => void;
  onDistanceMilestone?: (event: DistanceMilestoneEvent) => void;
  onWardrobeHeadProjection?: (projection: WardrobeHeadProjection | null) => void;
  onStateChange: (state: GameState) => void;
  onLaunchProgress?: (progress: LaunchOverlayProgress | null) => void;
  onRunEnded: (finalStats: RunStats) => void;
}

export interface BunaWorldController {
  startRun: () => void;
  launchFromLobby: () => void;
  skipLaunchCutscene: () => void;
  pauseRun: () => void;
  beginResumeCountdown: () => boolean;
  resumeRun: () => void;
  reviveRun: (rekebotsSpentFromRun?: number) => boolean;
  finalizeRunFromSaveMe: () => void;
  returnToTitle: () => void;
  setLoadingPreview: (active: boolean) => void;
  setRunnerCharacter: (id: RunnerId, celebrate?: boolean, outfitId?: RunnerOutfitId) => void;
  setWardrobePreview: (active: boolean, id?: RunnerId, outfitId?: RunnerOutfitId) => void;
  setPowerUpLevels: (levels: Record<PowerUpType, number>) => void;
  setUpgrades: (upgrades: PlayerUpgrades) => void;
  triggerFlirtReaction: () => void;
  setBaseMultiplier: (mult: number) => void;
  setHudSiniTarget: (x: number, y: number) => void;
  inputMoveLeft: () => void;
  inputMoveRight: () => void;
  inputJump: () => void;
  inputSlide: () => void;
  inputDoubleTap: () => void;
  getState: () => GameState;
  getSnapshot: () => RunStats;
  setGraphicsQuality: (pref: GraphicsQualityPreference) => DevicePerformanceProfile;
  getGraphicsStatus: () => {
    preference: GraphicsQualityPreference;
    autoTier: DevicePerformanceProfile['tier'];
    activeTier: DevicePerformanceProfile['tier'];
    pixelRatio: number;
    shadowsEnabled: boolean;
    trafficDrawDistance: number;
    particleScale: number;
    estimatedFps: number;
  };
  dispose: () => void;
}

// Reusable scratch objects (Zero GC in render loop)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camLook = new THREE.Vector3(0, 1.8, -12);
const _camUpVec = new THREE.Vector3(0, 1, 0);
const _camRollAxis = new THREE.Vector3(0, 0, -1);
const _camLookMat = new THREE.Matrix4();
const _camBaseQuat = new THREE.Quaternion();
const _camTargetQuat = new THREE.Quaternion();
const _camRollQuat = new THREE.Quaternion();
const _projVec = new THREE.Vector3();
const _trailRight = new THREE.Vector3();
const _trailDir = new THREE.Vector3();
const _trailForward = new THREE.Vector3();
const _dragHandPos = new THREE.Vector3();
const _dragCollarPos = new THREE.Vector3();
const _wardrobeHeadWorld = new THREE.Vector3();
const _wardrobeHeadProj = new THREE.Vector3();
const _camClearPosIn = { x: 0, y: 0, z: 0 };
const _camClearPosOut = { x: 0, y: 0, z: 0 };
const _camClearLookIn = { x: 0, y: 0, z: 0 };
const _camClearLookOut = { x: 0, y: 0, z: 0 };

export function mountBunaWorld(
  container: HTMLElement,
  initialRunnerId: RunnerId,
  initialMultiplier: number,
  callbacks: WorldCallbacks,
  initialLoadingPreview = false,
  initialOutfitId: RunnerOutfitId = 'default',
): BunaWorldController {
  const initW = container.clientWidth || window.innerWidth;
  const initH = container.clientHeight || window.innerHeight;
  const { profile: autoPerfProfile, rendererString: detectedRendererStr, maxTextureSize } =
    detectDevicePerformanceProfile(initW, initH);
  let graphicsPreference: GraphicsQualityPreference = loadGraphicsQualityPreference();
  let perfProfile: DevicePerformanceProfile = resolveEffectiveProfile(
    autoPerfProfile,
    graphicsPreference,
  );
  const isSoftwareGl = autoPerfProfile.isSoftwareGl;
  const fpsWatchdog = new AdaptiveFpsWatchdog(
    perfProfile,
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
  );
  let liveParticleScale = fpsWatchdog.getParticleScale();
  let liveMaxActiveParticles = perfProfile.maxActiveParticles;
  let liveTrafficDrawDist = fpsWatchdog.getTrafficDrawDistance();
  let startupProbeDone = isSoftwareGl || graphicsPreference !== 'auto';
  let startupProbeWarmup = 0;
  let startupProbeFrames = 0;
  let startupProbeMsSum = 0;
  let lobbyBgFrameAccum = 0;
  let lobbyBgDtAccum = 0;

  const renderer = new THREE.WebGLRenderer({
    antialias: perfProfile.antialias,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.setPixelRatio(fpsWatchdog.getCurrentPixelRatio());
  renderer.shadowMap.enabled = perfProfile.shadowsEnabled;
  renderer.shadowMap.type =
    perfProfile.shadowType === 'pcf_soft' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.autoClear = false;
  renderer.setSize(initW, initH);

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const horizonSkyColor = new THREE.Color(0x0d172e); // Clear midnight Addis horizon
  scene.background = horizonSkyColor;
  const sceneFog = new THREE.Fog(0x101c38, perfProfile.fogNear, perfProfile.fogFar);
  scene.fog = sceneFog;

  // Studio environment reflection via RoomEnvironment + PMREMGenerator
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = perfProfile.environmentIntensity;
  pmremGenerator.dispose();

  const initAspect = initW / initH;
  const camera = new THREE.PerspectiveCamera(60, initAspect, 0.1, 360);
  let prevCameraFov = camera.fov;
  if (initialLoadingPreview) {
    camera.position.set(0, 2.55, 6.2);
    _camLook.set(0, 1.95, -14);
  } else {
    camera.fov = KITCHEN_LOBBY_FOV;
    camera.updateProjectionMatrix();
    prevCameraFov = KITCHEN_LOBBY_FOV;
    const lobbyCam = getKitchenLobbyCamera(initAspect < 0.85);
    camera.position.set(lobbyCam.pos.x, lobbyCam.pos.y, lobbyCam.pos.z);
    _camLook.set(lobbyCam.look.x, lobbyCam.look.y, lobbyCam.look.z);
  }
  camera.lookAt(_camLook);

  // Secondary screen-aligned 3D scene for HUD-bound Bezier Sini proxies
  let viewportW = initW;
  let viewportH = initH;
  const hudFlightScene = new THREE.Scene();
  hudFlightScene.environment = scene.environment;
  const hudFlightCamera = new THREE.OrthographicCamera(0, initW, initH, 0, -260, 260);
  hudFlightScene.add(new THREE.AmbientLight(0xfff1d6, 0.95));
  const hudKeyLight = new THREE.DirectionalLight(0xfff7e2, 2.2);
  hudKeyLight.position.set(220, 340, 320);
  hudFlightScene.add(hudKeyLight);

  const effectiveAnisotropy = Math.min(
    renderer.capabilities.getMaxAnisotropy(),
    perfProfile.anisotropyCap,
  );
  const textures: WorldTextures = createWorldTextures(effectiveAnisotropy, perfProfile.textureScale);

  // Clear Starry Midnight Addis Sky Dome
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 512;
  skyCanvas.height = 512;
  const skCtx = skyCanvas.getContext('2d')!;
  const skGrad = skCtx.createLinearGradient(0, 0, 0, 512);
  skGrad.addColorStop(0.0, '#02050f');
  skGrad.addColorStop(0.28, '#060d21');
  skGrad.addColorStop(0.50, '#0c1836');
  skGrad.addColorStop(0.68, '#132245');
  skGrad.addColorStop(1.0, '#0d172e');
  skCtx.fillStyle = skGrad;
  skCtx.fillRect(0, 0, 512, 512);
  const skyDomeTex = new THREE.CanvasTexture(skyCanvas);
  skyDomeTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(320, 28, 18),
    new THREE.MeshBasicMaterial({
      map: skyDomeTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  scene.add(skyDome);

  // Crisp 3D starfield (two layers: fine pinpoints + brighter highland stars)
  const starDotCanvas = document.createElement('canvas');
  starDotCanvas.width = 32;
  starDotCanvas.height = 32;
  const sdCtx = starDotCanvas.getContext('2d')!;
  const sdGrad = sdCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
  sdGrad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  sdGrad.addColorStop(0.35, 'rgba(240,247,255,0.85)');
  sdGrad.addColorStop(0.7, 'rgba(191,219,254,0.22)');
  sdGrad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  sdCtx.fillStyle = sdGrad;
  sdCtx.fillRect(0, 0, 32, 32);
  const starDotTex = new THREE.CanvasTexture(starDotCanvas);

  let starSeed = 4201;
  const nextStarRand = () => {
    starSeed = (starSeed * 16807) % 2147483647;
    return (starSeed - 1) / 2147483646;
  };
  const makeStarLayer = (count: number, size: number, opacity: number, minElev: number) => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      // Spread predominantly across upper forward hemisphere facing the runner's boulevard view
      const azimuth = -Math.PI * 0.5 + (nextStarRand() - 0.5) * Math.PI * 1.45;
      const elev = minElev + Math.pow(nextStarRand(), 0.72) * (Math.PI * 0.44 - minElev);
      const radius = 290 + nextStarRand() * 14;
      positions[i * 3] = Math.cos(elev) * Math.cos(azimuth) * radius;
      positions[i * 3 + 1] = Math.sin(elev) * radius;
      positions[i * 3 + 2] = Math.cos(elev) * Math.sin(azimuth) * radius;

      const tintRoll = nextStarRand();
      if (tintRoll > 0.82) color.setHex(0xfff1c9); // warm gold star
      else if (tintRoll > 0.42) color.setHex(0xf8fbff); // crisp white
      else color.setHex(0xbfdbfe); // cool blue highland star
      const intensity = 0.68 + nextStarRand() * 0.32;
      colors[i * 3] = color.r * intensity;
      colors[i * 3 + 1] = color.g * intensity;
      colors[i * 3 + 2] = color.b * intensity;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size,
      sizeAttenuation: false,
      map: starDotTex,
      vertexColors: true,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    return new THREE.Points(geo, mat);
  };
  const primaryStarLayer = makeStarLayer(520, 2.35, 0.92, 0.08);
  const secondaryStarLayer = makeStarLayer(72, 4.4, 0.96, 0.14);
  secondaryStarLayer.visible = perfProfile.secondaryStarLayerVisible;
  scene.add(primaryStarLayer);
  scene.add(secondaryStarLayer);

  // Glowing full moon with delicate crater shading framed cleanly left of the skyline spires
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 256;
  moonCanvas.height = 128;
  const mnCtx = moonCanvas.getContext('2d')!;
  const mnGrad = mnCtx.createRadialGradient(128, 64, 10, 128, 64, 128);
  mnGrad.addColorStop(0.0, '#fbfdff');
  mnGrad.addColorStop(0.58, '#edf3fc');
  mnGrad.addColorStop(1.0, '#cbd8ec');
  mnCtx.fillStyle = mnGrad;
  mnCtx.fillRect(0, 0, 256, 128);
  // Subtle lunar maria patches for authentic moon look
  const craters: [number, number, number, number][] = [
    [96, 48, 22, 0.11],
    [138, 60, 18, 0.09],
    [118, 82, 16, 0.08],
    [164, 44, 14, 0.08],
    [76, 72, 12, 0.07],
  ];
  for (const [cx, cy, cr, alpha] of craters) {
    const cg = mnCtx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr);
    cg.addColorStop(0, `rgba(128, 146, 178, ${alpha})`);
    cg.addColorStop(1, 'rgba(128, 146, 178, 0)');
    mnCtx.fillStyle = cg;
    mnCtx.beginPath();
    mnCtx.arc(cx, cy, cr, 0, Math.PI * 2);
    mnCtx.fill();
  }
  const moonTex = new THREE.CanvasTexture(moonCanvas);
  moonTex.colorSpace = THREE.SRGBColorSpace;

  const moonGroup = new THREE.Group();
  moonGroup.position.set(-46, 78, -242);
  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(8.8, 24, 24),
    new THREE.MeshBasicMaterial({
      map: moonTex,
      color: 0xffffff,
      fog: false,
    }),
  );
  moonDisc.rotation.y = -Math.PI * 0.25;
  moonGroup.add(moonDisc);
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.moonGlowMap,
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  moonHalo.scale.set(70, 70, 1);
  moonGroup.add(moonHalo);
  scene.add(moonGroup);

  // Balanced cool moonlight key + deep indigo hemisphere + warm golden streetlamp bounce
  const hemiLight = new THREE.HemisphereLight(0x5a7cb8, 0x161f33, 0.56);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xb8d4ff, 1.12);
  sunLight.position.set(-16, 32, 14);
  sunLight.castShadow = perfProfile.shadowsEnabled;
  sunLight.shadow.mapSize.width = perfProfile.shadowMapSize;
  sunLight.shadow.mapSize.height = perfProfile.shadowMapSize;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 75;
  sunLight.shadow.camera.left = -20;
  sunLight.shadow.camera.right = 20;
  sunLight.shadow.camera.top = 26;
  sunLight.shadow.camera.bottom = -18;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const streetWarmFill = new THREE.DirectionalLight(0xf59e0b, 0.36);
  streetWarmFill.position.set(14, 9, 12);
  scene.add(streetWarmFill);

  // Enclosed modern + traditional Addis Ababa kitchen lobby stage + moonlit garden
  const kitchenStage = createAddisKitchenStage(effectiveAnisotropy, textures);
  kitchenStage.group.visible = !initialLoadingPreview;
  scene.add(kitchenStage.group);

  // Scratch lighting palette colors for smooth dim-tungsten-kitchen -> night-street cross-fade
  const _kitchenHemiSky = new THREE.Color(0xc99c6b);
  const _kitchenHemiGround = new THREE.Color(0x2a1a0e);
  const _nightHemiSky = new THREE.Color(0x5a7cb8);
  const _nightHemiGround = new THREE.Color(0x161f33);

  let trafficSystem: AddisTrafficSystem | null = null;

  function applyLightingBlend(streetWeight: number) {
    const b = Math.max(0, Math.min(1, streetWeight));
    kitchenStage.setLightingFactor(1 - b);
    trafficSystem?.setNightStrength(b);
    hemiLight.color.copy(_kitchenHemiSky).lerp(_nightHemiSky, b);
    hemiLight.groundColor.copy(_kitchenHemiGround).lerp(_nightHemiGround, b);
    hemiLight.intensity = 0.38 + (0.56 - 0.38) * b;
    sunLight.intensity = 0.18 + (1.12 - 0.18) * b;
    streetWarmFill.intensity =
      (0.22 + (0.36 - 0.22) * b) * perfProfile.streetFillIntensityScale;
    renderer.toneMappingExposure = 0.84 + (0.94 - 0.84) * b;
  }
  applyLightingBlend(initialLoadingPreview ? 1 : 0);

  // Distant Iconic Addis Ababa Skyline (CBE Golden Curved Tower, Kazanchis High-Rises & Entoto Ridge)
  const skylineGroup = createAddisSkyline(textures);
  scene.add(skylineGroup);

  // Extended urban ground outside road so outdoor scene never floats in a void
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 320),
    new THREE.MeshStandardMaterial({ color: 0x0f1624, roughness: 0.95 }),
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.set(0, -0.05, -110);
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  // Shared geometries & PBR materials for Addis Corridor Boulevard segments
  const roadGeo = new THREE.PlaneGeometry(8.8, SEGMENT_LENGTH);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x8f9cb0,
    map: textures.roadMap,
    bumpMap: textures.roadBump,
    bumpScale: 0.025,
    roughness: 0.56,
  });
  const outerRoadGeo = new THREE.PlaneGeometry(4.6, SEGMENT_LENGTH);
  const outerRoadMat = new THREE.MeshStandardMaterial({
    color: 0x6c788e,
    map: textures.outerRoadMap,
    bumpMap: textures.roadBump,
    bumpScale: 0.02,
    roughness: 0.65,
  });
  const crosswalkGeo = new THREE.PlaneGeometry(8.0, 2.75);
  const outerCrosswalkGeo = new THREE.PlaneGeometry(4.1, 2.75);
  const crosswalkMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    map: textures.crosswalkMap,
    transparent: true,
    depthWrite: false,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const grassMedianGeo = new THREE.BoxGeometry(1.8, 0.14, SEGMENT_LENGTH);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x567067,
    map: textures.grassMap,
    roughness: 0.9,
  });
  const sidewalkGeo = new THREE.BoxGeometry(4.6, 0.2, SEGMENT_LENGTH);
  const corridorWalkMat = new THREE.MeshStandardMaterial({
    color: 0x6f7488,
    map: textures.corridorWalkMap,
    roughness: 0.84,
  });

  const segments: TrackSegment[] = [];
  for (let i = 0; i < SEGMENT_COUNT; i++) {
    const segGroup = new THREE.Group();

    // 1. Center Playable 3-Lane Addis Boulevard (x: -4.4 .. +4.4)
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, 0.01, -SEGMENT_LENGTH / 2);
    roadMesh.receiveShadow = true;
    segGroup.add(roadMesh);

    // 2. Left & Right Green Manicured Grass Medians (x: ±5.35)
    [-5.35, 5.35].forEach((mx) => {
      const median = new THREE.Mesh(grassMedianGeo, grassMat);
      median.position.set(mx, 0.07, -SEGMENT_LENGTH / 2);
      median.receiveShadow = true;
      segGroup.add(median);
    });

    // 3. Left & Right Outer Parallel Avenue Lanes for moving background traffic (x: ±8.55)
    [-8.55, 8.55].forEach((ox) => {
      const outerRoad = new THREE.Mesh(outerRoadGeo, outerRoadMat);
      outerRoad.rotation.x = -Math.PI / 2;
      outerRoad.position.set(ox, 0.012, -SEGMENT_LENGTH / 2);
      outerRoad.receiveShadow = true;
      segGroup.add(outerRoad);
    });

    // 4. Periodic Zebra Pedestrian Crosswalks across Center & Outer Lanes
    if (i % 2 === 0) {
      const cwCenter = new THREE.Mesh(crosswalkGeo, crosswalkMat);
      cwCenter.rotation.x = -Math.PI / 2;
      cwCenter.position.set(0, 0.028, -SEGMENT_LENGTH * 0.72);
      segGroup.add(cwCenter);

      [-8.55, 8.55].forEach((ox) => {
        const cwOuter = new THREE.Mesh(outerCrosswalkGeo, crosswalkMat);
        cwOuter.rotation.x = -Math.PI / 2;
        cwOuter.position.set(ox, 0.028, -SEGMENT_LENGTH * 0.72);
        segGroup.add(cwOuter);
      });
    }

    // 5. Outer Terracotta Bike Path + Patterned Stone Promenade Sidewalks (x: ±13.15)
    const swRight = new THREE.Mesh(sidewalkGeo, corridorWalkMat);
    swRight.position.set(13.15, 0.1, -SEGMENT_LENGTH / 2);
    swRight.receiveShadow = true;
    segGroup.add(swRight);

    const swLeft = new THREE.Mesh(sidewalkGeo, corridorWalkMat);
    swLeft.position.set(-13.15, 0.1, -SEGMENT_LENGTH / 2);
    swLeft.rotation.y = Math.PI; // Mirror so terracotta bike lane hugs the road on both sides
    swLeft.receiveShadow = true;
    segGroup.add(swLeft);

    // 6. Gold Lotus Streetlamps along the medians with night halos & ground light pools
    const lampLeft = createGoldLotusStreetlamp(textures);
    lampLeft.position.set(-5.35, 0.14, -SEGMENT_LENGTH * 0.22);
    segGroup.add(lampLeft);

    const lampRight = createGoldLotusStreetlamp(textures);
    lampRight.position.set(5.35, 0.14, -SEGMENT_LENGTH * 0.72);
    lampRight.rotation.y = Math.PI;
    segGroup.add(lampRight);

    // 7. Median Palm Trees & Promenade Conical Pines / Acacias
    const palmL = createCorridorPalmTree();
    palmL.position.set(-5.35, 0.14, -SEGMENT_LENGTH * 0.68);
    segGroup.add(palmL);

    const palmR = createCorridorPalmTree();
    palmR.position.set(5.35, 0.14, -SEGMENT_LENGTH * 0.28);
    segGroup.add(palmR);

    const promTreeL = i % 2 === 0 ? createCorridorPineTree() : createAcaciaTree();
    promTreeL.position.set(-13.6, 0.2, -SEGMENT_LENGTH * 0.45);
    segGroup.add(promTreeL);

    const promTreeR = i % 2 === 1 ? createCorridorPineTree() : createAcaciaTree();
    promTreeR.position.set(13.6, 0.2, -SEGMENT_LENGTH * 0.84);
    segGroup.add(promTreeR);

    // 8. Auntie's Cultural Barchuma Buna Corner nestled along the corridor edge
    if (i === 0 || i === 4) {
      const auntieCorner = createAuntieBunaCorner(textures);
      auntieCorner.position.set(i === 0 ? 5.15 : 13.3, 0.16, i === 0 ? -14.2 : -9.0);
      auntieCorner.rotation.y = -Math.PI * 0.42;
      segGroup.add(auntieCorner);
    }

    // 9. Modern Addis Mixed-Use Mid-Rises + Ground-Floor Ethiopian Shopfronts (x: ±19.4)
    const leftBuilding = createAddisBuilding(i, textures);
    leftBuilding.position.set(-19.4, 0.18, -SEGMENT_LENGTH * 0.48);
    leftBuilding.rotation.y = Math.PI / 2;
    segGroup.add(leftBuilding);

    const rightBuilding = createAddisBuilding(i + 1, textures);
    rightBuilding.position.set(19.4, 0.18, -SEGMENT_LENGTH * 0.54);
    rightBuilding.rotation.y = -Math.PI / 2;
    segGroup.add(rightBuilding);

    const zStart = 12 - i * SEGMENT_LENGTH;
    segGroup.position.z = zStart;
    scene.add(segGroup);
    segments.push({ group: segGroup, zStart });
  }

  // 10. Multi-Archetype Addis Ababa Outer Parallel Avenue Traffic (left oncoming x=-9.68/-7.38, right forward x=+7.38/+9.68)
  trafficSystem = createAddisTrafficSystem(
    scene,
    textures,
    effectiveAnisotropy,
    perfProfile.textureScale,
  );
  trafficSystem.setNightStrength(initialLoadingPreview ? 1 : 0);
  trafficSystem.setQualitySettings({
    densityRatio: perfProfile.trafficDensityRatio,
    drawDistance: liveTrafficDrawDist,
    headlightPoolsEnabled: perfProfile.trafficHeadlightPoolEnabled,
    shadowOpacity: perfProfile.contactShadowOpacity,
  });

  function applyQualityProfile(nextProfile: DevicePerformanceProfile) {
    perfProfile = nextProfile;
    const wd = fpsWatchdog.applyProfile(nextProfile);
    liveParticleScale = wd.particleScale;
    liveMaxActiveParticles = nextProfile.maxActiveParticles;
    liveTrafficDrawDist = wd.trafficDrawDistance;
    renderer.setPixelRatio(wd.pixelRatio);
    const nextShadowType =
      nextProfile.shadowType === 'pcf_soft' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (renderer.shadowMap.enabled !== wd.shadowsEnabled) {
      renderer.shadowMap.enabled = wd.shadowsEnabled;
      renderer.shadowMap.needsUpdate = true;
    }
    if (renderer.shadowMap.type !== nextShadowType) {
      renderer.shadowMap.type = nextShadowType;
      renderer.shadowMap.needsUpdate = true;
    }
    sunLight.castShadow = wd.shadowsEnabled;
    if (
      sunLight.shadow.mapSize.width !== nextProfile.shadowMapSize ||
      sunLight.shadow.mapSize.height !== nextProfile.shadowMapSize
    ) {
      sunLight.shadow.mapSize.set(nextProfile.shadowMapSize, nextProfile.shadowMapSize);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;
    }
    sceneFog.near = nextProfile.fogNear;
    sceneFog.far = nextProfile.fogFar;
    scene.environmentIntensity = nextProfile.environmentIntensity;
    secondaryStarLayer.visible = nextProfile.secondaryStarLayerVisible;
    trafficSystem?.setQualitySettings({
      densityRatio: nextProfile.trafficDensityRatio,
      drawDistance: liveTrafficDrawDist,
      headlightPoolsEnabled: nextProfile.trafficHeadlightPoolEnabled,
      shadowOpacity: nextProfile.contactShadowOpacity,
    });
    const isStreetLit = gameState === 'playing' || gameState === 'paused' || gameState === 'resuming' || loadingPreview;
    applyLightingBlend(isStreetLit ? 1 : 0);
  }

  // Runner rig
  let currentRunnerId: RunnerId = initialRunnerId;
  let currentOutfitId: RunnerOutfitId = initialOutfitId;
  let runnerRig: RunnerRig = createRunnerRig(
    RUNNER_CHARACTERS.find((c) => c.id === currentRunnerId) ?? RUNNER_CHARACTERS[0],
    textures,
    currentOutfitId,
  );
  runnerRig.root.visible = !initialLoadingPreview;
  scene.add(runnerRig.root);

  // Chasing Ethiopian Auntie in Netela + Tibeb headscarf brandishing wooden buna spoon
  const AUNTIE_HIDDEN_POS_X = 0;
  const AUNTIE_HIDDEN_POS_Y = -20;
  const AUNTIE_HIDDEN_POS_Z = 60;
  const auntieRig: ChasingAuntieRig = createChasingAuntieRig(textures);
  const parkAuntieHidden = () => {
    auntieRig.root.visible = false;
    auntieRig.root.position.set(AUNTIE_HIDDEN_POS_X, AUNTIE_HIDDEN_POS_Y, AUNTIE_HIDDEN_POS_Z);
  };
  parkAuntieHidden();
  scene.add(auntieRig.root);

  // Small stolen-coffee cloth pouch attached to the runner's hip during lobby heist & launch chase
  const pouchGeo = new THREE.SphereGeometry(0.115, 10, 8);
  const pouchKnotGeo = new THREE.ConeGeometry(0.065, 0.08, 8);
  const pouchMat = new THREE.MeshStandardMaterial({
    color: 0x8f6b43,
    roughness: 0.88,
  });
  const pouchTieMat = new THREE.MeshStandardMaterial({
    color: 0x4b2e19,
    roughness: 0.9,
  });
  const stolenPouch = new THREE.Group();
  stolenPouch.name = 'runner_stolen_bean_pouch';
  const pouchBody = new THREE.Mesh(pouchGeo, pouchMat);
  pouchBody.scale.set(0.95, 1.15, 0.82);
  stolenPouch.add(pouchBody);
  const pouchTop = new THREE.Mesh(pouchKnotGeo, pouchTieMat);
  pouchTop.position.y = 0.125;
  pouchTop.rotation.x = Math.PI;
  stolenPouch.add(pouchTop);
  stolenPouch.position.set(-0.2, -0.02, 0.06);
  const attachStolenPouch = (rig: RunnerRig) => {
    if (stolenPouch.parent !== rig.hips) {
      rig.hips.add(stolenPouch);
    }
  };
  const disposeRigSubtree = (root: THREE.Object3D) => {
    const seenGeos = new Set<THREE.BufferGeometry>();
    const seenMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !seenGeos.has(obj.geometry)) {
          seenGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !seenMats.has(m)) {
            seenMats.add(m);
            m.dispose();
          }
        }
      }
    });
  };
  attachStolenPouch(runnerRig);
  stolenPouch.visible = false;
  const _pouchWorldPos = new THREE.Vector3();

  // Pooled particle ring buffer (Zero GC inside rAF)
  const PARTICLE_POOL_SIZE = 60;
  const particlePool: ParticleItem[] = [];
  const particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const particleMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(particleGeo, particleMat.clone());
    mesh.visible = false;
    scene.add(mesh);
    particlePool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5, isDust: false });
  }
  let particleCursor = 0;

  function emitParticles(x: number, y: number, z: number, colorHex: number, count: number) {
    const scaledCount =
      liveParticleScale >= 0.99 ? count : Math.max(1, Math.round(count * liveParticleScale));
    const poolCap = Math.min(PARTICLE_POOL_SIZE, Math.max(10, liveMaxActiveParticles));
    for (let i = 0; i < scaledCount; i++) {
      const p = particlePool[particleCursor];
      particleCursor = (particleCursor + 1) % poolCap;
      p.mesh.position.set(x, y, z);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      p.vx = (Math.random() - 0.5) * 6;
      p.vy = 2 + Math.random() * 5;
      p.vz = (Math.random() - 0.5) * 6;
      p.maxLife = 0.35 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.isDust = false;
    }
  }

  function emitFootDust(x: number, z: number, side: -1 | 1, intensity = 1) {
    const baseCount = intensity > 0.9 ? 3 : 2;
    const count =
      liveParticleScale >= 0.85 ? baseCount : liveParticleScale >= 0.5 ? 1 : Math.random() < 0.55 ? 1 : 0;
    if (count <= 0) return;
    const poolCap = Math.min(PARTICLE_POOL_SIZE, Math.max(10, liveMaxActiveParticles));
    for (let i = 0; i < count; i++) {
      const p = particlePool[particleCursor];
      particleCursor = (particleCursor + 1) % poolCap;
      p.mesh.position.set(
        x + side * 0.13 + (Math.random() - 0.5) * 0.08,
        0.045,
        z + (Math.random() - 0.5) * 0.1,
      );
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(
        i % 2 === 0 ? 0xc2a382 : 0x9c8164,
      );
      p.mesh.scale.set(0.55, 0.32, 0.55);
      p.mesh.visible = true;
      p.vx = side * (0.25 + Math.random() * 0.35) + (Math.random() - 0.5) * 0.4;
      p.vy = 0.55 + Math.random() * 0.7 * intensity;
      p.vz = 1.8 + Math.random() * 1.4;
      p.maxLife = 0.22 + Math.random() * 0.12;
      p.life = p.maxLife;
      p.isDust = true;
    }
  }

  // Camera-facing additive glow rings for Sini pickup contact burst
  const GLOW_RING_POOL_SIZE = 12;
  const glowRingPool: GlowRingItem[] = [];
  const glowRingGeo = new THREE.RingGeometry(0.24, 0.44, 24);
  for (let i = 0; i < GLOW_RING_POOL_SIZE; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(glowRingGeo, material);
    mesh.visible = false;
    scene.add(mesh);
    glowRingPool.push({ mesh, material, life: 0, maxLife: 0.14 });
  }
  let glowRingCursor = 0;

  function triggerGlowRing(x: number, y: number, z: number) {
    const ring = glowRingPool[glowRingCursor];
    glowRingCursor = (glowRingCursor + 1) % GLOW_RING_POOL_SIZE;
    ring.mesh.position.set(x, y, z);
    ring.mesh.quaternion.copy(camera.quaternion);
    ring.mesh.scale.setScalar(0.65);
    ring.material.opacity = 0.92;
    ring.maxLife = 0.14;
    ring.life = ring.maxLife;
    ring.mesh.visible = true;
  }

  // Reusable golden shockwave blast VFX for "Save Me!" revives (Zero GC)
  const shockwaveRingGeo = new THREE.RingGeometry(0.65, 1.0, 48);
  shockwaveRingGeo.rotateX(-Math.PI / 2);
  const shockwaveRingMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shockwaveRingMesh = new THREE.Mesh(shockwaveRingGeo, shockwaveRingMat);
  shockwaveRingMesh.visible = false;
  shockwaveRingMesh.renderOrder = 6;
  scene.add(shockwaveRingMesh);

  const shockwaveDomeGeo = new THREE.SphereGeometry(1, 20, 14);
  const shockwaveDomeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shockwaveDomeMesh = new THREE.Mesh(shockwaveDomeGeo, shockwaveDomeMat);
  shockwaveDomeMesh.visible = false;
  shockwaveDomeMesh.renderOrder = 5;
  scene.add(shockwaveDomeMesh);

  const SHOCKWAVE_DURATION = 0.52;
  let shockwaveLife = 0;

  function triggerReviveShockwave(x: number, z = 0) {
    shockwaveLife = SHOCKWAVE_DURATION;
    shockwaveRingMesh.position.set(x, 0.08, z);
    shockwaveRingMesh.scale.setScalar(0.6);
    shockwaveRingMat.opacity = 0.95;
    shockwaveRingMesh.visible = true;

    shockwaveDomeMesh.position.set(x, 0.85, z);
    shockwaveDomeMesh.scale.setScalar(0.45);
    shockwaveDomeMat.opacity = 0.52;
    shockwaveDomeMesh.visible = true;

    emitParticles(x, 0.85, z, 0xfde047, 24);
    emitParticles(x, 0.55, z - 0.5, 0xf59e0b, 18);
    emitParticles(x, 1.05, z - 0.3, 0xffffff, 12);
    triggerGlowRing(x, 0.95, z);
  }

  function hideReviveShockwave() {
    shockwaveLife = 0;
    shockwaveRingMesh.visible = false;
    shockwaveRingMat.opacity = 0;
    shockwaveDomeMesh.visible = false;
    shockwaveDomeMat.opacity = 0;
  }

  function emitSiniGlints(x: number, y: number, z: number) {
    const count = 5;
    for (let i = 0; i < count; i++) {
      const p = particlePool[particleCursor];
      particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const radialSpeed = 3.2 + Math.random() * 1.8;
      p.mesh.position.set(x, y, z);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(
        i % 2 === 0 ? 0xfef08a : 0xffffff,
      );
      p.mesh.scale.setScalar(0.85);
      p.mesh.visible = true;
      p.vx = Math.cos(angle) * radialSpeed;
      p.vy = Math.sin(angle) * radialSpeed * 0.75 + 1.4;
      p.vz = (Math.random() - 0.5) * 2.2;
      p.maxLife = 0.24 + Math.random() * 0.08;
      p.life = p.maxLife;
      p.isDust = false;
    }
  }

  // Tapering light ribbon trails for Buna Magnet Sini pulls
  const MAGNET_TRAIL_POOL_SIZE = 12;
  const magnetTrailPool: MagnetTrailItem[] = [];
  for (let i = 0; i < MAGNET_TRAIL_POOL_SIZE; i++) {
    const geometry = new THREE.BufferGeometry();
    const verts = new Float32Array(MAGNET_TRAIL_POINTS * 2 * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    const indices: number[] = [];
    for (let j = 0; j < MAGNET_TRAIL_POINTS - 1; j++) {
      const a = j * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    geometry.setIndex(indices);
    const material = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    magnetTrailPool.push({
      mesh,
      geometry,
      material,
      positions: Array.from({ length: MAGNET_TRAIL_POINTS }, () => new THREE.Vector3()),
      active: false,
      attached: false,
      fadeLife: 0,
      maxFadeLife: 0.14,
      pointCount: 0,
    });
  }
  let magnetTrailCursor = 0;

  function claimMagnetTrail(x: number, y: number, z: number): number {
    for (let attempt = 0; attempt < MAGNET_TRAIL_POOL_SIZE; attempt++) {
      const idx = (magnetTrailCursor + attempt) % MAGNET_TRAIL_POOL_SIZE;
      const trail = magnetTrailPool[idx];
      if (!trail.active) {
        magnetTrailCursor = (idx + 1) % MAGNET_TRAIL_POOL_SIZE;
        trail.active = true;
        trail.attached = true;
        trail.fadeLife = trail.maxFadeLife;
        trail.pointCount = MAGNET_TRAIL_POINTS;
        for (let k = 0; k < MAGNET_TRAIL_POINTS; k++) {
          trail.positions[k].set(x, y, z);
        }
        trail.material.opacity = 0.74;
        trail.mesh.visible = true;
        return idx;
      }
    }
    const fallbackIdx = magnetTrailCursor;
    magnetTrailCursor = (magnetTrailCursor + 1) % MAGNET_TRAIL_POOL_SIZE;
    const trail = magnetTrailPool[fallbackIdx];
    trail.active = true;
    trail.attached = true;
    trail.fadeLife = trail.maxFadeLife;
    trail.pointCount = MAGNET_TRAIL_POINTS;
    for (let k = 0; k < MAGNET_TRAIL_POINTS; k++) {
      trail.positions[k].set(x, y, z);
    }
    trail.material.opacity = 0.74;
    trail.mesh.visible = true;
    return fallbackIdx;
  }

  function updateMagnetTrailGeometry(trail: MagnetTrailItem) {
    const posAttr = trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    _trailForward.copy(camera.position);
    for (let j = 0; j < MAGNET_TRAIL_POINTS; j++) {
      const curr = trail.positions[j];
      const next = trail.positions[Math.min(MAGNET_TRAIL_POINTS - 1, j + 1)];
      const prev = trail.positions[Math.max(0, j - 1)];
      _trailDir.subVectors(j === MAGNET_TRAIL_POINTS - 1 ? curr : next, j === 0 ? curr : prev);
      if (_trailDir.lengthSq() < 1e-6) {
        _trailDir.set(0, 1, 0);
      } else {
        _trailDir.normalize();
      }
      _trailForward.copy(camera.position).sub(curr).normalize();
      _trailRight.crossVectors(_trailDir, _trailForward);
      if (_trailRight.lengthSq() < 1e-6) {
        _trailRight.set(1, 0, 0);
      } else {
        _trailRight.normalize();
      }
      const u = j / (MAGNET_TRAIL_POINTS - 1);
      const halfWidth = Math.max(0.008, (1 - u) * 0.095);
      const base = j * 6;
      arr[base] = curr.x - _trailRight.x * halfWidth;
      arr[base + 1] = curr.y - _trailRight.y * halfWidth;
      arr[base + 2] = curr.z - _trailRight.z * halfWidth;
      arr[base + 3] = curr.x + _trailRight.x * halfWidth;
      arr[base + 4] = curr.y + _trailRight.y * halfWidth;
      arr[base + 5] = curr.z + _trailRight.z * halfWidth;
    }
    posAttr.needsUpdate = true;
  }

  // Screen-space 3D flying Sini proxies converging onto top-left HUD counter
  const HUD_FLIGHT_POOL_SIZE = 18;
  const hudFlightPool: SiniFlightItem[] = [];
  for (let i = 0; i < HUD_FLIGHT_POOL_SIZE; i++) {
    const mesh = createSiniMesh(textures, { includeShadow: false });
    const cupRoot = (mesh.userData.cupRoot as THREE.Group) ?? mesh;
    cupRoot.rotation.x = 0.28;
    mesh.visible = false;
    hudFlightScene.add(mesh);
    hudFlightPool.push({
      mesh,
      cupRoot,
      active: false,
      elapsed: 0,
      duration: SINI_FLIGHT_DURATION,
      p0x: 0,
      p0y: 0,
      p2x: 42,
      p2y: 68,
      startScale: 48,
      spinY: 0,
      siniMultiplier: 1,
    });
  }
  let hudTargetX = 42;
  let hudTargetY = 68;
  let pendingHudSiniCount = 0;
  let activeHudFlightCount = 0;

  // Dynamic obstacle and collectible pools (Zero-GC mesh reuse during runs)
  const activeObstacles: ActiveObstacle[] = [];
  const activeCollectibles: ActiveCollectible[] = [];

  const obstaclePools = new Map<ObstacleKind, THREE.Group[]>();
  const siniMeshPool: THREE.Group[] = [];
  const rekebotMeshPool: THREE.Group[] = [];
  const surpriseBoxMeshPool: THREE.Group[] = [];
  const powerUpPools = new Map<PowerUpType, THREE.Group[]>();

  let wovenArchVariantCursor = 0;
  let burlapVariantCursor = 0;

  function acquireObstacleMesh(kind: ObstacleKind): THREE.Group {
    const pool = obstaclePools.get(kind);
    const reused = pool?.pop();
    if (reused) {
      reused.visible = true;
      if (kind === 'woven_arch') {
        const applyVariant = reused.userData.applyArchVariant as ((idx: number) => void) | undefined;
        if (applyVariant) {
          applyVariant(wovenArchVariantCursor);
        }
        wovenArchVariantCursor = (wovenArchVariantCursor + 1) % 4;
      } else if (kind === 'stacked_burlap') {
        applyStackedBurlapVariant(reused, burlapVariantCursor);
        burlapVariantCursor = (burlapVariantCursor + 1) % 4;
      }
      return reused;
    }
    const variant =
      kind === 'woven_arch'
        ? wovenArchVariantCursor
        : kind === 'stacked_burlap'
          ? burlapVariantCursor
          : 0;
    if (kind === 'woven_arch') {
      wovenArchVariantCursor = (wovenArchVariantCursor + 1) % 4;
    } else if (kind === 'stacked_burlap') {
      burlapVariantCursor = (burlapVariantCursor + 1) % 4;
    }
    const created = createObstacleMesh(kind, textures, variant);
    if (kind === 'woven_arch') {
      const applyVariant = created.userData.applyArchVariant as ((idx: number) => void) | undefined;
      if (applyVariant) {
        applyVariant(variant);
      }
    }
    scene.add(created);
    return created;
  }

  function releaseObstacleMesh(obs: ActiveObstacle) {
    obs.mesh.visible = false;
    let pool = obstaclePools.get(obs.kind);
    if (!pool) {
      pool = [];
      obstaclePools.set(obs.kind, pool);
    }
    if (pool.length < 18) {
      pool.push(obs.mesh);
    } else {
      scene.remove(obs.mesh);
    }
  }

  function acquireCollectibleMesh(
    kind: CollectibleKind,
    powerUpType?: PowerUpType,
    siniMultiplier?: SiniMultiplierValue,
  ): THREE.Group {
    if (kind === 'sini') {
      const mult = siniMultiplier ?? 1;
      const reused = siniMeshPool.pop();
      if (reused) {
        reused.visible = true;
        const cupRoot = (reused.userData.cupRoot as THREE.Group) ?? reused;
        const baseCupScale = (reused.userData.baseCupScale as number | undefined) ?? 1.11;
        cupRoot.rotation.set(0, 0, 0);
        cupRoot.scale.setScalar(baseCupScale);
        const shadow = reused.userData.shadow as THREE.Mesh | undefined;
        if (shadow) {
          shadow.scale.setScalar(1);
          (shadow.material as THREE.MeshBasicMaterial).opacity = 0.25;
        }
        applySiniMeshMultiplier(reused, mult);
        return reused;
      }
      const created = createSiniMesh(textures);
      applySiniMeshMultiplier(created, mult);
      scene.add(created);
      return created;
    }
    if (kind === 'rekebot') {
      const reused = rekebotMeshPool.pop();
      if (reused) {
        reused.visible = true;
        reused.rotation.set(0, 0, 0);
        return reused;
      }
      const created = createRekebotMesh(textures);
      scene.add(created);
      return created;
    }
    if (kind === 'surprise_box') {
      const reused = surpriseBoxMeshPool.pop();
      if (reused) {
        reused.visible = true;
        resetAgelgelMeshState(reused);
        return reused;
      }
      const created = createAgelgelMesh(textures);
      scene.add(created);
      return created;
    }
    const pType = powerUpType ?? 'buna_magnet';
    const pool = powerUpPools.get(pType);
    const reused = pool?.pop();
    if (reused) {
      reused.visible = true;
      reused.rotation.set(0, 0, 0);
      reused.scale.setScalar(1);
      const haloRing = reused.userData.haloRing as THREE.Mesh | undefined;
      if (haloRing) {
        haloRing.rotation.z = 0;
        haloRing.scale.setScalar(1);
      }
      return reused;
    }
    const created = createPowerUpMesh(pType, textures);
    scene.add(created);
    return created;
  }

  function releaseCollectibleMesh(col: ActiveCollectible) {
    col.mesh.visible = false;
    if (col.kind === 'sini') {
      if (siniMeshPool.length < 72) {
        siniMeshPool.push(col.mesh);
      } else {
        scene.remove(col.mesh);
      }
      return;
    }
    if (col.kind === 'rekebot') {
      if (rekebotMeshPool.length < 8) {
        rekebotMeshPool.push(col.mesh);
      } else {
        scene.remove(col.mesh);
      }
      return;
    }
    if (col.kind === 'surprise_box') {
      resetAgelgelMeshState(col.mesh);
      if (surpriseBoxMeshPool.length < 6) {
        surpriseBoxMeshPool.push(col.mesh);
      } else {
        disposeAgelgelInstanceMaterials(col.mesh);
        scene.remove(col.mesh);
      }
      return;
    }
    col.mesh.rotation.set(0, 0, 0);
    col.mesh.scale.setScalar(1);
    const haloRing = col.mesh.userData.haloRing as THREE.Mesh | undefined;
    if (haloRing) {
      haloRing.rotation.z = 0;
      haloRing.scale.setScalar(1);
    }
    const pType = col.powerUpType ?? 'buna_magnet';
    let pool = powerUpPools.get(pType);
    if (!pool) {
      pool = [];
      powerUpPools.set(pType, pool);
    }
    if (pool.length < 6) {
      pool.push(col.mesh);
    } else {
      scene.remove(col.mesh);
    }
  }

  // Core simulation state
  let gameState: GameState = 'title';
  let launchElapsed = 0;
  let launchShoutFired = false;
  let launchLatchFired = false;
  let launchDoorFired = false;
  let launchBeanSpillFired = false;
  let launchWhooshFired = false;
  let launchDustFired = false;
  let launchRecoilTugFired = false;
  let launchStepCursor = 0;
  let launchAuntieStepCursor = 0;
  let prevLaunchScrollOffset = 0;
  let prevLaunchRunnerX = KITCHEN_RUNNER_START_X;
  let prevLaunchRunnerZ = KITCHEN_RUNNER_START_Z;
  let prevLaunchAuntieX = KITCHEN_AUNTIE_START_X;
  let prevLaunchAuntieZ = KITCHEN_AUNTIE_START_Z;
  let lastLaunchNotifyMs = 0;
  let heistTearLevel = 0.35;
  const lobbyHeist = createLobbyHeistState();

  // Pre-allocated Zero-GC secondary motion & critically-damped camera springs
  const camPosSpring = createVec3Spring(camera.position.x, camera.position.y, camera.position.z);
  const camLookSpring = createVec3Spring(_camLook.x, _camLook.y, _camLook.z);
  const camRollSpring = createScalarSpring(0);
  const camFovSpring = createScalarSpring(camera.fov);
  const camShakeSpring = createScalarSpring(0);
  const pouchSwayXSpring = createScalarSpring(0);
  const pouchSwayZSpring = createScalarSpring(0);
  const pouchBounceSpring = createScalarSpring(0);
  const clothLagXSpring = createScalarSpring(0);
  const clothLagZSpring = createScalarSpring(0);
  const hairLagXSpring = createScalarSpring(0);
  const hairLagZSpring = createScalarSpring(0);
  const mamaseyaPitchSpring = createScalarSpring(0);
  const mamaseyaRollSpring = createScalarSpring(0);
  const locomotionState = createInitialLocomotionState();
  const locomotionContextProbe: LocomotionContextProbe = {
    nearestObstacleKind: null,
    nearestObstacleZ: -999,
    speedNorm: 0,
    hasNitro: false,
    isAirborne: false,
    airborneHeight: 0,
  };

  function resetSecondaryMotionSprings() {
    resetScalarSpring(camRollSpring, 0);
    resetScalarSpring(camShakeSpring, 0);
    resetScalarSpring(pouchSwayXSpring, 0);
    resetScalarSpring(pouchSwayZSpring, 0);
    resetScalarSpring(pouchBounceSpring, 0);
    resetScalarSpring(lobbyHeist.pocketBulgeSpring, 0);
    resetScalarSpring(clothLagXSpring, 0);
    resetScalarSpring(clothLagZSpring, 0);
    resetScalarSpring(hairLagXSpring, 0);
    resetScalarSpring(hairLagZSpring, 0);
    resetScalarSpring(mamaseyaPitchSpring, 0);
    resetScalarSpring(mamaseyaRollSpring, 0);
    resetLocomotionState(locomotionState, 1);
    stolenPouch.rotation.set(0, 0, 0);
    stolenPouch.position.set(-0.2, -0.02, 0.06);
  }

  function syncCameraOrientationImmediate(
    lookX: number,
    lookY: number,
    lookZ: number,
    rollRad = 0,
  ) {
    _camLook.set(lookX, lookY, lookZ);
    _camLookMat.lookAt(camera.position, _camLook, _camUpVec);
    _camBaseQuat.setFromRotationMatrix(_camLookMat);
    camera.quaternion.copy(_camBaseQuat);
    if (Math.abs(rollRad) > 1e-6) {
      _camRollQuat.setFromAxisAngle(_camRollAxis, rollRad);
      camera.quaternion.multiply(_camRollQuat);
    }
  }

  function applySlerpedCameraOrientation(
    lookX: number,
    lookY: number,
    lookZ: number,
    alpha: number,
    rollRad = 0,
  ) {
    _camLook.set(lookX, lookY, lookZ);
    _camLookMat.lookAt(camera.position, _camLook, _camUpVec);
    _camTargetQuat.setFromRotationMatrix(_camLookMat);
    const t = Math.max(0, Math.min(1, alpha));
    _camBaseQuat.slerp(_camTargetQuat, t);
    camera.quaternion.copy(_camBaseQuat);
    if (Math.abs(rollRad) > 1e-6) {
      _camRollQuat.setFromAxisAngle(_camRollAxis, rollRad);
      camera.quaternion.multiply(_camRollQuat);
    }
  }

  function resetCutsceneCameraState(
    posX: number,
    posY: number,
    posZ: number,
    lookX: number,
    lookY: number,
    lookZ: number,
    fov: number,
  ) {
    camera.position.set(posX, posY, posZ);
    if (Math.abs(camera.fov - fov) > 0.005) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      prevCameraFov = fov;
    }
    resetVec3Spring(camPosSpring, posX, posY, posZ);
    resetVec3Spring(camLookSpring, lookX, lookY, lookZ);
    resetScalarSpring(camFovSpring, fov);
    resetScalarSpring(camRollSpring, 0);
    resetScalarSpring(camShakeSpring, 0);
    syncCameraOrientationImmediate(lookX, lookY, lookZ, 0);
  }

  function resetLobbyHeistVisuals(resetCycleState = true) {
    if (resetCycleState) {
      resetLobbyHeistState(lobbyHeist);
      heistTearLevel = 0.35;
    } else {
      resetScalarSpring(lobbyHeist.pocketBulgeSpring, 0);
    }
    runnerRig.palmBeanCluster.visible = false;
    runnerRig.palmBeanCluster.scale.set(1, 1, 1);
    runnerRig.pocketBulge.scale.set(0.01, 0.01, 0.01);
    runnerRig.pocketSlitMesh.visible = false;
    kitchenStage.clearLobbyBeans();
  }

  let baseMultiplier = Math.max(1, initialMultiplier);
  let physics = createInitialRunnerPhysics();
  let distanceMeters = 0;
  let lastMilestoneTier = 0;
  let coinsCollected = 0;
  let rekebotsCollected = 0;
  let surpriseBoxesCollected = 0;
  let powerupsCollected = 0;
  let powerUpScoreBonus = 0;
  let jumpsCount = 0;
  let slidesCount = 0;
  let laneChangesCount = 0;
  let closeDodgesCount = 0;
  let acrobaticCombosCount = 0;
  let jebenaBoostsCollected = 0;
  let noReviveDistance = 0;
  let currentCleanSiniStreak = 0;
  let bestCleanSiniStreak = 0;
  let currentCleanDistance = 0;
  let bestCleanDistance = 0;
  let lastAcrobaticAction: 'jump' | 'slide' | null = null;
  let lastAcrobaticElapsed = -99;
  let powerUpLevels: Record<PowerUpType, number> = {
    buna_magnet: 0,
    jebena_boost: 0,
    teff_shield: 0,
  };
  let upgradeState: PlayerUpgrades = { ...DEFAULT_PLAYER_UPGRADES };
  let powerUpStack = createInitialPowerUpStack();

  let nextSpawnZ = -42; // Safe distance ahead of start!
  let nextRekebotDistanceMeters = getRekebotSpawnIntervalMeters(baseMultiplier);
  let lastSurpriseBoxDistanceMeters = 0;
  let elapsedTime = 0;
  let runElapsedSeconds = 0;
  let runCycle = 0;
  let auntieRunCycle = 0;
  let idleElapsed = 0;
  let currentEmote: IdleEmoteId | null = null;
  let emoteTimer = 0;
  let blushTimer = 0;
  let introTimer = 0;
  let loadingPreview = initialLoadingPreview;
  let wardrobeMode = false;
  let lastWardrobeProjX = Number.NaN;
  let lastWardrobeProjY = Number.NaN;
  let lastWardrobeProjVisible = false;
  let lastWardrobeProjEmittedNull = true;

  function clearWardrobeHeadProjection() {
    if (!lastWardrobeProjEmittedNull) {
      lastWardrobeProjEmittedNull = true;
      lastWardrobeProjX = Number.NaN;
      lastWardrobeProjY = Number.NaN;
      lastWardrobeProjVisible = false;
      callbacks.onWardrobeHeadProjection?.(null);
    }
  }

  function emitWardrobeHeadProjection(force = false) {
    if (!callbacks.onWardrobeHeadProjection) return;
    if (!wardrobeMode || gameState !== 'title' || loadingPreview || !runnerRig.root.visible) {
      clearWardrobeHeadProjection();
      return;
    }
    runnerRig.root.updateMatrixWorld(true);
    _wardrobeHeadWorld
      .set(0, runnerRig.headTopLocalY + 0.09, 0)
      .applyMatrix4(runnerRig.head.matrixWorld);
    _wardrobeHeadProj.copy(_wardrobeHeadWorld).project(camera);
    const visible =
      _wardrobeHeadProj.z > -1 &&
      _wardrobeHeadProj.z < 1 &&
      Number.isFinite(_wardrobeHeadProj.x) &&
      Number.isFinite(_wardrobeHeadProj.y);
    const x = (_wardrobeHeadProj.x * 0.5 + 0.5) * viewportW;
    const y = (-_wardrobeHeadProj.y * 0.5 + 0.5) * viewportH;
    if (
      force ||
      lastWardrobeProjEmittedNull ||
      lastWardrobeProjVisible !== visible ||
      Math.abs(x - lastWardrobeProjX) >= 0.4 ||
      Math.abs(y - lastWardrobeProjY) >= 0.4
    ) {
      lastWardrobeProjEmittedNull = false;
      lastWardrobeProjX = x;
      lastWardrobeProjY = y;
      lastWardrobeProjVisible = visible;
      callbacks.onWardrobeHeadProjection({ x, y, visible });
    }
  }
  let auntiePursuit: AuntiePursuitState = createInitialAuntiePursuit(0);
  const auntieObstacleBuffer: AuntieObstacleSnapshot[] = [];
  let lastWhackBeat = -1;
  let collisionTimer = 0;
  let activeCrashScenario: BajajCrashScenario | null = null;
  let activeCrashSide: -1 | 1 = 1;
  let activeCrashStartY = 0;
  let crashedBajaj: ActiveObstacle | null = null;
  let trauma = 0;
  let hitstopTimer = 0;
  let revivesUsed = 0;
  let rekebotsSpentInRun = 0;
  let invulnerabilityTimer = 0;
  let pendingReviveGrace = false;
  let pendingSaveMeAfterFlog = false;
  let gameOverDragElapsed = 0;
  let gameOverDragDistRemaining = 0;
  let gameOverDragSpeed = 0;
  let gameOverDragCycle = 0;
  let gameOverDragPitchX = -1.16;
  let gameOverEnterElapsed = 0;
  let gameOverDragStartX = 0;
  let gameOverDragCamSide: -1 | 1 = -1;
  let gameOverDoorCloseCueFired = false;
  let lastHudSync = 0;
  let prevX = 0;

  function beginGameOverDrag() {
    powerUpStack = createInitialPowerUpStack();
    pendingSaveMeAfterFlog = false;
    gameOverDragElapsed = 0;
    // Snappy street haul so players visibly watch Auntie drag them all the way into the kitchen
    const dragTotal = Math.max(9, Math.min(16, distanceMeters > 0 ? distanceMeters * 0.25 + 8 : 11));
    gameOverDragDistRemaining = dragTotal;
    gameOverDragSpeed = dragTotal / 1.55;
    gameOverDragCycle = 0;
    gameOverDragPitchX = -1.16;
    gameOverEnterElapsed = 0;
    gameOverDragStartX = physics.x;
    // Lock camera side ONCE at capture start so it never flips mid-haul when crossing lane 0
    gameOverDragCamSide = physics.x >= 0 ? -1 : 1;
    gameOverDoorCloseCueFired = false;
    resetVec3Spring(camPosSpring, camera.position.x, camera.position.y, camera.position.z);
    resetVec3Spring(camLookSpring, _camLook.x, _camLook.y, _camLook.z);
    resetScalarSpring(camFovSpring, camera.fov);
    resetScalarSpring(camRollSpring, 0);
    _camBaseQuat.copy(camera.quaternion);
    kitchenStage.reset();
    kitchenStage.group.visible = true;
    kitchenStage.group.position.z = dragTotal;
    kitchenStage.setDoorAngle(-KITCHEN_DOOR_OPEN_ANGLE_RAD, 1);
    kitchenStage.setLightingFactor(0.45);
  }

  function clearDynamicEntities() {
    for (const o of activeObstacles) releaseObstacleMesh(o);
    activeObstacles.length = 0;
    for (const c of activeCollectibles) releaseCollectibleMesh(c);
    activeCollectibles.length = 0;
    for (const p of particlePool) {
      p.life = 0;
      p.mesh.visible = false;
    }
    for (const ring of glowRingPool) {
      ring.life = 0;
      ring.mesh.visible = false;
    }
  }

  function resetSegmentPositions() {
    for (let i = 0; i < segments.length; i++) {
      segments[i].zStart = 12 - i * SEGMENT_LENGTH;
      segments[i].group.position.z = segments[i].zStart;
    }
    outerGround.position.z = -110;
    skylineGroup.position.z = 0;
  }

  function stepOuterTraffic(dt: number, playerWorldMove: number) {
    trafficSystem?.step(dt, playerWorldMove);
  }

  function spawnNextChunk() {
    const spawnTrackDist = distanceMeters - nextSpawnZ;
    let shouldSpawnRekebot = false;
    if (spawnTrackDist >= nextRekebotDistanceMeters) {
      shouldSpawnRekebot = true;
      const interval = getRekebotSpawnIntervalMeters(baseMultiplier);
      while (nextRekebotDistanceMeters <= spawnTrackDist) {
        nextRekebotDistanceMeters += interval;
      }
    }
    const surpriseInterval = getSurpriseBoxIntervalMeters(upgradeState.surpriseBoxCadenceTier);
    const shouldSpawnSurpriseBox = spawnTrackDist - lastSurpriseBoxDistanceMeters >= surpriseInterval;
    const currentBaseSpeed = getBaseSpeedForDistance(distanceMeters);
    const activePowerUpTypes = getActivePowerUpTypes(powerUpStack);
    const pattern = generateTrackPattern(
      distanceMeters,
      Math.random,
      shouldSpawnRekebot,
      currentBaseSpeed,
      runElapsedSeconds,
      {
        multiplierSiniTier: upgradeState.multiplierSiniTier,
        powerUpAbundanceTier: upgradeState.powerUpAbundanceTier,
        spawnSurpriseBox: shouldSpawnSurpriseBox,
        activePowerUpTypes,
      },
    );
    if (pattern.collectibles.some((c) => c.kind === 'surprise_box')) {
      lastSurpriseBoxDistanceMeters = spawnTrackDist;
    }
    for (const obsSpec of pattern.obstacles) {
      const mesh = acquireObstacleMesh(obsSpec.kind);
      const z = nextSpawnZ + obsSpec.zOffset;
      mesh.position.set(LANE_POSITIONS[obsSpec.lane], 0, z);
      activeObstacles.push({
        mesh,
        lane: obsSpec.lane,
        kind: obsSpec.kind,
        z,
        smashed: false,
        dodgeCounted: false,
      });
    }
    for (const colSpec of pattern.collectibles) {
      if (
        colSpec.kind === 'powerup' &&
        colSpec.powerUpType &&
        hasActivePowerUp(powerUpStack, colSpec.powerUpType)
      ) {
        continue;
      }
      const mesh = acquireCollectibleMesh(
        colSpec.kind,
        colSpec.powerUpType,
        colSpec.siniMultiplier,
      );
      const z = nextSpawnZ + colSpec.zOffset;
      const spawnX = colSpec.x ?? LANE_POSITIONS[colSpec.lane];
      mesh.position.set(spawnX, colSpec.y, z);
      const shadow = mesh.userData.shadow as THREE.Mesh | undefined;
      if (shadow) {
        shadow.position.y = 0.025 - colSpec.y;
      }
      activeCollectibles.push({
        mesh,
        lane: colSpec.lane,
        kind: colSpec.kind,
        powerUpType: colSpec.powerUpType,
        siniMultiplier: colSpec.siniMultiplier,
        baseY: colSpec.y,
        z,
        collected: false,
        phaseOffset: z * 0.65,
        siniState: 'idle',
        magnetElapsed: 0,
        unlatchDirX: 0,
        unlatchDirY: 0.4,
        unlatchDirZ: -0.6,
        trailIdx: -1,
        popElapsed: 0,
        tiltX: 0,
        tiltZ: 0,
      });
    }
    nextSpawnZ -= getObstacleSpacingForSpeed(currentBaseSpeed, distanceMeters, runElapsedSeconds);
  }

  function reconcileAheadPowerUpPickups() {
    const activeTypes = getActivePowerUpTypes(powerUpStack);
    if (activeTypes.length === 0) return;

    for (let i = activeCollectibles.length - 1; i >= 0; i--) {
      const col = activeCollectibles[i];
      if (col.kind !== 'powerup' || col.collected) continue;
      const currentType = col.powerUpType ?? 'buna_magnet';
      const decision = resolvePowerUpReplacement(currentType, activeTypes, Math.random);
      if (decision.action === 'keep') continue;

      if (decision.action === 'clear') {
        col.collected = true;
        releaseCollectibleMesh(col);
        activeCollectibles.splice(i, 1);
        continue;
      }

      const oldX = col.mesh.position.x;
      const oldY = col.mesh.position.y;
      const oldZ = col.z;
      releaseCollectibleMesh(col);
      const swappedMesh = acquireCollectibleMesh('powerup', decision.nextType);
      swappedMesh.position.set(oldX, oldY, oldZ);
      const shadow = swappedMesh.userData.shadow as THREE.Mesh | undefined;
      if (shadow) {
        shadow.position.y = 0.025 - oldY;
      }
      col.mesh = swappedMesh;
      col.powerUpType = decision.nextType;
      col.collected = false;
    }
  }

  function clearSiniEffects() {
    for (const r of glowRingPool) {
      r.life = 0;
      r.mesh.visible = false;
    }
    for (const t of magnetTrailPool) {
      t.active = false;
      t.attached = false;
      t.mesh.visible = false;
    }
    for (const f of hudFlightPool) {
      f.active = false;
      f.mesh.visible = false;
    }
    activeHudFlightCount = 0;
    pendingHudSiniCount = 0;
  }

  function launchSiniHudFlight(
    worldX: number,
    worldY: number,
    worldZ: number,
    initialSpinY: number,
    siniMultiplier: SiniMultiplierValue = 1,
  ) {
    _projVec.set(worldX, worldY, worldZ).project(camera);
    const screenX = THREE.MathUtils.clamp((_projVec.x * 0.5 + 0.5) * viewportW, 24, viewportW - 24);
    const screenY = THREE.MathUtils.clamp((-_projVec.y * 0.5 + 0.5) * viewportH, 24, viewportH - 24);
    const camDist = Math.max(2.6, camera.position.distanceTo(_projVec.set(worldX, worldY, worldZ)));
    const worldToPx =
      viewportH / (2 * camDist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const flightDur = reducedMotion ? 0.06 : SINI_FLIGHT_DURATION;

    let slot = hudFlightPool.find((item) => !item.active);
    if (!slot) {
      // Bank oldest active proxy cleanly if pool is saturated so zero pickups are ever dropped
      slot = hudFlightPool[0];
      const bankAmt = slot.siniMultiplier ?? 1;
      coinsCollected += bankAmt;
      pendingHudSiniCount = Math.max(0, pendingHudSiniCount - bankAmt);
      callbacks.onSiniArrived?.();
    } else {
      activeHudFlightCount += 1;
    }

    slot.active = true;
    slot.elapsed = 0;
    slot.duration = flightDur;
    slot.p0x = screenX;
    slot.p0y = screenY;
    slot.p2x = hudTargetX;
    slot.p2y = hudTargetY;
    slot.startScale = THREE.MathUtils.clamp(worldToPx, 28, 72);
    slot.spinY = initialSpinY;
    slot.siniMultiplier = siniMultiplier;
    applySiniMeshMultiplier(slot.mesh, siniMultiplier);
    slot.mesh.position.set(screenX, viewportH - screenY, 10);
    slot.mesh.scale.setScalar(slot.startScale);
    slot.mesh.rotation.set(0, 0, 0);
    slot.cupRoot.rotation.set(0.28, initialSpinY, 0);
    const baseCupScale = (slot.mesh.userData.baseCupScale as number | undefined) ?? 1.11;
    slot.cupRoot.scale.setScalar(baseCupScale);
    slot.mesh.visible = true;
  }

  function flushPendingSiniFlights() {
    let flushed = 0;
    for (const col of activeCollectibles) {
      if (col.kind === 'sini' && col.siniState === 'popping') {
        col.mesh.visible = false;
        col.collected = true;
        col.siniState = 'idle';
        if (col.trailIdx >= 0) {
          magnetTrailPool[col.trailIdx].attached = false;
          col.trailIdx = -1;
        }
        flushed += col.siniMultiplier ?? 1;
      }
    }
    for (const f of hudFlightPool) {
      if (f.active) {
        f.active = false;
        f.mesh.visible = false;
        flushed += f.siniMultiplier ?? 1;
      }
    }
    activeHudFlightCount = 0;
    const totalToBank = Math.max(flushed, pendingHudSiniCount);
    if (totalToBank > 0) {
      coinsCollected += totalToBank;
      pendingHudSiniCount = 0;
      callbacks.onSiniArrived?.();
      callbacks.onHudUpdate(buildSnapshot());
    }
  }

  function buildSnapshot(): RunStats {
    const distInt = Math.floor(distanceMeters);
    const hasNitro = hasActivePowerUp(powerUpStack, 'jebena_boost');
    const speedState = resolveEffectiveRunSpeed(distanceMeters, hasNitro);
    const speed = speedState.effectiveSpeed;
    return {
      distance: distInt,
      multiplierLevel: baseMultiplier,
      coinsCollected,
      rekebotsCollected,
      surpriseBoxesCollected,
      powerupsCollected,
      powerUpScoreBonus: Math.floor(powerUpScoreBonus + 1e-6),
      score: calculateFinalScore(
        distInt,
        baseMultiplier,
        coinsCollected,
        rekebotsCollected,
        powerUpScoreBonus,
      ),
      jumpsCount,
      slidesCount,
      laneChangesCount,
      closeDodgesCount,
      acrobaticCombosCount,
      jebenaBoostsCollected,
      noReviveDistance: Math.floor(noReviveDistance),
      cleanNoHitSiniStreak: bestCleanSiniStreak,
      cleanNoHitDistance: Math.floor(bestCleanDistance),
      speed,
      activePowerUp: getPrimaryActivePowerUp(powerUpStack),
      activePowerUps: powerUpStack.slots.map((slot) => ({ ...slot })),
      hasShield: hasActivePowerUp(powerUpStack, 'teff_shield'),
      funnyQuip: null,
      revivesUsed,
      rekebotsSpentInRun,
      milestoneTier: speedState.milestoneTier,
    };
  }

  function recordAcrobaticAction(kind: 'jump' | 'slide') {
    if (
      lastAcrobaticAction &&
      lastAcrobaticAction !== kind &&
      runElapsedSeconds - lastAcrobaticElapsed <= 3.5
    ) {
      acrobaticCombosCount += 1;
    }
    lastAcrobaticAction = kind;
    lastAcrobaticElapsed = runElapsedSeconds;
  }

  function breakCleanStreaks() {
    currentCleanSiniStreak = 0;
    currentCleanDistance = 0;
  }

  function recordCleanSiniPickup(amount: number) {
    currentCleanSiniStreak += Math.max(1, amount);
    if (currentCleanSiniStreak > bestCleanSiniStreak) {
      bestCleanSiniStreak = currentCleanSiniStreak;
    }
  }

  function setState(next: GameState) {
    gameState = next;
    if (next !== 'title') {
      clearWardrobeHeadProjection();
    }
    if (next === 'collision') {
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = next;
    }
    callbacks.onStateChange(next);
  }

  function prepareFreshRunState() {
    clearDynamicEntities();
    clearSiniEffects();
    audioManager.resetSiniStreak();
    resetSegmentPositions();
    trafficSystem?.reset();
    physics = createInitialRunnerPhysics();
    prevX = 0;
    runElapsedSeconds = 0;
    distanceMeters = 0;
    lastMilestoneTier = 0;
    coinsCollected = 0;
    rekebotsCollected = 0;
    surpriseBoxesCollected = 0;
    powerupsCollected = 0;
    powerUpScoreBonus = 0;
    jumpsCount = 0;
    slidesCount = 0;
    laneChangesCount = 0;
    closeDodgesCount = 0;
    acrobaticCombosCount = 0;
    jebenaBoostsCollected = 0;
    noReviveDistance = 0;
    currentCleanSiniStreak = 0;
    bestCleanSiniStreak = 0;
    currentCleanDistance = 0;
    bestCleanDistance = 0;
    lastAcrobaticAction = null;
    lastAcrobaticElapsed = -99;
    powerUpStack = createInitialPowerUpStack();
    nextSpawnZ = -26;
    nextRekebotDistanceMeters = getRekebotSpawnIntervalMeters(baseMultiplier);
    lastSurpriseBoxDistanceMeters = 0;
    idleElapsed = 0;
    currentEmote = null;
    emoteTimer = 0;
    blushTimer = 0;
    loadingPreview = false;
    runnerRig.root.visible = true;
    wardrobeMode = false;
    clearWardrobeHeadProjection();
    auntiePursuit = createInitialAuntiePursuit(physics.x);
    lastWhackBeat = -1;
    collisionTimer = 0;
    activeCrashScenario = null;
    activeCrashSide = 1;
    activeCrashStartY = 0;
    crashedBajaj = null;
    trauma = 0;
    hitstopTimer = 0;
    revivesUsed = 0;
    rekebotsSpentInRun = 0;
    invulnerabilityTimer = 0;
    pendingReviveGrace = false;
    pendingSaveMeAfterFlog = false;
    gameOverDragElapsed = 0;
    gameOverDragDistRemaining = 0;
    gameOverDragSpeed = 0;
    gameOverDragCycle = 0;
    gameOverEnterElapsed = 0;
    gameOverDragCamSide = -1;
    gameOverDoorCloseCueFired = false;
    hideReviveShockwave();
    resetSecondaryMotionSprings();
  }

  function startRun() {
    prepareFreshRunState();
    kitchenStage.group.visible = false;
    stolenPouch.visible = false;
    resetLobbyHeistVisuals(true);
    applyLightingBlend(1);
    introTimer = 0.42; // Quick intro celebration animation
    runnerRig.root.position.set(0, 0, 0);
    runnerRig.root.rotation.set(0, Math.PI, 0);
    auntieRig.root.visible = true;
    auntieRig.root.position.set(auntiePursuit.x, 0, auntiePursuit.z);
    resetCutsceneCameraState(
      GAMEPLAY_CAMERA_POS.x,
      GAMEPLAY_CAMERA_POS.y,
      GAMEPLAY_CAMERA_POS.z,
      GAMEPLAY_CAMERA_LOOK.x,
      GAMEPLAY_CAMERA_LOOK.y,
      GAMEPLAY_CAMERA_LOOK.z,
      GAMEPLAY_CAMERA_FOV,
    );

    for (let i = 0; i < 7; i++) {
      spawnNextChunk();
    }

    audioManager.playIntroCelebrate();
    audioManager.playMusic();
    callbacks.onLaunchProgress?.(null);
    setState('playing');
    callbacks.onHudUpdate(buildSnapshot());
  }

  function launchFromLobby() {
    // Strict state machine guard: ignore repeated RUN NOW presses
    if (gameState !== 'title') return;
    prepareFreshRunState();
    kitchenStage.reset();
    kitchenStage.group.visible = true;
    kitchenStage.setJonyaTearProgress(0.85);
    resetLobbyHeistVisuals(true);
    applyLightingBlend(0);
    introTimer = 0;
    stolenPouch.visible = true;
    // Auntie begins centered inside the back-right archway alcove, bursting in cleanly at 0.00s
    auntieRig.root.visible = true;
    auntieRig.root.position.set(KITCHEN_AUNTIE_START_X, KITCHEN_RUNNER_START_Y, KITCHEN_AUNTIE_START_Z);
    runnerRig.root.position.set(KITCHEN_RUNNER_START_X, KITCHEN_RUNNER_START_Y, KITCHEN_RUNNER_START_Z);
    runnerRig.root.rotation.y = KITCHEN_RUNNER_IDLE_YAW;
    runCycle = 0;
    auntieRunCycle = 0;
    launchElapsed = 0;
    launchShoutFired = false;
    launchLatchFired = false;
    launchDoorFired = false;
    launchBeanSpillFired = false;
    launchWhooshFired = false;
    launchDustFired = false;
    launchRecoilTugFired = false;
    launchStepCursor = 0;
    launchAuntieStepCursor = 0;
    prevLaunchScrollOffset = 0;
    prevLaunchRunnerX = KITCHEN_RUNNER_START_X;
    prevLaunchRunnerZ = KITCHEN_RUNNER_START_Z;
    prevLaunchAuntieX = KITCHEN_AUNTIE_START_X;
    prevLaunchAuntieZ = KITCHEN_AUNTIE_START_Z;
    lastLaunchNotifyMs = 0;

    resetCutsceneCameraState(
      camera.position.x,
      camera.position.y,
      camera.position.z,
      _camLook.x,
      _camLook.y,
      _camLook.z,
      camera.fov,
    );
    resetSecondaryMotionSprings();

    const initialSample = evaluateLaunchTimeline(0, {
      isNarrow: camera.aspect < 0.85,
      baseSpeed: BASE_SPEED,
    });
    callbacks.onLaunchProgress?.({
      lobbyUiOpacity: initialSample.lobbyUiOpacity,
      lobbyUiOffsetY: initialSample.lobbyUiOffsetY,
      hudOpacity: initialSample.hudOpacity,
      hudOffsetY: initialSample.hudOffsetY,
      shoutPopVisible: initialSample.shoutPopVisible,
      shoutPopProgress: initialSample.shoutPopProgress,
    });
    setState('launching');
    callbacks.onHudUpdate(buildSnapshot());
  }

  function finishLaunchToPlaying() {
    if (gameState !== 'launching') return;
    kitchenStage.reset();
    kitchenStage.group.visible = false;
    stolenPouch.visible = false;
    applyLightingBlend(1);
    resetSecondaryMotionSprings();

    // Clear runway slightly further ahead on hand-off so no instant unavoidable collision occurs
    resetSegmentPositions();
    nextSpawnZ = -34;
    clearDynamicEntities();
    for (let i = 0; i < 7; i++) {
      spawnNextChunk();
    }

    physics = createInitialRunnerPhysics();
    prevX = 0;
    runElapsedSeconds = 0;
    distanceMeters = 0;
    lastMilestoneTier = 0;
    introTimer = 0;
    runnerRig.root.visible = true;
    runnerRig.root.position.set(0, 0, 0);
    runnerRig.root.rotation.y = Math.PI;

    // Auntie joins behind the runner right as active street gameplay starts
    auntiePursuit = createInitialAuntiePursuit(0);
    auntieRig.root.visible = true;
    auntieRig.root.position.set(auntiePursuit.x, 0, auntiePursuit.z);

    // Snap camera to exact level 0° horizon chase rig
    resetCutsceneCameraState(
      GAMEPLAY_CAMERA_POS.x,
      GAMEPLAY_CAMERA_POS.y,
      GAMEPLAY_CAMERA_POS.z,
      GAMEPLAY_CAMERA_LOOK.x,
      GAMEPLAY_CAMERA_LOOK.y,
      GAMEPLAY_CAMERA_LOOK.z,
      GAMEPLAY_CAMERA_FOV,
    );

    callbacks.onLaunchProgress?.(null);
    audioManager.playMusic();
    setState('playing');
    callbacks.onHudUpdate(buildSnapshot());
  }

  function skipLaunchCutscene() {
    if (gameState !== 'launching') return;
    finishLaunchToPlaying();
  }

  function pauseRun() {
    if (gameState !== 'playing' && gameState !== 'resuming') return;
    audioManager.pauseMusic();
    setState('paused');
  }

  function beginResumeCountdown(): boolean {
    if (gameState !== 'paused') return false;
    setState('resuming');
    callbacks.onHudUpdate(buildSnapshot());
    return true;
  }

  function resumeRun() {
    if (gameState !== 'resuming' && gameState !== 'paused') return;
    physics.jumpBufferTimer = 0;
    physics.slideBufferTimer = 0;
    if (pendingReviveGrace) {
      resetLocomotionState(locomotionState, physics.lane);
      resetScalarSpring(camRollSpring, 0);
    }
    const grace = resolvePostCountdownInvulnerability(pendingReviveGrace);
    invulnerabilityTimer = grace.invulnerabilityTimer;
    pendingReviveGrace = grace.pendingReviveGrace;
    audioManager.playMusic();
    setState('playing');
    callbacks.onHudUpdate(buildSnapshot());
  }

  function reviveRun(rekebotsSpentFromRun = 0): boolean {
    if (gameState !== 'saveme' || !canOfferRevive(revivesUsed)) return false;

    revivesUsed += 1;
    rekebotsSpentInRun += Math.max(0, Math.floor(rekebotsSpentFromRun));

    // Clear all obstacles across all 3 lanes inside the safe shockwave zone (+ crashed Bajaj)
    for (let i = activeObstacles.length - 1; i >= 0; i--) {
      const obs = activeObstacles[i];
      if (obs === crashedBajaj || isObstacleInReviveClearZone(obs.z)) {
        releaseObstacleMesh(obs);
        activeObstacles.splice(i, 1);
      }
    }

    crashedBajaj = null;
    activeCrashScenario = null;
    activeCrashStartY = 0;
    collisionTimer = 0;
    lastWhackBeat = -1;
    pendingSaveMeAfterFlog = false;
    gameOverDragElapsed = 0;
    gameOverDragDistRemaining = 0;
    gameOverDragSpeed = 0;
    gameOverDragCycle = 0;
    gameOverEnterElapsed = 0;
    gameOverDragCamSide = -1;
    gameOverDoorCloseCueFired = false;
    resetScalarSpring(camRollSpring, 0);
    resetScalarSpring(camShakeSpring, 0);
    _camBaseQuat.copy(camera.quaternion);

    // Stand runner cleanly upright in their current lane without resetting distance/score/Sini/power-ups
    physics.isJumping = false;
    physics.y = 0;
    physics.vy = 0;
    physics.jumpElapsed = 0;
    physics.isSliding = false;
    physics.slideTimer = 0;
    physics.fastDropping = false;
    physics.stumbleTimer = 0;
    physics.landRecoveryTimer = 0;
    physics.jumpBufferTimer = 0;
    physics.slideBufferTimer = 0;
    physics.reversingPriorCut = false;
    physics.dodgeDir = 0;
    physics.dodgeSettleTimer = 0;
    resetLocomotionState(locomotionState, physics.lane);
    resetScalarSpring(clothLagXSpring, 0);
    resetScalarSpring(clothLagZSpring, 0);
    resetScalarSpring(hairLagXSpring, 0);
    resetScalarSpring(hairLagZSpring, 0);
    prevX = physics.x;
    runnerRig.root.position.set(physics.x, 0, 0);
    runnerRig.root.rotation.set(0, Math.PI, 0);
    runnerRig.root.visible = true;

    animateRunnerRig(runnerRig, {
      mode: 'run',
      emoteId: null,
      time: elapsedTime,
      runCycle,
      laneVelocity: 0,
      runnerY: 0,
      collisionElapsed: 0,
      introProgress: 0,
      hasShield: hasActivePowerUp(powerUpStack, 'teff_shield'),
      shieldRemaining: powerUpStack.slots.find((s) => s.type === 'teff_shield')?.remaining,
      hasNitro: hasActivePowerUp(powerUpStack, 'jebena_boost'),
    });

    // Reset Auntie back to a safe outpaced distance behind the camera
    resetAuntieAfterRevive(auntiePursuit, physics.x);
    parkAuntieHidden();

    // Hold gameplay frozen during the 3-2-1 countdown; start the 1.8s grace period AFTER countdown ends
    invulnerabilityTimer = 0;
    pendingReviveGrace = true;
    hitstopTimer = 0;
    trauma = 0.78;
    triggerReviveShockwave(physics.x, 0);
    audioManager.playReviveShockwave();
    audioManager.pauseMusic();
    setState('resuming');
    callbacks.onHudUpdate(buildSnapshot());
    return true;
  }

  function finalizeRunFromSaveMe() {
    if (gameState !== 'saveme') return;
    flushPendingSiniFlights();
    const finalSnap = buildSnapshot();
    beginGameOverDrag();
    setState('gameover');
    callbacks.onRunEnded(finalSnap);
  }

  function returnToTitle() {
    clearDynamicEntities();
    clearSiniEffects();
    audioManager.resetSiniStreak();
    resetSegmentPositions();
    trafficSystem?.reset();
    physics = createInitialRunnerPhysics();
    prevX = 0;
    runElapsedSeconds = 0;
    distanceMeters = 0;
    lastMilestoneTier = 0;
    coinsCollected = 0;
    rekebotsCollected = 0;
    surpriseBoxesCollected = 0;
    powerupsCollected = 0;
    powerUpScoreBonus = 0;
    jumpsCount = 0;
    slidesCount = 0;
    laneChangesCount = 0;
    closeDodgesCount = 0;
    acrobaticCombosCount = 0;
    jebenaBoostsCollected = 0;
    noReviveDistance = 0;
    currentCleanSiniStreak = 0;
    bestCleanSiniStreak = 0;
    currentCleanDistance = 0;
    bestCleanDistance = 0;
    lastAcrobaticAction = null;
    lastAcrobaticElapsed = -99;
    powerUpStack = createInitialPowerUpStack();
    nextRekebotDistanceMeters = getRekebotSpawnIntervalMeters(baseMultiplier);
    lastSurpriseBoxDistanceMeters = 0;
    idleElapsed = 0;
    currentEmote = null;
    emoteTimer = 0;
    blushTimer = 0;
    introTimer = 0;
    loadingPreview = false;
    runnerRig.root.visible = true;
    runnerRig.root.position.set(KITCHEN_RUNNER_START_X, KITCHEN_RUNNER_START_Y, KITCHEN_RUNNER_START_Z);
    runnerRig.root.rotation.set(0, KITCHEN_RUNNER_IDLE_YAW, 0);
    parkAuntieHidden();
    lobbyBgFrameAccum = 0;
    lobbyBgDtAccum = 0;
    pointerDownPos = null;
    setCanvasCursor('');
    activeCrashScenario = null;
    activeCrashSide = 1;
    activeCrashStartY = 0;
    crashedBajaj = null;
    collisionTimer = 0;
    revivesUsed = 0;
    rekebotsSpentInRun = 0;
    invulnerabilityTimer = 0;
    pendingReviveGrace = false;
    pendingSaveMeAfterFlog = false;
    gameOverDragElapsed = 0;
    gameOverDragDistRemaining = 0;
    gameOverDragSpeed = 0;
    gameOverDragCycle = 0;
    gameOverEnterElapsed = 0;
    gameOverDoorCloseCueFired = false;
    hideReviveShockwave();
    kitchenStage.reset();
    kitchenStage.group.visible = true;
    stolenPouch.visible = false;
    resetLobbyHeistVisuals(true);
    applyLightingBlend(0);
    launchElapsed = 0;
    launchShoutFired = false;
    launchLatchFired = false;
    launchDoorFired = false;
    launchBeanSpillFired = false;
    launchWhooshFired = false;
    launchDustFired = false;
    launchRecoilTugFired = false;
    launchStepCursor = 0;
    launchAuntieStepCursor = 0;
    prevLaunchScrollOffset = 0;
    prevLaunchRunnerX = KITCHEN_RUNNER_START_X;
    prevLaunchRunnerZ = KITCHEN_RUNNER_START_Z;
    prevLaunchAuntieX = KITCHEN_AUNTIE_START_X;
    prevLaunchAuntieZ = KITCHEN_AUNTIE_START_Z;
    resetSecondaryMotionSprings();
    const lobbyCam = getKitchenLobbyCamera(camera.aspect < 0.85);
    resetCutsceneCameraState(
      lobbyCam.pos.x,
      lobbyCam.pos.y,
      lobbyCam.pos.z,
      lobbyCam.look.x,
      lobbyCam.look.y,
      lobbyCam.look.z,
      KITCHEN_LOBBY_FOV,
    );
    callbacks.onLaunchProgress?.(null);
    audioManager.pauseMusic();
    setState('title');
    callbacks.onHudUpdate(buildSnapshot());
  }

  function setLoadingPreview(active: boolean) {
    loadingPreview = active;
    if (gameState === 'title') {
      runnerRig.root.visible = !active;
      kitchenStage.group.visible = !active;
      applyLightingBlend(active ? 1 : 0);
      if (!active) {
        idleElapsed = 0;
        currentEmote = null;
        emoteTimer = 0;
      }
    }
  }

  function setRunnerCharacter(id: RunnerId, celebrate = true, outfitId: RunnerOutfitId = 'default') {
    if (currentRunnerId === id && currentOutfitId === outfitId) return;
    currentRunnerId = id;
    currentOutfitId = outfitId;
    blushTimer = 0;
    const prevRig = runnerRig;
    const prevPos = prevRig.root.position.clone();
    const prevPouchVisible = stolenPouch.visible;
    // Detach shared stolenPouch BEFORE disposing the superseded runner rig
    if (stolenPouch.parent) {
      stolenPouch.parent.remove(stolenPouch);
    }
    scene.remove(prevRig.root);
    disposeRigSubtree(prevRig.root);
    const char = RUNNER_CHARACTERS.find((c) => c.id === id) ?? RUNNER_CHARACTERS[0];
    runnerRig = createRunnerRig(char, textures, outfitId);
    runnerRig.root.position.copy(prevPos);
    runnerRig.root.rotation.set(0, KITCHEN_RUNNER_IDLE_YAW, 0);
    attachStolenPouch(runnerRig);
    stolenPouch.visible = prevPouchVisible;
    scene.add(runnerRig.root);
    if (celebrate && !wardrobeMode) {
      introTimer = 0.48; // Celebrate when switching character on lobby!
      audioManager.playIntroCelebrate();
    } else {
      introTimer = 0;
    }
  }

  function setWardrobePreview(active: boolean, id?: RunnerId, outfitId?: RunnerOutfitId) {
    wardrobeMode = active;
    parkAuntieHidden();
    blushTimer = 0;
    resetLobbyHeistVisuals(true);
    const targetId = id ?? currentRunnerId;
    const targetOutfit = outfitId ?? (targetId !== currentRunnerId ? 'default' : currentOutfitId);
    const runnerChanged = targetId !== currentRunnerId;
    const outfitChanged = targetOutfit !== currentOutfitId;

      if (active) {
      introTimer = 0;
      if (runnerChanged || outfitChanged) {
        setRunnerCharacter(targetId, false, targetOutfit);
        if (runnerChanged) {
          // Perform a front-facing emote right after swiping to a new runner
          currentEmote = pickNextIdleEmote(currentEmote);
          emoteTimer = 2.4;
          idleElapsed = 2.8;
          audioManager.playEmoteCue();
        }
      } else {
        currentEmote = null;
        emoteTimer = 0;
        idleElapsed = 1.6;
      }
      camera.updateMatrixWorld(true);
      emitWardrobeHeadProjection(true);
    } else {
      if (runnerChanged || outfitChanged) {
        setRunnerCharacter(targetId, false, targetOutfit);
      }
      idleElapsed = 0;
      currentEmote = null;
      emoteTimer = 0;
      clearWardrobeHeadProjection();
    }
  }

  function triggerFlirtReaction() {
    if (gameState !== 'title') return;
    introTimer = 0;
    blushTimer = 3.8;
    currentEmote = pickNextFlirtyEmote(currentEmote);
    emoteTimer = 3.2;
    idleElapsed = wardrobeMode ? 2.8 : IDLE_EMOTE_THRESHOLD_SEC;
    if (!wardrobeMode) {
      kitchenStage.tugHeroJonya(-1.8);
      pouchBounceSpring.velocity += 2.8;
    }
    emitParticles(runnerRig.root.position.x, 2.02, runnerRig.root.position.z - 0.05, 0xf43f5e, 10);
    audioManager.playEmoteCue();
  }

  function setBaseMultiplier(mult: number) {
    baseMultiplier = Math.max(1, Math.floor(mult));
    if (gameState === 'title') {
      nextRekebotDistanceMeters = getRekebotSpawnIntervalMeters(baseMultiplier);
    }
    callbacks.onHudUpdate(buildSnapshot());
  }

  function setPowerUpLevels(levels: Record<PowerUpType, number>) {
    powerUpLevels = {
      buna_magnet: Math.max(0, Math.floor(levels?.buna_magnet ?? 0)),
      jebena_boost: Math.max(0, Math.floor(levels?.jebena_boost ?? 0)),
      teff_shield: Math.max(0, Math.floor(levels?.teff_shield ?? 0)),
    };
  }

  function setUpgrades(upgrades: PlayerUpgrades) {
    upgradeState = {
      multiplierSiniTier: Math.max(0, Math.min(5, Math.floor(upgrades?.multiplierSiniTier ?? 0))),
      surpriseBoxCadenceTier: Math.max(
        0,
        Math.min(5, Math.floor(upgrades?.surpriseBoxCadenceTier ?? 0)),
      ),
      powerUpAbundanceTier: Math.max(
        0,
        Math.min(5, Math.floor(upgrades?.powerUpAbundanceTier ?? 0)),
      ),
    };
  }

  function setHudSiniTarget(x: number, y: number) {
    if (Number.isFinite(x) && Number.isFinite(y) && x > 0 && y > 0) {
      hudTargetX = x;
      hudTargetY = y;
    }
  }

  function inputMoveLeft() {
    if (gameState !== 'playing') return;
    if (shiftLane(physics, -1)) {
      laneChangesCount += 1;
      queueAuntieMirroredAction(auntiePursuit, 'lane_left', elapsedTime);
      audioManager.playLaneSwitch(-1);
    }
  }

  function inputMoveRight() {
    if (gameState !== 'playing') return;
    if (shiftLane(physics, 1)) {
      laneChangesCount += 1;
      queueAuntieMirroredAction(auntiePursuit, 'lane_right', elapsedTime);
      audioManager.playLaneSwitch(1);
    }
  }

  function inputJump() {
    if (gameState !== 'playing') return;
    if (triggerJump(physics)) {
      queueAuntieMirroredAction(auntiePursuit, 'jump', elapsedTime);
      jumpsCount += 1;
      recordAcrobaticAction('jump');
      audioManager.playJump();
      emitParticles(physics.x, 0.1, 0, 0xe7dcc8, 5);
    }
  }

  function inputSlide() {
    if (gameState !== 'playing') return;
    locomotionState.downChainCount =
      locomotionState.downChainCooldown > 0 ? locomotionState.downChainCount + 1 : 1;
    locomotionState.downChainCooldown = LOCOMOTION_ROLL_CHAIN_WINDOW_SEC;
    if (triggerSlide(physics)) {
      queueAuntieMirroredAction(auntiePursuit, 'slide', elapsedTime);
      slidesCount += 1;
      recordAcrobaticAction('slide');
      audioManager.playSlide();
      emitFootDust(physics.x, 0.08, 1, 0.85);
      emitFootDust(physics.x, 0.08, -1, 0.85);
    } else if (physics.fastDropping) {
      locomotionState.wasFastFalling = true;
      queueAuntieMirroredAction(auntiePursuit, 'slide', elapsedTime);
    }
  }

  function inputDoubleTap() {
    if (gameState !== 'playing') return;
    // Secondary mobile touch action: quick celebratory hop-spin / shield pulse if not mid-jump
    if (!physics.isJumping) {
      triggerJump(physics);
      queueAuntieMirroredAction(auntiePursuit, 'jump', elapsedTime);
      jumpsCount += 1;
      recordAcrobaticAction('jump');
      audioManager.playJump();
      emitParticles(physics.x, 0.2, 0, 0xfacc15, 6);
    }
  }

  // Pre-warm shaders on hardware GPUs
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let frameId = 0;
  let disposed = false;
  let lastTimestamp = performance.now();

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick(now: number) {
    if (disposed) return;

    const rawDt = (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    elapsedTime += dt;

    const isVisibleTab = typeof document === 'undefined' || document.visibilityState === 'visible';
    const isGovernorActive = (gameState === 'playing' || gameState === 'launching') && !loadingPreview && isVisibleTab;

    // One-time post-warmup frame-time calibration for Auto mode (ignores shader-compile spikes & pauses)
    if (!startupProbeDone && isVisibleTab && rawDt > 0.002 && rawDt < 0.18) {
      if (startupProbeWarmup < 24) {
        startupProbeWarmup += 1;
      } else {
        startupProbeFrames += 1;
        startupProbeMsSum += rawDt * 1000;
        if (startupProbeFrames >= 24) {
          startupProbeDone = true;
          const avgInitMs = startupProbeMsSum / startupProbeFrames;
          if (avgInitMs >= 26 && graphicsPreference === 'auto') {
            const calibrated = classifyDevicePerformance({
              isSoftwareGl,
              rendererString: detectedRendererStr,
              maxTextureSize,
              hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
              deviceMemoryGb:
                typeof navigator !== 'undefined'
                  ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
                  : undefined,
              viewportWidth: viewportW,
              viewportHeight: viewportH,
              initialFrameTimeMs: avgInitMs,
            });
            if (calibrated.tier !== perfProfile.tier) {
              const tierOrder = { software: 0, low: 1, mid: 2, high: 3 } as const;
              if (tierOrder[calibrated.tier] < tierOrder[perfProfile.tier]) {
                applyQualityProfile(calibrated);
              }
            }
          }
        }
      }
    }

    const wd = fpsWatchdog.recordFrame(rawDt, isGovernorActive);
    if (wd.changed) {
      renderer.setPixelRatio(wd.pixelRatio);
      liveParticleScale = wd.particleScale;
      if (wd.trafficDrawDistance !== liveTrafficDrawDist) {
        liveTrafficDrawDist = wd.trafficDrawDistance;
        trafficSystem?.setQualitySettings({
          densityRatio: perfProfile.trafficDensityRatio,
          drawDistance: liveTrafficDrawDist,
          headlightPoolsEnabled: perfProfile.trafficHeadlightPoolEnabled && wd.qualityStep < 2,
          shadowOpacity: perfProfile.contactShadowOpacity,
        });
      }
      if (renderer.shadowMap.enabled !== wd.shadowsEnabled) {
        renderer.shadowMap.enabled = wd.shadowsEnabled;
        sunLight.castShadow = wd.shadowsEnabled;
      }
    }

    // Subtle spatial drift (Section 10.1)
    audioManager.tickSpatialDrift(dt);

    const isFrozen = shouldFreezeSimulationForState(gameState);
    const animateReviveEffects = shouldAnimateReviveEffectsForState(gameState);

    // Update particles & revive shockwave VFX (particles/shockwave stay active during 'resuming' countdown)
    if (animateReviveEffects) {
      for (const p of particlePool) {
        if (!p.mesh.visible) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.isDust) {
          p.vy -= 2.2 * dt;
          const r = Math.max(0.08, p.life / p.maxLife);
          p.mesh.scale.set(0.58 * r, 0.32 * r, 0.58 * r);
        } else {
          p.vy -= 14 * dt;
          p.mesh.scale.setScalar(Math.max(0.1, p.life / p.maxLife));
        }
      }

      if (trauma > 0) {
        trauma = Math.max(0, trauma - dt * 1.9);
      }

      if (shockwaveLife > 0) {
        shockwaveLife = Math.max(0, shockwaveLife - dt);
        const p = 1 - shockwaveLife / SHOCKWAVE_DURATION;
        const easeOut = 1 - Math.pow(1 - p, 3);
        shockwaveRingMesh.scale.setScalar(0.6 + easeOut * 18.0);
        shockwaveRingMat.opacity = 0.95 * Math.pow(1 - p, 1.4);

        const domeP = Math.min(1, p / 0.72);
        const domeEase = 1 - Math.pow(1 - domeP, 3);
        shockwaveDomeMesh.scale.setScalar(0.45 + domeEase * 7.8);
        shockwaveDomeMat.opacity = 0.5 * (1 - domeP * domeP);
        if (domeP >= 1) shockwaveDomeMesh.visible = false;

        if (shockwaveLife <= 0) {
          hideReviveShockwave();
        }
      }
    }

    // Advance additive contact rings, magnet ribbon trails, and HUD Bezier flights (frozen when paused / Save Me!)
    if (!isFrozen) {
      for (const ring of glowRingPool) {
        if (ring.life <= 0) continue;
        ring.life -= dt;
        if (ring.life <= 0) {
          ring.mesh.visible = false;
          continue;
        }
        const t = 1 - ring.life / ring.maxLife;
        ring.mesh.quaternion.copy(camera.quaternion);
        ring.mesh.scale.setScalar(0.65 + t * 1.55);
        ring.material.opacity = 0.92 * (1 - t * t);
      }

      for (const trail of magnetTrailPool) {
        if (!trail.active) continue;
        if (!trail.attached) {
          trail.fadeLife -= dt;
          if (trail.fadeLife <= 0) {
            trail.active = false;
            trail.mesh.visible = false;
            continue;
          }
          trail.material.opacity = 0.72 * (trail.fadeLife / trail.maxFadeLife);
        }
        updateMagnetTrailGeometry(trail);
      }

      let arrivedCount = 0;
      for (const flight of hudFlightPool) {
        if (!flight.active) continue;
        flight.elapsed += dt;
        const progress = Math.min(1, flight.elapsed / flight.duration);
        const pt = evaluateSiniFlightBezier(
          flight.p0x,
          flight.p0y,
          flight.p2x,
          flight.p2y,
          progress,
          1,
          viewportW,
          viewportH,
        );
        flight.spinY += dt * Math.PI * 5.2; // Rapid Y-axis spin during transit (~936 deg/s)
        flight.mesh.position.set(pt.x, viewportH - pt.y, 12);
        flight.mesh.scale.setScalar(flight.startScale * pt.scale);
        flight.mesh.rotation.z = pt.tiltZ;
        flight.cupRoot.rotation.y = flight.spinY;

        if (progress >= 1) {
          flight.active = false;
          flight.mesh.visible = false;
          activeHudFlightCount = Math.max(0, activeHudFlightCount - 1);
          arrivedCount += flight.siniMultiplier ?? 1;
        }
      }
      if (arrivedCount > 0) {
        coinsCollected += arrivedCount;
        pendingHudSiniCount = Math.max(0, pendingHudSiniCount - arrivedCount);
        callbacks.onSiniArrived?.();
        callbacks.onHudUpdate(buildSnapshot());
      }
    }

    if (gameState === 'title') {
      parkAuntieHidden();

      if (loadingPreview) {
        // Loading Screen Boulevard Glide: open center street, slow forward motion, moving outer traffic
        kitchenStage.group.visible = false;
        runnerRig.root.visible = false;
        applyLightingBlend(1);
        const glideDist = 4.6 * dt;
        for (const seg of segments) {
          seg.zStart += glideDist;
          if (seg.zStart > SEGMENT_LENGTH + 14) {
            let minZ = Infinity;
            for (const s of segments) if (s.zStart < minZ) minZ = s.zStart;
            seg.zStart = minZ - SEGMENT_LENGTH;
          }
          seg.group.position.z = seg.zStart;
        }
        stepOuterTraffic(dt, glideDist);

        _camTargetPos.set(
          Math.sin(elapsedTime * 0.28) * 0.36,
          2.55 + Math.sin(elapsedTime * 0.42) * 0.08,
          6.2,
        );
        _camTargetLook.set(Math.sin(elapsedTime * 0.22) * 0.25, 1.95, -14);
        camera.position.lerp(_camTargetPos, 1 - Math.exp(-3.0 * dt));
        _camLook.lerp(_camTargetLook, 1 - Math.exp(-3.0 * dt));
        camera.lookAt(_camLook);
        clearWardrobeHeadProjection();
      } else {
        kitchenStage.group.visible = true;
        kitchenStage.update(dt, elapsedTime);
        applyLightingBlend(0);
        runnerRig.root.visible = true;
        stolenPouch.visible = false;
        if (blushTimer > 0) {
          blushTimer = Math.max(0, blushTimer - dt);
        }
        const blushAmount = Math.min(1, blushTimer / 0.45);

        // Idle bean-stealing heist loop (or startled blush emote on tap, then resumes stealing!)
        if (introTimer > 0) {
          introTimer = Math.max(0, introTimer - dt);
          animateRunnerRig(runnerRig, {
            mode: 'intro',
            emoteId: null,
            time: elapsedTime,
            runCycle: 0,
            laneVelocity: 0,
            runnerY: 0,
            collisionElapsed: 0,
            introProgress: 1 - introTimer / 0.48,
            blushAmount,
            hasShield: false,
            hasNitro: false,
          });
        } else {
          if (emoteTimer > 0) {
            emoteTimer = Math.max(0, emoteTimer - dt);
            if (emoteTimer <= 0) {
              currentEmote = null;
            }
          } else if (wardrobeMode) {
            idleElapsed += dt;
            if (idleElapsed >= 2.8) {
              currentEmote = pickNextIdleEmote(currentEmote);
              emoteTimer = 2.8;
              idleElapsed = 0.4;
              audioManager.playEmoteCue();
            }
          }

          const activeLobbySteal = !currentEmote && !wardrobeMode;
          const heistEvents = activeLobbySteal ? advanceLobbyHeistState(lobbyHeist, dt) : null;

          animateRunnerRig(runnerRig, {
            mode: currentEmote ? 'emote' : 'idle',
            emoteId: currentEmote,
            time: elapsedTime,
            runCycle: 0,
            laneVelocity: 0,
            runnerY: 0,
            collisionElapsed: 0,
            introProgress: 0,
            blushAmount,
            fearAmount: !wardrobeMode && blushTimer > 3.1 ? (blushTimer - 3.1) / 0.7 : 0,
            smirkAmount: heistEvents ? heistEvents.smirkAmount : 0,
            hasShield: false,
            hasNitro: false,
          });

          if (activeLobbySteal && heistEvents) {
            runnerRig.root.position.set(
              KITCHEN_RUNNER_START_X,
              KITCHEN_RUNNER_START_Y,
              KITCHEN_RUNNER_START_Z,
            );

            // Drive burlap tear flap parting & elastic sack recoil (ZERO floor spillage)
            kitchenStage.setTearFlapOpen(heistEvents.tearFlapOpen);
            if (heistEvents.tugFired) {
              kitchenStage.tugHeroJonya(2.4);
              heistTearLevel = Math.min(1, heistTearLevel + 0.035);
              kitchenStage.setJonyaTearProgress(heistTearLevel);
            }

            // Contact-locked 2-bone IK stealing pose with planted feet & palm-attached bean cluster.
            // Always run every frame after animateRunnerRig so low-tier devices never flicker back to upright idle.
            kitchenStage.getTearAnchorWorldPos(_pouchWorldPos);
            applyLobbyHeistPose(runnerRig, lobbyHeist, heistEvents, _pouchWorldPos, elapsedTime);
          } else if (!currentEmote) {
            runnerRig.palmBeanCluster.visible = false;
            runnerRig.pocketBulge.scale.set(0.01, 0.01, 0.01);
            runnerRig.pocketSlitMesh.visible = false;
            kitchenStage.setTearFlapOpen(0);
            runnerRig.root.rotation.y = KITCHEN_RUNNER_IDLE_YAW;
            runnerRig.hips.position.x = 0;
            runnerRig.hips.position.z = 0;
          } else {
            runnerRig.palmBeanCluster.visible = false;
            runnerRig.pocketBulge.scale.set(0.01, 0.01, 0.01);
            runnerRig.pocketSlitMesh.visible = false;
            kitchenStage.setTearFlapOpen(0);
            runnerRig.hips.position.x = 0;
            runnerRig.hips.position.z = 0;
          }
        }

        // Keep outer Addis traffic moving smoothly so the distant street stays alive (throttled on low tier)
        lobbyBgFrameAccum += 1;
        lobbyBgDtAccum += dt;
        if (lobbyBgFrameAccum >= perfProfile.backgroundUpdateInterval) {
          let remDt = Math.min(0.1, lobbyBgDtAccum);
          while (remDt > 0.0001) {
            const stepDt = Math.min(0.05, remDt);
            stepOuterTraffic(stepDt, 0);
            remDt -= stepDt;
          }
          lobbyBgFrameAccum = 0;
          lobbyBgDtAccum = 0;
        }

        runnerRig.root.position.set(
          KITCHEN_RUNNER_START_X,
          KITCHEN_RUNNER_START_Y,
          KITCHEN_RUNNER_START_Z,
        );
        if (wardrobeMode) {
          // Dedicated full-body character showcase framing inside the "Me" menu
          const sway = Math.sin(elapsedTime * 0.6) * 0.28;
          _camTargetPos.set(KITCHEN_RUNNER_START_X + sway, 1.58, 4.78);
          _camTargetLook.set(KITCHEN_RUNNER_START_X, 0.96, 0.1);
        } else {
          // Warm Addis kitchen lobby framing showing left glowing door seam, clear floor lane & runner
          const lobbyCam = getKitchenLobbyCamera(camera.aspect < 0.85);
          const sway = Math.sin(elapsedTime * 0.38) * (camera.aspect < 0.85 ? 0.05 : 0.09);
          _camTargetPos.set(lobbyCam.pos.x + sway, lobbyCam.pos.y, lobbyCam.pos.z);
          _camTargetLook.set(lobbyCam.look.x, lobbyCam.look.y, lobbyCam.look.z);
        }
        const targetLobbyFov = wardrobeMode ? GAMEPLAY_CAMERA_FOV : KITCHEN_LOBBY_FOV;
        if (Math.abs(targetLobbyFov - camera.fov) > 0.02) {
          camera.fov += (targetLobbyFov - camera.fov) * (1 - Math.exp(-5.0 * dt));
          if (Math.abs(targetLobbyFov - camera.fov) <= 0.02) camera.fov = targetLobbyFov;
          camera.updateProjectionMatrix();
          prevCameraFov = camera.fov;
        }
        camera.position.lerp(_camTargetPos, 1 - Math.exp(-3.5 * dt));
        _camLook.lerp(_camTargetLook, 1 - Math.exp(-3.5 * dt));
        camera.lookAt(_camLook);
        resetVec3Spring(camPosSpring, camera.position.x, camera.position.y, camera.position.z);
        resetVec3Spring(camLookSpring, _camLook.x, _camLook.y, _camLook.z);
        resetScalarSpring(camFovSpring, camera.fov);
        if (wardrobeMode) {
          camera.updateMatrixWorld(true);
          emitWardrobeHeadProjection();
        } else {
          clearWardrobeHeadProjection();
        }
      }
    } else if (gameState === 'launching') {
      launchElapsed += dt;

      // Fire synchronized 2.0s heist-chase audio & physical impulses strictly once per launch
      if (!launchRecoilTugFired && launchElapsed >= 0.04) {
        launchRecoilTugFired = true;
        kitchenStage.tugHeroJonya(4.8);
      }
      if (!launchShoutFired && launchElapsed >= LAUNCH_AUDIO_CUE_TIMES.auntieShout) {
        launchShoutFired = true;
        audioManager.playAuntieShout();
      }
      if (!launchLatchFired && launchElapsed >= LAUNCH_AUDIO_CUE_TIMES.latchCreak) {
        launchLatchFired = true;
        audioManager.playDoorLatchCreak();
      }
      if (!launchDoorFired && launchElapsed >= LAUNCH_AUDIO_CUE_TIMES.doorBurst) {
        launchDoorFired = true;
        kitchenStage.impulseDoorOpen(13.8);
        camShakeSpring.velocity += 2.6; // subtle camera impact micro-shake on door burst
        audioManager.playDoorBurstThud();
        audioManager.playStreetAmbienceSwell();
      }
      if (!launchBeanSpillFired && launchElapsed >= LAUNCH_AUDIO_CUE_TIMES.beanSpill) {
        launchBeanSpillFired = true;
        kitchenStage.emitBeanSpill();
        audioManager.playBeanSpill();
      }
      if (!launchWhooshFired && launchElapsed >= LAUNCH_AUDIO_CUE_TIMES.cameraWhoosh) {
        launchWhooshFired = true;
        audioManager.playCameraWhoosh();
      }

      // Advance door hinge physics & heist props BEFORE sampling cleared character paths
      kitchenStage.group.visible = true;
      kitchenStage.update(dt, elapsedTime);

      const sample = evaluateLaunchTimeline(launchElapsed, {
        isNarrow: camera.aspect < 0.85,
        baseSpeed: BASE_SPEED,
        doorAngleRad: kitchenStage.doorPhysics.angleRad,
      });

      while (
        launchStepCursor < LAUNCH_STEP_MARKS_SEC.length &&
        launchElapsed >= LAUNCH_STEP_MARKS_SEC[launchStepCursor]
      ) {
        const mark = LAUNCH_STEP_MARKS_SEC[launchStepCursor];
        const side: -1 | 1 = launchStepCursor % 2 === 0 ? -1 : 1;
        if (mark < 0.78) {
          audioManager.playTileFootstep(side);
        } else {
          audioManager.playAsphaltFootstep(side);
        }
        if (mark >= 0.78 && mark <= 1.42) {
          kitchenStage.emitGardenFootDust(sample.runnerPos.x, sample.runnerPos.z);
        }
        launchStepCursor += 1;
      }
      while (
        launchAuntieStepCursor < LAUNCH_AUNTIE_STEP_MARKS_SEC.length &&
        launchElapsed >= LAUNCH_AUNTIE_STEP_MARKS_SEC[launchAuntieStepCursor]
      ) {
        const side: -1 | 1 = launchAuntieStepCursor % 2 === 0 ? -1 : 1;
        audioManager.playAuntieHeavyStep(side);
        launchAuntieStepCursor += 1;
      }

      // Threshold dust/steam puff, floor sheen, & warm-kitchen -> night-street lighting cross-fade
      if (!launchDustFired && sample.doorBurstActive) {
        launchDustFired = true;
        kitchenStage.emitDoorBurst();
      }
      kitchenStage.setMotionSheen(sample.runnerPos.x, sample.runnerPos.z, sample.runnerSpeed);
      applyLightingBlend(sample.lightingBlend);
      kitchenStage.setGardenLightFactor(1.0 + Math.sin(sample.lightingBlend * Math.PI) * 0.25);

      // Scroll world segments & kitchen backward smoothly as runner curves onto the main road
      const deltaScroll = sample.streetScrollOffset - prevLaunchScrollOffset;
      prevLaunchScrollOffset = sample.streetScrollOffset;
      if (deltaScroll > 0) {
        for (const seg of segments) {
          seg.zStart += deltaScroll;
          if (seg.zStart > SEGMENT_LENGTH + 14) {
            let minZ = Infinity;
            for (const s of segments) if (s.zStart < minZ) minZ = s.zStart;
            seg.zStart = minZ - SEGMENT_LENGTH;
          }
          seg.group.position.z = seg.zStart;
        }
        kitchenStage.group.position.z = sample.streetScrollOffset;
      }
      stepOuterTraffic(dt, deltaScroll);

      // Displacement-locked stride coupling -> zero foot-sliding across pivot, tile & garden
      const rDx = sample.runnerPos.x - prevLaunchRunnerX;
      const rDz = sample.runnerPos.z - prevLaunchRunnerZ;
      prevLaunchRunnerX = sample.runnerPos.x;
      prevLaunchRunnerZ = sample.runnerPos.z;
      const runnerDisp = Math.hypot(rDx, rDz) + Math.max(0, deltaScroll);
      if (sample.runnerRunBlend > 0.08 && runnerDisp > 0.0005) {
        runCycle += (runnerDisp / RUNNER_FULL_STRIDE_METERS) * Math.PI * 2;
      }

      const aDx = sample.auntiePos.x - prevLaunchAuntieX;
      const aDz = sample.auntiePos.z - prevLaunchAuntieZ;
      prevLaunchAuntieX = sample.auntiePos.x;
      prevLaunchAuntieZ = sample.auntiePos.z;
      const auntieDisp = Math.hypot(aDx, aDz) + Math.max(0, deltaScroll * 0.5);
      if (auntieDisp > 0.0005) {
        auntieRunCycle += (auntieDisp / AUNTIE_FULL_STRIDE_METERS) * Math.PI * 2;
      }

      // Secondary spring motion on cloth, hair, bean pouch & Auntie's wooden mamaseya
      const speedRatio = Math.min(1.4, sample.runnerSpeed / BASE_SPEED);
      const clothLagX = stepScalarSpring(clothLagXSpring, speedRatio * 0.24, 15.0, 0.58, dt);
      const clothLagZ = stepScalarSpring(clothLagZSpring, -sample.runnerCentrifugalBank * 0.9, 16.0, 0.58, dt);
      const hairLagX = stepScalarSpring(hairLagXSpring, speedRatio * 0.16, 17.5, 0.54, dt);
      const pouchSwayX = stepScalarSpring(
        pouchSwayXSpring,
        -sample.runnerForwardLean * 0.7 - speedRatio * 0.28,
        14.5,
        0.52,
        dt,
      );
      const pouchSwayZ = stepScalarSpring(
        pouchSwayZSpring,
        -sample.runnerCentrifugalBank * 1.1,
        14.5,
        0.52,
        dt,
      );
      const pouchBounce = stepScalarSpring(
        pouchBounceSpring,
        Math.sin(runCycle * 2) * 0.03 * sample.runnerRunBlend,
        18.0,
        0.55,
        dt,
      );
      const mamaseyaPitch = stepScalarSpring(
        mamaseyaPitchSpring,
        -sample.auntieLungeLean * 0.65 + sample.auntieMamaseyaRaise * 0.14,
        15.0,
        0.48,
        dt,
      );
      const mamaseyaRoll = stepScalarSpring(
        mamaseyaRollSpring,
        sample.runnerCentrifugalBank * 0.45,
        15.0,
        0.52,
        dt,
      );

      stolenPouch.visible = sample.runnerCarryingPouch;
      stolenPouch.rotation.set(pouchSwayX, 0, pouchSwayZ);
      stolenPouch.position.y = -0.02 + pouchBounce;

      runnerRig.root.visible = true;
      runnerRig.root.position.set(sample.runnerPos.x, sample.runnerPos.y, sample.runnerPos.z);

      animateRunnerRig(runnerRig, {
        mode: sample.runnerRunBlend > 0.08 ? 'run' : 'idle',
        emoteId: null,
        time: elapsedTime,
        runCycle,
        laneVelocity: 0,
        runnerY: sample.runnerPos.y,
        collisionElapsed: 0,
        introProgress: 0,
        fearAmount: sample.runnerFearAmount,
        recoilSquash: sample.runnerRecoilSquash,
        shoulderRaise: sample.runnerShoulderRaise,
        centrifugalBank: sample.runnerCentrifugalBank,
        hairLagX,
        clothLagX,
        clothLagZ,
        hasShield: false,
        hasNitro: false,
      });
      runnerRig.hips.position.x = 0;
      runnerRig.root.rotation.y = sample.runnerYaw;
      runnerRig.torso.rotation.x += sample.runnerForwardLean;
      if (sample.runnerArmPush > 0.01) {
        // Left arm is on the +Z latch side when facing -X toward the doorway
        const push = sample.runnerArmPush;
        runnerRig.leftArm.rotation.x += (-1.58 - runnerRig.leftArm.rotation.x) * push;
        runnerRig.leftArm.rotation.z += (-0.18 - runnerRig.leftArm.rotation.z) * push;
        runnerRig.leftElbow.rotation.x += (-0.28 - runnerRig.leftElbow.rotation.x) * push;
        runnerRig.rightArm.rotation.x += (-0.85 - runnerRig.rightArm.rotation.x) * (push * 0.45);
      }

      // Auntie bursts in from the back-right archway brandishing her wooden mamaseya with swing inertia!
      auntieRig.root.visible = sample.auntieVisible;
      if (sample.auntieVisible) {
        auntieRig.root.position.set(sample.auntiePos.x, sample.auntiePos.y, sample.auntiePos.z);
        animateChasingAuntieRig(auntieRig, elapsedTime, auntieRunCycle, true, {
          isSurging: true,
          lungeLean: sample.auntieLungeLean,
          mamaseyaPitchLag: mamaseyaPitch,
          mamaseyaRollLag: mamaseyaRoll,
          clothLagX: clothLagX * 0.75,
          clothLagZ: clothLagZ * 0.6,
        });
        auntieRig.root.rotation.y = sample.auntieYaw;
        if (sample.auntieMamaseyaRaise > 0.01) {
          const raise = sample.auntieMamaseyaRaise;
          auntieRig.rightArm.rotation.x = -1.65 - raise * 0.65 + Math.sin(elapsedTime * 22) * 0.25;
          auntieRig.rightArm.rotation.z = 0.26;
          auntieRig.rightElbow.rotation.x = -0.35;
          auntieRig.rightWrist.rotation.x += mamaseyaPitch * 0.65;
          auntieRig.rightWrist.rotation.z += mamaseyaRoll * 0.65;
        }
      }

      // Critically-damped camera spring tracking + quaternion slerp orientation + <= 3° bank settling to 0°
      const camOmega = sample.elapsed > 1.82 ? 28 : sample.auntieCameraLockWeight > 0.25 ? 21 : 18.5;
      stepVec3Spring(
        camPosSpring,
        sample.cameraPos.x,
        sample.cameraPos.y,
        sample.cameraPos.z,
        camOmega,
        1.0,
        dt,
      );
      stepVec3Spring(
        camLookSpring,
        sample.cameraLook.x,
        sample.cameraLook.y,
        sample.cameraLook.z,
        camOmega + 2.0,
        1.0,
        dt,
      );
      const dampedRoll = stepScalarSpring(camRollSpring, sample.cameraRollRad, 16.0, 1.0, dt);
      const dampedFov = stepScalarSpring(camFovSpring, sample.cameraFov, 15.0, 1.0, dt);
      const doorShake = stepScalarSpring(camShakeSpring, 0, 28.0, 0.38, dt);

      if (Math.abs(dampedFov - camera.fov) > 0.01) {
        camera.fov = dampedFov;
        camera.updateProjectionMatrix();
        prevCameraFov = camera.fov;
      }
      _camClearPosIn.x = camPosSpring.x + doorShake * 0.02;
      _camClearPosIn.y = camPosSpring.y + doorShake * 0.036;
      _camClearPosIn.z = camPosSpring.z;
      if (sample.elapsed < 1.92) {
        resolveCutsceneCameraClearance(
          _camClearPosIn,
          sample.streetScrollOffset,
          kitchenStage.doorPhysics.angleRad,
          { out: _camClearPosOut },
        );
      } else {
        _camClearPosOut.x = _camClearPosIn.x;
        _camClearPosOut.y = _camClearPosIn.y;
        _camClearPosOut.z = _camClearPosIn.z;
      }
      camera.position.set(_camClearPosOut.x, _camClearPosOut.y, _camClearPosOut.z);
      _camClearLookIn.x = camLookSpring.x;
      _camClearLookIn.y = camLookSpring.y + doorShake * 0.014;
      _camClearLookIn.z = camLookSpring.z;
      clampCameraLookSlope(_camClearPosOut, _camClearLookIn, undefined, _camClearLookOut);
      const orientAlpha = sample.elapsed > 1.84 ? 1 - Math.exp(-26 * dt) : 1 - Math.exp(-15 * dt);
      applySlerpedCameraOrientation(
        _camClearLookOut.x,
        _camClearLookOut.y,
        _camClearLookOut.z,
        orientAlpha,
        dampedRoll,
      );

      // Push lobby UI exit, comic "!" shout pop, & exact 0.5s HUD fade-in progress
      if (now - lastLaunchNotifyMs > 16 || sample.done) {
        lastLaunchNotifyMs = now;
        callbacks.onLaunchProgress?.({
          lobbyUiOpacity: sample.lobbyUiOpacity,
          lobbyUiOffsetY: sample.lobbyUiOffsetY,
          hudOpacity: sample.hudOpacity,
          hudOffsetY: sample.hudOffsetY,
          shoutPopVisible: sample.shoutPopVisible,
          shoutPopProgress: sample.shoutPopProgress,
        });
      }

      if (sample.done) {
        finishLaunchToPlaying();
      }
    } else if (gameState === 'playing') {
      if (hitstopTimer > 0) {
        hitstopTimer -= dt;
      } else {
        const tickedPowerUps = tickPowerUpStack(powerUpStack, dt);
        powerUpStack = tickedPowerUps.next;
        if (tickedPowerUps.activeSeconds > 0) {
          powerUpScoreBonus += tickedPowerUps.activeSeconds * SCORE_PER_POWERUP_SECOND;
        }
        if (tickedPowerUps.expiredTypes.length > 0) {
          audioManager.playPowerupExpire();
          callbacks.onHudUpdate(buildSnapshot());
        }

        const hasNitro = hasActivePowerUp(powerUpStack, 'jebena_boost');
        runElapsedSeconds += dt;
        const speedState = resolveEffectiveRunSpeed(distanceMeters, hasNitro);
        const speedBoost = speedState.nitroMultiplier;
        const speed = speedState.effectiveSpeed;
        const moveDist = speed * dt;
        distanceMeters += moveDist;
        if (revivesUsed === 0) {
          noReviveDistance = distanceMeters;
        }
        currentCleanDistance += moveDist;
        if (currentCleanDistance > bestCleanDistance) {
          bestCleanDistance = currentCleanDistance;
        }
        const milestoneCheck = evaluateDistanceMilestoneCrossing(distanceMeters, lastMilestoneTier);
        if (milestoneCheck.crossedMilestone) {
          lastMilestoneTier = milestoneCheck.nextLastShownMilestone;
          audioManager.playDistanceMilestone();
          callbacks.onDistanceMilestone?.({
            tier: milestoneCheck.crossedMilestone.tier,
            distanceMeters: milestoneCheck.crossedMilestone.distanceMeters,
            baseSpeed: getBaseSpeedForDistance(distanceMeters),
            speedMultiplier: Math.pow(
              MILESTONE_SPEED_STEP_MULTIPLIER,
              milestoneCheck.crossedMilestone.tier,
            ),
            obstacleDensityMultiplier: getObstacleDensityMultiplier(distanceMeters),
          });
          callbacks.onHudUpdate(buildSnapshot());
        }
        const speedNorm = THREE.MathUtils.clamp(
          (speed - BASE_SPEED) / (32.0 * 2.0 - BASE_SPEED),
          0,
          1,
        );
        const stridePeriodSec = THREE.MathUtils.lerp(0.6, 0.45, speedNorm);
        const prevCycleU = ((runCycle / (Math.PI * 2)) % 1 + 1) % 1;
        runCycle += dt * ((Math.PI * 2) / stridePeriodSec);
        const currCycleU = ((runCycle / (Math.PI * 2)) % 1 + 1) % 1;

        if (introTimer > 0) {
          introTimer = Math.max(0, introTimer - dt);
        }

        if (invulnerabilityTimer > 0) {
          invulnerabilityTimer = Math.max(0, invulnerabilityTimer - dt);
          runnerRig.root.visible =
            invulnerabilityTimer <= 0 ? true : Math.floor(invulnerabilityTimer * 18) % 2 === 0;
        } else if (!runnerRig.root.visible) {
          runnerRig.root.visible = true;
        }

        const physEvents = stepRunnerPhysics(physics, dt);
        if (physEvents.jumpedFromBuffer) {
          jumpsCount += 1;
          recordAcrobaticAction('jump');
          audioManager.playJump();
        }
        if (physEvents.slidFromBuffer) {
          slidesCount += 1;
          recordAcrobaticAction('slide');
          audioManager.playSlide();
        }

        if (physEvents.landed) {
          emitFootDust(physics.x, -0.08, 1, 1.35 * speedBoost);
          emitFootDust(physics.x, -0.08, -1, 1.35 * speedBoost);
        }
        if (physEvents.rollEnded) {
          emitFootDust(physics.x, 0.14, 1, 1.15 * speedBoost);
          emitFootDust(physics.x, 0.14, -1, 1.15 * speedBoost);
        }

        const laneVel = (physics.x - prevX) / dt;
        prevX = physics.x;
        runnerRig.root.position.set(physics.x, physics.y, 0);

        const animMode =
          introTimer > 0
            ? 'intro'
            : physics.isSliding
              ? 'slide'
              : physics.isJumping
                ? 'jump'
                : 'run';

        // Zero-GC context probe: nearest upcoming obstacle in the active lane
        let nearestKind = null as typeof locomotionContextProbe.nearestObstacleKind;
        let nearestZ = -999;
        for (let oi = 0; oi < activeObstacles.length; oi++) {
          const obs = activeObstacles[oi];
          if (obs.smashed || obs.lane !== physics.lane) continue;
          if (obs.z > 1.35 || obs.z < -22) continue;
          if (obs.z > nearestZ) {
            nearestZ = obs.z;
            nearestKind = obs.kind;
          }
        }
        const hasNitroActive = hasActivePowerUp(powerUpStack, 'jebena_boost');
        locomotionContextProbe.nearestObstacleKind = nearestKind;
        locomotionContextProbe.nearestObstacleZ = nearestZ;
        locomotionContextProbe.speedNorm = speedNorm;
        locomotionContextProbe.hasNitro = hasNitroActive;
        locomotionContextProbe.isAirborne = physics.isJumping;
        locomotionContextProbe.airborneHeight = physics.y;

        const locoMode: 'run' | 'jump' | 'slide' =
          physics.isSliding ? 'slide' : physics.isJumping ? 'jump' : 'run';
        const slideProg = physics.isSliding ? 1 - physics.slideTimer / SLIDE_DURATION : 0;
        const jumpProg = physics.isJumping
          ? Math.min(1, physics.jumpElapsed / Math.max(0.25, physics.jumpAirDuration))
          : 0;
        const dustEvent = stepLocomotionController(locomotionState, {
          dt,
          mode: locoMode,
          runnerY: physics.y,
          lane: physics.lane,
          dodgeDir: physics.dodgeDir,
          dodgeProgress: physics.dodgeDir !== 0 ? physics.dodgeElapsed / DODGE_DURATION : 0,
          laneVelocity: laneVel,
          speedNorm,
          hasNitro: hasNitroActive,
          fastDropping: physics.fastDropping,
          slideProgress: slideProg,
          jumpProgress: jumpProg,
          landed: physEvents.landed,
          jumpedFromBuffer: physEvents.jumpedFromBuffer,
          slidFromBuffer: physEvents.slidFromBuffer,
          crossedLaneTriggered: physics.lane !== locomotionState.previousLane,
          reversingPriorCut: physics.reversingPriorCut,
          outfitId: runnerRig.outfitId,
          contextProbe: locomotionContextProbe,
        });
        if (dustEvent === 'skid') {
          emitFootDust(physics.x, 0.12, physics.dodgeDir !== 0 ? -physics.dodgeDir as -1 | 1 : 1, 0.72);
        } else if (dustEvent === 'crossover') {
          emitFootDust(physics.x, -0.04, physics.dodgeDir > 0 ? -1 : 1, 0.85);
        } else if (dustEvent === 'slam') {
          emitFootDust(physics.x, -0.06, 1, 1.55);
          emitFootDust(physics.x, -0.06, -1, 1.55);
        }

        const locoClothLagX = stepScalarSpring(
          clothLagXSpring,
          locomotionState.secondaryTargets.clothLagX,
          16.0,
          0.66,
          dt,
        );
        const locoClothLagZ = stepScalarSpring(
          clothLagZSpring,
          locomotionState.secondaryTargets.clothLagZ,
          16.5,
          0.64,
          dt,
        );
        const locoHairLagX = stepScalarSpring(
          hairLagXSpring,
          locomotionState.secondaryTargets.hairLagX,
          18.0,
          0.62,
          dt,
        );
        const locoHairLagZ = stepScalarSpring(
          hairLagZSpring,
          locomotionState.secondaryTargets.hairLagZ,
          18.0,
          0.62,
          dt,
        );

        const stumbleElapsed = physics.stumbleTimer > 0 ? STUMBLE_DURATION - physics.stumbleTimer : 0;
        const stumbleProgress = physics.stumbleTimer > 0 ? stumbleElapsed / STUMBLE_DURATION : 0;
        const stumbleJitter =
          physics.stumbleTimer > 0 && stumbleElapsed < STUMBLE_JITTER_DURATION
            ? 1 - stumbleElapsed / STUMBLE_JITTER_DURATION
            : 0;

        animateRunnerRig(runnerRig, {
          mode: animMode,
          emoteId: null,
          time: elapsedTime,
          runCycle,
          laneVelocity: laneVel,
          runnerY: physics.y,
          collisionElapsed: 0,
          introProgress: introTimer > 0 ? 1 - introTimer / 0.42 : 0,
          hasShield: hasActivePowerUp(powerUpStack, 'teff_shield'),
          shieldRemaining: powerUpStack.slots.find((s) => s.type === 'teff_shield')?.remaining,
          hasNitro: hasNitroActive,
          jumpElapsed: physics.jumpElapsed,
          jumpAirDuration: physics.jumpAirDuration,
          vy: physics.vy,
          landRecovery:
            physics.landRecoveryTimer > 0 ? physics.landRecoveryTimer / LAND_RECOVERY_DURATION : 0,
          slideProgress: slideProg,
          fastDropping: physics.fastDropping,
          dodgeProgress: physics.dodgeDir !== 0 ? physics.dodgeElapsed / DODGE_DURATION : 0,
          dodgeDir: physics.dodgeDir,
          dodgeSettle:
            physics.dodgeSettleTimer > 0 ? physics.dodgeSettleTimer / DODGE_SETTLE_DURATION : 0,
          stumbleProgress,
          stumbleSide: physics.stumbleSide,
          stumbleJitter,
          clothLagX: locoClothLagX,
          clothLagZ: locoClothLagZ,
          hairLagX: locoHairLagX,
          hairLagZ: locoHairLagZ,
          jumpVariant: locomotionState.jumpVariant,
          groundVariant: locomotionState.groundVariant,
          laneVariant: locomotionState.laneVariant,
          locomotionBlend: locomotionState.blendWeight,
        });

        // Chasing Auntie: obstacle-aware dodging/jumping/sliding with delayed safe player mirroring
        auntieObstacleBuffer.length = 0;
        for (const obs of activeObstacles) {
          if (obs.smashed && !obs.mesh.visible) continue;
          auntieObstacleBuffer.push({
            lane: obs.lane,
            x: obs.mesh.position.x,
            z: obs.z,
            kind: obs.kind,
          });
        }
        const prevAuntieY = auntiePursuit.y;
        stepAuntiePursuit(auntiePursuit, physics.x, elapsedTime, dt, auntieObstacleBuffer, speed);
        auntieRig.root.visible = auntiePursuit.z < 8.4;
        auntieRig.root.position.set(auntiePursuit.x, auntiePursuit.y, auntiePursuit.z);
        animateChasingAuntieRig(auntieRig, elapsedTime, runCycle, false, {
          mood: auntiePursuit.mood,
          laneVelocity: auntiePursuit.laneVelocity,
          isJumping: auntiePursuit.isJumping,
          jumpElapsed: auntiePursuit.jumpElapsed,
          jumpAirDuration: auntiePursuit.jumpAirDuration,
          vy: auntiePursuit.vy,
          landRecovery:
            auntiePursuit.landRecoveryTimer > 0
              ? auntiePursuit.landRecoveryTimer / AUNTIE_LAND_RECOVERY_DURATION
              : 0,
          isSliding: auntiePursuit.isSliding,
          slideProgress: auntiePursuit.isSliding
            ? 1 - auntiePursuit.slideTimer / AUNTIE_SLIDE_DURATION
            : 0,
          fastDropping: auntiePursuit.fastDropping,
          dodgeDir: auntiePursuit.dodgeDir,
          dodgeProgress:
            auntiePursuit.dodgeDir !== 0 ? auntiePursuit.dodgeElapsed / AUNTIE_DODGE_DURATION : 0,
          dodgeSettle:
            auntiePursuit.dodgeSettleTimer > 0
              ? auntiePursuit.dodgeSettleTimer / AUNTIE_DODGE_SETTLE_DURATION
              : 0,
          isSurging: auntiePursuit.surgeTimer > 0,
        });

        // Emit subtle street-dust puffs on forefoot strike & toe-off launch
        const crossed = (mark: number) =>
          currCycleU >= prevCycleU
            ? prevCycleU < mark && currCycleU >= mark
            : prevCycleU < mark || currCycleU >= mark;

        if (animMode === 'run') {
          if (crossed(0.01) || crossed(0.23)) {
            emitFootDust(physics.x, crossed(0.01) ? -0.18 : 0.22, 1, speedBoost);
          } else if (crossed(0.51) || crossed(0.73)) {
            emitFootDust(physics.x, crossed(0.51) ? -0.18 : 0.22, -1, speedBoost);
          }
        }
        if (auntieRig.root.visible) {
          if (prevAuntieY > 0.05 && auntiePursuit.y === 0) {
            emitFootDust(auntiePursuit.x, auntiePursuit.z, 1, 1.0);
            emitFootDust(auntiePursuit.x, auntiePursuit.z, -1, 1.0);
          } else if (auntiePursuit.isSliding && Math.random() < 0.35) {
            emitFootDust(auntiePursuit.x, auntiePursuit.z + 0.12, Math.random() < 0.5 ? -1 : 1, 0.72);
          } else if (!auntiePursuit.isJumping && !auntiePursuit.isSliding) {
            if (crossed(0.01)) emitFootDust(auntiePursuit.x, auntiePursuit.z - 0.16, 1, 0.75);
            else if (crossed(0.51)) emitFootDust(auntiePursuit.x, auntiePursuit.z - 0.16, -1, 0.75);
          }
        }

        // Move world segments toward camera (+Z) so runner stays near Z = 0
        for (const seg of segments) {
          seg.zStart += moveDist;
          if (seg.zStart > SEGMENT_LENGTH + 14) {
            // Recycle far behind the farthest segment
            let minZ = Infinity;
            for (const s of segments) if (s.zStart < minZ) minZ = s.zStart;
            seg.zStart = minZ - SEGMENT_LENGTH;
          }
          seg.group.position.z = seg.zStart;
        }

        // Advance outer parallel avenue traffic smoothly relative to player motion
        stepOuterTraffic(dt, moveDist);

        // Advance obstacle/collectible spawn cursor with world motion
        nextSpawnZ += moveDist;
        while (nextSpawnZ > -155) {
          spawnNextChunk();
        }

        // Move & check obstacles
        for (let i = activeObstacles.length - 1; i >= 0; i--) {
          const obs = activeObstacles[i];
          obs.z += moveDist;
          obs.mesh.position.z = obs.z;

          if (
            !obs.smashed &&
            !shouldIgnoreObstacleCollision(invulnerabilityTimer) &&
            Math.abs(obs.z) < 2.2
          ) {
            const hit = doesRunnerCollideWithObstacle(
              physics.x,
              physics.y,
              physics.isSliding,
              obs.lane,
              obs.kind,
              obs.z,
              locomotionState.collider,
            );
            if (hit) {
              if (obs.kind === 'bajaj_parked') {
                const bajajOutcome = resolveBajajHitOutcome(
                  hasActivePowerUp(powerUpStack, 'jebena_boost'),
                  hasActivePowerUp(powerUpStack, 'teff_shield'),
                );
                if (bajajOutcome === 'phase_through') {
                  // Translucent Jebena Nitro ghosts straight through parked Bajajs intact!
                  obs.smashed = true;
                  emitParticles(physics.x, Math.max(0.8, physics.y + 0.6), 0, 0xf97316, 5);
                } else if (bajajOutcome === 'shield_block') {
                  // Gasha / Teff Shield blocks one Bajaj crash cleanly while keeping the Bajaj visible
                  obs.smashed = true;
                  obs.mesh.visible = true;
                  breakCleanStreaks();
                  powerUpStack = consumePowerUpInStack(powerUpStack, 'teff_shield');
                  hitstopTimer = 0.055;
                  trauma = 0.72;
                  emitParticles(physics.x, 1.1, 0, 0xfbbf24, 14);
                  emitParticles(physics.x, 1.1, 0, 0xe11d48, 10);
                  audioManager.playShieldBounce();
                  callbacks.onHudUpdate(buildSnapshot());
                } else {
                  // Instant Game Over! Classify 1 of 4 scenario ground-fall animations & keep Bajaj visible
                  const crash = classifyBajajCrashScenario({
                    runnerX: physics.x,
                    runnerY: physics.y,
                    bajajX: obs.mesh.position.x,
                    isJumping: physics.isJumping,
                    isSliding: physics.isSliding,
                    fastDropping: physics.fastDropping,
                    dodgeDir: physics.dodgeDir,
                    laneVelocity: laneVel,
                  });
                  activeCrashScenario = crash.scenario;
                  activeCrashSide = crash.side;
                  activeCrashStartY = physics.y;
                  crashedBajaj = obs;
                  obs.smashed = true;
                  obs.mesh.visible = true;
                  breakCleanStreaks();
                  // Keep runner visible right in front/beside the parked Bajaj for clear crash framing
                  runnerRig.root.position.set(physics.x, 0, 0);
                  hitstopTimer = 0.065;
                  trauma = 1.0;
                  collisionTimer = 0;
                  lastWhackBeat = -1;
                  audioManager.playCollision();
                  audioManager.pauseMusic();
                  emitParticles(physics.x, Math.max(0.7, physics.y + 0.5), -0.35, 0xd6bfa3, 18);
                  emitParticles(physics.x, Math.max(0.7, physics.y + 0.5), -0.35, 0xfacc15, 14);
                  pendingSaveMeAfterFlog = canOfferRevive(revivesUsed);
                  runnerRig.root.visible = true;
                  setState('collision');
                  callbacks.onHudUpdate(buildSnapshot());
                  break;
                }
              } else if (hasActivePowerUp(powerUpStack, 'jebena_boost')) {
                // Translucent Jebena Nitro ghosts straight through obstacles intact!
                obs.smashed = true;
                obs.mesh.visible = true;
                emitParticles(physics.x, Math.max(0.8, physics.y + 0.6), 0, 0xf97316, 5);
              } else if (hasActivePowerUp(powerUpStack, 'teff_shield')) {
                // Absorb 1 collision with Gasha Shield cleanly while keeping the obstacle visible
                obs.smashed = true;
                obs.mesh.visible = true;
                breakCleanStreaks();
                powerUpStack = consumePowerUpInStack(powerUpStack, 'teff_shield');
                hitstopTimer = 0.05;
                trauma = 0.65;
                emitParticles(physics.x, 1.1, 0, 0xfbbf24, 12);
                emitParticles(physics.x, 1.1, 0, 0xe11d48, 10);
                audioManager.playShieldBounce();
                callbacks.onHudUpdate(buildSnapshot());
              } else {
                const hitOutcome = resolveUnshieldedObstacleHit(auntiePursuit);
                if (hitOutcome === 'surge') {
                  // Stumble without shield while Auntie was outpaced -> keep obstacle visible,
                  // apply runner-local 2-3 frame hit-stop jitter + camera shake while world keeps flowing!
                  obs.smashed = true;
                  obs.mesh.visible = true;
                  breakCleanStreaks();
                  const side: -1 | 1 = obs.mesh.position.x >= physics.x ? 1 : -1;
                  triggerStumble(physics, side);
                  trauma = 0.68;
                  emitParticles(physics.x, 0.9, 0, 0xf59e0b, 14);
                  audioManager.playWoodenWhack();
                } else {
                  // Auntie is close enough to catch the player -> GameOver collision + ማማሰያ scolding!
                  activeCrashScenario = null;
                  crashedBajaj = null;
                  breakCleanStreaks();
                  hitstopTimer = 0.055;
                  trauma = 0.9;
                  collisionTimer = 0;
                  lastWhackBeat = -1;
                  audioManager.playCollision();
                  audioManager.pauseMusic();
                  emitParticles(physics.x, 0.8, 0, 0xf59e0b, 20);
                  pendingSaveMeAfterFlog = canOfferRevive(revivesUsed);
                  runnerRig.root.visible = true;
                  setState('collision');
                  callbacks.onHudUpdate(buildSnapshot());
                  break;
                }
              }
            }
          }

          if (!obs.smashed && !obs.dodgeCounted && obs.z > 1.35) {
            obs.dodgeCounted = true;
            closeDodgesCount += 1;
          }

          if (obs.z > 14) {
            releaseObstacleMesh(obs);
            activeObstacles.splice(i, 1);
          }
        }

        // Move & check collectibles
        const runnerChestY = physics.y + 0.88;
        let needsPowerUpReconcile = false;
        for (let i = activeCollectibles.length - 1; i >= 0; i--) {
          const col = activeCollectibles[i];

          if (col.kind === 'sini') {
            const cupRoot = (col.mesh.userData.cupRoot as THREE.Group) ?? col.mesh;
            const shadow = col.mesh.userData.shadow as THREE.Mesh | undefined;
            const baseCupScale = (col.mesh.userData.baseCupScale as number | undefined) ?? 1.11;

            if (col.siniState === 'popping') {
              col.z += moveDist * 0.14;
              col.popElapsed += dt;
              const popT = Math.min(1, col.popElapsed / SINI_POP_DURATION);
              const popScale = evaluateSiniPopScale(popT);
              col.mesh.position.z = col.z;
              cupRoot.rotation.y += SINI_SPIN_SPEED_RAD * 2.8 * dt;
              cupRoot.scale.setScalar(baseCupScale * popScale);
              if (shadow) {
                shadow.position.y = 0.025 - col.mesh.position.y;
                (shadow.material as THREE.MeshBasicMaterial).opacity = 0.25 * (1 - popT);
              }
              if (popT >= 1) {
                col.collected = true;
                col.mesh.visible = false;
                if (col.trailIdx >= 0) {
                  magnetTrailPool[col.trailIdx].attached = false;
                  col.trailIdx = -1;
                }
                launchSiniHudFlight(
                  col.mesh.position.x,
                  col.mesh.position.y,
                  col.z,
                  cupRoot.rotation.y,
                  col.siniMultiplier ?? 1,
                );
                releaseCollectibleMesh(col);
                activeCollectibles.splice(i, 1);
              }
              continue;
            }

            col.z += moveDist;
            const dxToChest = physics.x - col.mesh.position.x;
            const dyToChest = runnerChestY - col.mesh.position.y;
            const dzToChest = 0 - col.z;
            const distToChest = Math.hypot(dxToChest, dyToChest, dzToChest);

            if (
              hasActivePowerUp(powerUpStack, 'buna_magnet') &&
              (col.siniState === 'magnet_pull' || distToChest <= SINI_MAGNET_RADIUS)
            ) {
              if (col.siniState !== 'magnet_pull') {
                col.siniState = 'magnet_pull';
                col.magnetElapsed = 0;
                const invD = 1 / Math.max(0.25, distToChest);
                // Slight outward unlatch vector opposite runner direction
                col.unlatchDirX = -dxToChest * invD;
                col.unlatchDirY = 0.55;
                col.unlatchDirZ = -dzToChest * invD * 0.5;
                col.trailIdx = claimMagnetTrail(col.mesh.position.x, col.mesh.position.y, col.z);
              }
              col.magnetElapsed += dt;
              const pullStep = stepSiniMagnetMotion({
                x: col.mesh.position.x,
                y: col.mesh.position.y,
                z: col.z,
                unlatchDirX: col.unlatchDirX,
                unlatchDirY: col.unlatchDirY,
                unlatchDirZ: col.unlatchDirZ,
                magnetElapsed: col.magnetElapsed,
                targetX: physics.x,
                targetY: runnerChestY,
                targetZ: 0,
                dt,
              });
              col.mesh.position.set(pullStep.x, pullStep.y, pullStep.z);
              col.z = pullStep.z;
              cupRoot.rotation.y += SINI_SPIN_SPEED_RAD * pullStep.spinSpeedMultiplier * dt;
              col.tiltX += (pullStep.tiltX - col.tiltX) * (1 - Math.exp(-16 * dt));
              col.tiltZ += (pullStep.tiltZ - col.tiltZ) * (1 - Math.exp(-16 * dt));
              cupRoot.rotation.x = col.tiltX;
              cupRoot.rotation.z = col.tiltZ;

              if (shadow) {
                const heightAboveLow = Math.max(0, pullStep.y - 0.65);
                const shScale = THREE.MathUtils.clamp(1.04 - heightAboveLow * 0.26, 0.4, 1.06);
                shadow.position.y = 0.025 - pullStep.y;
                shadow.scale.setScalar(shScale);
                (shadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(
                  0.42 - heightAboveLow * 0.12,
                  0.14,
                  0.44,
                );
              }

              if (col.trailIdx >= 0) {
                const trail = magnetTrailPool[col.trailIdx];
                for (let k = MAGNET_TRAIL_POINTS - 1; k > 0; k--) {
                  trail.positions[k].copy(trail.positions[k - 1]);
                }
                trail.positions[0].set(pullStep.x, pullStep.y, pullStep.z);
              }

              if (pullStep.arrived) {
                col.siniState = 'popping';
                col.popElapsed = 0;
                const siniGain = col.siniMultiplier ?? 1;
                pendingHudSiniCount += siniGain;
                recordCleanSiniPickup(siniGain);
                if (col.trailIdx >= 0) {
                  magnetTrailPool[col.trailIdx].attached = false;
                  col.trailIdx = -1;
                }
                audioManager.playSiniPickup(col.lane);
                emitSiniGlints(pullStep.x, pullStep.y, pullStep.z);
                triggerGlowRing(pullStep.x, pullStep.y, pullStep.z);
              }
            } else {
              // Idle World-Space State: continuous Y rotation, Z-phased wave bobbing & ground drop shadow
              const idlePose = computeSiniIdlePose(col.baseY, elapsedTime, col.phaseOffset, dt);
              col.mesh.position.y = idlePose.y;
              col.mesh.position.z = col.z;
              cupRoot.rotation.y += idlePose.spinDelta;
              col.tiltX += (0 - col.tiltX) * (1 - Math.exp(-10 * dt));
              col.tiltZ += (0 - col.tiltZ) * (1 - Math.exp(-10 * dt));
              cupRoot.rotation.x = col.tiltX;
              cupRoot.rotation.z = col.tiltZ;

              if (shadow) {
                shadow.position.y = 0.025 - idlePose.y;
                shadow.scale.setScalar(idlePose.shadowScale);
                (shadow.material as THREE.MeshBasicMaterial).opacity = idlePose.shadowOpacity;
              }

              const dx = Math.abs(col.mesh.position.x - physics.x);
              const dz = Math.abs(col.z);
              if (canCollectItem('sini', physics.y, physics.isJumping, col.mesh.position.y, dx, dz)) {
                col.siniState = 'popping';
                col.popElapsed = 0;
                const siniGain = col.siniMultiplier ?? 1;
                pendingHudSiniCount += siniGain;
                recordCleanSiniPickup(siniGain);
                audioManager.playSiniPickup(col.lane);
                emitSiniGlints(col.mesh.position.x, col.mesh.position.y, col.z);
                triggerGlowRing(col.mesh.position.x, col.mesh.position.y, col.z);
              }
            }

            if (col.z > 14 && col.siniState !== 'popping') {
              if (col.trailIdx >= 0) {
                magnetTrailPool[col.trailIdx].attached = false;
                col.trailIdx = -1;
              }
              releaseCollectibleMesh(col);
              activeCollectibles.splice(i, 1);
            }
            continue;
          }

          if (col.kind === 'surprise_box' && col.siniState === 'popping') {
            const AGELGEL_OPEN_DURATION = 0.42;
            col.popElapsed += dt;
            const openP = Math.min(1, col.popElapsed / AGELGEL_OPEN_DURATION);
            col.mesh.position.x += (physics.x - col.mesh.position.x) * Math.min(1, dt * 10);
            col.z = -1.65 - openP * 0.75;
            col.mesh.position.z = col.z;
            col.mesh.position.y = col.baseY + 0.25 + Math.sin(openP * Math.PI) * 0.34;
            col.mesh.rotation.y += dt * 3.8;
            animateAgelgelOpen(col.mesh, openP);
            const colShadow = col.mesh.userData.shadow as THREE.Mesh | undefined;
            if (colShadow) {
              colShadow.position.y = 0.025 - col.mesh.position.y;
              (colShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.34 * (1 - openP));
            }
            if (col.popElapsed >= AGELGEL_OPEN_DURATION) {
              releaseCollectibleMesh(col);
              activeCollectibles.splice(i, 1);
            }
            continue;
          }

          col.z += moveDist;

          col.mesh.position.z = col.z;
          col.mesh.rotation.y += dt * (col.kind === 'rekebot' ? 1.8 : col.kind === 'surprise_box' ? 1.9 : 2.6);
          if (col.kind === 'rekebot' || col.kind === 'surprise_box') {
            const pulse = 1 + Math.sin(elapsedTime * 4.5 + i) * 0.08;
            const glowSprite = col.mesh.userData.glowSprite as THREE.Sprite | undefined;
            if (glowSprite) {
              const baseScale = col.kind === 'surprise_box' ? 2.1 : 1.95;
              glowSprite.scale.set(baseScale * pulse, baseScale * pulse, 1);
            }
            const rimRing = col.mesh.userData.rimRing as THREE.Mesh | undefined;
            if (rimRing) {
              rimRing.rotation.z += dt * 1.4;
              rimRing.scale.setScalar(0.96 + Math.sin(elapsedTime * 4.5 + i) * 0.06);
            }
          }
          // Non-sini collectibles (Rekebot, Power-Ups, Agelgel) are unaffected by Magnet Tena Adam
          col.mesh.position.y = col.baseY + Math.sin(elapsedTime * 3.5 + i) * 0.08;
          if (col.kind === 'powerup' || col.kind === 'surprise_box') {
            const haloRing = col.mesh.userData.haloRing as THREE.Mesh | undefined;
            if (haloRing) {
              haloRing.rotation.z += dt * 1.6;
              haloRing.scale.setScalar(0.95 + Math.sin(elapsedTime * 4.5 + i) * 0.07);
            }
            const colShadow = col.mesh.userData.shadow as THREE.Mesh | undefined;
            if (colShadow) {
              colShadow.position.y = 0.025 - col.mesh.position.y;
            }
          }

          if (!col.collected) {
            const dx = Math.abs(col.mesh.position.x - physics.x);
            const dz = Math.abs(col.z);
            if (
              canCollectItem(
                col.kind,
                physics.y,
                physics.isJumping,
                col.mesh.position.y,
                dx,
                dz,
                col.powerUpType,
              )
            ) {
              col.collected = true;

              if (col.kind === 'surprise_box') {
                col.siniState = 'popping';
                col.popElapsed = 0;
                surpriseBoxesCollected += 1;
                audioManager.playAgelgelPickup(col.lane);
                emitParticles(col.mesh.position.x, col.mesh.position.y + 0.16, col.z, 0xfde047, 16);
                emitParticles(col.mesh.position.x, col.mesh.position.y + 0.08, col.z, 0x7c3f1c, 10);
                triggerGlowRing(col.mesh.position.x, col.mesh.position.y + 0.12, col.z);
              } else {
                col.mesh.visible = false;
                if (col.kind === 'rekebot') {
                  rekebotsCollected += 1;
                  audioManager.playRekebotPickup(col.lane);
                  emitParticles(col.mesh.position.x, col.mesh.position.y, col.z, 0xfbbf24, 14);
                } else if (col.kind === 'powerup') {
                  powerupsCollected += 1;
                  const pType = col.powerUpType ?? 'buna_magnet';
                  if (pType === 'jebena_boost') {
                    jebenaBoostsCollected += 1;
                  }
                  const duration = getPowerUpDuration(pType, powerUpLevels[pType] ?? 0);
                  powerUpStack = activatePowerUpInStack(powerUpStack, pType, duration);
                  needsPowerUpReconcile = true;
                  audioManager.playPowerupStart();
                  emitParticles(col.mesh.position.x, col.mesh.position.y, col.z, 0x38bdf8, 14);
                }
              }
              callbacks.onHudUpdate(buildSnapshot());
            }
          }

          if (col.z > 14) {
            releaseCollectibleMesh(col);
            activeCollectibles.splice(i, 1);
          }
        }
        if (needsPowerUpReconcile) {
          reconcileAheadPowerUpPickups();
        }
      }

      // Smooth damped chase camera with dynamic speed FOV & trauma shake (dirty-checked projection)
      const targetFov = hasActivePowerUp(powerUpStack, 'jebena_boost') ? 68 : 60;
      if (Math.abs(targetFov - camera.fov) > 0.01) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
        if (Math.abs(targetFov - camera.fov) <= 0.01) {
          camera.fov = targetFov;
        }
      }
      if (Math.abs(camera.fov - prevCameraFov) > 0.005) {
        camera.updateProjectionMatrix();
        prevCameraFov = camera.fov;
      }

      const shake = trauma * trauma;
      const shakeX = (Math.random() - 0.5) * shake * 0.45;
      const shakeY = (Math.random() - 0.5) * shake * 0.35;

      _camTargetPos.set(physics.x * 0.55 + shakeX, 3.55 + physics.y * 0.35 + shakeY, 7.15);
      _camTargetLook.set(physics.x * 0.4, 1.15 + physics.y * 0.25, -14);
      camera.position.lerp(_camTargetPos, 1 - Math.exp(-10 * dt));
      _camLook.lerp(_camTargetLook, 1 - Math.exp(-12 * dt));
      camera.lookAt(_camLook);
      const dampedPlayBank = stepScalarSpring(
        camRollSpring,
        locomotionState.cameraBankTargetRad,
        14.0,
        0.92,
        dt,
      );
      if (Math.abs(dampedPlayBank) > 0.0002) {
        camera.rotateZ(dampedPlayBank);
      }

      if (now - lastHudSync > 90) {
        lastHudSync = now;
        callbacks.onHudUpdate(buildSnapshot());
      }
    } else if (gameState === 'resuming') {
      // Keep world motion, scrolling, distance, power-ups, and collision frozen during 3 -> 2 -> 1,
      // while smoothly returning camera behind the upright runner (e.g. from Save Me! crash angle).
      runnerRig.root.visible = true;
      const targetFov = hasActivePowerUp(powerUpStack, 'jebena_boost') ? 68 : 60;
      if (Math.abs(targetFov - camera.fov) > 0.01) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
        if (Math.abs(targetFov - camera.fov) <= 0.01) {
          camera.fov = targetFov;
        }
      }
      if (Math.abs(camera.fov - prevCameraFov) > 0.005) {
        camera.updateProjectionMatrix();
        prevCameraFov = camera.fov;
      }

      const shake = trauma * trauma;
      const shakeX = (Math.random() - 0.5) * shake * 0.45;
      const shakeY = (Math.random() - 0.5) * shake * 0.35;

      _camTargetPos.set(physics.x * 0.55 + shakeX, 3.55 + physics.y * 0.35 + shakeY, 7.15);
      _camTargetLook.set(physics.x * 0.4, 1.15 + physics.y * 0.25, -14);
      camera.position.lerp(_camTargetPos, 1 - Math.exp(-9 * dt));
      _camLook.lerp(_camTargetLook, 1 - Math.exp(-10 * dt));
      camera.lookAt(_camLook);
    } else if (gameState === 'collision') {
      // Comedic floor-drag or Bajaj ground-fall failure animation before showing Results screen
      if (hitstopTimer > 0) {
        hitstopTimer -= dt;
      } else {
        collisionTimer += dt;
        const isBajajCrash = activeCrashScenario !== null;
        const dragSpeed = isBajajCrash
          ? Math.max(0, 4.2 * (1 - collisionTimer / 0.36))
          : Math.max(0, 12 * (1 - collisionTimer / 0.9));
        const dragDist = dragSpeed * dt;
        for (const seg of segments) {
          seg.zStart += dragDist;
          seg.group.position.z = seg.zStart;
        }
        for (const obs of activeObstacles) {
          if (obs === crashedBajaj) {
            // Keep crashed Bajaj clearly visible right behind/beside the fallen runner
            obs.mesh.visible = true;
            obs.z = Math.min(obs.z + dragDist * 0.25, -2.28);
            obs.mesh.position.z = obs.z;
            continue;
          }
          obs.mesh.visible = true;
          obs.z += dragDist;
          obs.mesh.position.z = obs.z;
        }
        if (dragSpeed > 1.8 && Math.random() < 0.45) {
          emitParticles(physics.x, 0.2, 0, 0xd6bfa3, 2);
        }

        runnerRig.root.position.set(physics.x, 0, 0);
        animateRunnerRig(runnerRig, {
          mode: 'collision',
          emoteId: null,
          time: elapsedTime,
          runCycle,
          laneVelocity: 0,
          runnerY: isBajajCrash ? activeCrashStartY : 0,
          collisionElapsed: collisionTimer,
          introProgress: 0,
          hasShield: false,
          hasNitro: false,
          crashScenario: activeCrashScenario,
          crashSide: activeCrashSide,
        });

        auntieRig.root.visible = true;
        const targetAuntieX = isBajajCrash
          ? THREE.MathUtils.clamp(
              physics.x + (activeCrashSide > 0 ? 0.95 : -0.95),
              -2.75,
              2.75,
            )
          : physics.x + 0.62;
        const targetAuntieZ = isBajajCrash ? 0.42 : 0.18;
        const auntieSnapRate = pendingSaveMeAfterFlog ? 14 : 9;
        auntiePursuit.x += (targetAuntieX - auntiePursuit.x) * (1 - Math.exp(-auntieSnapRate * dt));
        auntiePursuit.y += (0 - auntiePursuit.y) * (1 - Math.exp(-14 * dt));
        auntiePursuit.z += (targetAuntieZ - auntiePursuit.z) * (1 - Math.exp(-auntieSnapRate * dt));
        auntiePursuit.isJumping = false;
        auntiePursuit.isSliding = false;
        auntiePursuit.fastDropping = false;
        auntiePursuit.mood = 'scold';
        auntieRig.root.position.set(auntiePursuit.x, auntiePursuit.y, auntiePursuit.z);
        animateChasingAuntieRig(auntieRig, elapsedTime, runCycle, true);

        // Trigger wooden whack sparks & thwack sound at bottom of each ማማሰያ strike
        const beatIndex = Math.floor((elapsedTime * 13.5) / (Math.PI * 2));
        if (Math.sin(elapsedTime * 13.5) > 0.84 && beatIndex !== lastWhackBeat) {
          lastWhackBeat = beatIndex;
          emitParticles(physics.x + 0.08, isBajajCrash ? 0.34 : 0.42, 0.06, 0xfacc15, 7);
          audioManager.playWoodenWhack();
          trauma = Math.max(trauma, 0.3);
        }

        // Pull camera into 3/4 view — slightly wider for Bajaj crashes so Bajaj + fallen runner + Auntie all read cleanly
        const shake = trauma * trauma;
        if (isBajajCrash) {
          _camTargetPos.set(
            physics.x * 0.55 + (activeCrashSide > 0 ? -1.45 : 1.45) + (Math.random() - 0.5) * shake * 0.24,
            2.15 + (Math.random() - 0.5) * shake * 0.18,
            4.95,
          );
          _camTargetLook.set(physics.x * 0.75, 0.72, -0.55);
        } else {
          _camTargetPos.set(
            physics.x * 0.65 - 0.85 + (Math.random() - 0.5) * shake * 0.24,
            2.05 + (Math.random() - 0.5) * shake * 0.2,
            3.55,
          );
          _camTargetLook.set(physics.x * 0.85 + 0.25, 0.9, 0.05);
        }
        camera.position.lerp(_camTargetPos, 1 - Math.exp(-7 * dt));
        _camLook.lerp(_camTargetLook, 1 - Math.exp(-9 * dt));
        camera.lookAt(_camLook);

        if (pendingSaveMeAfterFlog && collisionTimer >= SAVE_ME_FLOG_DELAY_SECONDS) {
          pendingSaveMeAfterFlog = false;
          setState('saveme');
          callbacks.onHudUpdate(buildSnapshot());
        } else {
          const endDelay = isBajajCrash ? 1.65 : 1.35;
          if (!pendingSaveMeAfterFlog && collisionTimer >= endDelay) {
            flushPendingSiniFlights();
            const finalSnap = buildSnapshot();
            beginGameOverDrag();
            setState('gameover');
            callbacks.onRunEnded(finalSnap);
          }
        }
      }
    } else if (gameState === 'gameover') {
      // Auntie grabs the fallen runner by the collar, hauls them back to the open kitchen doorway,
      // drags them straight inside onto the glossy tile floor, and swings the door shut!
      gameOverDragElapsed += dt;
      const grabDone = gameOverDragElapsed >= 0.28;
      const streetDragging = grabDone && gameOverDragDistRemaining > 0.06;
      const enteredDoorPhase = grabDone && !streetDragging;

      const DOOR_ENTER_DURATION = 1.5;
      const DOOR_CLOSE_START = 1.42;
      const DOOR_CLOSE_DURATION = 0.52;

      if (enteredDoorPhase) {
        gameOverEnterElapsed += dt;
      }

      const enterT = Math.min(1, gameOverEnterElapsed / DOOR_ENTER_DURATION);
      const enterEased = enterT < 0.5 ? 4 * enterT * enterT * enterT : 1 - Math.pow(-2 * enterT + 2, 3) / 2;
      const isDraggingBack = streetDragging || (enteredDoorPhase && enterT < 0.94);

      if (streetDragging) {
        const targetSpeed = Math.min(gameOverDragSpeed, Math.max(2.6, gameOverDragDistRemaining * 2.1));
        const currentSpeed = targetSpeed * Math.min(1, (gameOverDragElapsed - 0.28) / 0.28);
        const dragDist = Math.min(gameOverDragDistRemaining, currentSpeed * dt);

        if (dragDist > 0) {
          gameOverDragDistRemaining = Math.max(0, gameOverDragDistRemaining - dragDist);
          gameOverDragCycle += currentSpeed * dt * 2.15;

          // Scroll road segments backward (-Z) so the kitchen glides smoothly into frame at z = 0
          const minLimit = 12 - (SEGMENT_COUNT - 1) * SEGMENT_LENGTH;
          for (const seg of segments) {
            seg.zStart -= dragDist;
            if (seg.zStart < minLimit) {
              let maxZ = -Infinity;
              for (const s of segments) if (s.zStart > maxZ) maxZ = s.zStart;
              seg.zStart = maxZ + SEGMENT_LENGTH;
            }
            seg.group.position.z = seg.zStart;
          }
          for (const obs of activeObstacles) {
            obs.z -= dragDist;
            obs.mesh.position.z = obs.z;
            if (obs.z < -180) obs.mesh.visible = false;
          }
          for (const col of activeCollectibles) {
            col.z -= dragDist;
            col.mesh.position.z = col.z;
            if (col.z < -180) col.mesh.visible = false;
          }
          stepOuterTraffic(dt, -dragDist);
        }
      } else {
        // Keep street traffic gently alive outside while Auntie finishes dragging inside the kitchen
        stepOuterTraffic(dt, 0);
        if (enteredDoorPhase && gameOverEnterElapsed < DOOR_ENTER_DURATION) {
          gameOverDragCycle += dt * 7.4;
        }
        // Hide street props once inside the kitchen doorway so nothing clips interior walls
        if (enterT > 0.14) {
          for (const obs of activeObstacles) obs.mesh.visible = false;
          for (const col of activeCollectibles) col.mesh.visible = false;
        }
      }

      // Kitchen sits right at the doorway approach and locks cleanly at z = 0 when she arrives
      kitchenStage.group.visible = true;
      kitchenStage.group.position.z = gameOverDragDistRemaining;
      kitchenStage.update(dt, elapsedTime);

      // Door stays wide open during street haul + entry, then swings firmly shut via hinge physics
      if (enteredDoorPhase && !gameOverDoorCloseCueFired && gameOverEnterElapsed >= DOOR_CLOSE_START) {
        gameOverDoorCloseCueFired = true;
        kitchenStage.startDoorClose(-2.0);
        audioManager.playDoorBurstThud();
      } else if (!enteredDoorPhase || gameOverEnterElapsed < DOOR_CLOSE_START) {
        kitchenStage.setDoorAngle(-KITCHEN_DOOR_OPEN_ANGLE_RAD, 1);
      }

      // Cross-fade night street lighting -> dim cozy tungsten Addis kitchen as Auntie drags them inside
      const streetLightWeight = enteredDoorPhase
        ? 1 - Math.max(0, Math.min(1, (enterT - 0.1) / 0.65))
        : 1;
      applyLightingBlend(streetLightWeight);
      if (!enteredDoorPhase) {
        // Keep warm interior glow spilling softly out of the open doorway as they approach
        kitchenStage.setLightingFactor(0.75);
      }

      // Compute Auntie's exact target position & yaw across Street Haul -> Door Threshold -> Kitchen Floor
      let targetAuntieX: number;
      let targetAuntieY = 0;
      let targetAuntieZ: number;
      let targetAuntieYaw = 0;

      if (!enteredDoorPhase) {
        // Slide smoothly over to the left edge directly outside the open kitchen doorway
        const approachFactor = 1 - Math.min(1, gameOverDragDistRemaining / 10);
        targetAuntieX = gameOverDragStartX * 0.5 + (-2.38 - gameOverDragStartX * 0.5) * approachFactor;
        targetAuntieZ = 0.62 + (KITCHEN_DOOR_CENTER_Z - 0.62) * approachFactor;
        targetAuntieYaw = approachFactor * 0.55;
      } else {
        // Haul the runner straight across the threshold onto the glossy warm-beige tile floor!
        targetAuntieX = -2.38 + (1.42 - -2.38) * enterEased;
        targetAuntieY = 0.03 * Math.min(1, enterEased * 2.2);
        targetAuntieZ = KITCHEN_DOOR_CENTER_Z + (KITCHEN_RUNNER_START_Z - KITCHEN_DOOR_CENTER_Z) * enterEased;
        if (enterT < 0.72) {
          const turnIn = Math.min(1, enterT / 0.25);
          targetAuntieYaw = 0.55 + (Math.PI * 0.5 - 0.55) * turnIn;
        } else {
          // Turn back toward the sprawled runner & camera to scold them inside the kitchen
          const settleTurn = (enterT - 0.72) / 0.28;
          const easeTurn = settleTurn * settleTurn * (3 - 2 * settleTurn);
          targetAuntieYaw = Math.PI * 0.5 + (-0.52 - Math.PI * 0.5) * easeTurn;
        }
      }

      const posRate = enteredDoorPhase ? 16 : 7;
      auntiePursuit.x += (targetAuntieX - auntiePursuit.x) * (1 - Math.exp(-posRate * dt));
      auntiePursuit.y += (targetAuntieY - auntiePursuit.y) * (1 - Math.exp(-14 * dt));
      auntiePursuit.z += (targetAuntieZ - auntiePursuit.z) * (1 - Math.exp(-posRate * dt));
      auntiePursuit.mood = 'scold';
      auntieRig.root.visible = true;
      auntieRig.root.position.set(auntiePursuit.x, auntiePursuit.y, auntiePursuit.z);
      animateChasingAuntieRig(auntieRig, elapsedTime, runCycle, true, {
        dragging: true,
        dragActive: isDraggingBack,
        dragCycle: gameOverDragCycle,
      });
      auntieRig.root.rotation.y = targetAuntieYaw;

      // Compute exact world position of Auntie's clenched left wrist holding the runner's collar
      auntieRig.root.updateMatrixWorld(true);
      auntieRig.leftWrist.getWorldPosition(_dragHandPos);

      // Animate runner sprawled on the asphalt/tile, dynamically adjusting chest tilt to meet Auntie's fist height
      runnerRig.root.visible = true;
      animateRunnerRig(runnerRig, {
        mode: 'drag',
        emoteId: null,
        time: elapsedTime,
        runCycle,
        laneVelocity: 0,
        runnerY: 0,
        collisionElapsed: collisionTimer,
        introProgress: 0,
        hasShield: false,
        hasNitro: false,
        dragActive: isDraggingBack,
        dragPitchX: gameOverDragPitchX,
      });
      runnerRig.root.rotation.y = targetAuntieYaw;

      // Lock the runner's shirt collar cleanly onto Auntie's clenched left hand with zero gap
      runnerRig.root.updateMatrixWorld(true);
      _dragCollarPos.set(0, 0.415, 0);
      runnerRig.thorax.localToWorld(_dragCollarPos);
      const yDiff = _dragHandPos.y - _dragCollarPos.y;
      gameOverDragPitchX = THREE.MathUtils.clamp(
        gameOverDragPitchX + yDiff * Math.min(1, dt * 8) * 1.15,
        -1.36,
        -0.96,
      );
      runnerRig.root.position.x += _dragHandPos.x - _dragCollarPos.x;
      runnerRig.root.position.z += _dragHandPos.z - _dragCollarPos.z;
      runnerRig.root.position.y = auntiePursuit.y;

      // Kick up floor scraping dust puffs under the dragged runner's back & heels
      if (isDraggingBack && Math.random() < 0.52) {
        emitFootDust(runnerRig.root.position.x, runnerRig.root.position.z - 0.35, Math.random() < 0.5 ? -1 : 1, 0.78);
      }

      // Smooth collision-clamped drag-back camera:
      // 1) Locked 3/4 rear/side street track biased toward open doorway (zero lane flips)
      // 2) Clear doorway threshold haul framing
      // 3) Wide cozy kitchen lobby settle as the Game Over menu fades in
      const dragCamPose = evaluateGameOverCameraPose({
        auntiePos: { x: auntiePursuit.x, y: auntiePursuit.y, z: auntiePursuit.z },
        runnerPos: {
          x: runnerRig.root.position.x,
          y: runnerRig.root.position.y,
          z: runnerRig.root.position.z,
        },
        dragCamSide: gameOverDragCamSide,
        dragElapsed: gameOverDragElapsed,
        dragDistRemaining: gameOverDragDistRemaining,
        enteredDoorPhase,
        enterT,
        isNarrow: camera.aspect < 0.85,
        streetScrollOffset: gameOverDragDistRemaining,
        doorAngleRad: kitchenStage.doorPhysics.angleRad,
      });

      const posOmega = enteredDoorPhase ? 9.5 : 8.5;
      stepVec3Spring(
        camPosSpring,
        dragCamPose.pos.x,
        dragCamPose.pos.y,
        dragCamPose.pos.z,
        posOmega,
        1.0,
        dt,
      );
      stepVec3Spring(
        camLookSpring,
        dragCamPose.look.x,
        dragCamPose.look.y,
        dragCamPose.look.z,
        posOmega + 2.0,
        1.0,
        dt,
      );
      const dampedDragFov = stepScalarSpring(camFovSpring, dragCamPose.fov, 7.5, 1.0, dt);
      if (Math.abs(dampedDragFov - camera.fov) > 0.01) {
        camera.fov = dampedDragFov;
        camera.updateProjectionMatrix();
        prevCameraFov = camera.fov;
      }
      _camClearPosIn.x = camPosSpring.x;
      _camClearPosIn.y = camPosSpring.y;
      _camClearPosIn.z = camPosSpring.z;
      resolveCutsceneCameraClearance(
        _camClearPosIn,
        gameOverDragDistRemaining,
        kitchenStage.doorPhysics.angleRad,
        { out: _camClearPosOut },
      );
      camera.position.set(_camClearPosOut.x, _camClearPosOut.y, _camClearPosOut.z);
      _camClearLookIn.x = camLookSpring.x;
      _camClearLookIn.y = camLookSpring.y;
      _camClearLookIn.z = camLookSpring.z;
      clampCameraLookSlope(_camClearPosOut, _camClearLookIn, undefined, _camClearLookOut);
      applySlerpedCameraOrientation(
        _camClearLookOut.x,
        _camClearLookOut.y,
        _camClearLookOut.z,
        1 - Math.exp((enteredDoorPhase ? -6.5 : -7.5) * dt),
        0,
      );
    }
    // When 'paused': simulation & timers remain completely frozen!

    renderer.clear();
    renderer.render(scene, camera);
    if (activeHudFlightCount > 0) {
      renderer.clearDepth();
      renderer.render(hudFlightScene, hudFlightCamera);
    }

    if (isSoftwareGl) {
      afterDraw(() => tick(performance.now()));
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  function handleResize() {
    if (disposed) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    viewportW = w;
    viewportH = h;
    hudFlightCamera.left = 0;
    hudFlightCamera.right = w;
    hudFlightCamera.top = h;
    hudFlightCamera.bottom = 0;
    hudFlightCamera.updateProjectionMatrix();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    prevCameraFov = camera.fov;
    if (gameState === 'title') {
      const targetFov = loadingPreview || wardrobeMode ? GAMEPLAY_CAMERA_FOV : KITCHEN_LOBBY_FOV;
      if (camera.fov !== targetFov) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
        prevCameraFov = targetFov;
      }
      if (loadingPreview) {
        camera.position.set(0, 2.55, 6.2);
        _camLook.set(0, 1.95, -14);
      } else if (wardrobeMode) {
        camera.position.set(KITCHEN_RUNNER_START_X, 1.58, 4.78);
        _camLook.set(KITCHEN_RUNNER_START_X, 0.96, 0.1);
      } else {
        const lobbyCam = getKitchenLobbyCamera(camera.aspect < 0.85);
        camera.position.set(lobbyCam.pos.x, lobbyCam.pos.y, lobbyCam.pos.z);
        _camLook.set(lobbyCam.look.x, lobbyCam.look.y, lobbyCam.look.z);
      }
      camera.lookAt(_camLook);
      if (wardrobeMode && !loadingPreview) {
        camera.updateMatrixWorld(true);
        emitWardrobeHeadProjection(true);
      } else {
        clearWardrobeHeadProjection();
      }
    }
    renderer.setSize(w, h);
    const targetDpr = fpsWatchdog.setNativeDpr(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    );
    renderer.setPixelRatio(targetDpr);
    renderer.clear();
    renderer.render(scene, camera);
    if (activeHudFlightCount > 0) {
      renderer.clearDepth();
      renderer.render(hudFlightScene, hudFlightCamera);
    }
  }

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);
  window.addEventListener('resize', handleResize);

  // Lobby & "Me" raycasting so clicking the character triggers blushing + flirty emotes
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerDownPos: { x: number; y: number } | null = null;

  const isInteractiveOverlayTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest('button, a, input, select, textarea, [role="dialog"]:not([data-testid="me-wardrobe-overlay"])'),
    );
  };

  const raycastRunnerAtClientPos = (clientX: number, clientY: number): boolean => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return false;
    }
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    return raycaster.intersectObject(runnerRig.root, true).length > 0;
  };

  const onWindowPointerDown = (e: PointerEvent) => {
    if (gameState !== 'title' || loadingPreview || isInteractiveOverlayTarget(e.target)) {
      pointerDownPos = null;
      return;
    }
    pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  const onWindowPointerUp = (e: PointerEvent) => {
    if (!pointerDownPos) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    pointerDownPos = null;
    if (Math.hypot(dx, dy) >= 12) return;
    if (gameState !== 'title' || loadingPreview || isInteractiveOverlayTarget(e.target)) return;
    if (raycastRunnerAtClientPos(e.clientX, e.clientY)) {
      triggerFlirtReaction();
    }
  };

  let lastPointerMoveRaycastMs = 0;
  let lastCursorStyle = '';
  const setCanvasCursor = (next: string) => {
    if (lastCursorStyle !== next) {
      lastCursorStyle = next;
      renderer.domElement.style.cursor = next;
    }
  };

  const onWindowPointerMove = (e: PointerEvent) => {
    if (gameState !== 'title' || loadingPreview || isInteractiveOverlayTarget(e.target)) {
      setCanvasCursor('');
      return;
    }
    const nowMs = performance.now();
    if (nowMs - lastPointerMoveRaycastMs < 55) return;
    lastPointerMoveRaycastMs = nowMs;
    setCanvasCursor(raycastRunnerAtClientPos(e.clientX, e.clientY) ? 'pointer' : '');
  };

  window.addEventListener('pointerdown', onWindowPointerDown);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointermove', onWindowPointerMove);

  // Kick off render loop
  if (isSoftwareGl) {
    tick(performance.now());
  } else {
    frameId = requestAnimationFrame(tick);
  }

  return {
    startRun,
    launchFromLobby,
    skipLaunchCutscene,
    pauseRun,
    beginResumeCountdown,
    resumeRun,
    reviveRun,
    finalizeRunFromSaveMe,
    returnToTitle,
    setLoadingPreview,
    setRunnerCharacter,
    setWardrobePreview,
    setPowerUpLevels,
    setUpgrades,
    triggerFlirtReaction,
    setBaseMultiplier,
    setHudSiniTarget,
    inputMoveLeft,
    inputMoveRight,
    inputJump,
    inputSlide,
    inputDoubleTap,
    getState: () => gameState,
    getSnapshot: buildSnapshot,
    setGraphicsQuality: (pref: GraphicsQualityPreference) => {
      graphicsPreference = pref;
      saveGraphicsQualityPreference(pref);
      startupProbeDone = true;
      const next = resolveEffectiveProfile(autoPerfProfile, pref);
      applyQualityProfile(next);
      return next;
    },
    getGraphicsStatus: () => {
      const snap = fpsWatchdog.getSnapshot();
      return {
        preference: graphicsPreference,
        autoTier: autoPerfProfile.tier,
        activeTier: perfProfile.tier,
        pixelRatio: snap.pixelRatio,
        shadowsEnabled: snap.shadowsEnabled,
        trafficDrawDistance: snap.trafficDrawDistance,
        particleScale: snap.particleScale,
        estimatedFps: snap.estimatedFps,
      };
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointerdown', onWindowPointerDown);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointermove', onWindowPointerMove);
      clearDynamicEntities();
      for (const pooledAgelgel of surpriseBoxMeshPool) {
        disposeAgelgelInstanceMaterials(pooledAgelgel);
        scene.remove(pooledAgelgel);
      }
      surpriseBoxMeshPool.length = 0;
      obstaclePools.clear();
      trafficSystem?.dispose();
      kitchenStage.dispose();
      if (stolenPouch.parent) {
        stolenPouch.parent.remove(stolenPouch);
      }
      disposeRigSubtree(runnerRig.root);
      disposeRigSubtree(auntieRig.root);
      pouchGeo.dispose();
      pouchKnotGeo.dispose();
      pouchMat.dispose();
      pouchTieMat.dispose();
      skyDome.geometry.dispose();
      (skyDome.material as THREE.Material).dispose();
      skyDomeTex.dispose();
      primaryStarLayer.geometry.dispose();
      (primaryStarLayer.material as THREE.Material).dispose();
      secondaryStarLayer.geometry.dispose();
      (secondaryStarLayer.material as THREE.Material).dispose();
      starDotTex.dispose();
      moonDisc.geometry.dispose();
      (moonDisc.material as THREE.Material).dispose();
      moonTex.dispose();
      (moonHalo.material as THREE.Material).dispose();
      particleGeo.dispose();
      particleMat.dispose();
      for (const p of particlePool) {
        (p.mesh.material as THREE.Material).dispose();
      }
      glowRingGeo.dispose();
      for (const ring of glowRingPool) {
        ring.material.dispose();
      }
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      disposeAgelgelCache(textures);
      disposeStackedBurlapCache(textures);
      disposeWorldTextures(textures);
      shockwaveRingGeo.dispose();
      shockwaveRingMat.dispose();
      shockwaveDomeGeo.dispose();
      shockwaveDomeMat.dispose();
      if (scene.environment) {
        scene.environment.dispose();
        scene.environment = null;
      }
      renderer.dispose();
    },
  };
}
