import type { User } from 'firebase/auth';
import { AU, createTutorialSteps, ENM, SK, ST, UP } from './data';
import {
  changeCloudIdPassword,
  clearCloudSyncCacheForUser,
  flushCloudUserSave,
  getCloudAccountIdFromUser,
  isCloudAuthSupported,
  isCloudIdPasswordUser,
  loadCloudUserSave,
  scheduleCloudUserSave,
  signInWithCloudGoogle,
  signInWithCloudIdPassword,
  signOutCloudGoogle,
  signUpWithCloudIdPassword,
  subscribeCloudAuth,
  subscribeCloudUserProfile,
} from './cloudSync';
import { getGunCsvTier } from './csvTier';
import { BASE_GUN_COUNT, createGunIcon, drawGun, G, getGunMagSpec, getReloadMode, setCustomGuns } from './guns';
import { PerfGovernor } from './devicePerf';
import {
  findNearestAmbushSpot,
  findTriggeredJumpPad,
  getMapFloorHeight,
  getStageStructures,
  hasAmbushCover,
  hasLineOfSight,
  isEntityUnderCover,
  MAX_VIEW_DISTANCE,
  pointHitsMapStructures,
  raycastMapStructures,
  resolveCircleMapStructures,
} from './mapStructures';
import {
  getWeatherAtmosphere,
  getWeatherDetectScale,
  getWeatherEnemySightRadius,
  getWeatherSightLimit,
  WEATHER_OPTIONS,
} from './mapWorld3d';
import {
  BALISONG_TRICK_NAMES,
  createMeleeIcon,
  drawMelee2D,
  getBalisongTrickResultGrip,
  getMeleeById,
  MELEE_WEAPONS,
} from './melee';
import {
  calcGrenadeDamage,
  getGrenadeById,
  GRENADE_WEAPONS,
} from './grenades';
import { AdminEvent, AuthResult, net, OpenPvpRoom, PvpEvent, UserRole } from './net';
import { createRenderer3D, WORLD_H, WORLD_W } from './renderer3d';
import { sound } from './sound';
import {
  DailyMissionState,
  DailyMissionType,
  drawRankTaggedNick,
  getDailyMissionsForDate,
  getForgeUpgradeCost,
  getGradePassives,
  getGunGradeKey,
  getRankForXp,
  getRankIconUrl,
  GRADE_META,
  GRADE_ORDER,
  isWeaponGrade,
  nextWeaponGrade,
  normalizeDailyMissionState,
  WeaponGrade,
} from './progression';
import {
  AllyBulletFx,
  BulletEntity,
  BulletKind,
  ChatMessage,
  CustomGunDef,
  DamageNumber,
  DebrisFx,
  EnemyBulletEntity,
  EnemyEntity,
  ExplosionFx,
  GrenadeAimPreview,
  GunDef,
  GunPart,
  MeleeDef,
  OrbEntity,
  PassiveMods,
  PeerPresence,
  PlayerState,
  ProjectileShape,
  ProjectileTrail,
  ProjectileTrait,
  PvpTeamId,
  PvpTeamMode,
  RoomPeerInfo,
  SaveData,
  SceneMode,
  ShellFx,
  SmokeFx,
  SpectateCamState,
  StuckBulletEntity,
  WeaponAnimState,
  WeatherMode,
} from './types';

const MAX_AI_BOTS = 6;
type AiBotTraitId = 'sniper' | 'rusher' | 'skirmisher' | 'juggernaut' | 'assassin' | 'commander';
interface AiBotTraitSpec {
  traitId: AiBotTraitId;
  traitLabel: string;
  shortTag: string;
  prefDistMult: number;
  spMult: number;
  hpMult: number;
  dmMult: number;
  rmMult: number;
  dashFreq: number;
  jumpFreq: number;
  strafeWeight: number;
  aimTurnRate: number;
  jitterMult: number;
  coopTendency: number;
  gankTendency: number;
  prefersLowHp: boolean;
  prefersLeader: boolean;
  prefersHighGround: boolean;
}

const AI_BOT_PROFILES: ReadonlyArray<{
  id: string;
  nk: string;
  sk: string;
  au: string;
  m: string;
  color: string;
} & AiBotTraitSpec> = [
  {
    id: 'ai-1',
    nk: '🤖 AI 알파',
    sk: 'robot',
    au: 'volt',
    m: 'katana',
    color: '#4cc9f0',
    traitId: 'sniper',
    traitLabel: '정밀 저격형',
    shortTag: '저격',
    prefDistMult: 1.38,
    spMult: 0.96,
    hpMult: 0.95,
    dmMult: 1.08,
    rmMult: 1.04,
    dashFreq: 0.7,
    jumpFreq: 0.6,
    strafeWeight: 0.44,
    aimTurnRate: 7.4,
    jitterMult: 0.48,
    coopTendency: 0.55,
    gankTendency: 0.68,
    prefersLowHp: false,
    prefersLeader: true,
    prefersHighGround: true,
  },
  {
    id: 'ai-2',
    nk: '🤖 AI 브라보',
    sk: 'ninja',
    au: 'fire',
    m: 'karambit',
    color: '#ff6b6b',
    traitId: 'rusher',
    traitLabel: '광폭 돌격형',
    shortTag: '돌격',
    prefDistMult: 0.58,
    spMult: 1.15,
    hpMult: 1.02,
    dmMult: 1.03,
    rmMult: 0.96,
    dashFreq: 1.85,
    jumpFreq: 1.5,
    strafeWeight: 0.75,
    aimTurnRate: 6.4,
    jitterMult: 1.12,
    coopTendency: 0.45,
    gankTendency: 0.88,
    prefersLowHp: true,
    prefersLeader: false,
    prefersHighGround: false,
  },
  {
    id: 'ai-3',
    nk: '🤖 AI 찰리',
    sk: 'red',
    au: 'ice',
    m: 'balisong',
    color: '#ffd166',
    traitId: 'skirmisher',
    traitLabel: '기동 유격형',
    shortTag: '유격',
    prefDistMult: 0.95,
    spMult: 1.08,
    hpMult: 0.98,
    dmMult: 1.0,
    rmMult: 0.92,
    dashFreq: 1.35,
    jumpFreq: 2.3,
    strafeWeight: 0.78,
    aimTurnRate: 6.0,
    jitterMult: 1.05,
    coopTendency: 0.88,
    gankTendency: 0.72,
    prefersLowHp: false,
    prefersLeader: false,
    prefersHighGround: false,
  },
  {
    id: 'ai-4',
    nk: '🤖 AI 델타',
    sk: 'blue',
    au: 'toxic',
    m: 'fireaxe',
    color: '#4cd964',
    traitId: 'juggernaut',
    traitLabel: '중장갑 탱커',
    shortTag: '탱커',
    prefDistMult: 0.76,
    spMult: 0.9,
    hpMult: 1.32,
    dmMult: 1.0,
    rmMult: 1.02,
    dashFreq: 0.55,
    jumpFreq: 0.45,
    strafeWeight: 0.4,
    aimTurnRate: 5.4,
    jitterMult: 0.95,
    coopTendency: 0.8,
    gankTendency: 0.52,
    prefersLowHp: false,
    prefersLeader: false,
    prefersHighGround: false,
  },
  {
    id: 'ai-5',
    nk: '🤖 AI 에코',
    sk: 'skull',
    au: 'dark',
    m: 'longsword',
    color: '#c084fc',
    traitId: 'assassin',
    traitLabel: '암살 잠행형',
    shortTag: '암살',
    prefDistMult: 0.68,
    spMult: 1.12,
    hpMult: 0.92,
    dmMult: 1.09,
    rmMult: 0.97,
    dashFreq: 1.5,
    jumpFreq: 1.25,
    strafeWeight: 0.68,
    aimTurnRate: 7.2,
    jitterMult: 0.72,
    coopTendency: 0.28,
    gankTendency: 0.84,
    prefersLowHp: true,
    prefersLeader: false,
    prefersHighGround: false,
  },
  {
    id: 'ai-6',
    nk: '🤖 AI 폭스',
    sk: 'gold',
    au: 'halo',
    m: 'zweihander',
    color: '#f97316',
    traitId: 'commander',
    traitLabel: '고지대 제압형',
    shortTag: '고지대',
    prefDistMult: 1.12,
    spMult: 1.02,
    hpMult: 1.08,
    dmMult: 1.06,
    rmMult: 0.98,
    dashFreq: 1.1,
    jumpFreq: 1.4,
    strafeWeight: 0.58,
    aimTurnRate: 6.8,
    jitterMult: 0.78,
    coopTendency: 0.42,
    gankTendency: 0.86,
    prefersLowHp: false,
    prefersLeader: true,
    prefersHighGround: true,
  },
];
import {
  formatWeaponSkinEntry,
  getEquippedSkinFromMap,
  getGunSkinKey,
  getMeleeSkinKey,
  getWeaponSkinPrice,
  mergeWeaponSkins,
  parseWeaponSkinEntry,
  sanitizeWeaponSkins,
  WEAPON_SKIN_MAP,
  WEAPON_SKINS,
  WeaponSkinId,
} from './weaponSkins';

interface RemoteSmoothState {
  peer: string;
  x: number;
  y: number;
  z: number;
  a: number;
  pitch: number;
  tx: number;
  ty: number;
  tz: number;
  ta: number;
  tpitch: number;
  vx: number;
  vy: number;
  lastPacketAt: number;
  updatedAt: number;
  hp: number;
  mx: number;
  g: number;
  sk: string;
  au: string;
  m: string;
  lv: number;
  k: number;
  invuln: number;
  alive: number;
  slot: 'gun' | 'melee' | 'grenade';
  wg?: WeaponGrade | null;
  ax?: number;
  team?: PvpTeamId;
  stealth?: number;
  nk: string;
}

function fitGun2D(
  g: GunDef,
  maxW: number,
  maxH: number,
  maxWorldSc = 4.6
): { midX: number; midY: number; worldSc: number; drawSc: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const part of g.a) {
    const pts = part[1];
    for (let i = 0; i < pts.length; i += 2) {
      const px = pts[i];
      const py = pts[i + 1];
      if (part[2] !== 'bipod') {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
      }
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  if (!Number.isFinite(minX)) {
    minX = -15;
    maxX = 25;
  }
  if (!Number.isFinite(minY)) {
    minY = -10;
    maxY = 12;
  }
  const spanX = Math.max(18, maxX - minX);
  const spanY = Math.max(10, maxY - minY);
  const worldSc = Math.min(maxWorldSc, maxW / spanX, maxH / spanY);
  return {
    midX: (minX + maxX) * 0.5,
    midY: (minY + maxY) * 0.5,
    worldSc,
    drawSc: worldSc / (g.z || 0.85),
  };
}

function fitMelee2D(
  mw: MeleeDef,
  maxW: number,
  maxH: number,
  maxWorldSc = 3.2
): { midX: number; midY: number; worldSc: number; drawSc: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const part of mw.parts) {
    const pts = part[1];
    for (let i = 0; i < pts.length; i += 2) {
      const px = pts[i];
      const py = pts[i + 1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 36;
  }
  if (!Number.isFinite(minY)) {
    minY = -8;
    maxY = 8;
  }
  const spanX = Math.max(18, maxX - minX);
  const spanY = Math.max(10, maxY - minY);
  const worldSc = Math.min(maxWorldSc, maxW / spanX, maxH / spanY);
  return {
    midX: (minX + maxX) * 0.5,
    midY: (minY + maxY) * 0.5,
    worldSc,
    drawSc: worldSc / (mw.z || 1),
  };
}

function drawGrenade2DIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sc: number,
  grenadeId: string | undefined,
  t = 0
): void {
  const gr = getGrenadeById(grenadeId);
  ctx.save();
  ctx.translate(cx, cy);
  if (gr.fx === 'shockwave' || gr.fx === 'redwave') {
    const pulse = 0.85 + Math.sin(t * 5) * 0.15;
    ctx.strokeStyle = gr.bandColor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(1.2, 1.5 * sc);
    ctx.beginPath();
    ctx.arc(0, 0.5 * sc, 9.2 * sc * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Fuse neck + cap + pin ring
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-1.8 * sc, -7.2 * sc, 3.6 * sc, 3.0 * sc);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-2.6 * sc, -8.2 * sc, 5.2 * sc, 1.6 * sc);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = Math.max(1, 1.2 * sc);
  ctx.beginPath();
  ctx.arc(3.4 * sc, -6.5 * sc, 1.9 * sc, 0, Math.PI * 2);
  ctx.stroke();
  // Lever spoon
  ctx.fillStyle = gr.fx === 'normal' ? '#c2b96d' : gr.bandColor;
  ctx.beginPath();
  ctx.roundRect(-5.8 * sc, -6.8 * sc, 1.9 * sc, 8.2 * sc, 0.8 * sc);
  ctx.fill();
  // Rounded RGN body
  ctx.fillStyle = gr.bodyColor;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = Math.max(0.9, 1.0 * sc);
  ctx.beginPath();
  ctx.roundRect(-4.6 * sc, -4.4 * sc, 9.2 * sc, 9.8 * sc, 3.8 * sc);
  ctx.fill();
  ctx.stroke();
  // Glowing tier band
  ctx.fillStyle = gr.bandColor;
  ctx.fillRect(-4.4 * sc, -0.7 * sc, 8.8 * sc, 2.5 * sc);
  ctx.restore();
}

interface RemotePvpBullet {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  c: string;
  w: number;
  kind: BulletKind;
  expl: number;
  l: number;
  trail: { x: number; y: number; z?: number }[];
  projShape?: ProjectileShape;
  projParts?: GunPart[];
  projColor?: string;
  projScale?: number;
  projSpin?: number;
  projTrail?: ProjectileTrail;
  projTraits?: ProjectileTrait[];
  grenadeId?: string;
  grenadeFx?: 'normal' | 'shockwave' | 'redwave';
}

interface AiBot {
  id: string;
  nk: string;
  x: number;
  y: number;
  z: number;
  vz: number;
  vx: number;
  vy: number;
  ang: number;
  pitch: number;
  hp: number;
  mx: number;
  lv: number;
  xp: number;
  need: number;
  gp: number;
  tier: number;
  cd: number;
  meleeCd: number;
  dashCd: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  jumpCd: number;
  jumpCount: number;
  sk: string;
  au: string;
  m: string;
  slot: 'gun' | 'melee';
  k: number;
  deaths: number;
  alive: boolean;
  respawnT: number;
  invulnT: number;
  dm: number;
  rm: number;
  sp: number;
  ar: number;
  cr: number;
  ex: number;
  xb: number;
  shotCount: number;
  strafeDir: number;
  strafeT: number;
  hurtT: number;
  ammo: number;
  maxAmmo: number;
  reloadT: number;
  upStep: number;
  explKbCd: number;
  hadTarget: boolean;
  reactT: number;
  burstT: number;
  burstPauseT: number;
  stillT: number;
  team?: PvpTeamId;
  trait: AiBotTraitSpec;
  highPeakSeed: number;
  isStealth: boolean;
  stealthT: number;
  stealthCd: number;
  stealthSpotX: number | null;
  stealthSpotY: number | null;
  targetNick: string;
}

interface AiPvpBullet {
  ownerId: string;
  ownerNick: string;
  gunId: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  d: number;
  crit: number;
  knock: number;
  bl: number;
  kind: BulletKind;
  l: number;
  hitIds: Set<string>;
  fromStealth?: boolean;
}

export interface UIButtonSpec {
  id: string;
  label: string;
  sub?: string;
  iconDataUrl?: string;
  rankIconUrl?: string;
  swatch?: string;
  swatchInner?: string | null;
  tierColor?: string;
  tierLabel?: string;
  selected?: boolean;
  equipped?: boolean;
  primary?: boolean;
  disabled?: boolean;
  width?: number;
  onClick: () => void;
}

export interface UIOverlayState {
  visible: boolean;
  variant: 'modal' | 'main' | 'win' | 'panel' | 'shop' | 'codex';
  title?: string;
  body?: string;
  notice?: string;
  form?: 'login' | 'signup' | 'nick' | 'pw' | 'addFriend' | 'joinCode' | 'serverUrl';
  helpContent?: boolean;
  showVolume?: boolean;
  pvpTeamInputs?: {
    red: number;
    blue: number;
    isRoom?: boolean;
    maxEach?: number;
  };
  rows: (UIButtonSpec | UIButtonSpec[])[];
}

const MAX_ORBS = 120;
const MAX_JUMPS = 1;
const TOTAL_GUNS = BASE_GUN_COUNT; // 132
const CODEX_PAGES = Math.ceil(TOTAL_GUNS / 20); // 7
const sn = (x: string, n: number): string => (x.length > n ? `${x.slice(0, n)}…` : x);

function detectDesktopPointer(): boolean {
  try {
    const fine = window.matchMedia?.('(pointer: fine)').matches || window.matchMedia?.('(any-pointer: fine)').matches;
    const hover = window.matchMedia?.('(hover: hover)').matches;
    return Boolean(fine || hover || typeof window.ontouchstart === 'undefined');
  } catch {
    return true;
  }
}

export class GunEvolutionEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private r3d = createRenderer3D();
  private onOverlay: (state: UIOverlayState) => void;
  private rafId = 0;
  private last = 0;

  W = 800;
  H = 600;
  private cam2X = 0;
  private cam2Y = 0;

  scene: SceneMode = 'menu';
  V3 = false;
  V3OK = false;
  FPSM = true;
  FPSA = false;
  autoFire = true;
  survivalMode = false;

  bestLv = 1;
  best = 0;
  cp = 0;
  stg = 1;
  maxStg = 1;
  COINS = 0;
  OWN: { s: string[]; a: string[]; m: string[]; g: string[] } = { s: ['base'], a: ['none'], m: ['m9'], g: ['rgn'] };
  EQ: { s: string; a: string; m: string; g: string } = { s: 'base', a: 'none', m: 'm9', g: 'rgn' };
  private shopTab = 0;
  private shopPreview: { s: string; a: string; m: string; g: string } = { s: 'base', a: 'none', m: 'm9', g: 'rgn' };
  private shopNotice = '';
  private shopRot = 0;
  FR: string[] = [];
  SEEN = new Set<number>([0]);
  CUSTOM_GUNS: CustomGunDef[] = [];
  equippedCustomGunId: string | null = null;
  ACCOUNT_XP = 0;
  DAILY_MISSIONS: DailyMissionState = normalizeDailyMissionState(null);
  GUN_GRADES: Record<string, WeaponGrade> = {};
  WEAPON_SKINS: Record<string, string> = {};
  private shopWeaponMode: 'gun' | 'melee' = 'gun';
  private shopWeaponGi = 0;
  private shopWeaponMeleeId = 'm9';
  private shopWeaponListPage = 0;
  private shopWeaponSkinPreview: WeaponSkinId | null = null;
  private forgeSelectedGi = 0;
  private forgeFilter: 'all' | 'custom' | 'upgradable' | 'fg' = 'all';
  private forgePreviewGrade: WeaponGrade | null = null;
  private forgeBusy = false;
  private missionBusy = false;
  private appliedWeaponGrade: WeaponGrade | null = null;
  TDN = 0;
  NICK = '';
  UD: string | null = null;
  ROLE: UserRole = 'user';
  CAN_CLAIM_ADMIN = false;
  ACC: 'out' | 'check' | 'in' = 'out';
  SAVEST: '' | 'ok' | 'fail' = '';
  private NMS: Record<string, string> = {};
  private LACCT: string | null = null;
  private LTS = 0;
  private DIRTY = false;
  private saveTimer: number | null = null;
  private cloudUser: User | null = null;
  private cloudAuthBusy = false;

  P!: PlayerState;
  E: EnemyEntity[] = [];
  B: BulletEntity[] = [];
  O: OrbEntity[] = [];
  EB: EnemyBulletEntity[] = [];
  F: ExplosionFx[] = [];
  SH: ShellFx[] = [];
  SM: SmokeFx[] = [];
  SB: StuckBulletEntity[] = [];
  DB: DebrisFx[] = [];
  DN: DamageNumber[] = [];
  AQ: AllyBulletFx[] = [];
  private AQT = new Map<string, number>();

  t = 0;
  kills = 0;
  private sp = 0;
  private banner = 0;
  private bannerT = '';
  private bannerG = 0;
  private bannerSlot: 'gun' | 'melee' | 'grenade' = 'gun';
  private bannerWeaponId = '';
  private bannerWeaponName = '';
  private bossW = 0;
  private killFeed: {
    name: string;
    count: number;
    color: string;
    boss: boolean;
    t: number;
    maxT: number;
    weaponSlot?: 'gun' | 'melee' | 'grenade';
    gunId?: number;
    weaponId?: string;
    weaponName?: string;
  }[] = [];
  private pend = 0;
  paused = false;
  over = false;
  started = false;
  private WON = 0;
  private RUN = 0;
  private PAID = 0;
  private LAST = 0;
  private CT = 0;

  private PZ = 0;
  private PVZ = 0;
  private jumpCount = 0;
  private jumpBufferT = 0;
  private jumpTouchId = -1;
  private bhopChain = 0;
  private bhopGraceT = 0;
  private jumpPadCd = 0;
  private RC = 0;
  private HURT = 0;
  private TB = 1;
  private NT = 0;
  private NTM = 0;

  private dashTimer = 0;
  private dashCd = 0;
  private dashVx = 0;
  private dashVy = 0;
  private dashComboTimer = 0;
  private extVx = 0;
  private extVy = 0;
  private dashGhosts: { x: number; y: number; life: number }[] = [];
  private passiveDashMult = 1;
  private passiveJumpMult = 1;
  private passiveGravMult = 1;
  private passiveReloadMult = 1;
  private passiveCoinMult = 1;
  private passiveAuraFx: ('toxic' | 'volt')[] = [];
  private auraFxTimer = 0;
  private aiAuraTimers = new Map<string, number>();
  private ffaPacts = new Set<string>();
  private ffaPactExpiry = new Map<string, number>();
  private ffaFocusTargetId: string | null = null;
  private ffaFocusUntil = 0;
  private ffaFocusAttackers = new Set<string>();
  private ffaAutoDiploCd = 8.0;
  private pendingFfaInviteBotId: string | null = null;
  private pendingFfaInviteUntil = 0;

  private reloadTimer = 0;
  private reloadDur = 1.3;
  private reloadStage = 0;

  private activeSlot: 'gun' | 'melee' | 'grenade' = 'gun';
  private grenadeCount = 1;
  private grenadeCd = 0;
  private grenadeThrowT = 0;
  private grenadeAiming = false;
  private meleeCd = 0;
  private meleeSwingDur = 0.28;
  private meleeDrawStage = 0;
  private meleeTrickStage = 0;
  private meleeRecoverStage = 0;
  private meleeSwingStage = 0;
  private meleeTrickCycle = 0;
  private meleeSlashFx: { x: number; y: number; a: number; arc: number; range: number; c: string; t: number; maxT: number }[] = [];

  private weaponAnim: WeaponAnimState = this.createWeaponAnim(0);
  private boltStage = 4;
  private pendingShellAng: number | null = null;
  private targetCylSpin = 0;
  private gatlingVel = 0;
  private recoilRecoverPitch = 0;
  private shake2d = 0;
  private hitMarkerT = 0;
  private hitMarkerMaxT = 0.16;
  private hitMarkerKind: 'hit' | 'crit' | 'kill' = 'hit';
  private perf = new PerfGovernor();

  private TUT = 0;
  private TS = 0;
  private TX = 0;
  private TLAST: { x: number; y: number } | null = null;
  private TSP = 0;
  private ORBC = 0;
  private TUTS = createTutorialSteps(
    () => this.TX,
    () => this.kills,
    () => this.ORBC,
    () => this.P.lv,
    () => this.paused,
    () => this.P.tier
  );

  private GVI = 0;
  private GVR = 0;

  private RCODE = '';
  private HOSTF = false;
  private GOT = 0;
  private LN = -1;
  private inRoom = false;
  private roomMode: 'coop' | 'pvp' = 'coop';
  private codeBackMode: 'coop' | 'pvp' = 'coop';
  pvpMode = false;
  private pvpRespawnT = 0;
  private pvpInvulnT = 0;
  private pvpSupplyCd = 0;
  private pvpDeaths = 0;
  private pvpSendT = 0;
  private lastSentPvp = { x: 0, y: 0, z: 0, a: 0, pitch: 0 };
  private prevPosX = WORLD_W / 2;
  private prevPosY = WORLD_H / 2;
  private actualVx = 0;
  private actualVy = 0;
  private remoteSmooth = new Map<string, RemoteSmoothState>();
  private remoteBullets: RemotePvpBullet[] = [];
  private bulletHitPeers = new WeakMap<BulletEntity, Set<string>>();
  private enemyLastAi = new WeakMap<EnemyEntity, string>();
  private enemyLastWeapon = new WeakMap<EnemyEntity, { slot: 'gun' | 'melee' | 'grenade'; gunId: number; weaponId?: string }>();

  private coopAiCount = 3;
  private pvpAiCount = 3;
  private roomAiCount = 0;
  private soloPvpMode = false;
  private soloCoopAiCount = 0;
  private pvpTeamMode: PvpTeamMode = 'ffa';
  private pvpTeamASize = 2;
  private pvpTeamBSize = 2;
  private pvpMyTeam: PvpTeamId = 'red';
  private pvpTeamMap: Record<string, PvpTeamId> = {};
  private pvpTeamScores: { red: number; blue: number } = { red: 0, blue: 0 };
  private weatherMode: WeatherMode = 'clear';
  private aiBots: AiBot[] = [];
  private aiPvpBullets: AiPvpBullet[] = [];
  private remoteCoopBots: RoomPeerInfo[] = [];
  private aiSendT = 0;
  private aiCoopSyncT = 0;

  private deathCamElapsed = 0;
  private deathCamMode: 'self' | 'target' = 'self';
  private deathCamManual = false;
  private deathKillerId = '';
  private deathKillerNick = '';
  private deathOrigin = { x: WORLD_W / 2, y: WORLD_H / 2, z: 0, ang: -Math.PI / 2, pitch: 0 };
  private spectateIdx = 0;
  private spectateSwitchRect: { x: number; y: number; w: number; h: number } | null = null;
  private aiDeathOrigins = new Map<string, { x: number; y: number; z: number; ang: number; pitch: number; t: number }>();

  private chatMessages: ChatMessage[] = [];
  private chatError: string | null = null;
  private chatInputActive = false;
  private aiChatPending = false;
  private aiChatPendingCount = 0;
  private aiChatLastAt = 0;
  private aiAmbientChatT = 8.0;
  private aiSituationalChatAt = -20;

  private K: Record<string, number> = {};
  private js: { id: number; sx: number; sy: number; x: number; y: number } | null = null;
  private lk: { id: number; x: number; y: number } | null = null;
  private FIRE = false;
  private FIREID = -1;
  private mouseFire = false;
  private touchFire = false;
  private keyFire = false;
  private fireTriggerReleased = true;
  private burstRemaining = 0;
  private burstTimer = 0;
  private hudClickActive = false;
  private ADS = false;
  private adsAmt = 0;
  private isSprinting = false;
  private sprintAmt = 0;
  private sprintToggle = false;
  private FAIM = false;
  private FAT: number | null = null;
  private FAPITCH: number | null = null;
  private MOUSE = detectDesktopPointer();
  private lastDesktopMatch = detectDesktopPointer();
  private lastTouchTime = 0;
  private MX = 0;
  private MY = 0;
  private NOLOCK = false;
  private WASLOCK = false;

  private MB = Array.from({ length: 16 }, (_, i) => ({
    u: Math.random(),
    v: Math.random(),
    vx: (Math.random() - 0.5) * 50,
    vy: (Math.random() - 0.5) * 50,
    r: 8 + Math.random() * 14,
    c: ['#f77f9b', '#ffb703', '#e63946'][i % 3],
  }));

  private iconCache = new Map<string, string>();
  private meleeIconCache = new Map<string, string>();
  private unsubLobby: (() => void) | null = null;
  private unsubRoom: (() => void) | null = null;
  private unsubAdmin: (() => void) | null = null;
  private unsubPvp: (() => void) | null = null;
  private unsubRoomError: (() => void) | null = null;
  private unsubCloudAuth: (() => void) | null = null;
  private unsubCloudSave: (() => void) | null = null;
  private winTimer: number | null = null;
  private lobbyDebounce: number | null = null;
  private menuSeq = 0;
  private lastLobbyFriendSig = '';
  private lastRoomSig = '';
  private roomNotice = '';
  private serverCfgBackTarget: 'login' | 'acct' | 'social' | 'pvp' = 'login';

  private onOpenAdmin?: () => void;
  private onAdminNotice?: (notice: { title: string; body: string }) => void;
  private onChatUpdate?: (msgs: ChatMessage[], err?: string | null) => void;
  private onRequestOpenChat?: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    onOverlay: (state: UIOverlayState) => void,
    hooks?: {
      onOpenAdmin?: () => void;
      onAdminNotice?: (notice: { title: string; body: string }) => void;
      onChatUpdate?: (msgs: ChatMessage[], err?: string | null) => void;
      onRequestOpenChat?: () => void;
    }
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.onOverlay = onOverlay;
    this.onOpenAdmin = hooks?.onOpenAdmin;
    this.onAdminNotice = hooks?.onAdminNotice;
    this.onChatUpdate = hooks?.onChatUpdate;
    this.onRequestOpenChat = hooks?.onRequestOpenChat;
  }

  mount(): () => void {
    this.lastDesktopMatch = detectDesktopPointer();
    this.MOUSE = this.lastDesktopMatch;
    this.rs();
    this.initPlayerState();
    this.loadLocalSave();
    void this.bootstrapStartup();
    this.V3OK = this.r3d.init();
    try {
      this.V3 = this.V3OK && localStorage.getItem('gunevo_3d') !== '0';
      this.FPSM = localStorage.getItem('gunevo_fps') !== '0';
      this.autoFire = localStorage.getItem('gunevo_autofire') !== '0';
      this.survivalMode = localStorage.getItem('gunevo_survival') === '1';
      const savedWeather = localStorage.getItem('gunevo_weather') as WeatherMode | null;
      if (savedWeather && WEATHER_OPTIONS.some((o) => o.id === savedWeather)) {
        this.weatherMode = savedWeather;
      }
    } catch {
      this.V3 = this.V3OK;
    }

    const onResize = () => this.rs();
    const onPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
    const onPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
    const onPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
    const onTouchStart = (e: TouchEvent) => {
      this.lastTouchTime = performance.now();
      this.MOUSE = false;
      if (this.started && !this.paused && !this.over && e.cancelable) {
        e.preventDefault();
      }
    };
    const onTouchMove = () => {
      this.lastTouchTime = performance.now();
      this.MOUSE = false;
    };
    const onTouchEnd = (e: TouchEvent) => {
      this.lastTouchTime = performance.now();
      this.MOUSE = false;
      if (this.started && !this.paused && !this.over && e.cancelable) {
        e.preventDefault();
      }
    };
    const onDocTouchStart = () => {
      this.lastTouchTime = performance.now();
      this.MOUSE = false;
    };
    const onMouseDown = (e: MouseEvent) => this.handleMouseDown(e);
    const onMouseUp = (e: MouseEvent) => this.handleMouseUp(e);
    const onWinMouseUp = (e: MouseEvent) => this.handleMouseUp(e);
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    const onKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
    const onBlur = () => {
      this.K = {};
      this.clearInputs();
    };
    const onDocPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') {
        this.lastTouchTime = performance.now();
        this.MOUSE = false;
        return;
      }
      if (this.isSyntheticTouchMouse(e)) return;
      if (!detectDesktopPointer() && e.buttons === 0) return;
      const wasMouse = this.MOUSE;
      this.MOUSE = true;
      const r = this.canvas.getBoundingClientRect();
      this.MX = e.clientX - r.left;
      this.MY = e.clientY - r.top;
      if (wasMouse && this.started && !this.paused && !this.over) {
        this.syncMouseButtons(e.buttons);
      }
    };
    const onDocPointerDown = (e: PointerEvent) => {
      sound.unlock();
      if (e.pointerType !== 'mouse') {
        this.lastTouchTime = performance.now();
        this.MOUSE = false;
      } else if (!this.isSyntheticTouchMouse(e)) {
        this.MOUSE = true;
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (this.isSyntheticTouchMouse(e)) return;
      if (this.chatInputActive) return;
      const target = e.target as HTMLElement | null;
      if (target && target !== this.canvas && !this.canvas.contains(target)) return;
      if (this.MOUSE && detectDesktopPointer()) {
        this.NOLOCK = false;
        this.lockMouse();
      }
    };
    const onLockError = () => {
      // Do not permanently disable lock on temporary error
    };
    const onLockChange = () => {
      if (document.pointerLockElement === this.canvas) {
        this.WASLOCK = true;
        this.MOUSE = true;
      } else {
        if (
          !this.chatInputActive &&
          !(this.pvpMode && this.pvpRespawnT > 0) &&
          this.WASLOCK &&
          this.started &&
          !this.paused &&
          !this.over &&
          this.FPSM &&
          this.V3 &&
          this.V3OK
        ) {
          this.pauseGame();
        }
        this.WASLOCK = false;
      }
    };
    const onPageHide = () => this.persist(true);
    const onVisibility = () => {
      if (document.hidden) this.persist(true);
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('blur', onBlur);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    this.canvas.addEventListener('pointermove', onPointerMove);
    this.canvas.addEventListener('pointerup', onPointerUp);
    this.canvas.addEventListener('pointercancel', onPointerUp);
    this.canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', onTouchMove, { passive: true });
    this.canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    this.canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });
    this.canvas.addEventListener('mousedown', onMouseDown);
    this.canvas.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mouseup', onWinMouseUp);
    this.canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('touchstart', onDocTouchStart, { passive: true, capture: true });
    document.addEventListener('pointermove', onDocPointerMove, true);
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('click', onDocClick);
    document.addEventListener('pointerlockerror', onLockError);
    document.addEventListener('pointerlockchange', onLockChange);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);

    this.saveTimer = window.setInterval(() => {
      if (this.DIRTY) {
        this.DIRTY = false;
        this.persist();
      }
    }, 2500);

    net.connectSocket();
    this.unsubCloudAuth = subscribeCloudAuth(({ ready, user }) => {
      if (!ready || this.cloudAuthBusy) return;
      if (user) {
        if (!this.cloudUser || this.cloudUser.uid !== user.uid) {
          void this.handleCloudUserSignedIn(user, false);
        }
      } else if (this.cloudUser) {
        this.unsubCloudSave?.();
        this.unsubCloudSave = null;
        this.cloudUser = null;
      }
    });
    this.unsubLobby = net.onLobbyPeers((peers) => {
      if (this.lobbyDebounce !== null) window.clearTimeout(this.lobbyDebounce);
      this.lobbyDebounce = window.setTimeout(() => {
        if (this.scene !== 'social') return;
        const sig = peers
          .filter((p) => !p.isMe && p.presence?.gid && this.FR.includes(p.presence.gid))
          .map((p) => `${p.presence.gid}:${p.presence.rc || ''}:${p.presence.rmode || ''}`)
          .sort()
          .join('|');
        if (sig === this.lastLobbyFriendSig) return;
        this.lastLobbyFriendSig = sig;
        void this.social();
      }, 300);
    });
    this.unsubRoom = net.onRoomPeers((peers) => {
      if (!this.inRoom) return;
      this.syncPeersToSmooth(peers);
      const me = peers.find((p) => p.isMe);
      if (me) {
        this.HOSTF = Boolean(me.presence?.h);
      }
      const hostPeer = peers.find((p) => p.presence?.h);
      const hpGo = hostPeer?.presence?.go ?? 0;
      const hostTriggeredStart = Boolean(
        hostPeer &&
          hpGo > this.GOT &&
          (hostPeer.presence?.st === 'play' || Date.now() - hpGo < 15000)
      );
      const anyPlaying = peers.some((p) => !p.isMe && p.presence?.st === 'play');
      if (this.scene === 'room' && (hostTriggeredStart || anyPlaying)) {
        this.GOT = hpGo || Date.now();
        const refPeer = hostPeer || peers.find((p) => !p.isMe && p.presence?.st === 'play');
        if (refPeer?.presence?.stg) {
          this.stg = Math.max(1, Math.min(ST.length, Math.floor(refPeer.presence.stg)));
        }
        if (refPeer?.presence?.ai != null && !this.HOSTF) {
          this.roomAiCount = Math.max(0, Math.min(MAX_AI_BOTS, Math.floor(refPeer.presence.ai)));
        }
        if (!this.HOSTF && refPeer?.presence) {
          this.syncTeamConfigFromHost(refPeer.presence);
          this.syncEnvFromHost(refPeer.presence);
        }
        this.start();
        return;
      }
      if (this.HOSTF && this.roomMode === 'pvp' && this.pvpTeamMode === 'team') {
        if (this.ensureHostTeamMap()) {
          const myPeer = net.getMyPeerId();
          const myT = myPeer ? this.pvpTeamMap[myPeer] || this.pvpMyTeam : this.pvpMyTeam;
          this.pvpMyTeam = myT;
          net.updateRoomPresence({
            tm: this.pvpTeamMode,
            tA: this.pvpTeamASize,
            tB: this.pvpTeamBSize,
            tmap: { ...this.pvpTeamMap },
            team: myT,
          });
        }
      }
      if (!this.HOSTF && hostPeer?.presence) {
        this.syncEnvFromHost(hostPeer.presence);
      }
      if (this.scene === 'room') {
        if (hostPeer?.presence?.stg && !this.HOSTF) {
          this.stg = Math.max(1, Math.min(ST.length, Math.floor(hostPeer.presence.stg)));
        }
        if (hostPeer?.presence && !this.HOSTF && this.roomMode === 'pvp') {
          this.syncTeamConfigFromHost(hostPeer.presence);
        }
        this.roomScreen();
      }
    });

    this.unsubRoomError = net.onRoomError((ev) => {
      if (!this.inRoom) return;
      const expected = `${this.roomMode === 'pvp' ? 'p-' : 'g-'}${this.RCODE}`;
      if (ev.room !== expected) return;
      const wasPvp = this.roomMode === 'pvp';
      this.leaveRoom();
      if (wasPvp) void this.pvpLobbyScreen(ev.error);
      else void this.social(ev.error);
    });

    this.unsubPvp = net.onPvpEvent((ev) => this.handlePvpEvent(ev));

    this.unsubAdmin = net.onAdminEvent((ev: AdminEvent) => {
      if (ev.type === 'admin_announce') {
        this.onAdminNotice?.({ title: `📢 관리자 공지 (${ev.byNick})`, body: ev.message });
      } else if (ev.type === 'admin_sync') {
        this.unpack(ev.save, true, true);
        this.saveLocalOnly();
        if (ev.message) {
          this.onAdminNotice?.({ title: '🎁 관리자 업데이트', body: ev.message });
        }
        if (this.scene === 'menu') this.title();
        else if (this.scene === 'shop') this.shop(this.shopTab);
        else if (this.scene === 'forge') this.forgeScreen();
        else if (this.scene === 'missions') this.missionsScreen();
        else if (this.scene === 'codex') this.codex();
        else if (this.scene === 'gunview') this.gunView(this.GVI);
        else if (this.scene === 'acct') this.account(ev.message);
      } else if (ev.type === 'admin_role') {
        this.ROLE = ev.role === 'admin' ? 'admin' : 'user';
        this.CAN_CLAIM_ADMIN = false;
        if (ev.message) {
          this.onAdminNotice?.({ title: '👑 권한 변경', body: ev.message });
        }
        if (this.scene === 'menu') this.title();
        else if (this.scene === 'acct') this.account(ev.message);
      } else if (ev.type === 'admin_room_closed') {
        if (this.inRoom) {
          const wasPvp = this.roomMode === 'pvp';
          this.inRoom = false;
          this.pvpMode = false;
          this.RCODE = '';
          this.started = false;
          this.paused = false;
          this.remoteSmooth.clear();
          this.remoteBullets = [];
          if (wasPvp) void this.pvpLobbyScreen(ev.reason);
          else void this.social(ev.reason);
        }
      } else if (ev.type === 'admin_ai_job') {
        const job = ev.job;
        if (job.status === 'completed' && job.gun) {
          this.onAdminNotice?.({
            title: job.granted ? '🎁 AI 총기 설계·자동 지급 완료' : '🤖 AI 총기 설계 완료',
            body: job.granted
              ? `"${job.gun.n}" 3D 모델이 완성되어 ${job.targetNick || job.targetUserId}에게 자동 지급되었어요.`
              : `"${job.gun.n}" 3D 모델이 완성되어 AI 작업함에 저장되었어요.`,
          });
        } else if (job.status === 'failed' && job.error) {
          this.onAdminNotice?.({
            title: '⚠️ AI 총기 설계 실패',
            body: job.error,
          });
        }
      } else if (ev.type === 'admin_kicked') {
        this.inRoom = false;
        this.pvpMode = false;
        this.RCODE = '';
        this.started = false;
        this.paused = false;
        this.over = false;
        this.remoteSmooth.clear();
        this.remoteBullets = [];
        this.UD = null;
        this.ROLE = 'user';
        this.CAN_CLAIM_ADMIN = false;
        this.ACC = 'out';
        this.onAdminNotice?.({ title: '⚡ 접속 종료', body: ev.reason });
        this.loginScreen(ev.reason);
      }
    });

    this.title();
    this.last = performance.now();
    const tick = (ts: number) => {
      const rawMs = ts - this.last;
      const dt = Math.min(0.05, rawMs / 1000 || 0);
      this.last = ts;
      if (this.started && !this.paused && !this.over && this.perf.recordFrame(rawMs)) {
        this.resizeGlBuffer();
      }
      const bgmMode = !this.started
        ? 'menu'
        : this.pvpMode
        ? 'pvp'
        : this.E.some((e) => e.boss)
        ? 'boss'
        : 'combat';
      const bgmDucked = this.paused || this.over || (this.pvpMode && this.pvpRespawnT > 0);
      sound.setMusicMode(bgmMode, bgmDucked);
      if (this.started && !this.paused && !this.over) {
        this.step(dt);
      } else if (this.started && !this.paused && this.over) {
        this.deathCamElapsed += dt;
        this.stepDebrisAndSmoke(dt);
      }
      this.draw();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(this.rafId);
      if (this.saveTimer !== null) clearInterval(this.saveTimer);
      if (this.winTimer !== null) clearTimeout(this.winTimer);
      if (this.lobbyDebounce !== null) clearTimeout(this.lobbyDebounce);
      this.unsubLobby?.();
      this.unsubRoom?.();
      this.unsubAdmin?.();
      this.unsubPvp?.();
      this.unsubRoomError?.();
      this.unsubCloudAuth?.();
      this.unsubCloudSave?.();
      this.unsubCloudSave = null;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onBlur);
      this.canvas.removeEventListener('pointerdown', onPointerDown);
      this.canvas.removeEventListener('pointermove', onPointerMove);
      this.canvas.removeEventListener('pointerup', onPointerUp);
      this.canvas.removeEventListener('pointercancel', onPointerUp);
      this.canvas.removeEventListener('touchstart', onTouchStart);
      this.canvas.removeEventListener('touchmove', onTouchMove);
      this.canvas.removeEventListener('touchend', onTouchEnd);
      this.canvas.removeEventListener('touchcancel', onTouchEnd);
      this.canvas.removeEventListener('mousedown', onMouseDown);
      this.canvas.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mouseup', onWinMouseUp);
      this.canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('touchstart', onDocTouchStart, true);
      document.removeEventListener('pointermove', onDocPointerMove, true);
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('pointerlockerror', onLockError);
      document.removeEventListener('pointerlockchange', onLockChange);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  private resizeGlBuffer(): void {
    const glDpr = this.perf.getGlDpr();
    const tw = Math.max(1, Math.round(this.W * glDpr));
    const th = Math.max(1, Math.round(this.H * glDpr));
    if (this.r3d.glc.width !== tw || this.r3d.glc.height !== th) {
      this.r3d.glc.width = tw;
      this.r3d.glc.height = th;
    }
  }

  private rs(): void {
    const D = this.perf.getCanvasDpr();
    const r = this.canvas.getBoundingClientRect();
    this.W = Math.max(1, r.width);
    this.H = Math.max(1, r.height);
    this.canvas.width = Math.max(1, Math.round(this.W * D));
    this.canvas.height = Math.max(1, Math.round(this.H * D));
    this.resizeGlBuffer();
    this.ctx.setTransform(D, 0, 0, D, 0, 0);
    const desktopNow = detectDesktopPointer();
    if (desktopNow !== this.lastDesktopMatch) {
      this.lastDesktopMatch = desktopNow;
      this.MOUSE = desktopNow;
      if (!desktopNow && document.pointerLockElement === this.canvas) {
        try {
          document.exitPointerLock();
        } catch {
          // ignore
        }
      }
    }
  }

  private initPlayerState(): void {
    this.P = {
      x: WORLD_W / 2,
      y: WORLD_H / 2,
      r: 13,
      hp: 130,
      mx: 130,
      sp: 170,
      xp: 0,
      lv: 1,
      need: 6,
      dm: 1,
      rm: 1,
      ex: 0,
      pi: 0,
      mg: 90,
      cd: 0,
      tier: 0,
      ang: -Math.PI / 2,
      pitch: 0,
      gp: 0,
      cr: 0,
      cm: 2,
      rg: 0,
      ls: 0,
      ar: 0,
      bs: 1,
      bz: 1,
      xb: 0,
      sl: 0,
      bn: 0,
      xm: 1,
      mm: 1,
      shotCount: 0,
    };
    this.E = [];
    this.B = [];
    this.O = [];
    this.EB = [];
    this.F = [];
    this.SH = [];
    this.SM = [];
    this.SB = [];
    this.DB = [];
    this.DN = [];
    this.AQ = [];
    this.remoteBullets = [];
    this.aiBots = [];
    this.aiPvpBullets = [];
    this.remoteCoopBots = [];
    this.WON = 0;
    this.RUN = 0;
    this.PAID = 0;
    this.LAST = 0;
    this.CT = 0;
    this.PZ = 0;
    this.PVZ = 0;
    this.jumpCount = 0;
    this.jumpBufferT = 0;
    this.jumpTouchId = -1;
    this.bhopChain = 0;
    this.bhopGraceT = 0;
    this.jumpPadCd = 0;
    this.ADS = false;
    this.adsAmt = 0;
    this.hitMarkerT = 0;
    this.mouseFire = false;
    this.touchFire = false;
    this.keyFire = false;
    this.hudClickActive = false;
    this.FIRE = false;
    this.FIREID = -1;
    this.isSprinting = false;
    this.sprintAmt = 0;
    this.sprintToggle = false;
    this.dashTimer = 0;
    this.dashCd = 0;
    this.dashComboTimer = 0;
    this.extVx = 0;
    this.extVy = 0;
    this.dashGhosts = [];
    this.reloadTimer = 0;
    this.reloadStage = 0;
    this.activeSlot = 'gun';
    this.grenadeCount = getGrenadeById(this.EQ.g).count;
    this.grenadeCd = 0;
    this.grenadeThrowT = 0;
    this.grenadeAiming = false;
    this.meleeCd = 0;
    this.meleeDrawStage = 0;
    this.meleeTrickStage = 0;
    this.meleeRecoverStage = 0;
    this.meleeSwingStage = 0;
    this.meleeTrickCycle = 0;
    this.meleeSlashFx = [];
    this.MX = this.W / 2;
    this.MY = this.H / 2;
    this.t = 0;
    this.kills = 0;
    this.sp = 0;
    this.banner = 0;
    this.bannerT = '';
    this.bannerG = 0;
    this.bannerSlot = 'gun';
    this.bannerWeaponId = '';
    this.bannerWeaponName = '';
    this.bossW = 0;
    this.killFeed = [];
    this.pend = 0;
    this.paused = false;
    this.over = false;
    this.pvpMode = Boolean((this.inRoom && this.roomMode === 'pvp') || this.soloPvpMode);
    this.pvpRespawnT = 0;
    this.pvpInvulnT = this.pvpMode ? 1.8 : 0;
    this.pvpSupplyCd = 2.5;
    this.pvpDeaths = 0;
    this.pvpSendT = 0;
    this.pvpTeamScores = { red: 0, blue: 0 };
    this.aiSendT = 0;
    this.aiCoopSyncT = 0;
    this.deathCamElapsed = 0;
    this.deathCamMode = 'self';
    this.deathCamManual = false;
    this.deathKillerId = '';
    this.deathKillerNick = '';
    this.spectateIdx = 0;
    this.spectateSwitchRect = null;
    this.aiDeathOrigins.clear();
    this.aiAmbientChatT = 7.0;
    this.aiSituationalChatAt = -12;
    this.aiChatPendingCount = 0;
    this.aiChatPending = false;
    this.ffaPacts.clear();
    this.ffaPactExpiry.clear();
    this.ffaFocusTargetId = null;
    this.ffaFocusUntil = 0;
    this.ffaFocusAttackers.clear();
    this.ffaAutoDiploCd = 8.5;
    this.pendingFfaInviteBotId = null;
    this.pendingFfaInviteUntil = 0;
    if (this.pvpMode && this.inRoom && this.HOSTF && this.pvpTeamMode === 'team') {
      this.ensureHostTeamMap();
    }
    if (this.pvpMode && this.soloPvpMode && this.pvpTeamMode === 'team') {
      const myT = this.pvpMyTeam;
      const otherT: PvpTeamId = myT === 'red' ? 'blue' : 'red';
      const allyNeed = Math.max(0, (myT === 'red' ? this.pvpTeamASize : this.pvpTeamBSize) - 1);
      const foeNeed = Math.max(1, myT === 'red' ? this.pvpTeamBSize : this.pvpTeamASize);
      const soloMap: Record<string, PvpTeamId> = {};
      let aiIdx = 0;
      for (let i = 0; i < allyNeed && aiIdx < MAX_AI_BOTS; i++) {
        soloMap[AI_BOT_PROFILES[aiIdx].id] = myT;
        aiIdx++;
      }
      for (let i = 0; i < foeNeed && aiIdx < MAX_AI_BOTS; i++) {
        soloMap[AI_BOT_PROFILES[aiIdx].id] = otherT;
        aiIdx++;
      }
      this.pvpTeamMap = soloMap;
    }
    if (this.pvpMode) {
      this.P.hp = 180;
      this.P.mx = 180;
      const sp = this.pickPvpSpawn(this.isTeamMode() ? this.getMyTeam() : undefined);
      this.P.x = sp.x;
      this.P.y = sp.y;
      this.PZ = getMapFloorHeight(this.stg, sp.x, sp.y, 0, this.P.r);
    }
    this.appliedWeaponGrade = null;
    this.applyLoadoutPassives();
    const aiSpawnCount = this.soloPvpMode
      ? this.pvpTeamMode === 'team'
        ? Math.max(1, Math.min(MAX_AI_BOTS, Math.max(0, this.pvpTeamASize + this.pvpTeamBSize - 1)))
        : Math.max(1, Math.min(MAX_AI_BOTS, this.pvpAiCount || 1))
      : this.inRoom && this.HOSTF
      ? Math.max(0, Math.min(MAX_AI_BOTS, this.roomAiCount))
      : !this.inRoom
      ? Math.max(0, Math.min(MAX_AI_BOTS, this.soloCoopAiCount))
      : 0;
    if (aiSpawnCount > 0) {
      this.spawnAiBots(aiSpawnCount, this.pvpMode);
    }
    this.prevPosX = this.P.x;
    this.prevPosY = this.P.y;
    this.actualVx = 0;
    this.actualVy = 0;
    let startTier = 0;
    if (!this.TUT && this.equippedCustomGunId) {
      const cgIdx = this.CUSTOM_GUNS.findIndex((cg) => cg.cid === this.equippedCustomGunId);
      if (cgIdx >= 0 && G[BASE_GUN_COUNT + cgIdx]) {
        startTier = BASE_GUN_COUNT + cgIdx;
      }
    }
    this.P.tier = startTier;
    this.applyWeaponGradePassives(this.getGunGrade(startTier));
    this.syncGunAmmo(startTier);
    this.resetWeaponAnim(startTier);
    this.cam2X = this.P.x - this.W / 2;
    this.cam2Y = this.P.y - this.H / 2;
  }

  private getCombinedPassives(skinId: string, auraId: string): {
    dmMult: number;
    rmMult: number;
    spMult: number;
    mgMult: number;
    bsMult: number;
    bzMult: number;
    xmMult: number;
    dashMult: number;
    jumpMult: number;
    gravMult: number;
    reloadMult: number;
    coinMult: number;
    mx: number;
    ar: number;
    cr: number;
    cm: number;
    rg: number;
    ls: number;
    pi: number;
    xb: number;
    sl: number;
    bn: number;
    mm: number;
    auraFx: ('toxic' | 'volt')[];
  } {
    const sk = SK.find((s) => s.id === skinId) || SK[0];
    const au = AU.find((a) => a.id === auraId) || AU[0];
    const mods: PassiveMods[] = [sk.passive || {}, au.passive || {}];
    const out = {
      dmMult: 1,
      rmMult: 1,
      spMult: 1,
      mgMult: 1,
      bsMult: 1,
      bzMult: 1,
      xmMult: 1,
      dashMult: 1,
      jumpMult: 1,
      gravMult: 1,
      reloadMult: 1,
      coinMult: 1,
      mx: 0,
      ar: 0,
      cr: 0,
      cm: 0,
      rg: 0,
      ls: 0,
      pi: 0,
      xb: 0,
      sl: 0,
      bn: 0,
      mm: 0,
      auraFx: [] as ('toxic' | 'volt')[],
    };
    for (const m of mods) {
      if (m.dmMult) out.dmMult *= m.dmMult;
      if (m.rmMult) out.rmMult *= m.rmMult;
      if (m.spMult) out.spMult *= m.spMult;
      if (m.mgMult) out.mgMult *= m.mgMult;
      if (m.bsMult) out.bsMult *= m.bsMult;
      if (m.bzMult) out.bzMult *= m.bzMult;
      if (m.xmMult) out.xmMult *= m.xmMult;
      if (m.dashMult) out.dashMult *= m.dashMult;
      if (m.jumpMult) out.jumpMult *= m.jumpMult;
      if (m.gravMult) out.gravMult *= m.gravMult;
      if (m.reloadMult) out.reloadMult *= m.reloadMult;
      if (m.coinMult) out.coinMult *= m.coinMult;
      if (m.mx) out.mx += m.mx;
      if (m.ar) out.ar += m.ar;
      if (m.cr) out.cr += m.cr;
      if (m.cm) out.cm += m.cm;
      if (m.rg) out.rg += m.rg;
      if (m.ls) out.ls += m.ls;
      if (m.pi) out.pi += m.pi;
      if (m.xb) out.xb += m.xb;
      if (m.sl) out.sl += m.sl;
      if (m.bn) out.bn += m.bn;
      if (m.mm) out.mm += m.mm;
      if (m.auraFx && !out.auraFx.includes(m.auraFx)) out.auraFx.push(m.auraFx);
    }
    return out;
  }

  private applyLoadoutPassives(): void {
    const p = this.getCombinedPassives(this.EQ.s, this.EQ.a);
    this.P.dm *= p.dmMult;
    this.P.rm *= p.rmMult;
    this.P.sp *= p.spMult;
    this.P.mg *= p.mgMult;
    this.P.bs *= p.bsMult;
    this.P.bz *= p.bzMult;
    this.P.xm *= p.xmMult;
    this.P.mx += p.mx;
    this.P.hp = this.P.mx;
    this.P.ar = Math.min(0.6, this.P.ar + p.ar);
    this.P.cr += p.cr;
    this.P.cm += p.cm;
    this.P.rg += p.rg;
    this.P.ls += p.ls;
    this.P.pi += p.pi;
    this.P.xb += p.xb;
    this.P.sl += p.sl;
    this.P.bn += p.bn;
    this.P.mm = (this.P.mm || 1) + p.mm;

    this.passiveDashMult = p.dashMult;
    this.passiveJumpMult = p.jumpMult;
    this.passiveGravMult = p.gravMult;
    this.passiveReloadMult = p.reloadMult;
    this.passiveCoinMult = p.coinMult;
    this.passiveAuraFx = p.auraFx;
    this.auraFxTimer = 0.6;
  }

  private awardCombatCoins(base: number): number {
    if (base <= 0) return 0;
    const bonus = Math.max(1, Math.round(base * (this.passiveCoinMult || 1)));
    this.RUN += bonus;
    this.COINS += bonus;
    this.DIRTY = true;
    return bonus;
  }

  private getLoadoutPassiveSummary(skinId: string, auraId: string): string {
    const sk = SK.find((s) => s.id === skinId) || SK[0];
    const au = AU.find((a) => a.id === auraId) || AU[0];
    return `스킨(${sk.n}): ${sk.passiveShort || '없음'} · 오라(${au.n}): ${au.passiveShort || '없음'}`;
  }

  private getEffectiveMagSpec(g: GunDef): { mag: number; reloadDur: number } {
    const base = getGunMagSpec(g);
    const relMult = this.passiveReloadMult || 1;
    const reloadDur = Math.max(0.35, +(base.reloadDur * relMult).toFixed(2));
    const mult = this.P?.mm ?? 1;
    if (mult <= 1.001) return { mag: base.mag, reloadDur };
    const pctBonus = Math.round(base.mag * (mult - 1));
    const stepBonus = Math.max(1, Math.round((mult - 1) / 0.3));
    return {
      mag: base.mag + Math.max(pctBonus, stepBonus),
      reloadDur,
    };
  }

  private syncGunAmmo(tier: number): void {
    const spec = this.getEffectiveMagSpec(G[tier] || G[0]);
    this.P.maxAmmo = spec.mag;
    this.P.ammo = spec.mag;
    this.reloadTimer = 0;
    this.reloadStage = 0;
    if (this.weaponAnim) {
      this.weaponAnim.reloading = false;
      this.weaponAnim.reloadT = 0;
    }
  }

  private createWeaponAnim(tier = 0): WeaponAnimState {
    const g = G[tier] || G[0];
    return {
      shotT: 9,
      cycleDur: Math.max(0.08, g.r),
      recoil: 0,
      boltBack: g.mech === 'open' ? 0.78 : 0,
      boltLift: 0,
      handReach: 0,
      cylSpin: 0,
      hammerBack: 0,
      barrelSpin: 0,
      actionType: g.mech,
      reloadT: 0,
      reloading: false,
      meleeId: this.EQ?.m || 'm9',
      meleeSwingT: 0,
      meleeDrawT: 0,
      meleeTrickT: 0,
      meleeRecoverT: 0,
      meleeCombo: 0,
      meleeGrip: 'normal',
      meleeTrickKind: 0,
      activeSlot: this.activeSlot || 'gun',
      grenadeId: this.EQ?.g || 'rgn',
      grenadeThrowT: 0,
      grenadeAiming: false,
      grenadeCount: this.grenadeCount,
      gunSkin: this.getGunSkin(tier),
      meleeSkin: this.getMeleeSkin(this.EQ?.m || 'm9'),
    };
  }

  private resetWeaponAnim(tier = 0): void {
    this.weaponAnim = this.createWeaponAnim(tier);
    this.boltStage = 4;
    this.pendingShellAng = null;
    this.targetCylSpin = 0;
    this.gatlingVel = 0;
  }

  private syncCustomGunsRegistry(): void {
    setCustomGuns(this.CUSTOM_GUNS);
    this.iconCache.clear();
    this.r3d.invalidateCustomGuns();
    if (this.equippedCustomGunId && !this.CUSTOM_GUNS.some((cg) => cg.cid === this.equippedCustomGunId)) {
      this.equippedCustomGunId = null;
    }
  }

  private getGunGrade(gi: number): WeaponGrade | null {
    const g = G[gi];
    if (!g) return null;
    return this.GUN_GRADES[getGunGradeKey(g)] || null;
  }

  private getGunSkin(gi: number): WeaponSkinId | null {
    const g = G[gi];
    if (!g) return null;
    return getEquippedSkinFromMap(this.WEAPON_SKINS, getGunSkinKey(g));
  }

  private getMeleeSkin(meleeId: string): WeaponSkinId | null {
    if (!meleeId) return null;
    return getEquippedSkinFromMap(this.WEAPON_SKINS, getMeleeSkinKey(meleeId));
  }

  private getWeaponSkinEntry(weaponKey: string): { owned: WeaponSkinId[]; equipped: WeaponSkinId | null } {
    return parseWeaponSkinEntry(this.WEAPON_SKINS[weaponKey]);
  }

  private syncWeaponAnimSkins(): void {
    if (!this.weaponAnim) return;
    const tier = this.P ? this.P.tier : 0;
    this.weaponAnim.gunSkin = this.getGunSkin(tier);
    this.weaponAnim.meleeSkin = this.getMeleeSkin(this.weaponAnim.meleeId || this.EQ?.m || 'm9');
  }

  private applyWeaponGradePassives(nextGrade: WeaponGrade | null): void {
    if (!this.P) return;
    const prev = this.appliedWeaponGrade;
    if (prev === nextGrade) return;
    if (prev) {
      const oldP = getGradePassives(prev);
      this.P.dm /= oldP.dmMult;
      this.P.rm = Math.max(0.25, this.P.rm / oldP.rmMult);
      this.P.cr = Math.max(0, this.P.cr - oldP.crBonus);
      this.P.cm = Math.max(1.5, this.P.cm - oldP.cmBonus);
      this.P.mm = Math.max(1, (this.P.mm || 1) - oldP.mmBonus);
      this.P.pi = Math.max(0, this.P.pi - oldP.piBonus);
      this.P.bs = Math.max(0.4, this.P.bs / oldP.bsMult);
      this.P.xb = Math.max(0, this.P.xb - oldP.xbBonus);
      this.P.sl = Math.max(0, this.P.sl - oldP.slBonus);
    }
    if (nextGrade) {
      const gp = getGradePassives(nextGrade);
      this.P.dm *= gp.dmMult;
      this.P.rm = Math.max(0.25, this.P.rm * gp.rmMult);
      this.P.cr += gp.crBonus;
      this.P.cm += gp.cmBonus;
      this.P.mm = (this.P.mm || 1) + gp.mmBonus;
      this.P.pi += gp.piBonus;
      this.P.bs *= gp.bsMult;
      this.P.xb += gp.xbBonus;
      this.P.sl += gp.slBonus;
    }
    this.appliedWeaponGrade = nextGrade;
  }

  private recordMissionProgress(type: DailyMissionType, amount = 1): void {
    if (this.TUT || amount <= 0) return;
    const norm = normalizeDailyMissionState(this.DAILY_MISSIONS);
    const defs = getDailyMissionsForDate(norm.dateKey);
    let changed = norm.dateKey !== this.DAILY_MISSIONS.dateKey;
    for (const def of defs) {
      if (def.type !== type) continue;
      const prev = norm.progress[def.id] || 0;
      const next = Math.min(def.target * 2, prev + amount);
      if (next !== prev) {
        norm.progress[def.id] = next;
        changed = true;
      }
    }
    this.DAILY_MISSIONS = norm;
    if (changed) this.DIRTY = true;
  }

  private getUnclaimedMissionCount(): number {
    const norm = normalizeDailyMissionState(this.DAILY_MISSIONS);
    this.DAILY_MISSIONS = norm;
    const defs = getDailyMissionsForDate(norm.dateKey);
    const claimedSet = new Set(norm.claimed);
    let cnt = 0;
    for (const def of defs) {
      if (!claimedSet.has(def.id) && (norm.progress[def.id] || 0) >= def.target) {
        cnt++;
      }
    }
    return cnt;
  }

  private saveLocalOnly(): void {
    try {
      localStorage.setItem('gunevo_save', JSON.stringify(this.pack()));
      localStorage.setItem('gunevo_seen', JSON.stringify([...this.SEEN]));
      localStorage.setItem('gunevo_stage', String(this.maxStg));
      localStorage.setItem('gunevo_selected_stg', String(this.stg));
    } catch {
      // ignore
    }
  }

  private pack(): SaveData {
    return {
      acct: this.UD,
      tut: this.TDN,
      nick: this.NICK,
      coins: this.COINS,
      own: this.OWN,
      eq: this.EQ,
      friends: this.FR,
      seen: [...this.SEEN],
      best: this.best,
      bestLv: this.bestLv,
      maxStg: this.maxStg,
      customGuns: this.CUSTOM_GUNS,
      equippedCustomGunId: this.equippedCustomGunId,
      accountXp: this.ACCOUNT_XP,
      dailyMissions: normalizeDailyMissionState(this.DAILY_MISSIONS),
      gunGrades: { ...this.GUN_GRADES },
      weaponSkins: sanitizeWeaponSkins(this.WEAPON_SKINS, this.CUSTOM_GUNS),
      ts: Date.now(),
    };
  }

  private normalizeOwnEq(
    ownRaw: { s?: unknown; a?: unknown; m?: unknown; g?: unknown } | null | undefined,
    eqRaw: { s?: unknown; a?: unknown; m?: unknown; g?: unknown } | null | undefined
  ): { own: { s: string[]; a: string[]; m: string[]; g: string[] }; eq: { s: string; a: string; m: string; g: string } } {
    const sList = Array.isArray(ownRaw?.s)
      ? ownRaw!.s.filter((x): x is string => typeof x === 'string' && SK.some((k) => k.id === x))
      : [];
    const aList = Array.isArray(ownRaw?.a)
      ? ownRaw!.a.filter((x): x is string => typeof x === 'string' && AU.some((k) => k.id === x))
      : [];
    const mList = Array.isArray(ownRaw?.m)
      ? ownRaw!.m.filter((x): x is string => typeof x === 'string' && MELEE_WEAPONS.some((k) => k.id === x))
      : [];
    const gList = Array.isArray(ownRaw?.g)
      ? ownRaw!.g.filter((x): x is string => typeof x === 'string' && GRENADE_WEAPONS.some((k) => k.id === x))
      : [];
    if (!sList.includes('base')) sList.unshift('base');
    if (!aList.includes('none')) aList.unshift('none');
    if (!mList.includes('m9')) mList.unshift('m9');
    if (!gList.includes('rgn')) gList.unshift('rgn');
    const eqS = typeof eqRaw?.s === 'string' && sList.includes(eqRaw.s) ? eqRaw.s : 'base';
    const eqA = typeof eqRaw?.a === 'string' && aList.includes(eqRaw.a) ? eqRaw.a : 'none';
    const eqM = typeof eqRaw?.m === 'string' && mList.includes(eqRaw.m) ? eqRaw.m : 'm9';
    const eqG = typeof eqRaw?.g === 'string' && gList.includes(eqRaw.g) ? eqRaw.g : 'rgn';
    return {
      own: { s: [...new Set(sList)], a: [...new Set(aList)], m: [...new Set(mList)], g: [...new Set(gList)] },
      eq: { s: eqS, a: eqA, m: eqM, g: eqG },
    };
  }

  private unpack(d: Partial<SaveData> | null | undefined, fromCloud = false, forceOverride = false): void {
    if (!d) return;
    const cloudNorm = this.normalizeOwnEq(d.own, d.eq);
    if (forceOverride) {
      this.COINS = Math.max(0, d.coins || 0);
      this.OWN = cloudNorm.own;
      this.EQ = cloudNorm.eq;
      this.FR = Array.isArray(d.friends) ? d.friends : [];
      this.NICK = d.nick || this.NICK;
      this.TDN = d.tut ? 1 : 0;
      const seenArr = Array.isArray(d.seen) && d.seen.length > 0 ? d.seen : [0];
      this.SEEN = new Set<number>(seenArr);
      this.best = d.best || 0;
      this.bestLv = d.bestLv || 1;
      this.maxStg = Math.max(1, Math.min(ST.length, d.maxStg || 1));
      if (this.stg > this.maxStg) this.stg = this.maxStg;
      this.LTS = d.ts || Date.now();
    } else {
      const keep = fromCloud && this.LACCT === this.UD && this.LTS > (d.ts || 0);
      const localOwn = this.normalizeOwnEq(this.OWN, this.EQ);
      if (!keep) {
        const sameUserOrGuest = !fromCloud || !this.LACCT || this.LACCT === this.UD;
        if (fromCloud && sameUserOrGuest) {
          const mergedS = [...new Set([...cloudNorm.own.s, ...localOwn.own.s])];
          const mergedA = [...new Set([...cloudNorm.own.a, ...localOwn.own.a])];
          const mergedM = [...new Set([...cloudNorm.own.m, ...localOwn.own.m])];
          const mergedG = [...new Set([...cloudNorm.own.g, ...localOwn.own.g])];
          this.OWN = { s: mergedS, a: mergedA, m: mergedM, g: mergedG };
          this.EQ = {
            s: mergedS.includes(localOwn.eq.s) && localOwn.eq.s !== 'base' ? localOwn.eq.s : cloudNorm.eq.s,
            a: mergedA.includes(localOwn.eq.a) && localOwn.eq.a !== 'none' ? localOwn.eq.a : cloudNorm.eq.a,
            m: mergedM.includes(localOwn.eq.m) && localOwn.eq.m !== 'm9' ? localOwn.eq.m : cloudNorm.eq.m,
            g: mergedG.includes(localOwn.eq.g) && localOwn.eq.g !== 'rgn' ? localOwn.eq.g : cloudNorm.eq.g,
          };
          this.COINS = Math.max(d.coins || 0, this.COINS);
        } else {
          this.COINS = d.coins || 0;
          this.OWN = cloudNorm.own;
          this.EQ = cloudNorm.eq;
        }
        this.FR = d.friends || [];
        this.NICK = d.nick || this.NICK;
        this.TDN = d.tut || this.TDN;
        if (fromCloud) {
          (d.seen || []).forEach((v) => this.SEEN.add(v));
          this.best = Math.max(this.best, d.best || 0);
          this.bestLv = Math.max(this.bestLv, d.bestLv || 1);
          this.maxStg = Math.max(this.maxStg, Math.min(ST.length, d.maxStg || 1));
        }
      }
      if (!fromCloud || keep) {
        (d.seen || []).forEach((v) => this.SEEN.add(v));
        this.best = Math.max(this.best, d.best || 0);
        this.bestLv = Math.max(this.bestLv, d.bestLv || 1);
        this.maxStg = Math.max(this.maxStg, Math.min(ST.length, d.maxStg || 1));
      }
    }

    const incomingCustom = Array.isArray(d.customGuns) ? d.customGuns : [];
    const sameAcct = !this.LACCT || this.LACCT === this.UD;
    if (forceOverride) {
      this.CUSTOM_GUNS = incomingCustom;
    } else if (fromCloud) {
      this.CUSTOM_GUNS = incomingCustom.length > 0 ? incomingCustom : sameAcct ? this.CUSTOM_GUNS : [];
    } else if (!this.UD) {
      this.CUSTOM_GUNS = incomingCustom;
    }
    const eqCgCandidate =
      typeof d.equippedCustomGunId === 'string'
        ? d.equippedCustomGunId
        : forceOverride
        ? null
        : this.equippedCustomGunId;
    this.equippedCustomGunId =
      eqCgCandidate && this.CUSTOM_GUNS.some((cg) => cg.cid === eqCgCandidate) ? eqCgCandidate : null;

    const incomingGrades: Record<string, WeaponGrade> = {};
    if (d.gunGrades && typeof d.gunGrades === 'object') {
      for (const [k, v] of Object.entries(d.gunGrades)) {
        if (isWeaponGrade(v)) incomingGrades[k] = v;
      }
    }
    if (forceOverride) {
      this.GUN_GRADES = incomingGrades;
    } else if (fromCloud && sameAcct) {
      const merged: Record<string, WeaponGrade> = { ...this.GUN_GRADES };
      for (const [k, v] of Object.entries(incomingGrades)) {
        const prevIdx = merged[k] ? GRADE_ORDER.indexOf(merged[k]) : -1;
        const nextIdx = GRADE_ORDER.indexOf(v);
        if (nextIdx > prevIdx) merged[k] = v;
      }
      this.GUN_GRADES = merged;
    } else {
      this.GUN_GRADES = incomingGrades;
    }

    const incXp = Math.max(0, Math.floor(Number(d.accountXp) || 0));
    if (forceOverride) {
      this.ACCOUNT_XP = incXp;
    } else if (fromCloud && sameAcct) {
      this.ACCOUNT_XP = Math.max(this.ACCOUNT_XP, incXp);
    } else {
      this.ACCOUNT_XP = incXp;
    }

    const incMissions = normalizeDailyMissionState(d.dailyMissions);
    if (forceOverride || !fromCloud || !sameAcct) {
      this.DAILY_MISSIONS = incMissions;
    } else {
      const localMissions = normalizeDailyMissionState(this.DAILY_MISSIONS);
      const defs = getDailyMissionsForDate(incMissions.dateKey);
      const mergedProg: Record<string, number> = {};
      for (const def of defs) {
        const mv = Math.max(localMissions.progress[def.id] || 0, incMissions.progress[def.id] || 0);
        if (mv > 0) mergedProg[def.id] = mv;
      }
      this.DAILY_MISSIONS = {
        dateKey: incMissions.dateKey,
        progress: mergedProg,
        claimed: [...new Set([...localMissions.claimed, ...incMissions.claimed])],
      };
    }

    const incomingWeaponSkins = sanitizeWeaponSkins(d.weaponSkins, this.CUSTOM_GUNS);
    if (forceOverride) {
      this.WEAPON_SKINS = incomingWeaponSkins;
    } else if (fromCloud && sameAcct) {
      this.WEAPON_SKINS = mergeWeaponSkins(this.WEAPON_SKINS, incomingWeaponSkins, true);
    } else {
      this.WEAPON_SKINS = incomingWeaponSkins;
    }

    this.syncCustomGunsRegistry();
    this.meleeIconCache.clear();
    this.shopPreview = { ...this.EQ };
    this.weaponAnim.meleeId = this.EQ.m;
    this.syncWeaponAnimSkins();
    this.stg = Math.min(Math.max(this.stg, 1), ST.length);
  }

  private async bootstrapStartup(): Promise<void> {
    await this.restoreAuthSession();
    if (!this.UD) {
      net.joinLobby({ v: 1, gid: null, nk: this.NICK || '플레이어', ax: this.ACCOUNT_XP });
    }
    const invite = net.getInitialRoomInvite();
    if (invite && !this.started && !this.inRoom && (this.scene === 'menu' || this.scene === 'social' || this.scene === 'pvp')) {
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('room');
        cleanUrl.searchParams.delete('mode');
        window.history.replaceState({}, '', cleanUrl.toString());
      } catch {
        // ignore
      }
      await this.joinExistingRoom(invite.code, invite.mode, 'lobby');
    }
  }

  private async restoreAuthSession(): Promise<void> {
    const res = await net.restoreSession();
    if (!res?.id) return;
    this.UD = res.id;
    this.ROLE = res.role === 'admin' ? 'admin' : 'user';
    this.CAN_CLAIM_ADMIN = false;
    this.ACC = 'in';
    this.unpack(res.save, true);
    this.NICK = this.NICK || res.nick || this.UD;
    this.LACCT = this.UD;
    net.joinLobby({ v: 1, gid: this.UD, nk: this.NICK, ax: this.ACCOUNT_XP });
    this.persist();
    await this.refreshNames();
    if (this.scene === 'menu') this.title();
    else if (this.scene === 'shop') this.shop(this.shopTab);
    else if (this.scene === 'forge') this.forgeScreen();
    else if (this.scene === 'missions') this.missionsScreen();
    else if (this.scene === 'acct') this.account();
  }

  private formatCloudErrorMessage(err: unknown): string {
    const raw = err instanceof Error ? err.message : String(err);
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.includes('Quota exceeded')) {
          return '클라우드 일일 무료 할당량이 초과되었어요. 내일(태평양 자정) 초기화됩니다.';
        }
        if (parsed.error.includes('Missing or insufficient permissions')) {
          return '클라우드 접근 권한을 확인해 주세요. (이메일 인증된 Google 계정 필요)';
        }
        return parsed.error;
      }
    } catch {
      // ignore non-json
    }
    return raw || '클라우드 동기화 중 오류가 발생했어요.';
  }

  private refreshActiveAccountViews(): void {
    if (this.started) return;
    if (this.scene === 'menu') this.title();
    else if (this.scene === 'login') this.title();
    else if (this.scene === 'shop') this.shop(this.shopTab);
    else if (this.scene === 'forge') this.forgeScreen();
    else if (this.scene === 'missions') this.missionsScreen();
    else if (this.scene === 'acct') this.account();
  }

  private attachCloudRealtimeListener(user: User): void {
    this.unsubCloudSave?.();
    this.unsubCloudSave = subscribeCloudUserProfile(
      user,
      (remoteSave) => {
        if (!this.cloudUser || this.cloudUser.uid !== user.uid) return;
        if (remoteSave.ts > 0 && this.LTS > 0 && remoteSave.ts < this.LTS) return;
        const canOverride = !this.DIRTY && !this.started;
        this.unpack(remoteSave, true, canOverride);
        if (this.cloudUser && isCloudIdPasswordUser(this.cloudUser)) {
          const idPwAcct = getCloudAccountIdFromUser(this.cloudUser);
          if (idPwAcct) this.UD = idPwAcct;
        }
        this.LACCT = this.UD;
        this.SAVEST = 'ok';
        this.saveLocalOnly();
        this.refreshActiveAccountViews();
      },
      () => this.CUSTOM_GUNS
    );
  }

  private async handleCloudUserSignedIn(
    user: User,
    isInteractiveLogin: boolean,
    opts?: { existingAuth?: AuthResult | null }
  ): Promise<void> {
    this.cloudUser = user;
    const isIdPwUser = isCloudIdPasswordUser(user);
    const idPwAcct = getCloudAccountIdFromUser(user);
    try {
      const loaded = await loadCloudUserSave(user);
      const hasCloudSave = Boolean(loaded.exists && loaded.save);
      const fallbackAcct = isIdPwUser && idPwAcct
        ? idPwAcct
        : hasCloudSave
        ? loaded.linkedAcctId || `google:${user.uid}`
        : this.UD || `google:${user.uid}`;
      const desiredNick =
        (hasCloudSave ? this.NICK || loaded.save?.nick : this.NICK) ||
        (isIdPwUser ? idPwAcct : user.displayName) ||
        '플레이어';
      const saveForAuth = hasCloudSave && loaded.save ? loaded.save : this.pack();

      let authRes: AuthResult | null = opts?.existingAuth || null;
      if (!authRes) {
        try {
          const idToken = await user.getIdToken();
          authRes = await net.loginWithGoogleToken({
            idToken,
            uid: user.uid,
            email: user.email || undefined,
            nick: desiredNick,
            save: saveForAuth,
            linkedAcctId: loaded.linkedAcctId,
          });
        } catch {
          // Keep cloud login usable even if session exchange transiently fails
        }
      }

      if (authRes?.error && authRes.error.includes('차단')) {
        this.unsubCloudSave?.();
        this.unsubCloudSave = null;
        this.cloudUser = null;
        await signOutCloudGoogle().catch(() => {});
        await net.logout();
        this.UD = null;
        this.ROLE = 'user';
        this.ACC = 'out';
        this.SAVEST = 'fail';
        if (this.scene === 'acct') this.account(authRes.error);
        else this.loginScreen(authRes.error);
        return;
      }

      const resolvedAcct =
        isIdPwUser && idPwAcct
          ? idPwAcct
          : authRes && !authRes.error && authRes.id
          ? authRes.id
          : fallbackAcct;
      const resolvedRole: UserRole =
        authRes && !authRes.error && authRes.role === 'admin' ? 'admin' : 'user';
      const displayIdentity = isIdPwUser ? idPwAcct || resolvedAcct : user.email || 'Google';

      if (hasCloudSave && loaded.save) {
        const prevAcct = this.LACCT || this.UD;
        const shouldForceOverride = isInteractiveLogin
          ? prevAcct !== resolvedAcct
          : !prevAcct || prevAcct !== resolvedAcct;

        this.UD = resolvedAcct;
        this.ACC = 'in';
        this.ROLE = resolvedRole;
        this.CAN_CLAIM_ADMIN = false;
        this.unpack(loaded.save, true, shouldForceOverride);
        this.NICK = this.NICK || loaded.save.nick || authRes?.nick || (isIdPwUser ? idPwAcct : user.displayName) || '플레이어';
        this.LACCT = resolvedAcct;
        this.SAVEST = 'ok';
        this.saveLocalOnly();
        try {
          localStorage.setItem('gunevo_lastid', resolvedAcct);
        } catch {
          // ignore
        }
        net.joinLobby({ v: 1, gid: this.UD, nk: this.NICK, ax: this.ACCOUNT_XP });
        if (net.getToken()) {
          void net.saveToServer(this.NICK || this.UD, this.pack());
        }
        if (!shouldForceOverride) {
          await scheduleCloudUserSave(user, this.pack(), this.NICK, false);
        }
        this.attachCloudRealtimeListener(user);
        await this.refreshNames();
        this.refreshActiveAccountViews();
        if (isInteractiveLogin) {
          this.onAdminNotice?.({
            title: '☁️ 클라우드 계정 불러오기 완료',
            body: `${this.NICK} (${displayIdentity}) 계정의 저장된 진행도를 실시간으로 불러왔어요.`,
          });
        }
      } else {
        this.UD = resolvedAcct;
        this.ACC = 'in';
        this.ROLE = resolvedRole;
        this.CAN_CLAIM_ADMIN = false;
        if (authRes?.save && !this.LACCT) {
          this.unpack(authRes.save, true, false);
        }
        this.LACCT = resolvedAcct;
        this.NICK = this.NICK || authRes?.nick || (isIdPwUser ? idPwAcct : user.displayName) || '플레이어';
        try {
          localStorage.setItem('gunevo_lastid', resolvedAcct);
        } catch {
          // ignore
        }
        const initialSave = this.pack();
        await scheduleCloudUserSave(user, initialSave, this.NICK, true);
        if (net.getToken()) {
          void net.saveToServer(this.NICK || this.UD, initialSave);
        }
        this.SAVEST = 'ok';
        this.saveLocalOnly();
        this.attachCloudRealtimeListener(user);
        net.joinLobby({ v: 1, gid: this.UD, nk: this.NICK, ax: this.ACCOUNT_XP });
        this.refreshActiveAccountViews();
        if (isInteractiveLogin) {
          this.onAdminNotice?.({
            title: '☁️ 클라우드 계정 연결 완료',
            body: `이제 어느 기기·웹에서나 ${displayIdentity} 계정으로 로그인하면 진행도가 실시간으로 이어져요.`,
          });
        }
      }
    } catch (err) {
      this.SAVEST = 'fail';
      const friendly = this.formatCloudErrorMessage(err);
      if (isInteractiveLogin) {
        if (this.scene === 'acct') this.account(friendly);
        else this.loginScreen(friendly);
      }
    }
  }

  async loginWithGoogle(): Promise<void> {
    if (this.cloudAuthBusy) return;
    const returnToAcct = this.scene === 'acct';
    this.cloudAuthBusy = true;
    if (returnToAcct) this.account('Google 클라우드 연결 중…');
    else this.loginScreen('Google 계정 로그인 중…');

    const res = await signInWithCloudGoogle();
    if (res.error || !res.user) {
      this.cloudAuthBusy = false;
      const errMsg = res.error || 'Google 로그인에 실패했어요.';
      if (returnToAcct) this.account(errMsg);
      else this.loginScreen(errMsg);
      return;
    }

    await this.handleCloudUserSignedIn(res.user, true);
    this.cloudAuthBusy = false;
    if (!returnToAcct && this.scene === 'login') {
      this.title();
    }
  }

  async reloadFromCloud(): Promise<void> {
    if (!this.cloudUser) return;
    this.account('☁️ 클라우드에서 저장 정보를 불러오는 중…');
    try {
      const loaded = await loadCloudUserSave(this.cloudUser);
      if (!loaded.exists || !loaded.save) {
        await scheduleCloudUserSave(this.cloudUser, this.pack(), this.NICK, true);
        this.account('현재 기기의 진행도를 클라우드에 새로 저장했어요 ✔');
        return;
      }
      const cloudAcct = loaded.linkedAcctId || `google:${this.cloudUser.uid}`;
      this.UD = cloudAcct;
      this.ACC = 'in';
      this.LACCT = cloudAcct;
      this.unpack(loaded.save, true, true);
      this.NICK = this.NICK || loaded.save.nick || this.cloudUser.displayName || '플레이어';
      this.SAVEST = 'ok';
      this.saveLocalOnly();
      net.joinLobby({ v: 1, gid: this.UD, nk: this.NICK, ax: this.ACCOUNT_XP });
      this.account('☁️ 클라우드의 최신 저장 정보를 불러왔어요 ✔');
    } catch (err) {
      this.account(this.formatCloudErrorMessage(err));
    }
  }

  private persist(immediateCloud = false): void {
    const d = this.pack();
    try {
      localStorage.setItem('gunevo_save', JSON.stringify(d));
    } catch {
      // ignore
    }
    if (this.UD && net.getToken()) {
      net.saveToServer(this.NICK || this.UD, d).then((ok) => {
        if (!this.cloudUser) {
          this.SAVEST = ok ? 'ok' : 'fail';
        }
      });
    }
    if (this.cloudUser) {
      void scheduleCloudUserSave(this.cloudUser, d, this.NICK, immediateCloud)
        .then((ok) => {
          this.SAVEST = ok ? 'ok' : 'fail';
        })
        .catch(() => {
          this.SAVEST = 'fail';
        });
    }
  }

  private loadLocalSave(): void {
    try {
      this.best = +localStorage.getItem('gunevo_best')! || 0;
      this.bestLv = +localStorage.getItem('gunevo_lv')! || 1;
      this.maxStg = Math.min(ST.length, +localStorage.getItem('gunevo_stage')! || 1);
      const savedSel = +localStorage.getItem('gunevo_selected_stg')!;
      this.stg = savedSel >= 1 && savedSel <= ST.length ? savedSel : this.maxStg;
      const seenArr = JSON.parse(localStorage.getItem('gunevo_seen') || '[]') as number[];
      seenArr.forEach((v) => this.SEEN.add(v));
      const d = JSON.parse(localStorage.getItem('gunevo_save') || 'null') as SaveData | null;
      if (d) {
        this.LTS = d.ts || 0;
        this.LACCT = d.acct || null;
        this.unpack(d);
      }
    } catch {
      // ignore
    }
  }

  getVolume(): number {
    return sound.getVolume();
  }

  setVolume(v: number): number {
    return sound.setVolume(v);
  }

  isMuted(): boolean {
    return sound.isMuted();
  }

  toggleMuteAndRefresh(): void {
    sound.toggleMute();
    if (!this.started && this.scene === 'menu') this.title();
    else if (this.paused) this.pauseGame();
  }

  isBgmEnabled(): boolean {
    return sound.isBgmEnabled();
  }

  toggleBgmAndRefresh(): boolean {
    const next = sound.toggleBgm();
    if (!this.started && this.scene === 'menu') this.title();
    else if (this.paused) this.pauseGame();
    return next;
  }

  private selectStage(stIdx: number): void {
    this.stg = Math.min(Math.max(1, stIdx), ST.length);
    try {
      localStorage.setItem('gunevo_selected_stg', String(this.stg));
    } catch {
      // ignore
    }
  }

  private see(i: number): void {
    this.SEEN.add(i);
    try {
      localStorage.setItem('gunevo_seen', JSON.stringify([...this.SEEN]));
    } catch {
      // ignore
    }
    this.persist();
  }

  private overlayVisible = false;

  isOverlayVisible(): boolean {
    return this.overlayVisible;
  }

  isGameRunning(): boolean {
    return this.started && !this.over;
  }

  isPaused(): boolean {
    return this.paused;
  }

  private hideOverlay(): void {
    this.menuSeq++;
    this.overlayVisible = false;
    this.onOverlay({ visible: false, variant: 'modal', rows: [] });
    if (this.started && !this.over) {
      this.paused = false;
      this.lockMouse(true);
      window.requestAnimationFrame(() => this.lockMouse(true));
    }
  }

  private goBack(): void {
    this.shopNotice = '';
    this.forgePreviewGrade = null;
    if (this.started) {
      this.paused = false;
      this.hideOverlay();
      this.lockMouse(true);
    } else {
      this.title();
    }
  }

  private showMenu(
    variant: UIOverlayState['variant'],
    rows: (UIButtonSpec | UIButtonSpec[])[],
    extra?: Omit<UIOverlayState, 'visible' | 'variant' | 'rows'>
  ): void {
    this.menuSeq++;
    this.overlayVisible = true;
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch {
      // ignore
    }
    this.onOverlay({
      visible: true,
      variant,
      rows,
      ...extra,
    });
  }

  private gunIconUrl(
    i: number,
    gradeOverride?: WeaponGrade | null,
    skinOverride?: WeaponSkinId | null
  ): string {
    const grade = gradeOverride !== undefined ? gradeOverride : this.getGunGrade(i);
    const skin = skinOverride !== undefined ? skinOverride : this.getGunSkin(i);
    const g = G[i];
    const key = `${g?.cid || i}|${grade || ''}|${skin || ''}`;
    const cached = this.iconCache.get(key);
    if (cached) return cached;
    const url = createGunIcon(i, grade, grade === 'FG' && !skin ? 0.85 : 0, skin).toDataURL();
    this.iconCache.set(key, url);
    return url;
  }

  private meleeIconUrl(id: string, skinOverride?: WeaponSkinId | null): string {
    const skin = skinOverride !== undefined ? skinOverride : this.getMeleeSkin(id);
    const key = `${id}|${skin || ''}`;
    const cached = this.meleeIconCache.get(key);
    if (cached) return cached;
    const url = createMeleeIcon(id, skin).toDataURL();
    this.meleeIconCache.set(key, url);
    return url;
  }

  private gcost(i: number): number {
    return 1 + ((i / 20) | 0);
  }

  private gneed(): number {
    if (this.P.tier >= BASE_GUN_COUNT) return 1;
    return this.P.tier >= TOTAL_GUNS - 1 ? 99 : this.gcost(this.P.tier + 1);
  }

  private toggleAutoFire(): void {
    this.autoFire = !this.autoFire;
    sound.playToggle(this.autoFire);
    try {
      localStorage.setItem('gunevo_autofire', this.autoFire ? '1' : '0');
    } catch {
      // ignore
    }
  }

  private toggleSurvival(): void {
    this.survivalMode = !this.survivalMode;
    sound.playToggle(this.survivalMode);
    if (this.P) {
      if (this.survivalMode) {
        this.syncGunAmmo(this.P.tier);
      } else {
        this.reloadTimer = 0;
        this.reloadStage = 0;
        this.weaponAnim.reloading = false;
        this.weaponAnim.reloadT = 0;
      }
    }
    try {
      localStorage.setItem('gunevo_survival', this.survivalMode ? '1' : '0');
    } catch {
      // ignore
    }
  }

  private gunInfo(i: number): string {
    const g = G[i];
    const n = g.b + this.P.ex;
    const totalPierce = g.p + this.P.pi;
    const totalExpl = (g.x || 0) + this.P.xb;
    const spec = this.getEffectiveMagSpec(g);
    const passives: string[] = [];
    if (totalPierce > 0) passives.push(totalPierce > 1 ? `관통×${totalPierce}` : '관통');
    if (totalExpl > 0) passives.push(`폭발(${totalExpl})`);
    if (g.homing) passives.push('유도탄');
    if (g.hitSlow || this.P.sl) passives.push('둔화');
    if (this.P.bn) passives.push('화상');
    if (g.knock >= 120) passives.push('강력한 넉백');
    if (g.hs > 1.5) passives.push(`헤드×${g.hs.toFixed(1)}`);
    if (g.silenced) passives.push('소음기');
    if (g.scoped) passives.push('스코프');
    if (g.dual) passives.push('쌍권총');
    if (g.gatling) passives.push('개틀링 회전');
    const csvTier = getGunCsvTier(g);
    return (
      `[${csvTier.code}·${csvTier.rank}] [${g.cat}] ${g.cal} · DPS ${Math.round((g.d * this.P.dm * n) / (g.r * this.P.rm))} · 피해 ${Math.round(g.d * this.P.dm)}×${n} · 초당 ${(1 / (g.r * this.P.rm)).toFixed(1)}발 · 장탄 ${spec.mag}` +
      (passives.length > 0 ? ` · ${passives.join(' · ')}` : '')
    );
  }

  async claimAdminRole(): Promise<void> {
    if (this.UD?.toLowerCase() !== 'applepie_com') {
      this.account('applepie_com 계정만 관리자가 될 수 있어요.');
      return;
    }
    const res = await net.claimAdmin();
    if (res.error) {
      this.account(res.error);
      return;
    }
    this.ROLE = 'admin';
    this.CAN_CLAIM_ADMIN = false;
    this.onAdminNotice?.({ title: '👑 관리자 등록 완료', body: `${this.UD} 계정에 관리자 권한이 부여되었어요.` });
    if (this.scene === 'acct') this.account('관리자 권한이 등록되었어요 ✔');
    else this.title();
  }

  async syncFromServer(): Promise<void> {
    const res = await net.refreshAccount();
    if (!res?.save) return;
    this.unpack(res.save, true, true);
    this.saveLocalOnly();
    if (this.scene === 'menu') this.title();
    else if (this.scene === 'acct') this.account();
    else if (this.scene === 'forge') this.forgeScreen();
    else if (this.scene === 'missions') this.missionsScreen();
    else if (this.scene === 'codex') this.codex();
    else if (this.scene === 'shop') this.shop(this.shopTab);
    else if (this.scene === 'gunview') this.gunView(this.GVI);
  }

  title(): void {
    this.TUT = 0;
    this.soloPvpMode = false;
    this.soloCoopAiCount = 0;
    this.leaveRoom();
    this.started = false;
    this.scene = 'menu';
    const modeLabel = this.V3 ? (this.FPSM ? 'FPS' : '3D') : '2D';
    const curMap = ST[this.stg - 1];
    const { rank } = getRankForXp(this.ACCOUNT_XP);
    const unclaimedCnt = this.getUnclaimedMissionCount();
    const extraAdminRow: UIButtonSpec[] = [];
    if (this.ROLE === 'admin') {
      extraAdminRow.push({
        id: 'open-admin',
        label: '🛡️ 관리자 패널 (AI 총기 제작 & 플레이어 관리)',
        primary: true,
        onClick: () => this.onOpenAdmin?.(),
      });
    }
    this.showMenu(
      'main',
      [
        { id: 'start', label: `게임 시작 · ${this.stg}. ${curMap.n}`, primary: true, onClick: () => this.start() },
        [
          {
            id: 'stg',
            label: `🗺️ 맵 선택 (${ST.length}종)`,
            onClick: () => this.mapSelectScreen(),
          },
          {
            id: 'codex',
            label: this.CUSTOM_GUNS.length > 0 ? `총 도감 (+AI ${this.CUSTOM_GUNS.length}정)` : '총 도감 (132종)',
            onClick: () => this.codex(),
          },
        ],
        [
          { id: 'forge', label: '⚒️ 대장간', onClick: () => this.forgeScreen() },
          {
            id: 'missions',
            label: unclaimedCnt > 0 ? `🎯 일일 미션 (${unclaimedCnt})` : '🎯 일일 미션',
            primary: unclaimedCnt > 0,
            onClick: () => this.missionsScreen(),
          },
          { id: 'shop', label: '🛍️ 상점', onClick: () => this.shop(0, true) },
        ],
        [
          { id: 'pvp', label: '⚔️ PvP 대전', onClick: () => void this.pvpLobbyScreen() },
          { id: 'social', label: '👥 협동·친구', onClick: () => void this.social() },
        ],
        [
          {
            id: 'survival',
            label: this.survivalMode ? '🎒 서바이벌: ON' : '🎒 서바이벌: OFF',
            primary: this.survivalMode,
            onClick: () => {
              this.toggleSurvival();
              this.title();
            },
          },
          { id: 'help', label: '❓ 설명', width: 84, onClick: () => this.helpScreen() },
          {
            id: 'tut',
            label: '🎓 튜토리얼',
            width: 100,
            onClick: () => this.startTut(),
          },
        ],
        [
          {
            id: 'acct',
            label: this.UD
              ? `[${rank.name}] ${sn(this.NICK || this.UD, 9)}`
              : '🔐 로그인',
            rankIconUrl: this.UD ? getRankIconUrl(rank.idx) : undefined,
            onClick: () => (this.UD ? this.account() : this.loginScreen()),
          },
          {
            id: 'mode',
            label: `🎲 ${modeLabel}`,
            width: 82,
            disabled: !this.V3OK,
            onClick: () => {
              if (!this.V3) {
                this.V3 = true;
                this.FPSM = false;
              } else if (!this.FPSM) {
                this.FPSM = true;
              } else {
                this.V3 = false;
              }
              try {
                localStorage.setItem('gunevo_3d', this.V3 ? '1' : '0');
                localStorage.setItem('gunevo_fps', this.FPSM ? '1' : '0');
              } catch {
                // ignore
              }
              this.title();
            },
          },
          {
            id: 'mute',
            label: sound.isMuted() ? '🔇' : '🔊',
            width: 56,
            onClick: () => {
              sound.toggleMute();
              this.title();
            },
          },
        ],
        ...extraAdminRow,
      ],
      {
        showVolume: true,
        body:
          `🏅 ${rank.name} (${this.ACCOUNT_XP.toLocaleString()} XP) · 최고 ${this.best}킬 · Lv.${this.bestLv} · 도감 ${this.SEEN.size}/${TOTAL_GUNS}` +
          (this.ROLE === 'admin' ? ' · 👑 관리자' : '') +
          (this.equippedCustomGunId
            ? (() => {
                const eqCg = this.CUSTOM_GUNS.find((cg) => cg.cid === this.equippedCustomGunId);
                return eqCg ? `\n🎁 장착 전용총기: ${eqCg.n} (${eqCg.ty})` : '';
              })()
            : ''),
      }
    );
  }

  mapSelectScreen(): void {
    this.scene = 'menu';
    const rows: (UIButtonSpec | UIButtonSpec[])[] = [];
    for (let i = 0; i < ST.length; i += 2) {
      const pair: UIButtonSpec[] = [];
      for (let k = 0; k < 2 && i + k < ST.length; k++) {
        const idx = i + k + 1;
        const st = ST[i + k];
        pair.push({
          id: `map-${idx}`,
          label: `${idx}. ${st.n}`,
          swatch: st.bg,
          swatchInner: st.accent,
          selected: idx === this.stg,
          onClick: () => {
            this.selectStage(idx);
            this.mapSelectScreen();
          },
        });
      }
      rows.push(pair);
    }
    const wBtns = WEATHER_OPTIONS.map((w) => ({
      id: `weather-${w.id}`,
      label: `${w.icon} ${w.label}`,
      selected: this.weatherMode === w.id,
      onClick: () => {
        this.setWeatherMode(w.id);
        this.mapSelectScreen();
      },
    }));
    rows.push(wBtns.slice(0, 3));
    rows.push(wBtns.slice(3));
    rows.push([
      { id: 'map-back', label: '뒤로', width: 92, onClick: () => this.title() },
      { id: 'map-start', label: `맵 ${this.stg}. ${ST[this.stg - 1].n} 시작`, primary: true, onClick: () => this.start() },
    ]);
    const st = ST[this.stg - 1];
    const mobs = ENM[this.stg - 1].map((d) => d.n).join(' · ');
    const wm = this.getWeatherMeta();
    this.showMenu('panel', rows, {
      title: `🗺️ 맵 선택 (${ST.length}종)`,
      body: `선택됨: ${this.stg}. ${st.n} (체력 ×${st.hp} · 공격 ×${st.dm})\n날씨·시간: ${wm.icon} ${wm.label} (${wm.desc}) · 산·바위 장애물\n출현 적: ${mobs}`,
    });
  }

  start(): void {
    sound.unlock();
    this.initPlayerState();
    this.started = true;
    this.scene = 'play';
    this.TUT = 0;
    this.hideOverlay();
    this.chatError = null;
    this.chatMessages = [];
    if (this.aiBots.length > 0 || this.inRoom) {
      this.pushChatMessage({
        id: `sys-${Date.now()}`,
        senderId: 'system',
        senderNick: '시스템',
        isAi: false,
        isSystem: true,
        text: this.aiBots.length > 0
          ? `AI ${this.aiBots.length}명과 매치가 시작됐어요! (Enter로 채팅)`
          : '매치가 시작됐어요! (Enter로 채팅)',
        color: '#93c5fd',
        ts: Date.now(),
      });
    } else {
      this.emitChatUpdate();
    }
    if (this.aiBots.length > 0) {
      const modeDetail = this.pvpMode
        ? this.isTeamMode()
          ? `PvP 팀전 (${this.pvpTeamASize} vs ${this.pvpTeamBSize}, 내 팀: ${this.getMyTeam() === 'blue' ? '블루팀' : '레드팀'})`
          : 'PvP 개인전 (FFA, 팀 없음 · 전원 적)'
        : '협동 서바이벌 (플레이어 + AI 한 팀)';
      void this.triggerAiChat(
        'match_start',
        `${modeDetail} · 맵 ${ST[this.stg - 1]?.n || ''}`,
        true
      );
    }
    if (this.inRoom) {
      this.GOT = Math.max(this.GOT, Date.now());
      net.updateRoomPresence({
        st: 'play',
        d: 0,
        stg: this.stg,
        nk: this.NICK || this.UD || '플레이어',
        g: this.P.tier,
        wg: this.getGunGrade(this.P.tier),
        ax: this.ACCOUNT_XP,
        sk: this.EQ.s,
        au: this.EQ.a,
        m: this.EQ.m,
        hp: Math.round(this.P.hp),
        mx: Math.round(this.P.mx),
        lv: this.P.lv,
        k: this.kills,
        x: +(this.P.x / WORLD_W).toFixed(3),
        y: +(this.P.y / WORLD_H).toFixed(3),
        pz: Math.round(this.PZ),
      });
      if (this.pvpMode) {
        this.sendPvpMoveNow();
      }
    }
  }

  startTut(): void {
    sound.unlock();
    this.soloPvpMode = false;
    this.soloCoopAiCount = 0;
    this.initPlayerState();
    this.started = true;
    this.scene = 'play';
    this.TUT = 1;
    this.TS = 0;
    this.TX = 0;
    this.TLAST = null;
    this.TSP = 0;
    this.ORBC = 0;
    this.hideOverlay();
  }

  private levelUp(): void {
    this.paused = true;
    this.ADS = false;
    this.FIRE = false;
    this.js = null;
    this.lk = null;
    sound.playLevelUp();
    const pool = UP.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    this.showMenu(
      'modal',
      pool.map((u, idx) => ({
        id: `up-${idx}`,
        label: u.t,
        onClick: () => {
          const prevMax = this.P.maxAmmo ?? this.getEffectiveMagSpec(G[this.P.tier] || G[0]).mag;
          u.f(this.P);
          const nextMax = this.getEffectiveMagSpec(G[this.P.tier] || G[0]).mag;
          if (nextMax > prevMax) {
            this.P.maxAmmo = nextMax;
            this.P.ammo = Math.min(nextMax, (this.P.ammo ?? prevMax) + (nextMax - prevMax));
          }
          this.paused = false;
          this.hideOverlay();
          if (--this.pend > 0) this.levelUp();
        },
      })),
      {
        title: `LEVEL ${this.P.lv}`,
        body: '강화를 선택하세요 (총 업그레이드 포인트 +1)',
      }
    );
  }

  gunUp(): void {
    const canPickCustom = this.CUSTOM_GUNS.length > 0;
    const isUsingCustom = this.P.tier >= BASE_GUN_COUNT;
    if (!canPickCustom && (this.P.gp < this.gneed() || this.P.tier >= TOTAL_GUNS - 1)) return;
    if (canPickCustom && this.P.tier >= TOTAL_GUNS - 1 && !isUsingCustom && this.P.gp < 1 && this.CUSTOM_GUNS.length === 0) return;
    this.paused = true;
    this.clearInputs();
    const gunRows: UIButtonSpec[] = [];

    if (!isUsingCustom && this.P.tier < TOTAL_GUNS - 1 && this.P.gp >= this.gneed()) {
      const candidates: number[] = [];
      for (let i = this.P.tier + 1; i <= Math.min(TOTAL_GUNS - 1, this.P.tier + 9); i++) candidates.push(i);
      const o = candidates.sort(() => Math.random() - 0.5).slice(0, 3).sort((a, b) => a - b);
      if (!o.some((i) => this.gcost(i) <= this.P.gp)) o[0] = this.P.tier + 1;

      for (const i of o) {
        const gr = this.getGunGrade(i);
        const ct = getGunCsvTier(G[i]);
        gunRows.push({
          id: `gun-${i}`,
          label: `${gr ? `[${gr}] ` : ''}${this.SEEN.has(i) ? '' : '[NEW] '}#${G[i].id} ${G[i].n} (${G[i].ty}) · ${this.gcost(i)}P`,
          sub: `${gr ? `✨ ${GRADE_META[gr].name}: ${GRADE_META[gr].passiveSummary}\n` : ''}${this.gunInfo(i)}\n${G[i].desc}`,
          iconDataUrl: this.gunIconUrl(i),
          tierColor: ct.color,
          tierLabel: ct.code,
          disabled: this.gcost(i) > this.P.gp,
          onClick: () => {
            this.P.gp -= this.gcost(i);
            this.P.tier = i;
            this.P.cd = 0;
            this.P.shotCount = 0;
            this.applyWeaponGradePassives(gr);
            this.syncGunAmmo(i);
            this.resetWeaponAnim(i);
            this.see(i);
            this.recordMissionProgress('gun_evolve', 1);
            this.paused = false;
            this.hideOverlay();
            this.showWeaponBanner(2, `${gr ? `[${gr}] ` : 'NEW! '}${G[i].n}`, 'gun', i, G[i].cid || '', G[i].n);
            sound.playGunUpgrade();
            if (this.aiBots.length > 0) {
              void this.triggerAiChat('gun_evolve', `플레이어가 ${G[i].n}(으)로 진화`);
            }
          },
        });
      }
    }

    for (let ci = 0; ci < this.CUSTOM_GUNS.length; ci++) {
      const idx = BASE_GUN_COUNT + ci;
      if (!G[idx] || idx === this.P.tier) continue;
      const gr = this.getGunGrade(idx);
      const ct = getGunCsvTier(G[idx]);
      gunRows.push({
        id: `custom-gun-${ci}`,
        label: `🎁 ${gr ? `[${gr}] ` : ''}[전용 AI] ${G[idx].n} (${G[idx].ty}) · 0P`,
        sub: `${gr ? `✨ ${GRADE_META[gr].name}: ${GRADE_META[gr].passiveSummary}\n` : ''}${this.gunInfo(idx)}\n${G[idx].desc}`,
        iconDataUrl: this.gunIconUrl(idx),
        tierColor: ct.color,
        tierLabel: ct.code,
        primary: true,
        onClick: () => {
          this.P.tier = idx;
          this.P.cd = 0;
          this.P.shotCount = 0;
          this.applyWeaponGradePassives(gr);
          this.syncGunAmmo(idx);
          this.resetWeaponAnim(idx);
          this.paused = false;
          this.hideOverlay();
          this.showWeaponBanner(2, `🎁 ${gr ? `[${gr}] ` : ''}${G[idx].n} 장착!`, 'gun', idx, G[idx].cid || '', G[idx].n);
          sound.playGunUpgrade();
        },
      });
    }

    gunRows.push({
      id: 'gun-later',
      label: '나중에 하기',
      onClick: () => {
        this.paused = false;
        this.hideOverlay();
      },
    });

    const curGun = G[this.P.tier] || G[0];
    const curGr = this.getGunGrade(this.P.tier);
    this.showMenu(
      'modal',
      gunRows,
      {
        title: '총 업그레이드',
        body: `현재 ${isUsingCustom ? '[전용 AI]' : `#${curGun.id}`} ${curGr ? `[${curGr}] ` : ''}${curGun.n} (${curGun.ty}) · 보유 포인트 ${this.P.gp}\n${this.gunInfo(this.P.tier)}\n${curGun.desc}`,
      }
    );
  }

  pauseGame(): void {
    this.paused = true;
    this.clearInputs();
    const wm = this.getWeatherMeta();
    const weatherRow: UIButtonSpec[] =
      !this.inRoom || this.HOSTF
        ? [
            {
              id: 'pause-weather',
              label: `🌦️ 날씨·시간: ${wm.icon} ${wm.label} (변경)`,
              onClick: () => {
                this.cycleWeatherMode(true);
                this.pauseGame();
              },
            },
          ]
        : [];
    const diploRow: UIButtonSpec[] =
      this.pvpMode && !this.isTeamMode() && this.aiBots.length > 0 && (!this.inRoom || this.HOSTF)
        ? [
            {
              id: 'pause-ffa-diplo',
              label: `🤝 AI 동맹 · 다구리 (${this.ffaFocusTargetId ? '다구리 중' : '자유 교전'})`,
              onClick: () => this.ffaDiplomacyScreen(),
            },
          ]
        : [];
    this.showMenu(
      'modal',
      [
        {
          id: 'resume',
          label: '계속하기',
          primary: true,
          onClick: () => {
            this.hideOverlay();
            this.paused = false;
          },
        },
        ...diploRow,
        ...weatherRow,
        {
          id: 'pause-autofire',
          label: this.autoFire ? '🎯 자동발사: ON (끄기)' : '🎯 자동발사: OFF (켜기)',
          onClick: () => {
            this.toggleAutoFire();
            this.pauseGame();
          },
        },
        {
          id: 'pause-survival',
          label: this.survivalMode ? '🎒 서바이벌 모드: ON (장탄·재장전)' : '🎒 서바이벌 모드: OFF (무한탄창)',
          onClick: () => {
            this.toggleSurvival();
            this.pauseGame();
          },
        },
        [
          {
            id: 'pause-mute',
            label: sound.isMuted() ? '🔇 효과음 켜기' : '🔊 효과음 끄기',
            onClick: () => {
              sound.toggleMute();
              this.pauseGame();
            },
          },
          {
            id: 'pause-bgm',
            label: sound.isBgmEnabled() ? '🎵 배경음 ON' : '🎵 배경음 OFF',
            primary: sound.isBgmEnabled(),
            onClick: () => {
              sound.toggleBgm();
              this.pauseGame();
            },
          },
        ],
        {
          id: 'quit',
          label: '메인 화면으로 나가기',
          onClick: () => {
            this.rec();
            this.title();
          },
        },
      ],
      {
        title: '일시정지',
        showVolume: true,
        body: `맵 ${this.stg}. ${ST[this.stg - 1].n} (${wm.icon} ${wm.label}) · Lv.${this.P.lv}/120 · #${G[this.P.tier].id} ${G[this.P.tier].n} · ${this.kills}킬\n✨ ${this.getLoadoutPassiveSummary(this.EQ.s, this.EQ.a)}`,
      }
    );
  }

  private ffaDiplomacyScreen(): void {
    const botRows: UIButtonSpec[][] = this.aiBots.map((b) => {
      const allied = !this.areHostileInPvp('me', b.id);
      const isFocused = this.ffaFocusTargetId === b.id && this.ffaFocusUntil > this.t;
      return [
        {
          id: `diplo-ally-${b.id}`,
          label: `${b.nk} [${b.trait.shortTag}] · ${allied ? '🤝 동맹 중(공격X)' : '⚔️ 적대(팀 맺기)'}`,
          primary: allied,
          onClick: () => {
            this.setFfaPact('me', b.id, !allied, 0, true);
            this.ffaDiplomacyScreen();
          },
        },
        {
          id: `diplo-gank-${b.id}`,
          label: isFocused ? '🎯 다구리 중(해제)' : '🎯 다구리',
          primary: isFocused,
          onClick: () => {
            if (isFocused) this.clearFfaGangUp(true);
            else this.setFfaGangUp(b.id, 'all', true, true);
            this.ffaDiplomacyScreen();
          },
        },
      ];
    });

    const focusName =
      this.ffaFocusTargetId && this.ffaFocusUntil > this.t
        ? this.getPvpActorLabel(this.ffaFocusTargetId)
        : '없음';
    const alliedCount = this.aiBots.filter((b) => !this.areHostileInPvp('me', b.id)).length;

    this.showMenu(
      'modal',
      [
        ...botRows,
        [
          {
            id: 'diplo-ally-all',
            label: '🤝 전원 동맹',
            onClick: () => {
              for (const b of this.aiBots) this.setFfaPact('me', b.id, true, 0, false);
              this.pushDiploFeed('🤝 모든 AI와 임시 동맹 체결! (서로 공격 안 함)', '#4cd964');
              this.ffaDiplomacyScreen();
            },
          },
          {
            id: 'diplo-clear-all',
            label: '⚔️ 전원 해산',
            onClick: () => {
              this.clearAllFfaPacts(true);
              this.ffaDiplomacyScreen();
            },
          },
        ],
        [
          {
            id: 'diplo-gank-leader',
            label: '🎯 1위 견제 다구리',
            onClick: () => {
              let topId = this.aiBots[0]?.id;
              let topK = -1;
              for (const b of this.aiBots) {
                if (b.k > topK) {
                  topK = b.k;
                  topId = b.id;
                }
              }
              if (topId) this.setFfaGangUp(topId, 'all', true, true);
              this.ffaDiplomacyScreen();
            },
          },
          {
            id: 'diplo-clear-gank',
            label: '🚫 다구리 해제',
            onClick: () => {
              this.clearFfaGangUp(true);
              this.ffaDiplomacyScreen();
            },
          },
        ],
        {
          id: 'diplo-back',
          label: '← 일시정지로 돌아가기',
          primary: true,
          onClick: () => this.pauseGame(),
        },
      ],
      {
        title: '🤝 개인전 자유 동맹 · 다구리',
        body: `동맹 AI ${alliedCount}/${this.aiBots.length}명 (동맹끼리는 총알·근접·수류탄 모두 무피해) · 다구리 표적: ${focusName}\n💬 채팅으로도 "찰리 팀하자", "알파 다구리", "해산"을 말할 수 있어요!`,
      }
    );
  }

  codex(): void {
    this.scene = 'codex';
    const rows: (UIButtonSpec | UIButtonSpec[])[] = [];
    if (this.CUSTOM_GUNS.length > 0) {
      rows.push({
        id: 'custom-guns-btn',
        label: `🎁 내 전용 AI 총기 (${this.CUSTOM_GUNS.length}정)`,
        primary: true,
        onClick: () => this.customGunsScreen(),
      });
    }
    rows.push(
      {
        id: 'next-page',
        label: `다음 페이지 (${this.cp + 1}/${CODEX_PAGES})`,
        onClick: () => {
          this.cp = (this.cp + 1) % CODEX_PAGES;
          this.codex();
        },
      },
      { id: 'back', label: '뒤로', onClick: () => this.goBack() }
    );
    this.showMenu('codex', rows, {
      body: `발견한 총 ${this.SEEN.size}/${TOTAL_GUNS} · 총을 탭하면 3D로 볼 수 있어요`,
    });
  }

  private customGunsScreen(): void {
    this.scene = 'menu';
    const rows: UIButtonSpec[] = this.CUSTOM_GUNS.map((cg, ci) => {
      const idx = BASE_GUN_COUNT + ci;
      const isEq = this.equippedCustomGunId === cg.cid;
      const gr = this.getGunGrade(idx);
      const ct = G[idx] ? getGunCsvTier(G[idx]) : undefined;
      return {
        id: `view-custom-${cg.cid}`,
        label: `${isEq ? '✅ [장착중] ' : '🎁 '}${gr ? `[${gr}] ` : ''}${cg.n} (${cg.ty})`,
        sub: `${gr ? `✨ ${GRADE_META[gr].name}: ${GRADE_META[gr].passiveSummary}\n` : ''}${G[idx] ? this.gunInfo(idx) : ''}\n${cg.desc}`,
        iconDataUrl: G[idx] ? this.gunIconUrl(idx) : undefined,
        tierColor: ct?.color,
        tierLabel: ct?.code,
        equipped: isEq,
        primary: isEq,
        onClick: () => this.gunView(idx),
      };
    });
    if (this.equippedCustomGunId) {
      rows.push({
        id: 'unequip-custom',
        label: '기본 권총(0번)으로 시작하기',
        onClick: () => {
          this.equippedCustomGunId = null;
          this.persist();
          this.customGunsScreen();
        },
      });
    }
    rows.push({ id: 'back', label: '도감으로 돌아가기', onClick: () => this.codex() });
    this.showMenu('panel', rows, {
      title: `🎁 내 전용 AI 총기 (${this.CUSTOM_GUNS.length}정)`,
      body: '관리자가 나만을 위해 AI로 제작해 선물한 전용 총기입니다.\n총기를 클릭하면 3D 모델 확인·대장간 강화 및 시작 무기 장착이 가능해요.',
    });
  }

  private gunView(i: number): void {
    if (i >= BASE_GUN_COUNT && this.CUSTOM_GUNS.length > 0) {
      const count = this.CUSTOM_GUNS.length;
      const cIdx = ((i - BASE_GUN_COUNT) % count + count) % count;
      this.GVI = BASE_GUN_COUNT + cIdx;
      const cg = this.CUSTOM_GUNS[cIdx];
      const isEq = this.equippedCustomGunId === cg.cid;
      const curGr = this.getGunGrade(this.GVI);
      this.GVR = 0;
      this.scene = 'gunview';
      const rows: (UIButtonSpec | UIButtonSpec[])[] = [
        [
          ...(count > 1 ? [{ id: 'prev', label: '◀', width: 64, onClick: () => this.gunView(BASE_GUN_COUNT + ((cIdx - 1 + count) % count)) }] : []),
          { id: 'back', label: '목록으로', onClick: () => this.customGunsScreen() },
          ...(count > 1 ? [{ id: 'next', label: '▶', width: 64, onClick: () => this.gunView(BASE_GUN_COUNT + ((cIdx + 1) % count)) }] : []),
        ],
        [
          {
            id: 'toggle-equip-custom',
            label: isEq ? '✅ 시작 무기 해제' : '🎯 시작 무기로 장착',
            primary: !isEq,
            onClick: () => {
              this.equippedCustomGunId = isEq ? null : cg.cid;
              this.persist();
              this.gunView(this.GVI);
            },
          },
          {
            id: 'go-forge-custom',
            label: curGr ? `⚒️ 대장간 (${curGr})` : '⚒️ 대장간 강화',
            onClick: () => {
              this.forgeSelectedGi = this.GVI;
              this.forgePreviewGrade = null;
              this.forgeScreen();
            },
          },
          {
            id: 'play-custom-now',
            label: '▶ 바로 출격',
            primary: true,
            onClick: () => {
              this.equippedCustomGunId = cg.cid;
              this.persist();
              this.start();
            },
          },
        ],
      ];
      this.showMenu('codex', rows);
      return;
    }

    this.GVI = ((i % TOTAL_GUNS) + TOTAL_GUNS) % TOTAL_GUNS;
    this.GVR = 0;
    this.scene = 'gunview';
    const stdGr = this.getGunGrade(this.GVI);
    this.showMenu('codex', [
      [
        { id: 'prev', label: '◀', width: 64, onClick: () => this.gunView(this.GVI - 1) },
        { id: 'back', label: '뒤로', onClick: () => this.codex() },
        { id: 'next', label: '▶', width: 64, onClick: () => this.gunView(this.GVI + 1) },
      ],
      {
        id: 'go-forge-std',
        label: stdGr ? `⚒️ 대장간에서 강화 (${stdGr})` : '⚒️ 대장간에서 등급 강화',
        onClick: () => {
          this.forgeSelectedGi = this.GVI;
          this.forgePreviewGrade = null;
          this.forgeScreen();
        },
      },
    ]);
  }

  forgeScreen(msg?: string): void {
    this.scene = 'forge';
    if (!G[this.forgeSelectedGi]) {
      this.forgeSelectedGi = 0;
    }
    const selGi = this.forgeSelectedGi;
    const selGun = G[selGi] || G[0];
    const selKey = getGunGradeKey(selGun);
    const curGrade = this.GUN_GRADES[selKey] || null;
    const nextGrade = nextWeaponGrade(curGrade);
    const upgradeCost = nextGrade ? getForgeUpgradeCost(selKey, nextGrade) : 0;
    const canAfford = Boolean(nextGrade && this.COINS >= upgradeCost);

    const allIndices: number[] = [];
    for (let ci = 0; ci < this.CUSTOM_GUNS.length; ci++) {
      const gi = BASE_GUN_COUNT + ci;
      if (G[gi]) allIndices.push(gi);
    }
    for (let i = 0; i < BASE_GUN_COUNT; i++) {
      allIndices.push(i);
    }

    const filteredIndices = allIndices.filter((gi) => {
      const g = G[gi];
      if (!g) return false;
      const gr = this.GUN_GRADES[getGunGradeKey(g)] || null;
      if (this.forgeFilter === 'custom') return gi >= BASE_GUN_COUNT;
      if (this.forgeFilter === 'upgradable') return gr !== 'FG';
      if (this.forgeFilter === 'fg') return gr === 'FG';
      return true;
    });

    const nextMeta = nextGrade ? GRADE_META[nextGrade] : null;
    const curMeta = curGrade ? GRADE_META[curGrade] : null;
    const upgradeLabel = !nextGrade
      ? '👑 최고 등급 [FG] 도달!'
      : !curGrade
      ? `⚒️ [일반 → 1G 은색] 강화 · 💰 ${upgradeCost.toLocaleString()}`
      : `⚒️ [${curGrade} → ${nextGrade} ${nextMeta!.skinName.replace(' 스킨', '')}] 강화 · 💰 ${upgradeCost.toLocaleString()}`;

    const rows: (UIButtonSpec | UIButtonSpec[])[] = [
      [
        {
          id: 'forge-upgrade',
          label: this.forgeBusy ? '⏳ 강화 진행 중...' : upgradeLabel,
          primary: canAfford && !this.forgeBusy,
          disabled: !nextGrade || !canAfford || this.forgeBusy,
          sub: nextMeta
            ? `${nextMeta.skinName} · ${nextMeta.passiveSummary}`
            : `이미 FG 등급(물결치는 보라색 스킨) 최고 강화가 완료되었어요.`,
          onClick: () => {
            void this.performForgeUpgrade(selGi);
          },
        },
        {
          id: 'forge-back',
          label: '뒤로',
          width: 76,
          onClick: () => {
            this.goBack();
          },
        },
      ],
      [
        {
          id: 'prev-none',
          label: '보유',
          selected: this.forgePreviewGrade === null,
          onClick: () => {
            this.forgePreviewGrade = null;
            this.forgeScreen();
          },
        },
        {
          id: 'prev-1g',
          label: '1G 은색',
          swatch: GRADE_META['1G'].color,
          selected: this.forgePreviewGrade === '1G',
          onClick: () => {
            this.forgePreviewGrade = '1G';
            this.forgeScreen();
          },
        },
        {
          id: 'prev-2g',
          label: '2G 금색',
          swatch: GRADE_META['2G'].color,
          selected: this.forgePreviewGrade === '2G',
          onClick: () => {
            this.forgePreviewGrade = '2G';
            this.forgeScreen();
          },
        },
        {
          id: 'prev-3g',
          label: '3G 보라',
          swatch: GRADE_META['3G'].color,
          selected: this.forgePreviewGrade === '3G',
          onClick: () => {
            this.forgePreviewGrade = '3G';
            this.forgeScreen();
          },
        },
        {
          id: 'prev-fg',
          label: 'FG 물결',
          swatch: GRADE_META.FG.color,
          selected: this.forgePreviewGrade === 'FG',
          onClick: () => {
            this.forgePreviewGrade = 'FG';
            this.forgeScreen();
          },
        },
      ],
      [
        {
          id: 'flt-all',
          label: `전체 (${allIndices.length})`,
          selected: this.forgeFilter === 'all',
          onClick: () => {
            this.forgeFilter = 'all';
            this.forgeScreen();
          },
        },
        {
          id: 'flt-custom',
          label: `🤖 AI (${this.CUSTOM_GUNS.length})`,
          selected: this.forgeFilter === 'custom',
          onClick: () => {
            this.forgeFilter = 'custom';
            this.forgeScreen();
          },
        },
        {
          id: 'flt-up',
          label: '🔨 강화가능',
          selected: this.forgeFilter === 'upgradable',
          onClick: () => {
            this.forgeFilter = 'upgradable';
            this.forgeScreen();
          },
        },
        {
          id: 'flt-fg',
          label: '✨ FG완성',
          selected: this.forgeFilter === 'fg',
          onClick: () => {
            this.forgeFilter = 'fg';
            this.forgeScreen();
          },
        },
      ],
    ];

    if (filteredIndices.length === 0) {
      rows.push({
        id: 'forge-empty',
        label: '조건에 맞는 총기가 없어요.',
        disabled: true,
        onClick: () => {},
      });
    } else {
      for (const gi of filteredIndices) {
        const g = G[gi];
        const key = getGunGradeKey(g);
        const gr = this.GUN_GRADES[key] || null;
        const nGr = nextWeaponGrade(gr);
        const nCost = nGr ? getForgeUpgradeCost(key, nGr) : 0;
        const isCustom = gi >= BASE_GUN_COUNT;
        const ct = getGunCsvTier(g);
        rows.push({
          id: `fg-gun-${gi}`,
          label: `${gr ? `[${gr}] ` : ''}${isCustom ? '🎁 [전용 AI] ' : `#${g.id} `}${g.n}`,
          sub: `[${ct.code}·${ct.rank}] ${g.ty} · ${gr ? `${GRADE_META[gr].skinName} (${GRADE_META[gr].passiveSummary})` : '기본 스킨'} · ${nGr ? `다음 ${nGr}: 💰${nCost.toLocaleString()}` : '✨ FG 최고등급'}`,
          iconDataUrl: this.gunIconUrl(gi, gr),
          tierColor: ct.color,
          tierLabel: ct.code,
          selected: gi === selGi,
          equipped: gr !== null,
          onClick: () => {
            this.forgeSelectedGi = gi;
            this.forgePreviewGrade = null;
            this.forgeScreen();
          },
        });
      }
    }

    const reqText = !nextGrade
      ? '✨ 최고 등급 [FG] 달성 완료!'
      : !curGrade
      ? `강화 조건: 일반 무기 → 1G 은색 스킨 (${upgradeCost.toLocaleString()} 코인)`
      : `강화 조건: ${curGrade} 무기만 → ${nextGrade} (${upgradeCost.toLocaleString()} 코인)`;

    this.showMenu('shop', rows, {
      body: `💰 보유 코인 ${this.COINS.toLocaleString()} · 순차 강화만 가능(일반→1G→2G→3G→FG · 비용 ×4)\n${curMeta ? `현재 [${curMeta.name}] ${curMeta.passiveSummary}` : '현재 등급: 일반 (미강화)'}\n${reqText}`,
      notice: msg,
    });
  }

  private async performForgeUpgrade(gi: number): Promise<void> {
    if (this.forgeBusy) return;
    const g = G[gi];
    if (!g) return;
    const weaponKey = getGunGradeKey(g);
    const curGrade = this.GUN_GRADES[weaponKey] || null;
    const targetGrade = nextWeaponGrade(curGrade);
    if (!targetGrade) {
      this.forgeScreen('이미 최고 등급 [FG] 무기예요.');
      return;
    }
    const cost = getForgeUpgradeCost(weaponKey, targetGrade);
    if (this.COINS < cost) {
      this.forgeScreen(`코인이 부족해요! (${cost.toLocaleString()} 코인 필요)`);
      return;
    }

    if (this.UD && net.getToken()) {
      this.forgeBusy = true;
      this.forgeScreen();
      if (this.DIRTY) {
        this.DIRTY = false;
        await net.saveToServer(this.NICK || this.UD, this.pack());
      }
      const res = await net.forgeWeapon(weaponKey);
      this.forgeBusy = false;
      if (res.error || !res.grade) {
        this.forgeScreen(res.error || '대장간 강화에 실패했어요.');
        return;
      }
      if (typeof res.coins === 'number') this.COINS = res.coins;
      if (res.gunGrades) this.GUN_GRADES = res.gunGrades;
      else this.GUN_GRADES[weaponKey] = res.grade;
      if (res.dailyMissions) this.DAILY_MISSIONS = normalizeDailyMissionState(res.dailyMissions);
      this.iconCache.clear();
      this.saveLocalOnly();
      if (this.cloudUser) {
        void scheduleCloudUserSave(this.cloudUser, this.pack(), this.NICK, true);
      }
      this.forgePreviewGrade = null;
      sound.playGunUpgrade();
      this.forgeScreen(`✨ "${g.n}"을(를) [${res.grade}] ${GRADE_META[res.grade].skinName}으로 강화했어요!`);
      if (this.started) {
        window.setTimeout(() => {
          if (this.scene === 'forge' && this.started) {
            this.goBack();
          }
        }, 1200);
      }
      return;
    }

    this.COINS -= cost;
    this.GUN_GRADES[weaponKey] = targetGrade;
    this.recordMissionProgress('forge_upgrade', 1);
    this.iconCache.clear();
    this.persist();
    this.forgePreviewGrade = null;
    sound.playGunUpgrade();
    this.forgeScreen(`✨ "${g.n}"을(를) [${targetGrade}] ${GRADE_META[targetGrade].skinName}으로 강화했어요!`);
    if (this.started) {
      window.setTimeout(() => {
        if (this.scene === 'forge' && this.started) {
          this.goBack();
        }
      }, 1200);
    }
  }

  missionsScreen(msg?: string): void {
    this.scene = 'missions';
    this.DAILY_MISSIONS = normalizeDailyMissionState(this.DAILY_MISSIONS);
    const defs = getDailyMissionsForDate(this.DAILY_MISSIONS.dateKey);
    const claimedSet = new Set(this.DAILY_MISSIONS.claimed);
    const rankInfo = getRankForXp(this.ACCOUNT_XP);
    const claimableDefs = defs.filter(
      (def) => !claimedSet.has(def.id) && (this.DAILY_MISSIONS.progress[def.id] || 0) >= def.target
    );

    const rows: (UIButtonSpec | UIButtonSpec[])[] = [
      {
        id: 'mission-rank-summary',
        label: `[${rankInfo.rank.name}] ${this.NICK || this.UD || '게스트'} · ${this.ACCOUNT_XP.toLocaleString()} XP`,
        rankIconUrl: getRankIconUrl(rankInfo.rank.idx),
        sub: rankInfo.nextRank
          ? `다음 계급 [${rankInfo.nextRank.name}]까지 ${(rankInfo.nextRank.minXp - this.ACCOUNT_XP).toLocaleString()} XP (${rankInfo.progressPct}%)`
          : '최고 계급 [원수] 달성 완료!',
        selected: true,
        onClick: () => {},
      },
      ...defs.map((def): UIButtonSpec => {
        const prog = Math.min(def.target, this.DAILY_MISSIONS.progress[def.id] || 0);
        const isClaimed = claimedSet.has(def.id);
        const canClaim = !isClaimed && prog >= def.target;
        const pct = Math.min(100, Math.round((prog / def.target) * 100));
        return {
          id: `dm-${def.id}`,
          label: `${isClaimed ? '✅ ' : canClaim ? '🎁 ' : '📌 '}${def.title} (${prog}/${def.target})`,
          sub: `${def.desc}\n보상: 💰 +${def.rewardCoins} 코인 · ⭐ +${def.rewardXp} XP · ${isClaimed ? '보상 수령 완료' : canClaim ? '탭하여 보상 수령!' : `진행률 ${pct}%`}`,
          primary: canClaim && !this.missionBusy,
          equipped: isClaimed,
          disabled: !canClaim || this.missionBusy,
          onClick: () => {
            void this.claimMissionReward(def.id);
          },
        };
      }),
      [
        {
          id: 'dm-claim-all',
          label: this.missionBusy
            ? '⏳ 수령 중...'
            : claimableDefs.length > 0
            ? `✨ 완료된 보상 모두 받기 (${claimableDefs.length})`
            : '완료된 미션 없음',
          primary: claimableDefs.length > 0 && !this.missionBusy,
          disabled: claimableDefs.length === 0 || this.missionBusy,
          onClick: () => {
            void this.claimMissionReward();
          },
        },
        {
          id: 'dm-back',
          label: '뒤로',
          width: 84,
          onClick: () => this.title(),
        },
      ],
    ];

    this.showMenu('panel', rows, {
      title: '🎯 일일 미션 & 계급',
      body: `매일 자정(KST ${this.DAILY_MISSIONS.dateKey})에 미션이 초기화돼요 · 보유 코인 💰 ${this.COINS.toLocaleString()}`,
      notice: msg,
    });
  }

  private async claimMissionReward(missionId?: string): Promise<void> {
    if (this.missionBusy) return;
    const prevRank = getRankForXp(this.ACCOUNT_XP).rank;

    if (this.UD && net.getToken()) {
      this.missionBusy = true;
      this.missionsScreen();
      await net.saveToServer(this.NICK || this.UD, this.pack());
      const res = await net.claimDailyMissions(missionId ? { missionId } : { claimAll: true });
      this.missionBusy = false;
      if (res.error) {
        this.missionsScreen(res.error);
        return;
      }
      if (typeof res.coins === 'number') this.COINS = res.coins;
      if (typeof res.accountXp === 'number') this.ACCOUNT_XP = res.accountXp;
      if (res.dailyMissions) this.DAILY_MISSIONS = normalizeDailyMissionState(res.dailyMissions);
      this.saveLocalOnly();
      if (this.cloudUser) {
        void scheduleCloudUserSave(this.cloudUser, this.pack(), this.NICK, true);
      }
      const newRank = getRankForXp(this.ACCOUNT_XP).rank;
      if (newRank.idx > prevRank.idx) {
        sound.playWin();
        this.onAdminNotice?.({ title: '🎖️ 계급 승급!', body: `[${prevRank.name}] → [${newRank.name}] 계급으로 승급했어요!` });
      } else {
        sound.playGunUpgrade();
      }
      this.missionsScreen(`🎁 보상 수령! 💰 +${res.earnedCoins ?? 0} 코인 · ⭐ +${res.earnedXp ?? 0} XP`);
      return;
    }

    this.DAILY_MISSIONS = normalizeDailyMissionState(this.DAILY_MISSIONS);
    const defs = getDailyMissionsForDate(this.DAILY_MISSIONS.dateKey);
    const claimedSet = new Set(this.DAILY_MISSIONS.claimed);
    const targets = defs.filter(
      (d) => (!missionId || d.id === missionId) && !claimedSet.has(d.id) && (this.DAILY_MISSIONS.progress[d.id] || 0) >= d.target
    );
    if (targets.length === 0) {
      this.missionsScreen('수령할 수 있는 보상이 없어요.');
      return;
    }
    let earnedCoins = 0;
    let earnedXp = 0;
    for (const def of targets) {
      claimedSet.add(def.id);
      earnedCoins += def.rewardCoins;
      earnedXp += def.rewardXp;
    }
    this.DAILY_MISSIONS = {
      ...this.DAILY_MISSIONS,
      claimed: [...claimedSet],
    };
    this.COINS += earnedCoins;
    this.ACCOUNT_XP += earnedXp;
    this.persist();
    const newRank = getRankForXp(this.ACCOUNT_XP).rank;
    if (newRank.idx > prevRank.idx) {
      sound.playWin();
      this.onAdminNotice?.({ title: '🎖️ 계급 승급!', body: `[${prevRank.name}] → [${newRank.name}] 계급으로 승급했어요!` });
    } else {
      sound.playGunUpgrade();
    }
    this.missionsScreen(`🎁 보상 수령! 💰 +${earnedCoins} 코인 · ⭐ +${earnedXp} XP`);
  }

  shop(tab: number, resetPreview = false): void {
    this.scene = 'shop';
    this.shopTab = tab;
    if (resetPreview) {
      this.shopPreview = { ...this.EQ };
      this.shopNotice = '';
      this.shopRot = 0;
      if (this.started && this.P) {
        this.shopWeaponMode = this.activeSlot === 'melee' ? 'melee' : 'gun';
        this.shopWeaponGi = G[this.P.tier] ? this.P.tier : 0;
        this.shopWeaponMeleeId = this.EQ.m || 'm9';
      } else {
        if (!G[this.shopWeaponGi]) this.shopWeaponGi = 0;
        if (this.equippedCustomGunId) {
          const cgIdx = this.CUSTOM_GUNS.findIndex((cg) => cg.cid === this.equippedCustomGunId);
          if (cgIdx >= 0 && G[BASE_GUN_COUNT + cgIdx]) this.shopWeaponGi = BASE_GUN_COUNT + cgIdx;
        }
        this.shopWeaponMeleeId = this.EQ.m || 'm9';
      }
      this.shopWeaponListPage =
        this.shopWeaponMode === 'gun'
          ? Math.floor(Math.max(0, this.shopWeaponGi) / 6)
          : Math.floor(Math.max(0, MELEE_WEAPONS.findIndex((m) => m.id === this.shopWeaponMeleeId)) / 6);
      this.shopWeaponSkinPreview =
        this.shopWeaponMode === 'gun'
          ? this.getGunSkin(this.shopWeaponGi)
          : this.getMeleeSkin(this.shopWeaponMeleeId);
    }
    const norm = this.normalizeOwnEq(this.OWN, this.EQ);
    this.OWN = norm.own;
    this.EQ = norm.eq;

    const tabRow: UIButtonSpec[] = [
      { id: 'tab-s', label: '스킨 (9)', primary: tab === 0, onClick: () => this.shop(0) },
      { id: 'tab-a', label: '오라 (8)', primary: tab === 1, onClick: () => this.shop(1) },
      { id: 'tab-m', label: `근접 (${MELEE_WEAPONS.length})`, primary: tab === 2, onClick: () => this.shop(2) },
      { id: 'tab-g', label: `💣 수류탄 (${GRENADE_WEAPONS.length})`, primary: tab === 4, onClick: () => this.shop(4) },
      {
        id: 'tab-wskin',
        label: '무기 스킨',
        primary: tab === 3,
        onClick: () => {
          this.shopWeaponSkinPreview =
            this.shopWeaponMode === 'gun'
              ? this.getGunSkin(this.shopWeaponGi)
              : this.getMeleeSkin(this.shopWeaponMeleeId);
          this.shop(3);
        },
      },
    ];

    if (tab === 4) {
      const prevG = this.shopPreview.g || this.EQ.g;
      const gItems: UIButtonSpec[] = GRENADE_WEAPONS.map((gr) => {
        const own = this.OWN.g.includes(gr.id);
        const eq = this.EQ.g === gr.id;
        const sel = prevG === gr.id;
        return {
          id: `shop-g-${gr.id}`,
          label: eq ? `${gr.n} ✔` : own ? `${gr.n} (보유)` : `${gr.n} · 💰${gr.p}`,
          sub: `중심 피해 ${gr.dmg.toLocaleString()} · 반경 ${gr.radius} · 지급 ${gr.count}개`,
          swatch: gr.bandColor,
          swatchInner: gr.bodyColor,
          selected: sel,
          equipped: eq,
          onClick: () => {
            this.shopPreview.g = gr.id;
            const fxLabel =
              gr.fx === 'redwave'
                ? '빨간색 광역 구형 충격파'
                : gr.fx === 'shockwave'
                ? '파란색 구형 충격파'
                : '고폭 파편 폭발';
            if (own) {
              this.EQ.g = gr.id;
              this.grenadeCount = gr.count;
              this.weaponAnim.grenadeId = gr.id;
              this.persist();
              sound.playToggle(true);
              this.shopNotice = `✔ '${gr.n}' 장착 완료!\n💣 ${fxLabel} · 중심 피해 ${gr.dmg.toLocaleString()} · 반경 ${gr.radius} · 부활당 ${gr.count}개 지급`;
            } else {
              sound.playToggle(false);
              this.shopNotice =
                (this.COINS >= gr.p
                  ? `미리보기: '${gr.n}' — 아래 버튼으로 업그레이드 & 장착할 수 있어요.`
                  : `미리보기: '${gr.n}' — 코인이 ${gr.p - this.COINS}개 더 필요해요.`) +
                `\n💣 ${fxLabel} · 중심 피해 ${gr.dmg.toLocaleString()} · 반경 ${gr.radius} · 부활당 ${gr.count}개 지급`;
            }
            this.shop(4);
          },
        };
      });
      const selG = getGrenadeById(prevG);
      const selOwn = this.OWN.g.includes(selG.id);
      const selEq = this.EQ.g === selG.id;
      const actionBtn: UIButtonSpec = selOwn
        ? selEq
          ? { id: 'shop-g-act', label: `✔ '${selG.n}' 현재 장착 중`, equipped: true, disabled: true, onClick: () => {} }
          : {
              id: 'shop-g-act',
              label: `✔ '${selG.n}' 장착하기`,
              primary: true,
              onClick: () => {
                this.EQ.g = selG.id;
                this.grenadeCount = selG.count;
                this.weaponAnim.grenadeId = selG.id;
                this.persist();
                sound.playToggle(true);
                this.shopNotice = `✔ '${selG.n}' 장착 완료!`;
                this.shop(4);
              },
            }
        : this.COINS >= selG.p
        ? {
            id: 'shop-g-act',
            label: `💰 ${selG.p} 코인 · '${selG.n}' 업그레이드 & 장착`,
            primary: true,
            onClick: () => {
              if (this.COINS < selG.p) return;
              this.COINS -= selG.p;
              if (!this.OWN.g.includes(selG.id)) this.OWN.g.push(selG.id);
              this.EQ.g = selG.id;
              this.shopPreview.g = selG.id;
              this.grenadeCount = selG.count;
              this.weaponAnim.grenadeId = selG.id;
              this.persist();
              sound.playGunUpgrade();
              this.shopNotice = `🎉 '${selG.n}' 진화 완료! (${selG.desc})`;
              this.shop(4);
            },
          }
        : {
            id: 'shop-g-act',
            label: `🔒 코인 부족 (보유 ${this.COINS} / 필요 ${selG.p})`,
            disabled: true,
            onClick: () => {},
          };
      const rows: (UIButtonSpec | UIButtonSpec[])[] = [tabRow];
      for (let i = 0; i < gItems.length; i += 2) rows.push(gItems.slice(i, i + 2));
      rows.push(actionBtn);
      rows.push({
        id: 'shop-back',
        label: '뒤로',
        onClick: () => this.goBack(),
      });
      const curGr = getGrenadeById(this.EQ.g);
      this.showMenu('shop', rows, {
        body: `💰 ${this.COINS.toLocaleString()} 코인 · 장착 수류탄: ${curGr.n} (부활당 ${curGr.count}개)\n💥 [3번 키] 던지면 즉시 폭발(RGN) · 거리에 따라 피해 감소`,
        notice: this.shopNotice || undefined,
      });
      return;
    }

    if (tab === 3) {
      if (!G[this.shopWeaponGi]) this.shopWeaponGi = 0;
      const pageSize = 6;
      const isGunMode = this.shopWeaponMode === 'gun';

      const weaponKey = isGunMode
        ? getGunSkinKey(G[this.shopWeaponGi] || G[0])
        : getMeleeSkinKey(this.shopWeaponMeleeId);
      const weaponName = isGunMode
        ? this.shopWeaponGi >= BASE_GUN_COUNT
          ? `🎁 ${G[this.shopWeaponGi].n}`
          : `#${G[this.shopWeaponGi].id} ${G[this.shopWeaponGi].n}`
        : getMeleeById(this.shopWeaponMeleeId).n;

      const entry = this.getWeaponSkinEntry(weaponKey);
      const previewSkin = this.shopWeaponSkinPreview;

      const selectWeaponSkin = (skinId: WeaponSkinId | null) => {
        this.shopWeaponSkinPreview = skinId;
        if (skinId === null || entry.owned.includes(skinId)) {
          const nextFormat = formatWeaponSkinEntry(entry.owned, skinId);
          if (nextFormat) this.WEAPON_SKINS[weaponKey] = nextFormat;
          else delete this.WEAPON_SKINS[weaponKey];
          this.iconCache.clear();
          this.meleeIconCache.clear();
          this.syncWeaponAnimSkins();
          this.persist();
          sound.playToggle(true);
          const skinLabel = skinId ? WEAPON_SKIN_MAP[skinId]?.name || skinId : '기본';
          this.shopNotice = `✔ '${weaponName}'에 [${skinLabel}] 스킨을 장착했어요!`;
        } else {
          const skDef = WEAPON_SKIN_MAP[skinId];
          const price = getWeaponSkinPrice(weaponKey, skinId);
          sound.playToggle(false);
          this.shopNotice =
            this.COINS >= price
              ? `미리보기: '${skDef.name}' (${skDef.tagline}) — 아래 버튼으로 구매할 수 있어요.`
              : `미리보기: '${skDef.name}' — 코인이 ${price - this.COINS}개 더 필요해요.`;
        }
        this.shop(3);
      };

      const skinButtons: UIButtonSpec[] = [
        {
          id: 'wskin-default',
          label: entry.equipped === null ? '기본 (원본) ✔' : '기본 (원본)',
          sub: '등급/원본 색상',
          swatch: 'linear-gradient(135deg,#64748b,#1e293b)',
          swatchInner: '#cbd5e1',
          selected: previewSkin === null,
          equipped: entry.equipped === null,
          onClick: () => selectWeaponSkin(null),
        },
        ...WEAPON_SKINS.map((sk) => {
          const own = entry.owned.includes(sk.id);
          const eq = entry.equipped === sk.id;
          const price = getWeaponSkinPrice(weaponKey, sk.id);
          return {
            id: `wskin-${sk.id}`,
            label: eq ? `${sk.name} ✔` : own ? `${sk.name} (보유)` : `${sk.name} · 💰${price}`,
            sub: sk.tagline,
            swatch: sk.swatch,
            swatchInner: sk.swatchInner,
            selected: previewSkin === sk.id,
            equipped: eq,
            onClick: () => selectWeaponSkin(sk.id),
          };
        }),
      ];

      let skinActionBtn: UIButtonSpec;
      if (previewSkin === null) {
        skinActionBtn =
          entry.equipped === null
            ? {
                id: 'wskin-action',
                label: `✔ '${weaponName}' 기본 스킨 적용 중`,
                equipped: true,
                disabled: true,
                onClick: () => {},
              }
            : {
                id: 'wskin-action',
                label: `✔ '${weaponName}' 기본 스킨으로 되돌리기`,
                primary: true,
                onClick: () => selectWeaponSkin(null),
              };
      } else {
        const skDef = WEAPON_SKIN_MAP[previewSkin];
        const own = entry.owned.includes(previewSkin);
        const eq = entry.equipped === previewSkin;
        const price = getWeaponSkinPrice(weaponKey, previewSkin);
        skinActionBtn = own
          ? eq
            ? {
                id: 'wskin-action',
                label: `✔ '${skDef.name}' 현재 장착 중`,
                equipped: true,
                disabled: true,
                onClick: () => {},
              }
            : {
                id: 'wskin-action',
                label: `✔ '${skDef.name}' 장착하기`,
                primary: true,
                onClick: () => selectWeaponSkin(previewSkin),
              }
          : this.COINS >= price
          ? {
              id: 'wskin-action',
              label: `💰 ${price} 코인 · '${skDef.name}' 구매 & 장착`,
              primary: true,
              onClick: () => {
                if (this.COINS < price) return;
                this.COINS -= price;
                const cur = this.getWeaponSkinEntry(weaponKey);
                const nextOwned = cur.owned.includes(previewSkin) ? cur.owned : [...cur.owned, previewSkin];
                const formatted = formatWeaponSkinEntry(nextOwned, previewSkin);
                if (formatted) this.WEAPON_SKINS[weaponKey] = formatted;
                this.iconCache.clear();
                this.meleeIconCache.clear();
                this.syncWeaponAnimSkins();
                this.persist();
                sound.playGunUpgrade();
                this.shopNotice = `🎉 '${weaponName}'의 [${skDef.name}] 스킨 구매 및 장착 완료!`;
                this.shop(3);
              },
            }
          : {
              id: 'wskin-action',
              label: `🔒 코인 부족 (보유 ${this.COINS} / 필요 ${price})`,
              disabled: true,
              onClick: () => {},
            };
      }

      const rows: (UIButtonSpec | UIButtonSpec[])[] = [
        tabRow,
        [
          {
            id: 'wmode-gun',
            label: `🔫 총기 (${G.length}정)`,
            selected: isGunMode,
            primary: isGunMode,
            onClick: () => {
              this.shopWeaponMode = 'gun';
              this.shopWeaponListPage = Math.floor(Math.max(0, this.shopWeaponGi) / pageSize);
              this.shopWeaponSkinPreview = this.getGunSkin(this.shopWeaponGi);
              this.shopNotice = '';
              this.shop(3);
            },
          },
          {
            id: 'wmode-melee',
            label: `🗡️ 근접무기 (${MELEE_WEAPONS.length}종)`,
            selected: !isGunMode,
            primary: !isGunMode,
            onClick: () => {
              this.shopWeaponMode = 'melee';
              const mIdx = Math.max(0, MELEE_WEAPONS.findIndex((m) => m.id === this.shopWeaponMeleeId));
              this.shopWeaponListPage = Math.floor(mIdx / pageSize);
              this.shopWeaponSkinPreview = this.getMeleeSkin(this.shopWeaponMeleeId);
              this.shopNotice = '';
              this.shop(3);
            },
          },
        ],
      ];

      // 5 skins + Default UI Grid
      for (let i = 0; i < skinButtons.length; i += 2) rows.push(skinButtons.slice(i, i + 2));
      rows.push(skinActionBtn);

      if (isGunMode) {
        const totalPages = Math.max(1, Math.ceil(G.length / pageSize));
        this.shopWeaponListPage = Math.max(0, Math.min(totalPages - 1, this.shopWeaponListPage));
        const jumpRow: UIButtonSpec[] = [
          {
            id: 'wg-j0',
            label: '#1~',
            onClick: () => {
              this.shopWeaponListPage = 0;
              this.shop(3);
            },
          },
          {
            id: 'wg-j30',
            label: '#31~',
            onClick: () => {
              this.shopWeaponListPage = Math.floor(30 / pageSize);
              this.shop(3);
            },
          },
          {
            id: 'wg-j60',
            label: '#61~',
            onClick: () => {
              this.shopWeaponListPage = Math.floor(60 / pageSize);
              this.shop(3);
            },
          },
          {
            id: 'wg-j90',
            label: '#91~',
            onClick: () => {
              this.shopWeaponListPage = Math.floor(90 / pageSize);
              this.shop(3);
            },
          },
        ];
        if (this.CUSTOM_GUNS.length > 0) {
          jumpRow.push({
            id: 'wg-jai',
            label: '🎁AI',
            onClick: () => {
              this.shopWeaponListPage = Math.floor(BASE_GUN_COUNT / pageSize);
              this.shop(3);
            },
          });
        }
        rows.push(jumpRow);
        rows.push([
          {
            id: 'wlist-prev',
            label: '◀ 이전',
            width: 82,
            disabled: this.shopWeaponListPage <= 0,
            onClick: () => {
              this.shopWeaponListPage = Math.max(0, this.shopWeaponListPage - 1);
              this.shop(3);
            },
          },
          {
            id: 'wlist-cur',
            label: `무기 선택 (${this.shopWeaponListPage + 1}/${totalPages})`,
            disabled: true,
            onClick: () => {},
          },
          {
            id: 'wlist-next',
            label: '다음 ▶',
            width: 82,
            disabled: this.shopWeaponListPage >= totalPages - 1,
            onClick: () => {
              this.shopWeaponListPage = Math.min(totalPages - 1, this.shopWeaponListPage + 1);
              this.shop(3);
            },
          },
        ]);

        const start = this.shopWeaponListPage * pageSize;
        const pageGuns: UIButtonSpec[] = [];
        for (let gi = start; gi < Math.min(G.length, start + pageSize); gi++) {
          const g = G[gi];
          const gKey = getGunSkinKey(g);
          const gEnt = this.getWeaponSkinEntry(gKey);
          const eqSkinDef = gEnt.equipped ? WEAPON_SKIN_MAP[gEnt.equipped] : null;
          const ct = getGunCsvTier(g);
          pageGuns.push({
            id: `wsel-g-${gi}`,
            label: gi >= BASE_GUN_COUNT ? `🎁 ${g.n}` : `#${g.id} ${g.n}`,
            sub: `[${ct.code}] ${eqSkinDef ? `${eqSkinDef.name} ✔` : '기본'} · ${gEnt.owned.length}/5`,
            iconDataUrl: this.gunIconUrl(gi),
            tierColor: ct.color,
            tierLabel: ct.code,
            selected: this.shopWeaponGi === gi,
            equipped: gEnt.equipped !== null,
            onClick: () => {
              this.shopWeaponGi = gi;
              this.shopWeaponSkinPreview = this.getGunSkin(gi);
              this.shopNotice = '';
              this.shop(3);
            },
          });
        }
        for (let i = 0; i < pageGuns.length; i += 2) rows.push(pageGuns.slice(i, i + 2));
      } else {
        const totalPages = Math.max(1, Math.ceil(MELEE_WEAPONS.length / pageSize));
        this.shopWeaponListPage = Math.max(0, Math.min(totalPages - 1, this.shopWeaponListPage));
        rows.push([
          {
            id: 'wlist-m-prev',
            label: '◀ 이전',
            width: 82,
            disabled: this.shopWeaponListPage <= 0,
            onClick: () => {
              this.shopWeaponListPage = Math.max(0, this.shopWeaponListPage - 1);
              this.shop(3);
            },
          },
          {
            id: 'wlist-m-cur',
            label: `근접무기 (${this.shopWeaponListPage + 1}/${totalPages})`,
            disabled: true,
            onClick: () => {},
          },
          {
            id: 'wlist-m-next',
            label: '다음 ▶',
            width: 82,
            disabled: this.shopWeaponListPage >= totalPages - 1,
            onClick: () => {
              this.shopWeaponListPage = Math.min(totalPages - 1, this.shopWeaponListPage + 1);
              this.shop(3);
            },
          },
        ]);
        const start = this.shopWeaponListPage * pageSize;
        const pageMelees: UIButtonSpec[] = MELEE_WEAPONS.slice(start, start + pageSize).map((mw) => {
          const mKey = getMeleeSkinKey(mw.id);
          const mEnt = this.getWeaponSkinEntry(mKey);
          const eqSkinDef = mEnt.equipped ? WEAPON_SKIN_MAP[mEnt.equipped] : null;
          return {
            id: `wsel-m-${mw.id}`,
            label: mw.n,
            sub: `${eqSkinDef ? `${eqSkinDef.name} ✔` : '기본'} · ${mEnt.owned.length}/5`,
            iconDataUrl: this.meleeIconUrl(mw.id),
            selected: this.shopWeaponMeleeId === mw.id,
            equipped: mEnt.equipped !== null,
            onClick: () => {
              this.shopWeaponMeleeId = mw.id;
              this.shopWeaponSkinPreview = this.getMeleeSkin(mw.id);
              this.shopNotice = '';
              this.shop(3);
            },
          };
        });
        for (let i = 0; i < pageMelees.length; i += 2) rows.push(pageMelees.slice(i, i + 2));
      }

      rows.push({
        id: 'shop-back',
        label: '뒤로',
        onClick: () => {
          this.shopNotice = '';
          this.title();
        },
      });

      const curEqName = entry.equipped ? WEAPON_SKIN_MAP[entry.equipped]?.name || '기본' : '기본';
      this.showMenu('shop', rows, {
        body: `💰 ${this.COINS.toLocaleString()} 코인 · 선택 무기: ${weaponName}\n🎨 보유 ${entry.owned.length}/5 · 장착 중: ${curEqName}`,
        notice: this.shopNotice || undefined,
      });
      return;
    }

    const key: 's' | 'a' | 'm' = tab === 2 ? 'm' : tab === 1 ? 'a' : 's';
    const previewId = this.shopPreview[key] || this.EQ[key];

    const list = tab === 2 ? MELEE_WEAPONS : tab === 1 ? AU : SK;
    const items: UIButtonSpec[] = list.map((it) => {
      const own = this.OWN[key].includes(it.id);
      const eq = this.EQ[key] === it.id;
      const sel = previewId === it.id;
      const swatch =
        'o' in it
          ? it.o
          : 'k' in it && it.k === 'rainbow'
          ? 'linear-gradient(135deg,#ff595e,#ffca3a,#8ac926,#1982c4,#6a4c93)'
          : it.c || '#64748b';
      const swatchInner = 'i' in it ? it.i : null;
      const meleeStatSub =
        tab === 2 && 'dmg' in it
          ? `피해 ${it.dmg} · 범위 ${it.range} · ${it.cd}s${it.bleed ? ` · 출혈 ${it.bleed}/s` : ''}`
          : 'passiveShort' in it
          ? it.passiveShort
          : undefined;
      return {
        id: `shop-${key}-${it.id}`,
        label: eq ? `${it.n} ✔` : own ? `${it.n} (보유)` : `${it.n} · 💰${it.p}`,
        sub: meleeStatSub,
        iconDataUrl: tab === 2 ? this.meleeIconUrl(it.id) : undefined,
        swatch: tab === 2 ? undefined : swatch,
        swatchInner: tab === 2 ? undefined : swatchInner,
        selected: sel,
        equipped: eq,
        onClick: () => {
          this.shopPreview[key] = it.id;
          const meleeDetail =
            tab === 2 && 'dmg' in it
              ? `\n⚔️ 피해 ${it.dmg} · 사거리 ${it.range} · 공격속도 ${it.cd}s · 치명타 ${Math.round(it.crit * 100)}%${it.bleed ? ` · 출혈 ${it.bleed}/s` : ''}`
              : 'passiveDesc' in it && it.passiveDesc
              ? `\n✨ 패시브: ${it.passiveDesc}`
              : '';
          if (own) {
            this.EQ[key] = it.id;
            if (key === 'm') {
              this.weaponAnim.meleeId = it.id;
              this.syncWeaponAnimSkins();
            }
            this.persist();
            sound.playToggle(true);
            this.shopNotice = `✔ '${it.n}' 장착 완료!${meleeDetail}`;
          } else {
            sound.playToggle(false);
            this.shopNotice =
              (this.COINS >= it.p
                ? `미리보기: '${it.n}' — 아래 버튼으로 구매 및 장착할 수 있어요.`
                : `미리보기: '${it.n}' — 코인이 ${it.p - this.COINS}개 더 필요해요.`) + meleeDetail;
          }
          this.shop(tab);
        },
      };
    });

    const selItem = list.find((it) => it.id === previewId) || list[0];
    const selOwn = this.OWN[key].includes(selItem.id);
    const selEq = this.EQ[key] === selItem.id;
    const selPassiveLine =
      'passiveDesc' in selItem && selItem.passiveDesc ? `\n✨ 패시브: ${selItem.passiveDesc}` : '';
    const actionBtn: UIButtonSpec = selOwn
      ? selEq
        ? {
            id: 'shop-action',
            label: `✔ '${selItem.n}' 현재 장착 중`,
            equipped: true,
            disabled: true,
            onClick: () => {},
          }
        : {
            id: 'shop-action',
            label: `✔ '${selItem.n}' 장착하기`,
            primary: true,
            onClick: () => {
              this.EQ[key] = selItem.id;
              if (key === 'm') {
                this.weaponAnim.meleeId = selItem.id;
                this.syncWeaponAnimSkins();
              }
              this.persist();
              sound.playToggle(true);
              this.shopNotice = `✔ '${selItem.n}' 장착 완료!${selPassiveLine}`;
              this.shop(tab);
            },
          }
      : this.COINS >= selItem.p
      ? {
          id: 'shop-action',
          label: `💰 ${selItem.p} 코인 · '${selItem.n}' 구매 & 장착`,
          primary: true,
          onClick: () => {
            if (this.COINS < selItem.p) return;
            this.COINS -= selItem.p;
            if (!this.OWN[key].includes(selItem.id)) {
              this.OWN[key].push(selItem.id);
            }
            this.EQ[key] = selItem.id;
            if (key === 'm') {
              this.weaponAnim.meleeId = selItem.id;
              this.syncWeaponAnimSkins();
            }
            this.shopPreview[key] = selItem.id;
            this.persist();
            sound.playGunUpgrade();
            this.shopNotice = `🎉 '${selItem.n}' 구매 및 장착 완료!${selPassiveLine}`;
            this.shop(tab);
          },
        }
      : {
          id: 'shop-action',
          label: `🔒 코인 부족 (보유 ${this.COINS} / 필요 ${selItem.p})`,
          disabled: true,
          onClick: () => {},
        };

    const rows: (UIButtonSpec | UIButtonSpec[])[] = [tabRow];
    for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
    rows.push(actionBtn);
    rows.push({
      id: 'shop-back',
      label: '뒤로',
      onClick: () => this.goBack(),
    });
    const curSkin = SK.find((s) => s.id === this.EQ.s)?.n || '기본';
    const curAura = AU.find((a) => a.id === this.EQ.a)?.n || '없음';
    const curMelee = getMeleeById(this.EQ.m).n;
    this.showMenu('shop', rows, {
      body: `💰 ${this.COINS} 코인 · 장착: ${curSkin} / ${curAura} / ${curMelee}\n✨ ${this.getLoadoutPassiveSummary(this.EQ.s, this.EQ.a)}`,
      notice: this.shopNotice || undefined,
    });
  }

  helpScreen(): void {
    this.scene = 'help';
    this.showMenu(
      'panel',
      [
        { id: 'help-tut', label: '🎓 튜토리얼 해보기', primary: true, onClick: () => this.startTut() },
        { id: 'help-back', label: '뒤로', onClick: () => this.goBack() },
      ],
      {
        title: '❓ 게임 설명',
        helpContent: true,
      }
    );
  }

  loginScreen(msg?: string): void {
    this.scene = 'login';
    const chk = this.ACC === 'check' || this.cloudAuthBusy;
    const apiBase = net.getApiBaseUrl();
    const cloudSupported = isCloudAuthSupported();
    const bodyText = cloudSupported
      ? '☁️ Google 계정이나 아이디/비밀번호로 로그인하면 PC·모바일·웹·Vercel 어느 기기에서나 같은 계정 데이터를 실시간으로 불러오고 이어서 플레이할 수 있어요.' +
        (apiBase ? `\n연결 서버: ${apiBase}` : '')
      : '아이디와 비밀번호로 로그인하면 진행 상황이 저장돼요.\n로컬 파일(file://) 환경에서는 브라우저 로컬 저장소로 자동 작동해요.';
    const rows: (UIButtonSpec | UIButtonSpec[])[] = [];
    if (cloudSupported) {
      rows.push({
        id: 'google-login',
        label: this.cloudAuthBusy ? 'Google 로그인 중…' : '🔵 Google 계정으로 로그인 (모든 기기 동기화)',
        primary: true,
        disabled: chk,
        onClick: () => void this.loginWithGoogle(),
      });
    }
    rows.push(
      {
        id: 'do-login',
        label: this.ACC === 'check' ? '확인 중…' : '아이디 로그인',
        primary: !cloudSupported,
        disabled: chk,
        onClick: () => {},
      },
      { id: 'go-signup', label: '아이디 회원가입', disabled: chk, onClick: () => this.signupScreen() },
      { id: 'server-cfg', label: '🌐 외부 서버 연결 설정', disabled: chk, onClick: () => this.serverConfigScreen() },
      { id: 'guest', label: '게스트로 시작 (이 기기에만 저장)', onClick: () => this.title() }
    );
    this.showMenu(
      'panel',
      rows,
      {
        title: '🔐 로그인',
        body: bodyText,
        notice: msg,
        form: 'login',
      }
    );
  }

  serverConfigScreen(msg?: string, backTo?: 'login' | 'acct' | 'social' | 'pvp'): void {
    if (backTo) this.serverCfgBackTarget = backTo;
    this.scene = 'login';
    const apiBase = net.getApiBaseUrl();
    const modeLine = apiBase
      ? `현재 외부 서버: ${apiBase}`
      : net.isBuiltinP2pActive()
      ? '현재 상태: 내장 P2P 게임 서버 자동 가동 중 (별도 서버 설정 불필요)'
      : '현재 상태: 기본 동일 도메인 서버 + 내장 P2P 자동 연동';
    this.showMenu(
      'panel',
      [
        { id: 'do-server-url', label: '연결 테스트 및 저장', primary: true, onClick: () => {} },
        { id: 'clear-server-url', label: '내장 P2P / 자동 서버로 초기화', onClick: () => this.resetServerUrl() },
        {
          id: 'back-server-cfg',
          label: '뒤로',
          onClick: () => {
            if (this.serverCfgBackTarget === 'social') void this.social();
            else if (this.serverCfgBackTarget === 'pvp') void this.pvpLobbyScreen();
            else if (this.serverCfgBackTarget === 'acct' || this.ACC === 'in') this.account();
            else this.loginScreen();
          },
        },
      ],
      {
        title: '🌐 외부 전용 서버 연결 (선택 사항)',
        body: `${modeLine}\n\n기본적으로 마인크래프트처럼 게임 자체 내장 P2P 서버가 자동 가동되어 별도 주소 입력 없이도 앱·웹 멀티플레이가 가능해요.\n(선택) 별도 전용 server.ts를 연결하고 싶을 때만 아래에 주소를 입력하세요.`,
        notice: msg,
        form: 'serverUrl',
      }
    );
  }

  async submitServerUrl(rawUrl: string): Promise<void> {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      this.resetServerUrl();
      return;
    }
    this.serverConfigScreen('서버 연결 확인 중…');
    const res = await net.testServerConnection(trimmed);
    if (!res.ok) {
      this.serverConfigScreen(res.error || '서버에 연결할 수 없어요.');
      return;
    }
    const prevBase = net.getApiBaseUrl();
    const changed = res.normalizedUrl !== prevBase;
    net.setApiBaseUrl(res.normalizedUrl);
    if (changed && this.ACC === 'in' && !net.getToken()) {
      this.UD = null;
      this.ROLE = 'user';
      this.CAN_CLAIM_ADMIN = false;
      this.ACC = 'out';
    }
    net.joinLobby({ v: 1, gid: this.UD || null, nk: this.NICK || this.UD || '플레이어', ax: this.ACCOUNT_XP });
    await net.ensureMultiplayerReady(3500);
    const okMsg = `멀티 서버에 연결했어요 (${res.normalizedUrl}) ✔`;
    if (this.serverCfgBackTarget === 'social') {
      void this.social(okMsg);
      return;
    }
    if (this.serverCfgBackTarget === 'pvp') {
      void this.pvpLobbyScreen(okMsg);
      return;
    }
    if (this.ACC === 'in') {
      this.account(okMsg);
    } else {
      this.loginScreen(okMsg);
    }
  }

  resetServerUrl(): void {
    const hadRemoteSession = this.ACC === 'in' && Boolean(net.getApiBaseUrl()) && !net.getToken()?.startsWith('local_');
    net.setApiBaseUrl('');
    if (hadRemoteSession) {
      this.UD = null;
      this.ROLE = 'user';
      this.CAN_CLAIM_ADMIN = false;
      this.ACC = 'out';
      this.loginScreen('기본 / 자동 서버 모드로 전환했어요.');
      return;
    }
    net.joinLobby({ v: 1, gid: this.UD || null, nk: this.NICK || this.UD || '플레이어', ax: this.ACCOUNT_XP });
    if (this.serverCfgBackTarget === 'social') {
      void this.social('기본 / 자동 서버 모드로 전환했어요.');
    } else if (this.serverCfgBackTarget === 'pvp') {
      void this.pvpLobbyScreen('기본 / 자동 서버 모드로 전환했어요.');
    } else if (this.ACC === 'in') {
      this.account('기본 / 자동 서버 모드를 사용 중이에요.');
    } else {
      this.loginScreen('기본 / 자동 서버 모드로 전환했어요.');
    }
  }

  async submitLogin(idRaw: string, pw: string): Promise<void> {
    const id = idRaw.trim().toLowerCase();
    this.ACC = 'check';
    this.loginScreen('로그인 중…');

    if (isCloudAuthSupported()) {
      this.cloudAuthBusy = true;
      try {
        const fbRes = await signInWithCloudIdPassword(id, pw);
        if (fbRes.user) {
          let existingAuth: AuthResult | null = null;
          if (!net.isLocalOnlyMode()) {
            const srvRes = await net.login(id, pw).catch(() => null);
            if (srvRes && !srvRes.error) existingAuth = srvRes;
          }
          await this.handleCloudUserSignedIn(fbRes.user, true, { existingAuth });
          this.NICK ? this.title() : this.nickScreen();
          return;
        }
        const canTryLegacy =
          !fbRes.code ||
          fbRes.code === 'auth/invalid-credential' ||
          fbRes.code === 'auth/user-not-found' ||
          fbRes.code === 'auth/wrong-password' ||
          fbRes.code === 'auth/operation-not-allowed';
        if (!canTryLegacy) {
          this.ACC = 'out';
          this.loginScreen(fbRes.error || '로그인에 실패했어요.');
          return;
        }
        const legacyRes = await net.login(id, pw);
        if (legacyRes.error) {
          this.ACC = 'out';
          this.loginScreen(legacyRes.error);
          return;
        }
        this.UD = legacyRes.id || id;
        this.ROLE = legacyRes.role === 'admin' ? 'admin' : 'user';
        this.CAN_CLAIM_ADMIN = false;
        this.ACC = 'in';
        this.unpack(legacyRes.save, true, true);
        this.NICK = this.NICK || legacyRes.nick || this.UD;
        this.LACCT = this.UD;
        try {
          localStorage.setItem('gunevo_lastid', this.UD);
        } catch {
          // ignore
        }
        if (fbRes.code !== 'auth/operation-not-allowed' && pw.length >= 6) {
          try {
            const migrated = await signUpWithCloudIdPassword(id, pw);
            if (migrated.user) {
              await this.handleCloudUserSignedIn(migrated.user, true, { existingAuth: legacyRes });
              this.NICK ? this.title() : this.nickScreen();
              return;
            }
          } catch {
            // Keep legacy login working even if cloud migration fails transiently
          }
        }
        net.joinLobby({ v: 1, gid: this.UD, nk: this.NICK, ax: this.ACCOUNT_XP });
        this.persist();
        await this.refreshNames();
        this.NICK ? this.title() : this.nickScreen();
        return;
      } finally {
        this.cloudAuthBusy = false;
      }
    }

    const res = await net.login(id, pw);
    if (res.error) {
      this.ACC = 'out';
      this.loginScreen(res.error);
      return;
    }
    this.UD = res.id || id;
    this.ROLE = res.role === 'admin' ? 'admin' : 'user';
    this.CAN_CLAIM_ADMIN = false;
    this.ACC = 'in';
    this.unpack(res.save, true);
    this.NICK = this.NICK || res.nick || this.UD;
    this.LACCT = this.UD;
    try {
      localStorage.setItem('gunevo_lastid', this.UD);
    } catch {
      // ignore
    }
    net.joinLobby({ v: 1, gid: this.UD, nk: this.NICK, ax: this.ACCOUNT_XP });
    this.persist();
    await this.refreshNames();
    this.NICK ? this.title() : this.nickScreen();
  }

  signupScreen(msg?: string): void {
    this.scene = 'login';
    const localHint = isCloudAuthSupported()
      ? '☁️ 가입한 아이디와 비밀번호는 실시간 DB에 저장되어 PC·모바일·웹·Vercel 어느 기기에서나 그대로 불러올 수 있어요.'
      : net.isLocalOnlyMode()
      ? '현재 브라우저 로컬 저장(standalone) 모드로 계정이 이 브라우저에 저장돼요.'
      : '새 계정을 만들면 현재 기기의 코인·스킨·도감이 계정에 함께 저장돼요.';
    this.showMenu(
      'panel',
      [
        { id: 'do-signup', label: '가입하기', primary: true, onClick: () => {} },
        { id: 'back-login', label: '뒤로', onClick: () => this.loginScreen() },
      ],
      {
        title: '회원가입',
        body: `${localHint}\n관리자 권한은 공식 검증된 관리자 계정에만 부여돼요.`,
        notice: msg,
        form: 'signup',
      }
    );
  }

  async submitSignup(idRaw: string, pw: string, confirmPw: string): Promise<void> {
    const id = idRaw.trim().toLowerCase();
    if (pw !== confirmPw) {
      this.signupScreen('비밀번호 확인이 달라요.');
      return;
    }

    if (isCloudAuthSupported()) {
      this.cloudAuthBusy = true;
      try {
        const fbRes = await signUpWithCloudIdPassword(id, pw);
        if (fbRes.user) {
          let existingAuth: AuthResult | null = null;
          if (!net.isLocalOnlyMode()) {
            const srvRes = await net.signup(id, pw, this.NICK || id, this.pack()).catch(() => null);
            if (srvRes && !srvRes.error) existingAuth = srvRes;
          }
          await this.handleCloudUserSignedIn(fbRes.user, true, { existingAuth });
          this.nickScreen();
          return;
        }
        if (fbRes.code !== 'auth/operation-not-allowed') {
          this.signupScreen(fbRes.error || '계정을 만들지 못했어요.');
          return;
        }
      } finally {
        this.cloudAuthBusy = false;
      }
    }

    const res = await net.signup(id, pw, this.NICK || id, this.pack());
    if (res.error) {
      this.signupScreen(res.error);
      return;
    }
    this.UD = res.id || id;
    this.ROLE = res.role === 'admin' ? 'admin' : 'user';
    this.CAN_CLAIM_ADMIN = false;
    this.ACC = 'in';
    this.NICK = res.nick || this.UD;
    this.LACCT = this.UD;
    try {
      localStorage.setItem('gunevo_lastid', this.UD);
    } catch {
      // ignore
    }
    net.joinLobby({ v: 1, gid: this.UD, nk: this.NICK, ax: this.ACCOUNT_XP });
    this.persist();
    this.nickScreen();
  }

  nickScreen(): void {
    this.scene = 'nick';
    this.showMenu(
      'panel',
      [
        { id: 'save-nick', label: '확인', primary: true, onClick: () => {} },
        { id: 'skip-nick', label: '나중에', onClick: () => this.title() },
      ],
      {
        title: '닉네임 정하기',
        body: '게임과 멀티플레이에서 보일 이름이에요 (최대 20글자)',
        form: 'nick',
      }
    );
  }

  submitNick(nickRaw: string): void {
    const v = nickRaw.trim().slice(0, 20);
    if (!v) return;
    this.NICK = v;
    this.persist();
    net.updateLobbyPresence({ gid: this.UD, nk: this.NICK, ax: this.ACCOUNT_XP });
    this.title();
  }

  pwScreen(msg?: string): void {
    this.scene = 'acct';
    this.showMenu(
      'panel',
      [
        { id: 'save-pw', label: '변경', primary: true, onClick: () => {} },
        { id: 'back-acct', label: '뒤로', onClick: () => this.account() },
      ],
      {
        title: '비밀번호 변경',
        body: '현재 비밀번호를 확인한 뒤 새 비밀번호로 바꿔요.',
        notice: msg,
        form: 'pw',
      }
    );
  }

  async submitPw(oldPw: string, newPw: string): Promise<void> {
    if (newPw.length < 6) {
      this.pwScreen('새 비밀번호는 6자 이상이어야 해요.');
      return;
    }
    if (this.cloudUser && isCloudIdPasswordUser(this.cloudUser)) {
      const cloudErr = await changeCloudIdPassword(this.cloudUser, oldPw, newPw);
      if (cloudErr) {
        this.pwScreen(cloudErr);
        return;
      }
      if (net.getToken()) {
        await net.changePassword(oldPw, newPw, this.UD || undefined).catch(() => '');
      }
      this.account('비밀번호를 바꿨어요 ✔');
      return;
    }
    const err = await net.changePassword(oldPw, newPw, this.UD || undefined);
    if (err) this.pwScreen(err);
    else this.account('비밀번호를 바꿨어요 ✔');
  }

  account(msg?: string): void {
    if (this.ACC !== 'in') {
      this.loginScreen();
      return;
    }
    this.scene = 'acct';
    const { rank, nextRank } = getRankForXp(this.ACCOUNT_XP);
    const rows: UIButtonSpec[] = [];
    rows.push({
      id: 'acct-rank-card',
      label: `[${rank.name}] ${this.NICK || this.UD}`,
      rankIconUrl: getRankIconUrl(rank.idx),
      sub: nextRank
        ? `${this.ACCOUNT_XP.toLocaleString()} XP · 다음 [${nextRank.name}]까지 ${(nextRank.minXp - this.ACCOUNT_XP).toLocaleString()} XP`
        : `${this.ACCOUNT_XP.toLocaleString()} XP · 최고 계급 달성!`,
      selected: true,
      onClick: () => this.missionsScreen(),
    });
    const isStrictAdmin = this.ROLE === 'admin';
    if (isStrictAdmin) {
      rows.push({
        id: 'acct-admin',
        label: '🛡️ 관리자 패널 열기',
        primary: true,
        onClick: () => this.onOpenAdmin?.(),
      });
    }
    const isCloudLinked = Boolean(this.cloudUser);
    if (isCloudLinked) {
      rows.push({
        id: 'cloud-reload',
        label: '🔄 클라우드에서 저장 정보 다시 불러오기',
        onClick: () => void this.reloadFromCloud(),
      });
    } else if (isCloudAuthSupported()) {
      rows.push({
        id: 'google-link',
        label: this.cloudAuthBusy ? 'Google 클라우드 연결 중…' : '🔵 Google 클라우드 연동 (모든 기기 동기화)',
        primary: !isStrictAdmin,
        disabled: this.cloudAuthBusy,
        onClick: () => void this.loginWithGoogle(),
      });
    }
    const isIdPwCloud = Boolean(this.cloudUser && isCloudIdPasswordUser(this.cloudUser));
    rows.push({ id: 'ch-nick', label: '닉네임 변경', onClick: () => this.nickScreen() });
    if (isIdPwCloud || (net.getToken() && !this.UD?.startsWith('google:'))) {
      rows.push({ id: 'ch-pw', label: '비밀번호 변경', onClick: () => this.pwScreen() });
    }
    rows.push(
      { id: 'server-cfg', label: '🌐 서버 연결 설정', onClick: () => this.serverConfigScreen() },
      {
        id: 'logout',
        label: '로그아웃',
        onClick: async () => {
          const snap = this.pack();
          try {
            localStorage.setItem('gunevo_save', JSON.stringify(snap));
          } catch {
            // ignore
          }
          if (this.UD && net.getToken()) {
            await net.saveToServer(this.NICK || this.UD, snap).catch(() => false);
          }
          this.unsubCloudSave?.();
          this.unsubCloudSave = null;
          if (this.cloudUser) {
            await scheduleCloudUserSave(this.cloudUser, snap, this.NICK, true).catch(() => false);
            await flushCloudUserSave().catch(() => {});
            clearCloudSyncCacheForUser(this.cloudUser.uid);
            await signOutCloudGoogle();
            this.cloudUser = null;
          }
          await net.logout();
          this.UD = null;
          this.ROLE = 'user';
          this.CAN_CLAIM_ADMIN = false;
          this.ACC = 'out';
          this.resetLocal();
          this.title();
        },
      },
      { id: 'back', label: '뒤로', onClick: () => this.title() }
    );
    const idPwDisplayId = isIdPwCloud ? getCloudAccountIdFromUser(this.cloudUser) || this.UD : '';
    const saveModeLabel = isIdPwCloud
      ? '☁️ 실시간 DB 동기화 중 (모든 기기·웹 연동)'
      : isCloudLinked
      ? `☁️ 클라우드 동기화 중 (${this.cloudUser?.email || 'Google 계정'})`
      : net.isLocalOnlyMode()
      ? '브라우저 로컬 저장 (이 기기에만 저장됨)'
      : net.getApiBaseUrl()
      ? `외부 서버 저장 (${net.getApiBaseUrl()})`
      : '서버 실시간 저장';
    const acctLabel = isIdPwCloud
      ? idPwDisplayId
      : this.UD?.startsWith('google:')
      ? this.cloudUser?.email || 'Google 계정'
      : this.UD;
    this.showMenu('panel', rows, {
      title: isStrictAdmin ? '👑 관리자 계정' : '👤 내 계정',
      body:
        `아이디: ${acctLabel} (${isStrictAdmin ? '관리자' : '일반'})\n계급·닉네임: [${rank.name}] ${this.NICK || '(미설정)'} · ${this.ACCOUNT_XP.toLocaleString()} XP\n저장: ${saveModeLabel}` +
        (this.SAVEST === 'fail' ? ' (⚠️ 동기화 지연 — 이 기기에는 저장됨)' : '') +
        `\n코인 ${this.COINS} · 총 도감 ${this.SEEN.size}/${TOTAL_GUNS} · 친구 ${this.FR.length}명`,
      notice: msg,
    });
  }

  private resetLocal(): void {
    this.COINS = 0;
    this.OWN = { s: ['base'], a: ['none'], m: ['m9'], g: ['rgn'] };
    this.EQ = { s: 'base', a: 'none', m: 'm9', g: 'rgn' };
    this.shopPreview = { s: 'base', a: 'none', m: 'm9', g: 'rgn' };
    this.FR = [];
    this.NICK = '';
    this.SEEN = new Set([0]);
    this.CUSTOM_GUNS = [];
    this.equippedCustomGunId = null;
    this.ACCOUNT_XP = 0;
    this.DAILY_MISSIONS = normalizeDailyMissionState(null);
    this.GUN_GRADES = {};
    this.WEAPON_SKINS = {};
    this.meleeIconCache.clear();
    this.syncCustomGunsRegistry();
    this.best = 0;
    this.bestLv = 1;
    this.maxStg = 1;
    this.stg = 1;
    this.LACCT = null;
    this.LTS = 0;
    this.TDN = 0;
    try {
      ['gunevo_save', 'gunevo_best', 'gunevo_lv', 'gunevo_stage', 'gunevo_selected_stg', 'gunevo_seen'].forEach((k) =>
        localStorage.removeItem(k)
      );
    } catch {
      // ignore
    }
  }

  private async refreshNames(): Promise<void> {
    if (!this.UD) return;
    await Promise.all(
      this.FR.map(async (id) => {
        if (!this.NMS[id]) {
          const info = await net.lookupProfile(id);
          this.NMS[id] = info.exists ? info.nick || id : id;
        }
      })
    );
  }

  async social(msg?: string): Promise<void> {
    const seq = ++this.menuSeq;
    this.scene = 'social';
    net.joinLobby({ v: 1, gid: this.UD || null, nk: this.NICK || this.UD || '플레이어', ax: this.ACCOUNT_XP });
    const [readyRes, openCoopRooms] = await Promise.all([
      net.ensureMultiplayerReady(2800),
      net.getOpenCoopRooms(),
      this.UD ? this.refreshNames() : Promise.resolve(),
    ]);
    if (this.scene !== 'social' || seq !== this.menuSeq) return;

    const online = this.UD
      ? net
          .getLobbyPeers()
          .filter((p) => !p.isMe && p.presence?.gid && this.FR.includes(p.presence.gid))
      : [];
    this.lastLobbyFriendSig = online
      .map((p) => `${p.presence.gid}:${p.presence.rc || ''}:${p.presence.rmode || ''}`)
      .sort()
      .join('|');

    const friendRows: (UIButtonSpec | UIButtonSpec[])[] = this.UD
      ? this.FR.map((id) => {
          const pe = online.find((p) => p.presence.gid === id);
          const rc = pe?.presence.rc || null;
          const rMode: 'coop' | 'pvp' = pe?.presence.rmode === 'pvp' ? 'pvp' : 'coop';
          const nm = this.NMS[id] || id;
          return [
            {
              id: `fr-${id}`,
              label:
                `${nm} (${id})` +
                (pe ? (rc ? ` · ${rMode === 'pvp' ? 'PvP' : '협동'} 방 ${rc} 참가` : ' · 접속중') : ' · 오프라인'),
              disabled: !rc,
              onClick: () => rc && void this.joinExistingRoom(rc, rMode, 'lobby'),
            },
            {
              id: `fr-del-${id}`,
              label: '✕',
              width: 48,
              onClick: () => {
                this.FR = this.FR.filter((x) => x !== id);
                this.persist();
                void this.social();
              },
            },
          ];
        })
      : [];

    const openCoopButtons: UIButtonSpec[] = openCoopRooms.map((rm) => {
      const envMeta = rm.env ? this.getWeatherMeta(rm.env) : null;
      return {
        id: `coop-rm-${rm.code}`,
        label: `🤝 [${rm.code}] ${sn(rm.hostNick, 10)} · ${rm.stg}.${sn(ST[rm.stg - 1]?.n || '', 7)}${envMeta ? ` ${envMeta.icon}` : ''} · ${rm.count}명 ${rm.playing ? '🔥전투중' : '대기'}`,
        onClick: () => void this.joinExistingRoom(rm.code, 'coop', 'lobby', rm.stg, rm.env),
      };
    });

    const aiLabel = this.coopAiCount === 0 ? '없음' : `${this.coopAiCount}명 (최대 ${MAX_AI_BOTS})`;
    const p2pMode = net.isBuiltinP2pActive();
    const mpReady = readyRes.ok && net.isSocketReady();
    const serverConfigRow: (UIButtonSpec | UIButtonSpec[])[] = p2pMode
      ? [
          {
            id: 'coop-server-cfg',
            label: '🌐 외부 전용 서버 연결 (선택)',
            onClick: () => this.serverConfigScreen(undefined, 'social'),
          },
        ]
      : [];

    const onlineRows: (UIButtonSpec | UIButtonSpec[])[] = [
      [
        {
          id: 'mk-room',
          label: '🤝 온라인 협동 방 만들기',
          onClick: () => void this.createOnlineRoom('coop'),
        },
        { id: 'join-code', label: '코드로 참가', onClick: () => this.codeScreen('coop') },
      ],
      [
        { id: 'go-pvp', label: '⚔️ 실시간 PvP 로비', onClick: () => void this.pvpLobbyScreen() },
        this.UD
          ? { id: 'add-fr', label: '친구 추가', onClick: () => this.addFriendScreen() }
          : { id: 'social-login', label: '🔐 로그인 (친구)', onClick: () => this.loginScreen() },
      ],
      {
        id: 'coop-refresh',
        label: `🔄 열린 협동 방 새로고침 (${openCoopRooms.length}개)`,
        onClick: () => void this.social(),
      },
      ...(openCoopButtons.length > 0
        ? openCoopButtons
        : [
            {
              id: 'coop-empty',
              label: '현재 열린 협동 방이 없어요 — 방을 만들거나 AI와 바로 협동하세요!',
              disabled: true,
              onClick: () => {},
            },
          ]),
      ...serverConfigRow,
    ];

    const myRank = getRankForXp(this.ACCOUNT_XP).rank;
    const statusLine = p2pMode
      ? '🟢 내장 P2P 서버 가동 중 (서버 설정 없이 앱·웹 크로스플레이 가능)'
      : mpReady
      ? `🟢 멀티 서버 연결됨 (앱·웹 크로스플레이 가능${net.getApiBaseUrl() ? ` · ${net.getApiBaseUrl()}` : ''})`
      : '🟢 내장 P2P 서버 준비 중…';
    const wm = this.getWeatherMeta();
    this.showMenu(
      'panel',
      [
        {
          id: 'coop-weather',
          label: `🌦️ 날씨·시간: ${wm.icon} ${wm.label} (${wm.desc}) — 변경`,
          onClick: () => {
            this.cycleWeatherMode();
            void this.social();
          },
        },
        [
          {
            id: 'coop-ai-count',
            label: `🤖 AI 동료: ${aiLabel}`,
            onClick: () => {
              this.coopAiCount = (this.coopAiCount + 1) % (MAX_AI_BOTS + 1);
              void this.social();
            },
          },
          {
            id: 'coop-ai-go',
            label: `🤝 AI와 협동 시작 (${Math.max(1, this.coopAiCount)}명)`,
            primary: true,
            onClick: () => {
              const cnt = Math.max(1, Math.min(MAX_AI_BOTS, this.coopAiCount || 1));
              this.coopAiCount = cnt;
              this.soloPvpMode = false;
              this.soloCoopAiCount = cnt;
              this.start();
            },
          },
        ],
        ...onlineRows,
        ...friendRows,
        { id: 'social-back', label: '뒤로', onClick: () => this.title() },
      ],
      {
        title: '🤝 협동 · 친구 멀티플레이',
        body:
          `${statusLine}\n` +
          (this.UD
            ? `🏅 [${myRank.name}] ${this.NICK || this.UD} (${this.UD}) · 친구 ${this.FR.length}명\n`
            : '게스트·로컬 계정도 온라인 협동 방 생성·참가 및 AI 동료 플레이가 가능해요!\n') +
          'AI 동료도 진짜 플레이어처럼 이동·회피·총기 진화를 하며 함께 싸워요 (+공격력 10%/명)',
        notice: msg,
      }
    );
  }

  async pvpLobbyScreen(msg?: string): Promise<void> {
    const seq = ++this.menuSeq;
    this.scene = 'pvp';
    net.joinLobby({ v: 1, gid: this.UD || null, nk: this.NICK || this.UD || '플레이어', ax: this.ACCOUNT_XP });
    const [readyRes, openRooms] = await Promise.all([
      net.ensureMultiplayerReady(2800),
      net.getOpenPvpRooms(),
    ]);
    if (this.scene !== 'pvp' || seq !== this.menuSeq) return;

    const roomButtons: UIButtonSpec[] = openRooms.map((rm) => {
      const modeTag = rm.tm === 'team' ? `${rm.tA || 2}v${rm.tB || 2} 팀전` : '개인전';
      const envMeta = rm.env ? this.getWeatherMeta(rm.env) : null;
      return {
        id: `pvp-rm-${rm.code}`,
        label: `⚔️ [${rm.code}] ${sn(rm.hostNick, 10)} · ${modeTag} · ${rm.stg}.${sn(ST[rm.stg - 1]?.n || '', 7)}${envMeta ? ` ${envMeta.icon}` : ''} · ${rm.count}명 ${rm.playing ? '🔥전투중' : '대기'}`,
        onClick: () => void this.joinExistingRoom(rm.code, 'pvp', 'lobby', rm.stg, rm.env),
      };
    });

    const isTeam = this.pvpTeamMode === 'team';
    const soloBotTotal = Math.max(1, Math.min(MAX_AI_BOTS, this.pvpTeamASize + this.pvpTeamBSize - 1));
    const aiLabel = this.pvpAiCount === 0 ? '없음' : `${this.pvpAiCount}명 (최대 ${MAX_AI_BOTS})`;
    const p2pMode = net.isBuiltinP2pActive();
    const mpReady = readyRes.ok && net.isSocketReady();
    const serverConfigRow: (UIButtonSpec | UIButtonSpec[])[] = p2pMode
      ? [
          {
            id: 'pvp-server-cfg',
            label: '🌐 외부 전용 서버 연결 (선택)',
            onClick: () => this.serverConfigScreen(undefined, 'pvp'),
          },
        ]
      : [];

    const statusLine = p2pMode
      ? '🟢 내장 P2P 서버 가동 중 (서버 설정 없이 앱·웹 실시간 PvP 가능)'
      : mpReady
      ? `🟢 멀티 서버 연결됨 (앱·웹 실시간 크로스플레이 가능${net.getApiBaseUrl() ? ` · ${net.getApiBaseUrl()}` : ''})`
      : '🟢 내장 P2P 서버 준비 중…';

    const teamSetupRows: (UIButtonSpec | UIButtonSpec[])[] = isTeam
      ? [
          {
            id: 'pvp-my-team',
            label: `내 팀 선택: ${this.pvpMyTeam === 'red' ? '🔴 레드팀' : '🔵 블루팀'} (눌러서 변경)`,
            onClick: () => {
              this.pvpMyTeam = this.pvpMyTeam === 'red' ? 'blue' : 'red';
              void this.pvpLobbyScreen();
            },
          },
        ]
      : [];

    const modeDesc = isTeam
      ? `팀전 ${this.pvpTeamASize} vs ${this.pvpTeamBSize} · AI ${soloBotTotal}명 (아군·적군 자동 배치)`
      : `개인전(FFA) · AI 대전(최대 ${MAX_AI_BOTS}명)`;
    const wm = this.getWeatherMeta();

    this.showMenu(
      'panel',
      [
        {
          id: 'pvp-mode-toggle',
          label: isTeam
            ? `🏳️ 모드: 팀전 (${this.pvpTeamASize} vs ${this.pvpTeamBSize}) — 눌러서 개인전 전환`
            : '⚔️ 모드: 개인전 (FFA) — 눌러서 팀전 (N vs M) 전환',
          onClick: () => {
            this.pvpTeamMode = isTeam ? 'ffa' : 'team';
            void this.pvpLobbyScreen();
          },
        },
        ...teamSetupRows,
        {
          id: 'pvp-weather',
          label: `🌦️ 날씨·시간: ${wm.icon} ${wm.label} (${wm.desc}) — 변경`,
          onClick: () => {
            this.cycleWeatherMode();
            void this.pvpLobbyScreen();
          },
        },
        [
          isTeam
            ? {
                id: 'pvp-ai-count',
                label: `🤖 총 AI: ${soloBotTotal}명${this.pvpTeamASize + this.pvpTeamBSize - 1 > MAX_AI_BOTS ? ' (최대6)' : ''}`,
                disabled: true,
                onClick: () => {},
              }
            : {
                id: 'pvp-ai-count',
                label: `🤖 AI 상대: ${aiLabel}`,
                onClick: () => {
                  this.pvpAiCount = (this.pvpAiCount + 1) % (MAX_AI_BOTS + 1);
                  void this.pvpLobbyScreen();
                },
              },
          {
            id: 'pvp-ai-go',
            label: isTeam
              ? `🤖 ${this.pvpTeamASize}v${this.pvpTeamBSize} AI 팀전 시작`
              : `🤖 AI와 PvP 시작 (${Math.max(1, this.pvpAiCount)}명)`,
            primary: true,
            onClick: () => {
              const cnt = Math.max(1, Math.min(MAX_AI_BOTS, isTeam ? soloBotTotal : this.pvpAiCount || 1));
              this.pvpAiCount = cnt;
              this.soloPvpMode = true;
              this.soloCoopAiCount = 0;
              this.start();
            },
          },
        ],
        [
          {
            id: 'pvp-mk',
            label: isTeam ? `⚔️ ${this.pvpTeamASize}v${this.pvpTeamBSize} 온라인 PvP 방 만들기` : '⚔️ 온라인 PvP 방 만들기',
            onClick: () => void this.createOnlineRoom('pvp'),
          },
          { id: 'pvp-code', label: '코드로 참가', onClick: () => this.codeScreen('pvp') },
        ],
        {
          id: 'pvp-refresh',
          label: `🔄 열린 PvP 방 새로고침 (${openRooms.length}개)`,
          onClick: () => void this.pvpLobbyScreen(),
        },
        ...(roomButtons.length > 0
          ? roomButtons
          : [
              {
                id: 'pvp-empty',
                label: '현재 열린 PvP 방이 없어요 — 방을 만들거나 AI와 바로 대전하세요!',
                disabled: true,
                onClick: () => {},
              },
            ]),
        ...serverConfigRow,
        { id: 'pvp-back', label: '뒤로', onClick: () => this.title() },
      ],
      {
        title: '⚔️ 실시간 PvP 대전 로비',
        body: `${statusLine}\n${modeDesc} · 처치 시 킬·+15코인·총 진화 포인트 +1P 획득`,
        notice: msg,
        ...(isTeam
          ? {
              pvpTeamInputs: {
                red: this.pvpTeamASize,
                blue: this.pvpTeamBSize,
                isRoom: false,
                maxEach: 10,
              },
            }
          : {}),
      }
    );
  }

  addFriendScreen(msg?: string): void {
    this.scene = 'addfriend';
    this.showMenu(
      'panel',
      [
        { id: 'do-add-fr', label: '추가', primary: true, onClick: () => {} },
        { id: 'back-fr', label: '뒤로', onClick: () => void this.social() },
      ],
      {
        title: '친구 추가',
        body: '친구가 가입한 아이디를 입력하세요.',
        notice: msg,
        form: 'addFriend',
      }
    );
  }

  async submitAddFriend(idRaw: string): Promise<void> {
    const id = idRaw.trim().toLowerCase();
    if (!id || id === this.UD || this.FR.includes(id)) {
      this.addFriendScreen('이미 추가했거나 내 아이디예요.');
      return;
    }
    const info = await net.lookupProfile(id);
    if (!info.exists) {
      this.addFriendScreen('없는 아이디예요.');
      return;
    }
    this.FR.push(id);
    this.NMS[id] = info.nick || id;
    this.persist();
    this.social();
  }

  codeScreen(mode: 'coop' | 'pvp' = 'coop', msg?: string): void {
    this.codeBackMode = mode;
    this.scene = 'code';
    const rows: (UIButtonSpec | UIButtonSpec[])[] = [
      { id: 'do-join-code', label: '참가', primary: true, onClick: () => {} },
      {
        id: 'back-code',
        label: '뒤로',
        onClick: () => (mode === 'pvp' ? void this.pvpLobbyScreen() : void this.social()),
      },
    ];
    this.showMenu(
      'panel',
      rows,
      {
        title: mode === 'pvp' ? '⚔️ PvP 방 코드로 참가' : '🤝 방 코드로 참가',
        body: '앱·웹 상관없이 방장이 공유한 5자리 방 코드를 입력하세요 (내장 P2P · 서버 자동 연동).',
        notice: msg,
        form: 'joinCode',
      }
    );
  }

  submitJoinCode(codeRaw: string): void {
    void this.joinExistingRoom(codeRaw, this.codeBackMode, 'code');
  }

  private async createOnlineRoom(mode: 'coop' | 'pvp'): Promise<void> {
    const seq = ++this.menuSeq;
    const ready = await net.ensureMultiplayerReady();
    if (seq !== this.menuSeq) return;
    if (!ready.ok) {
      const errMsg = ready.error || '멀티플레이 서버에 연결할 수 없어요.';
      if (mode === 'pvp') void this.pvpLobbyScreen(errMsg);
      else void this.social(errMsg);
      return;
    }
    const code = Math.random().toString(36).slice(2, 7);
    this.joinRoom(code, true, mode, this.stg);
  }

  private async joinExistingRoom(
    codeRaw: string,
    preferMode: 'coop' | 'pvp',
    fallbackScreen: 'code' | 'lobby' = 'lobby',
    stgOverride?: number,
    envOverride?: WeatherMode
  ): Promise<void> {
    const seq = ++this.menuSeq;
    const v = codeRaw.trim().toLowerCase().replace(/^(?:p|g)-/i, '').replace(/[^a-z0-9]/g, '');
    if (!v) {
      if (fallbackScreen === 'code') this.codeScreen(preferMode, '방 코드를 입력해 주세요.');
      else if (preferMode === 'pvp') void this.pvpLobbyScreen('방 코드를 입력해 주세요.');
      else void this.social('방 코드를 입력해 주세요.');
      return;
    }
    const ready = await net.ensureMultiplayerReady();
    if (seq !== this.menuSeq) return;
    if (!ready.ok) {
      const err = ready.error || '멀티플레이 서버에 연결할 수 없어요.';
      if (fallbackScreen === 'code') this.codeScreen(preferMode, err);
      else if (preferMode === 'pvp') void this.pvpLobbyScreen(err);
      else void this.social(err);
      return;
    }
    const res = await net.lookupRoom(v, preferMode);
    if (seq !== this.menuSeq) return;
    if (!res.exists) {
      const err = res.error || '해당 코드의 방을 찾을 수 없어요.';
      if (fallbackScreen === 'code') this.codeScreen(preferMode, err);
      else if (preferMode === 'pvp') void this.pvpLobbyScreen(err);
      else void this.social(err);
      return;
    }
    const actualMode = res.mode || preferMode;
    this.joinRoom(res.code || v, false, actualMode, stgOverride || res.stg, envOverride || res.env);
  }

  private joinRoom(code: string, host: boolean, mode: 'coop' | 'pvp' = 'coop', stgOverride?: number, envOverride?: WeatherMode): void {
    this.lastRoomSig = '';
    this.roomNotice = '';
    this.inRoom = true;
    this.soloPvpMode = false;
    this.soloCoopAiCount = 0;
    this.roomMode = mode;
    this.pvpMode = mode === 'pvp';
    this.roomAiCount = host ? Math.max(0, Math.min(MAX_AI_BOTS, mode === 'pvp' ? this.pvpAiCount : this.coopAiCount)) : 0;
    this.RCODE = code;
    this.HOSTF = host;
    this.GOT = 0;
    this.LN = -1;
    this.remoteSmooth.clear();
    this.remoteBullets = [];
    this.remoteCoopBots = [];
    if (stgOverride && stgOverride >= 1 && stgOverride <= ST.length) {
      this.stg = stgOverride;
    }
    if (!host && envOverride && WEATHER_OPTIONS.some((o) => o.id === envOverride)) {
      this.weatherMode = envOverride;
    }
    if (host && mode === 'pvp') {
      const myPeer = net.getMyPeerId() || 'me';
      this.pvpTeamMap = { [myPeer]: this.pvpMyTeam };
      this.pvpTeamScores = { red: 0, blue: 0 };
    } else if (!host) {
      this.pvpTeamMap = {};
      this.pvpTeamScores = { red: 0, blue: 0 };
    }
    net.joinRoom(
      code,
      {
        st: 'lobby',
        rmode: mode,
        h: host ? 1 : 0,
        go: 0,
        d: 0,
        stg: this.stg,
        ...(host ? { env: this.weatherMode } : {}),
        ai: host ? this.roomAiCount : 0,
        ax: this.ACCOUNT_XP,
        wg: this.getGunGrade(0),
        nk: this.NICK || this.UD || '플레이어',
        ...(mode === 'pvp' && host
          ? {
              tm: this.pvpTeamMode,
              tA: this.pvpTeamASize,
              tB: this.pvpTeamBSize,
              team: this.pvpMyTeam,
              tmap: { ...this.pvpTeamMap },
            }
          : mode === 'pvp'
          ? { team: this.pvpMyTeam }
          : {}),
      },
      mode
    );
    net.updateLobbyPresence({ rc: code, rmode: mode, ax: this.ACCOUNT_XP });
    this.roomScreen();
  }

  private getWeatherMeta(w: WeatherMode = this.weatherMode) {
    return WEATHER_OPTIONS.find((o) => o.id === w) || WEATHER_OPTIONS[0];
  }

  private setWeatherMode(w: WeatherMode, syncRoom = false): void {
    this.weatherMode = w;
    try {
      localStorage.setItem('gunevo_weather', w);
    } catch {
      // ignore
    }
    if (syncRoom && this.inRoom && this.HOSTF) {
      net.updateRoomPresence({ env: w });
    }
  }

  private cycleWeatherMode(syncRoom = false): WeatherMode {
    const idx = WEATHER_OPTIONS.findIndex((o) => o.id === this.weatherMode);
    const next = WEATHER_OPTIONS[(idx + 1 + WEATHER_OPTIONS.length) % WEATHER_OPTIONS.length].id;
    this.setWeatherMode(next, syncRoom);
    return next;
  }

  private syncEnvFromHost(pr?: PeerPresence): void {
    if (!pr?.env) return;
    if (WEATHER_OPTIONS.some((o) => o.id === pr.env) && this.weatherMode !== pr.env) {
      this.weatherMode = pr.env;
    }
  }

  private getMaxSightDist(): number {
    return Math.min(MAX_VIEW_DISTANCE, getWeatherSightLimit(this.weatherMode));
  }

  private getAiDetectRange(bot?: AiBot): number {
    let range = getWeatherEnemySightRadius(this.weatherMode, this.pvpMode);
    if (bot) {
      if (bot.trait.traitId === 'sniper') range *= 1.18;
      else if (bot.trait.traitId === 'commander') range *= 1.1;
      else if (bot.trait.traitId === 'rusher') range *= 0.92;
      if (bot.z > 24) range *= 1.12;
    }
    return Math.min(Math.round(MAX_VIEW_DISTANCE * 0.85), Math.round(range));
  }

  private getMonsterDetectRange(isBoss: boolean): number {
    const base = isBoss ? 1280 : 1020;
    return Math.round(base * getWeatherDetectScale(this.weatherMode));
  }

  private isPlayerHiddenFromAi(): boolean {
    if (!this.P) return false;
    if (isEntityUnderCover(this.stg, this.P.x, this.P.y, this.PZ)) return true;
    const speed = Math.hypot(this.actualVx, this.actualVy);
    return hasAmbushCover(this.stg, this.P.x, this.P.y, this.PZ) && (speed < 48 || this.ADS);
  }

  private isTeamMode(): boolean {
    return this.pvpMode && this.pvpTeamMode === 'team';
  }

  private getMyTeam(): PvpTeamId {
    if (this.inRoom) {
      const myPeer = net.getMyPeerId();
      if (myPeer && this.pvpTeamMap[myPeer]) return this.pvpTeamMap[myPeer];
    }
    return this.pvpMyTeam;
  }

  private getPeerTeam(peerId: string): PvpTeamId | null {
    if (!this.isTeamMode()) return null;
    if (peerId === 'me' || (this.inRoom && peerId === net.getMyPeerId())) return this.getMyTeam();
    if (this.pvpTeamMap[peerId]) return this.pvpTeamMap[peerId];
    const bot = this.aiBots.find((b) => b.id === peerId);
    if (bot?.team) return bot.team;
    const rem = this.remoteSmooth.get(peerId);
    if (rem?.team) return rem.team;
    const rp = net.getRoomPeers().find((p) => p.peer === peerId);
    if (rp?.presence?.team === 'red' || rp?.presence?.team === 'blue') return rp.presence.team;
    return null;
  }

  private isSameTeam(a?: PvpTeamId | null, b?: PvpTeamId | null): boolean {
    return this.isTeamMode() && Boolean(a && b && a === b);
  }

  private normPvpActorId(id?: string | null): string {
    if (!id || id === 'me' || (this.inRoom && id === net.getMyPeerId())) return 'me';
    return id;
  }

  private makeFfaPactKey(idA: string, idB: string): string {
    return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
  }

  private areHostileInPvp(idA?: string | null, idB?: string | null): boolean {
    const a = this.normPvpActorId(idA);
    const b = this.normPvpActorId(idB);
    if (a === b) return false;
    if (this.isTeamMode()) {
      return !this.isSameTeam(this.getPeerTeam(a), this.getPeerTeam(b));
    }
    return !this.ffaPacts.has(this.makeFfaPactKey(a, b));
  }

  private getPvpActorLabel(id: string): string {
    const n = this.normPvpActorId(id);
    if (n === 'me') return sn(this.NICK || this.UD || '나', 10);
    const bot = this.aiBots.find((b) => b.id === n);
    if (bot) return sn(bot.nk, 10);
    const rem = this.remoteSmooth.get(n);
    if (rem) return sn(rem.nk || '상대', 10);
    return n;
  }

  private pushDiploFeed(text: string, color = '#4cc9f0'): void {
    this.killFeed.unshift({
      name: text,
      count: 1,
      color,
      boss: false,
      t: 4.0,
      maxT: 4.0,
    });
    if (this.killFeed.length > 5) this.killFeed.length = 5;
  }

  private setFfaPact(idA: string, idB: string, enabled: boolean, durationSec = 0, announce = true): void {
    const a = this.normPvpActorId(idA);
    const b = this.normPvpActorId(idB);
    if (a === b) return;
    const key = this.makeFfaPactKey(a, b);
    if (enabled) {
      this.ffaPacts.add(key);
      if (durationSec > 0) this.ffaPactExpiry.set(key, this.t + durationSec);
      else this.ffaPactExpiry.delete(key);
      if (this.ffaFocusTargetId === a) this.ffaFocusAttackers.delete(b);
      if (this.ffaFocusTargetId === b) this.ffaFocusAttackers.delete(a);
      if (announce) {
        this.pushDiploFeed(`🤝 ${this.getPvpActorLabel(a)} ↔ ${this.getPvpActorLabel(b)} 임시 팀!`, '#4cd964');
      }
    } else {
      const had = this.ffaPacts.delete(key);
      this.ffaPactExpiry.delete(key);
      if (had && announce) {
        this.pushDiploFeed(`⚔️ ${this.getPvpActorLabel(a)} ↔ ${this.getPvpActorLabel(b)} 동맹 해제`, '#ff9f43');
      }
    }
  }

  private setFfaGangUp(targetId: string, callerId: string, includeAll = false, announce = true): void {
    const tId = this.normPvpActorId(targetId);
    const cId = this.normPvpActorId(callerId);
    if (cId === 'me' || callerId === 'all') {
      this.setFfaPact('me', tId, false, 0, false);
    }
    this.ffaFocusTargetId = tId;
    this.ffaFocusUntil = this.t + 26;
    this.ffaFocusAttackers.clear();
    for (const bot of this.aiBots) {
      if (bot.id === tId) continue;
      if (callerId === 'all') {
        if (!this.isFfaPactPair(bot.id, tId)) {
          this.ffaFocusAttackers.add(bot.id);
        }
      } else {
        const isCallerAlly = !this.areHostileInPvp(bot.id, cId);
        const canAttackTarget = this.areHostileInPvp(bot.id, tId);
        if (canAttackTarget && (isCallerAlly || (includeAll && bot.trait.gankTendency >= 0.65))) {
          this.ffaFocusAttackers.add(bot.id);
        }
      }
    }
    // Ensure at least 2 willing bots join when caller explicitly orders a gang-up
    if ((cId === 'me' || callerId === 'all') && this.ffaFocusAttackers.size < 2) {
      for (const bot of this.aiBots) {
        if (bot.id === tId || this.ffaFocusAttackers.has(bot.id)) continue;
        if (!this.isFfaPactPair(bot.id, tId)) {
          this.ffaFocusAttackers.add(bot.id);
          if (this.ffaFocusAttackers.size >= 2) break;
        }
      }
    }
    if (announce && this.ffaFocusAttackers.size > 0) {
      this.pushDiploFeed(`🎯 전원 집중! ${this.getPvpActorLabel(tId)} 다구리 개시!`, '#fb923c');
    }
  }

  private isFfaPactPair(idA: string, idB: string): boolean {
    const a = this.normPvpActorId(idA);
    const b = this.normPvpActorId(idB);
    return a === b || this.ffaPacts.has(this.makeFfaPactKey(a, b));
  }

  private clearFfaGangUp(announce = true): void {
    const had = Boolean(this.ffaFocusTargetId);
    this.ffaFocusTargetId = null;
    this.ffaFocusUntil = 0;
    this.ffaFocusAttackers.clear();
    if (had && announce) {
      this.pushDiploFeed('🚫 다구리 표적 해제', '#94a3b8');
    }
  }

  private clearAllFfaPacts(announce = true): void {
    const had = this.ffaPacts.size > 0;
    this.ffaPacts.clear();
    this.ffaPactExpiry.clear();
    this.pendingFfaInviteBotId = null;
    this.pendingFfaInviteUntil = 0;
    if (had && announce) {
      this.pushDiploFeed('⚔️ 모든 임시 동맹 해산! 전원 자유 교전!', '#ff6b6b');
    }
  }

  private parseMentionedBots(text: string): string[] {
    const hits: string[] = [];
    const rules: Array<[RegExp, string]> = [
      [/알파|alpha|1번/i, 'ai-1'],
      [/브라보|bravo|2번/i, 'ai-2'],
      [/찰리|charlie|3번/i, 'ai-3'],
      [/델타|delta|4번/i, 'ai-4'],
      [/에코|echo|5번/i, 'ai-5'],
      [/폭스|fox|6번/i, 'ai-6'],
    ];
    for (const [re, id] of rules) {
      if (re.test(text) && this.aiBots.some((b) => b.id === id)) {
        hits.push(id);
      }
    }
    return hits;
  }

  private handlePlayerFfaChatDiplomacy(rawText: string): void {
    if (!this.pvpMode || this.isTeamMode() || this.aiBots.length === 0) return;
    if (this.inRoom && !this.HOSTF) return;
    const t = rawText.trim();
    if (!t) return;

    const mentioned = this.parseMentionedBots(t);
    const mentionsAll = /모두|전부|다같이|다\s*같이|전원|다들|우리\s*다/.test(t);

    if (/다구리\s*(해제|취소|그만|끝)|다굴\s*(해제|취소|그만|끝)|표적\s*(해제|취소)/.test(t)) {
      this.clearFfaGangUp(true);
      return;
    }

    if (/다구리|다굴|일점사|집중\s*공격|같이\s*잡|조져|패자|노려|먼저\s*잡|1위\s*잡|일등\s*잡/.test(t)) {
      let targetId = mentioned[0];
      if (!targetId && /1위|일등|선두|꼴등/.test(t)) {
        const sorted = [...this.aiBots].sort((a, b) => (/꼴등/.test(t) ? a.k - b.k : b.k - a.k));
        targetId = sorted[0]?.id;
      }
      if (!targetId && mentioned.length === 0) {
        // Default to top kill bot not currently allied with player
        const candidates = [...this.aiBots]
          .filter((b) => this.areHostileInPvp('me', b.id))
          .sort((a, b) => b.k - a.k);
        targetId = (candidates[0] || [...this.aiBots].sort((a, b) => b.k - a.k)[0])?.id;
      }
      if (targetId) {
        this.setFfaGangUp(targetId, 'all', true, true);
      }
      return;
    }

    if (/동맹\s*(해제|취소|해산|끝)|팀\s*(해제|취소|해산|끝)|배신|해산|공격해|이제\s*싸/.test(t)) {
      if (mentioned.length > 0 && !mentionsAll) {
        for (const id of mentioned) this.setFfaPact('me', id, false, 0, true);
      } else {
        this.clearAllFfaPacts(true);
      }
      return;
    }

    if (/팀\s*(하자|먹자|할래|맺|결성)|편\s*(먹|하자|들)|동맹|공격\s*(하지|금지|마)|때리지|쏘지\s*마|아군\s*하자|휴전|평화|손잡/.test(t)) {
      if (mentioned.length >= 2 && /끼리|서로/.test(t)) {
        for (let i = 0; i < mentioned.length; i++) {
          for (let j = i + 1; j < mentioned.length; j++) {
            this.setFfaPact(mentioned[i], mentioned[j], true, 36, true);
          }
        }
        return;
      }
      const targets =
        mentioned.length > 0
          ? mentioned
          : mentionsAll
          ? this.aiBots.map((b) => b.id)
          : [this.aiBots.slice().sort((a, b) => b.trait.coopTendency - a.trait.coopTendency)[0]?.id].filter(Boolean);
      for (const id of targets) {
        this.setFfaPact('me', id, true, 0, true);
      }
      return;
    }

    if (
      this.pendingFfaInviteBotId &&
      this.pendingFfaInviteUntil >= this.t &&
      /^(ㅇㅋ|오케이|좋아|콜|응|그래|수락|알겠|팀|동맹|ok)/i.test(t)
    ) {
      const inviter = this.pendingFfaInviteBotId;
      this.pendingFfaInviteBotId = null;
      this.pendingFfaInviteUntil = 0;
      this.setFfaPact('me', inviter, true, 0, true);
    }
  }

  private stepAutonomousFfaDiplomacy(dt: number): void {
    if (!this.pvpMode || this.isTeamMode() || this.aiBots.length < 2) return;
    if (this.inRoom && !this.HOSTF) return;

    // Expire timed AI-AI pacts and active gang-up window
    for (const [key, exp] of this.ffaPactExpiry.entries()) {
      if (this.t >= exp) {
        this.ffaPactExpiry.delete(key);
        this.ffaPacts.delete(key);
        const [a, b] = key.split('|');
        this.pushDiploFeed(`⚔️ ${this.getPvpActorLabel(a)} ↔ ${this.getPvpActorLabel(b)} 임시 동맹 종료`, '#94a3b8');
      }
    }
    if (this.ffaFocusTargetId && this.t >= this.ffaFocusUntil) {
      this.clearFfaGangUp(true);
    }
    if (this.pendingFfaInviteBotId && this.t >= this.pendingFfaInviteUntil) {
      this.pendingFfaInviteBotId = null;
    }

    this.ffaAutoDiploCd -= dt;
    if (this.ffaAutoDiploCd > 0) return;
    this.ffaAutoDiploCd = 11 + Math.random() * 6;

    const aliveBots = this.aiBots.filter((b) => b.alive);
    if (aliveBots.length < 2) return;

    // Determine kill leader among all FFA participants
    let leaderId = 'me';
    let leaderK = this.kills;
    for (const b of aliveBots) {
      if (b.k > leaderK) {
        leaderK = b.k;
        leaderId = b.id;
      }
    }

    // Autonomous gang-up on a dominant kill leader (only when leader has >= 3 kills and no focus active)
    if (!this.ffaFocusTargetId && leaderK >= 3 && Math.random() < 0.45) {
      const initiator = aliveBots.find(
        (b) => b.id !== leaderId && this.areHostileInPvp(b.id, leaderId) && (b.trait.prefersLeader || b.trait.gankTendency >= 0.72)
      );
      if (initiator) {
        this.setFfaGangUp(leaderId, initiator.id, true, false);
        for (const other of aliveBots) {
          if (other.id !== leaderId && other.id !== initiator.id && other.trait.gankTendency >= 0.65 && Math.random() < 0.75) {
            this.ffaFocusAttackers.add(other.id);
            // Temporary shared focus truce between gankers
            if (Math.random() < 0.55) {
              this.setFfaPact(initiator.id, other.id, true, 20, false);
            }
          }
        }
        if (this.ffaFocusAttackers.size >= 2) {
          this.pushDiploFeed(
            `🎯 ${sn(initiator.nk, 8)} 외 ${this.ffaFocusAttackers.size - 1}명 → ${this.getPvpActorLabel(leaderId)} 견제 다구리!`,
            '#fb923c'
          );
          return;
        } else {
          this.clearFfaGangUp(false);
        }
      }
    }

    // Autonomous temporary AI-to-AI pact based on cooperative trait
    const roll = Math.random();
    if (roll < 0.48) {
      const shuffled = [...aliveBots].sort((a, b) => b.trait.coopTendency - a.trait.coopTendency + (Math.random() - 0.5) * 0.4);
      const b1 = shuffled[0];
      const b2 = shuffled.find((x) => x.id !== b1.id && this.areHostileInPvp(b1.id, x.id));
      if (b1 && b2 && (b1.trait.coopTendency + b2.trait.coopTendency) * 0.5 > 0.48) {
        this.setFfaPact(b1.id, b2.id, true, 24 + Math.random() * 12, true);
        return;
      }
    }

    // Cooperative bot occasionally invites player to form a truce in chat
    if (roll >= 0.48 && !this.pendingFfaInviteBotId && Math.random() < 0.5) {
      const suitor = aliveBots
        .filter((b) => b.trait.coopTendency >= 0.55 && this.areHostileInPvp('me', b.id))
        .sort(() => Math.random() - 0.5)[0];
      if (suitor) {
        this.pendingFfaInviteBotId = suitor.id;
        this.pendingFfaInviteUntil = this.t + 18;
        const prof = AI_BOT_PROFILES.find((p) => p.id === suitor.id);
        this.pushChatMessage({
          id: `diplo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          senderId: suitor.id,
          senderNick: suitor.nk,
          isAi: true,
          text: `나(${suitor.trait.shortTag})랑 임시 팀 맺고 같이 싸울래? 채팅에 "콜" 치면 서로 안 쏨!`,
          color: prof?.color || '#4cd964',
          ts: Date.now(),
        });
      }
    }
  }

  private syncTeamConfigFromHost(pr: PeerPresence): void {
    if (pr.tm === 'team' || pr.tm === 'ffa') this.pvpTeamMode = pr.tm;
    if (typeof pr.tA === 'number' && Number.isFinite(pr.tA)) {
      this.pvpTeamASize = Math.max(1, Math.min(10, Math.floor(pr.tA)));
    }
    if (typeof pr.tB === 'number' && Number.isFinite(pr.tB)) {
      this.pvpTeamBSize = Math.max(1, Math.min(10, Math.floor(pr.tB)));
    }
    if (pr.tmap && typeof pr.tmap === 'object') {
      const next: Record<string, PvpTeamId> = {};
      for (const [k, v] of Object.entries(pr.tmap)) {
        if (v === 'red' || v === 'blue') next[k] = v;
      }
      this.pvpTeamMap = next;
      const myPeer = net.getMyPeerId();
      if (myPeer && next[myPeer] && next[myPeer] !== this.pvpMyTeam) {
        this.pvpMyTeam = next[myPeer];
        net.updateRoomPresence({ team: this.pvpMyTeam });
      }
    }
  }

  private getRoomMemberEntries(activeAiCount: number): Array<{ id: string; nick: string; isAi: boolean; isMe: boolean; team: PvpTeamId }> {
    const ps = net.getRoomPeers();
    const out: Array<{ id: string; nick: string; isAi: boolean; isMe: boolean; team: PvpTeamId }> = [];
    for (const p of ps) {
      const nk = p.isMe
        ? `나(${sn(this.NICK || this.UD || '플레이어', 10)})`
        : sn(p.presence?.nk || '플레이어', 12);
      const t = this.pvpTeamMap[p.peer] || (p.presence?.team === 'blue' ? 'blue' : 'red');
      out.push({ id: p.peer, nick: nk, isAi: false, isMe: p.isMe, team: t });
    }
    for (let i = 0; i < activeAiCount; i++) {
      const prof = AI_BOT_PROFILES[i];
      if (!prof) break;
      const t = this.pvpTeamMap[prof.id] || (i % 2 === 0 ? 'red' : 'blue');
      out.push({ id: prof.id, nick: prof.nk, isAi: true, isMe: false, team: t });
    }
    return out;
  }

  private ensureHostTeamMap(): boolean {
    if (!this.HOSTF || this.roomMode !== 'pvp') return false;
    const ps = net.getRoomPeers();
    const validIds = new Set<string>();
    let changed = false;
    const nextMap: Record<string, PvpTeamId> = { ...this.pvpTeamMap };
    let redCount = 0;
    let blueCount = 0;
    const countCurrent = (id: string) => {
      if (nextMap[id] === 'red') redCount++;
      else if (nextMap[id] === 'blue') blueCount++;
    };
    for (const p of ps) {
      validIds.add(p.peer);
      if (nextMap[p.peer]) countCurrent(p.peer);
    }
    for (let i = 0; i < this.roomAiCount; i++) {
      const prof = AI_BOT_PROFILES[i];
      if (!prof) break;
      validIds.add(prof.id);
      if (nextMap[prof.id]) countCurrent(prof.id);
    }
    for (const k of Object.keys(nextMap)) {
      if (!validIds.has(k)) {
        delete nextMap[k];
        changed = true;
      }
    }
    const pickBalanced = (): PvpTeamId => {
      const redNeed = this.pvpTeamASize - redCount;
      const blueNeed = this.pvpTeamBSize - blueCount;
      if (redNeed > blueNeed) return 'red';
      if (blueNeed > redNeed) return 'blue';
      return redCount <= blueCount ? 'red' : 'blue';
    };
    for (const p of ps) {
      if (!nextMap[p.peer]) {
        const t = p.isMe ? this.pvpMyTeam : pickBalanced();
        nextMap[p.peer] = t;
        if (t === 'red') redCount++;
        else blueCount++;
        changed = true;
      }
    }
    for (let i = 0; i < this.roomAiCount; i++) {
      const prof = AI_BOT_PROFILES[i];
      if (!prof) break;
      if (!nextMap[prof.id]) {
        const t = pickBalanced();
        nextMap[prof.id] = t;
        if (t === 'red') redCount++;
        else blueCount++;
        changed = true;
      }
    }
    if (changed) this.pvpTeamMap = nextMap;
    return changed;
  }

  private pushHostTeamPresence(): void {
    if (!this.HOSTF || !this.inRoom || this.roomMode !== 'pvp') return;
    const myPeer = net.getMyPeerId();
    if (myPeer && this.pvpTeamMap[myPeer]) this.pvpMyTeam = this.pvpTeamMap[myPeer];
    net.updateRoomPresence({
      tm: this.pvpTeamMode,
      tA: this.pvpTeamASize,
      tB: this.pvpTeamBSize,
      ai: this.roomAiCount,
      team: this.pvpMyTeam,
      tmap: { ...this.pvpTeamMap },
    });
  }

  private autoBalanceTeams(fillAi = false): void {
    if (!this.HOSTF || this.roomMode !== 'pvp') return;
    const ps = net.getRoomPeers();
    if (fillAi) {
      const needTotal = this.pvpTeamASize + this.pvpTeamBSize;
      this.roomAiCount = Math.max(0, Math.min(MAX_AI_BOTS, needTotal - ps.length));
      this.pvpAiCount = this.roomAiCount;
    }
    const nextMap: Record<string, PvpTeamId> = {};
    let r = 0;
    let b = 0;
    const assignNext = (id: string) => {
      if (r < this.pvpTeamASize && (b >= this.pvpTeamBSize || r <= b)) {
        nextMap[id] = 'red';
        r++;
      } else if (b < this.pvpTeamBSize) {
        nextMap[id] = 'blue';
        b++;
      } else if (r <= b) {
        nextMap[id] = 'red';
        r++;
      } else {
        nextMap[id] = 'blue';
        b++;
      }
    };
    for (const p of ps) assignNext(p.peer);
    for (let i = 0; i < this.roomAiCount; i++) {
      const prof = AI_BOT_PROFILES[i];
      if (!prof) break;
      assignNext(prof.id);
    }
    this.pvpTeamMap = nextMap;
    this.pushHostTeamPresence();
    this.roomScreen();
  }

  private toggleMemberTeam(memberId: string): void {
    if (!this.HOSTF || this.roomMode !== 'pvp') return;
    const cur = this.pvpTeamMap[memberId] || 'red';
    const next: PvpTeamId = cur === 'red' ? 'blue' : 'red';
    this.pvpTeamMap = { ...this.pvpTeamMap, [memberId]: next };
    const myPeer = net.getMyPeerId();
    if (memberId === myPeer) this.pvpMyTeam = next;
    this.pushHostTeamPresence();
    this.roomScreen();
  }

  setPvpTeamSizes(redRaw: number, blueRaw: number, isRoom = false): void {
    const red = Math.max(1, Math.min(10, Math.floor(Number.isFinite(redRaw) ? redRaw : this.pvpTeamASize)));
    const blue = Math.max(1, Math.min(10, Math.floor(Number.isFinite(blueRaw) ? blueRaw : this.pvpTeamBSize)));
    this.pvpTeamASize = red;
    this.pvpTeamBSize = blue;
    if (isRoom && this.inRoom && this.HOSTF && this.roomMode === 'pvp') {
      this.pushHostTeamPresence();
      this.roomScreen();
    } else if (this.scene === 'pvp') {
      void this.pvpLobbyScreen();
    }
  }

  private roomScreen(): void {
    if (!this.inRoom) return;
    const wasRoom = this.scene === 'room';
    this.scene = 'room';
    const ps = net.getRoomPeers();
    this.LN = ps.length;
    const isPvp = this.roomMode === 'pvp';
    const isTeam = isPvp && this.pvpTeamMode === 'team';
    const hostPeer = ps.find((p) => p.presence?.h);
    const activeAiCount = this.HOSTF ? this.roomAiCount : Math.max(0, Math.min(MAX_AI_BOTS, hostPeer?.presence?.ai ?? 0));
    if (isPvp && this.HOSTF && isTeam) {
      this.ensureHostTeamMap();
    }
    const members = isTeam ? this.getRoomMemberEntries(activeAiCount) : [];
    const myRank = getRankForXp(this.ACCOUNT_XP).rank;
    const names = ps.map((p) =>
      p.isMe
        ? `나([${myRank.name}] ${this.NICK || this.UD || '플레이어'})`
        : `[${getRankForXp(p.presence?.ax ?? 0).rank.name}] ${p.presence?.nk || '플레이어'}`
    );
    for (let i = 0; i < activeAiCount; i++) {
      const prof = AI_BOT_PROFILES[i];
      if (prof) names.push(prof.nk);
    }
    const sockReady = net.isSocketReady();
    const tmapSig = isTeam ? members.map((m) => `${m.id}:${m.team}`).join(',') : '';
    const wm = this.getWeatherMeta();
    const roomSig = `${this.RCODE}|${this.roomMode}|${this.HOSTF ? 1 : 0}|${this.stg}|${this.weatherMode}|${activeAiCount}|${this.pvpTeamMode}|${this.pvpTeamASize}v${this.pvpTeamBSize}|${tmapSig}|${sockReady ? 1 : 0}|${this.roomNotice}|${names.join(',')}`;
    if (wasRoom && roomSig === this.lastRoomSig) return;
    this.lastRoomSig = roomSig;
    const curStage = ST[this.stg - 1] || ST[0];
    const extraHostRows: (UIButtonSpec | UIButtonSpec[])[] = [];
    if (isPvp && this.HOSTF) {
      extraHostRows.push([
        {
          id: 'pvp-map-prev',
          label: '◀ 이전 맵',
          onClick: () => {
            this.stg = this.stg <= 1 ? ST.length : this.stg - 1;
            net.updateRoomPresence({ stg: this.stg });
            this.roomScreen();
          },
        },
        {
          id: 'pvp-map-next',
          label: '다음 맵 ▶',
          onClick: () => {
            this.stg = this.stg >= ST.length ? 1 : this.stg + 1;
            net.updateRoomPresence({ stg: this.stg });
            this.roomScreen();
          },
        },
      ]);
      extraHostRows.push({
        id: 'room-mode-toggle',
        label: isTeam
          ? `🏳️ 모드: 팀전 (${this.pvpTeamASize} vs ${this.pvpTeamBSize}) — 눌러서 개인전 전환`
          : '⚔️ 모드: 개인전 (FFA) — 눌러서 팀전 (N vs M) 전환',
        onClick: () => {
          this.pvpTeamMode = isTeam ? 'ffa' : 'team';
          if (this.pvpTeamMode === 'team') {
            this.ensureHostTeamMap();
          }
          this.pushHostTeamPresence();
          this.roomScreen();
        },
      });
      if (isTeam) {
        extraHostRows.push([
          {
            id: 'room-team-balance',
            label: '⚖️ 자동 균등 배정',
            onClick: () => this.autoBalanceTeams(false),
          },
          {
            id: 'room-team-fill-ai',
            label: '🤖 빈자리 AI 자동 채우기',
            onClick: () => this.autoBalanceTeams(true),
          },
        ]);
        for (const m of members) {
          extraHostRows.push({
            id: `room-tm-${m.id}`,
            label:
              m.team === 'red'
                ? `🔴 [레드] ${m.nick}  ⇄  클릭해 블루로 이동`
                : `🔵 [블루] ${m.nick}  ⇄  클릭해 레드로 이동`,
            onClick: () => this.toggleMemberTeam(m.id),
          });
        }
      }
    }
    if (this.HOSTF) {
      extraHostRows.push({
        id: 'room-weather',
        label: `🌦️ 날씨·시간: ${wm.icon} ${wm.label} (${wm.desc}) — 변경`,
        onClick: () => {
          this.cycleWeatherMode(true);
          this.roomScreen();
        },
      });
      extraHostRows.push({
        id: 'room-ai-toggle',
        label: `🤖 AI 함께하기: ${this.roomAiCount === 0 ? '없음' : `${this.roomAiCount}명 (최대 ${MAX_AI_BOTS}명)`}`,
        onClick: () => {
          this.roomAiCount = (this.roomAiCount + 1) % (MAX_AI_BOTS + 1);
          if (isPvp) this.pvpAiCount = this.roomAiCount;
          else this.coopAiCount = this.roomAiCount;
          if (isTeam) this.ensureHostTeamMap();
          net.updateRoomPresence({
            ai: this.roomAiCount,
            ...(isTeam ? { tmap: { ...this.pvpTeamMap } } : {}),
          });
          this.roomScreen();
        },
      });
    }
    const redList = members.filter((m) => m.team === 'red');
    const blueList = members.filter((m) => m.team === 'blue');
    const teamBody = isTeam
      ? `\n모드: ${this.pvpTeamASize} vs ${this.pvpTeamBSize} 팀전 (아군 오사 방지)` +
        `\n🔴 레드 (${redList.length}/${this.pvpTeamASize}): ${redList.map((m) => m.nick).join(', ') || '없음'}` +
        `\n🔵 블루 (${blueList.length}/${this.pvpTeamBSize}): ${blueList.map((m) => m.nick).join(', ') || '없음'}` +
        (this.HOSTF ? '\n아래 이름 버튼을 눌러 팀을 직접 바꾸세요!' : '\n방장이 몇 대 몇과 팀 배정을 조정할 수 있어요.')
      : `\n참가자 (${names.length}명 · AI ${activeAiCount}명): ${names.join(', ') || '연결 중…'}\n전투 시작 후에도 다른 플레이어가 실시간으로 합류할 수 있어요!`;
    const shareUrl = net.getShareInviteUrl(this.RCODE, this.roomMode);
    this.showMenu(
      'panel',
      [
        {
          id: 'room-copy-invite',
          label: shareUrl ? '📋 방 초대 링크·코드 복사' : `📋 방 코드 복사 (${this.RCODE})`,
          onClick: () => {
            const copyText = shareUrl || this.RCODE;
            const onCopied = () => {
              this.roomNotice = shareUrl
                ? `초대 링크와 방 코드(${this.RCODE})를 복사했어요! 앱·웹 친구에게 보내세요 ✔`
                : `방 코드(${this.RCODE})를 복사했어요! ✔`;
              this.roomScreen();
            };
            if (navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(copyText).then(onCopied, () => {
                this.roomNotice = `공유 코드: ${this.RCODE}`;
                this.roomScreen();
              });
            } else {
              this.roomNotice = `공유 코드: ${this.RCODE}`;
              this.roomScreen();
            }
          },
        },
        ...extraHostRows,
        this.HOSTF
          ? {
              id: 'room-start',
              label: isPvp
                ? isTeam
                  ? `⚔️ ${this.pvpTeamASize}v${this.pvpTeamBSize} 팀전 시작`
                  : '⚔️ PvP 대전 시작'
                : '▶ 모두 함께 시작',
              primary: true,
              onClick: () => {
                const nowTs = Date.now();
                this.GOT = nowTs;
                if (isTeam) this.ensureHostTeamMap();
                const myPeer = net.getMyPeerId();
                const myT = isTeam && myPeer && this.pvpTeamMap[myPeer] ? this.pvpTeamMap[myPeer] : this.pvpMyTeam;
                this.pvpMyTeam = myT;
                net.updateRoomPresence({
                  go: nowTs,
                  st: 'play',
                  stg: this.stg,
                  env: this.weatherMode,
                  ai: this.roomAiCount,
                  ...(isPvp
                    ? {
                        tm: this.pvpTeamMode,
                        tA: this.pvpTeamASize,
                        tB: this.pvpTeamBSize,
                        team: myT,
                        tmap: { ...this.pvpTeamMap },
                      }
                    : {}),
                });
                this.start();
              },
            }
          : {
              id: 'room-wait',
              label: isPvp ? '방장이 대전을 시작하면 자동 입장돼요…' : '방장이 시작하길 기다리는 중…',
              disabled: true,
              onClick: () => {},
            },
        {
          id: 'room-leave',
          label: '방 나가기',
          onClick: () => {
            const wasPvp = isPvp;
            this.leaveRoom();
            if (wasPvp) void this.pvpLobbyScreen();
            else void this.social();
          },
        },
      ],
      {
        title: `${isPvp ? (isTeam ? `🏳️ PvP 팀전 (${this.pvpTeamASize}v${this.pvpTeamBSize})` : '⚔️ PvP 방') : '🤝 협동 방'} 코드: ${this.RCODE}`,
        body:
          (sockReady ? '🟢 실시간 방 서버 연결됨 (앱·웹 친구 모두 참가 가능)\n' : '🟡 실시간 방 서버 연결 중…\n') +
          (isPvp
            ? `전장 맵: ${this.stg}. ${curStage.n} · ${wm.icon} ${wm.label}${teamBody}`
            : `전장 맵: ${this.stg}. ${curStage.n} · ${wm.icon} ${wm.label}\n참가자 (${names.length}명 · AI ${activeAiCount}명): ${names.join(', ') || '연결 중…'}\n코드를 알려주거나, 열린 방/친구 목록/초대 링크로 바로 참가할 수 있어요.\n함께하면 공격력 +10%씩 (최대 3명)`),
        notice: this.roomNotice || undefined,
        ...(isPvp && this.HOSTF && isTeam
          ? {
              pvpTeamInputs: {
                red: this.pvpTeamASize,
                blue: this.pvpTeamBSize,
                isRoom: true,
                maxEach: 10,
              },
            }
          : {}),
      }
    );
  }

  private leaveRoom(): void {
    this.lastRoomSig = '';
    if (this.inRoom) {
      net.leaveRoom();
      this.inRoom = false;
    }
    this.roomMode = 'coop';
    this.pvpMode = false;
    this.roomAiCount = 0;
    this.pvpTeamMap = {};
    this.pvpTeamScores = { red: 0, blue: 0 };
    this.remoteSmooth.clear();
    this.remoteBullets = [];
    this.remoteCoopBots = [];
    this.aiBots = [];
    this.aiPvpBullets = [];
    this.TB = 1;
    this.AQ = [];
  }

  private pickPvpSpawn(team?: PvpTeamId): { x: number; y: number } {
    const corners =
      team === 'red'
        ? [
            { x: 340, y: 420 },
            { x: 340, y: WORLD_H * 0.5 },
            { x: 340, y: WORLD_H - 420 },
          ]
        : team === 'blue'
        ? [
            { x: WORLD_W - 340, y: 420 },
            { x: WORLD_W - 340, y: WORLD_H * 0.5 },
            { x: WORLD_W - 340, y: WORLD_H - 420 },
          ]
        : [
            { x: 360, y: 420 },
            { x: WORLD_W - 360, y: 420 },
            { x: 360, y: WORLD_H - 420 },
            { x: WORLD_W - 360, y: WORLD_H - 420 },
            { x: WORLD_W * 0.5, y: 360 },
            { x: WORLD_W * 0.5, y: WORLD_H - 360 },
          ];
    const foes = [...this.remoteSmooth.values()].filter(
      (s) => s.alive && (!team || !this.isSameTeam(team, s.team || this.getPeerTeam(s.peer)))
    );
    let rawX = corners[0].x;
    let rawY = corners[0].y;
    if (foes.length === 0) {
      const pick = corners[Math.floor(Math.random() * corners.length)];
      rawX = pick.x + (Math.random() - 0.5) * 90;
      rawY = pick.y + (Math.random() - 0.5) * 90;
    } else {
      let best = corners[0];
      let bestMinD = -1;
      for (const c of corners) {
        let minD = Infinity;
        for (const f of foes) {
          const d = Math.hypot(c.x - f.x, c.y - f.y);
          if (d < minD) minD = d;
        }
        if (minD > bestMinD) {
          bestMinD = minD;
          best = c;
        }
      }
      rawX = Math.max(80, Math.min(WORLD_W - 80, best.x + (Math.random() - 0.5) * 80));
      rawY = Math.max(80, Math.min(WORLD_H - 80, best.y + (Math.random() - 0.5) * 80));
    }
    const res = resolveCircleMapStructures(this.stg, rawX, rawY, 0, 18, 10, 28);
    return {
      x: Math.max(80, Math.min(WORLD_W - 80, res.x)),
      y: Math.max(80, Math.min(WORLD_H - 80, res.z)),
    };
  }

  private syncPeersToSmooth(peers: RoomPeerInfo[]): void {
    const now = performance.now();
    const activeIds = new Set<string>();
    for (const p of peers) {
      if (p.isMe || !p.presence || p.presence.st !== 'play' || p.presence.x == null) continue;
      activeIds.add(p.peer);
      const q = p.presence;
      const wx = (q.x ?? 0.5) * WORLD_W;
      const wy = (q.y ?? 0.5) * WORLD_H;
      const wz = Math.max(0, q.pz ?? 0);
      const wa = +(q.a ?? 0);
      const wpitch = +(q.pitch ?? 0);
      const prev = this.remoteSmooth.get(p.peer);
      if (!prev) {
        this.remoteSmooth.set(p.peer, {
          peer: p.peer,
          x: wx,
          y: wy,
          z: wz,
          a: wa,
          pitch: wpitch,
          tx: wx,
          ty: wy,
          tz: wz,
          ta: wa,
          tpitch: wpitch,
          vx: q.vx ?? 0,
          vy: q.vy ?? 0,
          lastPacketAt: now,
          updatedAt: p.updatedAt,
          hp: q.hp ?? 180,
          mx: q.mx || 180,
          g: q.g ?? 0,
          sk: q.sk || 'base',
          au: q.au || 'none',
          m: q.m || 'm9',
          lv: q.lv ?? 1,
          k: q.k ?? 0,
          invuln: q.invuln ?? 0,
          alive: q.d ? 0 : 1,
          slot: q.slot === 'melee' ? 'melee' : 'gun',
          wg: q.wg || null,
          ax: q.ax ?? 0,
          team: q.team === 'red' || q.team === 'blue' ? q.team : undefined,
          nk: q.nk || '플레이어',
        });
      } else if (p.updatedAt > prev.updatedAt) {
        prev.tx = wx;
        prev.ty = wy;
        prev.tz = wz;
        prev.ta = wa;
        prev.tpitch = wpitch;
        prev.vx = q.vx ?? prev.vx;
        prev.vy = q.vy ?? prev.vy;
        prev.lastPacketAt = now;
        prev.updatedAt = p.updatedAt;
        prev.hp = q.hp ?? prev.hp;
        prev.mx = q.mx || prev.mx;
        prev.g = q.g ?? prev.g;
        prev.sk = q.sk || prev.sk;
        prev.au = q.au || prev.au;
        prev.m = q.m || prev.m;
        prev.lv = q.lv ?? prev.lv;
        prev.k = q.k ?? prev.k;
        prev.invuln = q.invuln ?? prev.invuln;
        prev.alive = q.d ? 0 : 1;
        prev.slot = q.slot === 'melee' ? 'melee' : 'gun';
        if (q.wg !== undefined) prev.wg = q.wg || null;
        if (q.ax !== undefined) prev.ax = q.ax;
        if (q.team === 'red' || q.team === 'blue') prev.team = q.team;
        if (q.nk) prev.nk = q.nk;
      }
    }
    for (const peer of this.remoteSmooth.keys()) {
      if (!activeIds.has(peer)) {
        // Keep pvp_move-driven peers for up to 5s even before next peers snapshot
        const cur = this.remoteSmooth.get(peer);
        if (!cur || Date.now() - cur.updatedAt > 5000) {
          this.remoteSmooth.delete(peer);
        }
      }
    }
  }

  private handlePvpEvent(ev: PvpEvent): void {
    if (ev.type === 'room_chat') {
      if (!this.inRoom || !this.started) return;
      const mySenderId = net.getMyPeerId() || this.UD || 'me';
      if (!ev.isAi && ev.senderId === mySenderId) return;
      const added = this.pushChatMessage({
        id: ev.id,
        senderId: ev.senderId || 'peer',
        senderNick: ev.senderNick,
        isAi: ev.isAi,
        isMe: false,
        text: ev.text,
        color: ev.color || (ev.isAi ? '#4cc9f0' : '#f8fafc'),
        ts: ev.ts || Date.now(),
      });
      if (added && !ev.isAi && this.aiBots.length > 0 && (!this.inRoom || this.HOSTF)) {
        void this.triggerAiChat('player_chat', `${ev.senderNick}: ${ev.text}`, true);
      }
      return;
    }
    if (ev.type === 'coop_bots') {
      if (!this.inRoom || this.pvpMode || this.HOSTF) return;
      this.remoteCoopBots = ev.bots.map((b) => ({
        peer: b.id,
        by: null,
        isMe: false,
        updatedAt: Date.now(),
        presence: {
          rmode: 'coop',
          st: 'play',
          x: b.x,
          y: b.y,
          pz: b.pz,
          a: b.a,
          g: b.g,
          wg: b.wg || null,
          sk: b.sk,
          au: b.au,
          m: b.m,
          hp: b.hp,
          mx: b.mx,
          lv: b.lv,
          k: b.k,
          d: b.alive ? 0 : 1,
          slot: b.slot,
          ...(b.stealth ? { stealth: 1 } : {}),
          nk: b.nk,
        },
      }));
      return;
    }
    if (!this.inRoom || !this.pvpMode) return;
    const nowPerf = performance.now();
    const nowMs = Date.now();
    if (ev.type === 'pvp_move') {
      const wx = ev.x * WORLD_W;
      const wy = ev.y * WORLD_H;
      const prev = this.remoteSmooth.get(ev.peer);
      if (!prev) {
        this.remoteSmooth.set(ev.peer, {
          peer: ev.peer,
          x: wx,
          y: wy,
          z: ev.z,
          a: ev.a,
          pitch: ev.pitch,
          tx: wx,
          ty: wy,
          tz: ev.z,
          ta: ev.a,
          tpitch: ev.pitch,
          vx: ev.vx,
          vy: ev.vy,
          lastPacketAt: nowPerf,
          updatedAt: nowMs,
          hp: ev.hp,
          mx: ev.mx,
          g: ev.g,
          sk: ev.sk,
          au: ev.au,
          m: ev.m,
          lv: ev.lv,
          k: ev.k,
          invuln: ev.invuln,
          alive: ev.alive,
          slot: ev.slot,
          wg: ev.wg || null,
          ax: ev.ax ?? 0,
          team: ev.team,
          stealth: ev.stealth ? 1 : 0,
          nk: ev.nk,
        });
      } else {
        if (prev.alive && !ev.alive) {
          this.spawnCharacterDebris(prev.x, prev.y, prev.z, prev.sk, prev.au, prev.g, prev.vx * 0.35, prev.vy * 0.35);
          if (ev.peer.startsWith('ai-')) {
            this.aiDeathOrigins.set(ev.peer, {
              x: prev.x,
              y: prev.y,
              z: prev.z,
              ang: prev.a,
              pitch: prev.pitch,
              t: 0,
            });
          }
        }
        const teleported = Math.hypot(wx - prev.x, wy - prev.y) > 360 || (!prev.alive && ev.alive);
        if (teleported) {
          prev.x = wx;
          prev.y = wy;
          prev.z = ev.z;
          prev.a = ev.a;
        }
        prev.tx = wx;
        prev.ty = wy;
        prev.tz = ev.z;
        prev.ta = ev.a;
        prev.tpitch = ev.pitch;
        prev.vx = ev.vx;
        prev.vy = ev.vy;
        prev.lastPacketAt = nowPerf;
        prev.updatedAt = nowMs;
        prev.hp = ev.hp;
        prev.mx = ev.mx;
        prev.g = ev.g;
        prev.sk = ev.sk;
        prev.au = ev.au;
        prev.m = ev.m;
        prev.lv = ev.lv;
        prev.k = ev.k;
        prev.invuln = ev.invuln;
        prev.alive = ev.alive;
        prev.slot = ev.slot;
        if (ev.wg !== undefined) prev.wg = ev.wg || null;
        if (ev.ax !== undefined) prev.ax = ev.ax;
        if (ev.team) prev.team = ev.team;
        prev.stealth = ev.stealth ? 1 : 0;
        prev.nk = ev.nk;
      }
      return;
    }

    if (ev.type === 'pvp_shot') {
      if (this.remoteBullets.length > 140) this.remoteBullets.shift();
      this.remoteBullets.push({
        x: ev.x,
        y: ev.y,
        z: ev.z,
        vx: ev.vx,
        vy: ev.vy,
        vz: ev.vz,
        c: ev.c,
        w: ev.w,
        kind: (ev.kind as BulletKind) || 'bullet',
        expl: ev.expl,
        l: 1.4,
        trail: [],
        projShape: ev.projShape,
        projParts: ev.projParts,
        projColor: ev.projColor,
        projScale: ev.projScale,
        projSpin: ev.projSpin,
        projTrail: ev.projTrail,
        projTraits: ev.projTraits,
        grenadeId: ev.grenadeId,
        grenadeFx: ev.grenadeFx,
      });
      return;
    }

    if (ev.type === 'pvp_melee') {
      this.meleeSlashFx.push({
        x: ev.x,
        y: ev.y,
        a: ev.a,
        arc: ev.arc,
        range: ev.range,
        c: ev.c,
        t: 0.22,
        maxT: 0.22,
      });
      return;
    }

    if (ev.type === 'pvp_damaged') {
      if (!this.started || this.over) return;
      if (ev.targetBot) {
        if (!this.HOSTF) return;
        const bot = this.aiBots.find((b) => b.id === ev.targetBot);
        if (bot) {
          if (!this.areHostileInPvp(ev.fromPeer, bot.id)) return;
          this.damageAiBotPvp(
            bot,
            ev.dmg,
            ev.crit,
            ev.kx,
            ev.ky,
            ev.expl,
            ev.fromPeer,
            ev.fromNick,
            ev.gunId,
            ev.weaponSlot || 'gun',
            ev.weaponId,
            ev.weaponName
          );
        }
        return;
      }
      if (this.pvpRespawnT > 0 || this.pvpInvulnT > 0) return;
      if (!this.areHostileInPvp(ev.fromPeer, 'me')) return;
      const isCustomGun = (!ev.weaponSlot || ev.weaponSlot === 'gun') && ev.gunId >= BASE_GUN_COUNT;
      const dmg = isCustomGun
        ? Math.max(1, ev.dmg)
        : (ev.expl ? Math.max(1, ev.dmg) : Math.min(120, Math.max(1, ev.dmg))) * Math.max(0.25, 1 - this.P.ar * 0.65);
      this.P.hp -= dmg;
      this.HURT = 0.28;
      sound.playHurt();
      if (ev.kx || ev.ky) {
        this.extVx = Math.max(-950, Math.min(950, this.extVx + ev.kx));
        this.extVy = Math.max(-950, Math.min(950, this.extVy + ev.ky));
        if (ev.expl) {
          this.PVZ = Math.max(this.PVZ, 260);
        }
      }
      this.DN.push({
        x: this.P.x + (Math.random() - 0.5) * 10,
        y: this.P.y - this.P.r,
        v: dmg,
        t: 0.7,
        p: 1,
      });
      if (this.P.hp <= 0) {
        this.enterPlayerDeathCam(ev.fromPeer, ev.fromNick, ev.kx, ev.ky);
        net.sendPvpKill({
          killerPeer: ev.fromPeer,
          killerNick: ev.fromNick,
          victimNick: this.NICK || this.UD || '플레이어',
          gunId: ev.gunId,
          weaponSlot: ev.weaponSlot || 'gun',
          weaponId: ev.weaponId,
          weaponName: ev.weaponName,
        });
      }
      return;
    }

    if (ev.type === 'pvp_kill') {
      const wSlot: 'gun' | 'melee' | 'grenade' =
        ev.weaponSlot === 'melee' ? 'melee' : ev.weaponSlot === 'grenade' ? 'grenade' : 'gun';
      const wInfo = this.resolveKillWeaponInfo(wSlot, ev.gunId, ev.weaponId, ev.weaponName);
      const myPeer = net.getMyPeerId();
      const iKilled = Boolean(myPeer && ev.killerPeer === myPeer);
      const kTeam = this.isTeamMode() ? this.getPeerTeam(ev.killerPeer) : null;
      const vTeam = this.isTeamMode() ? this.getPeerTeam(ev.victimPeer) : null;
      if (this.isTeamMode() && kTeam && kTeam !== vTeam) {
        this.pvpTeamScores[kTeam]++;
      }
      const feedColor = iKilled
        ? '#ffd166'
        : this.isTeamMode() && kTeam === this.getMyTeam()
        ? '#4cc9f0'
        : '#ff4d6d';
      this.killFeed.unshift({
        name: `⚔️ ${sn(ev.killerNick, 8)} → ${sn(ev.victimNick, 8)}`,
        count: 1,
        color: feedColor,
        boss: iKilled,
        t: 4.5,
        maxT: 4.5,
        weaponSlot: wInfo.slot,
        gunId: wInfo.gunId,
        weaponId: wInfo.weaponId,
        weaponName: wInfo.name,
      });
      if (this.killFeed.length > 5) this.killFeed.length = 5;

      if (iKilled) {
        this.kills++;
        this.recordMissionProgress('enemy_kill', 1);
        this.awardCombatCoins(15);
        this.P.hp = Math.min(this.P.mx, this.P.hp + 35);
        this.P.gp += 1;
        this.showWeaponBanner(
          1.85,
          `${sn(ev.victimNick, 10)} 처치! +1P [U]`,
          wInfo.slot,
          wInfo.gunId,
          wInfo.weaponId,
          wInfo.name
        );
        this.triggerHitMarker('kill');
        sound.playGunUpgrade();
        if (this.aiBots.length > 0) {
          void this.triggerAiChat('player_kill', `${ev.killerNick}가 ${ev.victimNick} 처치 (${wInfo.name})`);
        }
      }
    }
  }

  private smoothRemoteStates(dt: number): void {
    const now = performance.now();
    const k = 1 - Math.exp(-22 * dt);
    const kAng = 1 - Math.exp(-26 * dt);
    for (const s of this.remoteSmooth.values()) {
      const age = Math.min(0.14, Math.max(0, (now - s.lastPacketAt) / 1000));
      const predX = Math.max(16, Math.min(WORLD_W - 16, s.tx + s.vx * age));
      const predY = Math.max(16, Math.min(WORLD_H - 16, s.ty + s.vy * age));
      s.x += (predX - s.x) * k;
      s.y += (predY - s.y) * k;
      s.z += (s.tz - s.z) * k;
      const dAng = Math.atan2(Math.sin(s.ta - s.a), Math.cos(s.ta - s.a));
      s.a += dAng * kAng;
      s.pitch += (s.tpitch - s.pitch) * kAng;
    }
  }

  private sendPvpMoveNow(): void {
    if (!this.inRoom || !this.pvpMode || !this.P) return;
    net.sendPvpMove({
      x: +(this.P.x / WORLD_W).toFixed(4),
      y: +(this.P.y / WORLD_H).toFixed(4),
      z: Math.round(this.PZ),
      vx: Math.round(this.actualVx),
      vy: Math.round(this.actualVy),
      a: +this.P.ang.toFixed(3),
      pitch: +(this.P.pitch || 0).toFixed(3),
      g: this.P.tier,
      wg: this.getGunGrade(this.P.tier),
      ax: this.ACCOUNT_XP,
      sk: this.EQ.s,
      au: this.EQ.a,
      m: this.EQ.m,
      gr: this.EQ.g,
      hp: Math.round(this.P.hp),
      mx: Math.round(this.P.mx),
      lv: this.P.lv,
      k: this.kills,
      invuln: this.pvpInvulnT > 0 ? 1 : 0,
      alive: this.pvpRespawnT > 0 ? 0 : 1,
      slot: this.activeSlot,
      ...(this.isTeamMode() ? { team: this.getMyTeam() } : {}),
      ...(this.pvpMode && this.isPlayerHiddenFromAi() ? { stealth: 1 } : {}),
      nk: this.NICK || this.UD || '플레이어',
    });
    this.lastSentPvp = { x: this.P.x, y: this.P.y, z: this.PZ, a: this.P.ang, pitch: this.P.pitch || 0 };
  }

  private aiBotToRoomPeer(bot: AiBot): RoomPeerInfo {
    return {
      peer: bot.id,
      by: null,
      isMe: false,
      updatedAt: Date.now(),
      presence: {
        rmode: this.pvpMode ? 'pvp' : 'coop',
        st: 'play',
        x: bot.x / WORLD_W,
        y: bot.y / WORLD_H,
        pz: Math.round(bot.z),
        a: bot.ang,
        pitch: bot.pitch,
        g: bot.tier,
        sk: bot.sk,
        au: bot.au,
        m: bot.m,
        slot: bot.slot,
        hp: Math.round(bot.hp),
        mx: Math.round(bot.mx),
        lv: bot.lv,
        k: bot.k,
        invuln: bot.invulnT > 0 ? 1 : 0,
        d: bot.alive ? 0 : 1,
        ...(this.isTeamMode() && bot.team ? { team: bot.team } : {}),
        ...(bot.isStealth ? { stealth: 1 } : {}),
        nk: bot.nk,
      },
    };
  }

  private allies(): RoomPeerInfo[] {
    const now = Date.now();
    if (this.pvpMode) {
      const list: RoomPeerInfo[] = [];
      if (this.inRoom) {
        for (const s of this.remoteSmooth.values()) {
          if (!s.alive || now - s.updatedAt > 5000) continue;
          const t = this.isTeamMode() ? this.pvpTeamMap[s.peer] || s.team : undefined;
          list.push({
            peer: s.peer,
            by: null,
            isMe: false,
            updatedAt: s.updatedAt,
            presence: {
              rmode: 'pvp',
              st: 'play',
              x: s.x / WORLD_W,
              y: s.y / WORLD_H,
              pz: s.z,
              a: s.a,
              pitch: s.pitch,
              g: s.g,
              wg: s.wg || null,
              ax: s.ax ?? 0,
              sk: s.sk,
              au: s.au,
              m: s.m,
              slot: s.slot,
              hp: s.hp,
              mx: s.mx,
              lv: s.lv,
              k: s.k,
              invuln: s.invuln,
              ...(t ? { team: t } : {}),
              ...(s.stealth ? { stealth: 1 } : {}),
              nk: s.nk,
            },
          });
        }
      }
      if (!this.inRoom || this.HOSTF) {
        for (const bot of this.aiBots) {
          if (bot.alive) list.push(this.aiBotToRoomPeer(bot));
        }
      }
      return list;
    }

    const list: RoomPeerInfo[] = [];
    if (this.inRoom) {
      const peers = net
        .getRoomPeers()
        .filter(
          (p) =>
            !p.isMe &&
            p.presence &&
            p.presence.st === 'play' &&
            p.presence.x != null &&
            !p.presence.d &&
            now - p.updatedAt < 5000
        )
        .map((p) => {
          const s = this.remoteSmooth.get(p.peer);
          if (!s) return p;
          return {
            ...p,
            presence: {
              ...p.presence,
              x: s.x / WORLD_W,
              y: s.y / WORLD_H,
              pz: s.z,
              a: s.a,
            },
          };
        });
      list.push(...peers);
      if (!this.HOSTF) {
        for (const rb of this.remoteCoopBots) {
          if (!rb.presence.d && now - rb.updatedAt < 5000) list.push(rb);
        }
      }
    }
    if (!this.inRoom || this.HOSTF) {
      for (const bot of this.aiBots) {
        if (bot.alive) list.push(this.aiBotToRoomPeer(bot));
      }
    }
    return list;
  }

  private sendAiPvpMove(bot: AiBot): void {
    if (!this.inRoom || !this.HOSTF || !this.pvpMode) return;
    net.sendPvpMove({
      botId: bot.id,
      x: +(bot.x / WORLD_W).toFixed(4),
      y: +(bot.y / WORLD_H).toFixed(4),
      z: Math.round(bot.z),
      vx: Math.round(bot.vx),
      vy: Math.round(bot.vy),
      a: +bot.ang.toFixed(3),
      pitch: +bot.pitch.toFixed(3),
      g: bot.tier,
      sk: bot.sk,
      au: bot.au,
      m: bot.m,
      hp: Math.round(bot.hp),
      mx: Math.round(bot.mx),
      lv: bot.lv,
      k: bot.k,
      invuln: bot.invulnT > 0 ? 1 : 0,
      alive: bot.alive ? 1 : 0,
      slot: bot.slot,
      ...(this.isTeamMode() && bot.team ? { team: bot.team } : {}),
      ...(bot.isStealth ? { stealth: 1 } : {}),
      nk: bot.nk,
    });
  }

  private netTick(dt: number): void {
    this.P.fr = (this.P.fr || 0) - dt;
    if (!this.inRoom) {
      this.TB = this.pvpMode ? 1 : 1 + 0.1 * Math.min(3, this.allies().length);
      for (const rb of this.remoteBullets) {
        if (rb.trail && (rb.kind === 'sniper' || rb.kind === 'rocket' || rb.kind === 'missile' || (rb.projTrail && rb.projTrail !== 'none'))) {
          rb.trail.push({ x: rb.x, y: rb.y, z: rb.z });
          if (rb.trail.length > 10) rb.trail.shift();
        }
        const prevRx = rb.x;
        const prevRy = rb.y;
        const prevRz = rb.z;
        rb.x += rb.vx * dt;
        rb.y += rb.vy * dt;
        rb.z += rb.vz * dt;
        rb.l -= dt;
        const hitPos = this.traceStructHit(prevRx, prevRy, prevRz, rb.x, rb.y, rb.z, 0.4);
        if (rb.z <= 0 || hitPos) {
          if (hitPos) {
            rb.x = hitPos.x;
            rb.y = hitPos.y;
            rb.z = hitPos.z;
          }
          rb.l = 0;
          if (rb.expl > 0) {
            this.spawnExplosion(rb.x, rb.y, rb.expl, rb.grenadeFx || 'normal', rb.z);
            sound.playExplosion();
          }
        }
      }
      this.remoteBullets = this.remoteBullets.filter(
        (rb) => rb.l > 0 && rb.x > -40 && rb.x < WORLD_W + 40 && rb.y > -40 && rb.y < WORLD_H + 40
      );
      return;
    }
    if (this.pvpMode) {
      this.TB = 1;
      this.pvpSendT -= dt;
      const moved =
        Math.hypot(this.P.x - this.lastSentPvp.x, this.P.y - this.lastSentPvp.y) > 1.2 ||
        Math.abs(this.PZ - this.lastSentPvp.z) > 1.5 ||
        Math.abs(this.P.ang - this.lastSentPvp.a) > 0.025 ||
        Math.abs((this.P.pitch || 0) - this.lastSentPvp.pitch) > 0.025;
      if (this.pvpSendT <= 0 && (moved || this.pvpSendT <= -0.14)) {
        this.pvpSendT = 0.04; // 25 Hz crisp updates when moving/aiming
        this.sendPvpMoveNow();
      }
      if (this.HOSTF && this.aiBots.length > 0) {
        this.aiSendT -= dt;
        if (this.aiSendT <= 0) {
          this.aiSendT = 0.05;
          for (const bot of this.aiBots) this.sendAiPvpMove(bot);
        }
      }
      // Step visual remote PvP bullets
      for (const rb of this.remoteBullets) {
        if (rb.trail && (rb.kind === 'sniper' || rb.kind === 'rocket' || rb.kind === 'missile' || (rb.projTrail && rb.projTrail !== 'none'))) {
          rb.trail.push({ x: rb.x, y: rb.y, z: rb.z });
          if (rb.trail.length > 10) rb.trail.shift();
        }
        const prevRx = rb.x;
        const prevRy = rb.y;
        const prevRz = rb.z;
        rb.x += rb.vx * dt;
        rb.y += rb.vy * dt;
        rb.z += rb.vz * dt;
        rb.l -= dt;
        const hitPos = this.traceStructHit(prevRx, prevRy, prevRz, rb.x, rb.y, rb.z, 0.4);
        if (rb.z <= 0 || hitPos) {
          if (hitPos) {
            rb.x = hitPos.x;
            rb.y = hitPos.y;
            rb.z = hitPos.z;
          }
          rb.l = 0;
          if (rb.expl > 0) {
            this.spawnExplosion(rb.x, rb.y, rb.expl, rb.grenadeFx || 'normal', rb.z);
            sound.playExplosion();
          }
        }
      }
      this.remoteBullets = this.remoteBullets.filter(
        (rb) => rb.l > 0 && rb.x > -40 && rb.x < WORLD_W + 40 && rb.y > -40 && rb.y < WORLD_H + 40
      );
      return;
    }
    const al = this.allies();
    this.TB = 1 + 0.1 * Math.min(3, al.length);
    this.NT -= dt;
    if (this.NT <= 0) {
      this.NT = 0.07;
      net.updateRoomPresence({
        st: 'play',
        x: +(this.P.x / WORLD_W).toFixed(3),
        y: +(this.P.y / WORLD_H).toFixed(3),
        pz: Math.round(this.PZ),
        vx: Math.round(this.actualVx),
        vy: Math.round(this.actualVy),
        a: +this.P.ang.toFixed(2),
        nk: this.NICK || this.UD || '플레이어',
        ax: this.ACCOUNT_XP,
        g: this.P.tier,
        wg: this.getGunGrade(this.P.tier),
        sk: this.EQ.s,
        au: this.EQ.a,
        hp: Math.round(this.P.hp),
        mx: this.P.mx,
        lv: this.P.lv,
        k: this.kills,
        f: (this.P.fr || 0) > 0 ? 1 : 0,
        d: 0,
      });
    }
    if (this.HOSTF && this.aiBots.length > 0) {
      this.aiCoopSyncT -= dt;
      if (this.aiCoopSyncT <= 0) {
        this.aiCoopSyncT = 0.07;
        net.sendCoopBots(
          this.aiBots.map((b) => ({
            id: b.id,
            nk: b.nk,
            x: +(b.x / WORLD_W).toFixed(3),
            y: +(b.y / WORLD_H).toFixed(3),
            pz: Math.round(b.z),
            a: +b.ang.toFixed(2),
            g: b.tier,
            sk: b.sk,
            au: b.au,
            m: b.m,
            hp: Math.round(b.hp),
            mx: Math.round(b.mx),
            lv: b.lv,
            k: b.k,
            alive: b.alive ? 1 : 0,
            slot: b.slot,
            ...(b.isStealth ? { stealth: 1 } : {}),
          }))
        );
      }
    }
    this.NTM -= dt;
    if (this.NTM <= 0) {
      this.NTM = 6;
      this.refreshNames();
    }
    for (const p of al) {
      const q = p.presence;
      if (q.f) {
        const g = G[q.g ?? 0] || G[0];
        const tm = (this.AQT.get(p.peer) || 0) - dt;
        if (tm <= 0) {
          this.AQT.set(p.peer, Math.max(0.08, g.r));
          const an = +(q.a ?? 0);
          this.AQ.push({
            x: (q.x ?? 0.5) * WORLD_W + Math.cos(an) * 20,
            y: (q.y ?? 0.5) * WORLD_H + Math.sin(an) * 20,
            vx: Math.cos(an) * 600,
            vy: Math.sin(an) * 600,
            l: 0.4,
            c: g.c,
          });
        } else {
          this.AQT.set(p.peer, tm);
        }
      }
    }
    for (const b of this.AQ) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.l -= dt;
    }
    this.AQ = this.AQ.filter((b) => b.l > 0);
  }

  private spawnAiBots(count: number, pvp: boolean): void {
    const clamped = Math.max(0, Math.min(MAX_AI_BOTS, count));
    this.aiBots = [];
    this.aiPvpBullets = [];
    this.aiAuraTimers.clear();
    for (let i = 0; i < clamped; i++) {
      const pr = AI_BOT_PROFILES[i];
      if (!pr) break;
      const ringAng = (i / Math.max(1, clamped)) * Math.PI * 2;
      let sx = WORLD_W / 2 + Math.cos(ringAng) * 115;
      let sy = WORLD_H / 2 + Math.sin(ringAng) * 85;
      const botTeam: PvpTeamId | undefined =
        pvp && this.isTeamMode()
          ? this.pvpTeamMap[pr.id] || (i % 2 === 0 ? 'red' : 'blue')
          : undefined;
      if (pvp) {
        const sp = this.pickPvpSpawn(botTeam);
        sx = Math.max(80, Math.min(WORLD_W - 80, sp.x + Math.cos(ringAng) * 65));
        sy = Math.max(80, Math.min(WORLD_H - 80, sp.y + Math.sin(ringAng) * 55));
      }
      const spRes = resolveCircleMapStructures(this.stg, sx, sy, 0, 14, 10, 28);
      sx = Math.max(24, Math.min(WORLD_W - 24, spRes.x));
      sy = Math.max(24, Math.min(WORLD_H - 24, spRes.z));
      const sz = getMapFloorHeight(this.stg, sx, sy, 0, 12);
      const pas = this.getCombinedPassives(pr.sk, pr.au);
      const spec = getGunMagSpec(G[0]);
      const magBonus = pas.mm > 0 ? Math.max(1, Math.round(spec.mag * pas.mm)) : 0;
      const maxHp = Math.round(((pvp ? 180 : 130) + pas.mx) * pr.hpMult);
      const bot: AiBot = {
        id: pr.id,
        nk: pr.nk,
        x: sx,
        y: sy,
        z: sz,
        vz: 0,
        vx: 0,
        vy: 0,
        ang: ringAng + Math.PI,
        pitch: 0,
        hp: maxHp,
        mx: maxHp,
        lv: 1,
        xp: 0,
        need: 6,
        gp: 0,
        tier: 0,
        cd: 0.25 + i * 0.12,
        meleeCd: 0,
        dashCd: (0.8 + i * 0.35) * pas.dashMult,
        dashTimer: 0,
        dashVx: 0,
        dashVy: 0,
        jumpCd: 0.6 + i * 0.3,
        jumpCount: 0,
        sk: pr.sk,
        au: pr.au,
        m: pr.m,
        slot: 'gun',
        k: 0,
        deaths: 0,
        alive: true,
        respawnT: 0,
        invulnT: pvp ? 1.8 : 0,
        dm: pas.dmMult * pr.dmMult,
        rm: pas.rmMult * pr.rmMult,
        sp: 170 * pas.spMult * pr.spMult,
        ar: Math.min(0.6, pas.ar),
        cr: pas.cr,
        ex: 0,
        xb: pas.xb,
        shotCount: 0,
        strafeDir: i % 2 === 0 ? 1 : -1,
        strafeT: 1.3 + i * 0.35,
        hurtT: 0,
        ammo: spec.mag + magBonus,
        maxAmmo: spec.mag + magBonus,
        reloadT: 0,
        upStep: i * 2,
        explKbCd: 0,
        hadTarget: false,
        reactT: 0,
        burstT: 0.9 + Math.random() * 0.6,
        burstPauseT: 0,
        stillT: 0,
        ...(botTeam ? { team: botTeam } : {}),
        trait: pr,
        highPeakSeed: i,
        isStealth: false,
        stealthT: 0,
        stealthCd: 2.5 + i * 0.9,
        stealthSpotX: null,
        stealthSpotY: null,
        targetNick: '',
      };
      this.aiBots.push(bot);
      this.aiAuraTimers.set(bot.id, 0.9 + i * 0.3);
      if (pvp && this.inRoom && this.HOSTF) {
        this.sendAiPvpMove(bot);
      }
    }
  }

  private aiGainXp(bot: AiBot, amount: number): void {
    if (amount <= 0) return;
    bot.xp += amount;
    while (bot.xp >= bot.need && bot.lv < 120) {
      bot.xp -= bot.need;
      bot.lv++;
      bot.need = Math.round(6 + bot.lv * 1.4);
      bot.gp++;
      const stepIdx = bot.upStep++ % 8;
      if (stepIdx === 0) bot.dm *= 1.18;
      else if (stepIdx === 1) bot.rm *= 0.88;
      else if (stepIdx === 2) {
        bot.mx += 28;
        bot.hp = Math.min(bot.mx, bot.hp + 45);
      } else if (stepIdx === 3) bot.sp *= 1.07;
      else if (stepIdx === 4) bot.cr = Math.min(0.45, bot.cr + 0.08);
      else if (stepIdx === 5) bot.ar = Math.min(0.45, bot.ar + 0.07);
      else if (stepIdx === 6) {
        if (bot.ex < 2) bot.ex++;
        else bot.dm *= 1.15;
      } else {
        bot.xb += 14;
      }
      this.tryAiEvolveWeapon(bot);
    }
  }

  private tryAiEvolveWeapon(bot: AiBot): void {
    while (bot.tier < TOTAL_GUNS - 1) {
      const minCost = this.gcost(bot.tier + 1);
      if (bot.gp < minCost) break;
      const affordable: number[] = [];
      for (let i = bot.tier + 1; i <= Math.min(TOTAL_GUNS - 1, bot.tier + 8); i++) {
        if (this.gcost(i) <= bot.gp) affordable.push(i);
      }
      if (affordable.length === 0) break;
      const topSlice = affordable.slice(-Math.min(3, affordable.length));
      const nextTier = topSlice[Math.floor(Math.random() * topSlice.length)];
      bot.gp -= this.gcost(nextTier);
      bot.tier = nextTier;
      bot.cd = 0;
      bot.shotCount = 0;
      const spec = getGunMagSpec(G[nextTier] || G[0]);
      const pas = this.getCombinedPassives(bot.sk, bot.au);
      const magBonus = pas.mm > 0 ? Math.max(1, Math.round(spec.mag * pas.mm)) : 0;
      bot.maxAmmo = spec.mag + magBonus;
      bot.ammo = bot.maxAmmo;
      bot.reloadT = 0;
      this.killFeed.unshift({
        name: `🔫 ${sn(bot.nk, 10)} → ${sn(G[nextTier].n, 10)} 진화!`,
        count: 1,
        color: G[nextTier].c || '#4cc9f0',
        boss: false,
        t: 3.4,
        maxT: 3.4,
      });
      if (this.killFeed.length > 5) this.killFeed.length = 5;
      if (this.pvpMode && this.inRoom && this.HOSTF) {
        this.sendAiPvpMove(bot);
      }
      void this.triggerAiChat('gun_evolve', `${bot.nk}가 ${G[nextTier].n}(으)로 진화`);
    }
  }

  private calcPvpGunDamage(gunId: number, rawDmg: number): number {
    const g = G[gunId] || G[0];
    if (g.cid || gunId >= BASE_GUN_COUNT) {
      return Math.max(1, rawDmg);
    }
    const baseD = Math.max(1, g.d);
    const baseDps = Math.max(1, (baseD * Math.max(1, g.b)) / Math.max(0.03, g.r));
    const targetDps = Math.min(125, 30 + Math.log10(Math.max(10, baseDps)) * 20);
    const gunPvpMult = Math.min(0.65, targetDps / baseDps);
    const basePerShot = Math.min(72, baseD * gunPvpMult);
    const ratio = Math.max(0.1, rawDmg / baseD);
    const scaledRatio = ratio > 1 ? Math.pow(ratio, 0.45) : ratio;
    return Math.max(1, Math.min(105, basePerShot * scaledRatio));
  }

  private showWeaponBanner(
    dur: number,
    text: string,
    slot: 'gun' | 'melee' | 'grenade',
    gunId: number,
    weaponId = '',
    weaponName = ''
  ): void {
    this.banner = dur;
    this.bannerT = text;
    this.bannerSlot = slot;
    this.bannerG = gunId;
    this.bannerWeaponId = weaponId;
    this.bannerWeaponName = weaponName;
  }

  private resolveKillWeaponInfo(
    slot: 'gun' | 'melee' | 'grenade',
    gunId: number,
    weaponId?: string,
    weaponName?: string
  ): { slot: 'gun' | 'melee' | 'grenade'; gunId: number; weaponId: string; name: string; color: string } {
    if (slot === 'melee') {
      const mw = getMeleeById(weaponId || 'm9');
      return {
        slot: 'melee',
        gunId: 0,
        weaponId: mw.id,
        name: weaponName || mw.n,
        color: mw.c || '#ff9f43',
      };
    }
    if (slot === 'grenade') {
      const gr = getGrenadeById(weaponId || 'rgn');
      return {
        slot: 'grenade',
        gunId: 0,
        weaponId: gr.id,
        name: weaponName || gr.n,
        color: gr.bandColor || '#38bdf8',
      };
    }
    const safeGunId = G[gunId] ? gunId : 0;
    const g = G[safeGunId];
    return {
      slot: 'gun',
      gunId: safeGunId,
      weaponId: weaponId || g?.cid || String(safeGunId),
      name: weaponName || g?.n || '총기',
      color: g?.c || '#ffd166',
    };
  }

  private damageAiBotPvp(
    bot: AiBot,
    rawDmg: number,
    crit: number,
    kx: number,
    ky: number,
    expl: number,
    attackerId: string,
    attackerNick: string,
    gunId: number,
    weaponSlot: 'gun' | 'melee' | 'grenade' = 'gun',
    weaponId?: string,
    weaponName?: string
  ): void {
    if (!bot.alive || bot.invulnT > 0) return;
    if (!this.areHostileInPvp(attackerId, bot.id)) return;
    const isCustomGun = weaponSlot === 'gun' && gunId >= BASE_GUN_COUNT;
    const dmg = isCustomGun ? Math.max(1, rawDmg) : rawDmg * Math.max(0.25, 1 - bot.ar * 0.65);
    bot.hp -= dmg;
    bot.hurtT = 0.28;
    if (bot.isStealth) {
      bot.stealthT = Math.min(bot.stealthT, 0.85);
    }
    if (this.pvpMode && this.t - this.aiSituationalChatAt > 11 && bot.hp > 0 && Math.random() < 0.22) {
      this.aiSituationalChatAt = this.t;
      void this.triggerAiChat(
        bot.hp < bot.mx * 0.38 ? 'combat' : 'banter',
        `${attackerNick}에게 피격된 ${bot.nk}`
      );
    }
    if (kx || ky) {
      bot.x = Math.max(14, Math.min(WORLD_W - 14, bot.x + kx * 0.035));
      bot.y = Math.max(14, Math.min(WORLD_H - 14, bot.y + ky * 0.035));
      if (expl && bot.explKbCd <= 0) {
        const floorH = getMapFloorHeight(this.stg, bot.x, bot.y, bot.z, 11, 11);
        if (bot.z <= floorH + 2.5 && bot.vz <= 10) {
          bot.vz = Math.max(bot.vz, 115);
          bot.explKbCd = 1.05;
        }
      }
    }
    this.DN.push({
      x: bot.x + (Math.random() - 0.5) * 10,
      y: bot.y - 16,
      v: dmg,
      t: 0.7,
      k: crit ? 1 : 0,
    });
    if (bot.hp <= 0) {
      bot.hp = 0;
      bot.alive = false;
      bot.respawnT = 4.0;
      bot.deaths++;
      this.aiDeathOrigins.set(bot.id, {
        x: bot.x,
        y: bot.y,
        z: bot.z,
        ang: bot.ang,
        pitch: bot.pitch,
        t: 0,
      });
      this.spawnCharacterDebris(bot.x, bot.y, bot.z, bot.sk, bot.au, bot.tier, kx * 0.4, ky * 0.4);
      const wInfo = this.resolveKillWeaponInfo(weaponSlot, gunId, weaponId, weaponName);
      const isMe = attackerId === 'me' || (this.inRoom && attackerId === net.getMyPeerId());
      const killerTeam = isMe ? this.getMyTeam() : this.getPeerTeam(attackerId);
      if (isMe) {
        this.kills++;
        this.recordMissionProgress('enemy_kill', 1);
        this.awardCombatCoins(15);
        this.P.hp = Math.min(this.P.mx, this.P.hp + 35);
        this.P.gp += 1;
        this.showWeaponBanner(
          1.85,
          `${sn(bot.nk, 10)} 처치! +1P [U]`,
          wInfo.slot,
          wInfo.gunId,
          wInfo.weaponId,
          wInfo.name
        );
        this.triggerHitMarker('kill');
        sound.playGunUpgrade();
      } else {
        const killerBot = this.aiBots.find((b) => b.id === attackerId);
        if (killerBot) {
          killerBot.k++;
          killerBot.hp = Math.min(killerBot.mx, killerBot.hp + 35);
          killerBot.gp++;
          this.aiGainXp(killerBot, 14);
          this.tryAiEvolveWeapon(killerBot);
        }
      }
      if (!this.inRoom && this.isTeamMode() && killerTeam) {
        this.pvpTeamScores[killerTeam]++;
      }
      const feedColor = this.isTeamMode()
        ? killerTeam === 'blue'
          ? '#38bdf8'
          : '#ff6b6b'
        : isMe
        ? '#ffd166'
        : '#ff4d6d';
      this.killFeed.unshift({
        name: `⚔️ ${sn(attackerNick, 8)} → ${sn(bot.nk, 8)}`,
        count: 1,
        color: feedColor,
        boss: isMe,
        t: 4.5,
        maxT: 4.5,
        weaponSlot: wInfo.slot,
        gunId: wInfo.gunId,
        weaponId: wInfo.weaponId,
        weaponName: wInfo.name,
      });
      if (this.killFeed.length > 5) this.killFeed.length = 5;
      void this.triggerAiChat(isMe ? 'player_kill' : 'ai_died', `${attackerNick}가 ${bot.nk} 처치 (${wInfo.name})`);
      if (this.inRoom && this.HOSTF) {
        this.sendAiPvpMove(bot);
        const myPeer = net.getMyPeerId();
        net.sendPvpKill({
          killerPeer: attackerId === 'me' ? (myPeer || 'me') : attackerId,
          killerNick: attackerNick,
          victimPeer: bot.id,
          victimNick: bot.nk,
          gunId: wInfo.gunId,
          weaponSlot: wInfo.slot,
          weaponId: wInfo.weaponId,
          weaponName: wInfo.name,
        });
      }
    }
  }

  private stepAiBots(dt: number): void {
    if (this.aiBots.length === 0) return;
    if (this.inRoom && !this.HOSTF) return;

    for (let idx = 0; idx < this.aiBots.length; idx++) {
      const bot = this.aiBots[idx];
      bot.hurtT = Math.max(0, bot.hurtT - dt);
      bot.invulnT = Math.max(0, bot.invulnT - dt);
      bot.cd -= dt;
      bot.meleeCd = Math.max(0, bot.meleeCd - dt);
      bot.dashCd = Math.max(0, bot.dashCd - dt);
      bot.jumpCd = Math.max(0, bot.jumpCd - dt);
      bot.explKbCd = Math.max(0, bot.explKbCd - dt);
      bot.reactT = Math.max(0, bot.reactT - dt);
      bot.burstPauseT = Math.max(0, bot.burstPauseT - dt);
      bot.stillT = Math.max(0, bot.stillT - dt);
      bot.stealthCd = Math.max(0, bot.stealthCd - dt);

      if (!bot.alive) {
        bot.respawnT -= dt;
        bot.vx = 0;
        bot.vy = 0;
        bot.isStealth = false;
        bot.stealthT = 0;
        if (bot.respawnT <= 0) {
          bot.alive = true;
          bot.hp = bot.mx;
          bot.invulnT = this.pvpMode ? 1.8 : 1.0;
          const sp = this.pvpMode
            ? this.pickPvpSpawn(this.isTeamMode() ? bot.team : undefined)
            : {
                x: Math.max(40, Math.min(WORLD_W - 40, this.P.x + (idx === 0 ? -90 : 90))),
                y: Math.max(40, Math.min(WORLD_H - 40, this.P.y + 40)),
              };
          bot.x = sp.x;
          bot.y = sp.y;
          bot.z = 0;
          bot.vz = 0;
          bot.jumpCount = 0;
          bot.explKbCd = 0;
          bot.hadTarget = false;
          bot.reactT = 0;
          bot.burstT = 0.9 + Math.random() * 0.6;
          bot.burstPauseT = 0;
          bot.stillT = 0;
          bot.isStealth = false;
          bot.stealthT = 0;
          bot.stealthCd = 3 + Math.random() * 2.5;
          bot.stealthSpotX = null;
          bot.stealthSpotY = null;
          bot.targetNick = '';
          const spec = getGunMagSpec(G[bot.tier] || G[0]);
          const pas = this.getCombinedPassives(bot.sk, bot.au);
          const magBonus = pas.mm > 0 ? Math.max(1, Math.round(spec.mag * pas.mm)) : 0;
          bot.maxAmmo = spec.mag + magBonus;
          bot.ammo = bot.maxAmmo;
          bot.reloadT = 0;
          if (this.pvpMode && this.inRoom && this.HOSTF) this.sendAiPvpMove(bot);
        }
        continue;
      }

      const botPas = this.getCombinedPassives(bot.sk, bot.au);
      if (botPas.rg > 0) {
        bot.hp = Math.min(bot.mx, bot.hp + botPas.rg * dt);
      }
      if (botPas.auraFx.length > 0) {
        const prevAt = this.aiAuraTimers.get(bot.id) ?? 0.9;
        const nextAt = prevAt - dt;
        if (nextAt <= 0) {
          this.aiAuraTimers.set(bot.id, 1.0);
          if (botPas.auraFx.includes('volt')) {
            if (this.pvpMode) {
              if (
                !this.over &&
                this.pvpRespawnT <= 0 &&
                this.pvpInvulnT <= 0 &&
                this.areHostileInPvp(bot.id, 'me') &&
                !isEntityUnderCover(this.stg, this.P.x, this.P.y, this.PZ) &&
                hasLineOfSight(this.stg, bot.x, bot.y, bot.z + 15, this.P.x, this.P.y, this.PZ + 12)
              ) {
                const dp = Math.hypot(this.P.x - bot.x, this.P.y - bot.y);
                if (dp < 190) {
                  const zapDmg = (12 + bot.lv * 1.1) * bot.dm * Math.max(0.25, 1 - this.P.ar * 0.65);
                  this.P.hp -= zapDmg;
                  this.HURT = 0.2;
                  this.DN.push({ x: this.P.x, y: this.P.y - this.P.r, v: zapDmg, t: 0.6, p: 1 });
                  this.AQ.push({ x: bot.x, y: bot.y, vx: (this.P.x - bot.x) * 8, vy: (this.P.y - bot.y) * 8, l: 0.13, c: '#ffe94d' });
                  if (this.P.hp <= 0) this.onPlayerKilledByAiPvp(bot);
                }
              }
            } else {
              let bestE: EnemyEntity | null = null;
              let bestD = 210;
              for (const e of this.E) {
                if (e.hp <= 0) continue;
                const d = Math.hypot(e.x - bot.x, e.y - bot.y);
                if (d < bestD) {
                  bestD = d;
                  bestE = e;
                }
              }
              if (bestE) {
                const zapDmg = (14 + bot.lv * 1.6) * bot.dm;
                bestE.hp -= zapDmg;
                bestE.f = 0.08;
                this.enemyLastAi.set(bestE, bot.id);
                this.DN.push({ x: bestE.x, y: bestE.y - bestE.r, v: zapDmg, t: 0.55 });
                this.AQ.push({ x: bot.x, y: bot.y, vx: (bestE.x - bot.x) * 8, vy: (bestE.y - bot.y) * 8, l: 0.13, c: '#ffe94d' });
              }
            }
          }
        } else {
          this.aiAuraTimers.set(bot.id, nextAt);
        }
      }

      // Passive PvP match XP trickle so AI bots continue evolving even during scattered duels
      if (this.pvpMode) {
        this.aiGainXp(bot, 0.9 * dt);
      }

      // Survival reload handling
      if (this.survivalMode && bot.reloadT > 0) {
        bot.reloadT -= dt;
        if (bot.reloadT <= 0) {
          bot.reloadT = 0;
          bot.ammo = bot.maxAmmo;
        }
      }

      bot.strafeT -= dt;
      if (bot.strafeT <= 0) {
        bot.strafeT = 1.0 + Math.random() * 1.8;
        if (Math.random() < 0.28) {
          bot.stillT = 0.35 + Math.random() * 0.55;
        } else {
          bot.strafeDir = Math.random() < 0.5 ? 1 : -1;
        }
      }

      const g = G[bot.tier] || G[0];
      const basePrefDist =
        g.cat === '산탄총'
          ? 125
          : g.cat === '기관단총' || g.cat === '권총'
          ? 200
          : g.cat === '저격총'
          ? 340
          : 245;
      const prefDist = basePrefDist * bot.trait.prefDistMult;

      let tgtX = this.P.x;
      let tgtY = this.P.y;
      let tgtZ = this.PZ;
      let tgtVx = this.actualVx;
      let tgtVy = this.actualVy;
      let tgtDist = Infinity;
      let bestScore = Infinity;
      let hasCombatTarget = false;
      let bestTgtNick = '';
      const botDetectRange = this.getAiDetectRange(bot);
      const hiddenDetectRange = Math.min(115, botDetectRange * 0.25);

      if (this.pvpMode) {
        const botEyeZ = bot.z + 15;
        let topKills = this.kills;
        for (const ab of this.aiBots) {
          if (ab.k > topKills) topKills = ab.k;
        }
        const focusActive =
          Boolean(this.ffaFocusTargetId) &&
          this.ffaFocusUntil > this.t &&
          !this.isTeamMode() &&
          (this.ffaFocusAttackers.has(bot.id) || bot.trait.gankTendency >= 0.72);

        const scorePvpCandidate = (candId: string, d: number, hpFrac: number, candKills: number): number => {
          let w = 1.0;
          if (focusActive && this.ffaFocusTargetId === candId && d > 85) w *= 0.36;
          if (bot.trait.prefersLowHp && hpFrac < 0.48) w *= 0.62;
          if (bot.trait.prefersLeader && topKills >= 2 && candKills === topKills) w *= 0.68;
          return d * w;
        };

        if (!this.over && this.pvpRespawnT <= 0 && this.pvpInvulnT <= 0 && this.areHostileInPvp(bot.id, 'me')) {
          const pHidden = this.isPlayerHiddenFromAi();
          const d = Math.hypot(this.P.x - bot.x, this.P.y - bot.y);
          const effLimit = pHidden ? hiddenDetectRange : botDetectRange;
          if (d <= effLimit && hasLineOfSight(this.stg, bot.x, bot.y, botEyeZ, this.P.x, this.P.y, this.PZ + 12)) {
            const sc = scorePvpCandidate('me', d, this.P.hp / Math.max(1, this.P.mx), this.kills);
            if (sc < bestScore) {
              bestScore = sc;
              tgtDist = d;
              tgtX = this.P.x;
              tgtY = this.P.y;
              tgtZ = this.PZ;
              tgtVx = this.actualVx;
              tgtVy = this.actualVy;
              hasCombatTarget = true;
              bestTgtNick = this.NICK || this.UD || '플레이어';
            }
          }
        }
        for (const other of this.aiBots) {
          if (other.id === bot.id || !other.alive || other.invulnT > 0) continue;
          if (!this.areHostileInPvp(bot.id, other.id)) continue;
          const oHidden = other.isStealth || isEntityUnderCover(this.stg, other.x, other.y, other.z);
          const d = Math.hypot(other.x - bot.x, other.y - bot.y);
          const effLimit = oHidden ? hiddenDetectRange : botDetectRange;
          if (d > effLimit) continue;
          if (!hasLineOfSight(this.stg, bot.x, bot.y, botEyeZ, other.x, other.y, other.z + 12)) continue;
          const sc = scorePvpCandidate(other.id, d, other.hp / Math.max(1, other.mx), other.k);
          if (sc < bestScore) {
            bestScore = sc;
            tgtDist = d;
            tgtX = other.x;
            tgtY = other.y;
            tgtZ = other.z;
            tgtVx = other.vx;
            tgtVy = other.vy;
            hasCombatTarget = true;
            bestTgtNick = other.nk;
          }
        }
        if (this.inRoom) {
          const nowMs = Date.now();
          for (const s of this.remoteSmooth.values()) {
            if (!s.alive || s.invuln > 0 || nowMs - s.updatedAt > 5000) continue;
            if (!this.areHostileInPvp(bot.id, s.peer)) continue;
            const rHidden = Boolean(s.stealth) || isEntityUnderCover(this.stg, s.x, s.y, s.z);
            const d = Math.hypot(s.x - bot.x, s.y - bot.y);
            const effLimit = rHidden ? hiddenDetectRange : botDetectRange;
            if (d > effLimit) continue;
            if (!hasLineOfSight(this.stg, bot.x, bot.y, botEyeZ, s.x, s.y, s.z + 12)) continue;
            const sc = scorePvpCandidate(s.peer, d, s.hp / Math.max(1, s.mx), s.k);
            if (sc < bestScore) {
              bestScore = sc;
              tgtDist = d;
              tgtX = s.x;
              tgtY = s.y;
              tgtZ = s.z;
              tgtVx = s.vx;
              tgtVy = s.vy;
              hasCombatTarget = true;
              bestTgtNick = s.nk || '플레이어';
            }
          }
        }
      } else {
        for (const e of this.E) {
          if (e.hp <= 0) continue;
          const d = Math.hypot(e.x - bot.x, e.y - bot.y);
          if (d < tgtDist && d <= botDetectRange) {
            tgtDist = d;
            tgtX = e.x;
            tgtY = e.y;
            tgtZ = e.r * 0.9;
            tgtVx = 0;
            tgtVy = 0;
            hasCombatTarget = true;
            bestTgtNick = e.boss ? '보스 몬스터' : '몬스터';
          }
        }
      }
      bot.targetNick = hasCombatTarget ? bestTgtNick : '';

      // AI stealth ambush state (cover hiding & surprise attacks in PvP)
      if (!this.pvpMode) {
        bot.isStealth = false;
        bot.stealthT = 0;
        bot.stealthSpotX = null;
        bot.stealthSpotY = null;
      } else if (bot.isStealth) {
        bot.stealthT -= dt;
        if (bot.stealthT <= 0 || bot.hurtT > 0.16) {
          bot.isStealth = false;
          bot.stealthT = 0;
          bot.stealthCd = 6.5 + Math.random() * 4.5;
          bot.stealthSpotX = null;
          bot.stealthSpotY = null;
        }
      } else if (bot.stealthCd <= 0 && bot.hurtT <= 0) {
        const weatherSneakBonus =
          this.weatherMode === 'fog' ? 1.9 : this.weatherMode === 'night' ? 1.55 : this.weatherMode === 'rain' ? 1.25 : 1.0;
        const traitSneak =
          bot.trait.traitId === 'assassin'
            ? 2.4
            : bot.trait.traitId === 'sniper'
            ? 1.65
            : bot.trait.traitId === 'commander'
            ? 0.85
            : 1.0;
        const inCoverNow = hasAmbushCover(this.stg, bot.x, bot.y, bot.z);
        if (inCoverNow) {
          const enterRate =
            (!hasCombatTarget || bot.hp < bot.mx * 0.55 ? 0.55 : 0.16) * traitSneak * weatherSneakBonus;
          if (Math.random() < dt * enterRate) {
            bot.isStealth = true;
            bot.stealthT = 5.2 + Math.random() * 4.5;
            bot.stealthSpotX = null;
            bot.stealthSpotY = null;
            if (this.t - this.aiSituationalChatAt > 12 && Math.random() < 0.28) {
              this.aiSituationalChatAt = this.t;
              void this.triggerAiChat('ambush', `${bot.nk}가 엄폐물 뒤에 은신 매복 시작`);
            }
          }
        } else if (bot.stealthSpotX === null && (!hasCombatTarget || bot.hp < bot.mx * 0.48)) {
          const seekChance = (bot.hp < bot.mx * 0.48 ? 0.5 : 0.28) * traitSneak * weatherSneakBonus;
          if (Math.random() < dt * seekChance) {
            const spot = findNearestAmbushSpot(
              this.stg,
              bot.x,
              bot.y,
              hasCombatTarget ? tgtX : undefined,
              hasCombatTarget ? tgtY : undefined
            );
            if (spot) {
              bot.stealthSpotX = spot.x;
              bot.stealthSpotY = spot.z;
            }
          }
        } else if (bot.stealthSpotX !== null && bot.stealthSpotY !== null) {
          const sd = Math.hypot(bot.stealthSpotX - bot.x, bot.stealthSpotY - bot.y);
          if (sd < 28) {
            bot.isStealth = true;
            bot.stealthT = 5.0 + Math.random() * 4.5;
            bot.stealthSpotX = null;
            bot.stealthSpotY = null;
          }
        }
      }

      // Check nearby XP / supply orb if low threat
      let orbTarget: OrbEntity | null = null;
      let bestOrbD = hasCombatTarget ? (this.pvpMode ? 170 : 150) : bot.isStealth ? 70 : 420;
      for (const o of this.O) {
        if (o.v <= 0) continue;
        const od = Math.hypot(o.x - bot.x, o.y - bot.y);
        if (od < bestOrbD) {
          bestOrbD = od;
          orbTarget = o;
        }
      }

      const botPreFloorH = getMapFloorHeight(this.stg, bot.x, bot.y, bot.z, 11, 11);
      const botGrounded = bot.z <= botPreFloorH + 1.5 && bot.vz <= 5;
      if (hasCombatTarget && !bot.hadTarget) {
        bot.reactT = 0.18 + Math.random() * 0.2;
        bot.burstT = 0.65 + Math.random() * 0.65;
        bot.burstPauseT = 0;
        if (this.pvpMode && this.t - this.aiSituationalChatAt > 11 && Math.random() < 0.26) {
          this.aiSituationalChatAt = this.t;
          void this.triggerAiChat(
            bot.isStealth ? 'ambush' : 'combat',
            `${bot.nk}가 ${bot.targetNick || '적'}과 조우`
          );
        }
      }
      bot.hadTarget = hasCombatTarget;

      let moveX = 0;
      let moveY = 0;
      if (bot.isStealth && !hasCombatTarget) {
        // Lurking quietly in ambush cover waiting for an enemy to wander into sight
        moveX = 0;
        moveY = 0;
      } else if (hasCombatTarget) {
        const dx = tgtX - bot.x;
        const dy = tgtY - bot.y;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d;
        const uy = dy / d;
        const px = -uy * bot.strafeDir;
        const py = ux * bot.strafeDir;

        let forward = 0;
        if (bot.isStealth) {
          forward = d > (this.pvpMode ? 600 : 500) ? 0.52 : 0;
        } else if (d > prefDist + 55) forward = 0.85;
        else if (d < Math.max(60, prefDist - 60)) forward = -0.7;
        else forward = 0.08;

        const strafeWeight = bot.isStealth ? 0.14 : bot.stillT > 0 ? 0.12 : bot.trait.strafeWeight;
        moveX = ux * forward + px * strafeWeight;
        moveY = uy * forward + py * strafeWeight;

        if (!bot.isStealth && orbTarget && d > 140) {
          const odx = orbTarget.x - bot.x;
          const ody = orbTarget.y - bot.y;
          const od = Math.hypot(odx, ody) || 1;
          moveX = moveX * 0.55 + (odx / od) * 0.65;
          moveY = moveY * 0.55 + (ody / od) * 0.65;
        }

        // Trait-scaled dash & tactical hop (suppressed while lurking)
        const wantsDash =
          !bot.isStealth &&
          ((bot.hp < bot.mx * 0.55 && bot.hurtT > 0) ||
            d < 72 ||
            (bot.trait.traitId === 'rusher' && d > 170 && d < 360 && Math.random() < dt * 0.55));
        if (bot.dashCd <= 0 && wantsDash) {
          const dl = Math.hypot(moveX, moveY) || 1;
          bot.dashTimer = 0.15;
          bot.dashCd = +(Math.max(2.8, (5.2 * botPas.dashMult) / bot.trait.dashFreq) + Math.random() * 1.6).toFixed(2);
          bot.dashVx = (moveX / dl) * 680;
          bot.dashVy = (moveY / dl) * 680;
        }
        if (
          !bot.isStealth &&
          botGrounded &&
          bot.jumpCd <= 0 &&
          bot.jumpCount === 0 &&
          d > 90 &&
          d < 360 &&
          Math.random() < dt * 0.16 * bot.trait.jumpFreq
        ) {
          bot.jumpCd = Math.max(2.0, (5.5 + Math.random() * 4.0) / bot.trait.jumpFreq);
          bot.jumpCount = 1;
          bot.vz = 235 * Math.min(1.08, botPas.jumpMult);
        }
      } else if (
        this.pvpMode &&
        !this.isTeamMode() &&
        this.ffaFocusTargetId &&
        this.ffaFocusUntil > this.t &&
        this.ffaFocusAttackers.has(bot.id) &&
        this.areHostileInPvp(bot.id, this.ffaFocusTargetId)
      ) {
        // Hunt the gang-up target only if within extended awareness range
        let fx: number | null = null;
        let fy: number | null = null;
        if (this.ffaFocusTargetId === 'me' && this.pvpRespawnT <= 0 && !this.over) {
          fx = this.P.x;
          fy = this.P.y;
        } else {
          const fBot = this.aiBots.find((b) => b.id === this.ffaFocusTargetId && b.alive);
          if (fBot) {
            fx = fBot.x;
            fy = fBot.y;
          } else {
            const fRem = this.remoteSmooth.get(this.ffaFocusTargetId);
            if (fRem?.alive) {
              fx = fRem.x;
              fy = fRem.y;
            }
          }
        }
        if (fx !== null && fy !== null) {
          const dx = fx - bot.x;
          const dy = fy - bot.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d <= botDetectRange * 1.35) {
            moveX = dx / d;
            moveY = dy / d;
          }
        }
      } else if (bot.stealthSpotX !== null && bot.stealthSpotY !== null) {
        const dx = bot.stealthSpotX - bot.x;
        const dy = bot.stealthSpotY - bot.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 14) {
          moveX = dx / d;
          moveY = dy / d;
        } else {
          bot.stealthSpotX = null;
          bot.stealthSpotY = null;
        }
      } else if (orbTarget) {
        const dx = orbTarget.x - bot.x;
        const dy = orbTarget.y - bot.y;
        const d = Math.hypot(dx, dy) || 1;
        moveX = dx / d;
        moveY = dy / d;
      } else if (!this.pvpMode) {
        const homeX = this.P.x + (idx === 0 ? -120 : 120);
        const homeY = this.P.y + Math.sin(this.t * 0.9 + idx * 3) * 80;
        const dx = homeX - bot.x;
        const dy = homeY - bot.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 42) {
          moveX = dx / d;
          moveY = dy / d;
        }
      } else {
        // High-ground lovers seek mountain summits; others patrol mid-arena
        const mountains = getStageStructures(this.stg).mountains.filter((m) => m.kind !== 'boulder');
        if (bot.trait.prefersHighGround && mountains.length > 0) {
          const peak = mountains[bot.highPeakSeed % mountains.length];
          const dx = peak.x - bot.x;
          const dy = peak.z - bot.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > 24) {
            moveX = dx / d;
            moveY = dy / d;
          }
        } else {
          const cx = WORLD_W * 0.5 + Math.cos(this.t * 0.5 + idx * 3.1) * 320;
          const cy = WORLD_H * 0.5 + Math.sin(this.t * 0.5 + idx * 3.1) * 320;
          const dx = cx - bot.x;
          const dy = cy - bot.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > 30) {
            moveX = dx / d;
            moveY = dy / d;
          }
        }
      }

      // Keep away from arena walls
      if (bot.x < 100) moveX += 0.9;
      else if (bot.x > WORLD_W - 100) moveX -= 0.9;
      if (bot.y < 100) moveY += 0.9;
      else if (bot.y > WORLD_H - 100) moveY -= 0.9;

      const prevX = bot.x;
      const prevY = bot.y;
      if (bot.dashTimer > 0) {
        bot.dashTimer = Math.max(0, bot.dashTimer - dt);
        bot.x = Math.max(16, Math.min(WORLD_W - 16, bot.x + bot.dashVx * dt));
        bot.y = Math.max(16, Math.min(WORLD_H - 16, bot.y + bot.dashVy * dt));
        if (this.dashGhosts.length < 18) {
          this.dashGhosts.push({ x: bot.x, y: bot.y, life: 0.2 });
        }
      } else {
        const ml = Math.hypot(moveX, moveY);
        if (ml > 0.05) {
          moveX /= ml;
          moveY /= ml;
          const spd = bot.sp * (hasCombatTarget ? (bot.stillT > 0 ? 0.52 : 0.94) : 0.96);
          bot.x = Math.max(16, Math.min(WORLD_W - 16, bot.x + moveX * spd * dt));
          bot.y = Math.max(16, Math.min(WORLD_H - 16, bot.y + moveY * spd * dt));
        }
      }
      let botCol = resolveCircleMapStructures(this.stg, bot.x, bot.y, bot.z, 13, 11, 28);
      bot.x = Math.max(16, Math.min(WORLD_W - 16, botCol.x));
      bot.y = Math.max(16, Math.min(WORLD_H - 16, botCol.z));
      if (botCol.blocked) {
        // Tangential slide steering around natural mountains and obstacles
        const bl = Math.hypot(moveX, moveY) || 1;
        const tx = (-moveY / bl) * bot.strafeDir;
        const ty = (moveX / bl) * bot.strafeDir;
        const slideRes = resolveCircleMapStructures(
          this.stg,
          bot.x + tx * bot.sp * dt * 0.72,
          bot.y + ty * bot.sp * dt * 0.72,
          bot.z,
          13,
          11,
          28
        );
        bot.x = Math.max(16, Math.min(WORLD_W - 16, slideRes.x));
        bot.y = Math.max(16, Math.min(WORLD_H - 16, slideRes.z));
        botCol = slideRes;
        if (botCol.blocked) {
          bot.strafeDir *= -1;
          bot.strafeT = Math.max(0.55, bot.strafeT * 0.6);
        }
        if (botGrounded && bot.jumpCd <= 0 && bot.jumpCount === 0 && Math.random() < 0.35) {
          bot.jumpCd = 3.2;
          bot.jumpCount = 1;
          bot.vz = 235 * Math.min(1.08, botPas.jumpMult);
        }
      }
      const botFloorH = getMapFloorHeight(this.stg, bot.x, bot.y, bot.z, 11, 11);
      if (bot.z > botFloorH + 0.5 || bot.vz > 0) {
        bot.vz -= 680 * botPas.gravMult * dt;
        bot.z += bot.vz * dt;
        const botLandH = getMapFloorHeight(this.stg, bot.x, bot.y, bot.z, 11, 11);
        if (bot.z <= botLandH && bot.vz <= 0) {
          bot.z = botLandH;
          bot.vz = 0;
          bot.jumpCount = 0;
        }
      } else {
        bot.z = botFloorH;
        bot.vz = 0;
        bot.jumpCount = 0;
      }
      const botPad = findTriggeredJumpPad(this.stg, bot.x, bot.y, bot.z, 11);
      if (botPad && bot.vz < 120) {
        bot.vz = Math.max(bot.vz, botPad.power * 0.85);
        bot.jumpCount = 1;
      }
      if (dt > 0.0001) {
        bot.vx = (bot.x - prevX) / dt;
        bot.vy = (bot.y - prevY) / dt;
      }

      // Aim & Combat (trait-distinct tracking & pacing)
      if (hasCombatTarget) {
        const leadT = Math.min(0.28, tgtDist / Math.max(260, g.v));
        const aimX = tgtX + tgtVx * leadT * 0.25;
        const aimY = tgtY + tgtVy * leadT * 0.25;
        const sway = Math.sin(this.t * 2.4 + idx * 2.1) * 0.065 * bot.trait.jitterMult;
        const desiredAng = Math.atan2(aimY - bot.y, aimX - bot.x) + sway;
        const dAng = Math.atan2(Math.sin(desiredAng - bot.ang), Math.cos(desiredAng - bot.ang));
        bot.ang += dAng * Math.min(1, dt * bot.trait.aimTurnRate);
        bot.pitch = Math.atan2((tgtZ + 12) - (bot.z + 14), Math.max(20, tgtDist));

        const closeMeleeDist =
          (this.pvpMode ? 68 : 58) + (bot.trait.traitId === 'rusher' || bot.trait.traitId === 'assassin' ? 16 : 0);
        if (tgtDist <= closeMeleeDist && bot.meleeCd <= 0) {
          bot.slot = 'melee';
          const mw = getMeleeById(bot.m);
          bot.meleeCd = Math.max(0.28, mw.cd * 1.1);
          this.meleeSlashFx.push({
            x: bot.x,
            y: bot.y,
            a: bot.ang,
            arc: mw.arc,
            range: mw.range,
            c: mw.c,
            t: 0.22,
            maxT: 0.22,
          });
          if (this.pvpMode && this.inRoom && this.HOSTF) {
            net.sendPvpMelee({
              x: bot.x,
              y: bot.y,
              a: bot.ang,
              range: mw.range,
              arc: mw.arc,
              c: mw.c,
              botId: bot.id,
            });
          }
          const dmgScale = 1 + (bot.lv - 1) * 0.055;
          const isCrit = Math.random() < bot.cr + mw.crit;
          const meleeDmg = mw.dmg * dmgScale * bot.dm * (isCrit ? 1.8 : 1);
          if (this.pvpMode) {
            const pDist = Math.hypot(this.P.x - bot.x, this.P.y - bot.y);
            if (
              pDist <= mw.range + 16 &&
              this.pvpRespawnT <= 0 &&
              this.pvpInvulnT <= 0 &&
              !this.over &&
              this.areHostileInPvp(bot.id, 'me') &&
              !isEntityUnderCover(this.stg, this.P.x, this.P.y, this.PZ) &&
              hasLineOfSight(this.stg, bot.x, bot.y, bot.z + 15, this.P.x, this.P.y, this.PZ + 12)
            ) {
              const pDmg = meleeDmg * 0.7 * Math.max(0.25, 1 - this.P.ar * 0.65);
              this.P.hp -= pDmg;
              this.HURT = 0.25;
              sound.playHurt();
              this.DN.push({ x: this.P.x, y: this.P.y - this.P.r, v: pDmg, t: 0.7, p: 1 });
              if (this.P.hp <= 0) {
                this.onPlayerKilledByAiPvp(bot);
              }
            }
            for (const other of this.aiBots) {
              if (other.id === bot.id || !other.alive || other.invulnT > 0) continue;
              if (!this.areHostileInPvp(bot.id, other.id)) continue;
              if (isEntityUnderCover(this.stg, other.x, other.y, other.z)) continue;
              if (Math.hypot(other.x - bot.x, other.y - bot.y) <= mw.range + 16) {
                const od = Math.hypot(other.x - bot.x, other.y - bot.y) || 1;
                this.damageAiBotPvp(
                  other,
                  meleeDmg * 0.75,
                  isCrit ? 1 : 0,
                  Math.round(((other.x - bot.x) / od) * 180),
                  Math.round(((other.y - bot.y) / od) * 180),
                  0,
                  bot.id,
                  bot.nk,
                  bot.tier
                );
              }
            }
            if (this.inRoom) {
              for (const s of this.remoteSmooth.values()) {
                if (!s.alive || s.invuln > 0) continue;
                if (!this.areHostileInPvp(bot.id, s.peer)) continue;
                if (isEntityUnderCover(this.stg, s.x, s.y, s.z)) continue;
                const d = Math.hypot(s.x - bot.x, s.y - bot.y);
                if (d <= mw.range + 16) {
                  net.sendPvpHit({
                    targetPeer: s.peer,
                    dmg: Math.round(meleeDmg * 0.7),
                    gunId: bot.tier,
                    crit: isCrit ? 1 : 0,
                    kx: Math.round(((s.x - bot.x) / (d || 1)) * 180),
                    ky: Math.round(((s.y - bot.y) / (d || 1)) * 180),
                    expl: 0,
                    botId: bot.id,
                  });
                }
              }
            }
          } else {
            for (const e of this.E) {
              if (e.hp <= 0) continue;
              if (Math.hypot(e.x - bot.x, e.y - bot.y) <= mw.range + e.r) {
                e.hp -= meleeDmg;
                e.f = 0.08;
                this.enemyLastAi.set(e, bot.id);
                this.DN.push({ x: e.x, y: e.y - e.r, v: meleeDmg, t: 0.65, k: isCrit ? 1 : 0 });
              }
            }
          }
        } else if (tgtDist > closeMeleeDist + 10) {
          bot.slot = 'gun';
          const fireRange = this.pvpMode ? 640 : 540;
          const aimAligned = Math.abs(dAng) < 0.34;
          if (tgtDist < fireRange && aimAligned && bot.reactT <= 0 && bot.burstPauseT <= 0 && bot.cd <= 0 && bot.reloadT <= 0) {
            if (this.survivalMode && bot.ammo <= 0) {
              const spec = getGunMagSpec(g);
              const magBonus = botPas.mm > 0 ? Math.max(1, Math.round(spec.mag * botPas.mm)) : 0;
              bot.maxAmmo = spec.mag + magBonus;
              bot.reloadT = Math.max(0.35, spec.reloadDur * botPas.reloadMult);
              bot.cd = 0.2;
            } else {
              if (this.survivalMode) bot.ammo = Math.max(0, bot.ammo - 1);
              bot.cd = Math.max(0.12, g.r * bot.rm * (this.pvpMode ? 1.24 : 1.08));
              bot.burstT -= bot.cd;
              if (bot.burstT <= 0) {
                bot.burstT = 0.65 + Math.random() * 0.75;
                bot.burstPauseT = 0.25 + Math.random() * 0.38;
              }
              bot.shotCount++;
              const n = Math.min(5, g.b + bot.ex);
              const muzzleZ = Math.max(3, 13 + bot.z);
              const cp = Math.cos(bot.pitch);
              const sp = Math.sin(bot.pitch);
              const bBl = (g.x || 0) + bot.xb;
              const bW = g.w || 3;
              const bSpeed = g.v * botPas.bsMult;
              for (let i = 0; i < n; i++) {
                let bxStart: number;
                let byStart: number;
                let bzStart: number;
                if (this.r3d.active) {
                  const mw = this.r3d.getThirdPersonMuzzleWorld({
                    px: bot.x,
                    py: bot.y,
                    pz: bot.z,
                    sc: this.FPSA ? 1.35 : 1,
                    ang: bot.ang,
                    pitch: bot.pitch,
                    gi: bot.tier,
                    barrelIdx: i,
                    shotCount: bot.shotCount,
                    t: this.t,
                  });
                  bxStart = mw[0];
                  byStart = mw[2];
                  bzStart = Math.max(2, mw[1]);
                } else {
                  const mOff = (g.ml || 14) * Math.max(0.3, cp);
                  bxStart = bot.x + Math.cos(bot.ang) * mOff;
                  byStart = bot.y + Math.sin(bot.ang) * mOff;
                  bzStart = Math.max(2, muzzleZ + sp * 6);
                }
                const a =
                  bot.ang +
                  (i - (n - 1) / 2) * (g.f || 0.13) +
                  (Math.random() - 0.5) * Math.max(0.02, g.s * 1.28 * bot.trait.jitterMult);
                const bVx = Math.cos(a) * bSpeed * cp;
                const bVy = Math.sin(a) * bSpeed * cp;
                const bVz = bSpeed * sp;
                const cr = Math.random() < bot.cr ? 1 : 0;
                const critMult = cr ? 1.8 + botPas.cm : 1;
                if (this.pvpMode) {
                  const ambushShot = bot.isStealth;
                  if (ambushShot) {
                    bot.stealthT = Math.min(bot.stealthT, 1.8);
                  }
                  this.aiPvpBullets.push({
                    ownerId: bot.id,
                    ownerNick: bot.nk,
                    gunId: bot.tier,
                    x: bxStart,
                    y: byStart,
                    z: bzStart,
                    vx: bVx,
                    vy: bVy,
                    vz: bVz,
                    d: this.calcPvpGunDamage(bot.tier, g.d * bot.dm * critMult * (ambushShot ? 1.25 : 1)),
                    crit: cr,
                    knock: g.knock,
                    bl: bBl,
                    kind: g.bulletKind,
                    l: g.l || 1.3,
                    hitIds: new Set<string>(),
                    fromStealth: ambushShot,
                  });
                  if (this.remoteBullets.length > 140) this.remoteBullets.shift();
                  this.remoteBullets.push({
                    x: bxStart,
                    y: byStart,
                    z: bzStart,
                    vx: bVx,
                    vy: bVy,
                    vz: bVz,
                    c: g.c,
                    w: bW,
                    kind: g.bulletKind,
                    expl: bBl,
                    l: g.l || 1.3,
                    trail: [],
                    projShape: g.projShape,
                    projParts: g.projParts,
                    projColor: g.projColor,
                    projScale: g.projScale,
                    projSpin: g.projSpin,
                    projTrail: g.projTrail,
                    projTraits: g.projTraits,
                    grenadeId: g.projGrenadeId,
                    grenadeFx: g.projGrenadeId ? getGrenadeById(g.projGrenadeId).fx : undefined,
                  });
                  if (this.inRoom && this.HOSTF) {
                    net.sendPvpShot({
                      botId: bot.id,
                      x: bxStart,
                      y: byStart,
                      z: bzStart,
                      vx: bVx,
                      vy: bVy,
                      vz: bVz,
                      c: g.c,
                      w: bW,
                      kind: g.bulletKind,
                      expl: bBl,
                      projShape: g.projShape,
                      projParts: g.projParts,
                      projColor: g.projColor,
                      projScale: g.projScale,
                      projSpin: g.projSpin,
                      projTrail: g.projTrail,
                      projTraits: g.projTraits,
                      grenadeId: g.projGrenadeId,
                      grenadeFx: g.projGrenadeId ? getGrenadeById(g.projGrenadeId).fx : undefined,
                    });
                  }
                } else {
                  this.B.push({
                    x: bxStart,
                    y: byStart,
                    z: bzStart,
                    vx: bVx,
                    vy: bVy,
                    vz: bVz,
                    pitch: bot.pitch,
                    d: g.d * bot.dm * critMult,
                    k: cr,
                    p: g.p,
                    l: g.l || 1.3,
                    h: new Set(),
                    c: g.c,
                    w: bW,
                    bl: bBl,
                    kind: g.bulletKind,
                    knock: g.knock,
                    homing: g.homing || 0,
                    hitSlow: g.hitSlow || 0,
                    tracer: g.bulletKind === 'tracer' && bot.shotCount % 3 === 0,
                    trail: [],
                    aiOwner: bot.id,
                    gunId: bot.tier,
                    projShape: g.projShape,
                    projParts: g.projParts,
                    projColor: g.projColor,
                    projScale: g.projScale,
                    projSpin: g.projSpin,
                    projTrail: g.projTrail,
                    projTraits: g.projTraits,
                    projBounces: g.projBounces,
                    projSplitCount: g.projSplitCount,
                    projChainCount: g.projChainCount,
                    projAge: 0,
                    projInitLife: g.l || 1.3,
                    grenadeId: g.projGrenadeId,
                    grenadeFx: g.projGrenadeId ? getGrenadeById(g.projGrenadeId).fx : undefined,
                  });
                }
              }
            }
          }
        }
      } else {
        bot.slot = 'gun';
        if (Math.hypot(bot.vx, bot.vy) > 10) {
          const moveAng = Math.atan2(bot.vy, bot.vx);
          const dAng = Math.atan2(Math.sin(moveAng - bot.ang), Math.cos(moveAng - bot.ang));
          bot.ang += dAng * Math.min(1, dt * 8);
        } else if (bot.isStealth) {
          bot.ang += Math.sin(this.t * 1.4 + idx) * dt * 0.35;
        }
      }
    }
  }

  private enterPlayerDeathCam(killerId: string, killerNick: string, impVx = 0, impVy = 0): void {
    this.P.hp = 0;
    this.pvpRespawnT = 4.0;
    this.pvpDeaths++;
    this.deathCamElapsed = 0;
    this.deathCamManual = false;
    this.deathKillerId = killerId;
    this.deathKillerNick = killerNick;
    this.deathOrigin = {
      x: this.P.x,
      y: this.P.y,
      z: this.PZ,
      ang: this.P.ang,
      pitch: this.P.pitch || 0,
    };
    const candidates = this.getSpectateCandidates();
    const kIdx = killerId ? candidates.indexOf(killerId) : -1;
    this.spectateIdx = kIdx >= 0 ? kIdx : candidates.length > 1 ? 1 : 0;
    this.deathCamMode = this.spectateIdx > 0 ? 'target' : 'self';
    this.clearInputs();
    this.spawnCharacterDebris(this.P.x, this.P.y, this.PZ, this.EQ.s, this.EQ.a, this.P.tier, impVx * 0.4, impVy * 0.4);
    sound.playGameOver();
    this.sendPvpMoveNow();
  }

  private onPlayerKilledByAiPvp(bot: AiBot): void {
    this.enterPlayerDeathCam(bot.id, bot.nk, 0, 0);
    bot.k++;
    bot.hp = Math.min(bot.mx, bot.hp + 35);
    bot.gp++;
    this.aiGainXp(bot, 14);
    this.tryAiEvolveWeapon(bot);
    const gunName = G[bot.tier]?.n || '';
    const myNick = this.NICK || this.UD || '플레이어';
    if (!this.inRoom && this.isTeamMode() && bot.team) {
      this.pvpTeamScores[bot.team]++;
    }
    this.killFeed.unshift({
      name: `⚔️ ${sn(bot.nk, 8)} → ${sn(myNick, 8)}`,
      count: 1,
      color: this.isTeamMode() ? (bot.team === 'blue' ? '#38bdf8' : '#ff6b6b') : '#ff4d6d',
      boss: false,
      t: 4.5,
      maxT: 4.5,
      weaponSlot: 'gun',
      gunId: bot.tier,
      weaponName: gunName,
    });
    if (this.killFeed.length > 5) this.killFeed.length = 5;
    void this.triggerAiChat('ai_kill', `${bot.nk}가 ${myNick} 처치 (${gunName})`);
    if (this.inRoom) {
      net.sendPvpKill({
        killerPeer: bot.id,
        killerNick: bot.nk,
        victimNick: myNick,
        gunId: bot.tier,
        weaponSlot: 'gun',
        weaponName: gunName,
      });
    }
  }

  private traceStructHit(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    pad = 0.45
  ): { x: number; y: number; z: number } | null {
    const dist = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const steps = Math.max(2, Math.min(8, Math.ceil(dist / 12)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = x0 + (x1 - x0) * t;
      const sy = y0 + (y1 - y0) * t;
      const sz = z0 + (z1 - z0) * t;
      if (pointHitsMapStructures(this.stg, sx, sy, sz, pad)) {
        return { x: sx, y: sy, z: sz };
      }
    }
    return null;
  }

  private segCircleHitT(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    cx: number,
    cy: number,
    r: number
  ): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 1e-6) {
      t = ((cx - x0) * dx + (cy - y0) * dy) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const px = x0 + dx * t - cx;
    const py = y0 + dy * t - cy;
    return px * px + py * py <= r * r ? t : -1;
  }

  private stepAiPvpBullets(dt: number): void {
    if (!this.pvpMode || this.aiPvpBullets.length === 0) return;
    const nowMs = Date.now();
    for (const ab of this.aiPvpBullets) {
      const ownerBot = this.aiBots.find((b) => b.id === ab.ownerId);
      const prevAx = ab.x;
      const prevAy = ab.y;
      const prevAz = ab.z;
      ab.x += ab.vx * dt;
      ab.y += ab.vy * dt;
      ab.z += ab.vz * dt;
      ab.l -= dt;
      const hitPos = this.traceStructHit(prevAx, prevAy, prevAz, ab.x, ab.y, ab.z, 0.4);
      if (ab.z <= 0 || hitPos) {
        if (hitPos) {
          ab.x = hitPos.x;
          ab.y = hitPos.y;
          ab.z = hitPos.z;
        }
        ab.l = 0;
        if (ab.bl > 0) {
          this.spawnExplosion(ab.x, ab.y, ab.bl);
          sound.playExplosion();
          if (
            !this.over &&
            this.pvpRespawnT <= 0 &&
            this.pvpInvulnT <= 0 &&
            this.areHostileInPvp(ab.ownerId, 'me') &&
            Math.hypot(this.P.x - ab.x, this.P.y - ab.y) < ab.bl + 16
          ) {
            const dmg = ab.d * 0.85 * Math.max(0.25, 1 - this.P.ar * 0.65);
            this.P.hp -= dmg;
            this.HURT = 0.28;
            sound.playHurt();
            this.DN.push({ x: this.P.x, y: this.P.y - this.P.r, v: dmg, t: 0.7, p: 1 });
            if (this.P.hp <= 0) {
              if (ownerBot) this.onPlayerKilledByAiPvp(ownerBot);
            }
          }
          for (const bot of this.aiBots) {
            if (bot.id === ab.ownerId || !bot.alive || bot.invulnT > 0) continue;
            if (!this.areHostileInPvp(ab.ownerId, bot.id)) continue;
            if (Math.hypot(bot.x - ab.x, bot.y - ab.y) < ab.bl + 16) {
              const od = Math.hypot(bot.x - ab.x, bot.y - ab.y) || 1;
              this.damageAiBotPvp(
                bot,
                ab.d * 0.85,
                ab.crit,
                Math.round(((bot.x - ab.x) / od) * 260),
                Math.round(((bot.y - ab.y) / od) * 260),
                1,
                ab.ownerId,
                ab.ownerNick,
                ab.gunId,
                'gun',
                String(ab.gunId),
                G[ab.gunId]?.n
              );
            }
          }
        }
        continue;
      }

      const bSpd = Math.hypot(ab.vx, ab.vy) || 1;
      const kMag = Math.max(70, ab.knock * 1.2);
      // Hit human player (swept segment so 2x-speed bullets never tunnel)
      const meHitT =
        !ab.hitIds.has('me') &&
        !this.over &&
        this.pvpRespawnT <= 0 &&
        this.pvpInvulnT <= 0 &&
        this.areHostileInPvp(ab.ownerId, 'me')
          ? this.segCircleHitT(prevAx, prevAy, ab.x, ab.y, this.P.x, this.P.y, 16)
          : -1;
      const meHitZ = meHitT >= 0 ? prevAz + (ab.z - prevAz) * meHitT : 0;
      if (meHitT >= 0 && (!this.FPSA || (meHitZ >= this.PZ - 4 && meHitZ <= this.PZ + 36))) {
        ab.hitIds.add('me');
        const dmg = ab.gunId >= BASE_GUN_COUNT ? Math.max(1, ab.d) : ab.d * Math.max(0.25, 1 - this.P.ar * 0.65);
        this.P.hp -= dmg;
        this.HURT = 0.25;
        sound.playHurt();
        this.extVx = Math.max(-950, Math.min(950, this.extVx + (ab.vx / bSpd) * kMag * 0.45));
        this.extVy = Math.max(-950, Math.min(950, this.extVy + (ab.vy / bSpd) * kMag * 0.45));
        this.DN.push({ x: this.P.x + (Math.random() - 0.5) * 10, y: this.P.y - this.P.r, v: dmg, t: 0.7, p: 1 });
        if (ab.fromStealth && this.t - this.aiSituationalChatAt > 10 && Math.random() < 0.45) {
          this.aiSituationalChatAt = this.t;
          void this.triggerAiChat('ambush', `${ab.ownerNick}의 은신 기습 공격 명중`);
        }
        if (this.P.hp <= 0) {
          if (ownerBot) this.onPlayerKilledByAiPvp(ownerBot);
        }
        ab.l = 0;
        continue;
      }

      // Hit other AI bots
      for (const bot of this.aiBots) {
        if (bot.id === ab.ownerId || !bot.alive || bot.invulnT > 0 || ab.hitIds.has(bot.id)) continue;
        if (!this.areHostileInPvp(ab.ownerId, bot.id)) continue;
        if (this.segCircleHitT(prevAx, prevAy, ab.x, ab.y, bot.x, bot.y, 16) >= 0) {
          ab.hitIds.add(bot.id);
          if (ab.fromStealth && this.t - this.aiSituationalChatAt > 10 && Math.random() < 0.35) {
            this.aiSituationalChatAt = this.t;
            void this.triggerAiChat('ambush', `${ab.ownerNick}가 숨어있다가 ${bot.nk}에게 기습 사격`);
          }
          this.damageAiBotPvp(
            bot,
            ab.d,
            ab.crit,
            Math.round((ab.vx / bSpd) * kMag),
            Math.round((ab.vy / bSpd) * kMag),
            ab.bl > 0 ? 1 : 0,
            ab.ownerId,
            ab.ownerNick,
            ab.gunId,
            'gun',
            String(ab.gunId),
            G[ab.gunId]?.n
          );
          ab.l = 0;
          break;
        }
      }
      if (ab.l <= 0) continue;

      // Hit remote human guests (host authoritative AI)
      if (this.inRoom && this.HOSTF) {
        for (const s of this.remoteSmooth.values()) {
          if (!s.alive || s.invuln > 0 || ab.hitIds.has(s.peer) || nowMs - s.updatedAt > 5000) continue;
          if (!this.areHostileInPvp(ab.ownerId, s.peer)) continue;
          if (this.segCircleHitT(prevAx, prevAy, ab.x, ab.y, s.x, s.y, 16) >= 0) {
            ab.hitIds.add(s.peer);
            net.sendPvpHit({
              targetPeer: s.peer,
              dmg: Math.round(ab.d),
              gunId: ab.gunId,
              crit: ab.crit,
              kx: Math.round((ab.vx / bSpd) * kMag),
              ky: Math.round((ab.vy / bSpd) * kMag),
              expl: ab.bl > 0 ? 1 : 0,
              botId: ab.ownerId,
            });
            ab.l = 0;
            break;
          }
        }
      }
    }
    this.aiPvpBullets = this.aiPvpBullets.filter(
      (ab) => ab.l > 0 && ab.x > -40 && ab.x < WORLD_W + 40 && ab.y > -40 && ab.y < WORLD_H + 40
    );
  }

  private gain(v: number): void {
    this.P.xp += v;
    while (this.P.xp >= this.P.need) {
      this.P.xp -= this.P.need;
      this.P.lv++;
      if (this.P.lv >= 120) {
        this.win('lv');
        return;
      }
      this.P.need = Math.round(6 + this.P.lv * 1.4);
      this.pend++;
      this.P.gp++;
      this.showWeaponBanner(1.6, '총 업그레이드 +1 (U키)', 'gun', this.P.tier);
      if (this.P.lv % 10 === 0) this.spawnBoss(this.P.lv);
    }
    if (this.pend > 0 && !this.paused) this.levelUp();
  }

  private addOrb(x: number, y: number, v: number): void {
    if (this.O.length >= MAX_ORBS) {
      let target = this.O[0];
      let bestDist = Infinity;
      for (let i = 0; i < Math.min(20, this.O.length); i++) {
        const o = this.O[i];
        const d = (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y);
        if (d < bestDist) {
          bestDist = d;
          target = o;
        }
      }
      if (target) {
        target.v += v;
        return;
      }
    }
    this.O.push({ x, y, v });
  }

  private spawn(): void {
    if (this.E.length > 180) return;
    const ang = Math.random() * 6.2832;
    const dist = 360 + Math.random() * 220;
    const rawX = Math.max(24, Math.min(WORLD_W - 24, this.P.x + Math.cos(ang) * dist));
    const rawY = Math.max(24, Math.min(WORLD_H - 24, this.P.y + Math.sin(ang) * dist));
    const r = Math.random();
    const k = 1 + this.t / 260;
    const EN = ENM[this.stg - 1];
    const d = this.t > 100 && r < 0.1 ? EN[2] : this.t > 30 && r < 0.3 ? EN[1] : this.t > 120 && r < 0.42 ? EN[3] : EN[0];
    const resolved = resolveCircleMapStructures(this.stg, rawX, rawY, 0, d.r, 10, 28);
    const x = Math.max(d.r, Math.min(WORLD_W - d.r, resolved.x));
    const y = Math.max(d.r, Math.min(WORLD_H - d.r, resolved.z));
    const S = ST[this.stg - 1];
    const hp = d.hp * k * S.hp;
    this.E.push({
      x,
      y,
      z: getMapFloorHeight(this.stg, x, y, 0, d.r * 0.7),
      vz: 0,
      r: d.r,
      hp,
      mh: hp,
      sp: d.sp * S.sp,
      dm: d.dm * S.dm,
      c: d.c,
      xp: d.xp * (1 + this.t / 300),
      b: d.b,
      sh: d.sh,
      hn: d.hn,
      n: d.n,
      ph: Math.random() * 6.28,
      dc: 1 + Math.random() * 2,
      a: 0,
      f: 0,
    });
  }

  private spawnBoss(lv: number): void {
    const n = lv / 10;
    const hp = 1500 * Math.pow(n, 1.35) * (1 + this.t / 240) * ST[this.stg - 1].hp;
    const ang = Math.random() * 6.2832;
    const rawBx = Math.max(50, Math.min(WORLD_W - 50, this.P.x + Math.cos(ang) * 420));
    const rawBy = Math.max(50, Math.min(WORLD_H - 50, this.P.y + Math.sin(ang) * 420));
    const resolved = resolveCircleMapStructures(this.stg, rawBx, rawBy, 0, 34, 10, 48);
    const bx = Math.max(36, Math.min(WORLD_W - 36, resolved.x));
    const by = Math.max(36, Math.min(WORLD_H - 36, resolved.z));
    const bossGuns = [15, 27, 34, 42, 50, 66, 75, 85, 91, 108, 116, 118];
    const bossGi = bossGuns[Math.min(n - 1, bossGuns.length - 1)];
    this.E.push({
      boss: 1,
      lv,
      r: 34,
      hp,
      mh: hp,
      sp: 44,
      dm: 25 * ST[this.stg - 1].dm,
      c: ST[this.stg - 1].bossC,
      xp: 0,
      gi: bossGi,
      n: `BOSS · ${G[bossGi]?.n || ''}`,
      t: 0,
      cd: 1.5,
      fr: Math.max(0.9, 2.4 - n * 0.2),
      a: 0,
      f: 0,
      x: bx,
      y: by,
      z: getMapFloorHeight(this.stg, bx, by, 0, 24),
      vz: 0,
    });
    this.bossW = 2.5;
    sound.playBossWarn();
  }

  private fireBoss(e: EnemyEntity): void {
    const n = (e.lv || 10) / 10;
    const gi = e.gi ?? 0;
    const g = G[gi] || G[0];
    const cnt = Math.min(9, (g.b + 2 + n) | 0);
    for (let i = 0; i < cnt; i++) {
      const a = e.a + (i - (cnt - 1) / 2) * 0.18;
      this.EB.push({
        x: e.x + Math.cos(e.a) * g.ml * 2,
        y: e.y + 8 + Math.sin(e.a) * g.ml * 2,
        vx: Math.cos(a) * (230 + n * 15),
        vy: Math.sin(a) * (230 + n * 15),
        d: 6 + n * 2,
        l: 3,
        c: g.c,
      });
    }
  }

  private enemyMove(e: EnemyEntity, dx: number, dy: number, l: number, dtE: number, dt: number): void {
    const b = e.b;
    e.t = (e.t || 0) + dt;
    let sp = e.sp;
    let w = 1;
    let sx = 0;
    if (b === 'zig') {
      sx = Math.sin(e.t * 4 + (e.ph || 0)) * 0.9;
    } else if (b === 'dash') {
      e.dc = (e.dc ?? 0) - dt;
      if (e.dc <= 0) {
        e.ds = 0.6;
        e.dc = 2.5 + Math.random() * 1.5;
      }
      e.ds = (e.ds || 0) - dt;
      if (e.ds > 0) sp *= 2.4;
    } else if (b === 'shoot') {
      w = l > 240 ? 1 : l < 170 ? -0.6 : 0;
      e.dc = (e.dc ?? 0) - dt;
      if (e.dc <= 0) {
        e.dc = 2.8;
        const a = Math.atan2(dy, dx);
        this.EB.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 210,
          vy: Math.sin(a) * 210,
          d: 6 * ST[this.stg - 1].dm,
          l: 3,
          c: e.c,
        });
      }
    }
    e.x = Math.max(e.r, Math.min(WORLD_W - e.r, e.x + ((dx / l) * w - (dy / l) * sx) * sp * dtE));
    e.y = Math.max(e.r, Math.min(WORLD_H - e.r, e.y + ((dy / l) * w + (dx / l) * sx) * sp * dtE));
    const flying = e.sh === 'wing' || e.sh === 'ghost';
    if (flying) {
      const targetFlyZ = getMapFloorHeight(this.stg, e.x, e.y, (e.z ?? 0) + 18, e.r * 0.5, 120);
      e.z = (e.z ?? targetFlyZ) + (targetFlyZ - (e.z ?? targetFlyZ)) * Math.min(1, dt * 6);
    } else {
      let col = resolveCircleMapStructures(this.stg, e.x, e.y, e.z ?? 0, e.r, 11, 28);
      if (col.blocked && l > 1) {
        const side = ((e.ph || 0) % 2 < 1 ? 1 : -1);
        const tx = (-dy / l) * side;
        const ty = (dx / l) * side;
        col = resolveCircleMapStructures(
          this.stg,
          col.x + tx * sp * dtE * 0.78,
          col.z + ty * sp * dtE * 0.78,
          e.z ?? 0,
          e.r,
          11,
          28
        );
      }
      e.x = Math.max(e.r, Math.min(WORLD_W - e.r, col.x));
      e.y = Math.max(e.r, Math.min(WORLD_H - e.r, col.z));
      const floorH = getMapFloorHeight(this.stg, e.x, e.y, e.z ?? 0, e.r * 0.75, 11);
      const curZ = e.z ?? 0;
      if (curZ > floorH + 0.5 || (e.vz ?? 0) > 0) {
        e.vz = (e.vz ?? 0) - 680 * dt;
        e.z = curZ + e.vz * dt;
        const landH = getMapFloorHeight(this.stg, e.x, e.y, e.z, e.r * 0.75, 11);
        if (e.z <= landH && e.vz <= 0) {
          e.z = landH;
          e.vz = 0;
        }
      } else {
        e.z = floorH;
        e.vz = 0;
      }
    }
    e.a = Math.atan2(dy, dx);
  }

  private spawnCharacterDebris(
    x: number,
    y: number,
    z: number,
    skinId: string,
    auraId: string,
    gunTier: number,
    impVx = 0,
    impVy = 0
  ): void {
    const eff = this.perf.getEffectScale();
    const maxDb = Math.max(60, Math.round(260 * eff));
    const count = Math.max(10, Math.round(22 * eff));
    while (this.DB.length + count > maxDb && this.DB.length > 0) {
      this.DB.shift();
    }
    const sk = SK.find((s) => s.id === skinId) || SK[0];
    const au = AU.find((a) => a.id === auraId);
    const gunC = (G[gunTier] || G[0]).c || '#ffd166';
    const palette = [
      sk.o,
      sk.o,
      sk.i || '#2b2d42',
      sk.i || '#1f2937',
      '#1e2436',
      '#334155',
      gunC,
      au && au.id !== 'none' && au.c ? au.c : sk.o,
    ];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const radSpd = 85 + Math.random() * 145;
      const shape: DebrisFx['shape'] = i % 5 === 0 ? 'sph' : i % 3 === 0 ? 'wedge' : 'box';
      const sz = 3.2 + Math.random() * 3.6;
      const partHeight = 4 + (i % 5) * 3.2 + Math.random() * 4;
      this.DB.push({
        x: x + Math.cos(ang) * (2 + Math.random() * 5),
        y: y + Math.sin(ang) * (2 + Math.random() * 5),
        z: Math.max(3, z + partHeight),
        vx: impVx * 0.5 + Math.cos(ang) * radSpd,
        vy: impVy * 0.5 + Math.sin(ang) * radSpd,
        vz: 130 + Math.random() * 185,
        rx: Math.random() * 6.28,
        ry: Math.random() * 6.28,
        rz: Math.random() * 6.28,
        vrx: (Math.random() - 0.5) * 16,
        vry: (Math.random() - 0.5) * 16,
        vrz: (Math.random() - 0.5) * 16,
        sx: sz * (0.85 + Math.random() * 0.45),
        sy: sz * (0.75 + Math.random() * 0.5),
        sz: sz * (0.85 + Math.random() * 0.45),
        c: palette[i % palette.length],
        shape,
        restTime: 0,
        life: 6.5,
        settled: false,
      });
    }
    this.spawnExplosion(x, y, 42, 'normal', z + 9);
  }

  private spawnEnemyDebris(e: EnemyEntity): void {
    const eff = this.perf.getEffectScale();
    const maxDb = Math.max(40, Math.round(240 * eff));
    const rawCount = e.boss ? 18 : Math.min(11, Math.max(7, Math.round(e.r * 0.68)));
    const count = Math.max(3, Math.round(rawCount * eff));
    while (this.DB.length + count > maxDb && this.DB.length > 0) {
      this.DB.shift();
    }
    const baseVx = e.lastHitVx ?? 0;
    const baseVy = e.lastHitVy ?? 0;
    const impPow = Math.max(0.75, Math.min(2.6, e.lastHitPow ?? 1));
    const palette = [e.c, e.c, '#252834'];
    if (e.hn || e.boss) palette.push('#e8e0cf');

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.65;
      const radSpd = (55 + Math.random() * 115) * (0.8 + impPow * 0.35) * (e.boss ? 1.45 : 1);
      const isHorn = (e.hn || e.boss) && i < 2;
      const col = isHorn ? '#e8e0cf' : palette[i % palette.length];
      const shape: DebrisFx['shape'] = isHorn
        ? 'wedge'
        : e.sh === 'tri' || e.sh === 'spike' || e.sh === 'wing'
        ? i % 3 === 0
          ? 'box'
          : 'wedge'
        : e.sh === 'box' || e.sh === 'hex'
        ? i % 3 === 2
          ? 'wedge'
          : 'box'
        : i % 3 === 0
        ? 'sph'
        : i % 3 === 1
        ? 'box'
        : 'wedge';
      const baseSize = Math.max(3.4, e.r * (0.28 + Math.random() * 0.24));
      this.DB.push({
        x: e.x + Math.cos(ang) * e.r * 0.32,
        y: e.y + Math.sin(ang) * e.r * 0.32,
        z: Math.max(4, e.r * (0.4 + Math.random() * 0.95)),
        vx: baseVx * (0.65 + Math.random() * 0.55) + Math.cos(ang) * radSpd,
        vy: baseVy * (0.65 + Math.random() * 0.55) + Math.sin(ang) * radSpd,
        vz: (115 + Math.random() * 145) * (0.85 + impPow * 0.28),
        rx: Math.random() * 6.28,
        ry: Math.random() * 6.28,
        rz: Math.random() * 6.28,
        vrx: (Math.random() - 0.5) * 14,
        vry: (Math.random() - 0.5) * 14,
        vrz: (Math.random() - 0.5) * 14,
        sx: baseSize * (0.75 + Math.random() * 0.55),
        sy: baseSize * (0.65 + Math.random() * 0.5),
        sz: baseSize * (0.75 + Math.random() * 0.55),
        c: col,
        shape,
        restTime: 0,
        life: 6.0,
        settled: false,
      });
    }
  }

  private pushKillMsg(
    e: EnemyEntity,
    killWeapon?: { slot: 'gun' | 'melee' | 'grenade'; gunId: number; weaponId?: string }
  ): void {
    const isBoss = !!e.boss;
    const rawName = isBoss
      ? `BOSS (${G[e.gi ?? 0]?.n || ''})`
      : e.mini
      ? `새끼 ${e.n || '슬라임'}`
      : e.n || '몬스터';
    const maxT = isBoss ? 4.5 : 3.2;
    const wInfo = killWeapon
      ? this.resolveKillWeaponInfo(killWeapon.slot, killWeapon.gunId, killWeapon.weaponId)
      : undefined;
    if (
      !isBoss &&
      this.killFeed.length > 0 &&
      this.killFeed[0].name === rawName &&
      this.killFeed[0].weaponSlot === wInfo?.slot &&
      this.killFeed[0].weaponName === wInfo?.name &&
      this.killFeed[0].t > maxT - 1.1
    ) {
      this.killFeed[0].count++;
      this.killFeed[0].t = maxT;
      return;
    }
    this.killFeed.unshift({
      name: rawName,
      count: 1,
      color: isBoss ? '#ffd166' : e.c || '#7fb069',
      boss: isBoss,
      t: maxT,
      maxT,
      weaponSlot: wInfo?.slot,
      gunId: wInfo?.gunId,
      weaponId: wInfo?.weaponId,
      weaponName: wInfo?.name,
    });
    if (this.killFeed.length > 5) this.killFeed.length = 5;
  }

  private onEnemyDie(
    e: EnemyEntity,
    killWeapon?: { slot: 'gun' | 'melee' | 'grenade'; gunId: number; weaponId?: string }
  ): void {
    this.pushKillMsg(e, killWeapon);
    this.spawnEnemyDebris(e);
    if (e.b === 'split' && !e.mini) {
      for (const k of [0, 1]) {
        this.E.push({
          r: e.r * 0.6,
          hp: e.mh * 0.35,
          mh: e.mh * 0.35,
          sp: e.sp * 1.4,
          dm: e.dm * 0.7,
          c: e.c,
          xp: 0.5,
          b: 'chase',
          sh: e.sh,
          n: e.n,
          ph: Math.random() * 6.28,
          dc: 2,
          mini: 1,
          x: Math.max(20, Math.min(WORLD_W - 20, e.x + (k ? 10 : -10))),
          y: e.y,
          a: 0,
          f: 0,
        });
      }
    }
    if (e.b === 'explode') {
      if (Math.hypot(e.x - this.P.x, e.y - this.P.y) < 80) {
        this.P.hp -= e.dm * 2 * (1 - this.P.ar);
        this.HURT = 0.3;
        sound.playHurt();
      }
      this.spawnExplosion(e.x, e.y, 80);
      sound.playExplosion();
    }
  }

  private tutSpawn(): void {
    const a = Math.random() * 6.283;
    this.E.push({
      r: 12,
      hp: 24,
      mh: 24,
      sp: 34,
      dm: 0,
      c: '#7fb069',
      xp: 1,
      b: 'chase',
      sh: 'round',
      n: '연습용 좀비',
      ph: 0,
      dc: 2,
      f: 0,
      a: 0,
      x: Math.max(40, Math.min(WORLD_W - 40, this.P.x + Math.cos(a) * 220)),
      y: Math.max(40, Math.min(WORLD_H - 40, this.P.y + Math.sin(a) * 220)),
    });
  }

  private tutBegin(i: number): void {
    if (i === 2) this.ORBC = 0;
    if (i === 3) {
      this.P.xp = 0;
      this.P.need = 3;
    }
    if (i === 4 && this.P.gp < 1) this.P.gp = 1;
  }

  private tutNext(): void {
    this.TS++;
    if (this.TS >= this.TUTS.length) this.tutDone();
    else this.tutBegin(this.TS);
  }

  private tutTick(dt: number): void {
    this.P.hp = this.P.mx;
    const st = this.TUTS[this.TS];
    if (!st) return;
    if (this.TLAST) this.TX += Math.hypot(this.P.x - this.TLAST.x, this.P.y - this.TLAST.y);
    this.TLAST = { x: this.P.x, y: this.P.y };
    if (this.TS >= 1 && this.TS <= 4) {
      this.TSP -= dt;
      if (this.TSP <= 0 && this.E.length < 4) {
        this.TSP = 1.3;
        this.tutSpawn();
      }
    }
    if (st.chk && st.chk()) this.tutNext();
  }

  private tutTap(p: { x: number; y: number }): boolean {
    const st = this.TUTS[this.TS];
    if (!st) return false;
    if (p.x >= this.W - 100 && p.x <= this.W - 10 && p.y >= 64 && p.y <= 92) {
      this.TUT = 0;
      this.title();
      return true;
    }
    if (st.info && p.x >= 10 && p.x <= this.W - 10 && p.y >= 62 && p.y <= 195) {
      this.tutNext();
      return true;
    }
    return false;
  }

  private tutDone(): void {
    this.over = true;
    this.TUT = 0;
    const first = !this.TDN;
    if (first) {
      this.TDN = 1;
      this.COINS += 100;
      this.persist();
    }
    sound.playWin();
    this.showMenu(
      'modal',
      [
        { id: 'tut-go', label: '게임 시작', primary: true, onClick: () => this.start() },
        { id: 'tut-home', label: '메인 화면', onClick: () => this.title() },
      ],
      {
        title: '🎓 튜토리얼 완료!',
        body: `${first ? '보상으로 💰 100코인을 받았어요!\n' : ''}이제 진짜 게임에 도전해 보세요!`,
      }
    );
  }

  private rec(): void {
    if (this.TUT) return;
    if (this.kills > this.best) {
      this.best = this.kills;
      try {
        localStorage.setItem('gunevo_best', String(this.best));
      } catch {
        // ignore
      }
    }
    if (this.P.lv > this.bestLv) {
      this.bestLv = this.P.lv;
      try {
        localStorage.setItem('gunevo_lv', String(this.bestLv));
      } catch {
        // ignore
      }
    }
    if (!this.PAID) {
      this.PAID = 1;
      const endBonus = Math.round((this.P.lv * 3 + (this.WON ? 400 * this.stg : 0)) * (this.passiveCoinMult || 1));
      this.LAST = this.RUN + endBonus;
      this.COINS += endBonus;
    }
    if (this.t >= 8 || this.kills > 0) {
      this.recordMissionProgress('play_match', 1);
    }
    if (this.inRoom) {
      net.updateRoomPresence({ d: 1, st: 'lobby', go: 0 });
    }
    this.persist();
  }

  private win(why: 'lv' | 'time'): void {
    this.over = true;
    this.clearInputs();
    this.rec();
    sound.playWin();
    const cs = this.stg;
    let nx = '';
    if (this.stg === this.maxStg && this.maxStg < ST.length) {
      this.maxStg++;
      this.stg = this.maxStg;
      nx = '\n새 스테이지가 해금됐어요!';
      try {
        localStorage.setItem('gunevo_stage', String(this.maxStg));
      } catch {
        // ignore
      }
      this.persist();
    }
    const m = Math.floor(this.t / 60);
    const s = Math.floor(this.t % 60);
    this.showMenu(
      'win',
      [{ id: 'win-home', label: '메인 화면으로', primary: true, onClick: () => this.title() }],
      {
        title: '🏆 승리!',
        body: `스테이지 ${cs} · ${ST[cs - 1].n} 클리어 — ${why === 'lv' ? 'Lv.120 달성' : '15분 생존!'}\nLv.${this.P.lv} · ${G[this.P.tier].n} (${G[this.P.tier].ty})\n생존 ${m}분 ${s}초 · ${this.kills}킬\n💰 코인 +${this.LAST}${nx}`,
      }
    );
    if (this.winTimer !== null) clearTimeout(this.winTimer);
    this.winTimer = window.setTimeout(() => {
      if (this.over && this.WON && this.scene === 'play') this.title();
    }, 6500);
  }

  private fpsAim(): void {
    this.FAIM = false;
    this.FAT = null;
    this.FAPITCH = null;
    let bd = 9;
    const eyeY = 17 + this.PZ;
    for (const e of this.E) {
      const dx = e.x - this.P.x;
      const dy = e.y - this.P.y;
      const d = Math.hypot(dx, dy) || 1;
      let da = Math.atan2(dy, dx) - this.P.ang;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const enemyCenterY = (e.z || 0) + e.r * 1.1;
      const targetPitch = Math.atan2(enemyCenterY - eyeY, d);
      const dp = Math.abs(targetPitch - this.P.pitch);
      const tol = Math.atan((e.r * 1.35) / d) + 0.055;
      if (Math.abs(da) < tol && dp < tol + 0.22 && d < 700 && Math.abs(da) < bd) {
        bd = Math.abs(da);
        this.FAIM = true;
        this.FAT = this.P.ang + da;
        this.FAPITCH = targetPitch;
      }
    }
    if (this.pvpMode) {
      for (const s of this.remoteSmooth.values()) {
        if (!s.alive || s.invuln > 0) continue;
        if (!this.areHostileInPvp('me', s.peer)) continue;
        const dx = s.x - this.P.x;
        const dy = s.y - this.P.y;
        const d = Math.hypot(dx, dy) || 1;
        let da = Math.atan2(dy, dx) - this.P.ang;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const targetPitch = Math.atan2(s.z + 15 - eyeY, d);
        const dp = Math.abs(targetPitch - this.P.pitch);
        const tol = Math.atan(22 / d) + 0.055;
        if (Math.abs(da) < tol && dp < tol + 0.22 && d < 900 && Math.abs(da) < bd) {
          bd = Math.abs(da);
          this.FAIM = true;
          this.FAT = this.P.ang + da;
          this.FAPITCH = targetPitch;
        }
      }
      if (!this.inRoom || this.HOSTF) {
        for (const bot of this.aiBots) {
          if (!bot.alive || bot.invulnT > 0) continue;
          if (!this.areHostileInPvp('me', bot.id)) continue;
          const dx = bot.x - this.P.x;
          const dy = bot.y - this.P.y;
          const d = Math.hypot(dx, dy) || 1;
          let da = Math.atan2(dy, dx) - this.P.ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          const targetPitch = Math.atan2(bot.z + 15 - eyeY, d);
          const dp = Math.abs(targetPitch - this.P.pitch);
          const tol = Math.atan(22 / d) + 0.055;
          if (Math.abs(da) < tol && dp < tol + 0.22 && d < 900 && Math.abs(da) < bd) {
            bd = Math.abs(da);
            this.FAIM = true;
            this.FAT = this.P.ang + da;
            this.FAPITCH = targetPitch;
          }
        }
      }
    }
  }

  private jump(fromBhop = false): void {
    if (!this.started || this.paused || this.over) return;
    if (this.jumpCount < MAX_JUMPS) {
      if (fromBhop || this.bhopGraceT > 0) {
        this.bhopChain = Math.min(8, this.bhopChain + 1);
      } else {
        this.bhopChain = 0;
      }
      this.bhopGraceT = 0;
      this.jumpBufferT = 0;
      this.jumpCount = 1;
      this.PVZ = 310 * (this.passiveJumpMult || 1);
      sound.playJump(1 + Math.min(3, Math.floor(this.bhopChain / 2)));
    } else {
      // Buffer jump input slightly before landing for crisp bunny-hopping
      this.jumpBufferT = 0.16;
    }
  }

  private triggerDash(): void {
    if (!this.started || this.paused || this.over || this.dashCd > 0 || this.dashTimer > 0) return;
    let dx = 0;
    let dy = 0;
    if (this.js && !this.MOUSE) {
      const jdx = this.js.x - this.js.sx;
      const jdy = this.js.y - this.js.sy;
      const jl = Math.hypot(jdx, jdy);
      if (jl > 4) {
        dx = jdx / jl;
        dy = jdy / jl;
      }
    }
    dx += (this.K.KeyD || (!this.FPSA && this.K.ArrowRight) ? 1 : 0) - (this.K.KeyA || (!this.FPSA && this.K.ArrowLeft) ? 1 : 0);
    dy += (this.K.KeyS || this.K.ArrowDown ? 1 : 0) - (this.K.KeyW || this.K.ArrowUp ? 1 : 0);
    const dl = Math.hypot(dx, dy);
    if (dl > 0.05) {
      dx /= dl;
      dy /= dl;
      if (this.FPSA) {
        const fw = -dy;
        const sd = dx;
        dx = Math.cos(this.P.ang) * fw - Math.sin(this.P.ang) * sd;
        dy = Math.sin(this.P.ang) * fw + Math.cos(this.P.ang) * sd;
      }
    } else {
      dx = Math.cos(this.P.ang);
      dy = Math.sin(this.P.ang);
    }
    this.dashTimer = 0.17;
    this.dashComboTimer = 0.65;
    this.dashCd = +(1.6 * (this.passiveDashMult || 1)).toFixed(2);
    this.dashVx = dx * 920;
    this.dashVy = dy * 920;
    sound.playDash();
  }

  private stepPlayerAuraFx(dt: number): void {
    if (!this.passiveAuraFx.length || this.over || (this.pvpMode && this.pvpRespawnT > 0)) return;
    this.auraFxTimer -= dt;
    if (this.auraFxTimer > 0) return;
    this.auraFxTimer = 0.85;

    if (this.passiveAuraFx.includes('toxic')) {
      for (let i = 0; i < 4; i++) {
        const ang = (Math.PI * 2 * i) / 4 + Math.random() * 0.8;
        this.SM.push({
          x: this.P.x + Math.cos(ang) * 26,
          y: this.P.y + Math.sin(ang) * 26,
          z: 8 + Math.random() * 8,
          vx: Math.cos(ang) * 44,
          vy: Math.sin(ang) * 44,
          vz: 14,
          r: 7 + Math.random() * 4,
          life: 0.42,
          maxLife: 0.42,
          c: '#7dff5a',
        });
      }
      if (this.pvpMode) {
        const dmg = (10 + this.P.lv * 1.1) * this.P.dm;
        for (const bot of this.aiBots) {
          if (!bot.alive || bot.invulnT > 0) continue;
          if (!this.areHostileInPvp('me', bot.id)) continue;
          const d = Math.hypot(bot.x - this.P.x, bot.y - this.P.y);
          if (d <= 125) {
            this.damageAiBotPvp(bot, dmg, 0, 0, 0, 0, 'me', this.NICK || this.UD || '플레이어', this.P.tier);
          }
        }
        if (this.inRoom) {
          for (const s of this.remoteSmooth.values()) {
            if (!s.alive || s.invuln > 0) continue;
            if (!this.areHostileInPvp('me', s.peer)) continue;
            if (Math.hypot(s.x - this.P.x, s.y - this.P.y) <= 125) {
              net.sendPvpHit({
                targetPeer: s.peer,
                dmg: Math.round(dmg * 0.85),
                gunId: this.P.tier,
                crit: 0,
                kx: 0,
                ky: 0,
                expl: 0,
              });
            }
          }
        }
      } else {
        const dmg = (10 + this.P.lv * 1.4) * this.P.dm;
        let hitCount = 0;
        for (const e of this.E) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - this.P.x, e.y - this.P.y) <= 130 + e.r) {
            e.hp -= dmg;
            e.f = 0.08;
            e.sw = Math.max(e.sw || 0, 1.3);
            this.enemyLastAi.delete(e);
            this.DN.push({ x: e.x, y: e.y - e.r, v: dmg, t: 0.55 });
            hitCount++;
            if (hitCount >= 8) break;
          }
        }
      }
    }

    if (this.passiveAuraFx.includes('volt')) {
      if (this.pvpMode) {
        const dmg = (15 + this.P.lv * 1.2) * this.P.dm;
        let zaps = 0;
        for (const bot of this.aiBots) {
          if (!bot.alive || bot.invulnT > 0) continue;
          if (!this.areHostileInPvp('me', bot.id)) continue;
          const d = Math.hypot(bot.x - this.P.x, bot.y - this.P.y);
          if (d <= 215) {
            this.damageAiBotPvp(bot, dmg, 0, 0, 0, 0, 'me', this.NICK || this.UD || '플레이어', this.P.tier);
            this.AQ.push({ x: this.P.x, y: this.P.y, vx: (bot.x - this.P.x) * 8, vy: (bot.y - this.P.y) * 8, l: 0.13, c: '#ffe94d' });
            this.meleeSlashFx.push({ x: bot.x, y: bot.y, a: Math.atan2(bot.y - this.P.y, bot.x - this.P.x), arc: 1.4, range: 26, c: '#ffe94d', t: 0.15, maxT: 0.15 });
            zaps++;
            if (zaps >= 2) break;
          }
        }
        if (this.inRoom && zaps < 2) {
          for (const s of this.remoteSmooth.values()) {
            if (!s.alive || s.invuln > 0) continue;
            if (!this.areHostileInPvp('me', s.peer)) continue;
            if (Math.hypot(s.x - this.P.x, s.y - this.P.y) <= 215) {
              net.sendPvpHit({
                targetPeer: s.peer,
                dmg: Math.round(dmg * 0.85),
                gunId: this.P.tier,
                crit: 0,
                kx: 0,
                ky: 0,
                expl: 0,
              });
              this.AQ.push({ x: this.P.x, y: this.P.y, vx: (s.x - this.P.x) * 8, vy: (s.y - this.P.y) * 8, l: 0.13, c: '#ffe94d' });
              zaps++;
              if (zaps >= 2) break;
            }
          }
        }
      } else {
        const near: { e: EnemyEntity; d: number }[] = [];
        for (const e of this.E) {
          if (e.hp <= 0) continue;
          const d = Math.hypot(e.x - this.P.x, e.y - this.P.y);
          if (d <= 220 + e.r) near.push({ e, d });
        }
        near.sort((a, b) => a.d - b.d);
        const dmg = (18 + this.P.lv * 2.1) * this.P.dm;
        for (let i = 0; i < Math.min(2, near.length); i++) {
          const e = near[i].e;
          e.hp -= dmg;
          e.f = 0.08;
          this.enemyLastAi.delete(e);
          this.DN.push({ x: e.x, y: e.y - e.r, v: dmg, t: 0.58, k: 1 });
          this.AQ.push({ x: this.P.x, y: this.P.y, vx: (e.x - this.P.x) * 8, vy: (e.y - this.P.y) * 8, l: 0.13, c: '#ffe94d' });
          this.meleeSlashFx.push({ x: e.x, y: e.y, a: Math.atan2(e.y - this.P.y, e.x - this.P.x), arc: 1.4, range: 28, c: '#ffe94d', t: 0.16, maxT: 0.16 });
        }
      }
    }
  }

  private startReload(): void {
    if (!this.started || this.paused || this.over || !this.survivalMode) return;
    if (this.reloadTimer > 0 || this.activeSlot !== 'gun') return;
    const g = G[this.P.tier] || G[0];
    const spec = this.getEffectiveMagSpec(g);
    this.P.maxAmmo = spec.mag;
    if ((this.P.ammo ?? spec.mag) >= spec.mag) return;
    this.reloadDur = spec.reloadDur;
    this.reloadTimer = spec.reloadDur;
    this.reloadStage = 0;
    this.weaponAnim.reloading = true;
    this.weaponAnim.reloadT = 0;
  }

  private switchWeaponSlot(slot?: 'gun' | 'melee' | 'grenade'): void {
    if (!this.started || this.paused || this.over || this.grenadeAiming) return;
    const next = slot || (this.activeSlot === 'gun' ? 'melee' : 'gun');
    if (next === this.activeSlot) return;
    if (next === 'grenade' && this.grenadeCount <= 0) {
      sound.playDryFire();
      this.showWeaponBanner(1.0, '수류탄을 모두 사용했어요 (부활 시 지급)', 'grenade', this.P.tier, this.EQ.g || 'rgn');
      return;
    }
    this.activeSlot = next;
    this.weaponAnim.activeSlot = next;
    this.weaponAnim.meleeId = this.EQ.m || 'm9';
    this.weaponAnim.grenadeId = this.EQ.g || 'rgn';
    this.weaponAnim.grenadeCount = this.grenadeCount;
    if (next === 'melee' || next === 'grenade') {
      this.ADS = false;
      if (next === 'melee') {
        this.weaponAnim.meleeDrawT = 0.001;
        this.weaponAnim.meleeTrickT = 0;
        this.weaponAnim.meleeRecoverT = 0;
        this.meleeDrawStage = 0;
        this.meleeTrickStage = 0;
        this.meleeRecoverStage = 0;
        if (this.weaponAnim.meleeId === 'balisong') {
          sound.playBalisongStep('release');
        }
      }
      if (this.reloadTimer > 0) {
        this.reloadTimer = 0;
        this.reloadStage = 0;
        this.weaponAnim.reloading = false;
        this.weaponAnim.reloadT = 0;
      }
    } else {
      this.weaponAnim.meleeDrawT = 0;
      this.weaponAnim.meleeTrickT = 0;
      this.weaponAnim.meleeRecoverT = 0;
    }
    sound.playToggle(next !== 'gun');
  }

  private computeGrenadeAimPreview(): GrenadeAimPreview {
    const gr = getGrenadeById(this.EQ.g);
    const ang = this.P.ang;
    const pitch = this.FPSA ? this.P.pitch || 0 : 0.24;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const spd = gr.speed;
    let x = this.P.x + Math.cos(ang) * 14;
    let y = this.P.y + Math.sin(ang) * 14;
    let z = this.FPSA ? this.PZ + 16 : this.PZ + 14;
    const vx = Math.cos(ang) * cp * spd;
    const vy = Math.sin(ang) * cp * spd;
    let vz = sp * spd + 135;

    const points: Array<{ x: number; y: number; z: number }> = [{ x, y, z }];
    let impact = { x, y, z: Math.max(0, z) };
    const simDt = 1 / 60;
    for (let step = 1; step <= 210; step++) {
      const prevX = x;
      const prevY = y;
      const prevZ = z;
      vz -= 680 * simDt;
      x += vx * simDt;
      y += vy * simDt;
      z += vz * simDt;
      const hitStructPos = this.traceStructHit(prevX, prevY, prevZ, x, y, z, 1.2);
      if (hitStructPos) {
        impact = { x: hitStructPos.x, y: hitStructPos.y, z: hitStructPos.z };
        points.push(impact);
        break;
      }
      if (z <= 0) {
        const tHit = prevZ > 0 && prevZ > z ? prevZ / (prevZ - z) : 1;
        impact = {
          x: prevX + (x - prevX) * tHit,
          y: prevY + (y - prevY) * tHit,
          z: 0,
        };
        points.push(impact);
        break;
      }
      if (step % 2 === 0) {
        points.push({ x, y, z });
      }
      if (step === 210) {
        impact = { x, y, z: Math.max(0, z) };
        points.push(impact);
      }
    }
    return { points, impact, radius: gr.radius, color: gr.bandColor };
  }

  private throwGrenade(): void {
    this.grenadeAiming = false;
    this.weaponAnim.grenadeAiming = false;
    if (!this.started || this.paused || this.over || this.grenadeCd > 0) return;
    if (this.grenadeCount <= 0) {
      sound.playDryFire();
      this.activeSlot = 'gun';
      this.weaponAnim.activeSlot = 'gun';
      return;
    }
    const gr = getGrenadeById(this.EQ.g);
    this.grenadeCount = Math.max(0, this.grenadeCount - 1);
    this.grenadeCd = gr.throwCd;
    this.grenadeThrowT = 0.001;
    this.weaponAnim.grenadeCount = this.grenadeCount;
    this.weaponAnim.grenadeId = gr.id;

    const ang = this.P.ang;
    const pitch = this.FPSA ? this.P.pitch || 0 : 0.24;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const spd = gr.speed;
    const startX = this.P.x + Math.cos(ang) * 14;
    const startY = this.P.y + Math.sin(ang) * 14;
    const startZ = this.FPSA ? this.PZ + 16 : this.PZ + 14;
    const vx = Math.cos(ang) * cp * spd;
    const vy = Math.sin(ang) * cp * spd;
    const vz = sp * spd + 135;

    this.B.push({
      x: startX,
      y: startY,
      z: startZ,
      vx,
      vy,
      vz,
      pitch,
      d: gr.dmg,
      k: 0,
      p: 0,
      l: 3.5,
      h: new Set<EnemyEntity>(),
      c: gr.bandColor,
      w: 4.5,
      bl: gr.radius,
      kind: 'grenade',
      knock: gr.knock,
      homing: 0,
      hitSlow: 0,
      isRgn: true,
      grenadeId: gr.id,
      grenadeFx: gr.fx,
      trail: [],
    });
    sound.playShoot(this.P.tier, this.P.shotCount || 0);
    if (this.inRoom) {
      net.sendPvpShot({
        x: startX,
        y: startY,
        z: startZ,
        vx,
        vy,
        vz,
        c: gr.bandColor,
        w: 4.5,
        kind: 'grenade',
        expl: 1,
      });
    }
    if (this.grenadeCount <= 0) {
      this.activeSlot = 'gun';
      this.weaponAnim.activeSlot = 'gun';
    }
  }

  private detonateRgnGrenade(b: BulletEntity): void {
    const gr = getGrenadeById(b.grenadeId);
    const blastR = b.bl || gr.radius;
    const baseDmg = b.d || gr.dmg;
    const fxStyle = b.grenadeFx || gr.fx;
    const bz = Math.max(0, b.z ?? 8);

    // Enemies: full distance-falloff damage (60,000 base at center -> 15% at edge)
    for (const o of this.E) {
      if (o.hp <= 0) continue;
      const d2 = Math.hypot(o.x - b.x, o.y - b.y);
      const dz = Math.abs((o.z || 0) - bz) * 0.65;
      const dist = Math.hypot(d2, dz);
      if (dist <= blastR + o.r) {
        const dmg = calcGrenadeDamage(baseDmg, Math.max(0, dist - o.r * 0.5), blastR);
        const odx = o.x - b.x;
        const ody = o.y - b.y;
        const od = Math.hypot(odx, ody) || 1;
        o.hp -= dmg;
        o.f = 0.1;
        if (b.aiOwner) {
          this.enemyLastAi.set(o, b.aiOwner);
          this.enemyLastWeapon.delete(o);
        } else {
          this.enemyLastAi.delete(o);
          this.enemyLastWeapon.set(o, { slot: 'grenade', gunId: 0, weaponId: gr.id });
        }
        o.lastHitVx = (odx / od) * (b.knock || gr.knock);
        o.lastHitVy = (ody / od) * (b.knock || gr.knock);
        o.lastHitPow = fxStyle === 'redwave' ? 3.5 : fxStyle === 'shockwave' ? 3.0 : 2.5;
        this.DN.push({ x: o.x, y: o.y - o.r, v: dmg, t: 0.9, k: 1 });
        if (!b.aiOwner) this.triggerHitMarker(o.hp <= 0 ? 'kill' : 'crit');
      }
    }

    // PvP remote players & AI bots: full distance-falloff damage (60,000 base)
    if (this.pvpMode && !b.aiOwner) {
      for (const s of this.remoteSmooth.values()) {
        if (!s.alive || s.invuln > 0) continue;
        if (!this.areHostileInPvp('me', s.peer)) continue;
        const dist = Math.hypot(s.x - b.x, s.y - b.y);
        if (dist <= blastR + 16) {
          const dmg = calcGrenadeDamage(baseDmg, Math.max(0, dist - 8), blastR);
          const odx = s.x - b.x;
          const ody = s.y - b.y;
          const od = Math.hypot(odx, ody) || 1;
          net.sendPvpHit({
            targetPeer: s.peer,
            dmg,
            gunId: 0,
            weaponSlot: 'grenade',
            weaponId: gr.id,
            weaponName: gr.n,
            crit: 1,
            kx: Math.round((odx / od) * (b.knock || gr.knock)),
            ky: Math.round((ody / od) * (b.knock || gr.knock)),
            expl: 1,
          });
          this.DN.push({ x: s.x, y: s.y - 16, v: dmg, t: 0.9, k: 1 });
          this.triggerHitMarker('crit');
        }
      }
      if (!this.inRoom || this.HOSTF) {
        const myNick = this.NICK || this.UD || '나';
        for (const bot of this.aiBots) {
          if (!bot.alive || bot.invulnT > 0) continue;
          if (!this.areHostileInPvp('me', bot.id)) continue;
          const dist = Math.hypot(bot.x - b.x, bot.y - b.y);
          if (dist <= blastR + 16) {
            const dmg = calcGrenadeDamage(baseDmg, Math.max(0, dist - 8), blastR);
            const odx = bot.x - b.x;
            const ody = bot.y - b.y;
            const od = Math.hypot(odx, ody) || 1;
            this.triggerHitMarker(bot.hp - dmg <= 0 ? 'kill' : 'crit');
            this.damageAiBotPvp(
              bot,
              dmg,
              1,
              Math.round((odx / od) * (b.knock || gr.knock)),
              Math.round((ody / od) * (b.knock || gr.knock)),
              1,
              'me',
              myNick,
              0,
              'grenade',
              gr.id,
              gr.n
            );
          }
        }
      }
    }

    this.spawnExplosion(b.x, b.y, blastR, fxStyle, bz);
    sound.playExplosion();
    // Friendly upward impulse if thrower is near blast (no self-oneshot from own RGN)
    if (!b.aiOwner) {
      this.applyExplosionKnockback(b.x, b.y, Math.min(180, blastR * 0.72), 'grenade');
    }
  }

  private triggerMeleeTrick(gripFlipOnly = false): void {
    if (!this.started || this.paused || this.over || this.activeSlot !== 'melee') return;
    if (this.weaponAnim.meleeSwingT > 0) return;
    this.weaponAnim.meleeId = this.EQ.m || 'm9';
    if (this.weaponAnim.meleeId === 'balisong') {
      if ((this.weaponAnim.meleeTrickT || 0) > 0.65) {
        this.weaponAnim.meleeGrip = getBalisongTrickResultGrip(
          this.weaponAnim.meleeGrip || 'normal',
          this.weaponAnim.meleeTrickKind || 0
        );
      }
      if (gripFlipOnly) {
        this.weaponAnim.meleeTrickKind = 4;
      } else {
        this.meleeTrickCycle = 0;
        this.weaponAnim.meleeTrickKind = 0;
      }
    }
    this.weaponAnim.meleeDrawT = 0;
    this.weaponAnim.meleeRecoverT = 0;
    this.weaponAnim.meleeTrickT = 0.001;
    this.meleeTrickStage = 0;
    this.meleeRecoverStage = 0;
    if (this.weaponAnim.meleeId === 'balisong') {
      sound.playBalisongStep('release');
    } else {
      sound.playMeleeSwing(false);
    }
  }

  private performMeleeSlash(): void {
    if (!this.started || this.paused || this.over || this.meleeCd > 0 || this.grenadeAiming || this.activeSlot === 'grenade') return;
    const mw = getMeleeById(this.EQ.m);
    this.meleeCd = Math.max(0.18, mw.cd);
    const nextCombo = ((this.weaponAnim.meleeCombo ?? -1) + 1) % 4;
    this.meleeSwingDur = Math.min(0.32, Math.max(0.18, mw.cd * 0.78));
    if (mw.id === 'balisong' && nextCombo === 2) {
      this.meleeSwingDur = Math.max(this.meleeSwingDur, 0.34);
    }
    this.weaponAnim.meleeId = mw.id;
    this.weaponAnim.meleeDrawT = 0;
    this.weaponAnim.meleeTrickT = 0;
    this.weaponAnim.meleeRecoverT = 0;
    this.meleeRecoverStage = 0;
    this.meleeSwingStage = 0;
    this.weaponAnim.meleeCombo = nextCombo;
    this.weaponAnim.meleeSwingT = 0.001;
    this.RC = 0.05;
    if (mw.id === 'balisong') {
      sound.playBalisongStep('release');
    }

    // Dash + downward floor melee swing -> silent ultra-fast directional burst
    const isFloorAim = !this.FPSA || (this.P.pitch || 0) < -0.12;
    if ((this.dashTimer > 0 || this.dashComboTimer > 0) && isFloorAim) {
      this.dashComboTimer = 0;
      this.dashTimer = 0;
      const lungeSpeed = 1850;
      const dirX = Math.cos(this.P.ang);
      const dirY = Math.sin(this.P.ang);
      this.extVx = dirX * lungeSpeed;
      this.extVy = dirY * lungeSpeed;
      this.PVZ = Math.max(this.PVZ, 95);
      for (let i = 0; i < 4; i++) {
        this.addSmoke(
          this.P.x - dirX * (6 + i * 5),
          this.P.y - dirY * (6 + i * 5),
          2 + i * 1.5,
          -dirX * (90 + i * 35) + (Math.random() - 0.5) * 40,
          -dirY * (90 + i * 35) + (Math.random() - 0.5) * 40,
          18 + Math.random() * 14,
          4.5,
          0.3,
          '#cbd5e1'
        );
      }
      if (this.dashGhosts.length < 18) {
        this.dashGhosts.push({ x: this.P.x, y: this.P.y, life: 0.28 });
      }
      sound.playDash();
    }

    sound.playMeleeSwing(mw.range >= 96 || mw.dmg >= 75);

    this.meleeSlashFx.push({
      x: this.P.x,
      y: this.P.y,
      a: this.P.ang,
      arc: mw.arc,
      range: mw.range,
      c: mw.c,
      t: 0.22,
      maxT: 0.22,
    });

    const dmgScale = 1 + (this.P.lv - 1) * 0.065;
    let hitAny = false;
    let hitCrit = false;

    for (const e of this.E) {
      if (e.hp <= 0) continue;
      const dx = e.x - this.P.x;
      const dy = e.y - this.P.y;
      const dist = Math.hypot(dx, dy);
      if (dist > mw.range + e.r) continue;
      const angToE = Math.atan2(dy, dx);
      const angDiff = Math.abs(Math.atan2(Math.sin(angToE - this.P.ang), Math.cos(angToE - this.P.ang)));
      if (angDiff > mw.arc * 0.56 && dist > this.P.r + e.r + 18) continue;

      const isCrit = Math.random() < this.P.cr + mw.crit;
      const dmg = mw.dmg * dmgScale * this.P.dm * this.TB * (isCrit ? Math.max(1.8, this.P.cm) : 1);
      e.hp -= dmg;
      e.f = 0.1;
      this.enemyLastAi.delete(e);
      this.enemyLastWeapon.set(e, { slot: 'melee', gunId: 0, weaponId: mw.id });
      e.lastHitVx = Math.cos(angToE) * 165;
      e.lastHitVy = Math.sin(angToE) * 165;
      e.lastHitPow = Math.max(1.1, mw.knock / 80);
      if (mw.knock > 0 && dist > 0.1) {
        const push = mw.knock * (e.boss ? 0.15 : 1) * 0.1;
        e.x = Math.max(e.r, Math.min(WORLD_W - e.r, e.x + (dx / dist) * push));
        e.y = Math.max(e.r, Math.min(WORLD_H - e.r, e.y + (dy / dist) * push));
      }
      if (mw.bleed > 0 || this.P.bn > 0) {
        e.bn = Math.max(e.bn || 0, 2.5);
      }
      this.DN.push({ x: e.x + (Math.random() - 0.5) * 10, y: e.y - e.r, v: dmg, t: 0.7, k: isCrit ? 1 : 0 });
      hitAny = true;
      if (isCrit) hitCrit = true;
    }

    if (this.pvpMode) {
      if (this.inRoom) {
        net.sendPvpMelee({
          x: this.P.x,
          y: this.P.y,
          a: this.P.ang,
          range: mw.range,
          arc: mw.arc,
          c: mw.c,
        });
      }
      const nowMs = Date.now();
      for (const s of this.remoteSmooth.values()) {
        if (!s.alive || s.invuln > 0 || nowMs - s.updatedAt > 5000) continue;
        if (!this.areHostileInPvp('me', s.peer)) continue;
        const dx = s.x - this.P.x;
        const dy = s.y - this.P.y;
        const dist = Math.hypot(dx, dy);
        if (dist > mw.range + 16) continue;
        const angToFoe = Math.atan2(dy, dx);
        const angDiff = Math.abs(Math.atan2(Math.sin(angToFoe - this.P.ang), Math.cos(angToFoe - this.P.ang)));
        if (angDiff > mw.arc * 0.58 && dist > this.P.r + 28) continue;

        const isCrit = Math.random() < this.P.cr + mw.crit;
        const dmg = mw.dmg * dmgScale * this.P.dm * (isCrit ? Math.max(1.8, this.P.cm) : 1);
        const kMag = Math.max(140, mw.knock * 1.4);
        net.sendPvpHit({
          targetPeer: s.peer,
          dmg: Math.round(dmg),
          gunId: 0,
          weaponSlot: 'melee',
          weaponId: mw.id,
          weaponName: mw.n,
          crit: isCrit ? 1 : 0,
          kx: Math.round(Math.cos(angToFoe) * kMag),
          ky: Math.round(Math.sin(angToFoe) * kMag),
          expl: 0,
        });
        this.DN.push({ x: s.x + (Math.random() - 0.5) * 10, y: s.y - 16, v: dmg, t: 0.7, k: isCrit ? 1 : 0 });
        hitAny = true;
        if (isCrit) hitCrit = true;
      }
      if (!this.inRoom || this.HOSTF) {
        const myNick = this.NICK || this.UD || '나';
        for (const bot of this.aiBots) {
          if (!bot.alive || bot.invulnT > 0) continue;
          if (!this.areHostileInPvp('me', bot.id)) continue;
          const dx = bot.x - this.P.x;
          const dy = bot.y - this.P.y;
          const dist = Math.hypot(dx, dy);
          if (dist > mw.range + 16) continue;
          const angToFoe = Math.atan2(dy, dx);
          const angDiff = Math.abs(Math.atan2(Math.sin(angToFoe - this.P.ang), Math.cos(angToFoe - this.P.ang)));
          if (angDiff > mw.arc * 0.58 && dist > this.P.r + 28) continue;

          const isCrit = Math.random() < this.P.cr + mw.crit;
          const dmg = mw.dmg * dmgScale * this.P.dm * (isCrit ? Math.max(1.8, this.P.cm) : 1);
          const kMag = Math.max(140, mw.knock * 1.4);
          this.damageAiBotPvp(
            bot,
            dmg,
            isCrit ? 1 : 0,
            Math.round(Math.cos(angToFoe) * kMag),
            Math.round(Math.sin(angToFoe) * kMag),
            0,
            'me',
            myNick,
            0,
            'melee',
            mw.id,
            mw.n
          );
          hitAny = true;
          if (isCrit) hitCrit = true;
        }
      }
    }

    if (hitAny) {
      this.triggerHitMarker(hitCrit ? 'crit' : 'hit');
      sound.playMeleeHit(hitCrit);
      if (hitCrit && !this.TUT) {
        this.recordMissionProgress('crit_hit', 1);
      }
    }
  }

  private addSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    life: number,
    c: string
  ): void {
    const maxSm = Math.max(28, Math.round(140 * this.perf.getEffectScale()));
    while (this.SM.length >= maxSm) this.SM.shift();
    this.SM.push({ x, y, z, vx, vy, vz, r, life, maxLife: life, c });
  }

  private spawnSplitProjectiles(b: BulletEntity, children: BulletEntity[]): void {
    const count = Math.min(8, Math.max(0, Math.round(b.projSplitCount || 0)));
    if (count <= 0) return;
    b.projSplitCount = 0;
    const baseSpd = Math.max(260, Math.hypot(b.vx, b.vy) * 0.85);
    const baseAng = Math.atan2(b.vy, b.vx);
    const childTraits = b.projTraits
      ? b.projTraits.filter((tr) => tr !== 'split' && tr !== 'bounce' && tr !== 'boomerang')
      : undefined;
    for (let i = 0; i < count; i++) {
      const a = baseAng + (i / count) * Math.PI * 2;
      children.push({
        x: b.x + Math.cos(a) * 6,
        y: b.y + Math.sin(a) * 6,
        z: Math.max(4, b.z ?? 12),
        vx: Math.cos(a) * baseSpd,
        vy: Math.sin(a) * baseSpd,
        vz: Math.max(20, (b.vz ?? 0) * 0.4 + 30),
        pitch: 0,
        d: Math.max(1, b.d * 0.55),
        k: 0,
        p: 0,
        l: 0.55,
        h: new Set(b.h),
        c: b.c,
        w: Math.max(1.8, b.w * 0.72),
        bl: 0,
        kind: b.kind,
        knock: Math.round((b.knock || 0) * 0.5),
        homing: b.homing ? Math.max(1.5, b.homing * 0.75) : 0,
        hitSlow: b.hitSlow || 0,
        trail: [],
        aiOwner: b.aiOwner,
        gunId: b.gunId,
        projShape: b.projShape,
        projParts: b.projParts,
        projColor: b.projColor,
        projScale: Math.max(0.45, (b.projScale ?? 1) * 0.65),
        projSpin: b.projSpin,
        projTrail: b.projTrail,
        projTraits: childTraits && childTraits.length > 0 ? childTraits : undefined,
        projBounces: 0,
        projSplitCount: 0,
        projChainCount: 0,
        projAge: 0,
        projInitLife: 0.55,
      });
    }
  }

  private spawnExplosion(x: number, y: number, r: number, fx: 'normal' | 'shockwave' | 'redwave' = 'normal', z = 10): void {
    const eff = this.perf.getEffectScale();
    const maxF = Math.max(5, Math.round(16 * eff));
    while (this.F.length >= maxF) this.F.shift();
    const dur = fx === 'redwave' ? 0.85 : fx === 'shockwave' ? 0.72 : 0.45;
    this.F.push({ x, y, z, r, t: dur, maxT: dur, seed: Math.random() * 100, fx });
    if (fx === 'normal') {
      const smokeCnt = Math.max(2, Math.round(5 * eff));
      for (let i = 0; i < smokeCnt; i++) {
        const a = Math.random() * 6.2832;
        const sp = 14 + Math.random() * 32;
        this.addSmoke(
          x + Math.cos(a) * r * 0.14,
          y + Math.sin(a) * r * 0.14,
          6 + Math.random() * 6,
          Math.cos(a) * sp,
          Math.sin(a) * sp,
          24 + Math.random() * 22,
          r * (0.14 + Math.random() * 0.1),
          0.55 + Math.random() * 0.3,
          i < 2 ? '#5a4d46' : '#32353d'
        );
      }
    }
  }

  private applyExplosionKnockback(ex: number, ey: number, blastR: number, kind?: BulletKind): void {
    const dx = this.P.x - ex;
    const dy = this.P.y - ey;
    const dist = Math.hypot(dx, dy);
    const maxR = Math.max(125, blastR * 1.8);
    if (dist > maxR || this.PZ > 220) return;

    const falloff = Math.max(0.35, 1 - (dist / maxR) * 0.65);
    const kindMult = kind === 'rocket' || kind === 'missile' ? 1.24 : kind === 'grenade' ? 1.08 : 0.96;
    const power = kindMult * (0.85 + Math.min(0.85, blastR / 100)) * falloff;

    const prevExtMag = Math.hypot(this.extVx, this.extVy);
    // Primary strong upward launch so explosive floor shots send the player high into the air
    const vBoost = Math.min(860, 620 * power);
    this.PVZ = Math.min(900, Math.max(this.PVZ + vBoost * 0.35, vBoost));

    // Mild outward horizontal drift scaled by impact angle/offset from under the player
    if (dist > 10) {
      const angleOut = Math.min(1, dist / (maxR * 0.65));
      const hPush = 270 * power * angleOut;
      this.extVx += (dx / dist) * hPush;
      this.extVy += (dy / dist) * hPush;
    } else {
      this.extVx -= Math.cos(this.P.ang) * 45 * power;
      this.extVy -= Math.sin(this.P.ang) * 45 * power;
    }
    const maxExtAllowed = Math.max(950, prevExtMag);
    const extMag = Math.hypot(this.extVx, this.extVy);
    if (extMag > maxExtAllowed) {
      this.extVx = (this.extVx / extMag) * maxExtAllowed;
      this.extVy = (this.extVy / extMag) * maxExtAllowed;
    }
    this.jumpCount = Math.min(this.jumpCount, 1);
  }

  private spawnShell(ang: number): void {
    const g = G[this.P.tier] || G[0];
    if (g.mech === 'rocket' || g.mech === 'muzzle') return;
    const maxSh = Math.max(14, Math.round(60 * this.perf.getEffectScale()));
    while (this.SH.length >= maxSh) this.SH.shift();
    // Eject to the right of the gun barrel
    const rightAng = ang + Math.PI / 2;
    const spd = 65 + Math.random() * 55;
    this.SH.push({
      x: this.P.x + Math.cos(ang) * 10,
      y: this.P.y + Math.sin(ang) * 10,
      z: 10 + this.PZ,
      vx: Math.cos(rightAng) * spd + (Math.random() - 0.5) * 20,
      vy: Math.sin(rightAng) * spd + (Math.random() - 0.5) * 20,
      vz: 85 + Math.random() * 45,
      rot: Math.random() * 6.28,
      vr: (Math.random() - 0.5) * 18,
      life: 0.75,
      c: g.cat === '중화기' ? '#e5b84b' : '#d4af37',
    });
  }

  lockMouse(force = false): void {
    if (!force && !(this.started && !this.paused && !this.over && this.FPSM && this.V3 && this.V3OK)) return;
    if (!force && (this.isTouchRecent() || !detectDesktopPointer())) return;
    if (document.pointerLockElement === this.canvas) return;
    this.NOLOCK = false;
    this.MOUSE = true;
    try {
      this.canvas.tabIndex = -1;
      this.canvas.focus?.({ preventScroll: true });
    } catch {
      // ignore
    }
    try {
      const r = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (r && typeof r.catch === 'function') {
        r.catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  private step(dt: number): void {
    this.t += dt;
    this.smoothRemoteStates(dt);
    this.FPSA = !!(this.started && this.V3 && this.V3OK && this.FPSM);
    this.RC = Math.max(0, this.RC - dt * 0.72);
    this.shake2d = Math.max(0, this.shake2d - dt * 28);
    if (this.recoilRecoverPitch > 0.0001 && this.P) {
      const recStep = this.recoilRecoverPitch * Math.min(1, dt * 7.5);
      this.P.pitch = Math.max(-1.15, Math.min(1.15, (this.P.pitch || 0) - recStep));
      this.recoilRecoverPitch -= recStep;
    } else {
      this.recoilRecoverPitch = 0;
    }
    this.HURT = Math.max(0, this.HURT - dt);
    this.hitMarkerT = Math.max(0, this.hitMarkerT - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.dashComboTimer = Math.max(0, this.dashComboTimer - dt);
    this.meleeCd = Math.max(0, this.meleeCd - dt);
    this.grenadeCd = Math.max(0, this.grenadeCd - dt);
    if (this.grenadeThrowT > 0) {
      this.grenadeThrowT += dt * 4.2;
      if (this.grenadeThrowT >= 1) this.grenadeThrowT = 0;
    }

    for (const [id, info] of this.aiDeathOrigins.entries()) {
      info.t += dt;
      if (info.t > 8) this.aiDeathOrigins.delete(id);
    }

    if (this.aiBots.length > 0 && !this.TUT) {
      this.stepAmbientAiChat(dt);
    }

    if (this.pvpMode) {
      this.pvpInvulnT = Math.max(0, this.pvpInvulnT - dt);
      if (this.pvpRespawnT > 0) {
        this.grenadeAiming = false;
        this.weaponAnim.grenadeAiming = false;
        this.pvpRespawnT -= dt;
        this.deathCamElapsed += dt;
        if (
          !this.deathCamManual &&
          this.deathCamMode === 'self' &&
          this.deathCamElapsed >= 1.25 &&
          this.getSpectateCandidates().length > 1
        ) {
          this.deathCamMode = 'target';
        }
        this.actualVx = 0;
        this.actualVy = 0;
        this.stepAiBots(dt);
        this.stepAiPvpBullets(dt);
        this.netTick(dt);
        this.stepDebrisAndSmoke(dt);
        for (const f of this.F) f.t -= dt;
        this.F = this.F.filter((f) => f.t > 0);
        for (const d of this.DN) {
          d.y -= 32 * dt;
          d.t -= dt;
        }
        this.DN = this.DN.filter((d) => d.t > 0);
        if (this.banner > 0) this.banner -= dt;
        if (this.killFeed.length > 0) {
          for (const k of this.killFeed) k.t -= dt;
          this.killFeed = this.killFeed.filter((k) => k.t > 0);
        }
        if (this.pvpRespawnT <= 0) {
          this.pvpRespawnT = 0;
          this.deathCamElapsed = 0;
          this.deathCamMode = 'self';
          this.deathCamManual = false;
          this.spectateSwitchRect = null;
          const sp = this.pickPvpSpawn(this.isTeamMode() ? this.getMyTeam() : undefined);
          this.P.x = sp.x;
          this.P.y = sp.y;
          this.prevPosX = sp.x;
          this.prevPosY = sp.y;
          this.PZ = getMapFloorHeight(this.stg, sp.x, sp.y, 0, this.P.r);
          this.PVZ = 0;
          this.extVx = 0;
          this.extVy = 0;
          this.P.hp = this.P.mx;
          this.pvpInvulnT = 1.8;
          this.grenadeCount = getGrenadeById(this.EQ.g).count;
          this.weaponAnim.grenadeCount = this.grenadeCount;
          this.syncGunAmmo(this.P.tier);
          this.sendPvpMoveNow();
        }
        return;
      }
    }

    this.P.hp = Math.min(this.P.mx, this.P.hp + this.P.rg * dt);
    this.stepAutonomousFfaDiplomacy(dt);
    this.stepAiBots(dt);
    this.stepAiPvpBullets(dt);
    this.netTick(dt);

    // Dash trail ghosts & slash FX decay
    for (const dg of this.dashGhosts) dg.life -= dt;
    this.dashGhosts = this.dashGhosts.filter((dg) => dg.life > 0);
    for (const ms of this.meleeSlashFx) ms.t -= dt;
    this.meleeSlashFx = this.meleeSlashFx.filter((ms) => ms.t > 0);

    // Smooth ADS transition
    this.adsAmt += ((this.ADS ? 1 : 0) - this.adsAmt) * Math.min(1, dt * 14);

    // Survival Mode reload progression
    if (!this.survivalMode) {
      if (this.reloadTimer > 0) {
        this.reloadTimer = 0;
        this.reloadStage = 0;
        this.weaponAnim.reloading = false;
        this.weaponAnim.reloadT = 0;
      }
    } else if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      const dur = Math.max(0.2, this.reloadDur);
      const u = Math.max(0, Math.min(1, 1 - this.reloadTimer / dur));
      const rMode = getReloadMode(G[this.P.tier] || G[0]);
      this.weaponAnim.reloading = true;
      this.weaponAnim.reloadT = u;
      if (rMode === 'break') {
        if (this.reloadStage === 0 && u >= 0.06) {
          this.reloadStage = 1;
          sound.playReload('break_open', this.P.tier);
        }
        if (this.reloadStage === 1 && u >= 0.18) {
          this.reloadStage = 2;
          sound.playReload('eject', this.P.tier);
        }
        if (this.reloadStage === 2 && u >= 0.54) {
          this.reloadStage = 3;
          sound.playReload('shell', this.P.tier);
        }
        if (this.reloadStage === 3 && u >= 0.76) {
          this.reloadStage = 4;
          sound.playReload('break_close', this.P.tier);
        }
      } else if (rMode === 'revolver' || rMode === 'saa') {
        if (this.reloadStage === 0 && u >= 0.08) {
          this.reloadStage = 1;
          sound.playReload('cyl_open', this.P.tier);
        }
        if (this.reloadStage === 1 && u >= 0.22) {
          this.reloadStage = 2;
          sound.playReload('eject', this.P.tier);
        }
        if (this.reloadStage === 2 && u >= 0.56) {
          this.reloadStage = 3;
          sound.playReload('shell', this.P.tier);
        }
        if (this.reloadStage === 3 && u >= 0.76) {
          this.reloadStage = 4;
          sound.playReload('cyl_close', this.P.tier);
        }
      } else if (rMode === 'muzzle') {
        if (this.reloadStage === 0 && u >= 0.14) {
          this.reloadStage = 1;
          sound.playReload('magout', this.P.tier);
        }
        if (this.reloadStage === 1 && u >= 0.54) {
          this.reloadStage = 2;
          sound.playReload('shell', this.P.tier);
        }
        if (this.reloadStage === 2 && u >= 0.82) {
          this.reloadStage = 3;
          sound.playReload('rack', this.P.tier);
        }
      } else if (rMode === 'rocket') {
        if (this.reloadStage === 0 && u >= 0.1) {
          this.reloadStage = 1;
          sound.playReload('break_open', this.P.tier);
        }
        if (this.reloadStage === 1 && u >= 0.6) {
          this.reloadStage = 2;
          sound.playReload('magin', this.P.tier);
        }
        if (this.reloadStage === 2 && u >= 0.82) {
          this.reloadStage = 3;
          sound.playReload('rack', this.P.tier);
        }
      } else {
        if (this.reloadStage === 0 && u >= 0.14) {
          this.reloadStage = 1;
          sound.playReload('magout', this.P.tier);
        }
        if (this.reloadStage === 1 && u >= 0.72) {
          this.reloadStage = 2;
          sound.playReload('magin', this.P.tier);
        }
        if (this.reloadStage === 2 && u >= 0.81) {
          this.reloadStage = 3;
          sound.playReload('rack', this.P.tier);
        }
      }
      if (this.reloadTimer <= 0) {
        const spec = this.getEffectiveMagSpec(G[this.P.tier] || G[0]);
        this.P.maxAmmo = spec.mag;
        this.P.ammo = spec.mag;
        this.reloadTimer = 0;
        this.reloadStage = 0;
        this.weaponAnim.reloading = false;
        this.weaponAnim.reloadT = 0;
      }
    } else {
      this.weaponAnim.reloading = false;
      this.weaponAnim.reloadT = 0;
    }

    // Weapon mechanism, melee swing & bolt-action animation state update
    {
      const gCur = G[this.P.tier] || G[0];
      const wa = this.weaponAnim;
      wa.shotT += dt;
      wa.actionType = gCur.mech;
      wa.meleeId = this.EQ.m || 'm9';
      wa.gunSkin = this.getGunSkin(this.P.tier);
      wa.meleeSkin = this.getMeleeSkin(wa.meleeId);
      if (this.activeSlot !== 'grenade' || this.grenadeCount <= 0) {
        this.grenadeAiming = false;
      }
      wa.activeSlot = this.activeSlot;
      wa.grenadeId = this.EQ.g || 'rgn';
      wa.grenadeCount = this.grenadeCount;
      wa.grenadeThrowT = this.grenadeThrowT;
      wa.grenadeAiming = this.grenadeAiming;
      if (wa.meleeSwingT > 0) {
        wa.meleeSwingT += dt / Math.max(0.14, this.meleeSwingDur);
        if (wa.meleeId === 'balisong' && ((wa.meleeCombo || 0) % 4) === 2) {
          if (this.meleeSwingStage < 1 && wa.meleeSwingT >= 0.18) {
            this.meleeSwingStage = 1;
            sound.playBalisongStep('throw');
          }
          if (this.meleeSwingStage < 2 && wa.meleeSwingT >= 0.78) {
            this.meleeSwingStage = 2;
            sound.playBalisongStep('catch');
          }
        }
        if (wa.meleeSwingT >= 1) {
          wa.meleeSwingT = 0;
          this.meleeSwingStage = 0;
          wa.meleeRecoverT = 0.001;
          this.meleeRecoverStage = 0;
        }
      }
      if ((wa.meleeRecoverT || 0) > 0) {
        const recDur = wa.meleeId === 'balisong' ? 0.52 : 0.24;
        wa.meleeRecoverT = (wa.meleeRecoverT || 0) + dt / recDur;
        if (wa.meleeId === 'balisong') {
          if (this.meleeRecoverStage < 1 && (wa.meleeRecoverT || 0) >= 0.14) {
            this.meleeRecoverStage = 1;
            sound.playBalisongStep('fan');
          }
          if (this.meleeRecoverStage < 2 && (wa.meleeRecoverT || 0) >= 0.58) {
            this.meleeRecoverStage = 2;
            sound.playBalisongStep('lock');
          }
        }
        if ((wa.meleeRecoverT || 0) >= 1) {
          wa.meleeRecoverT = 0;
          this.meleeRecoverStage = 0;
        }
      }
      if ((wa.meleeDrawT || 0) > 0) {
        const drawDur = wa.meleeId === 'balisong' ? 0.66 : 0.24;
        wa.meleeDrawT = (wa.meleeDrawT || 0) + dt / drawDur;
        if (wa.meleeId === 'balisong') {
          if (this.meleeDrawStage < 1 && (wa.meleeDrawT || 0) >= 0.24) {
            this.meleeDrawStage = 1;
            sound.playBalisongStep('fan');
          }
          if (this.meleeDrawStage < 2 && (wa.meleeDrawT || 0) >= 0.64) {
            this.meleeDrawStage = 2;
            sound.playBalisongStep('lock');
          }
        }
        if ((wa.meleeDrawT || 0) >= 1) {
          wa.meleeDrawT = 0;
          this.meleeDrawStage = 0;
        }
      }
      if ((wa.meleeTrickT || 0) > 0) {
        const tk = wa.meleeTrickKind || 0;
        const trickDur = wa.meleeId !== 'balisong' ? 0.55 : tk === 4 ? 0.42 : 6.2;
        wa.meleeTrickT = (wa.meleeTrickT || 0) + dt / trickDur;
        if (wa.meleeId === 'balisong') {
          const tt = wa.meleeTrickT || 0;
          if (tk === 4) {
            if (this.meleeTrickStage < 1 && tt >= 0.24) {
              this.meleeTrickStage = 1;
              sound.playBalisongStep('fan');
            }
            if (this.meleeTrickStage < 2 && tt >= 0.72) {
              this.meleeTrickStage = 2;
              sound.playBalisongStep('lock');
            }
          } else {
            if (this.meleeTrickStage < 1 && tt >= 0.08) {
              this.meleeTrickStage = 1;
              sound.playBalisongStep('fan');
            }
            if (this.meleeTrickStage < 2 && tt >= 0.22) {
              this.meleeTrickStage = 2;
              sound.playBalisongStep('trick');
            }
            if (this.meleeTrickStage < 3 && tt >= 0.38) {
              this.meleeTrickStage = 3;
              sound.playBalisongStep('fan');
            }
            if (this.meleeTrickStage < 4 && tt >= 0.54) {
              this.meleeTrickStage = 4;
              sound.playBalisongStep('trick');
            }
            if (this.meleeTrickStage < 5 && tt >= 0.7) {
              this.meleeTrickStage = 5;
              sound.playBalisongStep('fan');
            }
            if (this.meleeTrickStage < 6 && tt >= 0.84) {
              this.meleeTrickStage = 6;
              sound.playBalisongStep('catch');
            }
            if (this.meleeTrickStage < 7 && tt >= 0.94) {
              this.meleeTrickStage = 7;
              sound.playBalisongStep('lock');
            }
          }
        }
        if ((wa.meleeTrickT || 0) >= 1) {
          if (wa.meleeId === 'balisong') {
            wa.meleeGrip = getBalisongTrickResultGrip(wa.meleeGrip || 'normal', wa.meleeTrickKind || 0);
          }
          wa.meleeTrickT = 0;
          this.meleeTrickStage = 0;
        }
      }
      const recoilDecay =
        gCur.mech === 'bolt' || gCur.mech === 'rocket' || gCur.cat === '산탄총'
          ? 3.3
          : gCur.cat === '리볼버' || gCur.cat === '저격소총' || gCur.cat === '반자동저격소총'
          ? 4.2
          : 6.0;
      wa.recoil = Math.max(0, wa.recoil - dt * recoilDecay);
      wa.hammerBack = wa.shotT < 0.08 ? Math.max(0, 1 - wa.shotT / 0.08) : 0;

      if (gCur.gatling) {
        wa.barrelSpin = (wa.barrelSpin + this.gatlingVel * dt) % (Math.PI * 2);
        this.gatlingVel = Math.max(0, this.gatlingVel - dt * 14);
      } else {
        wa.barrelSpin = 0;
        this.gatlingVel = 0;
      }

      if (gCur.mech === 'revolver') {
        wa.cylSpin += (this.targetCylSpin - wa.cylSpin) * Math.min(1, dt * 24);
      } else {
        wa.cylSpin = 0;
        this.targetCylSpin = 0;
      }

      if (gCur.mech === 'bolt') {
        const animDur = Math.min(0.86, Math.max(0.46, wa.cycleDur * 0.92));
        if (wa.shotT < animDur) {
          const u = wa.shotT / animDur;
          if (u < 0.14) wa.handReach = 0;
          else if (u < 0.26) wa.handReach = (u - 0.14) / 0.12;
          else if (u < 0.78) wa.handReach = 1;
          else if (u < 0.95) wa.handReach = 1 - (u - 0.78) / 0.17;
          else wa.handReach = 0;

          if (u < 0.2) wa.boltLift = 0;
          else if (u < 0.32) wa.boltLift = (u - 0.2) / 0.12;
          else if (u < 0.68) wa.boltLift = 1;
          else if (u < 0.8) wa.boltLift = 1 - (u - 0.68) / 0.12;
          else wa.boltLift = 0;

          if (u < 0.31) wa.boltBack = 0;
          else if (u < 0.5) wa.boltBack = (u - 0.31) / 0.19;
          else if (u < 0.69) wa.boltBack = 1 - (u - 0.5) / 0.19;
          else wa.boltBack = 0;

          if (this.boltStage === 0 && u >= 0.2) {
            this.boltStage = 1;
            sound.playBoltAction('lift', this.P.tier);
          }
          if (this.boltStage === 1 && u >= 0.42) {
            this.boltStage = 2;
            sound.playBoltAction('pull', this.P.tier);
            this.spawnShell(this.pendingShellAng ?? this.P.ang);
            this.pendingShellAng = null;
          }
          if (this.boltStage === 2 && u >= 0.55) {
            this.boltStage = 3;
            sound.playBoltAction('push', this.P.tier);
          }
          if (this.boltStage === 3 && u >= 0.72) {
            this.boltStage = 4;
            sound.playBoltAction('lock', this.P.tier);
          }
        } else {
          if (this.boltStage < 2 && this.pendingShellAng !== null) {
            this.spawnShell(this.pendingShellAng);
            this.pendingShellAng = null;
          }
          this.boltStage = 4;
          wa.handReach = 0;
          wa.boltLift = 0;
          wa.boltBack = 0;
        }
      } else if (gCur.mech === 'open') {
        wa.handReach = 0;
        wa.boltLift = 0;
        if (wa.shotT < 0.03) {
          wa.boltBack = Math.max(0, 0.78 * (1 - wa.shotT / 0.03));
        } else if (wa.shotT < 0.095) {
          wa.boltBack = ((wa.shotT - 0.03) / 0.065) * 0.94;
        } else {
          wa.boltBack += (0.78 - wa.boltBack) * Math.min(1, dt * 16);
        }
      } else {
        wa.handReach = 0;
        wa.boltLift = 0;
        if (wa.shotT < 0.024) {
          wa.boltBack = wa.shotT / 0.024;
        } else if (wa.shotT < 0.115) {
          wa.boltBack = Math.max(0, 1 - (wa.shotT - 0.024) / 0.091);
        } else {
          wa.boltBack = 0;
        }
      }
    }

    // Structure-aware Jump & Vertical physics runs right after horizontal move below

    // Fallback unlocked mouse free-look (yaw + pitch) in FPS mode
    if (this.FPSA && this.MOUSE && this.NOLOCK && document.pointerLockElement !== this.canvas) {
      const lookScale = 1 - 0.45 * this.adsAmt;
      const kx = (this.MX - this.W / 2) / (this.W / 2);
      if (Math.abs(kx) > 0.12) {
        this.P.ang += Math.sign(kx) * ((Math.abs(kx) - 0.12) / 0.88) * 3.1 * lookScale * dt;
      }
      const ky = (this.MY - this.H / 2) / (this.H / 2);
      if (Math.abs(ky) > 0.14) {
        this.P.pitch = Math.max(
          -1.15,
          Math.min(1.15, (this.P.pitch || 0) - Math.sign(ky) * ((Math.abs(ky) - 0.14) / 0.86) * 2.0 * lookScale * dt)
        );
      }
    }

    if (this.TUT) this.tutTick(dt);
    else if (this.t >= 900 && !this.over && !this.pvpMode) {
      this.win('time');
      return;
    }

    // Move using e.code so CapsLock & Korean IME never break WASD
    let vx = 0;
    let vy = 0;
    if (this.js && !this.MOUSE) {
      const dx = this.js.x - this.js.sx;
      const dy = this.js.y - this.js.sy;
      const l = Math.hypot(dx, dy);
      if (l > 4) {
        const m = Math.min(l, 60) / 60;
        vx = (dx / l) * m;
        vy = (dy / l) * m;
      }
    }
    if (this.FPSA) {
      const keyRot = 2.4 * (1 - 0.4 * this.adsAmt);
      if (this.K.ArrowLeft) this.P.ang -= keyRot * dt;
      if (this.K.ArrowRight) this.P.ang += keyRot * dt;
    }
    vx += (this.K.KeyD || (!this.FPSA && this.K.ArrowRight) ? 1 : 0) - (this.K.KeyA || (!this.FPSA && this.K.ArrowLeft) ? 1 : 0);
    vy += (this.K.KeyS || this.K.ArrowDown ? 1 : 0) - (this.K.KeyW || this.K.ArrowUp ? 1 : 0);
    const ml = Math.hypot(vx, vy);
    if (ml > 1) {
      vx /= ml;
      vy /= ml;
    }
    const movingInput = ml > 0.05;
    const isShootingNow = this.FIRE || (this.P?.fr || 0) > 0 || this.burstRemaining > 0 || this.reloadTimer > 0;
    this.isSprinting = movingInput && Boolean(this.K['ShiftLeft'] || this.K['ShiftRight'] || this.sprintToggle) && !this.ADS && !isShootingNow;
    this.sprintAmt += ((this.isSprinting ? 1 : 0) - this.sprintAmt) * Math.min(1, dt * 10);

    if (this.FPSA) {
      const fw = -vy;
      const sd = vx;
      vx = Math.cos(this.P.ang) * fw - Math.sin(this.P.ang) * sd;
      vy = Math.sin(this.P.ang) * fw + Math.cos(this.P.ang) * sd;
    }
    const bhopSpeedBonus = this.bhopChain > 0 && movingInput ? Math.min(0.55, this.bhopChain * 0.085) : 0;
    const speedMult = 1 + 0.56 * this.sprintAmt - 0.28 * this.adsAmt + bhopSpeedBonus;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.P.x = Math.max(this.P.r, Math.min(WORLD_W - this.P.r, this.P.x + this.dashVx * dt));
      this.P.y = Math.max(this.P.r, Math.min(WORLD_H - this.P.r, this.P.y + this.dashVy * dt));
      if (this.dashGhosts.length < 14) {
        this.dashGhosts.push({ x: this.P.x, y: this.P.y, life: 0.22 });
      }
    } else {
      this.P.x = Math.max(this.P.r, Math.min(WORLD_W - this.P.r, this.P.x + vx * this.P.sp * speedMult * dt));
      this.P.y = Math.max(this.P.r, Math.min(WORLD_H - this.P.r, this.P.y + vy * this.P.sp * speedMult * dt));
    }

    if (Math.abs(this.extVx) > 0.5 || Math.abs(this.extVy) > 0.5) {
      this.P.x = Math.max(this.P.r, Math.min(WORLD_W - this.P.r, this.P.x + this.extVx * dt));
      this.P.y = Math.max(this.P.r, Math.min(WORLD_H - this.P.r, this.P.y + this.extVy * dt));
      const extSpd = Math.hypot(this.extVx, this.extVy);
      if (extSpd > 380 && this.dashGhosts.length < 18) {
        this.dashGhosts.push({ x: this.P.x, y: this.P.y, life: 0.2 });
      }
      const extDrag = this.PZ > 2 ? Math.exp(-1.45 * dt) : Math.exp(-7.2 * dt);
      this.extVx *= extDrag;
      this.extVy *= extDrag;
    } else {
      this.extVx = 0;
      this.extVy = 0;
    }

    const pCol = resolveCircleMapStructures(this.stg, this.P.x, this.P.y, this.PZ, this.P.r, 11, 28);
    this.P.x = Math.max(this.P.r, Math.min(WORLD_W - this.P.r, pCol.x));
    this.P.y = Math.max(this.P.r, Math.min(WORLD_H - this.P.r, pCol.z));

    // Jump, Bunny-Hop, Jump Pads, Ramp Climbing & Bridge Ceiling Physics
    this.jumpBufferT = Math.max(0, this.jumpBufferT - dt);
    this.jumpPadCd = Math.max(0, this.jumpPadCd - dt);
    const holdingJump = Boolean(this.K.Space || this.jumpTouchId !== -1);
    const floorH = getMapFloorHeight(this.stg, this.P.x, this.P.y, this.PZ, this.P.r * 0.85, 11);
    let justLanded = false;
    if (this.PZ > floorH + 0.5 || this.PVZ > 0) {
      const prevZ = this.PZ;
      this.PVZ -= 950 * (this.passiveGravMult || 1) * dt;
      let nextZ = prevZ + this.PVZ * dt;
      if (this.PVZ > 0) {
        const boxes = getStageStructures(this.stg).boxes;
        for (const b of boxes) {
          if (
            b.h0 > prevZ + 24 &&
            nextZ + 28 > b.h0 &&
            this.P.x + this.P.r * 0.7 >= b.x0 &&
            this.P.x - this.P.r * 0.7 <= b.x1 &&
            this.P.y + this.P.r * 0.7 >= b.z0 &&
            this.P.y - this.P.r * 0.7 <= b.z1
          ) {
            nextZ = Math.min(nextZ, b.h0 - 28);
            this.PVZ = 0;
          }
        }
      }
      this.PZ = nextZ;
      const landH = getMapFloorHeight(this.stg, this.P.x, this.P.y, this.PZ, this.P.r * 0.85, 11);
      if (this.PZ <= landH && this.PVZ <= 0) {
        this.PZ = landH;
        this.PVZ = 0;
        this.jumpCount = 0;
        justLanded = true;
      }
    } else {
      this.PZ = floorH;
      this.PVZ = 0;
      this.jumpCount = 0;
    }

    // Yellow Jump Pad high-launch check
    if (this.jumpPadCd <= 0) {
      const pad = findTriggeredJumpPad(this.stg, this.P.x, this.P.y, this.PZ, this.P.r);
      if (pad) {
        this.PVZ = Math.max(this.PVZ, pad.power);
        this.PZ = Math.max(this.PZ, pad.y + 4);
        this.jumpCount = 1;
        this.jumpPadCd = 0.35;
        this.jumpBufferT = 0;
        this.RC = Math.max(this.RC, 0.08);
        for (let k = 0; k < 6; k++) {
          const pa = (k / 6) * Math.PI * 2;
          this.addSmoke(
            pad.x + Math.cos(pa) * 14,
            pad.z + Math.sin(pa) * 14,
            pad.y + 6,
            Math.cos(pa) * 58,
            Math.sin(pa) * 58,
            95 + Math.random() * 55,
            5.5,
            0.42,
            '#fde047'
          );
        }
        sound.playJumpPad();
      }
    }

    // Continuous Bunny-Hop (hold Space/Jump or press slightly before landing)
    if (this.jumpCount === 0) {
      if (justLanded) this.bhopGraceT = 0.22;
      else if (this.bhopGraceT > 0) this.bhopGraceT = Math.max(0, this.bhopGraceT - dt);

      if (holdingJump || this.jumpBufferT > 0) {
        this.jump(this.bhopGraceT > 0);
      } else if (this.bhopGraceT <= 0) {
        this.bhopChain = 0;
      }
    }

    if (dt > 0.0001) {
      this.actualVx = (this.P.x - this.prevPosX) / dt;
      this.actualVy = (this.P.y - this.prevPosY) / dt;
      this.prevPosX = this.P.x;
      this.prevPosY = this.P.y;
    }

    // Smooth 2D camera follow clamped to world
    const targetCamX = this.W >= WORLD_W ? (WORLD_W - this.W) / 2 : Math.max(0, Math.min(WORLD_W - this.W, this.P.x - this.W / 2));
    const targetCamY = this.H >= WORLD_H ? (WORLD_H - this.H) / 2 : Math.max(0, Math.min(WORLD_H - this.H, this.P.y - this.H / 2));
    this.cam2X += (targetCamX - this.cam2X) * 0.2;
    this.cam2Y += (targetCamY - this.cam2Y) * 0.2;

    // Spawn (Co-op/Solo enemies OR PvP arena supply orbs)
    if (this.pvpMode) {
      this.pvpSupplyCd -= dt;
      if (this.pvpSupplyCd <= 0) {
        this.pvpSupplyCd = 2.6;
        if (this.O.length < 14) {
          const orbRes = resolveCircleMapStructures(
            this.stg,
            180 + Math.random() * (WORLD_W - 360),
            180 + Math.random() * (WORLD_H - 360),
            0,
            12,
            10,
            24
          );
          this.addOrb(orbRes.x, orbRes.z, 3);
        }
      }
    } else {
      this.sp -= dt;
      if (this.sp <= 0 && !this.TUT) {
        this.sp = Math.max(0.3, 1.3 - this.t * 0.0011) * ST[this.stg - 1].sr;
        const n = 1 + Math.floor(this.t / 300);
        for (let i = 0; i < n; i++) this.spawn();
      }
    }

    // Nearest enemy (or PvP opponent) & aiming
    let ne: { x: number; y: number } | null = null;
    let nd = 1e9;
    for (const e of this.E) {
      const d = (e.x - this.P.x) ** 2 + (e.y - this.P.y) ** 2;
      if (d < nd) {
        nd = d;
        ne = e;
      }
    }
    if (this.pvpMode) {
      for (const s of this.remoteSmooth.values()) {
        if (!s.alive || s.invuln > 0) continue;
        if (!this.areHostileInPvp('me', s.peer)) continue;
        const d = (s.x - this.P.x) ** 2 + (s.y - this.P.y) ** 2;
        if (d < nd) {
          nd = d;
          ne = s;
        }
      }
      if (!this.inRoom || this.HOSTF) {
        for (const bot of this.aiBots) {
          if (!bot.alive || bot.invulnT > 0) continue;
          if (!this.areHostileInPvp('me', bot.id)) continue;
          const d = (bot.x - this.P.x) ** 2 + (bot.y - this.P.y) ** 2;
          if (d < nd) {
            nd = d;
            ne = bot;
          }
        }
      }
    }
    if (this.FPSA) {
      this.fpsAim();
    } else if (this.MOUSE && (this.ADS || this.FIRE)) {
      if (this.r3d.active) {
        const pScr = this.r3d.projectScreen(this.P.x, this.P.y, 12, this.W, this.H);
        if (pScr) this.P.ang = Math.atan2(this.MY - pScr.y, this.MX - pScr.x);
      } else {
        const wx = this.MX + this.cam2X;
        const wy = this.MY + this.cam2Y;
        this.P.ang = Math.atan2(wy - this.P.y, wx - this.P.x);
      }
    } else if (ne) {
      this.P.ang = Math.atan2(ne.y - this.P.y, ne.x - this.P.x);
    }

    // Firing or Melee Attack
    const g = G[this.P.tier];
    this.P.cd -= dt;
    if (this.burstTimer > 0) this.burstTimer -= dt;

    const rawTrigger = this.FPSA
      ? this.FIRE || (this.autoFire && this.FAIM)
      : this.FIRE || (this.autoFire && (ne !== null || this.ADS));

    if (!rawTrigger) {
      this.fireTriggerReleased = true;
      this.burstRemaining = 0;
    }

    if (this.activeSlot === 'melee') {
      if (this.FIRE && this.meleeCd <= 0 && !this.grenadeAiming) {
        this.performMeleeSlash();
      }
    } else if (this.activeSlot === 'grenade') {
      if (this.FIRE) {
        if (!this.grenadeAiming && this.fireTriggerReleased && this.grenadeCd <= 0 && this.grenadeCount > 0) {
          this.grenadeAiming = true;
          this.fireTriggerReleased = false;
          this.ADS = false;
        }
      } else if (this.grenadeAiming) {
        this.grenadeAiming = false;
        this.throwGrenade();
        this.fireTriggerReleased = true;
      }
    } else if (!this.grenadeAiming) {
      const mode = g.fireMode || 'semi';
      let wantsShot = false;

      if (mode === 'semi') {
        if (this.autoFire) {
          wantsShot = rawTrigger;
          if (rawTrigger) this.fireTriggerReleased = false;
        } else {
          if (rawTrigger && this.fireTriggerReleased) {
            wantsShot = true;
            this.fireTriggerReleased = false;
          }
        }
      } else if (mode === 'burst') {
        if (rawTrigger && this.fireTriggerReleased && this.burstRemaining <= 0) {
          this.fireTriggerReleased = false;
          this.burstRemaining = 3;
          this.burstTimer = 0;
        }
        if (this.burstRemaining > 0 && this.burstTimer <= 0 && this.P.cd <= 0) {
          wantsShot = true;
          this.burstRemaining--;
          this.burstTimer = 0.065;
        }
      } else {
        wantsShot = rawTrigger;
        if (rawTrigger) this.fireTriggerReleased = false;
      }

      if (wantsShot && this.P.cd <= 0 && this.reloadTimer <= 0) {
        const spec = this.getEffectiveMagSpec(g);
        if (this.survivalMode && (this.P.ammo ?? spec.mag) <= 0) {
          if (this.FIRE) sound.playDryFire();
          this.P.cd = 0.25;
          this.startReload();
        } else {
          if (this.survivalMode) {
            this.P.maxAmmo = spec.mag;
            this.P.ammo = Math.max(0, (this.P.ammo ?? spec.mag) - 1);
          }
          this.P.cd = g.r * this.P.rm;
          this.P.fr = 0.25;
          const calStr = g.cal || '';
          const heavyCalR =
            calStr.includes('.50') ||
            calStr.includes('.408') ||
            calStr.includes('.338') ||
            calStr.includes('12.7') ||
            calStr.includes('.44') ||
            calStr.includes('.300');
          let pitchKick = 0.017;
          let yawKick = 0.01;
          let rcSpike = 0.14;
          let sh2d = 3.0;
          if (g.mech === 'rocket' || g.id === 128) {
            pitchKick = 0.068; yawKick = 0.022; rcSpike = 0.36; sh2d = 10.0;
          } else if (g.cat === '산탄총') {
            const isSawed = g.id === 52;
            const isAA12 = g.id === 63;
            pitchKick = isSawed ? 0.088 : isAA12 ? 0.036 : 0.062;
            yawKick = isSawed ? 0.03 : isAA12 ? 0.015 : 0.024;
            rcSpike = isSawed ? 0.42 : isAA12 ? 0.22 : 0.34;
            sh2d = isSawed ? 11.0 : isAA12 ? 5.5 : 9.0;
          } else if (g.cat === '저격소총' || g.mech === 'bolt' || (heavyCalR && g.cat === '반자동저격소총')) {
            pitchKick = heavyCalR ? 0.072 : 0.056;
            yawKick = 0.018; rcSpike = 0.32; sh2d = 8.8;
          } else if (g.cat === '중화기') {
            pitchKick = g.gatling ? 0.014 : 0.038;
            yawKick = g.gatling ? 0.014 : 0.018;
            rcSpike = g.gatling ? 0.24 : 0.28;
            sh2d = g.gatling ? 4.2 : 6.8;
          } else if (g.cat === '리볼버' || heavyCalR || g.id === 21) {
            pitchKick = 0.048; yawKick = 0.02; rcSpike = 0.26; sh2d = 6.8;
          } else if (g.cat === '반자동저격소총' || g.cat === '지정사수소총' || g.cat === '자동저격소총') {
            pitchKick = 0.034; yawKick = 0.015; rcSpike = 0.22; sh2d = 5.4;
          } else if (g.cat === '소총' || g.cat === '분대지원화기' || g.cat === '경기관총') {
            const is762 = calStr.includes('7.62') || calStr.includes('7.92') || calStr.includes('.30-06') || calStr.includes('6.8');
            pitchKick = is762 ? 0.026 : 0.019;
            yawKick = is762 ? 0.016 : 0.013;
            rcSpike = is762 ? 0.2 : 0.16;
            sh2d = is762 ? 4.8 : 3.8;
          } else if (g.cat === '기관 권총' || g.cat === '기관단총') {
            pitchKick = 0.014; yawKick = 0.014; rcSpike = 0.14; sh2d = 3.2;
          }
          const adsDamp = 1 - 0.3 * this.adsAmt;
          this.RC = Math.min(0.45, Math.max(this.RC, rcSpike * adsDamp));
          this.shake2d = Math.min(14, Math.max(this.shake2d, sh2d));
          if (this.FPSA) {
            const appliedPitch = pitchKick * adsDamp;
            const appliedYaw = (Math.random() - 0.5) * 2 * yawKick * adsDamp;
            this.P.pitch = Math.max(-1.15, Math.min(1.15, (this.P.pitch || 0) + appliedPitch));
            this.P.ang += appliedYaw;
            this.recoilRecoverPitch = Math.min(0.26, this.recoilRecoverPitch + appliedPitch * 0.58);
          }
          this.P.shotCount = (this.P.shotCount || 0) + 1;
          sound.playShoot(this.P.tier, this.P.shotCount);
          this.weaponAnim.shotT = 0;
          this.weaponAnim.shotCount = this.P.shotCount;
          this.weaponAnim.cycleDur = Math.max(0.05, g.r * this.P.rm);
          this.weaponAnim.recoil = Math.min(1.35, 0.95 + pitchKick * 4.5);
          this.weaponAnim.actionType = g.mech;
          if (g.mech === 'bolt') {
            this.boltStage = 0;
            this.pendingShellAng = this.P.ang;
          } else if (g.mech === 'revolver') {
            this.targetCylSpin += Math.PI / 3;
            this.spawnShell(this.P.ang);
          } else {
            if (g.gatling) this.gatlingVel = 24;
            this.spawnShell(this.P.ang);
          }

          const n = g.b + this.P.ex;
          const adsT = this.adsAmt * this.adsAmt;
          const spreadScale =
            g.b > 1 ? Math.max(0.22, 1 - 0.68 * this.adsAmt) : Math.max(0.01, 1 - 0.99 * adsT);
          const baseAim =
            this.FPSA && this.FAIM && this.FAT !== null && this.autoFire && !this.ADS ? this.FAT : this.P.ang;
          const basePitch = this.FPSA
            ? this.FAIM && this.FAPITCH !== null && this.autoFire && !this.ADS
              ? this.FAPITCH
              : this.P.pitch || 0
            : 0;
          const muzzleZ = Math.max(2, (this.FPSA ? 15 : 13) + this.PZ);
          const shotIdx = this.P.shotCount || 0;

          // Compute exact crosshair aim target for FPS convergence (so offset viewmodel bullets land on crosshair)
          let aimTargetX = this.P.x + Math.cos(baseAim) * 900;
          let aimTargetY = this.P.y + Math.sin(baseAim) * 900;
          let aimTargetZ = muzzleZ + Math.sin(basePitch) * 900;
          if (this.FPSA) {
            const eyeY = 17 + this.PZ;
            const cbp = Math.cos(basePitch);
            const dirX = Math.cos(baseAim) * cbp;
            const dirY = Math.sin(baseAim) * cbp;
            const dirH = Math.sin(basePitch);
            let aimDist = 1200;
            let hitGroundClosest = false;
            let hitStructClosest = false;
            const sHit = raycastMapStructures(this.stg, this.P.x, this.P.y, eyeY, dirX, dirY, dirH, 1400);
            if (sHit) {
              aimDist = Math.min(aimDist, sHit.t);
              hitStructClosest = true;
            }
            if (dirH < -0.002) {
              const gDist = -eyeY / dirH;
              if (gDist > 8 && gDist < aimDist) {
                aimDist = gDist;
                hitGroundClosest = true;
                hitStructClosest = false;
              }
            }
            for (const e of this.E) {
              if (e.hp <= 0) continue;
              const ex = e.x - this.P.x;
              const ey = e.y - this.P.y;
              const eh = (e.z || 0) + e.r * 1.05 - eyeY;
              const proj = ex * dirX + ey * dirY + eh * dirH;
              if (proj > 22 && proj < aimDist) {
                const perpSq = ex * ex + ey * ey + eh * eh - proj * proj;
                const hitR = e.r * 1.45;
                if (perpSq <= hitR * hitR) {
                  aimDist = proj;
                  hitGroundClosest = false;
                  hitStructClosest = false;
                }
              }
            }
            if (this.pvpMode) {
              for (const s of this.remoteSmooth.values()) {
                if (!s.alive || s.invuln > 0) continue;
                if (!this.areHostileInPvp('me', s.peer)) continue;
                const ex = s.x - this.P.x;
                const ey = s.y - this.P.y;
                const eh = s.z + 15 - eyeY;
                const proj = ex * dirX + ey * dirY + eh * dirH;
                if (proj > 22 && proj < aimDist) {
                  const perpSq = ex * ex + ey * ey + eh * eh - proj * proj;
                  if (perpSq <= 24 * 24) {
                    aimDist = proj;
                    hitGroundClosest = false;
                    hitStructClosest = false;
                  }
                }
              }
              for (const bot of this.aiBots) {
                if (!bot.alive || bot.invulnT > 0) continue;
                if (!this.areHostileInPvp('me', bot.id)) continue;
                const ex = bot.x - this.P.x;
                const ey = bot.y - this.P.y;
                const eh = bot.z + 15 - eyeY;
                const proj = ex * dirX + ey * dirY + eh * dirH;
                if (proj > 22 && proj < aimDist) {
                  const perpSq = ex * ex + ey * ey + eh * eh - proj * proj;
                  if (perpSq <= 24 * 24) {
                    aimDist = proj;
                    hitGroundClosest = false;
                    hitStructClosest = false;
                  }
                }
              }
            }
            aimDist = Math.max(hitGroundClosest || hitStructClosest ? 8 : 18, aimDist);
            aimTargetX = this.P.x + dirX * aimDist;
            aimTargetY = this.P.y + dirY * aimDist;
            aimTargetZ = hitGroundClosest ? 0 : Math.max(0, eyeY + dirH * aimDist);
          }

          const getPlayerMuzzlePos = (barrelIdx: number): [number, number, number] => {
            if (this.FPSA && this.r3d.active) {
              const mw = this.r3d.getViewmodelMuzzleWorld({
                P: this.P,
                PZ: this.PZ,
                RC: this.RC,
                adsAmt: this.adsAmt,
                sprintAmt: this.sprintAmt,
                W: this.W,
                H: this.H,
                t: this.t,
                isMoving: movingInput,
                anim: this.weaponAnim,
                barrelIdx,
                shotCount: shotIdx,
              });
              return [mw[0], mw[2], Math.max(1.5, mw[1])];
            }
            if (this.r3d.active) {
              const mw = this.r3d.getThirdPersonMuzzleWorld({
                px: this.P.x,
                py: this.P.y,
                pz: this.PZ,
                sc: 1,
                ang: this.P.ang,
                pitch: this.P.pitch || 0,
                gi: this.P.tier,
                anim: this.weaponAnim,
                barrelIdx,
                shotCount: shotIdx,
                t: this.t,
              });
              return [mw[0], mw[2], Math.max(1.5, mw[1])];
            }
            const cp = Math.cos(basePitch);
            const sp = Math.sin(basePitch);
            const mOff = (g.ml || 14) * Math.max(0.25, cp);
            const sideOffset = g.dual
              ? (g.alternateFire ? (shotIdx % 2 === 1 ? -5.8 : 5.8) : (barrelIdx % 2 === 0 ? -5.8 : 5.8)) * (g.z || 1)
              : 0;
            const perpAng = this.P.ang + Math.PI / 2;
            return [
              this.P.x + Math.cos(this.P.ang) * mOff + Math.cos(perpAng) * sideOffset,
              this.P.y + Math.sin(this.P.ang) * mOff + Math.sin(perpAng) * sideOffset,
              Math.max(1.5, muzzleZ + sp * 4 - (g.muzzleY ?? -2.2) * 0.45),
            ];
          };

          if (g.bulletKind === 'ball') {
            const [mx, my, mz] = getPlayerMuzzlePos(0);
            for (let k = 0; k < 3; k++) {
              const sa = this.P.ang + (Math.random() - 0.5) * 0.55;
              this.addSmoke(mx, my, mz, Math.cos(sa) * (40 + k * 22), Math.sin(sa) * (40 + k * 22), 14, 5 + k * 2, 0.55, '#c8ccd4');
            }
          } else if (g.bulletKind === 'rocket' || g.bulletKind === 'missile') {
            const bx = this.P.x - Math.cos(this.P.ang) * 6;
            const by = this.P.y - Math.sin(this.P.ang) * 6;
            this.addSmoke(bx, by, muzzleZ, -Math.cos(this.P.ang) * 55, -Math.sin(this.P.ang) * 55, 16, 6.5, 0.45, '#b8bcc4');
          }

          // Explosive heavy weapon dash-fire -> fast rocket-boosted surge in look direction
          const isExplosiveHeavy =
            (g.x || 0) > 0 || g.bulletKind === 'rocket' || g.bulletKind === 'missile' || g.bulletKind === 'grenade';
          if (isExplosiveHeavy && (this.dashTimer > 0 || this.dashComboTimer > 0)) {
            this.dashComboTimer = 0;
            this.dashTimer = 0;
            const aimPitch = this.FPSA ? Math.max(-1.05, Math.min(1.05, this.P.pitch || 0)) : 0;
            const aimCos = Math.cos(aimPitch);
            const aimSin = Math.sin(aimPitch);
            const surgeSpeed = g.bulletKind === 'missile' ? 2100 : g.bulletKind === 'rocket' ? 1980 : 1780;
            const horizScale = Math.max(0.45, Math.abs(aimCos));
            const dirX = Math.cos(this.P.ang);
            const dirY = Math.sin(this.P.ang);
            this.extVx = dirX * surgeSpeed * horizScale;
            this.extVy = dirY * surgeSpeed * horizScale;
            if (aimSin > 0.05) {
              const upBoost = Math.min(820, 145 + aimSin * surgeSpeed * 0.42);
              this.PVZ = Math.max(this.PVZ, upBoost);
            } else {
              this.PVZ = Math.max(this.PVZ, 130);
            }
            this.jumpCount = Math.min(this.jumpCount, 1);
            this.RC = Math.max(this.RC, 0.14);
            for (let k = 0; k < 6; k++) {
              this.addSmoke(
                this.P.x - dirX * (8 + k * 6),
                this.P.y - dirY * (8 + k * 6),
                Math.max(3, muzzleZ - 4 + k * 1.4),
                -dirX * (150 + k * 45) + (Math.random() - 0.5) * 65,
                -dirY * (150 + k * 45) + (Math.random() - 0.5) * 65,
                24 + Math.random() * 20,
                5.8 + (k % 2) * 2.2,
                0.38,
                k < 3 ? '#ff922b' : '#cbd5e1'
              );
            }
            if (this.dashGhosts.length < 18) {
              this.dashGhosts.push({ x: this.P.x, y: this.P.y, life: 0.3 });
            }
            sound.playDash();
          }

          for (let i = 0; i < n; i++) {
            const [mStartX, mStartY, mStartZ] = getPlayerMuzzlePos(i);
            let bxStart = mStartX;
            let byStart = mStartY;
            let bzStart = mStartZ;
            let convAim = baseAim;
            let convPitch = basePitch;
            if (this.FPSA) {
              // When ADS-ing single projectiles, blend spawn onto the exact eye sightline to eliminate muzzle parallax.
              if (this.adsAmt > 0.01 && g.b === 1) {
                const cbp = Math.cos(basePitch);
                const eyeX = this.P.x + Math.cos(baseAim) * cbp * 16;
                const eyeY = this.P.y + Math.sin(baseAim) * cbp * 16;
                const eyeZ = Math.max(1.5, 17 + this.PZ + Math.sin(basePitch) * 16);
                const w = this.adsAmt * this.adsAmt;
                bxStart = mStartX + (eyeX - mStartX) * w;
                byStart = mStartY + (eyeY - mStartY) * w;
                bzStart = mStartZ + (eyeZ - mStartZ) * w;
              }
              const tdx = aimTargetX - bxStart;
              const tdy = aimTargetY - byStart;
              const tdh = aimTargetZ - bzStart;
              const tdHoriz = Math.hypot(tdx, tdy);
              if (tdHoriz > 2) {
                convAim = Math.atan2(tdy, tdx);
                convPitch = Math.atan2(tdh, tdHoriz);
              }
            }
            const a =
              convAim +
              (i - (n - 1) / 2) * (g.f || 0.13) * spreadScale +
              (Math.random() - 0.5) * g.s * spreadScale;
            const vPitch = convPitch + (Math.random() - 0.5) * g.s * 0.55 * spreadScale;
            const cp = Math.cos(vPitch);
            const sp = Math.sin(vPitch);
            const bSpd = g.v * this.P.bs;
            const cr = Math.random() < this.P.cr + 0.12 * this.adsAmt ? 1 : 0;
            const critMult = cr ? Math.max(this.P.cm, g.hs || 2) : 1;
            const bVx = Math.cos(a) * bSpd * cp;
            const bVy = Math.sin(a) * bSpd * cp;
            const bVz = bSpd * sp;
            const bBl = (g.x || 0) + this.P.xb;
            const bW = (g.w || 3) * this.P.bz;
            this.B.push({
              x: bxStart,
              y: byStart,
              z: bzStart,
              vx: bVx,
              vy: bVy,
              vz: bVz,
              pitch: vPitch,
              d: g.d * this.P.dm * this.TB * critMult,
              k: cr,
              p: g.p + this.P.pi,
              l: g.l || 1.4,
              h: new Set(),
              c: g.c,
              w: bW,
              bl: bBl,
              kind: g.bulletKind,
              knock: g.knock,
              homing: g.homing || 0,
              hitSlow: g.hitSlow || 0,
              rocketJump: (g.x || 0) > 0,
              tracer: g.bulletKind === 'tracer' && shotIdx % 3 === 0,
              trail: [],
              gunId: this.P.tier,
              projShape: g.projShape,
              projParts: g.projParts,
              projColor: g.projColor,
              projScale: g.projScale,
              projSpin: g.projSpin,
              projTrail: g.projTrail,
              projTraits: g.projTraits,
              projBounces: g.projBounces,
              projSplitCount: g.projSplitCount,
              projChainCount: g.projChainCount,
              projAge: 0,
              projInitLife: g.l || 1.4,
              grenadeId: g.projGrenadeId,
              grenadeFx: g.projGrenadeId ? getGrenadeById(g.projGrenadeId).fx : undefined,
            });
            if (this.pvpMode) {
              net.sendPvpShot({
                x: bxStart,
                y: byStart,
                z: bzStart,
                vx: bVx,
                vy: bVy,
                vz: bVz,
                c: g.c,
                w: bW,
                kind: g.bulletKind,
                expl: bBl,
                projShape: g.projShape,
                projParts: g.projParts,
                projColor: g.projColor,
                projScale: g.projScale,
                projSpin: g.projSpin,
                projTrail: g.projTrail,
                projTraits: g.projTraits,
                grenadeId: g.projGrenadeId,
                grenadeFx: g.projGrenadeId ? getGrenadeById(g.projGrenadeId).fx : undefined,
              });
            }
          }

          if (this.survivalMode && (this.P.ammo ?? 0) <= 0) {
            this.startReload();
          }
        }
      }
    }

    // Bullets
    const splitChildren: BulletEntity[] = [];
    for (const b of this.B) {
      const traits = b.projTraits;
      b.projAge = (b.projAge || 0) + dt;

      if (traits && traits.includes('boomerang') && !b.isRgn) {
        const initLife = b.projInitLife || 1.4;
        if (b.projAge >= initLife * 0.38) {
          if (!b.projReturning) {
            b.projReturning = true;
            b.h.clear();
          }
          const ownerBot = b.aiOwner ? this.aiBots.find((bot) => bot.id === b.aiOwner) : null;
          const retX = ownerBot ? ownerBot.x : this.P.x;
          const retY = ownerBot ? ownerBot.y : this.P.y;
          const spd = Math.max(220, Math.hypot(b.vx, b.vy));
          const curA = Math.atan2(b.vy, b.vx);
          const tgtA = Math.atan2(retY - b.y, retX - b.x);
          const diff = Math.atan2(Math.sin(tgtA - curA), Math.cos(tgtA - curA));
          const maxTurn = 7.5 * dt;
          const newA = curA + Math.max(-maxTurn, Math.min(maxTurn, diff));
          b.vx = Math.cos(newA) * spd;
          b.vy = Math.sin(newA) * spd;
        }
      }

      if (b.homing > 0 && !b.projReturning && this.E.length > 0) {
        let bestE: EnemyEntity | null = null;
        let bestD = 440;
        for (const e of this.E) {
          if (e.hp <= 0 || b.h.has(e)) continue;
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < bestD) {
            bestD = d;
            bestE = e;
          }
        }
        if (bestE) {
          const curA = Math.atan2(b.vy, b.vx);
          const tgtA = Math.atan2(bestE.y - b.y, bestE.x - b.x);
          const diff = Math.atan2(Math.sin(tgtA - curA), Math.cos(tgtA - curA));
          const maxTurn = b.homing * dt;
          const newA = curA + Math.max(-maxTurn, Math.min(maxTurn, diff));
          const spd = Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(newA) * spd;
          b.vy = Math.sin(newA) * spd;
        }
      }

      if (
        b.trail &&
        (b.kind === 'sniper' ||
          b.kind === 'rocket' ||
          b.kind === 'missile' ||
          (b.projTrail && b.projTrail !== 'none'))
      ) {
        b.trail.push({ x: b.x, y: b.y, z: b.z ?? 12 });
        if (b.trail.length > 10) b.trail.shift();
      }
      if ((b.kind === 'rocket' || b.kind === 'missile') && Math.random() < dt * 36) {
        this.addSmoke(
          b.x,
          b.y,
          Math.max(1.5, b.z ?? 12),
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18,
          8 + Math.random() * 10,
          b.kind === 'missile' ? 5.2 : 4.6,
          0.42,
          b.kind === 'missile' ? '#d8e4ec' : '#9aa0a8'
        );
      }

      const prevBx = b.x;
      const prevBy = b.y;
      const prevBz = b.z ?? 12;
      let nextVz = b.isRgn ? (b.vz ?? 0) - 680 * dt : b.vz ?? 0;
      if (!b.isRgn && traits && traits.includes('gravity')) {
        nextVz -= 420 * dt;
      }
      b.vz = nextVz;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z = prevBz + nextVz * dt;
      b.pitch = Math.atan2(nextVz, Math.max(1, Math.hypot(b.vx, b.vy)));
      b.l -= dt;

      const hitStructPos = this.traceStructHit(prevBx, prevBy, prevBz, b.x, b.y, b.z, b.isRgn ? 1.5 : 0.45);
      if (b.isRgn && b.l <= 0 && b.z > 0 && !hitStructPos) {
        this.detonateRgnGrenade(b);
        continue;
      }
      if (b.z <= 0 || hitStructPos) {
        if (hitStructPos) {
          b.x = hitStructPos.x;
          b.y = hitStructPos.y;
          b.z = hitStructPos.z;
        } else if (b.z <= 0) {
          if (prevBz > 0 && prevBz > b.z) {
            const t = prevBz / (prevBz - b.z);
            b.x = prevBx + (b.x - prevBx) * t;
            b.y = prevBy + (b.y - prevBy) * t;
          }
          b.z = 0;
        }
        if (!b.isRgn && (b.projBounces || 0) > 0) {
          b.projBounces = (b.projBounces || 0) - 1;
          b.l = Math.max(b.l, 0.35);
          b.h.clear();
          if (!hitStructPos && b.z <= 0) {
            b.z = 0.8;
            b.vz = Math.max(70, Math.abs(b.vz || 0) * 0.72);
          } else {
            const hitX = this.traceStructHit(prevBx, prevBy, prevBz, b.x + Math.sign(b.vx || 1) * 3, prevBy, prevBz, 0.45);
            const hitY = this.traceStructHit(prevBx, prevBy, prevBz, prevBx, b.y + Math.sign(b.vy || 1) * 3, prevBz, 0.45);
            if (hitX && !hitY) {
              b.vx = -b.vx * 0.92;
            } else if (hitY && !hitX) {
              b.vy = -b.vy * 0.92;
            } else {
              b.vx = -b.vx * 0.92;
              b.vy = -b.vy * 0.92;
            }
            const nud = Math.hypot(b.vx, b.vy) || 1;
            b.x = prevBx + (b.vx / nud) * 2.5;
            b.y = prevBy + (b.vy / nud) * 2.5;
          }
          for (let k = 0; k < 2; k++) {
            const da = Math.random() * 6.2832;
            this.addSmoke(b.x, b.y, Math.max(2, b.z), Math.cos(da) * 28, Math.sin(da) * 28, 16, 2.8, 0.24, b.projColor || b.c || '#ffd166');
          }
          sound.playFloorImpact();
          continue;
        }
        if ((b.projSplitCount || 0) > 0) {
          this.spawnSplitProjectiles(b, splitChildren);
        }
        b.l = 0;
        if (b.isRgn) {
          this.detonateRgnGrenade(b);
          continue;
        }
        if (b.bl > 0) {
          const shotGunId = b.gunId ?? this.P.tier;
          const shotGunName = G[shotGunId]?.n || '';
          for (const o of this.E) {
            if (o.hp > 0 && Math.hypot(o.x - b.x, o.y - b.y) < b.bl + o.r) {
              const odx = o.x - b.x;
              const ody = o.y - b.y;
              const od = Math.hypot(odx, ody) || 1;
              o.hp -= b.d * 0.9;
              o.f = 0.08;
              if (b.aiOwner) {
                this.enemyLastAi.set(o, b.aiOwner);
                this.enemyLastWeapon.delete(o);
              } else {
                this.enemyLastAi.delete(o);
                this.enemyLastWeapon.set(o, { slot: 'gun', gunId: shotGunId });
              }
              o.lastHitVx = (odx / od) * 260;
              o.lastHitVy = (ody / od) * 260;
              o.lastHitPow = 2.4;
              this.DN.push({ x: o.x, y: o.y - o.r, v: b.d * 0.9, t: 0.7 });
              if (!b.aiOwner) this.triggerHitMarker('hit');
            }
          }
          if (this.pvpMode && !b.aiOwner) {
            const pvpExplDmg = this.calcPvpGunDamage(shotGunId, b.d) * 0.85;
            for (const s of this.remoteSmooth.values()) {
              if (!s.alive || s.invuln > 0) continue;
              if (!this.areHostileInPvp('me', s.peer)) continue;
              if (Math.hypot(s.x - b.x, s.y - b.y) < b.bl + 16) {
                const odx = s.x - b.x;
                const ody = s.y - b.y;
                const od = Math.hypot(odx, ody) || 1;
                net.sendPvpHit({
                  targetPeer: s.peer,
                  dmg: Math.round(pvpExplDmg),
                  gunId: shotGunId,
                  weaponSlot: 'gun',
                  weaponId: G[shotGunId]?.cid || String(shotGunId),
                  weaponName: shotGunName,
                  crit: b.k,
                  kx: Math.round((odx / od) * 320),
                  ky: Math.round((ody / od) * 320),
                  expl: 1,
                });
                this.DN.push({ x: s.x, y: s.y - 16, v: pvpExplDmg, t: 0.7, k: b.k });
                this.triggerHitMarker(b.k ? 'crit' : 'hit');
              }
            }
            if (!this.inRoom || this.HOSTF) {
              const myNick = this.NICK || this.UD || '나';
              for (const bot of this.aiBots) {
                if (!bot.alive || bot.invulnT > 0) continue;
                if (!this.areHostileInPvp('me', bot.id)) continue;
                if (Math.hypot(bot.x - b.x, bot.y - b.y) < b.bl + 16) {
                  const odx = bot.x - b.x;
                  const ody = bot.y - b.y;
                  const od = Math.hypot(odx, ody) || 1;
                  this.triggerHitMarker(b.k ? 'crit' : 'hit');
                  this.damageAiBotPvp(
                    bot,
                    pvpExplDmg,
                    b.k,
                    Math.round((odx / od) * 320),
                    Math.round((ody / od) * 320),
                    1,
                    'me',
                    myNick,
                    shotGunId,
                    'gun',
                    G[shotGunId]?.cid || String(shotGunId),
                    shotGunName
                  );
                }
              }
            }
          }
          this.spawnExplosion(b.x, b.y, b.bl, b.grenadeFx || 'normal', b.z);
          sound.playExplosion();
          if (!b.aiOwner && b.rocketJump) {
            this.applyExplosionKnockback(b.x, b.y, b.bl, b.kind);
          }
        } else {
          const maxSb = Math.max(20, Math.round(90 * this.perf.getEffectScale()));
          while (this.SB.length >= maxSb) this.SB.shift();
          const hLen = Math.hypot(b.vx, b.vy);
          const impYaw = hLen > 0.01 ? Math.atan2(b.vy, b.vx) : this.P.ang;
          const impPitch = Math.atan2(b.vz ?? -240, Math.max(1, hLen));
          const stuckZ = Math.max(0.45, b.z);
          this.SB.push({
            x: b.x,
            y: b.y,
            z: stuckZ,
            yaw: impYaw,
            pitch: impPitch,
            w: b.w,
            c: b.c,
            kind: b.kind,
            life: 3.0,
            maxLife: 3.0,
          });
          for (let k = 0; k < 2; k++) {
            const da = Math.random() * 6.2832;
            const ds = 12 + Math.random() * 24;
            this.addSmoke(b.x, b.y, Math.max(1.5, stuckZ), Math.cos(da) * ds, Math.sin(da) * ds, 18 + Math.random() * 14, Math.max(2.2, b.w * 0.85), 0.28, '#9ca3af');
          }
          sound.playFloorImpact();
        }
        continue;
      }

      if (this.pvpMode && b.l > 0 && !b.aiOwner) {
        const shotGunId = b.gunId ?? this.P.tier;
        const shotGunName = G[shotGunId]?.n || '';
        let hitPeers = this.bulletHitPeers.get(b);
        if (!hitPeers) {
          hitPeers = new Set<string>();
          this.bulletHitPeers.set(b, hitPeers);
        }
        const bSpd = Math.hypot(b.vx, b.vy) || 1;
        for (const s of this.remoteSmooth.values()) {
          if (!s.alive || s.invuln > 0 || hitPeers.has(s.peer)) continue;
          if (!this.areHostileInPvp('me', s.peer)) continue;
          const hitT = this.segCircleHitT(prevBx, prevBy, b.x, b.y, s.x, s.y, 16 + b.w);
          if (hitT < 0) continue;
          const bz = prevBz + (b.z - prevBz) * hitT;
          if (this.FPSA && (bz < s.z - 4 || bz > s.z + 36)) continue;
          {
            hitPeers.add(s.peer);
            const pvpDmg = this.calcPvpGunDamage(shotGunId, b.d);
            const kMag = Math.max(80, b.knock * 1.4);
            net.sendPvpHit({
              targetPeer: s.peer,
              dmg: Math.round(pvpDmg),
              gunId: shotGunId,
              weaponSlot: 'gun',
              weaponId: G[shotGunId]?.cid || String(shotGunId),
              weaponName: shotGunName,
              crit: b.k,
              kx: Math.round((b.vx / bSpd) * kMag),
              ky: Math.round((b.vy / bSpd) * kMag),
              expl: b.bl > 0 ? 1 : 0,
            });
            this.DN.push({ x: s.x + (Math.random() - 0.5) * 10, y: s.y - 16, v: pvpDmg, t: 0.7, k: b.k });
            this.triggerHitMarker(b.k ? 'crit' : 'hit');
            sound.playHit(!!b.k);
            if (b.k && !this.TUT) this.recordMissionProgress('crit_hit', 1);
            if (b.isRgn) {
              b.l = 0;
              this.detonateRgnGrenade(b);
              break;
            }
            if (b.bl > 0) {
              for (const o of this.remoteSmooth.values()) {
                if (
                  o.peer !== s.peer &&
                  o.alive &&
                  o.invuln <= 0 &&
                  this.areHostileInPvp('me', o.peer) &&
                  Math.hypot(o.x - b.x, o.y - b.y) < b.bl + 16
                ) {
                  const odx = o.x - b.x;
                  const ody = o.y - b.y;
                  const od = Math.hypot(odx, ody) || 1;
                  const splashDmg = pvpDmg * 0.78;
                  net.sendPvpHit({
                    targetPeer: o.peer,
                    dmg: Math.round(splashDmg),
                    gunId: shotGunId,
                    weaponSlot: 'gun',
                    weaponId: G[shotGunId]?.cid || String(shotGunId),
                    weaponName: shotGunName,
                    crit: 0,
                    kx: Math.round((odx / od) * 320),
                    ky: Math.round((ody / od) * 320),
                    expl: 1,
                  });
                  this.DN.push({ x: o.x, y: o.y - 16, v: splashDmg, t: 0.7 });
                }
              }
              this.spawnExplosion(b.x, b.y, b.bl, b.grenadeFx || 'normal', b.z);
              sound.playExplosion();
              if (b.rocketJump) {
                this.applyExplosionKnockback(b.x, b.y, b.bl, b.kind);
              }
            }
            if (--b.p < 0) {
              b.l = 0;
              break;
            }
          }
        }
        if (b.l > 0 && (!this.inRoom || this.HOSTF)) {
          const myNick = this.NICK || this.UD || '나';
          for (const bot of this.aiBots) {
            if (!bot.alive || bot.invulnT > 0 || hitPeers.has(bot.id)) continue;
            if (!this.areHostileInPvp('me', bot.id)) continue;
            const hitT = this.segCircleHitT(prevBx, prevBy, b.x, b.y, bot.x, bot.y, 16 + b.w);
            if (hitT < 0) continue;
            const bz = prevBz + (b.z - prevBz) * hitT;
            if (this.FPSA && (bz < bot.z - 4 || bz > bot.z + 36)) continue;
            {
              hitPeers.add(bot.id);
              const pvpDmg = this.calcPvpGunDamage(shotGunId, b.d);
              const kMag = Math.max(80, b.knock * 1.4);
              this.damageAiBotPvp(
                bot,
                pvpDmg,
                b.k,
                Math.round((b.vx / bSpd) * kMag),
                Math.round((b.vy / bSpd) * kMag),
                b.bl > 0 ? 1 : 0,
                'me',
                myNick,
                shotGunId,
                'gun',
                G[shotGunId]?.cid || String(shotGunId),
                shotGunName
              );
              this.triggerHitMarker(b.k ? 'crit' : 'hit');
              sound.playHit(!!b.k);
              if (b.k && !this.TUT) this.recordMissionProgress('crit_hit', 1);
              if (b.isRgn) {
                b.l = 0;
                this.detonateRgnGrenade(b);
                break;
              }
              if (b.bl > 0) {
                for (const ob of this.aiBots) {
                  if (
                    ob.id !== bot.id &&
                    ob.alive &&
                    ob.invulnT <= 0 &&
                    this.areHostileInPvp('me', ob.id) &&
                    Math.hypot(ob.x - b.x, ob.y - b.y) < b.bl + 16
                  ) {
                    const odx = ob.x - b.x;
                    const ody = ob.y - b.y;
                    const od = Math.hypot(odx, ody) || 1;
                    this.damageAiBotPvp(
                      ob,
                      pvpDmg * 0.78,
                      0,
                      Math.round((odx / od) * 320),
                      Math.round((ody / od) * 320),
                      1,
                      'me',
                      myNick,
                      shotGunId,
                      'gun',
                      G[shotGunId]?.cid || String(shotGunId),
                      shotGunName
                    );
                  }
                }
                this.spawnExplosion(b.x, b.y, b.bl, b.grenadeFx || 'normal', b.z);
                sound.playExplosion();
                if (b.rocketJump) {
                  this.applyExplosionKnockback(b.x, b.y, b.bl, b.kind);
                }
              }
              if (--b.p < 0) {
                b.l = 0;
                break;
              }
            }
          }
        }
        if (b.l <= 0) continue;
      }

      for (const e of this.E) {
        if (b.h.has(e) || e.hp <= 0) continue;
        const hitT = this.segCircleHitT(prevBx, prevBy, b.x, b.y, e.x, e.y, e.r + b.w);
        if (hitT < 0) continue;
        const ez = e.z || 0;
        const bz = prevBz + (b.z - prevBz) * hitT;
        if (!b.aiOwner && this.FPSA && (bz < ez - 4 || bz > ez + (e.boss ? 58 : 34))) continue;
        if (b.isRgn) {
          b.l = 0;
          this.detonateRgnGrenade(b);
          break;
        }
        {
          const shotGunId = b.gunId ?? this.P.tier;
          e.hp -= b.d;
          e.f = 0.08;
          b.h.add(e);
          if (b.aiOwner) {
            this.enemyLastAi.set(e, b.aiOwner);
            this.enemyLastWeapon.delete(e);
          } else {
            this.enemyLastAi.delete(e);
            this.enemyLastWeapon.set(e, { slot: 'gun', gunId: shotGunId });
          }
          const bSpd = Math.hypot(b.vx, b.vy) || 1;
          e.lastHitVx = (b.vx / bSpd) * Math.min(260, bSpd * 0.3);
          e.lastHitVy = (b.vy / bSpd) * Math.min(260, bSpd * 0.3);
          e.lastHitPow = b.bl ? 2.2 : b.kind === 'sniper' ? 1.85 : Math.max(0.85, (b.knock || 40) / 80);
          this.DN.push({ x: e.x + (Math.random() - 0.5) * 10, y: e.y - e.r, v: b.d, t: 0.7, k: b.k });
          if (!b.aiOwner) {
            this.triggerHitMarker(b.k ? 'crit' : 'hit');
            sound.playHit(!!b.k);
            if (b.k && !this.TUT) this.recordMissionProgress('crit_hit', 1);
          }
          if (b.knock > 0) {
            const push = b.knock * (e.boss ? 0.15 : 1) * 0.08;
            e.x = Math.max(e.r, Math.min(WORLD_W - e.r, e.x + (b.vx / bSpd) * push));
            e.y = Math.max(e.r, Math.min(WORLD_H - e.r, e.y + (b.vy / bSpd) * push));
          }
          if (b.hitSlow > 0) e.sw = Math.max(e.sw || 0, 1.1);
          if (!b.aiOwner && this.P.sl) e.sw = Math.max(e.sw || 0, 1.5);
          if (!b.aiOwner && this.P.bn) e.bn = 3;
          if (traits) {
            if (traits.includes('burn')) {
              e.burnT = Math.max(e.burnT || 0, 3.2);
              e.burnDps = Math.max(e.burnDps || 0, Math.max(12, b.d * 0.35));
              this.addSmoke(e.x, e.y, (e.z || 0) + 12, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, 22, 4.2, 0.32, '#fb923c');
            }
            if (traits.includes('poison')) {
              e.poisonT = Math.max(e.poisonT || 0, 4.0);
              e.poisonDps = Math.max(e.poisonDps || 0, Math.max(10, b.d * 0.28));
              this.addSmoke(e.x, e.y, (e.z || 0) + 12, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, 18, 4.2, 0.35, '#4ade80');
            }
            if (traits.includes('freeze')) {
              e.sw = Math.max(e.sw || 0, 2.2);
              this.addSmoke(e.x, e.y, (e.z || 0) + 10, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, 16, 4.0, 0.3, '#7dd3fc');
            }
            if (traits.includes('stun')) {
              e.stunT = Math.max(e.stunT || 0, 0.75);
              this.addSmoke(e.x, e.y, (e.z || 0) + 18, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, 14, 3.5, 0.28, '#fde047');
            }
            if (traits.includes('lifesteal') && !b.aiOwner) {
              this.P.hp = Math.min(this.P.mx, this.P.hp + Math.max(2, b.d * 0.08));
            }
            if (traits.includes('vortex')) {
              for (const o of this.E) {
                if (o.hp <= 0) continue;
                const vx = b.x - o.x;
                const vy = b.y - o.y;
                const dist = Math.hypot(vx, vy);
                if (dist > 6 && dist < 150) {
                  const pull = ((150 - dist) / 150) * (o.boss ? 10 : 38);
                  o.x = Math.max(o.r, Math.min(WORLD_W - o.r, o.x + (vx / dist) * pull));
                  o.y = Math.max(o.r, Math.min(WORLD_H - o.r, o.y + (vy / dist) * pull));
                }
              }
              this.addSmoke(b.x, b.y, (b.z ?? 12), 0, 0, 8, 8.5, 0.35, '#a855f7');
            }
          }
          if ((b.projChainCount || 0) > 0) {
            let curE = e;
            let remaining = Math.min(8, Math.round(b.projChainCount || 0));
            while (remaining > 0) {
              let nextE: EnemyEntity | null = null;
              let bestD = 160;
              for (const cand of this.E) {
                if (cand.hp <= 0 || b.h.has(cand)) continue;
                const d = Math.hypot(cand.x - curE.x, cand.y - curE.y);
                if (d < bestD) {
                  bestD = d;
                  nextE = cand;
                }
              }
              if (!nextE) break;
              b.h.add(nextE);
              const chainDmg = b.d * 0.65;
              nextE.hp -= chainDmg;
              nextE.f = 0.08;
              if (b.aiOwner) {
                this.enemyLastAi.set(nextE, b.aiOwner);
                this.enemyLastWeapon.delete(nextE);
              } else {
                this.enemyLastAi.delete(nextE);
                this.enemyLastWeapon.set(nextE, { slot: 'gun', gunId: shotGunId });
              }
              this.DN.push({ x: nextE.x, y: nextE.y - nextE.r, v: chainDmg, t: 0.7 });
              if (!b.aiOwner) this.triggerHitMarker('hit');
              for (let step = 1; step <= 3; step++) {
                const frac = step / 4;
                this.addSmoke(
                  curE.x + (nextE.x - curE.x) * frac,
                  curE.y + (nextE.y - curE.y) * frac,
                  (curE.z || 0) + 12,
                  (Math.random() - 0.5) * 10,
                  (Math.random() - 0.5) * 10,
                  6,
                  3.2,
                  0.22,
                  '#38bdf8'
                );
              }
              curE = nextE;
              remaining--;
            }
          }
          if ((b.projSplitCount || 0) > 0) {
            this.spawnSplitProjectiles(b, splitChildren);
          }
          if (b.bl) {
            for (const o of this.E) {
              if (o !== e && o.hp > 0 && Math.hypot(o.x - b.x, o.y - b.y) < b.bl + o.r) {
                const odx = o.x - b.x;
                const ody = o.y - b.y;
                const od = Math.hypot(odx, ody) || 1;
                o.hp -= b.d * 0.8;
                o.f = 0.08;
                if (b.aiOwner) {
                  this.enemyLastAi.set(o, b.aiOwner);
                  this.enemyLastWeapon.delete(o);
                } else {
                  this.enemyLastAi.delete(o);
                  this.enemyLastWeapon.set(o, { slot: 'gun', gunId: shotGunId });
                }
                o.lastHitVx = (odx / od) * 260;
                o.lastHitVy = (ody / od) * 260;
                o.lastHitPow = 2.4;
                this.DN.push({ x: o.x, y: o.y - o.r, v: b.d * 0.8, t: 0.7 });
              }
            }
            this.spawnExplosion(b.x, b.y, b.bl, b.grenadeFx || 'normal', b.z);
            sound.playExplosion();
            if (!b.aiOwner && b.rocketJump) {
              this.applyExplosionKnockback(b.x, b.y, b.bl, b.kind);
            }
          }
          if (--b.p < 0) {
            b.l = 0;
            break;
          }
        }
      }
      if (b.l <= 0 && (b.projSplitCount || 0) > 0) {
        this.spawnSplitProjectiles(b, splitChildren);
      }
    }
    if (splitChildren.length > 0) {
      this.B.push(...splitChildren);
    }
    this.B = this.B.filter((b) => b.l > 0 && b.x > -40 && b.x < WORLD_W + 40 && b.y > -40 && b.y < WORLD_H + 40);
    for (const sb of this.SB) sb.life -= dt;
    this.SB = this.SB.filter((sb) => sb.life > 0);

    this.stepDebrisAndSmoke(dt);

    this.stepPlayerAuraFx(dt);

    // Enemies (detection scaled by weather & stealth cover)
    const pHiddenForMob = this.isPlayerHiddenFromAi();
    for (const e of this.E) {
      const monsterDetect = this.getMonsterDetectRange(Boolean(e.boss));
      const hiddenDetect = Math.min(115, monsterDetect * 0.28);
      let tgtX = this.P.x;
      let tgtY = this.P.y;
      let hitBot: AiBot | null = null;
      let l = Infinity;
      let hasDetectedTarget = false;
      const pDist = Math.hypot(this.P.x - e.x, this.P.y - e.y) || 1;
      if (pDist <= (pHiddenForMob ? hiddenDetect : monsterDetect)) {
        l = pDist;
        hasDetectedTarget = true;
      }
      if (!this.pvpMode && this.aiBots.length > 0) {
        for (const bot of this.aiBots) {
          if (!bot.alive) continue;
          const bHidden = bot.isStealth || isEntityUnderCover(this.stg, bot.x, bot.y, bot.z);
          const bd = Math.hypot(bot.x - e.x, bot.y - e.y) || 1;
          if (bd <= (bHidden ? hiddenDetect : monsterDetect) && bd < l) {
            l = bd;
            tgtX = bot.x;
            tgtY = bot.y;
            hitBot = bot;
            hasDetectedTarget = true;
          }
        }
      }
      const dx = tgtX - e.x;
      const dy = tgtY - e.y;
      const slowLv = Math.max(this.P.sl, this.passiveAuraFx.includes('toxic') ? 1 : 0, (e.sw || 0) > 0 ? 1 : 0);
      let dtE = dt * ((e.sw || 0) > 0 ? Math.max(0.3, 1 - 0.25 * slowLv) : 1);
      if ((e.stunT || 0) > 0) {
        e.stunT = (e.stunT || 0) - dt;
        dtE = 0;
      }
      if (!hasDetectedTarget) {
        e.t = (e.t || 0) + dt;
        const wAng = (e.ph || 0) + Math.sin(e.t * 0.45 + (e.ph || 0)) * 1.4;
        e.a = wAng;
        e.x = Math.max(e.r, Math.min(WORLD_W - e.r, e.x + Math.cos(wAng) * e.sp * 0.34 * dtE));
        e.y = Math.max(e.r, Math.min(WORLD_H - e.r, e.y + Math.sin(wAng) * e.sp * 0.34 * dtE));
        const wCol = resolveCircleMapStructures(this.stg, e.x, e.y, e.z ?? 0, e.r, 11, 28);
        e.x = Math.max(e.r, Math.min(WORLD_W - e.r, wCol.x));
        e.y = Math.max(e.r, Math.min(WORLD_H - e.r, wCol.z));
        const wFloor = getMapFloorHeight(this.stg, e.x, e.y, e.z ?? 0, e.r * 0.7, 11);
        e.z = (e.z ?? 0) > wFloor + 0.5 ? Math.max(wFloor, (e.z ?? 0) - 220 * dt) : wFloor;
      } else if (e.boss) {
        e.t = (e.t || 0) + dt;
        const w = l > 260 ? 1 : l < 190 ? -1 : 0;
        const snv = Math.sin(e.t * 0.9) * 0.7;
        e.x = Math.max(e.r, Math.min(WORLD_W - e.r, e.x + ((dx / l) * w - (dy / l) * snv) * e.sp * dtE));
        e.y = Math.max(e.r, Math.min(WORLD_H - e.r, e.y + ((dy / l) * w + (dx / l) * snv) * e.sp * dtE));
        const bCol = resolveCircleMapStructures(this.stg, e.x, e.y, e.z ?? 0, e.r, 12, 48);
        e.x = Math.max(e.r, Math.min(WORLD_W - e.r, bCol.x));
        e.y = Math.max(e.r, Math.min(WORLD_H - e.r, bCol.z));
        const bFloor = getMapFloorHeight(this.stg, e.x, e.y, e.z ?? 0, e.r * 0.7, 12);
        e.z = (e.z ?? 0) > bFloor + 0.5 ? Math.max(bFloor, (e.z ?? 0) - 220 * dt) : bFloor;
        e.a = Math.atan2(dy, dx);
        e.cd = (e.cd ?? 0) - dt;
        if (e.cd <= 0 && (e.stunT || 0) <= 0) {
          e.cd = e.fr || 1.5;
          this.fireBoss(e);
        }
      } else {
        this.enemyMove(e, dx, dy, l, dtE, dt);
      }
      e.f -= dt;
      if (e.sw !== undefined) e.sw -= dt;
      if ((e.bn || 0) > 0) {
        const bleedDps = Math.max(this.P.bn * 10, getMeleeById(this.EQ.m).bleed);
        e.hp -= bleedDps * dt;
        e.bn = (e.bn || 0) - dt;
      }
      if ((e.burnT || 0) > 0) {
        e.hp -= (e.burnDps || 12) * dt;
        e.burnT = (e.burnT || 0) - dt;
        if (Math.random() < dt * 8) {
          this.addSmoke(e.x + (Math.random() - 0.5) * e.r, e.y + (Math.random() - 0.5) * e.r, (e.z || 0) + 14, 0, 0, 20, 3.8, 0.3, '#fb923c');
        }
      }
      if ((e.poisonT || 0) > 0) {
        e.hp -= (e.poisonDps || 10) * dt;
        e.poisonT = (e.poisonT || 0) - dt;
        if (Math.random() < dt * 6) {
          this.addSmoke(e.x + (Math.random() - 0.5) * e.r, e.y + (Math.random() - 0.5) * e.r, (e.z || 0) + 12, 0, 0, 14, 3.6, 0.35, '#4ade80');
        }
      }
      if (hitBot) {
        if (hitBot.dashTimer <= 0 && l < e.r + 13 && Math.abs(hitBot.z - (e.z || 0)) < e.r * 1.5 + 8) {
          hitBot.hp -= e.dm * Math.max(0.25, 1 - hitBot.ar) * dt;
          hitBot.hurtT = 0.22;
          if (hitBot.hp <= 0) {
            hitBot.hp = 0;
            hitBot.alive = false;
            hitBot.respawnT = 6.0;
            this.aiDeathOrigins.set(hitBot.id, {
              x: hitBot.x,
              y: hitBot.y,
              z: hitBot.z,
              ang: hitBot.ang,
              pitch: hitBot.pitch,
              t: 0,
            });
            this.spawnCharacterDebris(hitBot.x, hitBot.y, hitBot.z, hitBot.sk, hitBot.au, hitBot.tier, 0, 0);
            this.killFeed.unshift({
              name: `💀 ${sn(hitBot.nk, 10)} 쓰러짐 (6초 후 복귀)`,
              count: 1,
              color: '#ff6b6b',
              boss: false,
              t: 3.5,
              maxT: 3.5,
            });
            if (this.killFeed.length > 5) this.killFeed.length = 5;
            void this.triggerAiChat('ai_died', `${hitBot.nk}가 적에게 쓰러짐`);
          }
        }
      } else if (this.dashTimer <= 0 && l < e.r + this.P.r && Math.abs(this.PZ - (e.z || 0)) < e.r * 1.5 + 8) {
        this.CT += e.dm * dt;
      }
      if (e.hp <= 0) {
        const killerAiId = this.enemyLastAi.get(e);
        this.enemyLastAi.delete(e);
        const lastPlayerW = this.enemyLastWeapon.get(e);
        this.enemyLastWeapon.delete(e);
        const killerBot = killerAiId ? this.aiBots.find((b) => b.id === killerAiId) : undefined;
        let killWeapon: { slot: 'gun' | 'melee' | 'grenade'; gunId: number; weaponId?: string };
        if (killerBot) {
          killWeapon = { slot: 'gun', gunId: killerBot.tier };
          killerBot.k++;
          killerBot.hp = Math.min(killerBot.mx, killerBot.hp + 2);
          this.aiGainXp(killerBot, e.boss ? 24 : e.xp * 0.65);
          if (e.boss) {
            for (let i = 0; i < 10; i++) {
              this.addOrb(
                Math.max(20, Math.min(WORLD_W - 20, e.x + Math.cos(i) * 30)),
                Math.max(20, Math.min(WORLD_H - 20, e.y + Math.sin(i) * 30)),
                3 + (e.lv || 10) / 10
              );
            }
            if (!this.TUT) {
              this.awardCombatCoins(15);
            }
            this.showWeaponBanner(2.0, `${sn(killerBot.nk, 8)} BOSS 처치!`, 'gun', killerBot.tier);
          } else {
            this.addOrb(e.x, e.y, e.xp);
          }
        } else {
          killWeapon = lastPlayerW || {
            slot: this.activeSlot,
            gunId: this.P.tier,
            weaponId: this.activeSlot === 'melee' ? this.EQ.m : this.activeSlot === 'grenade' ? this.EQ.g : undefined,
          };
          this.kills++;
          this.triggerHitMarker('kill');
          const killHealBonus = getGradePassives(this.getGunGrade(this.P.tier)).killHeal;
          this.P.hp = Math.min(this.P.mx, this.P.hp + this.P.ls + killHealBonus);
          if (!this.TUT) {
            this.awardCombatCoins(e.boss ? 30 : 1);
            this.recordMissionProgress('enemy_kill', 1);
          }
          if (e.boss) {
            if (!this.TUT) {
              this.recordMissionProgress('boss_kill', 1);
            }
            for (let i = 0; i < 10; i++) {
              this.addOrb(
                Math.max(20, Math.min(WORLD_W - 20, e.x + Math.cos(i) * 30)),
                Math.max(20, Math.min(WORLD_H - 20, e.y + Math.sin(i) * 30)),
                3 + (e.lv || 10) / 10
              );
            }
            this.P.hp = Math.min(this.P.mx, this.P.hp + this.P.mx * 0.4);
            this.showWeaponBanner(2.2, 'BOSS 처치!', killWeapon.slot, killWeapon.gunId, killWeapon.weaponId || '');
            this.P.gp += 2;
            sound.playGunUpgrade();
          } else {
            this.addOrb(e.x, e.y, e.xp);
          }
        }
        this.onEnemyDie(e, killWeapon);
      }
    }
    this.E = this.E.filter((e) => e.hp > 0);
    if (this.CT > 0) {
      if (this.HURT <= 0.02) sound.playHurt();
      this.HURT = 0.3;
    }
    this.P.hp -= Math.min(this.CT, 26 * dt) * (1 - this.P.ar);
    this.CT = 0;

    // Enemy bullets
    for (const q of this.EB) {
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.l -= dt;
      if (pointHitsMapStructures(this.stg, q.x, q.y, 12, 0.4)) {
        q.l = 0;
        continue;
      }
      if (this.dashTimer <= 0 && Math.hypot(this.P.x - q.x, this.P.y - q.y) < this.P.r + 5 && this.PZ < 14) {
        const dmg = q.d * (1 - this.P.ar);
        this.P.hp -= dmg;
        q.l = 0;
        this.HURT = 0.3;
        sound.playHurt();
        this.DN.push({ x: this.P.x, y: this.P.y - this.P.r, v: dmg, t: 0.7, p: 1 });
      } else if (!this.pvpMode && this.aiBots.length > 0) {
        for (const bot of this.aiBots) {
          if (!bot.alive || bot.dashTimer > 0 || bot.z >= 10) continue;
          if (Math.hypot(bot.x - q.x, bot.y - q.y) < 18) {
            const dmg = q.d * Math.max(0.25, 1 - bot.ar);
            bot.hp -= dmg;
            bot.hurtT = 0.25;
            q.l = 0;
            this.DN.push({ x: bot.x, y: bot.y - 14, v: dmg, t: 0.6 });
            if (bot.hp <= 0) {
              bot.hp = 0;
              bot.alive = false;
              bot.respawnT = 6.0;
              this.aiDeathOrigins.set(bot.id, {
                x: bot.x,
                y: bot.y,
                z: bot.z,
                ang: bot.ang,
                pitch: bot.pitch,
                t: 0,
              });
              this.spawnCharacterDebris(bot.x, bot.y, bot.z, bot.sk, bot.au, bot.tier, q.vx * 0.25, q.vy * 0.25);
              void this.triggerAiChat('ai_died', `${bot.nk}가 적 탄환에 쓰러짐`);
            }
            break;
          }
        }
      }
    }
    this.EB = this.EB.filter((q) => q.l > 0);

    for (const f of this.F) f.t -= dt;
    this.F = this.F.filter((f) => f.t > 0);
    if (this.bossW > 0) this.bossW -= dt;
    for (const d of this.DN) {
      d.y -= 32 * dt;
      d.t -= dt;
    }
    this.DN = this.DN.filter((d) => d.t > 0);
    if (this.DN.length > 90) this.DN.splice(0, this.DN.length - 90);

    // Orbs
    for (const o of this.O) {
      const dx = this.P.x - o.x;
      const dy = this.P.y - o.y;
      const l = Math.hypot(dx, dy) || 1;
      if (l < this.P.mg) {
        o.x += (dx / l) * 380 * dt;
        o.y += (dy / l) * 380 * dt;
      }
      if (l < this.P.r + 6) {
        const val = o.v;
        o.v = -1;
        this.ORBC++;
        if (!this.TUT) this.recordMissionProgress('orb_collect', 1);
        sound.playOrb();
        if (this.pvpMode) {
          this.P.hp = Math.min(this.P.mx, this.P.hp + 25);
        }
        this.gain(val * this.P.xm);
        continue;
      }
      if (this.aiBots.length > 0 && (!this.inRoom || this.HOSTF) && !this.TUT) {
        for (const bot of this.aiBots) {
          if (!bot.alive) continue;
          const bdx = bot.x - o.x;
          const bdy = bot.y - o.y;
          const bl = Math.hypot(bdx, bdy) || 1;
          if (bl < 110 && (bl < l || l > this.P.mg)) {
            o.x += (bdx / bl) * 320 * dt;
            o.y += (bdy / bl) * 320 * dt;
          }
          if (bl < 20) {
            const val = o.v;
            o.v = -1;
            if (this.pvpMode) {
              bot.hp = Math.min(bot.mx, bot.hp + 28);
              this.aiGainXp(bot, val * 1.4);
            } else {
              this.aiGainXp(bot, val * 1.15);
              this.gain(val * 0.2);
            }
            break;
          }
        }
      }
    }
    this.O = this.O.filter((o) => o.v > 0);

    if (this.banner > 0) this.banner -= dt;
    if (this.killFeed.length > 0) {
      for (const k of this.killFeed) k.t -= dt;
      this.killFeed = this.killFeed.filter((k) => k.t > 0);
    }
    if (this.P.hp <= 0 && !this.over) {
      if (this.pvpMode) {
        this.enterPlayerDeathCam('', '', 0, 0);
        return;
      }
      this.deathOrigin = {
        x: this.P.x,
        y: this.P.y,
        z: this.PZ,
        ang: this.P.ang,
        pitch: this.P.pitch || 0,
      };
      this.deathCamElapsed = 0;
      this.deathCamMode = 'self';
      this.spawnCharacterDebris(this.P.x, this.P.y, this.PZ, this.EQ.s, this.EQ.a, this.P.tier, 0, 0);
      this.over = true;
      this.clearInputs();
      this.rec();
      sound.playGameOver();
      const m = Math.floor(this.t / 60);
      const s = Math.floor(this.t % 60);
      this.showMenu(
        'modal',
        [
          { id: 'retry', label: '다시 도전', primary: true, onClick: () => this.start() },
          { id: 'over-home', label: '메인 화면', onClick: () => this.title() },
        ],
        {
          title: '게임 오버',
          body: `생존 ${m}분 ${s}초 · ${this.kills}킬\nLv.${this.P.lv} · ${G[this.P.tier].n} (${G[this.P.tier].ty})\n최고 기록: ${this.best}킬\n💰 코인 +${this.LAST}`,
        }
      );
    }
  }

  private stepDebrisAndSmoke(dt: number): void {
    for (const sm of this.SM) {
      sm.x += sm.vx * dt;
      sm.y += sm.vy * dt;
      sm.z += sm.vz * dt;
      sm.vx *= 0.94;
      sm.vy *= 0.94;
      sm.life -= dt;
    }
    this.SM = this.SM.filter((sm) => sm.life > 0);

    for (const sh of this.SH) {
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vz -= 620 * dt;
      sh.z += sh.vz * dt;
      if (sh.z < 0) {
        sh.z = 0;
        sh.vz = Math.abs(sh.vz) * 0.4;
        sh.vx *= 0.6;
        sh.vy *= 0.6;
      }
      sh.rot += sh.vr * dt;
      sh.life -= dt;
    }
    this.SH = this.SH.filter((sh) => sh.life > 0);

    for (const d of this.DB) {
      d.life -= dt;
      const floorZ = getMapFloorHeight(this.stg, d.x, d.y, d.z, 2) + Math.max(1.2, d.sy * 0.45);
      if (!d.settled) {
        d.vz -= 980 * dt;
        const drag = Math.exp(-0.65 * dt);
        d.vx *= drag;
        d.vy *= drag;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.x < 4) {
          d.x = 4;
          d.vx = Math.abs(d.vx) * 0.45;
        } else if (d.x > WORLD_W - 4) {
          d.x = WORLD_W - 4;
          d.vx = -Math.abs(d.vx) * 0.45;
        }
        if (d.y < 4) {
          d.y = 4;
          d.vy = Math.abs(d.vy) * 0.45;
        } else if (d.y > WORLD_H - 4) {
          d.y = WORLD_H - 4;
          d.vy = -Math.abs(d.vy) * 0.45;
        }
        d.rx += d.vrx * dt;
        d.ry += d.vry * dt;
        d.rz += d.vrz * dt;
        if (d.z <= floorZ) {
          d.z = floorZ;
          if (d.vz < -52) {
            d.vz = -d.vz * 0.36;
            d.vx *= 0.66;
            d.vy *= 0.66;
            d.vrx *= 0.62;
            d.vry *= 0.62;
            d.vrz *= 0.62;
          } else {
            d.vz = 0;
            d.settled = true;
          }
        }
      } else {
        const slideFric = Math.exp(-9.0 * dt);
        d.vx *= slideFric;
        d.vy *= slideFric;
        d.x = Math.max(4, Math.min(WORLD_W - 4, d.x + d.vx * dt));
        d.y = Math.max(4, Math.min(WORLD_H - 4, d.y + d.vy * dt));
        const angFric = Math.exp(-10.0 * dt);
        d.vrx *= angFric;
        d.vry *= angFric;
        d.vrz *= angFric;
        d.rx += d.vrx * dt;
        d.ry += d.vry * dt;
        d.rz += d.vrz * dt;
        d.restTime += dt;
      }
    }
    this.DB = this.DB.filter((d) => d.restTime < 3.4 && d.life > 0);
  }

  getChatMessages(): ChatMessage[] {
    return this.chatMessages.slice();
  }

  setChatInputActive(active: boolean): void {
    this.chatInputActive = active;
    if (active) {
      this.K = {};
      this.clearInputs();
      if (document.pointerLockElement === this.canvas) {
        try {
          document.exitPointerLock();
        } catch {
          // ignore
        }
      }
    }
  }

  sendPlayerChat(rawText: string): void {
    const text = rawText.trim().slice(0, 100);
    if (!text || !this.started) return;
    const myNick = this.NICK || this.UD || '나';
    const mySenderId = net.getMyPeerId() || this.UD || 'me';
    const msg: ChatMessage = {
      id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: mySenderId,
      senderNick: myNick,
      isAi: false,
      isMe: true,
      text,
      color: '#ffd166',
      ts: Date.now(),
    };
    this.pushChatMessage(msg);
    if (this.inRoom) {
      net.sendRoomChat({
        senderId: mySenderId,
        senderNick: myNick,
        isAi: false,
        text,
        color: msg.color,
      });
    }
    this.handlePlayerFfaChatDiplomacy(text);
    if (this.aiBots.length > 0 && (!this.inRoom || this.HOSTF)) {
      void this.triggerAiChat('player_chat', `${myNick}: ${text}`, true);
    }
  }

  private emitChatUpdate(): void {
    this.onChatUpdate?.(this.chatMessages.slice(), this.chatError);
  }

  private pushChatMessage(msg: ChatMessage): boolean {
    if (this.chatMessages.some((m) => m.id === msg.id)) return false;
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 40) {
      this.chatMessages.splice(0, this.chatMessages.length - 40);
    }
    this.emitChatUpdate();
    return true;
  }

  private stepAmbientAiChat(dt: number): void {
    this.aiAmbientChatT -= dt;
    if (this.aiAmbientChatT <= 0) {
      this.aiAmbientChatT = 10 + Math.random() * 6;
      if (this.started && !this.paused && !this.over && (!this.inRoom || this.HOSTF)) {
        const anyCombat = this.aiBots.some((b) => b.alive && b.hadTarget);
        const anyStealth = this.aiBots.some((b) => b.alive && b.isStealth);
        const roll = Math.random();
        const hint: 'ambient' | 'combat' | 'banter' | 'ambush' =
          anyStealth && roll < 0.25
            ? 'ambush'
            : anyCombat
            ? roll < 0.58
              ? 'combat'
              : 'banter'
            : roll < 0.44
            ? 'banter'
            : 'ambient';
        void this.triggerAiChat(hint);
      }
    }
  }

  private async triggerAiChat(
    eventHint:
      | 'match_start'
      | 'player_chat'
      | 'player_kill'
      | 'ai_kill'
      | 'ai_died'
      | 'gun_evolve'
      | 'ambient'
      | 'combat'
      | 'banter'
      | 'ambush',
    eventDetail = '',
    urgent = false
  ): Promise<void> {
    if (this.aiBots.length === 0 || !this.started || this.over) return;
    if (this.inRoom && !this.HOSTF) return;
    const isPlayerChat = eventHint === 'player_chat';
    if (this.aiChatPendingCount > 0 && !isPlayerChat) return;
    const now = Date.now();
    const minCooldown = isPlayerChat ? 0 : urgent ? 1200 : 5400;
    if (now - this.aiChatLastAt < minCooldown) return;
    this.aiChatPendingCount++;
    this.aiChatPending = true;
    this.aiChatLastAt = now;
    try {
      const isTeam = this.pvpMode && this.isTeamMode();
      const isFfa = this.pvpMode && !isTeam;
      const focusTargetLabel =
        isFfa && this.ffaFocusTargetId && this.ffaFocusUntil > this.t
          ? this.getPvpActorLabel(this.ffaFocusTargetId)
          : undefined;
      const detectRangePx = this.getAiDetectRange();
      const wm = this.getWeatherMeta(this.weatherMode);
      // Shuffle bots order so any AI has a fair random chance to speak/reply
      const shuffledBots = this.aiBots.slice();
      for (let i = shuffledBots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledBots[i], shuffledBots[j]] = [shuffledBots[j], shuffledBots[i]];
      }
      const res = await net.requestAiBotChat({
        mode: this.pvpMode ? 'pvp' : 'coop',
        ...(this.pvpMode
          ? {
              teamMode: isTeam ? 'team' : 'ffa',
              teamASize: this.pvpTeamASize,
              teamBSize: this.pvpTeamBSize,
              teamScores: { ...this.pvpTeamScores },
              ...(focusTargetLabel ? { focusTarget: focusTargetLabel } : {}),
            }
          : {}),
        stageName: ST[this.stg - 1]?.n || '전장',
        weather: this.weatherMode,
        weatherLabel: wm.label,
        detectRangePx,
        bots: shuffledBots.map((b) => ({
          id: b.id,
          nk: b.nk,
          sk: b.sk,
          lv: b.lv,
          k: b.k,
          deaths: b.deaths,
          gunName: G[b.tier]?.n || '권총',
          alive: b.alive,
          hpPct: Math.round((b.hp / Math.max(1, b.mx)) * 100),
          traitLabel: b.trait.traitLabel,
          isStealth: b.isStealth,
          inCombat: b.hadTarget,
          ...(b.targetNick ? { targetNick: b.targetNick } : {}),
          ...(isFfa
            ? {
                isPactAlly: !this.areHostileInPvp('me', b.id),
                pactPartners: this.aiBots
                  .filter((o) => o.id !== b.id && !this.areHostileInPvp(b.id, o.id))
                  .map((o) => o.nk),
              }
            : {}),
          ...(isTeam ? { team: b.team || this.getPeerTeam(b.id) || 'red' } : {}),
        })),
        player: {
          nk: this.NICK || this.UD || '플레이어',
          lv: this.P.lv,
          k: this.kills,
          gunName: G[this.P.tier]?.n || '기본 총',
          alive: this.pvpRespawnT <= 0 && !this.over,
          hpPct: Math.round((this.P.hp / Math.max(1, this.P.mx)) * 100),
          isStealth: this.pvpMode && this.isPlayerHiddenFromAi(),
          ...(isTeam ? { team: this.getMyTeam() } : {}),
        },
        recentChat: this.chatMessages.slice(-8).map((m) => ({
          sender: m.senderNick,
          text: m.text,
          isAi: m.isAi,
        })),
        eventHint,
        eventDetail,
      });
      if (!this.started) return;
      if (res.error) {
        this.chatError = res.error;
        this.emitChatUpdate();
        return;
      }
      this.chatError = null;
      const lines = res.messages || [];
      lines.forEach((line, idx) => {
        const bot = this.aiBots.find((b) => b.id === line.botId) || this.aiBots[0];
        if (!bot || !line.text) return;
        if (isFfa && line.action) {
          if (line.action.type === 'ally_player') {
            this.setFfaPact('me', bot.id, true, 0, true);
          } else if (line.action.type === 'unally_player') {
            this.setFfaPact('me', bot.id, false, 0, true);
          } else if (line.action.type === 'gang_up') {
            const tgt = line.action.targetId || this.ffaFocusTargetId;
            if (tgt && tgt !== bot.id) {
              this.setFfaGangUp(tgt, 'all', true, true);
            }
          } else if (line.action.type === 'clear_gang') {
            this.clearFfaGangUp(true);
          }
        }
        const prof = AI_BOT_PROFILES.find((p) => p.id === bot.id);
        const msg: ChatMessage = {
          id: `ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          senderId: bot.id,
          senderNick: bot.nk,
          isAi: true,
          text: line.text.slice(0, 80),
          color: prof?.color || '#4cc9f0',
          ts: Date.now() + idx * 10,
        };
        const delay = idx === 0 ? 0 : 650 * idx;
        if (delay === 0) {
          this.pushChatMessage(msg);
          if (this.inRoom && this.HOSTF) {
            net.sendRoomChat({
              senderId: msg.senderId,
              senderNick: msg.senderNick,
              isAi: true,
              text: msg.text,
              color: msg.color,
            });
          }
        } else {
          window.setTimeout(() => {
            if (!this.started) return;
            this.pushChatMessage(msg);
            if (this.inRoom && this.HOSTF) {
              net.sendRoomChat({
                senderId: msg.senderId,
                senderNick: msg.senderNick,
                isAi: true,
                text: msg.text,
                color: msg.color,
              });
            }
          }, delay);
        }
      });
    } finally {
      this.aiChatPendingCount = Math.max(0, this.aiChatPendingCount - 1);
      this.aiChatPending = this.aiChatPendingCount > 0;
    }
  }

  private getSpectateCandidates(): string[] {
    const out: string[] = ['self'];
    if (this.deathKillerId) out.push(this.deathKillerId);
    for (const bot of this.aiBots) {
      if (!out.includes(bot.id)) out.push(bot.id);
    }
    if (this.inRoom) {
      const now = Date.now();
      for (const s of this.remoteSmooth.values()) {
        if (now - s.updatedAt <= 5000 && !out.includes(s.peer)) out.push(s.peer);
      }
    }
    return out;
  }

  private cycleDeathSpectate(): void {
    const candidates = this.getSpectateCandidates();
    if (candidates.length <= 1) {
      this.deathCamManual = true;
      this.deathCamMode = 'self';
      return;
    }
    this.deathCamManual = true;
    if (this.deathCamMode === 'self') {
      this.deathCamMode = 'target';
      this.spectateIdx = Math.max(1, Math.min(candidates.length - 1, this.spectateIdx || 1));
    } else {
      const next = (this.spectateIdx + 1) % candidates.length;
      this.spectateIdx = next;
      this.deathCamMode = next === 0 ? 'self' : 'target';
    }
  }

  private buildSpectateCam(): SpectateCamState | null {
    const isRespawn = this.pvpMode && this.pvpRespawnT > 0;
    if (!isRespawn && !this.over) return null;
    if (!this.FPSM && !this.V3) return null;

    const makeSelfFallen = (): SpectateCamState => {
      const fallT = Math.min(1, this.deathCamElapsed / 0.45);
      const ease = 1 - Math.pow(1 - fallT, 2);
      const floorZ = getMapFloorHeight(this.stg, this.deathOrigin.x, this.deathOrigin.y, this.deathOrigin.z, 8);
      const startZ = 17 + this.deathOrigin.z;
      const endZ = 4.6 + floorZ;
      return {
        active: true,
        mode: 'self',
        label: '내 사망 시점 (1인칭)',
        eyeX: this.deathOrigin.x,
        eyeY: this.deathOrigin.y,
        eyeZ: startZ + (endZ - startZ) * ease,
        ang: this.deathOrigin.ang + ease * 0.16,
        pitch: Math.max(-0.95, Math.min(0.6, (this.deathOrigin.pitch || 0) * (1 - ease) - 0.18 * ease)),
        roll: 0.42 * ease,
        hidePeerId: 'local',
        showViewmodel: false,
        sk: this.EQ.s,
        au: this.EQ.a,
        gunTier: this.P.tier,
        slot: this.activeSlot,
        meleeId: this.EQ.m,
        grenadeId: this.EQ.g,
        gunGrade: this.getGunGrade(this.P.tier),
        isMoving: false,
      };
    };

    if (this.over || this.deathCamMode === 'self') {
      return makeSelfFallen();
    }

    const candidates = this.getSpectateCandidates();
    const targetId = candidates[this.spectateIdx] || candidates[1] || 'self';
    if (targetId === 'self') return makeSelfFallen();

    const bot = this.aiBots.find((b) => b.id === targetId);
    if (bot) {
      if (!bot.alive) {
        const deathInfo = this.aiDeathOrigins.get(bot.id) || {
          x: bot.x,
          y: bot.y,
          z: bot.z,
          ang: bot.ang,
          pitch: bot.pitch,
          t: Math.min(1, this.deathCamElapsed),
        };
        const fallT = Math.min(1, deathInfo.t / 0.45);
        const ease = 1 - Math.pow(1 - fallT, 2);
        const floorZ = getMapFloorHeight(this.stg, deathInfo.x, deathInfo.y, deathInfo.z, 8);
        return {
          active: true,
          mode: 'target',
          label: `${sn(bot.nk, 12)} (사망 1인칭)`,
          eyeX: deathInfo.x,
          eyeY: deathInfo.y,
          eyeZ: 17 + deathInfo.z + (4.6 + floorZ - (17 + deathInfo.z)) * ease,
          ang: deathInfo.ang + ease * 0.16,
          pitch: -0.18 * ease,
          roll: 0.42 * ease,
          hidePeerId: bot.id,
          showViewmodel: false,
          sk: bot.sk,
          au: bot.au,
          gunTier: bot.tier,
          slot: bot.slot,
          meleeId: bot.m,
          grenadeId: 'rgn',
          gunGrade: null,
          isMoving: false,
        };
      }
      return {
        active: true,
        mode: 'target',
        label: `${sn(bot.nk, 12)} (1인칭 · ${G[bot.tier]?.n || '총기'})`,
        eyeX: bot.x,
        eyeY: bot.y,
        eyeZ: 17 + bot.z,
        ang: bot.ang,
        pitch: bot.pitch,
        roll: 0,
        hidePeerId: bot.id,
        showViewmodel: true,
        sk: bot.sk,
        au: bot.au,
        gunTier: bot.tier,
        slot: bot.slot,
        meleeId: bot.m,
        grenadeId: 'rgn',
        gunGrade: null,
        isMoving: Math.hypot(bot.vx, bot.vy) > 12,
      };
    }

    const peer = this.remoteSmooth.get(targetId);
    if (peer) {
      if (!peer.alive) {
        const floorZ = getMapFloorHeight(this.stg, peer.x, peer.y, peer.z, 8);
        return {
          active: true,
          mode: 'target',
          label: `${sn(peer.nk || '플레이어', 12)} (사망 1인칭)`,
          eyeX: peer.x,
          eyeY: peer.y,
          eyeZ: 4.8 + floorZ,
          ang: peer.a,
          pitch: -0.16,
          roll: 0.42,
          hidePeerId: peer.peer,
          showViewmodel: false,
          sk: peer.sk,
          au: peer.au,
          gunTier: peer.g,
          slot: peer.slot || 'gun',
          meleeId: peer.m || 'm9',
          grenadeId: 'rgn',
          gunGrade: peer.wg || null,
          isMoving: false,
        };
      }
      return {
        active: true,
        mode: 'target',
        label: `${sn(peer.nk || '플레이어', 12)} (1인칭 · ${G[peer.g]?.n || '총기'})`,
        eyeX: peer.x,
        eyeY: peer.y,
        eyeZ: 17 + peer.z,
        ang: peer.a,
        pitch: peer.pitch,
        roll: 0,
        hidePeerId: peer.peer,
        showViewmodel: true,
        sk: peer.sk,
        au: peer.au,
        gunTier: peer.g,
        slot: peer.slot || 'gun',
        meleeId: peer.m || 'm9',
        grenadeId: 'rgn',
        gunGrade: peer.wg || null,
        isMoving: Math.hypot(peer.vx, peer.vy) > 12,
      };
    }

    return makeSelfFallen();
  }

  // Poxel.io-style blocky voxel human rendering in 2D
  private drawPlayer2D(
    sk: string,
    au: string,
    gi: number,
    x: number,
    y: number,
    a: number,
    s: number,
    T: number,
    anim?: WeaponAnimState,
    grade?: WeaponGrade | null,
    gunSkin?: WeaponSkinId | null
  ): void {
    const ctx = this.ctx;
    const S = SK.find((k) => k.id === sk) || SK[0];
    const A = AU.find((k) => k.id === au) || AU[0];
    const g = G[gi] || G[0];
    const r = 13 * s;
    ctx.save();
    ctx.translate(x, y);
    if (A.k) {
      const c = A.k === 'rainbow' ? `hsl(${(T * 90) % 360},90%,60%)` : A.c || '#fff';
      ctx.fillStyle = c;
      for (let j = 1; j <= 3; j++) {
        ctx.globalAlpha = 0.13;
        ctx.beginPath();
        ctx.arc(0, 0, r * (1.2 + 0.35 * j + 0.06 * Math.sin(T * 4 + j)), 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = c;
      ctx.lineWidth = 2 * s;
      if (A.k === 'flame') {
        for (let j = 0; j < 7; j++) {
          const q = (j / 7) * 6.283 + T * 0.6;
          const h = r * (1.8 + 0.4 * Math.sin(T * 9 + j * 2));
          ctx.beginPath();
          ctx.moveTo(Math.cos(q - 0.2) * r * 1.1, Math.sin(q - 0.2) * r * 1.1);
          ctx.lineTo(Math.cos(q) * h, Math.sin(q) * h);
          ctx.lineTo(Math.cos(q + 0.2) * r * 1.1, Math.sin(q + 0.2) * r * 1.1);
          ctx.fill();
        }
      }
      if (A.k === 'ring') {
        ctx.setLineDash([6 * s, 5 * s]);
        ctx.lineDashOffset = -T * 30;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.7, 0, 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.4, 0, 7);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (A.k === 'spark') {
        const f = Math.floor(T * 14);
        for (let j = 0; j < 5; j++) {
          const q = (((f * 37 + j * 71) % 100) / 100) * 6.283;
          ctx.beginPath();
          ctx.moveTo(Math.cos(q) * r * 1.2, Math.sin(q) * r * 1.2);
          ctx.lineTo(Math.cos(q + 0.12) * r * 1.6, Math.sin(q + 0.12) * r * 1.6);
          ctx.lineTo(Math.cos(q - 0.05) * r * 1.8, Math.sin(q - 0.05) * r * 1.8);
          ctx.lineTo(Math.cos(q + 0.1) * r * 2.2, Math.sin(q + 0.1) * r * 2.2);
          ctx.stroke();
        }
      }
      if (A.k === 'orbit' || A.k === 'rainbow') {
        for (let j = 0; j < 6; j++) {
          const q = (j / 6) * 6.283 + T * 1.4;
          ctx.fillStyle = A.k === 'rainbow' ? `hsl(${(T * 90 + j * 60) % 360},90%,60%)` : c;
          ctx.beginPath();
          ctx.arc(Math.cos(q) * r * 1.8, Math.sin(q) * r * 1.8, 3.2 * s, 0, 7);
          ctx.fill();
        }
      }
      if (A.k === 'halo') {
        ctx.beginPath();
        ctx.ellipse(0, -r * 1.75, r * 0.9, r * 0.28, 0, 0, 7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const d = S.d;
    const e = Math.cos(a);
    const f = Math.sin(a);
    const innCol = S.i || g.c;
    const bob = Math.sin(T * 5) * 0.8 * s;

    // Ground voxel shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(-r * 0.88, r * 0.72, r * 1.76, r * 0.42);

    // Blocky legs & boots (chunky Poxel.io proportions)
    const stepL = Math.sin(T * 10) * 1.6 * s;
    const stepR = -stepL;
    ctx.fillStyle = '#1d222c';
    ctx.fillRect(-r * 0.68, r * 0.42 + stepL * 0.35, r * 0.56, r * 0.54);
    ctx.fillRect(r * 0.12, r * 0.42 + stepR * 0.35, r * 0.56, r * 0.54);

    // Backpack / Oxygen tank behind torso
    ctx.fillStyle = d === 'astro' ? '#e2e8f0' : '#262b38';
    ctx.fillRect(-r * 0.62 - e * r * 0.24, -r * 0.06 + bob, r * 1.24, r * 0.56);

    // Chunky blocky voxel torso + shoulder pauldrons + chest vest
    ctx.fillStyle = S.o;
    ctx.fillRect(-r * 1.02, -r * 0.3 + bob, r * 2.04, r * 0.84);
    ctx.fillStyle = innCol;
    ctx.fillRect(-r * 0.74, -r * 0.24 + bob, r * 1.48, r * 0.72);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-r * 0.74, r * 0.32 + bob, r * 1.48, r * 0.18);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = Math.max(1, 1.1 * s);
    ctx.strokeRect(-r * 1.02, -r * 0.3 + bob, r * 2.04, r * 0.84);

    // Blocky voxel head
    const headCol =
      d === 'ninja' || d === 'robot' || d === 'astro' || d === 'skull' || d === 'cat'
        ? innCol
        : '#f2ccaa';
    const hx = -r * 0.66 + e * r * 0.08;
    const hy = -r * 1.12 + bob + f * r * 0.05;
    const hw = r * 1.32;
    const hh = r * 1.06;
    ctx.fillStyle = headCol;
    ctx.fillRect(hx, hy, hw, hh);
    ctx.strokeRect(hx, hy, hw, hh);

    // Top cap / hair / helmet
    if (!d || d === 'crown') {
      ctx.fillStyle = d === 'crown' ? '#f3c130' : S.o;
      ctx.fillRect(hx - r * 0.04, hy - r * 0.12, hw + r * 0.08, r * 0.32);
    }

    const eye = () => {
      for (const k of [-1, 1]) {
        const ex = k * r * 0.28 + e * r * 0.18;
        const ey = hy + hh * 0.44 + f * r * 0.12;
        ctx.fillStyle = '#fff';
        ctx.fillRect(ex - r * 0.16, ey - r * 0.14, r * 0.32, r * 0.28);
        ctx.fillStyle = '#111622';
        ctx.fillRect(ex - r * 0.08 + e * r * 0.07, ey - r * 0.08 + f * r * 0.05, r * 0.16, r * 0.16);
      }
    };
    if (!d || d === 'crown' || d === 'cat') eye();
    if (d === 'ninja') {
      ctx.fillStyle = '#d64545';
      ctx.fillRect(hx - r * 0.04, hy + r * 0.16, hw + r * 0.08, r * 0.28);
      ctx.fillStyle = '#141720';
      ctx.fillRect(hx + r * 0.12, hy + r * 0.38, hw - r * 0.24, r * 0.34);
      eye();
    }
    if (d === 'robot') {
      ctx.fillStyle = '#4cc9f0';
      ctx.fillRect(hx + r * 0.14, hy + r * 0.28, hw - r * 0.28, r * 0.38);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-r * 0.36 + e * 2.5 * s, hy + r * 0.38, r * 0.22, r * 0.18);
      ctx.fillRect(r * 0.14 + e * 2.5 * s, hy + r * 0.38, r * 0.22, r * 0.18);
      ctx.fillStyle = '#6c7a89';
      ctx.fillRect(-s, hy - r * 0.38, 2 * s, r * 0.38);
      ctx.fillStyle = '#4cc9f0';
      ctx.fillRect(-r * 0.14, hy - r * 0.52, r * 0.28, r * 0.22);
    }
    if (d === 'astro') {
      ctx.fillStyle = '#e8edf5';
      ctx.fillRect(hx - r * 0.06, hy - r * 0.08, hw + r * 0.12, hh * 0.32);
      ctx.fillStyle = 'rgba(18,32,68,.9)';
      ctx.fillRect(hx + r * 0.12 + e * r * 0.1, hy + r * 0.24, hw - r * 0.24, r * 0.52);
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.fillRect(hx + r * 0.2 + e * r * 0.1, hy + r * 0.3, r * 0.28, r * 0.12);
    }
    if (d === 'skull') {
      ctx.fillStyle = '#111';
      ctx.fillRect(-r * 0.4 + e * r * 0.12, hy + r * 0.28, r * 0.28, r * 0.28);
      ctx.fillRect(r * 0.12 + e * r * 0.12, hy + r * 0.28, r * 0.28, r * 0.28);
      ctx.fillRect(-r * 0.08 + e * r * 0.12, hy + r * 0.62, r * 0.16, r * 0.16);
      ctx.fillRect(-r * 0.32 + e * r * 0.12, hy + r * 0.84, r * 0.64, r * 0.1);
    }
    if (d === 'crown') {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-r * 0.56, hy - r * 0.38, r * 1.12, r * 0.26);
      ctx.fillRect(-r * 0.52, hy - r * 0.64, r * 0.24, r * 0.28);
      ctx.fillRect(-r * 0.12, hy - r * 0.72, r * 0.24, r * 0.36);
      ctx.fillRect(r * 0.28, hy - r * 0.64, r * 0.24, r * 0.28);
      ctx.fillStyle = '#2ec4b6';
      ctx.fillRect(-r * 0.08, hy - r * 0.34, r * 0.16, r * 0.16);
    }
    if (d === 'cat') {
      ctx.fillStyle = innCol;
      ctx.fillRect(hx + r * 0.02, hy - r * 0.34, r * 0.34, r * 0.34);
      ctx.fillRect(hx + hw - r * 0.36, hy - r * 0.34, r * 0.34, r * 0.34);
      ctx.fillStyle = '#f48fb1';
      ctx.fillRect(hx + r * 0.1, hy - r * 0.24, r * 0.18, r * 0.2);
      ctx.fillRect(hx + hw - r * 0.28, hy - r * 0.24, r * 0.18, r * 0.2);
      ctx.fillRect(-r * 0.08 + e * r * 0.16, hy + hh * 0.66, r * 0.16, r * 0.12);
    }
    ctx.restore();
    if (anim && (anim.activeSlot === 'melee' || anim.meleeSwingT > 0)) {
      const mId = anim.meleeId || this.EQ.m;
      drawMelee2D(ctx, mId, x, y, a, s, anim.meleeSwingT, { skin: S.o, accent: innCol }, {
        drawT: anim.meleeDrawT,
        trickT: anim.meleeTrickT,
        recoverT: anim.meleeRecoverT,
        combo: anim.meleeCombo,
        grip: anim.meleeGrip,
        trickKind: anim.meleeTrickKind,
        skinId: anim.meleeSkin !== undefined ? anim.meleeSkin : this.getMeleeSkin(mId),
      });
    } else {
      drawGun(
        ctx,
        gi,
        x,
        y,
        a,
        s,
        anim,
        { skin: S.o, accent: innCol },
        grade ?? null,
        T,
        gunSkin !== undefined ? gunSkin : anim?.gunSkin ?? null
      );
    }
  }

  private drawEnemy2D(e: EnemyEntity): void {
    const ctx = this.ctx;
    const r = e.r;
    const a = e.a || 0;
    const T = this.t;
    const sh = e.sh;
    const ph = e.ph || 0;
    ctx.fillStyle = e.f > 0 ? '#fff' : e.c;
    ctx.strokeStyle = 'rgba(0,0,0,.5)';
    ctx.lineWidth = 1.2;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (sh === 'tri') {
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(r * 1.3, 0);
      ctx.lineTo(-r, r * 0.9);
      ctx.lineTo(-r * 0.6, 0);
      ctx.lineTo(-r, -r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.rotate(-a);
    } else if (sh === 'box') {
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.fillRect(-r, r * 0.25, r * 2, r * 0.35);
    } else if (sh === 'hex') {
      ctx.beginPath();
      for (let j = 0; j < 6; j++) {
        const q = (j / 6) * 6.283 + 0.5;
        ctx.lineTo(Math.cos(q) * r * 1.1, Math.sin(q) * r * 1.1);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (sh === 'wing') {
      const w = Math.sin(T * 18 + ph) * 0.5;
      ctx.globalAlpha = 0.6;
      for (const k of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(k * r * 0.9, -r * 0.2, r * 0.9, r * (0.4 + w * 0.3), k * 0.6, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.75, 0, 7);
      ctx.fill();
      ctx.stroke();
    } else if (sh === 'ghost') {
      ctx.beginPath();
      ctx.arc(0, -r * 0.15, r, Math.PI, 0);
      for (let j = 4; j >= 0; j--) ctx.lineTo(-r + j * r * 0.5, r * 0.9 + Math.sin(T * 6 + j + ph) * r * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (sh === 'spike') {
      ctx.beginPath();
      for (let j = 0; j < 16; j++) {
        const q = (j / 16) * 6.283;
        const k = j % 2 ? r * 0.82 : r * 1.25;
        ctx.lineTo(Math.cos(q) * k, Math.sin(q) * k);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (sh === 'blob') {
      ctx.beginPath();
      for (let j = 0; j <= 12; j++) {
        const q = (j / 12) * 6.283;
        const k = r * (1 + 0.12 * Math.sin(T * 5 + j * 1.7 + ph));
        ctx.lineTo(Math.cos(q) * k, Math.sin(q) * k * 0.9);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (sh === 'star') {
      ctx.rotate(T * 1.5);
      ctx.beginPath();
      for (let j = 0; j < 10; j++) {
        const q = (j / 10) * 6.283;
        const k = j % 2 ? r * 0.55 : r * 1.3;
        ctx.lineTo(Math.cos(q) * k, Math.sin(q) * k);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.rotate(-T * 1.5);
    } else if (sh === 'drop') {
      ctx.beginPath();
      ctx.moveTo(0, -r * (1.5 + 0.2 * Math.sin(T * 10 + ph)));
      ctx.quadraticCurveTo(r * 1.1, -r * 0.2, r * 0.8, r * 0.5);
      ctx.arc(0, r * 0.35, r * 0.8, 0, Math.PI);
      ctx.quadraticCurveTo(-r * 1.1, -r * 0.2, 0, -r * 1.5);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
    if (e.hn) {
      ctx.fillStyle = '#e8e0cf';
      for (const k of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(k * r * 0.5, -r * 0.7);
        ctx.lineTo(k * r * 0.9, -r * 1.45);
        ctx.lineTo(k * r * 0.2, -r * 0.95);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#111';
    const ex = Math.cos(a) * r * 0.12;
    const ey = Math.sin(a) * r * 0.12;
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(k * r * 0.3 + ex, -r * 0.15 + ey, r * 0.13, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawMenu(): void {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const T = this.last / 1000;

    if (this.scene === 'codex') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(`총 도감  ${this.cp + 1}/${CODEX_PAGES}`, W / 2, 44);
      const rh = Math.min(76, (H - 250) / 5);
      const cw = W / 4;
      G.forEach((g, gi) => {
        const i = gi - this.cp * 20;
        if (i < 0 || i > 19) return;
        const x = (i % 4) * cw + cw / 2;
        const y = 70 + ((i / 4) | 0) * rh + rh / 2;
        const ok = this.SEEN.has(gi);
        const gr = this.getGunGrade(gi);
        const ct = getGunCsvTier(g);
        const gSkin = this.getGunSkin(gi);
        const bx = x - cw / 2 + 5;
        const by = y - rh / 2 + 4;
        const bw = cw - 10;
        const bh = rh - 8;
        ctx.fillStyle = ct.bg;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = ct.color;
        ctx.lineWidth = ok ? 2.5 : 1.5;
        ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
        // Compact rectangular tier badge (top-left)
        ctx.fillStyle = ct.color;
        ctx.fillRect(bx + 2, by + 2, 24, 13);
        ctx.fillStyle = ct.tier >= 10 || ct.tier === 5 || ct.tier === 6 ? '#0f172a' : '#ffffff';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ct.code, bx + 14, by + 11.5);
        ctx.globalAlpha = ok ? 1 : 0.24;
        const fit = fitGun2D(g, cw - 24, Math.max(18, rh - 30), 0.78);
        drawGun(ctx, gi, x - fit.midX * fit.worldSc, y - 10 - fit.midY * fit.worldSc, 0, fit.drawSc, undefined, undefined, gr, T, gSkin);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'center';
        ctx.fillStyle = ok ? (gr ? GRADE_META[gr].color : ct.color) : '#ff5d73';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(ok ? `#${g.id} ${gr ? `[${gr}] ` : ''}${g.n}` : `#${g.id} [NEW]`, x, y + rh / 2 - 17);
        ctx.fillStyle = '#9aa3b0';
        ctx.font = '10px sans-serif';
        ctx.fillText(`${g.cat} · ${ct.rank}`, x, y + rh / 2 - 5);
      });
      return;
    }

    if (this.scene === 'gunview') {
      const g = G[this.GVI] || G[0];
      const isCustom = this.GVI >= BASE_GUN_COUNT;
      const gGrade = this.getGunGrade(this.GVI);
      const gSkin = this.getGunSkin(this.GVI);
      const ok = isCustom || this.SEEN.has(this.GVI);
      const vh = Math.min(320, H - 340);
      ctx.textAlign = 'center';
      ctx.fillStyle = gGrade ? GRADE_META[gGrade].color : isCustom ? g.c || '#ffd166' : ok ? '#ffd166' : '#ff5d73';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(
        `${gGrade ? `[${gGrade}] ` : ''}${isCustom ? `🎁 ${g.n}` : ok ? `#${g.id} ${g.n}` : `#${g.id} [NEW]`}`,
        W / 2,
        44
      );
      ctx.fillStyle = '#9aa3b0';
      ctx.font = '14px sans-serif';
      ctx.fillText(
        isCustom
          ? `전용 AI 무기 · ${g.ty} · ${g.cal}${gGrade ? ` · ${GRADE_META[gGrade].skinName}` : ''} (${this.GVI - BASE_GUN_COUNT + 1}/${Math.max(1, this.CUSTOM_GUNS.length)})`
          : `${g.cat} · ${g.ty} · ${g.cal}${gGrade ? ` · ${GRADE_META[gGrade].skinName}` : ''} (${this.GVI + 1}/${TOTAL_GUNS})`,
        W / 2,
        68
      );
      if (
        !this.V3 ||
        !this.r3d.showShowcase({
          ctx,
          W,
          H,
          gi: this.GVI,
          rx: 8,
          ry: 84,
          rw: W - 16,
          rh: vh,
          T,
          mode: 0,
          seenHas: ok,
          eqSkin: this.EQ.s,
          eqAura: this.EQ.a,
          gvr: this.GVR,
          grade: gGrade,
          gunSkin: gSkin,
        })
      ) {
        const fit = fitGun2D(g, Math.max(140, W - 64), Math.max(80, vh - 32), 4.6);
        drawGun(ctx, this.GVI, W / 2 - fit.midX * fit.worldSc, 84 + vh * 0.5 - fit.midY * fit.worldSc, 0, fit.drawSc, undefined, undefined, gGrade, T, gSkin);
      }
      // Crisp 16-tier rectangular border & badge around GunView showcase
      const gvTier = getGunCsvTier(g);
      ctx.strokeStyle = gvTier.color;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(8, 84, W - 16, vh);
      ctx.fillStyle = gvTier.color;
      ctx.fillRect(10, 86, 118, 22);
      ctx.fillStyle = gvTier.tier >= 10 || gvTier.tier === 5 || gvTier.tier === 6 ? '#0f172a' : '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${gvTier.code} ${gvTier.name} · ${gvTier.rank}`, 69, 101);
      const maxTextW = Math.max(220, W - 36);
      const wrapCentered = (text: string, startY: number, lineH: number): number => {
        const words = text.split(' ');
        const lines: string[] = [];
        let cur = '';
        for (const w of words) {
          const cand = cur ? `${cur} ${w}` : w;
          if (ctx.measureText(cand).width <= maxTextW) {
            cur = cand;
          } else {
            if (cur) lines.push(cur);
            cur = w;
          }
        }
        if (cur) lines.push(cur);
        lines.forEach((ln, idx) => ctx.fillText(ln, W / 2, startY + idx * lineH));
        return startY + lines.length * lineH;
      };
      ctx.fillStyle = '#fff';
      ctx.font = '13px sans-serif';
      const nextY = wrapCentered(
        ok ? this.gunInfo(this.GVI) : '아직 만나지 못한 총이에요 (만나면 이름이 공개돼요)',
        84 + vh + 18,
        17
      );
      ctx.fillStyle = '#9aa3b0';
      ctx.font = '12px sans-serif';
      wrapCentered(
        ok ? g.desc : '손가락이나 마우스로 드래그하면 총을 돌려볼 수 있어요',
        nextY + 4,
        16
      );
      return;
    }

    if (this.scene === 'shop') {
      const prevSkin = this.shopPreview.s || this.EQ.s;
      const prevAura = this.shopPreview.a || this.EQ.a;
      const prevMelee = this.shopPreview.m || this.EQ.m;
      const prevGrenade = this.shopPreview.g || this.EQ.g;
      const skObj = SK.find((k) => k.id === prevSkin) || SK[0];
      const auObj = AU.find((k) => k.id === prevAura) || AU[0];
      const mwObj = getMeleeById(prevMelee);
      const grObj = getGrenadeById(prevGrenade);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('상점', W / 2, 34);
      if (this.shopTab === 3) {
        const previewSkin = this.shopWeaponSkinPreview;
        const skDef = previewSkin ? WEAPON_SKIN_MAP[previewSkin] || null : null;
        if (this.shopWeaponMode === 'gun') {
          const gi = G[this.shopWeaponGi] ? this.shopWeaponGi : 0;
          const g = G[gi] || G[0];
          const gGrade = this.getGunGrade(gi);
          const eqSkin = this.getGunSkin(gi);
          if (
            !this.V3 ||
            !this.r3d.showShowcase({
              ctx,
              W,
              H,
              gi,
              rx: 12,
              ry: 40,
              rw: W - 24,
              rh: 154,
              T,
              mode: 0,
              seenHas: true,
              eqSkin: this.EQ.s,
              eqAura: this.EQ.a,
              gvr: this.shopRot,
              grade: gGrade,
              gunSkin: previewSkin,
            })
          ) {
            const fit = fitGun2D(g, Math.max(120, W - 64), 120, 3.4);
            drawGun(
              ctx,
              gi,
              W / 2 - fit.midX * fit.worldSc,
              117 - fit.midY * fit.worldSc,
              0,
              fit.drawSc,
              undefined,
              undefined,
              gGrade,
              T,
              previewSkin
            );
          }
          const shTier = getGunCsvTier(g);
          ctx.strokeStyle = shTier.color;
          ctx.lineWidth = 3;
          ctx.strokeRect(12, 40, W - 24, 154);
          ctx.fillStyle = shTier.color;
          ctx.fillRect(14, 42, 74, 18);
          ctx.fillStyle = shTier.tier >= 10 || shTier.tier === 5 || shTier.tier === 6 ? '#0f172a' : '#ffffff';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${shTier.code} · ${shTier.rank}`, 51, 54.5);
          ctx.fillStyle = skDef ? skDef.accentHex : '#e2e8f0';
          ctx.font = 'bold 13px sans-serif';
          const prefix = gi >= BASE_GUN_COUNT ? '🎁 ' : `#${g.id} `;
          ctx.fillText(
            `${prefix}${g.n} · ${skDef ? `${skDef.name} 스킨` : '기본 스킨'}${previewSkin === eqSkin ? ' (적용중)' : ''}`,
            W / 2,
            210
          );
          ctx.fillStyle = '#93c5fd';
          ctx.font = '11px sans-serif';
          ctx.fillText(
            skDef ? `🎨 ${skDef.tagline} · 드래그로 3D 회전 가능` : '🎨 기본 원본/등급 색상 · 드래그로 3D 회전 가능',
            W / 2,
            226
          );
        } else {
          const mw = getMeleeById(this.shopWeaponMeleeId);
          const eqSkin = this.getMeleeSkin(mw.id);
          if (
            !this.V3 ||
            !this.r3d.showShowcase({
              ctx,
              W,
              H,
              gi: 0,
              rx: W / 2 - 125,
              ry: 40,
              rw: 250,
              rh: 154,
              T,
              mode: 3,
              seenHas: true,
              eqSkin: prevSkin,
              eqAura: prevAura,
              eqMelee: mw.id,
              meleeSkin: previewSkin,
              gvr: this.shopRot,
            })
          ) {
            drawMelee2D(
              ctx,
              mw.id,
              W / 2 - 42,
              120,
              Math.sin(T) * 0.14,
              2.1,
              0,
              undefined,
              mw.id === 'balisong'
                ? { trickT: (T % 3.2) / 3.2, trickKind: Math.floor(T / 3.2) % 4, skinId: previewSkin }
                : { skinId: previewSkin }
            );
          }
          ctx.fillStyle = skDef ? skDef.accentHex : '#e2e8f0';
          ctx.font = 'bold 13px sans-serif';
          ctx.fillText(
            `${mw.n} (${mw.ty}) · ${skDef ? `${skDef.name} 스킨` : '기본 스킨'}${previewSkin === eqSkin ? ' (적용중)' : ''}`,
            W / 2,
            210
          );
          ctx.fillStyle = '#93c5fd';
          ctx.font = '11px sans-serif';
          ctx.fillText(
            skDef ? `🎨 ${skDef.tagline} · 드래그로 3D 회전 가능` : '🎨 기본 원본 색상 · 드래그로 3D 회전 가능',
            W / 2,
            226
          );
        }
      } else if (this.shopTab === 4) {
        if (
          !this.V3 ||
          !this.r3d.showShowcase({
            ctx,
            W,
            H,
            gi: 0,
            rx: W / 2 - 125,
            ry: 42,
            rw: 250,
            rh: 170,
            T,
            mode: 4,
            seenHas: true,
            eqSkin: prevSkin,
            eqAura: prevAura,
            eqGrenade: grObj.id,
            gvr: this.shopRot,
          })
        ) {
          ctx.save();
          ctx.translate(W / 2, 124);
          if (grObj.fx === 'shockwave' || grObj.fx === 'redwave') {
            ctx.strokeStyle = grObj.bandColor;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 44 + Math.sin(T * 4) * 5, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = grObj.bodyColor;
          ctx.beginPath();
          ctx.ellipse(0, 4, 24, 28, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = grObj.bandColor;
          ctx.fillRect(-24, -2, 48, 10);
          ctx.restore();
        }
        ctx.fillStyle = grObj.bandColor;
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(
          `${grObj.n}${grObj.id === this.EQ.g ? ' (적용중)' : ''} · 중심 피해 ${grObj.dmg.toLocaleString()} · 반경 ${grObj.radius}`,
          W / 2,
          214
        );
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '11px sans-serif';
        ctx.fillText(grObj.desc, W / 2, 230);
      } else if (this.shopTab === 2) {
        const prevMeleeSkin = this.getMeleeSkin(prevMelee);
        if (
          !this.V3 ||
          !this.r3d.showShowcase({
            ctx,
            W,
            H,
            gi: 0,
            rx: W / 2 - 125,
            ry: 42,
            rw: 250,
            rh: 170,
            T,
            mode: 3,
            seenHas: true,
            eqSkin: prevSkin,
            eqAura: prevAura,
            eqMelee: prevMelee,
            meleeSkin: prevMeleeSkin,
            gvr: this.shopRot,
          })
        ) {
          drawMelee2D(
            ctx,
            prevMelee,
            W / 2 - 42,
            128,
            Math.sin(T) * 0.14,
            2.1,
            0,
            undefined,
            prevMelee === 'balisong'
              ? { trickT: (T % 3.2) / 3.2, trickKind: Math.floor(T / 3.2) % 4, skinId: prevMeleeSkin }
              : { skinId: prevMeleeSkin }
          );
        }
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(
          `${mwObj.n} (${mwObj.ty})${prevMelee === this.EQ.m ? ' (적용중)' : ''} · 피해 ${mwObj.dmg} · 범위 ${mwObj.range}`,
          W / 2,
          226
        );
      } else {
        if (
          !this.V3 ||
          !this.r3d.showShowcase({
            ctx,
            W,
            H,
            gi: 0,
            rx: W / 2 - 125,
            ry: 38,
            rw: 250,
            rh: 156,
            T,
            mode: 2,
            seenHas: true,
            eqSkin: prevSkin,
            eqAura: prevAura,
            gvr: this.shopRot,
          })
        ) {
          this.drawPlayer2D(prevSkin, prevAura, 0, W / 2 - 26, 118, Math.sin(T) * 0.1, 2.4, T);
        }
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(
          `미리보기: ${skObj.n}${prevSkin === this.EQ.s ? ' (적용중)' : ''} · ${auObj.n}${prevAura === this.EQ.a ? ' (적용중)' : ''}`,
          W / 2,
          210
        );
        const focusPassive =
          this.shopTab === 1 ? auObj.passiveDesc || auObj.passiveShort : skObj.passiveDesc || skObj.passiveShort;
        if (focusPassive) {
          ctx.fillStyle = '#93c5fd';
          ctx.font = '11px sans-serif';
          ctx.fillText(`✨ ${this.shopTab === 1 ? auObj.n : skObj.n}: ${focusPassive}`, W / 2, 226);
        }
      }
      return;
    }

    if (this.scene === 'forge') {
      const selGi = G[this.forgeSelectedGi] ? this.forgeSelectedGi : 0;
      const g = G[selGi] || G[0];
      const curGrade = this.getGunGrade(selGi);
      const activeGrade = this.forgePreviewGrade ?? curGrade;
      const activeGunSkin = this.forgePreviewGrade !== null ? null : this.getGunSkin(selGi);
      const isPreview = this.forgePreviewGrade !== null && this.forgePreviewGrade !== curGrade;
      const activeMeta = activeGrade ? GRADE_META[activeGrade] : null;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('⚒️ 대장간', W / 2, 30);

      if (
        !this.V3 ||
        !this.r3d.showShowcase({
          ctx,
          W,
          H,
          gi: selGi,
          rx: 12,
          ry: 38,
          rw: W - 24,
          rh: 156,
          T,
          mode: 0,
          seenHas: true,
          eqSkin: this.EQ.s,
          eqAura: this.EQ.a,
          gvr: this.shopRot,
          grade: activeGrade,
          gunSkin: activeGunSkin,
        })
      ) {
        const fit = fitGun2D(g, Math.max(120, W - 64), 120, 3.4);
        drawGun(ctx, selGi, W / 2 - fit.midX * fit.worldSc, 116 - fit.midY * fit.worldSc, 0, fit.drawSc, undefined, undefined, activeGrade, T, activeGunSkin);
      }

      ctx.fillStyle = activeMeta ? activeMeta.color : '#e2e8f0';
      ctx.font = 'bold 14px sans-serif';
      const prefix = selGi >= BASE_GUN_COUNT ? '🎁 ' : `#${g.id} `;
      const gradeTag = activeGrade ? `[${activeGrade}] ` : '';
      ctx.fillText(
        `${gradeTag}${prefix}${g.n}${isPreview ? ' (미리보기)' : ''}`,
        W / 2,
        209
      );
      ctx.fillStyle = activeMeta ? '#d8b4fe' : '#94a3b8';
      ctx.font = '11px sans-serif';
      ctx.fillText(
        activeMeta
          ? `${activeMeta.skinName} · ${activeMeta.passiveSummary}`
          : '기본 스킨 · 강화 시 은색(1G) → 금색(2G) → 보라(3G) → 물결 FG 스킨 & 패시브 적용',
        W / 2,
        225
      );
      return;
    }

    if (this.scene !== 'menu') return;

    const w = W + 80;
    const h = H + 80;
    for (const m of this.MB) {
      const x = (((m.u * w + m.vx * T) % w) + w) % w - 40;
      const y = (((m.v * h + m.vy * T) % h) + h) % h - 40;
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = m.c;
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const i = Math.floor(T / 1.1) % G.length;
    const g = G[i];
    const showcaseGrade = this.getGunGrade(i);
    const showcaseGunSkin = this.getGunSkin(i);
    const titleY = H * 0.15;
    ctx.font = `bold ${W < 440 ? 34 : 42}px sans-serif`;
    const titleStr = '건 에볼루션';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffd166';
    ctx.fillText(titleStr, W / 2, titleY);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.font = '14px sans-serif';
    ctx.fillText('132종의 실제 화기를 진화시켜 15분을 버텨라', W / 2, titleY + 28);

    const myNickStr = this.UD ? `${sn(this.NICK || this.UD, 12)}` : '게스트';
    drawRankTaggedNick(ctx, myNickStr, this.ACCOUNT_XP, 12, 20, {
      align: 'left',
      fontSize: 13,
      emblemSize: 18,
      nickColor: '#ffffff',
    });

    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`💰 ${this.COINS.toLocaleString()}`, W - 12, 24);
    ctx.textAlign = 'center';

    ctx.shadowColor = showcaseGrade ? GRADE_META[showcaseGrade].color : g.c;
    ctx.shadowBlur = 26;
    if (
      !this.V3 ||
      !this.r3d.showShowcase({
        ctx,
        W,
        H,
        gi: i,
        rx: W / 2 - 170,
        ry: H * 0.32 - 125,
        rw: 340,
        rh: 250,
        T,
        mode: 1,
        seenHas: true,
        eqSkin: this.EQ.s,
        eqAura: this.EQ.a,
        gvr: 0,
        grade: showcaseGrade,
        gunSkin: showcaseGunSkin,
      })
    ) {
      this.drawPlayer2D(
        this.EQ.s,
        this.EQ.a,
        i,
        W / 2 - Math.min(26, g.ml * 0.48),
        H * 0.32,
        Math.sin(T * 1.5) * 0.1,
        3,
        T,
        undefined,
        showcaseGrade,
        showcaseGunSkin
      );
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = showcaseGrade ? GRADE_META[showcaseGrade].color : g.c;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(
      `${showcaseGrade ? `[${showcaseGrade}] ` : ''}${this.SEEN.has(i) ? '' : '[NEW] '}${g.n} · ${g.ty}  (${i + 1}/${G.length})`,
      W / 2,
      H * 0.32 + 58
    );
    const cnt = ST.length;
    const step = Math.min(20, (W - 36) / cnt);
    const py = H * 0.32 + 86;
    for (let j = 0; j < cnt; j++) {
      const px = W / 2 + (j - (cnt - 1) / 2) * step;
      const active = j + 1 === this.stg;
      ctx.fillStyle = active ? ST[j].accent : '#3a425e';
      ctx.beginPath();
      ctx.arc(px, py, active ? 9.5 : 5.5, 0, 7);
      ctx.fill();
      if (active) {
        ctx.fillStyle = '#14182f';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(String(j + 1), px, py + 3.5);
      }
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(`MAP ${this.stg}/${cnt} · ${ST[this.stg - 1].n}`, W / 2, H * 0.32 + 114);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#9aa3b0';
    ctx.fillText(ENM[this.stg - 1].map((d) => d.n).join(' · '), W / 2, H * 0.32 + 132);
  }

  private FBX(): number {
    return this.W - 60;
  }
  private FBY(): number {
    return this.H - 148;
  }
  private JBX(): number {
    return this.W - 142;
  }
  private JBY(): number {
    return this.H - 116;
  }
  private ABX(): number {
    return this.W - 60;
  }
  private ABY(): number {
    return this.H - 234;
  }
  private SBX(): number {
    return this.W - 142;
  }
  private SBY(): number {
    return this.H - 196;
  }
  private MBX(): number {
    return this.W - 216;
  }
  private MBY(): number {
    return this.H - 134;
  }
  private DBX(): number {
    return this.W - 216;
  }
  private DBY(): number {
    return this.H - 208;
  }
  private MUTE_RECT(): { x: number; y: number; w: number; h: number } {
    return { x: this.W - 44, y: 56, w: 32, h: 28 };
  }
  private UPGRADE_RECT(): { x: number; y: number; w: number; h: number } {
    const w = this.W < 560 ? 112 : 148;
    return { x: 12, y: this.H - 52, w, h: 40 };
  }
  private AUTOFIRE_RECT(): { x: number; y: number; w: number; h: number } {
    const u = this.UPGRADE_RECT();
    const w = this.W < 560 ? 86 : 110;
    return { x: u.x + u.w + 6, y: this.H - 52, w, h: 40 };
  }
  private DASH_RECT(): { x: number; y: number; w: number; h: number } {
    const a = this.AUTOFIRE_RECT();
    const w = this.W < 560 ? 74 : 92;
    return { x: a.x + a.w + 6, y: this.H - 52, w, h: 40 };
  }
  private SLOT_RECT(): { x: number; y: number; w: number; h: number } {
    if (this.W < 560) {
      return { x: 12, y: this.H - 98, w: 152, h: 38 };
    }
    const d = this.DASH_RECT();
    return { x: d.x + d.w + 6, y: this.H - 52, w: 146, h: 40 };
  }
  private RELOAD_RECT(): { x: number; y: number; w: number; h: number } {
    if (this.W >= 720) {
      return { x: this.W - 190, y: this.H - 52, w: 130, h: 40 };
    }
    return { x: this.W - 138, y: this.H - 98, w: 126, h: 38 };
  }

  private drawRadar(): void {
    const ctx = this.ctx;
    const cx = this.W - 52;
    const cy = 138;
    const R = 44;
    const s = R / 580;
    const phi = -Math.PI / 2 - this.P.ang;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,20,.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R - 1, 0, 7);
    ctx.clip();
    const q = (x: number, y: number): [number, number] => {
      const dx = x - this.P.x;
      const dy = y - this.P.y;
      return [cx + (dx * cp - dy * sp) * s, cy + (dx * sp + dy * cp) * s];
    };
    const maxSight = this.getMaxSightDist();
    for (const o of this.O) {
      if (Math.hypot(o.x - this.P.x, o.y - this.P.y) > maxSight) continue;
      const k = q(o.x, o.y);
      ctx.fillStyle = '#4cc9f0';
      ctx.fillRect(k[0] - 1, k[1] - 1, 2, 2);
    }
    for (const e of this.E) {
      if (Math.hypot(e.x - this.P.x, e.y - this.P.y) > maxSight) continue;
      const k = q(e.x, e.y);
      ctx.fillStyle = e.boss ? '#ffd166' : '#ff5d73';
      ctx.beginPath();
      ctx.arc(k[0], k[1], e.boss ? 4 : 2.2, 0, 7);
      ctx.fill();
    }
    for (const p of this.allies()) {
      const ax = (p.presence.x ?? 0.5) * WORLD_W;
      const ay = (p.presence.y ?? 0.5) * WORLD_H;
      const pTeam = p.presence.team || this.getPeerTeam(p.peer);
      const isTeamMate = this.isTeamMode() && this.isSameTeam(this.getMyTeam(), pTeam);
      const isFfaAlly = !this.isTeamMode() && this.pvpMode && !this.areHostileInPvp('me', p.peer);
      const isMate = !this.pvpMode || isTeamMate || isFfaAlly;
      const isFocused = this.pvpMode && !this.isTeamMode() && this.ffaFocusTargetId === p.peer && this.ffaFocusUntil > this.t;
      if (p.presence.stealth && !isMate) continue;
      if (!isMate && Math.hypot(ax - this.P.x, ay - this.P.y) > maxSight) continue;
      const k = q(ax, ay);
      ctx.fillStyle = !this.pvpMode
        ? '#4cd964'
        : isFfaAlly
        ? '#4cd964'
        : isFocused
        ? '#fb923c'
        : this.isTeamMode()
        ? pTeam === 'blue'
          ? '#38bdf8'
          : '#ff4d6d'
        : '#ff4d6d';
      ctx.beginPath();
      ctx.arc(k[0], k[1], this.pvpMode ? (isFocused ? 4.2 : 3.5) : 3, 0, 7);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx + 4, cy + 4);
    ctx.closePath();
    ctx.fill();
  }

  private drawScopeOverlay(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const cx = W / 2;
    const cy = H / 2;
    const rad = Math.min(W, H) * 0.36;
    ctx.save();
    ctx.fillStyle = `rgba(4,6,12,${Math.min(0.94, (this.adsAmt - 0.6) * 2.4)})`;
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(cx, cy, rad, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Crisp mil-dot sniper reticle
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(20,255,140,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - rad, cy);
    ctx.lineTo(cx - 10, cy);
    ctx.moveTo(cx + 10, cy);
    ctx.lineTo(cx + rad, cy);
    ctx.moveTo(cx, cy - rad);
    ctx.lineTo(cx, cy - 10);
    ctx.moveTo(cx, cy + 10);
    ctx.lineTo(cx, cy + rad);
    for (let i = 1; i <= 3; i++) {
      const d = i * 24;
      ctx.moveTo(cx - 4, cy + d);
      ctx.lineTo(cx + 4, cy + d);
      ctx.moveTo(cx - d, cy - 4);
      ctx.lineTo(cx - d, cy + 4);
      ctx.moveTo(cx + d, cy - 4);
      ctx.lineTo(cx + d, cy + 4);
    }
    ctx.stroke();

    ctx.fillStyle = this.FAIM ? '#ff4d6d' : '#ff2e4c';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private triggerHitMarker(kind: 'hit' | 'crit' | 'kill'): void {
    if (this.hitMarkerKind === 'kill' && this.hitMarkerT > 0.08 && kind !== 'kill') {
      return;
    }
    if (this.hitMarkerKind === 'crit' && this.hitMarkerT > 0.05 && kind === 'hit') {
      return;
    }
    this.hitMarkerKind = kind;
    this.hitMarkerMaxT = kind === 'kill' ? 0.36 : kind === 'crit' ? 0.21 : 0.16;
    this.hitMarkerT = this.hitMarkerMaxT;
  }

  private drawHitMarker(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    if (this.hitMarkerT <= 0) return;
    const isKill = this.hitMarkerKind === 'kill';
    const isCrit = this.hitMarkerKind === 'crit';
    const prog = 1 - Math.max(0, Math.min(1, this.hitMarkerT / Math.max(0.01, this.hitMarkerMaxT)));
    const ease = 1 - (1 - prog) * (1 - prog);
    const alpha = Math.max(0, 1 - Math.pow(prog, isKill ? 1.5 : 1.7));
    const baseGap = isKill ? 10 : isCrit ? 9 : 8;
    const gap = baseGap + ease * (isKill ? 8 : isCrit ? 5 : 4);
    const len = isKill ? 12 : isCrit ? 9.5 : 8;
    const color = isKill ? '#ff3b5c' : isCrit ? '#ffd166' : '#ffffff';
    const strokeW = isKill ? 2.8 : isCrit ? 2.4 : 2.0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const d0 = gap * 0.7071;
    const d1 = (gap + len) * 0.7071;
    ctx.moveTo(cx - d1, cy - d1);
    ctx.lineTo(cx - d0, cy - d0);
    ctx.moveTo(cx + d0, cy - d0);
    ctx.lineTo(cx + d1, cy - d1);
    ctx.moveTo(cx - d1, cy + d1);
    ctx.lineTo(cx - d0, cy + d0);
    ctx.moveTo(cx + d0, cy + d0);
    ctx.lineTo(cx + d1, cy + d1);
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = strokeW + 1.8;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeW;
    ctx.stroke();
    ctx.restore();
  }

  private drawFpsHud(): void {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const g = G[this.P.tier];
    ctx.save();
    if (this.HURT > 0) {
      const a = Math.min(0.55, this.HURT * 1.8);
      const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7);
      gr.addColorStop(0, 'rgba(255,0,0,0)');
      gr.addColorStop(1, `rgba(255,0,0,${a})`);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);
    }

    if (g.scoped && this.adsAmt > 0.65) {
      this.drawScopeOverlay(ctx, W, H);
    } else {
      const cx = W / 2;
      const cy = H / 2;
      const spreadGap = Math.max(4, (1 - 0.65 * this.adsAmt) * (this.FAIM ? 6 : 11) + this.RC * 28);
      ctx.strokeStyle = this.FAIM ? '#ff4d6d' : this.ADS ? '#ffd166' : 'rgba(255,255,255,.88)';
      ctx.lineWidth = this.ADS ? 2.2 : 1.8;
      ctx.beginPath();
      if (!this.ADS) ctx.arc(cx, cy, spreadGap * 0.7, 0, 7);
      ctx.moveTo(cx - spreadGap - 7, cy);
      ctx.lineTo(cx - spreadGap, cy);
      ctx.moveTo(cx + spreadGap, cy);
      ctx.lineTo(cx + spreadGap + 7, cy);
      ctx.moveTo(cx, cy - spreadGap - 7);
      ctx.lineTo(cx, cy - spreadGap);
      ctx.moveTo(cx, cy + spreadGap);
      ctx.lineTo(cx, cy + spreadGap + 7);
      ctx.stroke();
      if (this.ADS) {
        ctx.fillStyle = this.FAIM ? '#ff4d6d' : '#ffd166';
        ctx.beginPath();
        ctx.arc(cx, cy, 2, 0, 7);
        ctx.fill();
      }
    }
    this.drawHitMarker(ctx, W / 2, H / 2);

    // Touch-only action buttons (strictly hidden on PC)
    if (!this.MOUSE) {
      const fx = this.FBX();
      const fy = this.FBY();
      ctx.fillStyle = this.FIRE ? 'rgba(255,80,100,.6)' : 'rgba(255,255,255,.16)';
      ctx.beginPath();
      ctx.arc(fx, fy, 42, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        this.grenadeAiming
          ? '조준중!'
          : this.activeSlot === 'grenade'
          ? '조준/투척'
          : this.activeSlot === 'melee'
          ? '베기'
          : '발사',
        fx,
        fy + 5
      );

      const jx = this.JBX();
      const jy = this.JBY();
      const remJumps = MAX_JUMPS - this.jumpCount;
      ctx.fillStyle = this.PZ > 0 ? 'rgba(120,200,255,.5)' : 'rgba(255,255,255,.16)';
      ctx.beginPath();
      ctx.arc(jx, jy, 34, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`점프 ${remJumps}`, jx, jy + 4);

      const ax = this.ABX();
      const ay = this.ABY();
      ctx.fillStyle = this.ADS ? 'rgba(255,209,102,.55)' : 'rgba(255,255,255,.16)';
      ctx.beginPath();
      ctx.arc(ax, ay, 30, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('조준', ax, ay + 4);

      const sx = this.SBX();
      const sy = this.SBY();
      ctx.fillStyle = this.sprintToggle ? 'rgba(76,217,100,.55)' : 'rgba(255,255,255,.16)';
      ctx.beginPath();
      ctx.arc(sx, sy, 28, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('달리기', sx, sy + 4);

      const mx = this.MBX();
      const my = this.MBY();
      ctx.fillStyle = this.meleeCd > 0 ? 'rgba(255,255,255,.08)' : 'rgba(255,150,70,.35)';
      ctx.beginPath();
      ctx.arc(mx, my, 27, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('근접', mx, my + 4);

      const dx = this.DBX();
      const dy = this.DBY();
      ctx.fillStyle = this.dashCd > 0 ? 'rgba(255,255,255,.08)' : 'rgba(76,201,240,.35)';
      ctx.beginPath();
      ctx.arc(dx, dy, 27, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(this.dashCd > 0 ? `${this.dashCd.toFixed(1)}` : '대쉬', dx, dy + 4);
    }

    if (this.MOUSE && W >= 560) {
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        '마우스 자유시점 · 좌클릭 발사 · 우클릭 조준 · Shift 달리기 · X 대쉬 · V/E 근접 · Q/1·2 무기전환 · R 장전 · Space 점프·바니홉 · U 진화',
        W / 2,
        H - 72
      );
    }
    this.drawRadar();
    ctx.restore();
  }

  private wrapText(text: string, mw: number): string[] {
    const out: string[] = [];
    for (const para of text.split('\n')) {
      let l = '';
      for (const ch of para) {
        if (this.ctx.measureText(l + ch).width > mw && l) {
          out.push(l);
          l = ch;
        } else {
          l += ch;
        }
      }
      out.push(l);
    }
    return out;
  }

  private drawTut(): void {
    const ctx = this.ctx;
    const st = this.TUTS[this.TS];
    if (!st) return;
    ctx.save();
    ctx.font = '13px sans-serif';
    const ls = this.wrapText(this.FPSA && st.fd ? st.fd : st.d, this.W - 48).slice(0, 6);
    const h = 48 + ls.length * 17 + (st.info ? 16 : 0);
    const x = 10;
    const y = 78;
    const w = this.W - 20;
    const r = 12;
    ctx.fillStyle = 'rgba(10,12,24,.85)';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`🎓 ${st.t}`, 22, y + 22);
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.fillRect(this.W - 100, y + 6, 86, 22);
    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('건너뛰기 ✕', this.W - 57, y + 21);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = '13px sans-serif';
    ls.forEach((l, j) => ctx.fillText(l, 22, y + 44 + j * 17));
    if (st.info) {
      ctx.fillStyle = '#ffd166';
      ctx.textAlign = 'right';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('탭해서 계속 ▶', this.W - 22, y + h - 10);
    }
    if (st.hl) {
      const ur = this.UPGRADE_RECT();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3 + 2 * Math.sin(this.t * 8);
      ctx.strokeRect(ur.x - 4, ur.y - 4, ur.w + 8, ur.h + 8);
    }
    ctx.restore();
  }

  private overlayHUD3D(): void {
    const ctx = this.ctx;
    ctx.save();
    const specCam = this.buildSpectateCam();
    const refX = specCam?.active ? specCam.eyeX : this.P?.x || WORLD_W * 0.5;
    const refY = specCam?.active ? specCam.eyeY : this.P?.y || WORLD_H * 0.5;
    const maxSight = this.getMaxSightDist();
    for (const e of this.E) {
      if (Math.hypot(e.x - refX, e.y - refY) > maxSight) continue;
      if (e.hp < e.mh) {
        const a = this.r3d.projectScreen(e.x, e.y, e.r * 2 + 10, this.W, this.H);
        const b = this.r3d.projectScreen(e.x + e.r, e.y, e.r * 2 + 10, this.W, this.H);
        if (!a || !b) continue;
        const w = Math.max(12, Math.abs(b.x - a.x) * 2);
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillRect(a.x - w / 2, a.y - 2, w, 5);
        ctx.fillStyle = '#ef476f';
        ctx.fillRect(a.x - w / 2, a.y - 2, w * Math.max(0, e.hp / e.mh), 5);
      }
    }
    for (const ms of this.meleeSlashFx) {
      const prog = 1 - Math.max(0, ms.t / ms.maxT);
      const sPt = this.r3d.projectScreen(ms.x, ms.y, 14, this.W, this.H);
      const ePt = this.r3d.projectScreen(ms.x + Math.cos(ms.a) * ms.range, ms.y + Math.sin(ms.a) * ms.range, 14, this.W, this.H);
      if (sPt && ePt) {
        const rad = Math.max(24, Math.hypot(ePt.x - sPt.x, ePt.y - sPt.y));
        const scrAng = Math.atan2(ePt.y - sPt.y, ePt.x - sPt.x);
        ctx.save();
        ctx.globalAlpha = (1 - prog) * 0.85;
        ctx.strokeStyle = ms.c;
        ctx.lineWidth = Math.max(3, 12 * (1 - prog));
        ctx.beginPath();
        ctx.arc(sPt.x, sPt.y, rad * (0.6 + prog * 0.4), scrAng - ms.arc * 0.5, scrAng + ms.arc * 0.5);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (!this.FPSA && this.P && !(this.pvpMode && this.isPlayerHiddenFromAi())) {
      const selfPt = this.r3d.projectScreen(this.P.x, this.P.y, 44 + this.PZ, this.W, this.H);
      if (selfPt) {
        drawRankTaggedNick(ctx, sn(this.NICK || this.UD || '나', 12), this.ACCOUNT_XP, selfPt.x, selfPt.y - 10, {
          align: 'center',
          fontSize: 11,
          emblemSize: 14,
          nickColor: '#ffd166',
        });
      }
    }
    for (const p of this.allies()) {
      const q = p.presence;
      if (q.stealth) continue;
      const qx = (q.x ?? 0.5) * WORLD_W;
      const qy = (q.y ?? 0.5) * WORLD_H;
      if (Math.hypot(qx - refX, qy - refY) > maxSight) continue;
      const a = this.r3d.projectScreen(qx, qy, 44 + (q.pz ?? 0), this.W, this.H);
      if (!a) continue;
      const pTeam = q.team || this.getPeerTeam(p.peer);
      const isTeamMate = this.isTeamMode() && this.isSameTeam(this.getMyTeam(), pTeam);
      const isFfaAlly = !this.isTeamMode() && this.pvpMode && !this.areHostileInPvp('me', p.peer);
      const isMate = isTeamMate || isFfaAlly;
      const isFocused = this.pvpMode && !this.isTeamMode() && this.ffaFocusTargetId === p.peer && this.ffaFocusUntil > this.t;
      const teamColor = pTeam === 'blue' ? '#38bdf8' : '#ff4d6d';
      const nickColor = isMate
        ? '#86efac'
        : isFocused
        ? '#fdba74'
        : this.isTeamMode()
        ? pTeam === 'blue'
          ? '#7dd3fc'
          : '#fda4af'
        : this.pvpMode
        ? '#ff9aa2'
        : '#ffffff';
      const tag = q.invuln
        ? '🛡️ '
        : isMate
        ? isFfaAlly
          ? '🤝 동맹 '
          : '🤝 아군 '
        : isFocused
        ? '🎯 다구리 '
        : this.isTeamMode()
        ? pTeam === 'blue'
          ? '🔵 '
          : '🔴 '
        : this.pvpMode
        ? '⚔️ '
        : '';
      const aiBotObj = p.peer.startsWith('ai-') ? this.aiBots.find((b) => b.id === p.peer) : undefined;
      const traitSuffix = aiBotObj ? ` [${aiBotObj.trait.shortTag}]` : '';
      if (p.peer.startsWith('ai-')) {
        ctx.textAlign = 'center';
        ctx.fillStyle = nickColor;
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`${tag}${sn(q.nk || 'AI', 12)}${traitSuffix}`, a.x, a.y - 8);
      } else {
        drawRankTaggedNick(ctx, `${tag}${sn(q.nk || '플레이어', 12)}`, q.ax ?? 0, a.x, a.y - 11, {
          align: 'center',
          fontSize: 11,
          emblemSize: 14,
          nickColor,
        });
      }
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(a.x - 16, a.y - 4, 32, 4);
      ctx.fillStyle = isMate
        ? '#4cd964'
        : isFocused
        ? '#fb923c'
        : this.isTeamMode()
        ? teamColor
        : this.pvpMode
        ? '#ff4d6d'
        : '#4cd964';
      ctx.fillRect(a.x - 16, a.y - 4, 32 * Math.max(0, Math.min(1, (q.hp ?? 1) / (q.mx || 1))), 4);
    }
    ctx.restore();
  }

  private drawHUD(): void {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const g = G[this.P.tier];
    if (this.FPSA) this.drawFpsHud();

    // Non-FPS tactical aim reticle & mobile fire button
    if (!this.FPSA && (this.ADS || (this.MOUSE && this.FIRE))) {
      ctx.save();
      const rx = this.MX;
      const ry = this.MY;
      ctx.strokeStyle = this.ADS ? '#ffd166' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, this.ADS ? 10 : 13, 0, 7);
      ctx.moveTo(rx - 17, ry);
      ctx.lineTo(rx - 6, ry);
      ctx.moveTo(rx + 6, ry);
      ctx.lineTo(rx + 17, ry);
      ctx.moveTo(rx, ry - 17);
      ctx.lineTo(rx, ry - 6);
      ctx.moveTo(rx, ry + 6);
      ctx.lineTo(rx, ry + 17);
      ctx.stroke();
      ctx.restore();
    }
    if (!this.FPSA && this.hitMarkerT > 0) {
      const hx = this.ADS || (this.MOUSE && this.FIRE) ? this.MX : W / 2;
      const hy = this.ADS || (this.MOUSE && this.FIRE) ? this.MY : H / 2;
      this.drawHitMarker(ctx, hx, hy);
    }
    if (!this.FPSA && !this.MOUSE) {
      if (!this.autoFire || this.activeSlot === 'melee' || this.activeSlot === 'grenade') {
        const fx = this.FBX();
        const fy = this.FBY();
        ctx.fillStyle = this.FIRE ? 'rgba(255,80,100,.6)' : 'rgba(255,255,255,.18)';
        ctx.beginPath();
        ctx.arc(fx, fy, 40, 0, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.5)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          this.grenadeAiming
            ? '조준중!'
            : this.activeSlot === 'grenade'
            ? '조준/투척'
            : this.activeSlot === 'melee'
            ? '베기'
            : '발사',
          fx,
          fy + 5
        );
      }
      const mx = this.MBX();
      const my = this.MBY();
      ctx.fillStyle = this.meleeCd > 0 ? 'rgba(255,255,255,.08)' : 'rgba(255,150,70,.35)';
      ctx.beginPath();
      ctx.arc(mx, my, 27, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('근접', mx, my + 4);
    }

    // Virtual joystick — NEVER rendered on PC (MOUSE === true)
    if (this.js && !this.MOUSE) {
      const dx = this.js.x - this.js.sx;
      const dy = this.js.y - this.js.sy;
      const l = Math.hypot(dx, dy);
      const k = l > 60 ? 60 / l : 1;
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.js.sx, this.js.sy, 60, 0, 7);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.4)';
      ctx.beginPath();
      ctx.arc(this.js.sx + dx * k, this.js.sy + dy * k, 22, 0, 7);
      ctx.fill();
    }

    // Damage numbers
    for (const d of this.DN) {
      ctx.globalAlpha = Math.min(1, d.t * 2);
      ctx.textAlign = 'center';
      ctx.font = (d.k ? 'bold 17px' : 'bold 12px') + ' sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,.65)';
      const tx = String(Math.max(1, Math.round(d.v)));
      const q = this.r3d.active
        ? this.r3d.projectScreen(d.x, d.y, 28 + (0.7 - d.t) * 50, W, H) || { x: -999, y: -999 }
        : { x: d.x - this.cam2X, y: d.y - this.cam2Y };
      ctx.strokeText(tx, q.x, q.y);
      ctx.fillStyle = d.p ? '#ff6b6b' : d.k ? '#ffd166' : '#fff';
      ctx.fillText(tx, q.x, q.y);
    }
    ctx.globalAlpha = 1;

    if (this.TUT) this.drawTut();

    const bs = this.E.find((e) => e.boss);
    if (bs) {
      const bossY = W < 520 ? 74 : 64;
      ctx.fillStyle = 'rgba(255,255,255,.15)';
      ctx.fillRect(12, bossY, W - 24, 12);
      ctx.fillStyle = '#ff4d6d';
      ctx.fillRect(12, bossY, (W - 24) * Math.max(0, bs.hp / bs.mh), 12);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`BOSS Lv.${bs.lv} · ${G[bs.gi ?? 0].n} (${G[bs.gi ?? 0].ty})`, 14, bossY + 25);
    }
    if (this.bossW > 0) {
      ctx.globalAlpha = Math.min(1, this.bossW);
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillStyle = '#ff4d6d';
      ctx.fillText('⚠ BOSS 등장!', W / 2, H * 0.4);
      ctx.globalAlpha = 1;
    }

    // XP Bar
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(0, 0, W, 10);
    ctx.fillStyle = '#4cc9f0';
    ctx.fillRect(0, 0, W * Math.min(1, this.P.xp / this.P.need), 10);

    // Top-left HUD
    const curGunGrade = this.getGunGrade(this.P.tier);
    const compact = W < 540;
    ctx.fillStyle = curGunGrade ? GRADE_META[curGunGrade].color : '#fff';
    ctx.font = compact ? 'bold 13px sans-serif' : 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`S${this.stg} · Lv.${this.P.lv}/120  ${curGunGrade ? `[${curGunGrade}] ` : ''}${g.n}`, 12, 30);

    ctx.fillStyle = 'rgba(255,255,255,.15)';
    ctx.fillRect(12, 40, compact ? 116 : 150, 10);
    ctx.fillStyle = '#ef476f';
    ctx.fillRect(12, 40, (compact ? 116 : 150) * Math.max(0, this.P.hp / this.P.mx), 10);

    const curGunSkin = this.getGunSkin(this.P.tier);
    const curTier = getGunCsvTier(g);
    if (compact) {
      ctx.fillStyle = curTier.bg;
      ctx.fillRect(132, 34, 92, 29);
      ctx.strokeStyle = curTier.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(132, 34, 92, 29);
      const hudFit = fitGun2D(g, 82, 24, 0.9);
      drawGun(ctx, this.P.tier, 178 - hudFit.midX * hudFit.worldSc, 48.5 - hudFit.midY * hudFit.worldSc, 0, hudFit.drawSc, undefined, undefined, curGunGrade, this.t, curGunSkin);
      ctx.fillStyle = curTier.color;
      ctx.fillRect(133, 35, 22, 11);
      ctx.fillStyle = curTier.tier >= 10 || curTier.tier === 5 || curTier.tier === 6 ? '#0f172a' : '#fff';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(curTier.code, 144, 43.5);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,.78)';
      ctx.font = '11px sans-serif';
      ctx.fillText(`${g.cat} · ${g.cal}`, 12, 65);
      const modeTxt = g.fireMode === 'burst' ? '💥 3점사' : g.fireMode === 'auto' ? '⚡ 연사' : '🎯 단발';
      ctx.fillStyle = g.fireMode === 'burst' ? '#f59e0b' : g.fireMode === 'auto' ? '#4cd964' : '#38bdf8';
      ctx.fillText(modeTxt, 12, 80);
    } else {
      ctx.fillStyle = curTier.bg;
      ctx.fillRect(166, 30, 82, 36);
      ctx.strokeStyle = curTier.color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(166, 30, 82, 36);
      const hudFit = fitGun2D(g, 72, 28, 1.02);
      drawGun(ctx, this.P.tier, 207 - hudFit.midX * hudFit.worldSc, 49 - hudFit.midY * hudFit.worldSc, 0, hudFit.drawSc, undefined, undefined, curGunGrade, this.t, curGunSkin);
      ctx.fillStyle = curTier.color;
      ctx.fillRect(168, 32, 24, 12);
      ctx.fillStyle = curTier.tier >= 10 || curTier.tier === 5 || curTier.tier === 6 ? '#0f172a' : '#fff';
      ctx.font = 'bold 8.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(curTier.code, 180, 41);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.font = '12px sans-serif';
      ctx.fillText(`[${curTier.code}·${curTier.rank}] ${g.cat} · ${g.ty} (${g.cal})`, 256, 50);
      const modeTxt = g.fireMode === 'burst' ? '💥 3점사 (Burst)' : g.fireMode === 'auto' ? '⚡ 연사 (Full-Auto)' : '🎯 단발 (Semi-Auto)';
      ctx.fillStyle = g.fireMode === 'burst' ? '#f59e0b' : g.fireMode === 'auto' ? '#4cd964' : '#38bdf8';
      ctx.fillText(modeTxt, 256, 67);
    }

    // Status pills (Sprint / ADS / Multi-Jump pips)
    const statusY = compact ? 80 : 70;
    const remJumps = MAX_JUMPS - this.jumpCount;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    let sx = 12;
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.fillText(`점프`, sx, statusY);
    sx += 28;
    for (let j = 0; j < MAX_JUMPS; j++) {
      ctx.fillStyle = j < remJumps ? '#4cc9f0' : 'rgba(255,255,255,.2)';
      ctx.beginPath();
      ctx.arc(sx + j * 11, statusY - 4, 3.6, 0, 7);
      ctx.fill();
    }
    sx += 18;
    if (this.bhopChain > 0) {
      ctx.fillStyle = '#fde047';
      ctx.fillText(`🐰BHOP×${this.bhopChain}`, sx, statusY);
      sx += 62;
    }
    if (this.sprintAmt > 0.25) {
      ctx.fillStyle = '#4cd964';
      ctx.fillText('⚡달리기', sx, statusY);
      sx += 52;
    }
    if (this.adsAmt > 0.25) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('🎯정밀조준', sx, statusY);
      sx += 62;
    }
    if (this.pvpMode && this.isPlayerHiddenFromAi()) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('🙈은신중', sx, statusY);
    }

    // Top-right HUD: kills, time, coins, mute button
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = compact ? 'bold 13px sans-serif' : 'bold 15px sans-serif';
    ctx.fillText(
      `${this.kills}킬  ${Math.floor(this.t / 60)}:${String(Math.floor(this.t % 60)).padStart(2, '0')} / 15:00`,
      W - 12,
      30
    );
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`💰 ${this.RUN}`, W - 52, 49);

    const mr = this.MUTE_RECT();
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.fillRect(mr.x, mr.y - 20, mr.w, mr.h);
    ctx.textAlign = 'center';
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(sound.isMuted() ? '🔇' : '🔊', mr.x + mr.w / 2, mr.y - 1);

    // Right-side Kill Feed Messages (with weapon icon & name)
    if (this.killFeed.length > 0) {
      const rowH = compact ? 24 : 27;
      const gap = 5;
      let kfY = bs ? (compact ? 114 : 104) : compact ? 70 : 74;
      for (const item of this.killFeed) {
        const age = item.maxT - item.t;
        const slideIn = Math.min(1, age / 0.16);
        const fadeOut = Math.min(1, item.t / 0.5);
        const alpha = slideIn * fadeOut;
        if (alpha <= 0.02) continue;
        const hasWeapon = Boolean(item.weaponSlot);
        const wText = hasWeapon
          ? item.weaponSlot === 'melee'
            ? ` [⚔ ${sn(item.weaponName || getMeleeById(item.weaponId).n, 10)}]`
            : item.weaponSlot === 'grenade'
            ? ` [💣 ${sn(item.weaponName || getGrenadeById(item.weaponId).n, 10)}]`
            : ` [${sn(item.weaponName || G[item.gunId ?? 0]?.n || '총기', 10)}]`
          : '';
        const label = item.boss
          ? `${item.name.startsWith('⚔️') ? item.name : `👑 ${item.name}`} 처치!${wText}`
          : `${item.name}${item.count > 1 ? ` ×${item.count}` : ''} 처치!${wText}`;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = compact ? 'bold 11px sans-serif' : 'bold 12px sans-serif';
        const tw = ctx.measureText(label).width;
        const iconSlotW = hasWeapon ? (compact ? 30 : 34) : 0;
        const boxW = Math.ceil(tw + iconSlotW + (compact ? 26 : 32));
        const slideOff = (1 - slideIn) * 28;
        const bx = W - 12 - boxW + slideOff;
        ctx.fillStyle = item.boss ? 'rgba(62, 24, 18, 0.86)' : 'rgba(12, 16, 26, 0.78)';
        ctx.fillRect(bx, kfY, boxW, rowH);
        ctx.fillStyle = item.color;
        ctx.fillRect(bx + boxW - 3.5, kfY, 3.5, rowH);
        ctx.strokeStyle = item.boss ? 'rgba(255, 209, 102, 0.65)' : 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, kfY + 0.5, boxW - 1, rowH - 1);
        // Color badge dot on left
        ctx.fillStyle = item.color;
        ctx.beginPath();
        ctx.arc(bx + (compact ? 9 : 11), kfY + rowH * 0.5, compact ? 3.2 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        if (hasWeapon) {
          const icX = bx + (compact ? 29 : 33);
          const icY = kfY + rowH * 0.5;
          if (item.weaponSlot === 'melee') {
            const mw = getMeleeById(item.weaponId || 'm9');
            const mFit = fitMelee2D(mw, compact ? 24 : 28, rowH - 6, 1.0);
            drawMelee2D(ctx, mw.id, icX - mFit.midX * mFit.worldSc, icY - mFit.midY * mFit.worldSc, 0, mFit.drawSc, 0, undefined, {
              skinId: this.getMeleeSkin(mw.id),
            });
          } else if (item.weaponSlot === 'grenade') {
            drawGrenade2DIcon(ctx, icX, icY, compact ? 0.74 : 0.84, item.weaponId || 'rgn', this.t);
          } else {
            const kg = G[item.gunId ?? 0];
            if (kg) {
              const gFit = fitGun2D(kg, compact ? 26 : 30, rowH - 6, 0.95);
              drawGun(
                ctx,
                item.gunId ?? 0,
                icX - gFit.midX * gFit.worldSc,
                icY - gFit.midY * gFit.worldSc,
                0,
                gFit.drawSc,
                undefined,
                undefined,
                null,
                this.t,
                this.getGunSkin(item.gunId ?? 0)
              );
            }
          }
        }
        ctx.fillStyle = item.boss ? '#ffd166' : '#f1f5f9';
        ctx.textAlign = 'right';
        ctx.fillText(label, bx + boxW - 9, kfY + rowH * 0.5 + 4);
        ctx.restore();
        kfY += rowH + gap;
      }
    }

    // Bottom buttons: Gun Upgrade [U], Auto-Fire ON/OFF [T], Dash [X], Weapon Slot [Q], Survival Ammo [R], Pause
    ctx.fillStyle = 'rgba(255,255,255,.15)';
    ctx.fillRect(W - 52, H - 52, 40, 40);
    ctx.fillStyle = '#fff';
    ctx.fillRect(W - 41, H - 42, 6, 20);
    ctx.fillRect(W - 29, H - 42, 6, 20);

    const ur = this.UPGRADE_RECT();
    ctx.fillStyle = this.P.gp >= this.gneed() || (this.CUSTOM_GUNS.length > 0 && this.P.tier < BASE_GUN_COUNT) ? '#ffd166' : 'rgba(255,255,255,.15)';
    ctx.fillRect(ur.x, ur.y, ur.w, ur.h);
    ctx.fillStyle = this.P.gp >= this.gneed() || (this.CUSTOM_GUNS.length > 0 && this.P.tier < BASE_GUN_COUNT) ? '#222' : '#aaa';
    ctx.font = compact ? 'bold 11px sans-serif' : 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      this.P.tier >= BASE_GUN_COUNT
        ? '🎁 AI 전용 · [U] 전환'
        : this.P.tier >= TOTAL_GUNS - 1
        ? '최강의 총!'
        : `▲ [U] 진화 ${this.P.gp}/${this.gneed()}`,
      ur.x + ur.w / 2,
      ur.y + 25
    );

    const ar = this.AUTOFIRE_RECT();
    ctx.fillStyle = this.autoFire ? 'rgba(46, 204, 113, 0.28)' : 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(ar.x, ar.y, ar.w, ar.h);
    ctx.strokeStyle = this.autoFire ? '#4cd964' : 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ar.x + 0.5, ar.y + 0.5, ar.w - 1, ar.h - 1);
    ctx.fillStyle = this.autoFire ? '#7dff9b' : '#cbd5e1';
    ctx.font = compact ? 'bold 11px sans-serif' : 'bold 12px sans-serif';
    ctx.fillText(this.autoFire ? '자동발사 ON' : '자동발사 OFF', ar.x + ar.w / 2, ar.y + 25);

    const dr = this.DASH_RECT();
    const dashReady = this.dashCd <= 0;
    ctx.fillStyle = dashReady ? 'rgba(76, 201, 240, 0.25)' : 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(dr.x, dr.y, dr.w, dr.h);
    if (!dashReady) {
      const ratio = 1 - Math.min(1, this.dashCd / Math.max(0.2, 1.6 * (this.passiveDashMult || 1)));
      ctx.fillStyle = 'rgba(76, 201, 240, 0.22)';
      ctx.fillRect(dr.x, dr.y, dr.w * ratio, dr.h);
    }
    ctx.strokeStyle = dashReady ? '#4cc9f0' : 'rgba(255,255,255,.3)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(dr.x + 0.5, dr.y + 0.5, dr.w - 1, dr.h - 1);
    ctx.fillStyle = dashReady ? '#8be9fd' : '#94a3b8';
    ctx.font = compact ? 'bold 11px sans-serif' : 'bold 12px sans-serif';
    ctx.fillText(dashReady ? '⚡ [X] 대쉬' : `대쉬 ${this.dashCd.toFixed(1)}s`, dr.x + dr.w / 2, dr.y + 25);

    const sr = this.SLOT_RECT();
    const mw = getMeleeById(this.EQ.m);
    const gr = getGrenadeById(this.EQ.g);
    const isMelee = this.activeSlot === 'melee';
    const isGrenade = this.activeSlot === 'grenade';
    ctx.fillStyle = isGrenade
      ? 'rgba(56, 189, 248, 0.25)'
      : isMelee
      ? 'rgba(255, 165, 60, 0.28)'
      : 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(sr.x, sr.y, sr.w, sr.h);
    ctx.strokeStyle = isGrenade ? gr.bandColor : isMelee ? '#ff9f43' : 'rgba(255,255,255,.32)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sr.x + 0.5, sr.y + 0.5, sr.w - 1, sr.h - 1);
    ctx.fillStyle = isGrenade ? '#e0f2fe' : isMelee ? '#ffd166' : '#e2e8f0';
    ctx.font = compact ? 'bold 10px sans-serif' : 'bold 11px sans-serif';
    ctx.fillText(
      isGrenade
        ? `💣 ${sn(gr.n, 6)} ×${this.grenadeCount}`
        : isMelee
        ? `⚔ ${sn(mw.n, 6)}`
        : `[1] 총 [2] 칼 [3] 💣×${this.grenadeCount}`,
      sr.x + sr.w / 2,
      sr.y + sr.h / 2 + 4
    );

    if (isMelee) {
      const rr = this.RELOAD_RECT();
      const trickActive = (this.weaponAnim.meleeTrickT || 0) > 0;
      ctx.fillStyle = trickActive ? 'rgba(45, 212, 191, 0.28)' : 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(rr.x, rr.y, rr.w, rr.h);
      ctx.strokeStyle = trickActive ? '#2dd4bf' : 'rgba(255,255,255,.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rr.x + 0.5, rr.y + 0.5, rr.w - 1, rr.h - 1);
      ctx.fillStyle = trickActive ? '#5eead4' : '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      const balisongLabel =
        mw.id === 'balisong'
          ? `🌀 [R] ${BALISONG_TRICK_NAMES[0]} (${(this.weaponAnim.meleeGrip || 'normal') === 'reverse' ? '역' : '정'})`
          : '✨ [R] 무기 돌리기';
      ctx.fillText(balisongLabel, rr.x + rr.w / 2, rr.y + rr.h / 2 + 4);
    } else if (this.survivalMode) {
      const rr = this.RELOAD_RECT();
      const spec = this.getEffectiveMagSpec(g);
      const curAmmo = this.P.ammo ?? spec.mag;
      const maxAmmo = this.P.maxAmmo || spec.mag;
      const isRel = this.reloadTimer > 0;
      ctx.fillStyle = isRel ? 'rgba(255, 209, 102, 0.22)' : curAmmo <= Math.max(1, Math.floor(maxAmmo * 0.25)) ? 'rgba(239, 71, 111, 0.28)' : 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(rr.x, rr.y, rr.w, rr.h);
      if (isRel) {
        const pct = Math.max(0, Math.min(1, 1 - this.reloadTimer / Math.max(0.2, this.reloadDur)));
        ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
        ctx.fillRect(rr.x, rr.y + rr.h - 5, rr.w * pct, 5);
      }
      ctx.strokeStyle = isRel ? '#ffd166' : 'rgba(255,255,255,.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rr.x + 0.5, rr.y + 0.5, rr.w - 1, rr.h - 1);
      ctx.fillStyle = isRel ? '#ffd166' : '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(
        isRel ? '재장전 중...' : `탄약 ${curAmmo}/${maxAmmo} [R]`,
        rr.x + rr.w / 2,
        rr.y + rr.h / 2 + 4
      );
    }

    ctx.font = '11px sans-serif';
    if (this.pvpMode) {
        const myNick = sn(this.NICK || this.UD || '나', 10);
        const myTeam = this.getMyTeam();
        const allRows = [
          {
            id: 'me',
            nk: `${myNick} (나)`,
            k: this.kills,
            lv: this.P.lv,
            me: true,
            ax: this.ACCOUNT_XP,
            isAi: false,
            team: myTeam,
            diploTag: !this.isTeamMode() && this.ffaFocusTargetId === 'me' && this.ffaFocusUntil > this.t ? '🎯 ' : '',
          },
          ...this.allies().map((p) => {
            const ffaAlly = !this.isTeamMode() && !this.areHostileInPvp('me', p.peer);
            const ffaTarget = !this.isTeamMode() && this.ffaFocusTargetId === p.peer && this.ffaFocusUntil > this.t;
            return {
              id: p.peer,
              nk: sn(p.presence.nk || '상대', 10),
              k: p.presence.k ?? 0,
              lv: p.presence.lv ?? 1,
              me: false,
              ax: p.presence.ax ?? 0,
              isAi: p.peer.startsWith('ai-'),
              team: p.presence.team || this.getPeerTeam(p.peer) || 'red',
              diploTag: ffaAlly ? '🤝 ' : ffaTarget ? '🎯 ' : '',
            };
          }),
        ];
        if (this.isTeamMode()) {
          const redRows = allRows.filter((r) => r.team === 'red').sort((a, b) => b.k - a.k).slice(0, 4);
          const blueRows = allRows.filter((r) => r.team === 'blue').sort((a, b) => b.k - a.k).slice(0, 4);
          const pvpRoomLabel = this.inRoom ? `방 ${this.RCODE}` : 'AI 대전';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(10,14,28,0.68)';
          ctx.fillRect(W / 2 - 150, 8, 300, 26);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(W / 2 - 150, 8, 300, 26);
          ctx.font = 'bold 13px sans-serif';
          ctx.fillStyle = '#ff6b6b';
          ctx.fillText(`🔴 RED ${this.pvpTeamScores.red}`, W / 2 - 78, 25);
          ctx.fillStyle = '#ffd166';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(`${this.pvpTeamASize}v${this.pvpTeamBSize} · ${pvpRoomLabel}`, W / 2, 25);
          ctx.font = 'bold 13px sans-serif';
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(`${this.pvpTeamScores.blue} BLUE 🔵`, W / 2 + 78, 25);

          const rowStep = 13;
          redRows.forEach((row, j) => {
            ctx.textAlign = 'right';
            ctx.fillStyle = row.me ? '#ffd166' : 'rgba(255,190,196,.92)';
            ctx.font = row.me ? 'bold 11px sans-serif' : '11px sans-serif';
            ctx.fillText(`${row.nk} · ${row.k}킬`, W / 2 - 16, 48 + j * rowStep);
          });
          blueRows.forEach((row, j) => {
            ctx.textAlign = 'left';
            ctx.fillStyle = row.me ? '#ffd166' : 'rgba(186,230,253,.92)';
            ctx.font = row.me ? 'bold 11px sans-serif' : '11px sans-serif';
            ctx.fillText(`${row.nk} · ${row.k}킬`, W / 2 + 16, 48 + j * rowStep);
          });
        } else {
          const board = allRows.sort((a, b) => b.k - a.k).slice(0, 7);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffd166';
          ctx.font = 'bold 11px sans-serif';
          const pvpRoomLabel = this.inRoom ? `방 ${this.RCODE}` : 'AI 대전';
          ctx.fillText(`⚔️ 개인전 PvP · ${pvpRoomLabel} (${board.length}명 · ESC 동맹/다구리)`, W / 2, 24);
          const rowStep = board.length > 4 ? 13 : 15;
          board.forEach((row, j) => {
            if (row.isAi) {
              ctx.textAlign = 'center';
              ctx.fillStyle = row.diploTag === '🤝 ' ? '#86efac' : row.diploTag === '🎯 ' ? '#fdba74' : 'rgba(255,255,255,.85)';
              ctx.font = '11px sans-serif';
              ctx.fillText(`${j + 1}. ${row.diploTag}${row.nk} · ${row.k}킬`, W / 2, 39 + j * rowStep);
            } else {
              drawRankTaggedNick(ctx, `${j + 1}. ${row.diploTag}${row.nk} · ${row.k}킬`, row.ax, W / 2, 39 + j * rowStep, {
                align: 'center',
                fontSize: 11,
                emblemSize: 13,
                nickColor: row.me ? '#ffd166' : 'rgba(255,255,255,.9)',
              });
            }
          });
        }
      if (this.pvpInvulnT > 0) {
        ctx.fillStyle = '#4cc9f0';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(`🛡️ 스폰 보호 ${this.pvpInvulnT.toFixed(1)}s`, W / 2, H * 0.24);
      }
      if (this.pvpRespawnT > 0) {
        const edgeGrad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
        edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
        edgeGrad.addColorStop(1, 'rgba(140,12,24,0.45)');
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, W, H);

        const camInfo = this.buildSpectateCam();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(12,16,32,0.78)';
        const topW = Math.min(340, W - 40);
        const topY = Math.max(106, H * 0.16);
        ctx.fillRect(W / 2 - topW / 2, topY, topW, 56);
        ctx.strokeStyle = 'rgba(255,107,107,0.85)';
        ctx.lineWidth = 2;
        ctx.strokeRect(W / 2 - topW / 2, topY, topW, 56);
        ctx.fillStyle = '#ff6b6b';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(`💀 처치됨! · ${this.pvpRespawnT.toFixed(1)}초 후 부활`, W / 2, topY + 25);
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(
          this.deathKillerNick ? `처치자: ${this.deathKillerNick}` : '산산조각 1인칭 시점 관전 중',
          W / 2,
          topY + 45
        );

        const swW = Math.min(330, W - 36);
        const swH = 34;
        const swX = W / 2 - swW / 2;
        const swY = H - 96;
        this.spectateSwitchRect = { x: swX, y: swY, w: swW, h: swH };
        ctx.fillStyle = 'rgba(12,16,32,0.82)';
        ctx.fillRect(swX, swY, swW, swH);
        ctx.strokeStyle = '#4cc9f0';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(swX, swY, swW, swH);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`🎥 ${camInfo?.label || '1인칭 시점'} · [Space/클릭 전환]`, W / 2, swY + 21);
      } else {
        this.spectateSwitchRect = null;
      }
    } else {
      this.allies()
        .slice(0, 3)
        .forEach((p, j) => {
          const q = p.presence;
          if (p.peer.startsWith('ai-')) {
            ctx.fillStyle = 'rgba(255,255,255,.85)';
            ctx.fillText(`● ${sn(q.nk || 'AI', 14)} Lv.${q.lv ?? 1} · ${q.k ?? 0}킬`, W / 2, H - 108 + j * 14);
          } else {
            drawRankTaggedNick(ctx, `${sn(q.nk || '친구', 12)} Lv.${q.lv ?? 1} · ${q.k ?? 0}킬`, q.ax ?? 0, W / 2, H - 108 + j * 15, {
              align: 'center',
              fontSize: 11,
              emblemSize: 13,
              nickColor: 'rgba(255,255,255,.9)',
            });
          }
        });
    }

    if (!this.TUT) {
      this.drawMinimap(Boolean(bs));
    }

    if (this.banner > 0) {
      ctx.globalAlpha = Math.min(1, this.banner);
      ctx.textAlign = 'center';
      ctx.font = 'bold 28px sans-serif';
      const boxW = Math.min(280, Math.max(150, W - 70));
      const boxH = 74;
      const boxX = W / 2 - boxW / 2;
      const boxY = H * 0.28 + 14;
      if (this.bannerSlot === 'melee') {
        const mw = getMeleeById(this.bannerWeaponId || this.EQ.m || 'm9');
        const colM = mw.c || '#ff9f43';
        ctx.fillStyle = colM;
        ctx.fillText(this.bannerT, W / 2, H * 0.28);
        ctx.fillStyle = 'rgba(28, 18, 10, 0.9)';
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = colM;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(boxX, boxY, boxW, boxH);
        ctx.fillStyle = colM;
        ctx.fillRect(boxX + 2, boxY + 2, 54, 16);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText('⚔ 근접무기', boxX + 29, boxY + 13.5);
        const mFit = fitMelee2D(mw, boxW - 32, boxH - 18, 2.3);
        drawMelee2D(
          ctx,
          mw.id,
          W / 2 - mFit.midX * mFit.worldSc,
          boxY + boxH * 0.56 - mFit.midY * mFit.worldSc,
          0,
          mFit.drawSc,
          0,
          undefined,
          { skinId: this.getMeleeSkin(mw.id) }
        );
        ctx.fillStyle = colM;
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(`⚔ ${this.bannerWeaponName || mw.n} · ${mw.ty}`, W / 2, boxY + boxH + 22);
      } else if (this.bannerSlot === 'grenade') {
        const gr = getGrenadeById(this.bannerWeaponId || this.EQ.g || 'rgn');
        const colG = gr.bandColor || '#38bdf8';
        ctx.fillStyle = colG;
        ctx.fillText(this.bannerT, W / 2, H * 0.28);
        ctx.fillStyle = 'rgba(12, 20, 34, 0.92)';
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = colG;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(boxX, boxY, boxW, boxH);
        ctx.fillStyle = colG;
        ctx.fillRect(boxX + 2, boxY + 2, 50, 16);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText('💣 수류탄', boxX + 27, boxY + 13.5);
        drawGrenade2DIcon(ctx, W / 2, boxY + boxH * 0.56, 2.35, gr.id, this.t);
        ctx.fillStyle = colG;
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(`💣 ${this.bannerWeaponName || gr.n} · ${gr.ty}`, W / 2, boxY + boxH + 22);
      } else {
        const banGunIdx = G[this.bannerG] ? this.bannerG : 0;
        const banGun = G[banGunIdx];
        const banGrade = this.getGunGrade(banGunIdx);
        const banTier = getGunCsvTier(banGun);
        ctx.fillStyle = banGrade ? GRADE_META[banGrade].color : banTier.color;
        ctx.fillText(this.bannerT, W / 2, H * 0.28);
        ctx.fillStyle = banTier.bg;
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = banTier.color;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(boxX, boxY, boxW, boxH);
        ctx.fillStyle = banTier.color;
        ctx.fillRect(boxX + 2, boxY + 2, 42, 16);
        ctx.fillStyle = banTier.tier >= 10 || banTier.tier === 5 || banTier.tier === 6 ? '#0f172a' : '#fff';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`${banTier.code}·${banTier.rank}`, boxX + 23, boxY + 13.5);
        const banFit = fitGun2D(banGun, boxW - 24, boxH - 14, 2.2);
        drawGun(
          ctx,
          banGunIdx,
          W / 2 - banFit.midX * banFit.worldSc,
          boxY + boxH * 0.54 - banFit.midY * banFit.worldSc,
          0,
          banFit.drawSc,
          undefined,
          undefined,
          banGrade,
          this.t,
          this.getGunSkin(banGunIdx)
        );
        const gunTitle = this.bannerWeaponName || banGun.n;
        ctx.fillStyle = banTier.color;
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(
          `${banGrade ? `[${banGrade}] ` : ''}${gunTitle} · [${banTier.code} ${banTier.name}] ${banGun.cat}`,
          W / 2,
          boxY + boxH + 22
        );
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawMinimap(hasBossBar: boolean): void {
    if (!this.P) return;
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    const compact = W < 540;
    const mmW = compact ? 104 : 132;
    const mmH = Math.round(mmW * (WORLD_H / WORLD_W));
    const mmX = 12;
    const mmY = hasBossBar ? (compact ? 114 : 106) : compact ? 92 : 88;
    if (mmY + mmH + 20 > H - (compact ? 108 : 66)) return;

    const sx = mmW / WORLD_W;
    const sy = mmH / WORLD_H;
    const maxSight = this.getMaxSightDist();
    const stLayout = getStageStructures(this.stg);
    const wm = this.getWeatherMeta();

    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 24, 0.72)';
    ctx.fillRect(mmX, mmY, mmW, mmH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(mmX, mmY, mmW, mmH);
    ctx.clip();

    // Structures & Mountains on Minimap
    ctx.fillStyle = 'rgba(148, 163, 184, 0.34)';
    for (const bx of stLayout.boxes) {
      ctx.fillRect(mmX + bx.x0 * sx, mmY + bx.z0 * sy, Math.max(1.5, (bx.x1 - bx.x0) * sx), Math.max(1.5, (bx.z1 - bx.z0) * sy));
    }
    ctx.fillStyle = 'rgba(180, 152, 118, 0.56)';
    for (const m of stLayout.mountains) {
      ctx.beginPath();
      ctx.ellipse(mmX + m.x * sx, mmY + m.z * sy, Math.max(1.6, m.rx * sx), Math.max(1.6, m.rz * sy), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Half-map sight limit shroud + circle on minimap
    const px = mmX + this.P.x * sx;
    const py = mmY + this.P.y * sy;
    const sightR = maxSight * sx;
    ctx.fillStyle = 'rgba(4, 7, 15, 0.48)';
    ctx.beginPath();
    ctx.rect(mmX, mmY, mmW, mmH);
    ctx.arc(px, py, sightR, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(px, py, sightR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Visible-range enemies
    for (const e of this.E) {
      if (e.hp <= 0 || Math.hypot(e.x - this.P.x, e.y - this.P.y) > maxSight) continue;
      ctx.fillStyle = e.boss ? '#ffd166' : '#ff4d6d';
      ctx.beginPath();
      ctx.arc(mmX + e.x * sx, mmY + e.y * sy, e.boss ? 2.6 : 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of this.allies()) {
      const q = p.presence;
      const ax = (q.x ?? 0.5) * WORLD_W;
      const ay = (q.y ?? 0.5) * WORLD_H;
      const pTeam = q.team || this.getPeerTeam(p.peer);
      const isMate = !this.pvpMode || !this.areHostileInPvp('me', p.peer);
      const isFocused = this.pvpMode && !this.isTeamMode() && this.ffaFocusTargetId === p.peer && this.ffaFocusUntil > this.t;
      if (q.stealth && !isMate) continue;
      if (!isMate && !isFocused && Math.hypot(ax - this.P.x, ay - this.P.y) > maxSight) continue;
      ctx.fillStyle = isMate ? '#4cd964' : isFocused ? '#fb923c' : pTeam === 'blue' ? '#38bdf8' : '#ff4d6d';
      ctx.beginPath();
      ctx.arc(mmX + ax * sx, mmY + ay * sy, isFocused ? 2.8 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player dot & facing tick
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(this.P.ang) * 7, py + Math.sin(this.P.ang) * 7);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(mmX + 0.5, mmY + 0.5, mmW - 1, mmH - 1);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${wm.icon} ${wm.label}`, mmX + 4, mmY + mmH + 12);
    ctx.restore();
  }

  private draw(): void {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    this.FPSA = !!(this.started && this.V3 && this.V3OK && this.FPSM);
    this.canvas.style.cursor =
      this.FPSA && !this.paused && !this.over && this.MOUSE
        ? 'none'
        : !this.FPSA && this.started && !this.paused && !this.over && this.ADS
        ? 'crosshair'
        : 'default';

    if (this.started && this.P && this.V3 && this.V3OK) {
      const isMoving = !!(
        this.js ||
        this.K.KeyW ||
        this.K.KeyS ||
        this.K.KeyA ||
        this.K.KeyD ||
        this.K.ArrowUp ||
        this.K.ArrowDown
      );
      const combinedB: BulletEntity[] =
        this.pvpMode && this.remoteBullets.length > 0
          ? [
              ...this.B,
              ...this.remoteBullets.map((rb) => ({
                x: rb.x,
                y: rb.y,
                z: rb.z,
                vx: rb.vx,
                vy: rb.vy,
                vz: rb.vz,
                d: 0,
                k: 0,
                p: 0,
                l: rb.l,
                h: new Set<EnemyEntity>(),
                c: rb.c,
                w: rb.w,
                bl: rb.expl,
                kind: rb.kind,
                knock: 0,
                homing: 0,
                hitSlow: 0,
                trail: rb.trail,
                projShape: rb.projShape,
                projParts: rb.projParts,
                projColor: rb.projColor,
                projScale: rb.projScale,
                projSpin: rb.projSpin,
                projTrail: rb.projTrail,
                projTraits: rb.projTraits,
              })),
            ]
          : this.B;
      const spectateCam = this.buildSpectateCam();
      this.r3d.drawWorld({
        ctx,
        W,
        H,
        stg: this.stg,
        fpsActive: this.FPSA,
        P: this.P,
        EQ: this.EQ,
        PZ: this.PZ,
        RC: this.RC,
        adsAmt: this.adsAmt,
        sprintAmt: this.sprintAmt,
        anim: this.weaponAnim,
        t: this.t,
        isMoving,
        E: this.E,
        B: combinedB,
        EB: this.EB,
        O: this.O,
        F: this.F,
        SH: this.SH,
        SM: this.SM,
        SB: this.SB,
        DB: this.DB,
        AQ: this.AQ,
        allies: this.allies(),
        gunGrades: this.GUN_GRADES,
        weaponSkins: this.WEAPON_SKINS,
        drawHUD: () => this.drawHUD(),
        overlayHUD: () => this.overlayHUD3D(),
        names: this.NMS,
        effectScale: this.perf.getEffectScale(),
        grenadeAim: this.grenadeAiming ? this.computeGrenadeAimPreview() : null,
        spectateCam,
        weather: this.weatherMode,
      });
      return;
    }

    this.r3d.active = false;
    const stCur = ST[this.stg - 1] || ST[0];
    const atmo2d = this.started ? getWeatherAtmosphere(stCur.theme, this.weatherMode) : null;
    const pal2d = atmo2d?.pal || null;
    const toCss = (c: [number, number, number]) =>
      `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
    ctx.fillStyle = pal2d ? toCss(pal2d.outerGround) : '#141830';
    ctx.fillRect(0, 0, W, H);

    if (!this.started) {
      ctx.strokeStyle = 'rgba(255,255,255,.04)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < W; x += 40) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = 0; y < H; y += 40) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
      this.drawMenu();
      return;
    }

    if (!this.P || !pal2d) return;

    // 2D World Camera Transform (+ firing recoil shake)
    ctx.save();
    const s2x = this.shake2d > 0.1 ? (Math.random() - 0.5) * this.shake2d : 0;
    const s2y = this.shake2d > 0.1 ? (Math.random() - 0.5) * this.shake2d : 0;
    ctx.translate(-this.cam2X + s2x, -this.cam2Y + s2y);

    ctx.fillStyle = toCss(pal2d.groundA);
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Organic ground patches & realistic roads/paths in 2D mode
    for (let px = 0; px < WORLD_W; px += 160) {
      for (let py = 0; py < WORLD_H; py += 160) {
        const s = Math.sin(px * 0.017 + py * 0.023 + this.stg * 1.7);
        if (s > 0.15) {
          ctx.fillStyle = toCss(s > 0.55 ? pal2d.groundPatch : pal2d.groundB);
          ctx.beginPath();
          ctx.ellipse(px + 80, py + 80, 68 + s * 20, 52 + s * 16, s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    const isUrban2d = stCur.theme === 'city' || stCur.theme === 'factory' || stCur.theme === 'cyber' || stCur.theme === 'space';
    ctx.fillStyle = toCss(pal2d.road);
    if (isUrban2d) {
      ctx.fillRect(WORLD_W * 0.5 - 88, 0, 176, WORLD_H);
      ctx.fillRect(0, WORLD_H * 0.5 - 88, WORLD_W, 176);
      ctx.fillStyle = toCss(pal2d.roadLine);
      for (let y = 60; y < WORLD_H - 60; y += 110) {
        if (Math.abs(y - WORLD_H * 0.5) < 110) continue;
        ctx.fillRect(WORLD_W * 0.5 - 3, y, 6, 48);
      }
      for (let x = 60; x < WORLD_W - 60; x += 110) {
        if (Math.abs(x - WORLD_W * 0.5) < 110) continue;
        ctx.fillRect(x, WORLD_H * 0.5 - 3, 48, 6);
      }
    } else {
      ctx.save();
      ctx.strokeStyle = toCss(pal2d.road);
      ctx.lineWidth = 84;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = 0; x <= WORLD_W; x += 120) {
        const y = WORLD_H * 0.5 + Math.sin((x / WORLD_W) * Math.PI * 2 + this.stg) * 145;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.beginPath();
      for (let y = 0; y <= WORLD_H; y += 120) {
        const x = WORLD_W * 0.5 + Math.cos((y / WORLD_H) * Math.PI * 2 + this.stg * 0.7) * 130;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = toCss(pal2d.wall);
    ctx.lineWidth = 14;
    ctx.strokeRect(-7, -7, WORLD_W + 14, WORLD_H + 14);

    // 2D Walkable Map Structures (ramps, stairs, crates, elevated decks & bridges)
    const stLayout = getStageStructures(this.stg);
    const matFill: Record<string, string> = {
      concrete: '#5d6573',
      metal: '#485668',
      wood: '#7a5436',
      stone: '#666b64',
      sandstone: '#b89460',
      ice: '#76c4e8',
      basalt: '#3c3a44',
      neon: '#222b48',
      crystal: '#49a8cc',
      marble: '#dcd9d0',
      coral: '#c45b74',
      void: '#2a2244',
    };
    for (const rmp of stLayout.ramps) {
      const rw = rmp.x1 - rmp.x0;
      const rz = rmp.z1 - rmp.z0;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(rmp.x0 + 4, rmp.z0 + 5, rw, rz);
      ctx.fillStyle = rmp.bodyCol ? toCss(rmp.bodyCol) : matFill[rmp.mat] || '#5b6370';
      ctx.fillRect(rmp.x0, rmp.z0, rw, rz);
      ctx.strokeStyle = rmp.trimCol ? toCss(rmp.trimCol) : 'rgba(255,255,255,0.26)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(rmp.x0, rmp.z0, rw, rz);
      const steps = Math.max(3, rmp.stairs || 5);
      ctx.strokeStyle = 'rgba(0,0,0,0.34)';
      ctx.lineWidth = 1.4;
      for (let sIdx = 1; sIdx < steps; sIdx++) {
        const u = sIdx / steps;
        ctx.beginPath();
        if (rmp.dir === '+x' || rmp.dir === '-x') {
          const sx = rmp.x0 + rw * u;
          ctx.moveTo(sx, rmp.z0 + 2);
          ctx.lineTo(sx, rmp.z1 - 2);
        } else {
          const sy = rmp.z0 + rz * u;
          ctx.moveTo(rmp.x0 + 2, sy);
          ctx.lineTo(rmp.x1 - 2, sy);
        }
        ctx.stroke();
      }
    }
    for (const bx of stLayout.boxes) {
      const bw = bx.x1 - bx.x0;
      const bh = bx.z1 - bx.z0;
      const elev = Math.min(26, bx.h1 * 0.28);
      ctx.fillStyle = bx.role === 'bridge' ? 'rgba(0,0,0,0.36)' : 'rgba(0,0,0,0.28)';
      ctx.fillRect(bx.x0 + elev * 0.45, bx.z0 + elev * 0.55, bw, bh);
      ctx.fillStyle = bx.bodyCol ? toCss(bx.bodyCol) : matFill[bx.mat] || '#5b6370';
      ctx.fillRect(bx.x0, bx.z0, bw, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(bx.x0 + 3, bx.z0 + 3, Math.max(2, bw - 6), Math.max(2, bh - 6));
      ctx.strokeStyle = bx.trimCol ? toCss(bx.trimCol) : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = bx.rail ? 2.5 : 1.5;
      ctx.strokeRect(bx.x0, bx.z0, bw, bh);
    }
    for (const jp of stLayout.jumpPads) {
      const pulse = 0.9 + Math.sin(this.t * 7.5 + jp.x * 0.05) * 0.12;
      ctx.fillStyle = '#1e2430';
      ctx.beginPath();
      ctx.arc(jp.x, jp.z, jp.r + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(jp.x, jp.z, (jp.r - 2) * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(jp.x, jp.z, jp.r * (0.65 + ((this.t * 1.4) % 1) * 0.45), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#713f12';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▲', jp.x, jp.z + 5);
    }

    // 2D Natural Mountains, Ridges & Boulders
    for (const m of stLayout.mountains) {
      if (
        m.x + m.rx + 40 < this.cam2X ||
        m.x - m.rx - 40 > this.cam2X + W ||
        m.z + m.rz + 40 < this.cam2Y ||
        m.z - m.rz - 40 > this.cam2Y + H
      ) {
        continue;
      }
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
      ctx.beginPath();
      ctx.ellipse(m.x + 12, m.z + 10, m.rx * 1.04, m.rz * 1.04, 0, 0, Math.PI * 2);
      ctx.fill();

      const baseCol =
        m.mat === 'ice'
          ? '#6ea8c9'
          : m.mat === 'basalt'
          ? '#36333d'
          : m.mat === 'sandstone'
          ? '#9e7a48'
          : m.mat === 'crystal'
          ? '#397f9e'
          : m.mat === 'coral'
          ? '#8e455c'
          : '#515650';
      const midCol =
        m.mat === 'ice'
          ? '#9ed4ef'
          : m.mat === 'basalt'
          ? '#4b4654'
          : m.mat === 'sandstone'
          ? '#b89460'
          : m.mat === 'crystal'
          ? '#5ab4d6'
          : m.mat === 'coral'
          ? '#b55c77'
          : '#686d64';
      const capCol =
        m.mat === 'ice' || (m.kind === 'mountain' && m.h >= 120 && stCur.theme === 'snow')
          ? '#eef6ff'
          : m.mat === 'basalt' && stCur.theme === 'lava'
          ? '#e85d22'
          : m.mat === 'crystal'
          ? '#9de8ff'
          : m.kind === 'mountain'
          ? '#d6dce3'
          : '#898e82';

      ctx.fillStyle = baseCol;
      ctx.beginPath();
      ctx.ellipse(m.x, m.z, m.rx, m.rz, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (m.kind !== 'boulder') {
        ctx.fillStyle = midCol;
        ctx.beginPath();
        ctx.ellipse(m.x - m.rx * 0.05, m.z - m.rz * 0.06, m.rx * 0.66, m.rz * 0.66, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = capCol;
      ctx.beginPath();
      ctx.ellipse(m.x - m.rx * 0.08, m.z - m.rz * 0.1, m.rx * 0.30, m.rz * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const maxSight2d = this.getMaxSightDist();
    for (const o of this.O) {
      if (Math.hypot(o.x - this.P.x, o.y - this.P.y) > maxSight2d) continue;
      ctx.fillStyle = '#4cc9f0';
      ctx.beginPath();
      ctx.arc(o.x, o.y, 4, 0, 7);
      ctx.fill();
    }
    for (const sh of this.SH) {
      ctx.save();
      ctx.translate(sh.x, sh.y - sh.z * 0.5);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.c;
      ctx.fillRect(-2.5, -1, 5, 2);
      ctx.restore();
    }
    for (const d of this.DB) {
      const fade = d.restTime > 2.0 ? Math.max(0, 1 - (d.restTime - 2.0) / 0.35) : 1;
      if (fade <= 0.02) continue;
      ctx.save();
      ctx.globalAlpha = 0.28 * fade;
      ctx.fillStyle = '#07090f';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 1.5, d.sx * 0.52, d.sz * 0.34, 0, 0, 7);
      ctx.fill();
      ctx.globalAlpha = fade;
      ctx.translate(d.x, d.y - d.z * 0.46);
      ctx.rotate(d.ry);
      ctx.fillStyle = d.c;
      ctx.strokeStyle = 'rgba(0,0,0,0.58)';
      ctx.lineWidth = 0.85;
      if (d.shape === 'wedge') {
        ctx.beginPath();
        ctx.moveTo(d.sx * 0.72, 0);
        ctx.lineTo(-d.sx * 0.5, -d.sz * 0.46);
        ctx.lineTo(-d.sx * 0.5, d.sz * 0.46);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (d.shape === 'sph') {
        ctx.beginPath();
        ctx.arc(0, 0, d.sx * 0.48, 0, 7);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(-d.sx * 0.48, -d.sz * 0.4, d.sx * 0.96, d.sz * 0.8);
        ctx.strokeRect(-d.sx * 0.48, -d.sz * 0.4, d.sx * 0.96, d.sz * 0.8);
      }
      ctx.restore();
    }
    for (const e of this.E) {
      if (Math.hypot(e.x - this.P.x, e.y - this.P.y) > maxSight2d) continue;
      ctx.fillStyle = e.f > 0 ? '#fff' : e.c;
      if (e.boss) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, 7);
        ctx.fill();
      } else {
        this.drawEnemy2D(e);
      }
      if (e.hp < e.mh) {
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2, 4);
        ctx.fillStyle = '#ef476f';
        ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2 * Math.max(0, e.hp / e.mh), 4);
      }
      if (e.boss) {
        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 3;
        ctx.stroke();
        for (const sx of [-10, 10]) {
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(e.x + sx, e.y - 6, 5, 0, 7);
          ctx.fill();
          ctx.fillStyle = '#111';
          ctx.beginPath();
          ctx.arc(e.x + sx + Math.cos(e.a) * 2, e.y - 6 + Math.sin(e.a) * 2, 2.5, 0, 7);
          ctx.fill();
        }
        drawGun(ctx, e.gi ?? 0, e.x, e.y + 8, e.a, 2);
      }
    }
    for (const sm of this.SM) {
      const k = Math.max(0, Math.min(1, sm.life / (sm.maxLife || 0.5)));
      ctx.globalAlpha = k * 0.42;
      ctx.fillStyle = sm.c;
      ctx.beginPath();
      ctx.arc(sm.x, sm.y - sm.z * 0.4, sm.r * (0.6 + (1 - k) * 0.9), 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const sb of this.SB) {
      const fade = sb.life < 0.45 ? Math.max(0, sb.life / 0.45) : 1;
      if (fade <= 0.04) continue;
      const zOff = (sb.z ?? 0) <= 0.6 ? 0 : sb.z * 0.35;
      ctx.save();
      ctx.globalAlpha = 0.35 * fade;
      ctx.fillStyle = '#07090f';
      ctx.beginPath();
      ctx.arc(sb.x, sb.y - zOff, Math.max(1.5, sb.w * 0.55), 0, 7);
      ctx.fill();
      ctx.globalAlpha = fade;
      ctx.translate(sb.x, sb.y - zOff);
      ctx.rotate(sb.yaw);
      ctx.fillStyle = sb.kind === 'ball' ? '#5c626d' : '#d4af37';
      ctx.fillRect(-4.5, -1.1, 5.5, 2.2);
      ctx.restore();
    }
    for (const b of this.B) {
      const ang = Math.atan2(b.vy, b.vx);
      const kind = b.kind || 'bullet';
      const zOff = ((b.z ?? 12) - 12) * 0.35;
      const pShape = b.projShape;
      const pCol = b.projColor || b.c;
      if ((kind === 'sniper' || (b.projTrail && b.projTrail !== 'none')) && b.trail && b.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle =
          b.projTrail === 'flame'
            ? 'rgba(255, 130, 40, 0.55)'
            : b.projTrail === 'ice'
            ? 'rgba(110, 225, 255, 0.55)'
            : b.projTrail === 'smoke'
            ? 'rgba(165, 175, 190, 0.45)'
            : b.projTrail === 'spark'
            ? 'rgba(255, 230, 90, 0.6)'
            : b.projTrail === 'glow'
            ? pCol
            : 'rgba(210, 240, 255, 0.45)';
        ctx.lineWidth = Math.max(1.5, b.w * 0.65 * Math.min(2, b.projScale ?? 1));
        ctx.beginPath();
        ctx.moveTo(b.trail[0].x, b.trail[0].y - ((b.trail[0].z ?? 12) - 12) * 0.35);
        for (let i = 1; i < b.trail.length; i++) {
          ctx.lineTo(b.trail[i].x, b.trail[i].y - ((b.trail[i].z ?? 12) - 12) * 0.35);
        }
        ctx.lineTo(b.x, b.y - zOff);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(b.x, b.y - zOff);
      ctx.rotate(ang);
      if (pShape && pShape !== 'auto') {
        const sc = Math.max(0.5, Math.min(3.5, b.projScale ?? 1));
        if (b.projSpin) ctx.rotate(this.t * b.projSpin);
        if (this.perf.allowShadowBlur()) { ctx.shadowColor = pCol; ctx.shadowBlur = 9; }
        ctx.fillStyle = pCol;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.9;
        if (pShape === 'custom' && b.projParts && b.projParts.length > 0) {
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          for (const part of b.projParts) {
            const q = part[1];
            for (let i = 0; i < q.length; i += 2) {
              if (q[i] < minX) minX = q[i];
              if (q[i] > maxX) maxX = q[i];
              if (q[i + 1] < minY) minY = q[i + 1];
              if (q[i + 1] > maxY) maxY = q[i + 1];
            }
          }
          const cx = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
          const cy = Number.isFinite(minY) ? (minY + maxY) * 0.5 : 0;
          const norm = (14 * sc) / Math.max(6, maxX - minX, maxY - minY);
          const colMap: Record<string, string> = { d: '#3d4552', k: '#1a1c24', m: '#99a6b8', s: '#e0eaf5', w: '#ffffff', r: '#e04033', f: '#9e6433', b: '#c25926', t: '#c2a375', o: '#577042', g: '#ebc24d', p: '#f2f0e6', a: pCol };
          for (const part of b.projParts) {
            const q = part[1];
            if (!q || q.length < 6) continue;
            ctx.fillStyle = colMap[part[0]] || pCol;
            ctx.beginPath();
            ctx.moveTo((q[0] - cx) * norm, (q[1] - cy) * norm);
            for (let i = 2; i < q.length; i += 2) ctx.lineTo((q[i] - cx) * norm, (q[i + 1] - cy) * norm);
            ctx.closePath();
            ctx.fill();
          }
        } else if (pShape === 'orb') {
          ctx.beginPath();
          ctx.arc(0, 0, 5.2 * sc, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(1.2 * sc, -1.2 * sc, 2 * sc, 0, Math.PI * 2);
          ctx.fill();
        } else if (pShape === 'beam') {
          ctx.fillRect(-14 * sc, -2.1 * sc, 26 * sc, 4.2 * sc);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-12 * sc, -0.9 * sc, 22 * sc, 1.8 * sc);
        } else if (pShape === 'blade') {
          ctx.beginPath();
          ctx.moveTo(10 * sc, 0);
          ctx.quadraticCurveTo(0, -6.5 * sc, -7 * sc, -3.5 * sc);
          ctx.lineTo(-4 * sc, 0);
          ctx.lineTo(-7 * sc, 3.5 * sc);
          ctx.quadraticCurveTo(0, 6.5 * sc, 10 * sc, 0);
          ctx.closePath();
          ctx.fill();
        } else if (pShape === 'shuriken') {
          if (!b.projSpin) ctx.rotate(this.t * 14);
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const r = (i % 2 === 0 ? 7.5 : 2.3) * sc;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (pShape === 'arrow' || pShape === 'spear') {
          const L = (pShape === 'spear' ? 14 : 10) * sc;
          ctx.fillRect(-L, -1.2 * sc, L * 1.4, 2.4 * sc);
          ctx.beginPath();
          ctx.moveTo(L * 0.9, 0);
          ctx.lineTo(L * 0.25, -3.8 * sc);
          ctx.lineTo(L * 0.25, 3.8 * sc);
          ctx.closePath();
          ctx.fill();
        } else if (pShape === 'star') {
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI) / 5 - Math.PI / 2;
            const r = (i % 2 === 0 ? 7.2 : 3.1) * sc;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
        } else if (pShape === 'heart') {
          ctx.beginPath();
          ctx.moveTo(5.8 * sc, 0);
          ctx.bezierCurveTo(2 * sc, -6.5 * sc, -6.5 * sc, -6.2 * sc, -5.8 * sc, 0);
          ctx.bezierCurveTo(-6.5 * sc, 6.2 * sc, 2 * sc, 6.5 * sc, 5.8 * sc, 0);
          ctx.fill();
        } else if (pShape === 'ring') {
          ctx.strokeStyle = pCol;
          ctx.lineWidth = 2.4 * sc;
          ctx.beginPath();
          ctx.arc(0, 0, 5.8 * sc, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pShape === 'cube') {
          ctx.fillRect(-4.6 * sc, -4.6 * sc, 9.2 * sc, 9.2 * sc);
        } else if (pShape === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(8 * sc, 0);
          ctx.lineTo(0, -4.2 * sc);
          ctx.lineTo(-8 * sc, 0);
          ctx.lineTo(0, 4.2 * sc);
          ctx.closePath();
          ctx.fill();
        } else if (pShape === 'cross') {
          ctx.fillRect(-6 * sc, -1.6 * sc, 12 * sc, 3.2 * sc);
          ctx.fillRect(-1.6 * sc, -6 * sc, 3.2 * sc, 12 * sc);
        } else if (pShape === 'spike') {
          ctx.beginPath();
          ctx.moveTo(12 * sc, 0);
          ctx.lineTo(-4 * sc, -3.1 * sc);
          ctx.lineTo(-7 * sc, 0);
          ctx.lineTo(-4 * sc, 3.1 * sc);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, 4.5 * sc, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'missile') {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(-10, -2.6, 15, 5.2);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(5, -2.6);
        ctx.lineTo(12, 0);
        ctx.lineTo(5, 2.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#374151';
        ctx.fillRect(-10, -4.5, 4, 9);
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath();
        ctx.moveTo(-10, -2);
        ctx.lineTo(-17 - Math.random() * 4, 0);
        ctx.lineTo(-10, 2);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'rocket') {
        // RPG-7 shaped rocket profile in 2D
        ctx.fillStyle = '#3f4752';
        ctx.fillRect(-11, -1.4, 12, 2.8);
        ctx.fillStyle = '#365314';
        ctx.fillRect(-12, -3.8, 4.5, 7.6);
        ctx.fillStyle = '#c28e3a';
        ctx.fillRect(0.5, -1.8, 2.2, 3.6);
        ctx.fillStyle = '#4d5f32';
        ctx.beginPath();
        ctx.moveTo(2.5, -1.8);
        ctx.lineTo(6.2, -4.4);
        ctx.lineTo(12.2, -1.3);
        ctx.lineTo(12.2, 1.3);
        ctx.lineTo(6.2, 4.4);
        ctx.lineTo(2.5, 1.8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(12.2, -1.3);
        ctx.lineTo(15.2, 0);
        ctx.lineTo(12.2, 1.3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.moveTo(-11, -2.1);
        ctx.lineTo(-18 - Math.random() * 5, 0);
        ctx.lineTo(-11, 2.1);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'grenade') {
        const grVis = b.isRgn || b.grenadeId ? getGrenadeById(b.grenadeId) : null;
        ctx.rotate(this.t * 10);
        ctx.fillStyle = grVis ? grVis.bodyColor : '#556b2f';
        ctx.beginPath();
        ctx.roundRect(-3.0, -2.2, 6.0, 4.4, 1.6);
        ctx.fill();
        ctx.fillStyle = grVis ? grVis.bandColor : '#facc15';
        ctx.fillRect(0.3, -2.2, 1.8, 4.4);
      } else if (kind === 'sniper') {
        if (this.perf.allowShadowBlur()) { ctx.shadowColor = b.c; ctx.shadowBlur = 10; }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-9, -b.w * 0.55);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-9, b.w * 0.55);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'tracer') {
        const tl = b.tracer ? 16 : 9;
        if (this.perf.allowShadowBlur()) { ctx.shadowColor = b.tracer ? '#ffd166' : b.c; ctx.shadowBlur = b.tracer ? 10 : 5; }
        ctx.fillStyle = b.tracer ? '#ffdd70' : b.c;
        ctx.fillRect(-tl, -b.w * 0.45, tl + 3, b.w * 0.9);
      } else if (kind === 'rifle') {
        if (this.perf.allowShadowBlur()) { ctx.shadowColor = b.c; ctx.shadowBlur = 6; }
        ctx.fillStyle = b.c;
        ctx.beginPath();
        ctx.moveTo(7.5, 0);
        ctx.lineTo(-5.5, -b.w * 0.55);
        ctx.lineTo(-5.5, b.w * 0.55);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'slug') {
        if (this.perf.allowShadowBlur()) { ctx.shadowColor = b.c; ctx.shadowBlur = 7; }
        ctx.fillStyle = b.c;
        ctx.beginPath();
        ctx.roundRect(-4.5, -b.w * 0.72, 9.5, b.w * 1.44, b.w * 0.65);
        ctx.fill();
      } else if (kind === 'ball') {
        ctx.fillStyle = '#5c626d';
        ctx.beginPath();
        ctx.arc(0, 0, b.w * 1.1, 0, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        if (this.perf.allowShadowBlur()) { ctx.shadowColor = b.c; ctx.shadowBlur = 6; }
        ctx.fillStyle = b.c;
        ctx.beginPath();
        ctx.moveTo(5.5, 0);
        ctx.lineTo(-4, -b.w * 0.6);
        ctx.lineTo(-4, b.w * 0.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    for (const q of this.EB) {
      ctx.fillStyle = '#ff4d6d';
      if (this.perf.allowShadowBlur()) { ctx.shadowColor = q.c; ctx.shadowBlur = 10; }
      ctx.beginPath();
      ctx.arc(q.x, q.y, 5, 0, 7);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    for (const f of this.F) {
      const maxT = f.maxT || 0.45;
      const prog = Math.max(0, Math.min(1, 1 - f.t / maxT));
      const inv = 1 - prog;
      const seed = f.seed || 1;
      ctx.save();
      if (f.fx === 'shockwave' || f.fx === 'redwave') {
        const isRed = f.fx === 'redwave';
        const ease = 1 - Math.pow(1 - prog, 2.5);
        const rad = f.r * (0.15 + ease * 0.92);
        const rgb = isRed ? '239, 68, 68' : '56, 189, 248';
        const coreRgb = isRed ? '254, 202, 202' : '224, 242, 254';
        const swGrad = ctx.createRadialGradient(f.x, f.y, rad * 0.1, f.x, f.y, rad);
        swGrad.addColorStop(0, `rgba(${coreRgb}, ${0.55 * inv})`);
        swGrad.addColorStop(0.55, `rgba(${rgb}, ${0.38 * inv})`);
        swGrad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = swGrad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(${rgb}, ${0.9 * inv})`;
        ctx.lineWidth = Math.max(2, (isRed ? 7 : 5) * inv);
        ctx.beginPath();
        ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      // Warm ground radial flash
      const gGrad = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r * (0.4 + prog * 0.75));
      gGrad.addColorStop(0, `rgba(255, 240, 170, ${0.55 * inv})`);
      gGrad.addColorStop(0.45, `rgba(255, 115, 30, ${0.38 * inv})`);
      gGrad.addColorStop(1, 'rgba(40, 35, 35, 0)');
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * (0.4 + prog * 0.75), 0, 7);
      ctx.fill();

      // Organic billowing smoke + flame lobes
      for (let j = 0; j < 7; j++) {
        const a = seed * 3.1 + j * 1.12 + Math.sin(seed + j) * 0.35;
        const dist = f.r * (0.1 + prog * (0.38 + (j % 3) * 0.14));
        const px = f.x + Math.cos(a) * dist;
        const py = f.y + Math.sin(a) * dist - prog * 12;
        const rad = f.r * (0.18 + Math.sin(Math.min(1, prog * 1.25) * Math.PI * 0.85) * 0.22) * inv * 1.3;
        if (rad <= 1) continue;
        ctx.fillStyle =
          prog < 0.42
            ? `rgba(255, ${Math.round(115 + 115 * (1 - prog / 0.42))}, 40, ${0.72 * inv})`
            : `rgba(55, 52, 56, ${0.65 * inv})`;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, 7);
        ctx.fill();
      }

      // Faint expanding shockwave ring
      if (prog < 0.7) {
        const rk = prog / 0.7;
        ctx.strokeStyle = `rgba(255, 200, 110, ${0.5 * (1 - rk)})`;
        ctx.lineWidth = Math.max(1, 3 * (1 - rk));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.28 + rk * 0.85), 0, 7);
        ctx.stroke();
      }

      // Flying embers
      for (let j = 0; j < 8; j++) {
        const a = seed * 5.7 + j * 0.785;
        const sd = f.r * (0.2 + prog * (0.9 + (j % 2) * 0.28));
        ctx.fillStyle = `rgba(255, ${Math.round(140 + 100 * inv)}, 45, ${inv})`;
        ctx.beginPath();
        ctx.arc(f.x + Math.cos(a) * sd, f.y + Math.sin(a) * sd - prog * 10, Math.max(1, 2.8 * inv), 0, 7);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const p of this.allies()) {
      const q = p.presence;
      const ax = (q.x ?? 0.5) * WORLD_W;
      const ay = (q.y ?? 0.5) * WORLD_H - (q.pz ?? 0) * 0.7;
      if (Math.hypot(ax - this.P.x, ay - this.P.y) > maxSight2d) continue;
      ctx.globalAlpha = q.stealth ? 0.42 : q.invuln ? 0.65 : 0.92;
      this.drawPlayer2D(
        q.sk || 'base',
        q.stealth ? 'none' : q.au || 'none',
        G[q.g ?? 0] ? q.g ?? 0 : 0,
        ax,
        ay,
        +(q.a ?? 0),
        1,
        this.t,
        undefined,
        q.wg || null
      );
      const pTeam = q.team || this.getPeerTeam(p.peer);
      const isTeamMate = this.isTeamMode() && this.isSameTeam(this.getMyTeam(), pTeam);
      const isFfaAlly = !this.isTeamMode() && this.pvpMode && !this.areHostileInPvp('me', p.peer);
      const isMate = isTeamMate || isFfaAlly;
      const isFocused = this.pvpMode && !this.isTeamMode() && this.ffaFocusTargetId === p.peer && this.ffaFocusUntil > this.t;
      const ringCol = q.invuln
        ? '#4cc9f0'
        : isMate
        ? '#4cd964'
        : isFocused
        ? '#fb923c'
        : this.isTeamMode()
        ? pTeam === 'blue'
          ? '#38bdf8'
          : '#ff4d6d'
        : '#ff4d6d';
      const nickCol = isMate
        ? '#86efac'
        : isFocused
        ? '#fdba74'
        : this.isTeamMode()
        ? pTeam === 'blue'
          ? '#7dd3fc'
          : '#fda4af'
        : this.pvpMode
        ? '#ff9aa2'
        : '#ffffff';
      if (this.pvpMode && (!q.stealth || isMate)) {
        ctx.strokeStyle = ringCol;
        ctx.lineWidth = isFocused ? 2.8 : 2;
        ctx.beginPath();
        ctx.arc(ax, ay, 18, 0, 7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!q.stealth) {
        const tag = isMate
          ? isFfaAlly
            ? '🤝 동맹 '
            : '아군 '
          : isFocused
          ? '🎯 다구리 '
          : this.isTeamMode()
          ? pTeam === 'blue'
            ? '🔵 '
            : '🔴 '
          : '';
        const aiBotObj = p.peer.startsWith('ai-') ? this.aiBots.find((b) => b.id === p.peer) : undefined;
        const traitSuffix = aiBotObj ? ` [${aiBotObj.trait.shortTag}]` : '';
        if (p.peer.startsWith('ai-')) {
          ctx.fillStyle = nickCol;
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${tag}${sn(q.nk || 'AI', 12)}${traitSuffix}`, ax, ay - 32);
        } else {
          drawRankTaggedNick(ctx, `${tag}${sn(q.nk || '플레이어', 12)}`, q.ax ?? 0, ax, ay - 35, {
            align: 'center',
            fontSize: 11,
            emblemSize: 14,
            nickColor: nickCol,
          });
        }
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillRect(ax - 16, ay - 28, 32, 4);
        ctx.fillStyle = isMate
          ? '#4cd964'
          : isFocused
          ? '#fb923c'
          : this.isTeamMode()
          ? ringCol
          : this.pvpMode
          ? '#ff4d6d'
          : '#4cd964';
        ctx.fillRect(ax - 16, ay - 28, 32 * Math.max(0, Math.min(1, (q.hp ?? 1) / (q.mx || 1))), 4);
      }
    }
    for (const rb of this.remoteBullets) {
      ctx.save();
      ctx.fillStyle = rb.c;
      ctx.beginPath();
      ctx.arc(rb.x, rb.y - (rb.z - 12) * 0.35, Math.max(2.5, rb.w), 0, 7);
      ctx.fill();
      ctx.restore();
    }
    for (const b of this.AQ) {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3, 0, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 2D aiming laser line when ADS is held
    if (this.ADS) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,209,102,0.45)';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(this.P.x, this.P.y - this.PZ * 0.7);
      ctx.lineTo(this.P.x + Math.cos(this.P.ang) * 260, this.P.y - this.PZ * 0.7 + Math.sin(this.P.ang) * 260);
      ctx.stroke();
      ctx.restore();
    }

    // 2D grenade hold-to-aim trajectory & blast radius preview
    if (this.grenadeAiming) {
      const aim = this.computeGrenadeAimPreview();
      const impY = aim.impact.y - ((aim.impact.z ?? 12) - 12) * 0.35;
      ctx.save();
      ctx.strokeStyle = aim.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 0; i < aim.points.length; i++) {
        const pt = aim.points[i];
        const py = pt.y - ((pt.z ?? 12) - 12) * 0.35;
        if (i === 0) ctx.moveTo(pt.x, py);
        else ctx.lineTo(pt.x, py);
      }
      ctx.stroke();

      ctx.globalAlpha = 0.16;
      ctx.fillStyle = aim.color;
      ctx.beginPath();
      ctx.arc(aim.impact.x, impY, aim.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = aim.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(aim.impact.x, impY, aim.radius * (0.97 + Math.sin(this.t * 7.5) * 0.03), 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = aim.color;
      ctx.beginPath();
      ctx.arc(aim.impact.x, impY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const dg of this.dashGhosts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(0.45, dg.life * 2));
      ctx.fillStyle = '#4cc9f0';
      ctx.beginPath();
      ctx.arc(dg.x, dg.y - this.PZ * 0.7, this.P.r * 0.95, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    for (const ms of this.meleeSlashFx) {
      const prog = 1 - Math.max(0, ms.t / ms.maxT);
      ctx.save();
      ctx.globalAlpha = (1 - prog) * 0.85;
      ctx.strokeStyle = ms.c;
      ctx.lineWidth = Math.max(3, 14 * (1 - prog));
      ctx.beginPath();
      ctx.arc(ms.x, ms.y - this.PZ * 0.7, ms.range * (0.55 + prog * 0.45), ms.a - ms.arc * 0.5, ms.a + ms.arc * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    for (const d of this.DB) {
      const fade = d.restTime > 2.4 ? Math.max(0, 1 - (d.restTime - 2.4) / 0.5) : 1;
      if (fade <= 0.05) continue;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = d.c;
      const dy = d.y - Math.max(0, d.z) * 0.45;
      ctx.translate(d.x, dy);
      ctx.rotate(d.rz);
      ctx.fillRect(-d.sx * 0.5, -d.sz * 0.5, d.sx, d.sz);
      ctx.restore();
    }

    if (!(this.pvpMode && this.pvpRespawnT > 0) && !this.over) {
      this.drawPlayer2D(
        this.EQ.s,
        this.EQ.a,
        this.P.tier,
        this.P.x,
        this.P.y - this.PZ * 0.7,
        this.P.ang,
        1,
        this.t,
        this.weaponAnim,
        this.getGunGrade(this.P.tier),
        this.getGunSkin(this.P.tier)
      );
      drawRankTaggedNick(
        ctx,
        sn(this.NICK || this.UD || '나', 12),
        this.ACCOUNT_XP,
        this.P.x,
        this.P.y - this.PZ * 0.7 - 26,
        {
          align: 'center',
          fontSize: 11,
          emblemSize: 14,
          nickColor: '#ffd166',
        }
      );
    }

    ctx.restore();

    // 2D Weather Atmosphere & Half-Map Sight Overlay
    const pxScr = this.P.x - this.cam2X;
    const pyScr = this.P.y - this.PZ * 0.7 - this.cam2Y;
    if (this.weatherMode === 'rain') {
      ctx.save();
      ctx.fillStyle = 'rgba(18, 34, 62, 0.22)';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(188, 224, 255, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < 65; i++) {
        const rx = ((i * 197 + Math.floor(this.t * 460)) % (W + 120)) - 60;
        const ry = ((i * 131 + Math.floor(this.t * 980)) % (H + 120)) - 60;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 9, ry + 26);
      }
      ctx.stroke();
      ctx.restore();
    } else if (this.weatherMode === 'evening') {
      ctx.save();
      const eg = ctx.createLinearGradient(0, 0, 0, H);
      eg.addColorStop(0, 'rgba(255, 118, 56, 0.17)');
      eg.addColorStop(1, 'rgba(46, 20, 52, 0.20)');
      ctx.fillStyle = eg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else if (this.weatherMode === 'night') {
      ctx.save();
      const outerR = Math.min(Math.max(W, H) * 0.78, Math.max(360, maxSight2d * 0.45));
      const ng = ctx.createRadialGradient(pxScr, pyScr, 110, pxScr, pyScr, outerR);
      ng.addColorStop(0, 'rgba(5, 9, 22, 0.12)');
      ng.addColorStop(0.55, 'rgba(4, 7, 18, 0.62)');
      ng.addColorStop(1, 'rgba(3, 5, 14, 0.88)');
      ctx.fillStyle = ng;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else if (this.weatherMode === 'fog') {
      ctx.save();
      const outerR = Math.min(Math.max(W, H) * 0.74, Math.max(340, maxSight2d * 0.42));
      const fg = ctx.createRadialGradient(pxScr, pyScr, 95, pxScr, pyScr, outerR);
      fg.addColorStop(0, 'rgba(195, 206, 218, 0.04)');
      fg.addColorStop(0.55, 'rgba(192, 204, 216, 0.46)');
      fg.addColorStop(1, 'rgba(186, 198, 212, 0.86)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    this.drawHUD();
  }

  private syncFire(): void {
    this.FIRE = this.mouseFire || this.touchFire || this.keyFire;
  }

  private clearInputs(): void {
    this.js = null;
    this.lk = null;
    this.mouseFire = false;
    this.touchFire = false;
    this.keyFire = false;
    this.hudClickActive = false;
    this.FIRE = false;
    this.FIREID = -1;
    this.ADS = false;
    this.grenadeAiming = false;
    this.weaponAnim.grenadeAiming = false;
  }

  private isTouchRecent(windowMs = 1400): boolean {
    return this.lastTouchTime > 0 && performance.now() - this.lastTouchTime < windowMs;
  }

  private isSyntheticTouchMouse(e: MouseEvent | PointerEvent): boolean {
    const caps = (e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities;
    if (caps?.firesTouchEvents) return true;
    return this.isTouchRecent(1400);
  }

  private syncMouseButtons(buttons: number): void {
    const leftHeld = (buttons & 1) !== 0;
    const rightHeld = (buttons & 2) !== 0 && this.activeSlot !== 'grenade';
    if (!this.hudClickActive && this.mouseFire !== leftHeld) {
      this.mouseFire = leftHeld;
      this.syncFire();
    }
    if (this.ADS !== rightHeld) {
      this.ADS = rightHeld;
      sound.playAds(rightHeld);
    }
  }

  private isHudPoint(p: { x: number; y: number }): boolean {
    if (!this.started || this.paused || this.over) return false;
    const mr = this.MUTE_RECT();
    if (p.x >= mr.x && p.x <= mr.x + mr.w && p.y >= mr.y - 20 && p.y <= mr.y - 20 + mr.h) return true;
    if (this.hitRect(p, this.UPGRADE_RECT())) return true;
    if (this.hitRect(p, this.AUTOFIRE_RECT())) return true;
    if (this.hitRect(p, this.DASH_RECT())) return true;
    if (this.hitRect(p, this.SLOT_RECT())) return true;
    if ((this.activeSlot === 'melee' || this.survivalMode) && this.hitRect(p, this.RELOAD_RECT())) return true;
    if (p.x > this.W - 64 && p.y > this.H - 64) return true;
    if (this.pvpMode && this.pvpRespawnT > 0 && this.spectateSwitchRect && this.hitRect(p, this.spectateSwitchRect)) {
      return true;
    }
    if (!this.MOUSE) {
      if (Math.hypot(p.x - this.MBX(), p.y - this.MBY()) < 34) return true;
      if (Math.hypot(p.x - this.FBX(), p.y - this.FBY()) < 48) return true;
      if (this.FPSA) {
        if (Math.hypot(p.x - this.JBX(), p.y - this.JBY()) < 40) return true;
        if (Math.hypot(p.x - this.ABX(), p.y - this.ABY()) < 36) return true;
        if (Math.hypot(p.x - this.SBX(), p.y - this.SBY()) < 34) return true;
        if (Math.hypot(p.x - this.DBX(), p.y - this.DBY()) < 34) return true;
      }
    }
    return false;
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.started || this.paused || this.over) return;
    if (this.isSyntheticTouchMouse(e)) return;
    if (document.pointerLockElement !== this.canvas) {
      const r = this.canvas.getBoundingClientRect();
      const p = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (this.hudClickActive || (e.button === 0 && this.isHudPoint(p))) return;
      this.lockMouse();
    }
    this.MOUSE = true;
    if (e.button === 0) {
      this.mouseFire = true;
      this.syncFire();
    } else if (e.button === 2) {
      if (!this.ADS) sound.playAds(true);
      this.ADS = true;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (this.isSyntheticTouchMouse(e)) return;
    if (e.button === 0) {
      this.hudClickActive = false;
      this.mouseFire = false;
      this.syncFire();
    } else if (e.button === 2 && this.ADS && this.MOUSE) {
      this.ADS = false;
      sound.playAds(false);
    }
  }

  private pt(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private hitRect(p: { x: number; y: number }, r: { x: number; y: number; w: number; h: number }): boolean {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  private handleHudTap(p: { x: number; y: number }): boolean {
    if (!this.started || this.paused || this.over) return false;
    if (this.pvpMode && this.pvpRespawnT > 0 && this.spectateSwitchRect && this.hitRect(p, this.spectateSwitchRect)) {
      this.cycleDeathSpectate();
      return true;
    }
    const mr = this.MUTE_RECT();
    if (p.x >= mr.x && p.x <= mr.x + mr.w && p.y >= mr.y - 20 && p.y <= mr.y - 20 + mr.h) {
      sound.toggleMute();
      return true;
    }
    if (this.hitRect(p, this.UPGRADE_RECT())) {
      if (this.P.gp >= this.gneed() || this.CUSTOM_GUNS.length > 0) this.gunUp();
      else {
        this.showWeaponBanner(
          1.2,
          this.P.tier >= TOTAL_GUNS - 1 && this.P.tier < BASE_GUN_COUNT ? '이미 최강의 총이에요' : `포인트 부족 (필요 ${this.gneed()})`,
          'gun',
          this.P.tier
        );
      }
      return true;
    }
    if (this.hitRect(p, this.AUTOFIRE_RECT())) {
      this.toggleAutoFire();
      return true;
    }
    if (this.hitRect(p, this.DASH_RECT())) {
      this.triggerDash();
      return true;
    }
    if (this.hitRect(p, this.SLOT_RECT())) {
      this.switchWeaponSlot();
      return true;
    }
    if ((this.activeSlot === 'melee' || this.survivalMode) && this.hitRect(p, this.RELOAD_RECT())) {
      if (this.activeSlot === 'melee') this.triggerMeleeTrick();
      else this.startReload();
      return true;
    }
    if (p.x > this.W - 64 && p.y > this.H - 64) {
      this.pauseGame();
      return true;
    }
    return false;
  }

  private fpsDown(e: PointerEvent, p: { x: number; y: number }): boolean {
    if (e.pointerType !== 'mouse') {
      this.lastTouchTime = performance.now();
      this.MOUSE = false;
    } else if (this.isSyntheticTouchMouse(e)) {
      return true;
    }

    if (e.pointerType === 'mouse' && document.pointerLockElement === this.canvas) {
      this.MOUSE = true;
      if (e.button === 2) {
        if (this.activeSlot === 'melee' && (this.EQ.m || 'm9') === 'balisong') {
          this.triggerMeleeTrick(true);
        } else if (this.activeSlot !== 'grenade') {
          if (!this.ADS) sound.playAds(true);
          this.ADS = true;
        }
      } else if (e.button === 0) {
        this.mouseFire = true;
        this.syncFire();
      }
      this.syncMouseButtons(e.buttons);
      return true;
    }
    if (e.button === 0 && this.handleHudTap(p)) {
      this.hudClickActive = true;
      return true;
    }
    if (this.TUT && this.tutTap(p)) {
      this.hudClickActive = true;
      return true;
    }

    const cap = () => {
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    // Check visible mobile touch controls BEFORE considering desktop mouse mode
    if (!this.MOUSE || e.pointerType !== 'mouse') {
      if (Math.hypot(p.x - this.JBX(), p.y - this.JBY()) < 40) {
        this.jumpTouchId = e.pointerId;
        this.jump();
        cap();
        return true;
      }
      if (Math.hypot(p.x - this.ABX(), p.y - this.ABY()) < 36) {
        if (this.activeSlot === 'melee' && (this.EQ.m || 'm9') === 'balisong') {
          this.triggerMeleeTrick(true);
        } else if (this.activeSlot !== 'grenade') {
          this.ADS = !this.ADS;
          sound.playAds(this.ADS);
        }
        return true;
      }
      if (Math.hypot(p.x - this.SBX(), p.y - this.SBY()) < 34) {
        this.sprintToggle = !this.sprintToggle;
        sound.playToggle(this.sprintToggle);
        return true;
      }
      if (Math.hypot(p.x - this.MBX(), p.y - this.MBY()) < 34) {
        this.performMeleeSlash();
        return true;
      }
      if (Math.hypot(p.x - this.DBX(), p.y - this.DBY()) < 34) {
        this.triggerDash();
        return true;
      }
      if (Math.hypot(p.x - this.FBX(), p.y - this.FBY()) < 48) {
        this.FIREID = e.pointerId;
        this.touchFire = true;
        this.syncFire();
        cap();
        return true;
      }
    }

    if (e.pointerType === 'mouse') {
      this.MOUSE = true;
      this.MX = p.x;
      this.MY = p.y;
      if (e.button === 2) {
        if (this.activeSlot === 'melee' && (this.EQ.m || 'm9') === 'balisong') {
          this.triggerMeleeTrick(true);
        } else if (this.activeSlot !== 'grenade') {
          if (!this.ADS) sound.playAds(true);
          this.ADS = true;
        }
      } else if (e.button === 0) {
        this.mouseFire = true;
        this.syncFire();
      }
      this.syncMouseButtons(e.buttons);
      this.lockMouse();
      return true;
    }

    this.MOUSE = false;
    if (p.x < this.W * 0.5) {
      if (this.js) return true;
      this.js = { id: e.pointerId, sx: p.x, sy: p.y, x: p.x, y: p.y };
      cap();
      return true;
    }
    if (!this.lk) {
      this.lk = { id: e.pointerId, x: p.x, y: p.y };
      cap();
    }
    return true;
  }

  private handlePointerDown(e: PointerEvent): void {
    sound.unlock();
    if (e.pointerType !== 'mouse') {
      this.lastTouchTime = performance.now();
      this.MOUSE = false;
    } else if (this.isSyntheticTouchMouse(e)) {
      return;
    }
    const p = this.pt(e);
    if (this.FPSA && this.started && !this.paused && !this.over && this.fpsDown(e, p)) return;
    if (this.scene === 'codex' && !this.started) {
      const rh = Math.min(76, (this.H - 250) / 5);
      const cw = this.W / 4;
      const cl = Math.floor(p.x / cw);
      const rw = Math.floor((p.y - 70) / rh);
      if (rw >= 0 && rw <= 4 && cl >= 0 && cl <= 3) {
        const gi = this.cp * 20 + rw * 4 + cl;
        if (gi < TOTAL_GUNS) this.gunView(gi);
      }
      return;
    }
    if (this.TUT && this.started && !this.paused && !this.over && this.tutTap(p)) {
      this.hudClickActive = true;
      return;
    }
    if (e.button === 0 && this.handleHudTap(p)) {
      this.hudClickActive = true;
      return;
    }

    // Non-FPS touch fire & melee buttons when not on PC
    if (!this.FPSA && !this.MOUSE && this.started && !this.paused && !this.over) {
      if (Math.hypot(p.x - this.MBX(), p.y - this.MBY()) < 34) {
        this.performMeleeSlash();
        return;
      }
      if ((!this.autoFire || this.activeSlot === 'melee' || this.activeSlot === 'grenade') && Math.hypot(p.x - this.FBX(), p.y - this.FBY()) < 48) {
        this.FIREID = e.pointerId;
        this.touchFire = true;
        this.syncFire();
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }
    }

    if (e.pointerType === 'mouse') {
      this.MOUSE = true;
      this.MX = p.x;
      this.MY = p.y;
      if (this.started && !this.paused && !this.over) {
        if (e.button === 2) {
          if (this.activeSlot === 'melee' && (this.EQ.m || 'm9') === 'balisong') {
            this.triggerMeleeTrick(true);
          } else if (this.activeSlot !== 'grenade') {
            if (!this.ADS) sound.playAds(true);
            this.ADS = true;
          }
        } else if (e.button === 0) {
          this.mouseFire = true;
          this.syncFire();
        }
        this.syncMouseButtons(e.buttons);
        return;
      }
    }

    if (e.pointerType !== 'mouse') this.MOUSE = false;
    if (this.js) return;
    this.js = { id: e.pointerId, sx: p.x, sy: p.y, x: p.x, y: p.y };
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    const p = this.pt(e);
    if (e.pointerType === 'mouse') {
      if (!this.isSyntheticTouchMouse(e) && (detectDesktopPointer() || e.buttons !== 0)) {
        const wasMouse = this.MOUSE;
        this.MOUSE = true;
        this.MX = p.x;
        this.MY = p.y;
        if (wasMouse && this.started && !this.paused && !this.over) {
          this.syncMouseButtons(e.buttons);
        }
        if (this.FPSA && document.pointerLockElement === this.canvas) {
          const sens = 0.0024 * (1 - 0.45 * this.adsAmt);
          this.P.ang += (e.movementX || 0) * sens;
          this.P.pitch = Math.max(-1.15, Math.min(1.15, (this.P.pitch || 0) - (e.movementY || 0) * sens));
        }
      }
    } else {
      this.lastTouchTime = performance.now();
    }
    if (this.lk && this.lk.id === e.pointerId) {
      const sens = 0.0085 * (1 - 0.4 * this.adsAmt);
      this.P.ang += (p.x - this.lk.x) * sens;
      this.P.pitch = Math.max(-1.15, Math.min(1.15, (this.P.pitch || 0) - (p.y - this.lk.y) * sens * 0.85));
      this.lk.x = p.x;
      this.lk.y = p.y;
    }
    if (this.js && this.js.id === e.pointerId) {
      if (this.scene === 'gunview') this.GVR += (p.x - this.js.x) * 0.012;
      if (this.scene === 'shop' || this.scene === 'forge') this.shopRot += (p.x - this.js.x) * 0.014;
      this.js.x = p.x;
      this.js.y = p.y;
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.js && this.js.id === e.pointerId) this.js = null;
    if (this.lk && this.lk.id === e.pointerId) this.lk = null;
    if (e.pointerId === this.FIREID) {
      this.FIREID = -1;
      this.touchFire = false;
      this.syncFire();
    }
    if (e.pointerId === this.jumpTouchId) {
      this.jumpTouchId = -1;
    }
    if (e.pointerType === 'mouse') {
      if (this.isSyntheticTouchMouse(e)) return;
      this.hudClickActive = false;
      if (e.button === 2 && this.ADS && this.MOUSE) {
        this.ADS = false;
        sound.playAds(false);
      }
      if (e.button === 0) {
        this.mouseFire = false;
        this.syncFire();
      }
      if (this.MOUSE && this.started && !this.paused && !this.over) {
        this.syncMouseButtons(e.buttons);
      }
      return;
    }
    this.lastTouchTime = performance.now();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || this.chatInputActive) return;

    if (e.code === 'Enter' && !e.repeat && this.started && !this.paused && !this.over) {
      e.preventDefault();
      this.onRequestOpenChat?.();
      return;
    }

    this.K[e.code] = 1;
    if (e.code === 'Space' && !e.repeat && this.started && !this.paused && !this.over) {
      if (this.pvpMode && this.pvpRespawnT > 0) {
        this.cycleDeathSpectate();
      } else {
        this.jump();
      }
      e.preventDefault();
    }
    if (e.code === 'KeyF') {
      this.keyFire = true;
      this.syncFire();
    }
    if (e.code === 'KeyT' && !e.repeat && this.started && !this.paused && !this.over) {
      this.toggleAutoFire();
    }
    if (e.code === 'KeyX' && !e.repeat && this.started && !this.paused && !this.over) {
      this.triggerDash();
    }
    if (e.code === 'KeyR' && !e.repeat && this.started && !this.paused && !this.over) {
      if (this.activeSlot === 'melee') this.triggerMeleeTrick();
      else this.startReload();
    }
    if (e.code === 'KeyQ' && !e.repeat && this.started && !this.paused && !this.over) {
      this.switchWeaponSlot();
    }
    if (e.code === 'Digit1' && !e.repeat && this.started && !this.paused && !this.over) {
      this.switchWeaponSlot('gun');
    }
    if (e.code === 'Digit2' && !e.repeat && this.started && !this.paused && !this.over) {
      this.switchWeaponSlot('melee');
    }
    if (e.code === 'Digit3' && !e.repeat && this.started && !this.paused && !this.over) {
      this.switchWeaponSlot('grenade');
    }
    if ((e.code === 'KeyV' || e.code === 'KeyE') && !e.repeat && this.started && !this.paused && !this.over) {
      this.performMeleeSlash();
    }
    if (e.code === 'KeyM') {
      sound.toggleMute();
      if (!this.started && this.scene === 'menu') this.title();
      else if (this.paused) this.pauseGame();
    }
    if (e.code === 'Escape' && this.started && !this.paused && !this.over) this.pauseGame();
    if ((e.code === 'KeyU' || e.code === 'KeyG') && !e.repeat && this.started && !this.paused && !this.over) {
      if (this.P.gp >= this.gneed() || this.CUSTOM_GUNS.length > 0) {
        this.gunUp();
      } else {
        this.showWeaponBanner(
          1.2,
          this.P.tier >= TOTAL_GUNS - 1 && this.P.tier < BASE_GUN_COUNT ? '이미 최강의 총이에요' : `포인트 부족 (필요 ${this.gneed()})`,
          'gun',
          this.P.tier
        );
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.K[e.code] = 0;
    if (e.code === 'KeyF') {
      this.keyFire = false;
      this.syncFire();
    }
  }
}
