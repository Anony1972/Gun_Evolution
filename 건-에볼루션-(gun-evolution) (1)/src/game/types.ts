import type { DailyMissionState, WeaponGrade } from './progression.ts';
import type { WeaponSkinId } from './weaponSkins.ts';

export type PartColorKey =
  | 'd' // dark steel / gunmetal
  | 'k' // matte black
  | 'm' // steel
  | 's' // silver / chrome / nickel
  | 'w' // optic glass / luminous white-cyan
  | 'r' // crimson / warhead / red accent
  | 'f' // walnut / wood
  | 'b' // bakelite / reddish wood
  | 't' // FDE / coyote tan
  | 'o' // olive drab
  | 'g' // brass / gold
  | 'p' // pearl / ivory
  | 'a'; // tier accent

export type GunPartShape = 'poly' | 'cyl' | 'cone' | 'bipod';
export type GunPartRole = 'slide' | 'bolt' | 'handle' | 'cyl' | 'hammer' | 'barrel';
export type GunPart = [PartColorKey, number[], GunPartShape?, GunPartRole?];

export interface WeaponAnimState {
  shotT: number;
  cycleDur: number;
  recoil: number;
  boltBack: number;
  boltLift: number;
  handReach: number;
  cylSpin: number;
  hammerBack: number;
  barrelSpin: number;
  actionType: GunMechanism;
  reloadT: number;
  reloading: boolean;
  meleeId: string;
  meleeSwingT: number;
  meleeDrawT?: number;
  meleeTrickT?: number;
  meleeRecoverT?: number;
  meleeCombo?: number;
  meleeGrip?: 'normal' | 'reverse';
  meleeTrickKind?: number;
  gunSkin?: WeaponSkinId | null;
  meleeSkin?: WeaponSkinId | null;
  activeSlot: 'gun' | 'melee' | 'grenade';
  grenadeId?: string;
  grenadeThrowT?: number;
  grenadeAiming?: boolean;
  grenadeCount?: number;
  shotCount?: number;
}

export interface GrenadeAimPreview {
  points: Array<{ x: number; y: number; z: number }>;
  impact: { x: number; y: number; z: number };
  radius: number;
  color: string;
}

export interface MeleeDef {
  id: string;
  n: string;
  ty: string;
  desc: string;
  p: number;
  dmg: number;
  range: number;
  arc: number;
  cd: number;
  knock: number;
  bleed: number;
  crit: number;
  c: string;
  z: number;
  parts: GunPart[];
}

export type GunMechanism = 'closed' | 'open' | 'bolt' | 'revolver' | 'rocket' | 'break' | 'muzzle';
export type BulletKind = 'ball' | 'bullet' | 'slug' | 'rifle' | 'sniper' | 'tracer' | 'grenade' | 'rocket' | 'missile';
export type ProjectileShape =
  | 'auto'
  | 'orb'
  | 'beam'
  | 'blade'
  | 'shuriken'
  | 'arrow'
  | 'spear'
  | 'star'
  | 'heart'
  | 'ring'
  | 'cube'
  | 'diamond'
  | 'cross'
  | 'spike'
  | 'rocket'
  | 'missile'
  | 'grenade'
  | 'custom';
export type ProjectileTrail = 'none' | 'spark' | 'smoke' | 'glow' | 'flame' | 'ice';
export type ProjectileTrait =
  | 'bounce'
  | 'split'
  | 'chain'
  | 'burn'
  | 'poison'
  | 'freeze'
  | 'stun'
  | 'gravity'
  | 'boomerang'
  | 'lifesteal'
  | 'vortex'
  | 'homing'
  | 'pierce'
  | 'explosive';

export interface GunDef {
  id: number;
  cid?: string;
  cat: string;
  n: string;
  ty: string;
  desc: string;
  cal: string;
  rpm: number;
  pen: number;
  hs: number;
  mech: GunMechanism;
  bulletKind: BulletKind;
  knock: number;
  homing?: number;
  hitSlow?: number;
  silenced: boolean;
  scoped: boolean;
  scopeMag?: number;
  attachments?: string[];
  dual?: boolean;
  alternateFire?: boolean;
  gatling?: boolean;
  fireMode?: 'semi' | 'burst' | 'auto';
  mag?: number;
  magChamber?: number;
  reloadTac?: number;
  reloadEmpty?: number;
  dps?: number;
  db?: number;
  csvTier?: number;
  tk: number;
  r: number;
  b: number;
  s: number;
  f: number;
  p: number;
  v: number;
  l: number;
  w: number;
  x: number;
  d: number;
  c: string;
  a: GunPart[];
  z: number;
  ml: number;
  muzzleY?: number;
  lenCm?: number;
  projShape?: ProjectileShape;
  projParts?: GunPart[];
  projColor?: string;
  projScale?: number;
  projSpin?: number;
  projTrail?: ProjectileTrail;
  projDesc?: string;
  projTraits?: ProjectileTrait[];
  projBounces?: number;
  projSplitCount?: number;
  projChainCount?: number;
  projTraitDesc?: string;
  projGrenadeId?: string;
}

export interface UpgradeDef {
  t: string;
  f: (p: PlayerState) => void;
}

export type MapTheme =
  | 'wasteland'
  | 'city'
  | 'swamp'
  | 'snow'
  | 'lava'
  | 'desert'
  | 'cyber'
  | 'jungle'
  | 'ocean'
  | 'grave'
  | 'crystal'
  | 'sky'
  | 'factory'
  | 'space'
  | 'void';

export interface StageDef {
  n: string;
  hp: number;
  sp: number;
  dm: number;
  sr: number;
  bg: string;
  accent: string;
  theme: MapTheme;
  bossC: string;
}

export type EnemyShape =
  | 'round'
  | 'tri'
  | 'box'
  | 'hex'
  | 'wing'
  | 'ghost'
  | 'spike'
  | 'blob'
  | 'star'
  | 'drop';

export type EnemyBehavior = 'chase' | 'dash' | 'zig' | 'shoot' | 'split' | 'explode';

export interface EnemyTemplate {
  n: string;
  sh: EnemyShape;
  r: number;
  hp: number;
  sp: number;
  dm: number;
  xp: number;
  c: string;
  b: EnemyBehavior;
  hn?: number;
}

export interface EnemyEntity {
  x: number;
  y: number;
  z?: number;
  vz?: number;
  r: number;
  hp: number;
  mh: number;
  sp: number;
  dm: number;
  c: string;
  xp: number;
  b?: EnemyBehavior;
  sh?: EnemyShape;
  hn?: number;
  n?: string;
  ph?: number;
  dc?: number;
  ds?: number;
  mini?: number;
  boss?: number;
  lv?: number;
  gi?: number;
  t?: number;
  cd?: number;
  fr?: number;
  a: number;
  f: number;
  sw?: number;
  bn?: number;
  burnT?: number;
  burnDps?: number;
  poisonT?: number;
  poisonDps?: number;
  stunT?: number;
  lastHitVx?: number;
  lastHitVy?: number;
  lastHitPow?: number;
}

export interface PlayerState {
  x: number;
  y: number;
  r: number;
  hp: number;
  mx: number;
  sp: number;
  xp: number;
  lv: number;
  need: number;
  dm: number;
  rm: number;
  ex: number;
  pi: number;
  mg: number;
  cd: number;
  tier: number;
  ang: number;
  pitch: number;
  gp: number;
  cr: number;
  cm: number;
  rg: number;
  ls: number;
  ar: number;
  bs: number;
  bz: number;
  xb: number;
  sl: number;
  bn: number;
  xm: number;
  mm?: number;
  fr?: number;
  shotCount?: number;
  ammo?: number;
  maxAmmo?: number;
}

export interface BulletEntity {
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  pitch?: number;
  d: number;
  k: number;
  p: number;
  l: number;
  h: Set<EnemyEntity>;
  c: string;
  w: number;
  bl: number;
  kind: BulletKind;
  knock: number;
  homing: number;
  hitSlow: number;
  rocketJump?: boolean;
  tracer?: boolean;
  trail?: { x: number; y: number; z?: number }[];
  aiOwner?: string;
  gunId?: number;
  isRgn?: boolean;
  grenadeId?: string;
  grenadeFx?: 'normal' | 'shockwave' | 'redwave';
  projShape?: ProjectileShape;
  projParts?: GunPart[];
  projColor?: string;
  projScale?: number;
  projSpin?: number;
  projTrail?: ProjectileTrail;
  projTraits?: ProjectileTrait[];
  projBounces?: number;
  projSplitCount?: number;
  projChainCount?: number;
  projAge?: number;
  projReturning?: boolean;
  projInitLife?: number;
}

export interface StuckBulletEntity {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  w: number;
  c: string;
  kind: BulletKind;
  life: number;
  maxLife: number;
}

export interface EnemyBulletEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  d: number;
  l: number;
  c: string;
}

export interface OrbEntity {
  x: number;
  y: number;
  v: number;
}

export interface ExplosionFx {
  x: number;
  y: number;
  z?: number;
  r: number;
  t: number;
  maxT: number;
  seed: number;
  fx?: 'normal' | 'shockwave' | 'redwave';
}

export interface SmokeFx {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  life: number;
  maxLife: number;
  c: string;
}

export interface ShellFx {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  vr: number;
  life: number;
  c: string;
}

export interface DebrisFx {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  sx: number;
  sy: number;
  sz: number;
  c: string;
  shape: 'box' | 'wedge' | 'sph';
  restTime: number;
  life: number;
  settled: boolean;
}

export interface DamageNumber {
  x: number;
  y: number;
  v: number;
  t: number;
  k?: number;
  p?: number;
}

export interface AllyBulletFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  l: number;
  c: string;
}

export interface PassiveMods {
  dmMult?: number;
  rmMult?: number;
  spMult?: number;
  mgMult?: number;
  bsMult?: number;
  bzMult?: number;
  xmMult?: number;
  dashMult?: number;
  jumpMult?: number;
  gravMult?: number;
  reloadMult?: number;
  coinMult?: number;
  mx?: number;
  ar?: number;
  cr?: number;
  cm?: number;
  rg?: number;
  ls?: number;
  pi?: number;
  xb?: number;
  sl?: number;
  bn?: number;
  mm?: number;
  auraFx?: 'toxic' | 'volt';
}

export interface SkinDef {
  id: string;
  n: string;
  p: number;
  o: string;
  i: string | null;
  d?: 'cat' | 'ninja' | 'robot' | 'astro' | 'skull' | 'crown';
  passiveShort?: string;
  passiveDesc?: string;
  passive?: PassiveMods;
}

export interface AuraDef {
  id: string;
  n: string;
  p: number;
  c?: string;
  k?: 'flame' | 'ring' | 'orbit' | 'spark' | 'halo' | 'rainbow';
  passiveShort?: string;
  passiveDesc?: string;
  passive?: PassiveMods;
}

export interface CustomGunDef extends Omit<GunDef, 'id'> {
  cid: string;
  createdBy?: string;
  createdAt?: number;
  prompt?: string;
}

export interface SaveData {
  acct: string | null;
  tut: number;
  nick: string;
  coins: number;
  own: { s: string[]; a: string[]; m?: string[]; g?: string[] };
  eq: { s: string; a: string; m?: string; g?: string };
  friends: string[];
  seen: number[];
  best: number;
  bestLv: number;
  maxStg: number;
  customGuns?: CustomGunDef[];
  equippedCustomGunId?: string | null;
  accountXp?: number;
  dailyMissions?: DailyMissionState;
  gunGrades?: Record<string, WeaponGrade>;
  weaponSkins?: Record<string, string>;
  ts: number;
}

export type PvpTeamId = 'red' | 'blue';
export type PvpTeamMode = 'ffa' | 'team';
export type WeatherMode = 'clear' | 'rain' | 'evening' | 'night' | 'fog';

export interface PeerPresence {
  v?: number;
  gid?: string | null;
  nk?: string | null;
  rc?: string | null;
  rmode?: 'coop' | 'pvp';
  st?: 'lobby' | 'play';
  h?: number;
  go?: number;
  d?: number;
  x?: number;
  y?: number;
  pz?: number;
  vx?: number;
  vy?: number;
  a?: number;
  pitch?: number;
  g?: number;
  sk?: string;
  au?: string;
  m?: string;
  gr?: string;
  slot?: 'gun' | 'melee' | 'grenade';
  hp?: number;
  mx?: number;
  lv?: number;
  k?: number;
  f?: number;
  stg?: number;
  invuln?: number;
  ai?: number;
  wg?: WeaponGrade | null;
  ax?: number;
  tm?: PvpTeamMode;
  tA?: number;
  tB?: number;
  team?: PvpTeamId;
  tmap?: Record<string, PvpTeamId>;
  env?: WeatherMode;
  stealth?: number;
}

export interface RoomPeerInfo {
  peer: string;
  by: string | null;
  isMe: boolean;
  presence: PeerPresence;
  updatedAt: number;
}

export interface TutorialStep {
  t: string;
  d: string;
  fd?: string;
  chk?: () => boolean;
  hl?: number;
  info?: number;
}

export type SceneMode =
  | 'menu'
  | 'play'
  | 'codex'
  | 'gunview'
  | 'shop'
  | 'forge'
  | 'missions'
  | 'social'
  | 'pvp'
  | 'code'
  | 'addfriend'
  | 'room'
  | 'login'
  | 'nick'
  | 'acct'
  | 'help';

export interface MenuButton {
  t: string;
  s?: string;
  ic?: number;
  go?: number | boolean;
  dis?: boolean;
  w?: number;
  f: () => void;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderNick: string;
  isAi: boolean;
  isSystem?: boolean;
  isMe?: boolean;
  text: string;
  color: string;
  ts: number;
}

export interface SpectateCamState {
  active: boolean;
  mode: 'self' | 'target';
  label: string;
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  ang: number;
  pitch: number;
  roll: number;
  hidePeerId?: string;
  showViewmodel: boolean;
  sk: string;
  au: string;
  gunTier: number;
  slot: 'gun' | 'melee' | 'grenade';
  meleeId: string;
  grenadeId: string;
  gunGrade?: WeaponGrade | null;
  isMoving: boolean;
}

