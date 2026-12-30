import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  BulletKind,
  CustomGunDef,
  GunMechanism,
  GunPart,
  GunPartRole,
  GunPartShape,
  PartColorKey,
  ProjectileShape,
  ProjectileTrail,
  ProjectileTrait,
} from './src/game/types.ts';
import {
  GRENADE_WEAPONS,
  VALID_GRENADE_IDS,
  getGrenadeById,
  getLauncherGrenadeSpec,
} from './src/game/grenades.ts';

export type WeaponClass =
  | 'pistol'
  | 'revolver'
  | 'smg'
  | 'shotgun'
  | 'ar'
  | 'sniper'
  | 'lmg'
  | 'gatling'
  | 'launcher';

export interface WeaponPromptSpec {
  gunName: string;
  details: string;
  targetNick?: string;
  attempt: number;
  weaponClass: WeaponClass;
  fireMode: 'semi' | 'burst' | 'auto';
  explicitFireMode: boolean;
  bullpup: boolean;
  isCustomSilhouette: boolean;
  energy: boolean;
  frost: boolean;
  fire: boolean;
  toxic: boolean;
  voidTheme: boolean;
  dual: boolean;
  alternateFire: boolean;
  gatling: boolean;
  silenced: boolean;
  scoped: boolean;
  redDot: boolean;
  bipod: boolean;
  drumMag: boolean;
  bayonet: boolean;
  laserSight: boolean;
  muzzleBrake: boolean;
  bodyKey: PartColorKey;
  trimKey: PartColorKey;
  gripKey: PartColorKey;
  glowKey: PartColorKey;
  colorHex: string;
  explicitDamage?: number;
  explicitRpm?: number;
  explicitMag?: number;
  explicitPellets?: number;
  explicitPierce?: number;
  explicitSlow?: number;
  explicitHoming?: number;
  explicitBlast?: number;
  explicitKnock?: number;
  explicitHs?: number;
  explicitSpeed?: number;
  explicitSpread?: number;
  explicitPen?: number;
  explicitColorHex?: string;
  negSilenced?: boolean;
  negScoped?: boolean;
  negDual?: boolean;
  negGatling?: boolean;
  negBipod?: boolean;
  negHoming?: boolean;
  negBlast?: boolean;
  projectileDetails?: string;
  explicitProjShape?: ProjectileShape;
  explicitProjColor?: string;
  explicitProjScale?: number;
  explicitProjSpin?: number;
  explicitProjTrail?: ProjectileTrail;
  projTraitDetails?: string;
  explicitProjTraits: ProjectileTrait[];
  negProjTraits: ProjectileTrait[];
  explicitProjBounces?: number;
  explicitProjSplitCount?: number;
  explicitProjChainCount?: number;
  explicitProjGrenadeId?: string;
}

const VALID_PART_COLORS = new Set<PartColorKey>(['d', 'k', 'm', 's', 'w', 'r', 'f', 'b', 't', 'o', 'g', 'p', 'a']);
const VALID_PART_SHAPES = new Set<GunPartShape>(['poly', 'cyl', 'cone', 'bipod']);
const VALID_PART_ROLES = new Set<GunPartRole>(['slide', 'bolt', 'handle', 'cyl', 'hammer', 'barrel']);
const VALID_MECHS = new Set<GunMechanism>(['closed', 'open', 'bolt', 'revolver', 'rocket', 'break', 'muzzle']);
const VALID_BULLET_KINDS = new Set<BulletKind>([
  'ball',
  'bullet',
  'slug',
  'rifle',
  'sniper',
  'tracer',
  'grenade',
  'rocket',
  'missile',
]);
const VALID_PROJ_SHAPES = new Set<ProjectileShape>([
  'auto',
  'orb',
  'beam',
  'blade',
  'shuriken',
  'arrow',
  'spear',
  'star',
  'heart',
  'ring',
  'cube',
  'diamond',
  'cross',
  'spike',
  'rocket',
  'missile',
  'grenade',
  'custom',
]);
const VALID_PROJ_TRAILS = new Set<ProjectileTrail>(['none', 'spark', 'smoke', 'glow', 'flame', 'ice']);
export const VALID_PROJ_TRAITS = new Set<ProjectileTrait>([
  'bounce',
  'split',
  'chain',
  'burn',
  'poison',
  'freeze',
  'stun',
  'gravity',
  'boomerang',
  'lifesteal',
  'vortex',
  'homing',
  'pierce',
  'explosive',
]);

export function sanitizeProjTraits(raw: unknown): ProjectileTrait[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<ProjectileTrait>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_PROJ_TRAITS.has(item as ProjectileTrait)) {
      out.add(item as ProjectileTrait);
    }
    if (out.size >= 10) break;
  }
  return [...out];
}

export const clampNum = (v: unknown, lo: number, hi: number, fallback: number): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(lo, Math.min(hi, v));
};

const bx = (c: PartColorKey, x: number, y: number, w: number, h: number, role?: GunPartRole): GunPart =>
  role ? [c, [x, y, x + w, y, x + w, y + h, x, y + h], 'poly', role] : [c, [x, y, x + w, y, x + w, y + h, x, y + h], 'poly'];

const cyl = (c: PartColorKey, x: number, y: number, w: number, h: number, role?: GunPartRole): GunPart =>
  role ? [c, [x, y, x + w, y, x + w, y + h, x, y + h], 'cyl', role] : [c, [x, y, x + w, y, x + w, y + h, x, y + h], 'cyl'];

const cone = (c: PartColorKey, x0: number, y0t: number, y0b: number, x1: number, y1t: number, y1b: number): GunPart => [
  c,
  [x0, y0t, x1, y1t, x1, y1b, x0, y0b],
  'cone',
];

const pl = (c: PartColorKey, ...q: number[]): GunPart => [c, q, 'poly'];

const gr = (c: PartColorKey, x: number, y: number, h: number, w = 7): GunPart =>
  pl(c, x + 1, y, x + w, y, x + w - 2, y + h, x - 1, y + h);

const mg = (c: PartColorKey, x: number, y: number, w: number, h: number, slant = 0): GunPart =>
  pl(c, x, y, x + w, y, x + w + slant, y + h, x + slant, y + h);

export function sanitizeGunParts(rawParts: unknown): GunPart[] {
  if (!Array.isArray(rawParts)) return [];
  const out: GunPart[] = [];
  for (const item of rawParts) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const cRaw = item[0];
    const colorKey: PartColorKey =
      typeof cRaw === 'string' && VALID_PART_COLORS.has(cRaw as PartColorKey) ? (cRaw as PartColorKey) : 'd';
    const qRaw = item[1];
    if (!Array.isArray(qRaw) || qRaw.length < 6 || qRaw.length > 16 || qRaw.length % 2 !== 0) continue;
    const coords: number[] = [];
    let validCoords = true;
    for (let i = 0; i < qRaw.length; i++) {
      const n = Number(qRaw[i]);
      if (!Number.isFinite(n)) {
        validCoords = false;
        break;
      }
      coords.push(Math.round(Math.max(i % 2 === 0 ? -55 : -42, Math.min(i % 2 === 0 ? 110 : 42, n)) * 100) / 100);
    }
    if (!validCoords) continue;
    const shapeRaw = item[2];
    const shape: GunPartShape =
      typeof shapeRaw === 'string' && VALID_PART_SHAPES.has(shapeRaw as GunPartShape) ? (shapeRaw as GunPartShape) : 'poly';
    const roleRaw = item[3];
    if (typeof roleRaw === 'string' && VALID_PART_ROLES.has(roleRaw as GunPartRole)) {
      out.push([colorKey, coords, shape, roleRaw as GunPartRole]);
    } else {
      out.push([colorKey, coords, shape]);
    }
    if (out.length >= 64) break;
  }
  return out;
}

export function sanitizeProjParts(rawParts: unknown): GunPart[] {
  if (!Array.isArray(rawParts)) return [];
  const out: GunPart[] = [];
  for (const item of rawParts) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const cRaw = item[0];
    const colorKey: PartColorKey =
      typeof cRaw === 'string' && VALID_PART_COLORS.has(cRaw as PartColorKey) ? (cRaw as PartColorKey) : 'a';
    const qRaw = item[1];
    if (!Array.isArray(qRaw) || qRaw.length < 6 || qRaw.length > 16 || qRaw.length % 2 !== 0) continue;
    const coords: number[] = [];
    let validCoords = true;
    for (let i = 0; i < qRaw.length; i++) {
      const n = Number(qRaw[i]);
      if (!Number.isFinite(n)) {
        validCoords = false;
        break;
      }
      coords.push(Math.round(Math.max(-20, Math.min(20, n)) * 100) / 100);
    }
    if (!validCoords) continue;
    const shapeRaw = item[2];
    const shape: GunPartShape =
      typeof shapeRaw === 'string' && VALID_PART_SHAPES.has(shapeRaw as GunPartShape) ? (shapeRaw as GunPartShape) : 'poly';
    out.push([colorKey, coords, shape]);
    if (out.length >= 16) break;
  }
  return out;
}

export function ensureDualGunParts(parts: GunPart[], dual: boolean): GunPart[] {
  if (!dual || parts.length === 0) return parts;
  if (parts.length % 2 === 0) {
    const half = parts.length / 2;
    let identical = true;
    for (let i = 0; i < half; i++) {
      const a = parts[i];
      const b = parts[i + half];
      if (a[0] !== b[0] || a[2] !== b[2] || a[1].length !== b[1].length) {
        identical = false;
        break;
      }
      for (let k = 0; k < a[1].length; k++) {
        if (Math.abs(a[1][k] - b[1][k]) > 0.01) {
          identical = false;
          break;
        }
      }
      if (!identical) break;
    }
    if (identical) return parts;
  }
  const cloneList = (src: GunPart[]) =>
    src.map((p): GunPart => [p[0], [...p[1]], ...(p[2] ? [p[2]] : []), ...(p[3] ? [p[3]] : [])] as GunPart);
  const capped = parts.slice(0, 32);
  return [...cloneList(capped), ...cloneList(capped)].slice(0, 64);
}

export function sanitizeCustomGun(
  raw: unknown,
  meta?: { cid?: string; createdBy?: string; createdAt?: number; prompt?: string }
): CustomGunDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  const dual = Boolean(g.dual);
  const rawParts = sanitizeGunParts(g.a);
  if (rawParts.length < 2) return null;
  const parts = ensureDualGunParts(rawParts, dual);

  let maxX = 24;
  for (const p of parts) {
    for (let i = 0; i < p[1].length; i += 2) {
      if (p[1][i] > maxX) maxX = p[1][i];
    }
  }
  const z = Math.round(clampNum(g.z, 0.45, 1.8, 0.9) * 100) / 100;
  const ml = Math.round(clampNum(maxX * z, 12, 140, 32) * 10) / 10;
  const colorRaw = typeof g.c === 'string' ? g.c.trim() : '';
  const c = /^#[0-9a-fA-F]{6}$/.test(colorRaw) ? colorRaw.toLowerCase() : '#ffd166';
  const cidCandidate = typeof meta?.cid === 'string' ? meta.cid : typeof g.cid === 'string' ? g.cid : '';
  const cid = /^[a-zA-Z0-9_-]{4,48}$/.test(cidCandidate)
    ? cidCandidate
    : `cg_${crypto.randomBytes(6).toString('hex')}`;

  const mech: GunMechanism =
    typeof g.mech === 'string' && VALID_MECHS.has(g.mech as GunMechanism) ? (g.mech as GunMechanism) : 'closed';
  const bulletKind: BulletKind =
    typeof g.bulletKind === 'string' && VALID_BULLET_KINDS.has(g.bulletKind as BulletKind)
      ? (g.bulletKind as BulletKind)
      : 'rifle';

  const r = Math.round(clampNum(g.r, 0.01, 3.0, 0.14) * 1000) / 1000;
  const rpm = Math.round(clampNum(g.rpm, 20, 6000, Math.round(60 / r)));
  const b = Math.round(clampNum(g.b, 1, 32, 1));
  const rawF = typeof g.f === 'number' && Number.isFinite(g.f) ? g.f : b > 1 ? 0.08 : 0.12;
  const f = Math.round(clampNum(rawF > 0.35 ? (b > 1 ? 0.08 : 0.12) : rawF, 0.01, 0.32, b > 1 ? 0.08 : 0.12) * 1000) / 1000;
  const mag = Math.round(clampNum(g.mag ?? g.tk, 1, 999, 30));
  const catStr = typeof g.cat === 'string' && g.cat.trim() ? g.cat.trim().slice(0, 20) : 'AI 커스텀';
  const tyStr = typeof g.ty === 'string' && g.ty.trim() ? g.ty.trim().slice(0, 24) : '특수 화기';
  const gatling = Boolean(g.gatling);
  const fireMode: 'semi' | 'burst' | 'auto' =
    g.fireMode === 'semi' || g.fireMode === 'burst' || g.fireMode === 'auto'
      ? g.fireMode
      : gatling || catStr.includes('기관') || catStr.includes('소총') || tyStr.includes('기관')
      ? 'auto'
      : 'semi';

  return {
    cid,
    cat: catStr,
    n: typeof g.n === 'string' && g.n.trim() ? g.n.trim().slice(0, 40) : 'AI 커스텀 건',
    ty: tyStr,
    desc: typeof g.desc === 'string' && g.desc.trim() ? g.desc.trim().slice(0, 180) : '관리자가 AI로 설계한 전용 무기입니다.',
    cal: typeof g.cal === 'string' && g.cal.trim() ? g.cal.trim().slice(0, 24) : '5.56mm Custom',
    rpm,
    pen: Math.round(clampNum(g.pen, 1, 10, 4)),
    hs: Math.round(clampNum(g.hs, 1.0, 6.0, 1.5) * 100) / 100,
    mech,
    bulletKind,
    knock: Math.round(clampNum(g.knock, 0, 1200, 120)),
    homing: Math.round(clampNum(g.homing, 0, 15, 0) * 10) / 10,
    hitSlow: Math.round(clampNum(g.hitSlow, 0, 0.95, 0) * 100) / 100,
    silenced: Boolean(g.silenced),
    scoped: Boolean(g.scoped),
    dual,
    alternateFire: Boolean(g.alternateFire),
    gatling,
    fireMode,
    mag,
    tk: mag,
    r,
    b,
    s: Math.round(clampNum(g.s, 0, 0.55, 0.04) * 1000) / 1000,
    f,
    p: Math.round(clampNum(g.p, 1, 30, 1)),
    v: Math.round(clampNum(g.v, 320, 2500, 850)),
    l: Math.round(clampNum(g.l, 0.25, 5.0, 1.25) * 100) / 100,
    w: Math.round(clampNum(g.w, 1.5, 24, 3.2) * 10) / 10,
    x: Math.round(clampNum(g.x, 0, 360, 0)),
    d: Math.round(clampNum(g.d, 1, 2000, 28)),
    c,
    a: parts,
    z,
    ml,
    createdBy: meta?.createdBy || (typeof g.createdBy === 'string' ? g.createdBy.slice(0, 20) : undefined),
    createdAt: meta?.createdAt || (typeof g.createdAt === 'number' && Number.isFinite(g.createdAt) ? g.createdAt : Date.now()),
    prompt: meta?.prompt || (typeof g.prompt === 'string' ? g.prompt.slice(0, 240) : undefined),
    ...(typeof g.projShape === 'string' && VALID_PROJ_SHAPES.has(g.projShape as ProjectileShape)
      ? { projShape: g.projShape as ProjectileShape }
      : {}),
    ...(Array.isArray(g.projParts) && sanitizeProjParts(g.projParts).length > 0
      ? { projParts: sanitizeProjParts(g.projParts) }
      : {}),
    ...(typeof g.projColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(g.projColor.trim())
      ? { projColor: g.projColor.trim().toLowerCase() }
      : {}),
    ...(typeof g.projScale === 'number' && Number.isFinite(g.projScale)
      ? { projScale: Math.round(clampNum(g.projScale, 0.4, 4.0, 1.0) * 100) / 100 }
      : {}),
    ...(typeof g.projSpin === 'number' && Number.isFinite(g.projSpin)
      ? { projSpin: Math.round(clampNum(g.projSpin, 0, 25, 0) * 10) / 10 }
      : {}),
    ...(typeof g.projTrail === 'string' && VALID_PROJ_TRAILS.has(g.projTrail as ProjectileTrail)
      ? { projTrail: g.projTrail as ProjectileTrail }
      : {}),
    ...(typeof g.projDesc === 'string' && g.projDesc.trim()
      ? { projDesc: g.projDesc.trim().slice(0, 80) }
      : {}),
    ...(Array.isArray(g.projTraits) && sanitizeProjTraits(g.projTraits).length > 0
      ? { projTraits: sanitizeProjTraits(g.projTraits) }
      : {}),
    ...(typeof g.projBounces === 'number' && Number.isFinite(g.projBounces) && g.projBounces > 0
      ? { projBounces: Math.round(clampNum(g.projBounces, 1, 10, 2)) }
      : {}),
    ...(typeof g.projSplitCount === 'number' && Number.isFinite(g.projSplitCount) && g.projSplitCount > 0
      ? { projSplitCount: Math.round(clampNum(g.projSplitCount, 2, 12, 4)) }
      : {}),
    ...(typeof g.projChainCount === 'number' && Number.isFinite(g.projChainCount) && g.projChainCount > 0
      ? { projChainCount: Math.round(clampNum(g.projChainCount, 1, 10, 3)) }
      : {}),
    ...(typeof g.projTraitDesc === 'string' && g.projTraitDesc.trim()
      ? { projTraitDesc: g.projTraitDesc.trim().slice(0, 120) }
      : {}),
    ...(typeof g.projGrenadeId === 'string' && VALID_GRENADE_IDS.has(g.projGrenadeId.trim())
      ? { projGrenadeId: g.projGrenadeId.trim() }
      : {}),
  };
}

function extractFirstNumber(text: string, patterns: RegExp[], lo: number, hi: number): number | undefined {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const val = Number(m[1]);
      if (Number.isFinite(val)) return Math.max(lo, Math.min(hi, val));
    }
  }
  return undefined;
}

export function parseWeaponPromptSpec(input: {
  gunName: string;
  details: string;
  projectileDetails?: string;
  projShape?: ProjectileShape;
  projTraits?: ProjectileTrait[];
  projTraitDetails?: string;
  projGrenadeId?: string;
  targetNick?: string;
  attempt?: number;
}): WeaponPromptSpec {
  const gunName = (input.gunName || '').trim();
  const details = (input.details || '').trim();
  const projectileDetails = (input.projectileDetails || '').trim();
  const projTraitDetails = (input.projTraitDetails || '').trim();
  const raw = `${gunName} ${details} ${projectileDetails} ${projTraitDetails}`.trim();
  const q = raw.toLowerCase();
  const pq = `${projectileDetails} ${projTraitDetails}`.toLowerCase();
  const attempt = Math.max(1, Math.min(99, Math.floor(input.attempt || 1)));

  const hasAny = (kws: string[]) => kws.some((k) => q.includes(k));
  const isNegated = (kws: string[]) =>
    kws.some((k) => {
      const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return (
        new RegExp(`${esc}\\s*(?:은|는|이|가|을|를)?\\s*(?:없는|없게|없이|빼고|제외|안\\s*달|안달|말고|아닌|금지)`).test(q) ||
        new RegExp(`(?:no|without)\\s+${esc}`).test(q)
      );
    });

  const gatlingKws = ['개틀링', '미니건', '발칸', '회전총열', '회전 총열', 'gatling', 'minigun', 'vulcan'];
  const dualKws = ['쌍권총', '듀얼', '이중', '쌍둥이', '양손', '트윈', 'dual', 'twin', 'akimbo'];
  const silencedKws = ['소음기', '무소음', '사일런서', '스텔스', '암살', 'silenced', 'suppressor', 'stealth'];
  const scopedKws = ['스코프', '조준경', '망원', '배율', '저격경', '레일 스코프', 'scope', 'optic'];
  const bipodKws = ['양각대', '바이포드', '거치대', '삼각대', 'bipod'];
  const homingKws = ['유도탄', '유도', '호밍', '추적탄', 'homing'];
  const blastKws = ['폭발', '유탄', '로켓', '미사일', '고폭'];

  const negGatling = isNegated(gatlingKws);
  const negDual = isNegated(dualKws);
  const negSilenced = isNegated(silencedKws);
  const negScoped = isNegated(scopedKws);
  const negBipod = isNegated(bipodKws);
  const negHoming = isNegated(homingKws);
  const negBlast = isNegated(blastKws);

  const gatling = !negGatling && hasAny(gatlingKws);
  const dual = !negDual && hasAny(dualKws);
  const alternateFire = dual && hasAny(['번갈아', '교대', 'alternate']);
  const bullpup = hasAny(['불펍', 'bullpup', 'aug', '파마스', 'famas', '타보르', 'p90']);
  const isCustomSilhouette = hasAny([
    '모양',
    '형태',
    '생긴',
    '드래곤',
    '용의',
    '용 ',
    '바나나',
    '상어',
    '고래',
    '물고기',
    '공룡',
    '해골',
    '고양이',
    '강아지',
    '토끼',
    '오리',
    '펭귄',
    '늑대',
    '사자',
    '호랑이',
    '봉황',
    '피닉스',
    '유니콘',
    '검 ',
    '검기',
    '장검',
    '대검',
    '카타나',
    '칼 ',
    '도끼',
    '망치',
    '해머',
    '낫 ',
    '창 ',
    '삼지창',
    '지팡이',
    '완드',
    '기타',
    '바이올린',
    '우산',
    '삽 ',
    '곡괭이',
    '프라이팬',
    '활',
    '석궁',
    '대포',
    '캐논',
    '우주선',
    '로봇',
    '하트',
    '별 ',
    '사과',
    '피자',
    '호박',
    '장난감',
    '물총',
    '화염방사',
    '빔포',
    '레이저포',
    '플라즈마포',
    '포신',
    'dragon',
    'banana',
    'shark',
    'whale',
    'fish',
    'dino',
    'skull',
    'cat',
    'dog',
    'phoenix',
    'unicorn',
    'sword',
    'katana',
    'blade',
    'axe',
    'hammer',
    'scythe',
    'spear',
    'trident',
    'staff',
    'wand',
    'guitar',
    'umbrella',
    'pickaxe',
    'bow',
    'crossbow',
    'cannon',
    'spaceship',
    'robot',
    'heart',
    'pizza',
    'flamethrower',
  ]);

  let weaponClass: WeaponClass = 'ar';
  if (gatling) {
    weaponClass = 'gatling';
  } else if (
    hasAny([
      '로켓',
      'rpg',
      '바주카',
      '유탄',
      '미사일',
      '런처',
      '박격포',
      '캐논',
      '대포',
      '포신',
      '화염방사',
      '레이저포',
      '빔포',
      '플라즈마포',
      'rocket',
      'launcher',
      'missile',
      'bazooka',
      'cannon',
      'mortar',
      'flamethrower',
      'bfg',
      'grenade launcher',
    ])
  ) {
    weaponClass = 'launcher';
  } else if (hasAny(['저격', '스나이퍼', '대물', '레일건', 'dmr', '지정사수', '볼트액션', 'sniper', 'railgun', '.50', 'bmg'])) {
    weaponClass = 'sniper';
  } else if (hasAny(['산탄', '샷건', '더블배럴', '브리처', '소드오프', 'shotgun', '12게이지', '12 gauge'])) {
    weaponClass = 'shotgun';
  } else if (hasAny(['기관단총', 'smg', '벡터', 'vector', 'mp5', 'mp7', '우지', 'uzi', 'p90', '비존', '톰슨', '서브머신'])) {
    weaponClass = 'smg';
  } else if (hasAny(['리볼버', '매그넘', '피스메이커', 'revolver', 'magnum', '.357', '.44'])) {
    weaponClass = 'revolver';
  } else if (hasAny(['경기관총', '중기관총', '기관총', '분대지원', 'lmg', 'hmg', 'm249', 'm60', 'pkm', 'machine gun'])) {
    weaponClass = 'lmg';
  } else if (hasAny(['권총', '피스톨', '데글', '데저트 이글', '글록', '콜트', '베레타', 'pistol', 'deagle', 'glock']) || (dual && !hasAny(['소총', '라이플', '산탄', '저격', '기관']))) {
    weaponClass = 'pistol';
  }

  let fireMode: 'semi' | 'burst' | 'auto' =
    weaponClass === 'pistol' || weaponClass === 'revolver' || weaponClass === 'sniper' || weaponClass === 'shotgun' || weaponClass === 'launcher'
      ? 'semi'
      : 'auto';
  let explicitFireMode = false;
  if (hasAny(['3점사', '점사', '버스트', 'burst'])) {
    fireMode = 'burst';
    explicitFireMode = true;
  } else if (hasAny(['단발', '세미', 'semi', '볼트액션', '펌프'])) {
    fireMode = 'semi';
    explicitFireMode = true;
  } else if (hasAny(['연사', '풀오토', '전자동', '초고속 연사', 'full-auto', 'full auto']) || (q.includes('자동') && !q.includes('반자동'))) {
    fireMode = 'auto';
    explicitFireMode = true;
  }

  const energy = hasAny(['플라즈마', '레이저', '펄스', '에너지', '광선', '레일건', '아크', '테슬라', '전자기', '사이버', '네온', 'plasma', 'laser', 'pulse', 'energy', 'neon']);
  const frost = hasAny(['크라이오', '냉기', '빙결', '얼음', '서리', '프로스트', '아이스', '둔화', '슬로우', '감속', 'cryo', 'frost', 'ice', 'freeze']);
  const fire = hasAny(['화염', '불꽃', '인페르노', '마그마', '플레임', '용암', '폭염', '드래곤', 'fire', 'flame', 'inferno']);
  const toxic = hasAny(['맹독', '독성', '산성', '바이오', '에메랄드', '독', 'toxic', 'venom', 'acid', 'bio']);
  const voidTheme = hasAny(['공허', '어둠', '암흑', '섀도우', '팬텀', '보이드', '중력', '블랙홀', 'void', 'shadow', 'phantom', 'gravity']);

  const silenced = !negSilenced && hasAny(silencedKws);
  const scoped = !negScoped && hasAny(scopedKws);
  const redDot = !scoped && hasAny(['레드닷', '도트', '홀로그램', '홀로그래픽', '조준기', 'red dot', 'holo', 'reflex']);
  const bipod = !negBipod && hasAny(bipodKws);
  const drumMag = hasAny(['드럼', '대용량', '원통 탄창', '확장 탄창', 'drum']);
  const bayonet = hasAny(['총검', '칼날', '블레이드', 'bayonet']);
  const laserSight = hasAny(['레이저 사이트', '표적지시기', '표적 지시기', '레이저 포인터']);
  const muzzleBrake = hasAny(['머즐', '소염기', '컴펜세이터', '대형 총구', '총구 제동기']);

  // Parse body material / color
  let bodyKey: PartColorKey = weaponClass === 'sniper' || weaponClass === 'lmg' ? 'd' : 'k';
  let trimKey: PartColorKey = 'm';
  let gripKey: PartColorKey = 'k';
  let glowKey: PartColorKey = 'w';
  let colorHex = '#38bdf8';

  if (hasAny(['하얀', '하양', '화이트', '백색', '순백', '아이보리', '펄', 'white', 'ivory', 'pearl'])) {
    bodyKey = 'p';
    trimKey = 's';
    gripKey = 'd';
  } else if (hasAny(['은색', '실버', '티타늄', '크롬', '백금', '스틸', 'silver', 'chrome', 'titanium'])) {
    bodyKey = 's';
    trimKey = 'm';
    gripKey = 'k';
  } else if (hasAny(['황금', '금색', '골드', 'gold', 'brass'])) {
    bodyKey = 'g';
    trimKey = 'k';
    gripKey = 'p';
    colorHex = '#fbbf24';
    glowKey = 'g';
  } else if (hasAny(['나무', '우드', '호두', '클래식', '고전', 'wood', 'walnut'])) {
    bodyKey = 'd';
    trimKey = 'm';
    gripKey = 'f';
  } else if (hasAny(['사막', '탄색', '코요테', '샌드', '카키', 'tan', 'fde', 'desert'])) {
    bodyKey = 't';
    trimKey = 'd';
    gripKey = 'k';
    colorHex = '#d4a373';
  } else if (hasAny(['군용', '국방', '올리브', '밀리터리', '카모', 'olive', 'military'])) {
    bodyKey = 'o';
    trimKey = 'd';
    gripKey = 'k';
    colorHex = '#84cc16';
  } else if (hasAny(['검정', '블랙', '카본', '흑색', '어두운', '다크', 'black', 'carbon', 'dark'])) {
    bodyKey = 'k';
    trimKey = 'd';
    gripKey = 'k';
  }

  // Parse accent / energy glow color by EARLIEST mention in the prompt so secondary detail colors don't override the main body color
  const colorCandidates: Array<{ kws: string[]; hex: string; glow: PartColorKey }> = [
    { kws: ['하늘', '시안', '아이스', '크라이오', '푸른', '파랑', '파란', '청색', '블루', '전기', 'cyan', 'ice', 'blue', 'cryo'], hex: '#38bdf8', glow: 'w' },
    { kws: ['보라', '퍼플', '바이올렛', '플라즈마', '공허', 'purple', 'violet', 'plasma', 'void'], hex: '#a855f7', glow: 'a' },
    { kws: ['빨강', '빨간', '레드', '크림슨', '붉은', '적색', '루비', '화염', '불꽃', 'red', 'crimson', 'fire'], hex: '#ef4444', glow: 'r' },
    { kws: ['초록', '그린', '에메랄드', '독', '맹독', '그린네온', 'green', 'emerald', 'toxic'], hex: '#22c55e', glow: 'a' },
    { kws: ['주황', '오렌지', '호박', '엠버', 'orange', 'amber'], hex: '#fb923c', glow: 'a' },
    { kws: ['핑크', '마젠타', '분홍', '로즈', 'pink', 'magenta'], hex: '#ec4899', glow: 'a' },
    { kws: ['노랑', '노란', '옐로우', '바나나', '황금', '골드', '번개', 'gold', 'yellow', 'banana'], hex: '#facc15', glow: 'g' },
  ];
  let bestColorPos = Infinity;
  let bestColor: { hex: string; glow: PartColorKey } | null = null;
  for (const cand of colorCandidates) {
    for (const kw of cand.kws) {
      const idx = q.indexOf(kw);
      if (idx >= 0 && idx < bestColorPos) {
        bestColorPos = idx;
        bestColor = { hex: cand.hex, glow: cand.glow };
      }
    }
  }
  if (bestColor) {
    colorHex = bestColor.hex;
    glowKey = bestColor.glow;
  }
  const hexMatch = raw.match(/#([0-9a-fA-F]{6})\b/);
  const explicitColorHex = hexMatch ? `#${hexMatch[1].toLowerCase()}` : undefined;
  if (explicitColorHex) {
    colorHex = explicitColorHex;
  }

  // Numeric overrides from user prompt (wide limits so explicit requests are honored verbatim)
  const explicitDamage = extractFirstNumber(
    q,
    [/(?:피해량|데미지|공격력|딜|damage|dmg)\s*[:=]?\s*(\d{1,4})/, /(\d{1,4})\s*(?:피해량|데미지|공격력)/],
    1,
    2000
  );
  const explicitRpm = extractFirstNumber(
    q,
    [/(\d{2,4})\s*rpm/, /rpm\s*[:=]?\s*(\d{2,4})/, /(?:연사력|연사속도)\s*[:=]?\s*(\d{2,4})/],
    20,
    6000
  );
  const qForPellets = q.replace(/한\s*발당/g, '');
  const explicitPellets = extractFirstNumber(
    qForPellets,
    [/(?:산탄|펠릿|동시|한\s*번에)\s*[:=]?\s*(\d{1,2})\s*발?/, /(\d{1,2})\s*(?:산탄|펠릿)/],
    2,
    32
  );
  const explicitMag = extractFirstNumber(
    q,
    [/(?:탄창|장탄|장탄수|탄수)\s*[:=]?\s*(\d{1,3})\s*발?/, /(?<!산탄\s)(?<!펠릿\s)(?<!동시\s)(\d{1,3})\s*발\s*(?:탄창|이상)?/],
    1,
    999
  );
  const explicitPierce = extractFirstNumber(
    q,
    [/(\d{1,2})\s*(?:명|마리|회|겹)?\s*관통/, /관통\s*[:=]?\s*(\d{1,2})/],
    1,
    30
  );
  const explicitPen = extractFirstNumber(q, [/관통력\s*[:=]?\s*(\d{1,2})/], 1, 10);
  const explicitHs = extractFirstNumber(
    q,
    [/(?:치명|치명타|헤드|헤드샷|크리|크리티컬)\s*(?:배율)?\s*[:=×x]?\s*(\d+(?:\.\d+)?)\s*배?/],
    1.0,
    6.0
  );
  const explicitSpeed = extractFirstNumber(
    q,
    [/(?:탄속|총알\s*속도|투사체\s*속도)\s*[:=]?\s*(\d{3,4})/],
    320,
    2500
  );
  const explicitSpreadNum = extractFirstNumber(
    q,
    [/(?:탄퍼짐|분산|반동)\s*[:=]?\s*(0(?:\.\d+)?)/],
    0,
    0.55
  );
  const explicitSpread =
    explicitSpreadNum !== undefined
      ? explicitSpreadNum
      : hasAny(['무반동', '무오차', '탄퍼짐 없', '탄퍼짐 제로', '100% 명중', '백발백중'])
      ? 0
      : undefined;
  const explicitSlowPct = extractFirstNumber(
    q,
    [/(\d{1,2})\s*%?\s*(?:둔화|감속|슬로우)/, /(?:둔화|감속|슬로우)\s*[:=]?\s*(\d{1,2})\s*%?/],
    5,
    95
  );
  const explicitSlow = explicitSlowPct !== undefined ? Math.round(explicitSlowPct) / 100 : frost ? 0.4 : undefined;
  const explicitHomingNum = extractFirstNumber(q, [/(?:유도|호밍|추적)\s*[:=]?\s*(\d{1,2})/], 1, 15);
  const explicitHoming = negHoming
    ? 0
    : explicitHomingNum !== undefined
    ? explicitHomingNum
    : hasAny(['강력한 유도', '강한 유도', '풀 유도'])
    ? 9.5
    : hasAny(['약한 유도', '살짝 유도', '유도 기능', '유도탄', '호밍', '추적탄', '유도'])
    ? 5.5
    : undefined;
  const explicitBlastNum = extractFirstNumber(
    q,
    [/(?:폭발\s*반경|폭발\s*범위|폭발력|반경)\s*[:=]?\s*(\d{2,3})/, /(\d{2,3})\s*폭발/],
    15,
    360
  );
  const explicitBlast = negBlast
    ? 0
    : explicitBlastNum !== undefined
    ? explicitBlastNum
    : hasAny(blastKws)
    ? 75
    : undefined;
  const explicitKnock = extractFirstNumber(q, [/(?:넉백|밀쳐내기)\s*[:=]?\s*(\d{2,4})/], 0, 1200);

  // Detect explicit projectile shape, color, scale, spin, trail
  let explicitProjShape: ProjectileShape | undefined =
    input.projShape && input.projShape !== 'auto' && VALID_PROJ_SHAPES.has(input.projShape)
      ? input.projShape
      : undefined;
  const pSrc = pq || q;
  const pHas = (kws: string[]) => kws.some((k) => pSrc.includes(k));
  const fullHasProjCue =
    Boolean(pq) ||
    /(?:발사체|투사체|총알|탄환|쏘는|발사하)/.test(q);
  if (!explicitProjShape && fullHasProjCue) {
    if (pHas(['수리검', '표창', 'shuriken', '닌자 별'])) explicitProjShape = 'shuriken';
    else if (pHas(['하트', 'heart', '사랑'])) explicitProjShape = 'heart';
    else if (pHas(['초승달', '검기', '칼날', '블레이드', '참격', '슬래시', 'blade', 'crescent', 'slash'])) explicitProjShape = 'blade';
    else if (pHas(['화살', 'arrow'])) explicitProjShape = 'arrow';
    else if (pHas(['창', '랜스', '고드름', '얼음창', '드릴', 'spear', 'lance', 'icicle', 'drill'])) explicitProjShape = 'spear';
    else if (pHas(['십자가', '크로스', '성십자', 'cross'])) explicitProjShape = 'cross';
    else if (pHas(['별 모양', '별모양', '별 발사체', '별 총알', '별을', '스타', 'star'])) explicitProjShape = 'star';
    else if (pHas(['차크람', '원반', '고리', '에너지 링', '링 모양', '링 발사체', 'ring', 'chakram', 'disc'])) explicitProjShape = 'ring';
    else if (pHas(['다이아', '크리스탈', '수정', '보석', '프리즘', 'diamond', 'crystal'])) explicitProjShape = 'diamond';
    else if (pHas(['큐브', '정육면체', '네모', '블록', '상자', 'cube', 'box'])) explicitProjShape = 'cube';
    else if (pHas(['바늘', '가시', '침', '다트', '니들', 'spike', 'needle', 'dart'])) explicitProjShape = 'spike';
    else if (pHas(['레이저 빔', '빔', '광선', 'beam'])) explicitProjShape = 'beam';
    else if (pHas(['에너지볼', '플라즈마 볼', '구체', '불덩이', '화염구', '파이어볼', '구슬', '원형 탄', 'orb', 'fireball', 'sphere'])) explicitProjShape = 'orb';
    else if (pHas(['유도 미사일', '미사일', 'missile'])) explicitProjShape = 'missile';
    else if (pHas(['로켓탄', '로켓 포탄', 'rpg탄', 'rocket'])) explicitProjShape = 'rocket';
    else if (pHas(['유탄', '수류탄', 'grenade'])) explicitProjShape = 'grenade';
    else if (pq) explicitProjShape = 'custom';
  }
  let explicitProjGrenadeId: string | undefined =
    typeof input.projGrenadeId === 'string' && VALID_GRENADE_IDS.has(input.projGrenadeId.trim())
      ? input.projGrenadeId.trim()
      : undefined;
  if (!explicitProjGrenadeId && explicitProjShape === 'grenade') {
    if (pHas(['nuclear', '핵융합', '핵 수류탄', '핵탄'])) explicitProjGrenadeId = 'nuclear_rgn';
    else if (pHas(['cryo', '크라이오', '냉동', '빙결'])) explicitProjGrenadeId = 'cryo_rgn';
    else if (pHas(['plasma', '플라즈마'])) explicitProjGrenadeId = 'plasma_rgn';
    else if (pHas(['redwave', '레드웨이브', '빨간'])) explicitProjGrenadeId = 'redwave_rgn';
    else if (pHas(['shockwave', '쇼크웨이브', '파란'])) explicitProjGrenadeId = 'shockwave_rgn';
    else if (pHas(['mk.ii', 'mk2', '고폭탄'])) explicitProjGrenadeId = 'rgn_mk2';
    else if (pHas(['rgn'])) explicitProjGrenadeId = 'rgn';
  }
  if (explicitProjGrenadeId && !explicitProjShape) {
    explicitProjShape = 'grenade';
  }
  const explicitProjSpin =
    pHas(['회전', '빙글', '돌아가', '스핀', 'spin']) ||
    explicitProjShape === 'shuriken' ||
    explicitProjShape === 'star' ||
    explicitProjShape === 'cross' ||
    explicitProjShape === 'ring'
      ? 12
      : undefined;
  const explicitProjScale = pHas(['초대형', '엄청 큰', '거대', '왕만한', 'giant', 'huge', 'massive'])
    ? 2.1
    : pHas(['큰 ', '대형', '큼직', 'big', 'large'])
    ? 1.45
    : pHas(['초소형', '아주 작은', '미니', 'tiny', 'mini'])
    ? 0.65
    : undefined;
  let explicitProjTrail: ProjectileTrail | undefined;
  if (pHas(['얼음', '냉기', '빙결', '서리', '아이스', 'ice', 'frost', 'cryo'])) explicitProjTrail = 'ice';
  else if (pHas(['불꽃', '화염', '불타는', '마그마', 'flame', 'fire'])) explicitProjTrail = 'flame';
  else if (pHas(['연기', '스모크', 'smoke'])) explicitProjTrail = 'smoke';
  else if (pHas(['스파크', '전기', '번개', '아크', 'spark', 'lightning'])) explicitProjTrail = 'spark';
  else if (pHas(['네온', '발광', '빛나는', '잔상', 'glow', 'laser', '빔', 'beam'])) explicitProjTrail = 'glow';
  const projHexMatch = `${projectileDetails} ${projTraitDetails}`.match(/#([0-9a-fA-F]{6})\b/);
  const explicitProjColor = projHexMatch ? `#${projHexMatch[1].toLowerCase()}` : undefined;

  // Detect explicit projectile traits (from selected chips + natural language with negation guards)
  const traitSet = new Set<ProjectileTrait>(sanitizeProjTraits(input.projTraits));
  const negTraitSet = new Set<ProjectileTrait>();
  const traitSpecs: Array<[ProjectileTrait, string[]]> = [
    ['bounce', ['도탄', '바운스', '튕기', '튕김', '반사탄', '리코셰', 'ricochet', 'bounce']],
    ['split', ['분열', '클러스터', '확산탄', '자탄', '쪼개지', '쪼개짐', '갈라지', 'split', 'cluster']],
    ['chain', ['연쇄', '체인', '라이트닝', '번개 전이', '전이', 'chain lightning', 'chain']],
    ['burn', ['화상', '불붙', '연소', '소이탄', '도트 화염', 'burn', 'ignite']],
    ['poison', ['맹독', '독뎀', '중독', '독성', '포이즌', 'poison', 'toxic dot']],
    ['freeze', ['빙결', '얼리', '동결', '프로스트', '냉기 둔화', 'freeze', 'frost']],
    ['stun', ['기절', '스턴', '마비', '경직', 'stun', 'shock']],
    ['gravity', ['중력 낙하', '낙차', '포물선', '곡사', '중력', 'gravity', 'arc', 'drop']],
    ['boomerang', ['부메랑', '돌아오', '되돌아', '회귀', 'boomerang', 'return']],
    ['lifesteal', ['흡혈', '생명력 흡수', '체력 회복', '힐탄', '라이프스틸', 'lifesteal', 'vamp']],
    ['vortex', ['블랙홀', '중력장', '끌어당기', '흡인', '소용돌이', 'vortex', 'black hole', 'pull']],
    ['homing', ['유도탄', '유도', '호밍', '추적탄', 'homing']],
    ['pierce', ['관통탄', '관통', '뚫', 'pierce', 'penetrat']],
    ['explosive', ['폭발탄', '폭발', '고폭', '유탄', 'explosive', 'blast']],
  ];
  for (const [trait, kws] of traitSpecs) {
    if (isNegated(kws)) {
      negTraitSet.add(trait);
      traitSet.delete(trait);
    } else if (!traitSet.has(trait) && hasAny(kws)) {
      // Avoid accidental 'blast' or 'burn' unless requested in trait/details
      if (trait === 'gravity' && !/(?:중력\s*낙하|낙차|포물선|곡사|중력탄|gravity|parabol)/.test(q)) continue;
      if (trait === 'explosive' && negBlast) continue;
      if (trait === 'homing' && negHoming) continue;
      traitSet.add(trait);
    }
  }
  const explicitProjBounces = traitSet.has('bounce')
    ? extractFirstNumber(q, [/(\d{1,2})\s*(?:번|회)\s*(?:도탄|튕|바운스|반사)/, /(?:도탄|바운스)\s*[:=]?\s*(\d{1,2})/], 1, 10)
    : undefined;
  const explicitProjSplitCount = traitSet.has('split')
    ? extractFirstNumber(q, [/(\d{1,2})\s*(?:갈래|개|발)?\s*(?:분열|쪼개|자탄)/, /(?:분열|자탄)\s*[:=]?\s*(\d{1,2})/], 2, 12)
    : undefined;
  const explicitProjChainCount = traitSet.has('chain')
    ? extractFirstNumber(q, [/(\d{1,2})\s*(?:명|마리|회|체)?\s*(?:연쇄|체인|전이)/, /(?:연쇄|체인)\s*[:=]?\s*(\d{1,2})/], 1, 10)
    : undefined;

  return {
    gunName,
    details,
    targetNick: input.targetNick,
    attempt,
    weaponClass,
    fireMode,
    explicitFireMode,
    bullpup,
    isCustomSilhouette,
    energy,
    frost,
    fire,
    toxic,
    voidTheme,
    dual,
    alternateFire,
    gatling,
    silenced,
    scoped,
    redDot,
    bipod,
    drumMag,
    bayonet,
    laserSight,
    muzzleBrake,
    bodyKey,
    trimKey,
    gripKey,
    glowKey,
    colorHex,
    explicitDamage,
    explicitRpm,
    explicitMag,
    explicitPellets,
    explicitPierce,
    explicitSlow,
    explicitHoming,
    explicitBlast,
    explicitKnock,
    explicitHs,
    explicitSpeed,
    explicitSpread,
    explicitPen,
    explicitColorHex,
    negSilenced,
    negScoped,
    negDual,
    negGatling,
    negBipod,
    negHoming,
    negBlast,
    projectileDetails: projectileDetails || undefined,
    explicitProjShape,
    explicitProjColor,
    explicitProjScale,
    explicitProjSpin,
    explicitProjTrail,
    projTraitDetails: projTraitDetails || undefined,
    explicitProjTraits: [...traitSet],
    negProjTraits: [...negTraitSet],
    explicitProjBounces,
    explicitProjSplitCount,
    explicitProjChainCount,
  };
}

function getPartsBounds(parts: GunPart[]): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  hasFixedBody: boolean;
  hasBarrel: boolean;
  hasGrip: boolean;
  hasScope: boolean;
  hasSuppressor: boolean;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let hasFixedBody = false;
  let hasBarrel = false;
  let hasGrip = false;
  let hasScope = false;
  let hasSuppressor = false;

  for (const p of parts) {
    const q = p[1];
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < q.length; k += 2) {
      x0 = Math.min(x0, q[k]);
      x1 = Math.max(x1, q[k]);
      y0 = Math.min(y0, q[k + 1]);
      y1 = Math.max(y1, q[k + 1]);
    }
    minX = Math.min(minX, x0);
    maxX = Math.max(maxX, x1);
    minY = Math.min(minY, y0);
    maxY = Math.max(maxY, y1);

    const w = x1 - x0;
    const h = y1 - y0;
    const role = p[3];
    // Fixed central receiver: overlaps X=[0..22], Y=[-6..4], substantial size, not slide/bolt
    if (role !== 'slide' && role !== 'bolt' && x0 <= 12 && x1 >= 10 && y0 <= 2 && y1 >= -2 && w >= 12 && h >= 4) {
      hasFixedBody = true;
    }
    if (x1 >= 22 && y0 <= 2 && y1 >= -7 && w >= 8) {
      hasBarrel = true;
    }
    if (y1 >= 9 && x0 >= -8 && x1 <= 16) {
      hasGrip = true;
    }
    if (p[2] === 'cyl' && y0 <= -6 && w >= 7) {
      hasScope = true;
    }
    if (p[2] === 'cyl' && x1 >= 28 && h >= 3.4 && w >= 10 && y0 >= -6) {
      hasSuppressor = true;
    }
  }

  return { minX, maxX, minY, maxY, hasFixedBody, hasBarrel, hasGrip, hasScope, hasSuppressor };
}

/**
 * Ensures any Gemini-generated gun parts always form a cohesive, solid, connected weapon body
 * with zero missing receivers, zero disconnected floating blobs, and all requested attachments.
 */
function repairAndCoheseGunParts(rawParts: GunPart[], spec: WeaponPromptSpec): GunPart[] {
  // Strip role='slide' from huge central receivers so the main frame never flies off when firing
  const cleaned: GunPart[] = [];
  for (const p of rawParts) {
    const q = p[1];
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < q.length; k += 2) {
      x0 = Math.min(x0, q[k]);
      x1 = Math.max(x1, q[k]);
      y0 = Math.min(y0, q[k + 1]);
      y1 = Math.max(y1, q[k + 1]);
    }
    const w = x1 - x0;
    const h = y1 - y0;
    if (w < 0.4 && h < 0.4) continue;
    if (x0 < -58 || x1 > 110 || y0 < -42 || y1 > 42) continue;

    if (p[3] === 'slide' && h >= 6.5 && x1 - x0 >= 18) {
      cleaned.push([p[0], q, p[2] || 'poly']);
    } else {
      cleaned.push(p);
    }
  }

  const isCompact = spec.weaponClass === 'pistol' || spec.weaponClass === 'revolver';
  // Trust sculpted custom/fantasy/object silhouettes with >= 4 parts so we never stamp a generic rifle grip/receiver over them
  if (cleaned.length >= 6 || (spec.isCustomSilhouette && cleaned.length >= 4)) {
    const bounds = getPartsBounds(cleaned);
    if (spec.silenced && !bounds.hasSuppressor) {
      const tipX = Math.min(72, Math.max(isCompact ? 20 : 34, bounds.maxX - 1));
      cleaned.push(cyl('k', tipX, -5.4, 14, 4.4));
    }
    if (spec.scoped && !bounds.hasScope) {
      const sx = isCompact ? 4 : 6;
      cleaned.push(
        bx('k', sx + 2.5, -8.5, 2, 2.5),
        bx('k', sx + 11.5, -8.5, 2, 2.5),
        cyl('k', sx, -12.8, 16, 4.2),
        bx('w', sx + 14.4, -12.6, 1.5, 3.8)
      );
    }
    if (spec.bipod && !cleaned.some((p) => p[2] === 'bipod')) {
      const bxX = Math.min(44, Math.max(24, bounds.maxX - 12));
      cleaned.push(bx('k', bxX - 1.5, 0.5, 4.5, 2.2), ['d', [bxX + 0.2, 2, bxX + 2.2, 2, bxX + 3.4, 11.5, bxX + 1.2, 11.5], 'bipod']);
    }
    return sanitizeGunParts(cleaned);
  }

  const b = getPartsBounds(cleaned);
  const bodyColor = spec.bodyKey;
  const trimColor = spec.trimKey;
  const gripColor = spec.gripKey;
  const glowColor = spec.glowKey;

  if (!b.hasFixedBody) {
    if (isCompact) {
      cleaned.unshift(
        bx(bodyColor, 0, -2, 20, 4.5),
        bx(trimColor, 1, -5.8, 19, 3.8, 'slide'),
        bx(trimColor, 7, 2.5, 6, 1.5)
      );
    } else {
      const recEnd = spec.weaponClass === 'sniper' || spec.weaponClass === 'lmg' ? 28 : 24;
      cleaned.unshift(
        bx(bodyColor, -2, -5.5, recEnd + 2, 8),
        bx(trimColor, 0, -7, recEnd - 2, 2),
        bx(glowColor, 5, -3.5, 11, 2.2)
      );
    }
  }

  const afterBody = getPartsBounds(cleaned);
  if (!afterBody.hasGrip) {
    cleaned.push(gr(gripColor, isCompact ? -0.5 : 0.5, isCompact ? 2 : 2.5, isCompact ? 11.5 : 12.5, 6.8));
  }

  const afterGrip = getPartsBounds(cleaned);
  if (!afterGrip.hasBarrel) {
    const startX = isCompact ? 18 : 24;
    const brlLen =
      spec.weaponClass === 'sniper'
        ? 36
        : spec.weaponClass === 'lmg' || spec.weaponClass === 'gatling'
        ? 32
        : isCompact
        ? 9
        : 22;
    if (spec.gatling) {
      cleaned.push(cyl(trimColor, startX, -3.2, brlLen, 3.2, 'barrel'));
    } else {
      cleaned.push(cyl(trimColor, startX, -4.6, brlLen, 2.8, 'barrel'));
    }
  }

  const afterBarrel = getPartsBounds(cleaned);
  if (spec.silenced && !afterBarrel.hasSuppressor) {
    const tipX = Math.min(64, Math.max(isCompact ? 20 : 34, afterBarrel.maxX - 1));
    cleaned.push(cyl('k', tipX, -5.4, 14, 4.4));
  }
  if (spec.scoped && !afterBarrel.hasScope) {
    const sx = isCompact ? 4 : 6;
    cleaned.push(
      bx('k', sx + 2.5, -8.5, 2, 2.5),
      bx('k', sx + 11.5, -8.5, 2, 2.5),
      cyl('k', sx, -12.8, 16, 4.2),
      bx('w', sx + 14.4, -12.6, 1.5, 3.8)
    );
  }
  if (spec.bipod && !cleaned.some((p) => p[2] === 'bipod')) {
    const bxX = Math.min(44, Math.max(26, afterBarrel.maxX - 12));
    cleaned.push(bx('k', bxX - 1.5, 0.5, 4.5, 2.2), ['d', [bxX + 0.2, 2, bxX + 2.2, 2, bxX + 3.4, 11.5, bxX + 1.2, 11.5], 'bipod']);
  }

  return sanitizeGunParts(cleaned);
}

/**
 * Rich, detailed 11~18-part 3D voxel + cylinder weapon blueprint engine.
 * Guarantees a connected central receiver, authentic silhouette per weapon class,
 * prompt-driven attachments, and distinct visual variations per attempt.
 */
export function buildProceduralGunParts(spec: WeaponPromptSpec): GunPart[] {
  const P: GunPart[] = [];
  const bc = spec.bodyKey;
  const tc = spec.trimKey;
  const gc = spec.gripKey;
  const gl = spec.glowKey;
  const v = (spec.attempt - 1) % 4; // 4 distinct structural silhouette variants

  if (spec.weaponClass === 'pistol') {
    const frameLen = 20 + v * 1.5;
    const gripH = 11.5 + (v % 2) * 1.2;
    P.push(
      gr(gc, 0, 1.5, gripH, 6.8),
      bx('k', -1, gripH + 0.8, 7.6, 1.8), // mag baseplate
      bx(bc, 0, -0.5, frameLen, 3.6), // fixed lower frame / dust cover
      bx('k', 6.5, 3.0, 6.5, 1.5), // trigger guard
      bx(tc, -0.5, -5.2, frameLen + 1.5, 4.7, 'slide'), // reciprocating slide
      cyl(tc, frameLen, -4.4, 3 + v, 2.6, 'barrel'), // protruding barrel tip
      bx(gl, 1.5, -6.3, 2, 1.2), // rear sight
      bx(gl, frameLen - 2, -6.3, 1.8, 1.2) // front sight
    );
    if (spec.energy || spec.frost || spec.fire) {
      P.push(bx(gl, 4, -3.6, frameLen - 8, 1.5), bx('a', 8, 0.2, 10, 1.8));
    }
    if (spec.laserSight) {
      P.push(bx('k', 12, 2.8, 7.5, 2.2), bx('r', 18.5, 3.3, 1.6, 1.2));
    }
    if (spec.silenced) {
      P.push(cyl('k', frameLen + 2 + v, -5.0, 14, 4.0));
    } else if (spec.muzzleBrake) {
      P.push(bx('d', frameLen + 1, -5.0, 5, 4.8), bx(gl, frameLen + 2, -3.5, 3, 1.6));
    }
    if (spec.scoped) {
      P.push(bx('k', 5, -7.2, 2, 2), bx('k', 14, -7.2, 2, 2), cyl('k', 3, -11.4, 15, 3.8), bx('w', 16.5, -11.1, 1.5, 3.2));
    } else if (spec.redDot) {
      P.push(bx('k', 4, -6.6, 6.5, 1.4), bx('k', 4.5, -9.2, 5.2, 2.6), bx('w', 6.2, -8.8, 2.2, 1.8));
    }
  } else if (spec.weaponClass === 'revolver') {
    const brlLen = 15 + v * 3;
    P.push(
      pl(gc, -3, 1, 3, 1, 2, 12.5, -5.5, 13, -6.5, 7),
      bx(bc, 1, -3.5, 13, 6.5), // main frame
      bx(bc, 2.5, 3.0, 6.5, 2.2), // trigger guard
      pl(tc, -1.5, -3.2, 1, -6.0, 2.5, -3.0, 0.5, -1.5), // hammer
      cyl(tc, 4.5, -5.6, 8.2, 8.2, 'cyl'), // 3D rotating fluted cylinder (>= 6.5x6.5)
      bx(bc, 13, -5.6, brlLen, 3.6), // top rib barrel housing
      cyl(tc, 13, -4.6, brlLen + 1.5, 2.8, 'barrel'),
      bx(bc, 13, -2.0, brlLen - 2, 2.2), // underlug shroud
      bx(gl, 13 + brlLen - 2.5, -6.9, 2.2, 1.4) // front sight
    );
    if (spec.energy || spec.frost || spec.fire) {
      P.push(bx(gl, 15, -3.2, brlLen - 5, 1.5));
    }
    if (spec.scoped) {
      P.push(bx('k', 9, -7.5, 2, 2), bx('k', 21, -7.5, 2, 2), cyl('k', 7, -11.6, 17, 3.8), bx('w', 22.6, -11.3, 1.4, 3.2));
    }
  } else if (spec.weaponClass === 'smg') {
    const recLen = 21 + (v % 2) * 2;
    const brlLen = 12 + v * 2;
    // Stock variants
    if (v === 0) {
      P.push(pl(bc, -14, -4.5, 0, -4.5, 0, 1.5, -14, 4.5, -16, 4.5, -16, -2.5));
    } else if (v === 1) {
      P.push(bx(tc, -14, -4.2, 14, 1.8), bx('k', -15, -5.0, 3, 8.5), bx(tc, -13, 0.5, 13, 1.6));
    } else if (v === 2) {
      P.push(pl('k', -15, -4, 0, -4.5, 0, 2, -14, 5, -16, 5));
    }
    // Receiver, handguard, angled mag, barrel
    P.push(
      gr(gc, 0, 2.5, 11.5, 6.5),
      bx(bc, 0, -5.6, recLen, 8.2),
      bx(tc, 2, -6.8, recLen - 2, 1.5), // top picatinny rail
      bx(tc, 7, -4.2, 7.5, 2.0, 'bolt'), // reciprocating charging block
      bx('k', 6.5, 2.6, 6, 1.8), // trigger guard
      spec.drumMag
        ? cyl('k', 10, 2.6, 10.5, 10.5)
        : mg(spec.energy ? gl : 'k', 11.5, 2.6, 4.8, 13.5, 1.8),
      bx(bc, recLen - 1, -5.2, 8, 6.8), // compact handguard
      cyl(tc, recLen + 6, -4.2, brlLen, 2.6, 'barrel'),
      bx(gl, 5, -3.2, 12, 1.6)
    );
    if (spec.silenced) {
      P.push(cyl('k', recLen + 6 + brlLen - 2, -5.0, 14, 4.2));
    } else {
      P.push(cone('d', recLen + 6 + brlLen, -4.3, -1.6, recLen + 6 + brlLen + 4.5, -4.8, -1.1));
    }
    if (spec.scoped) {
      P.push(bx('k', 6, -8.8, 2, 2.2), bx('k', 15, -8.8, 2, 2.2), cyl('k', 4, -12.8, 15, 3.8), bx('w', 17.5, -12.5, 1.5, 3.2));
    } else {
      P.push(bx('k', 6, -8.2, 7, 1.4), bx('k', 7, -10.6, 5, 2.4), bx(gl, 8.5, -10.2, 2.2, 1.6));
    }
  } else if (spec.weaponClass === 'shotgun') {
    const recLen = 22;
    const brlLen = 25 + v * 2;
    P.push(
      pl(gc, -19, -2.5, -4, -3.5, 0, 2.5, -3, 10.5, -20, 7.5), // shotgun stock + wrist grip
      bx(bc, 0, -5.4, recLen, 8.2), // solid receiver
      bx('s', 8, -4.0, 7, 2.2, 'bolt'), // ejection/bolt
      bx('k', 4, 2.8, 6, 1.8), // trigger guard
      cyl(tc, recLen, -4.8, brlLen, 3.0, 'barrel'), // upper heavy barrel
      cyl('d', recLen, -1.5, brlLen - 4, 2.5), // underbarrel tubular magazine
      bx(gc, recLen + 3, -2.0, 14, 4.4), // pump forend
      bx(gl, recLen + brlLen - 2, -5.8, 2, 1.2)
    );
    if (spec.drumMag) {
      P.push(cyl('k', 12, 2.6, 10.5, 10.5));
    }
    if (spec.silenced) {
      P.push(cyl('k', recLen + brlLen - 1, -5.4, 13, 4.6));
    }
    if (spec.scoped || spec.redDot) {
      P.push(bx('k', 5, -7.2, 10, 1.8), bx('k', 6.5, -10.2, 6.5, 3.0), bx('w', 9, -9.8, 2.5, 2.0));
    }
    if (spec.energy || spec.frost || spec.fire) {
      P.push(bx(gl, 4, -3.0, 14, 1.8), bx(gl, recLen + 5, -4.2, 10, 1.4));
    }
  } else if (spec.weaponClass === 'sniper') {
    const recLen = 26;
    const brlLen = 36 + v * 3;
    // Heavy precision stock
    P.push(
      pl(bc, -22, -4.5, 0, -5.0, 0, 2.5, -5, 5, -22, 6.5),
      bx(tc, -18, -7.5, 11, 3.0), // adjustable cheek riser
      bx('k', -23, -5.0, 2.5, 11.5), // recoil pad
      gr(gc, 0, 2.5, 12.5, 7.0),
      bx(bc, 0, -5.8, recLen, 8.6), // precision chassis receiver
      bx(tc, 2, -7.2, recLen + 10, 1.6), // continuous top rail
      bx('s', 8, -4.6, 8, 2.4, 'bolt'), // bolt carrier
      bx('k', 6.5, 2.8, 6.5, 2.0),
      mg(tc, 12, 2.8, 7.5, 9.0, 0.8), // sniper box magazine
      bx(bc, recLen - 1, -5.2, 15, 6.2), // precision handguard
      cyl(tc, recLen + 13, -4.5, brlLen - 12, 2.8, 'barrel'),
      bx('d', recLen + brlLen - 1, -5.3, 6.5, 4.4), // heavy slotted muzzle brake
      bx(gl, recLen + brlLen + 1, -4.2, 3, 2.0)
    );
    if (spec.energy) {
      // Glowing railgun magnetic coils along barrel
      P.push(
        bx(gl, recLen + 2, -6.2, 14, 2.0),
        bx(gl, recLen + 16, -6.0, 14, 1.8),
        bx('a', recLen + 2, -0.5, 18, 2.2)
      );
    } else {
      P.push(bx(gl, 5, -3.2, 12, 1.5));
    }
    if (spec.silenced) {
      P.push(cyl('k', recLen + brlLen - 1, -5.4, 16, 4.4));
    }
    // Sniper always gets a crisp optic (huge scope when scoped, tactical optic otherwise)
    const scW = spec.scoped || spec.energy ? 22 : 16;
    P.push(
      bx('k', 6, -9.2, 2.4, 2.4),
      bx('k', 6 + scW - 4, -9.2, 2.4, 2.4),
      cyl(v % 2 === 0 ? 'k' : 'd', 4, -13.6, scW, 4.4),
      bx('w', 4 + scW - 1.5, -13.3, 1.6, 3.8)
    );
    if (spec.bipod || v !== 3) {
      P.push(bx('k', recLen + 10, 0.8, 4.5, 2.2), ['d', [recLen + 11.7, 2.5, recLen + 13.7, 2.5, recLen + 14.9, 12.0, recLen + 12.7, 12.0], 'bipod']);
    }
  } else if (spec.weaponClass === 'lmg') {
    const recLen = 28;
    const brlLen = 28 + v * 2.5;
    P.push(
      pl(bc, -20, -4.5, 0, -5.2, 0, 2.8, -4, 4.5, -20, 6.2),
      bx('k', -21.5, -5.0, 2.5, 11.4),
      gr(gc, 0, 2.8, 12.5, 7.2),
      bx(bc, 0, -6.4, recLen, 9.4), // heavy LMG feed cover + receiver
      bx(tc, 2, -7.8, recLen - 2, 1.6),
      bx('s', 8, -4.6, 8, 2.4, 'bolt'),
      bx('k', 6.5, 3.0, 6.5, 2.0),
      bx(spec.trimKey === 'o' ? 'o' : 'k', 10, 3.0, 12, 11.0), // box ammo belt pouch
      bx('g', 11.5, -1.5, 8, 2.8), // brass ammo belt feed
      bx(bc, recLen - 1, -5.4, 14, 7.4), // vented LMG shroud
      cyl(tc, recLen + 12, -4.5, brlLen - 10, 3.0, 'barrel'),
      bx(gl, 4, -3.8, 18, 1.8)
    );
    if (spec.silenced) {
      P.push(cyl('k', recLen + brlLen - 1, -5.3, 14, 4.4));
    } else {
      P.push(cone('d', recLen + brlLen + 1, -4.7, -1.3, recLen + brlLen + 6.5, -5.3, -0.7));
    }
    if (spec.scoped) {
      P.push(bx('k', 6, -9.8, 2.2, 2.2), bx('k', 19, -9.8, 2.2, 2.2), cyl('k', 4, -14.0, 18, 4.2), bx('w', 20.5, -13.7, 1.5, 3.6));
    } else {
      P.push(bx('k', 8, -9.5, 10, 2.0), bx(gl, 11, -11.5, 4, 2.0));
    }
    P.push(bx('k', recLen + 9, 1.8, 4.5, 2.2), ['d', [recLen + 10.7, 3.5, recLen + 12.7, 3.5, recLen + 13.9, 12.5, recLen + 11.7, 12.5], 'bipod']);
  } else if (spec.weaponClass === 'gatling') {
    // Rotary multi-barrel minigun: renderer3d turns cyl (height <= 6.0, len >= 16) into a spinning 6-barrel cluster!
    const brlStart = 24;
    const brlLen = 34 + (v % 2) * 4;
    P.push(
      bx(bc, -6, -6.5, 30, 12.5), // armored drive motor housing
      bx(tc, -8, -4.5, 4, 9.5), // rear motor cap
      bx('k', 2, -11.5, 18, 2.4), // top chainsaw carry handle bar
      bx('k', 2, -9.5, 3, 3.2),
      bx('k', 17, -9.5, 3, 3.2),
      bx(gc, 4, 5.5, 8, 8.5), // rear trigger block
      cyl('k', 12, 3.5, 11, 11), // rotary drum ammo feed
      bx('g', 14, -1.2, 8, 2.6), // brass feed chute
      bx(gl, -2, -2.5, 22, 2.5), // glowing core strip on motor housing
      cyl(tc, brlStart, -2.2, brlLen, 3.2, 'barrel') // triggers 6-barrel spinning cluster
    );
    if (spec.scoped) {
      P.push(bx('k', 6, -13.5, 10, 2.2), cyl('k', 4, -17.4, 15, 3.8), bx('w', 17.5, -17.1, 1.4, 3.2));
    }
  } else if (spec.weaponClass === 'launcher') {
    const tubeLen = 38 + v * 3;
    P.push(
      cone('d', -22, -5.2, 2.2, -12, -4.2, 1.2), // flared rear venturi exhaust
      bx(bc, -12, -5.0, tubeLen, 8.6), // main heavy launch tube
      cyl(tc, -10, -4.6, tubeLen - 2, 7.8), // cylindrical tube core
      gr(gc, 2, 3.4, 11.5, 6.8), // rear firing grip
      gr(gc, 18, 3.4, 10.5, 6.0), // front support grip
      bx('k', 6, 3.4, 6, 2.0), // trigger guard
      bx(gl, 0, -2.2, 16, 2.0), // glowing charge indicator
      cone(spec.energy ? gl : 'r', -12 + tubeLen - 2, -4.8, 2.8, -12 + tubeLen + 11, -1.5, -0.5) // protruding warhead
    );
    if (spec.scoped || v % 2 === 0) {
      P.push(bx('k', 6, -8.4, 2.5, 3.4), cyl('k', 4, -12.4, 13, 3.8), bx('w', 15.5, -12.1, 1.5, 3.2));
    }
  } else {
    // Assault Rifle / Bullpup / Energy Rifle (default 'ar')
    const recLen = 24;
    const brlLen = 20 + v * 2.5;
    if (spec.bullpup) {
      // Bullpup: mag behind grip, elongated unified chassis
      P.push(
        bx(bc, -16, -6.2, 40, 9.2), // monolithic bullpup body
        bx('k', -18, -6.2, 2.5, 11.2), // buttpad
        gr(gc, 4, 2.8, 12, 6.8), // forward pistol grip
        bx('k', 10, 2.8, 6.5, 2.0), // trigger guard
        mg(spec.energy ? gl : 'k', -11, 2.8, 6, 13.5, -1.5), // rear bullpup magazine
        bx(tc, -8, -7.8, 28, 1.6), // continuous top rail
        bx('s', 8, -4.6, 6.5, 2.0, 'bolt'),
        cyl(tc, 24, -4.5, brlLen, 2.8, 'barrel'),
        bx(gl, -2, -3.2, 20, 1.8)
      );
    } else {
      // Standard AR / Carbine / Tactical Rifle
      if (v === 0) {
        P.push(pl(bc, -19, -4.6, 0, -4.6, 0, 2.2, -16, 6.0, -20, 6.0));
      } else if (v === 1) {
        P.push(bx(tc, -18, -4.4, 18, 2.4), bx('k', -20, -5.2, 3, 10.2), bx(tc, -17, 1.2, 16, 2.0));
      } else if (v === 2) {
        P.push(pl(gc, -20, -3.8, 0, -4.6, 0, 2.2, -17, 6.2, -21, 5.6));
      } else {
        P.push(bx(bc, -18, -5.0, 18, 7.6), bx('k', -20, -5.5, 2.5, 10.5));
      }
      P.push(
        gr(gc, 0, 2.6, 12.2, 6.8),
        bx(bc, 0, -5.8, recLen, 8.6), // solid upper+lower receiver
        bx(tc, 2, -7.2, recLen + 12, 1.5), // upper picatinny rail
        bx('s', 8, -4.6, 7.2, 2.2, 'bolt'), // ejection port / bolt
        bx('k', 6.5, 2.8, 6.5, 1.8), // trigger guard
        spec.drumMag
          ? cyl('k', 12, 2.8, 11, 11)
          : mg(spec.energy ? gl : 'k', 13, 2.8, 5.4, 13.8, 2.2), // curved AR magazine
        bx(bc, recLen - 1, -5.4, 14, 6.8), // tactical handguard
        cyl(tc, recLen + 12, -4.4, brlLen - 10, 2.7, 'barrel'), // barrel extending from handguard
        bx(gl, 4, -3.0, 16, 1.8) // accent core bar
      );
      if (spec.energy) {
        P.push(bx('a', recLen + 2, -6.2, 10, 1.4), bx(gl, recLen + 2, -1.2, 10, 1.6));
      }
    }

    const muzzleX = (spec.bullpup ? 24 : recLen + 2) + brlLen;
    if (spec.silenced) {
      P.push(cyl('k', muzzleX - 2, -5.2, 14, 4.2));
    } else if (spec.muzzleBrake) {
      P.push(bx('d', muzzleX - 1, -5.0, 5.5, 4.0), bx(gl, muzzleX, -3.8, 3, 1.6));
    } else {
      P.push(cone('d', muzzleX - 1, -4.5, -1.6, muzzleX + 4.5, -5.0, -1.1));
    }

    if (spec.bayonet) {
      P.push(pl('s', muzzleX - 8, 0.2, muzzleX + 7, 0.2, muzzleX + 10, -1.2, muzzleX - 8, -1.2));
    }

    if (spec.scoped) {
      P.push(bx('k', 6, -9.0, 2, 2.2), bx('k', 17, -9.0, 2, 2.2), cyl('k', 4, -13.2, 17, 4.0), bx('w', 19.5, -12.9, 1.5, 3.4));
    } else {
      P.push(bx('k', 7, -8.8, 7.5, 1.5), bx('k', 8, -11.4, 5.5, 2.6), bx(gl, 9.8, -10.9, 2.4, 1.7));
    }

    if (spec.bipod) {
      P.push(bx('k', recLen + 9, 1.0, 4.5, 2.2), ['d', [recLen + 10.7, 2.6, recLen + 12.7, 2.6, recLen + 13.9, 11.8, recLen + 11.7, 11.8], 'bipod']);
    }
  }

  return sanitizeGunParts(P);
}

export function buildProceduralGunFromSpec(spec: WeaponPromptSpec): CustomGunDef {
  const parts = buildProceduralGunParts(spec);

  // Class baseline stats
  const defaults: Record<
    WeaponClass,
    {
      cat: string;
      ty: string;
      cal: string;
      mech: GunMechanism;
      bulletKind: BulletKind;
      d: number;
      r: number;
      b: number;
      s: number;
      p: number;
      pen: number;
      v: number;
      l: number;
      w: number;
      tk: number;
      hs: number;
      knock: number;
      z: number;
    }
  > = {
    pistol: {
      cat: spec.fireMode === 'auto' ? '기관 권총' : '자동 권총',
      ty: spec.dual ? '듀얼 전술 권총' : '특수 권총',
      cal: '.45 ACP',
      mech: 'closed',
      bulletKind: 'bullet',
      d: 42,
      r: spec.fireMode === 'auto' ? 0.095 : 0.17,
      b: spec.dual ? 2 : 1,
      s: spec.dual ? 0.06 : 0.025,
      p: 1,
      pen: 4,
      v: 860,
      l: 1.05,
      w: 3.0,
      tk: spec.dual ? 30 : 15,
      hs: 1.85,
      knock: 90,
      z: 0.85,
    },
    revolver: {
      cat: '리볼버',
      ty: '중량 매그넘 리볼버',
      cal: '.44 Magnum',
      mech: 'revolver',
      bulletKind: 'slug',
      d: 92,
      r: 0.38,
      b: spec.dual ? 2 : 1,
      s: 0.018,
      p: 2,
      pen: 7,
      v: 1050,
      l: 1.25,
      w: 3.8,
      tk: spec.dual ? 12 : 6,
      hs: 2.35,
      knock: 220,
      z: 0.88,
    },
    smg: {
      cat: '기관단총',
      ty: '고속 기관단총',
      cal: '9×19mm',
      mech: 'closed',
      bulletKind: 'bullet',
      d: 26,
      r: 0.065,
      b: spec.dual ? 2 : 1,
      s: 0.055,
      p: 1,
      pen: 3,
      v: 880,
      l: 0.95,
      w: 2.8,
      tk: spec.drumMag ? 60 : 35,
      hs: 1.5,
      knock: 65,
      z: 0.86,
    },
    shotgun: {
      cat: '산탄총',
      ty: '전술 산탄총',
      cal: '12 Gauge',
      mech: 'closed',
      bulletKind: 'slug',
      d: 26,
      r: 0.46,
      b: 8,
      s: 0.16,
      p: 2,
      pen: 5,
      v: 760,
      l: 0.72,
      w: 3.2,
      tk: spec.drumMag ? 16 : 8,
      hs: 1.45,
      knock: 280,
      z: 0.92,
    },
    ar: {
      cat: '소총',
      ty: spec.energy ? '에너지 돌격소총' : '전술 돌격소총',
      cal: spec.energy ? 'Plasma Cell' : '5.56mm NATO',
      mech: 'closed',
      bulletKind: spec.energy ? 'tracer' : 'rifle',
      d: 44,
      r: spec.fireMode === 'burst' ? 0.12 : 0.105,
      b: 1,
      s: 0.032,
      p: 2,
      pen: 5,
      v: 1020,
      l: 1.25,
      w: 3.3,
      tk: spec.drumMag ? 60 : 32,
      hs: 1.75,
      knock: 115,
      z: 0.9,
    },
    sniper: {
      cat: '저격소총',
      ty: spec.energy ? '플라즈마 레일건' : '대물 저격소총',
      cal: spec.energy ? 'Rail Core' : '.50 BMG',
      mech: spec.energy ? 'closed' : 'bolt',
      bulletKind: spec.energy ? 'tracer' : 'sniper',
      d: 185,
      r: 0.78,
      b: 1,
      s: 0.008,
      p: 5,
      pen: 9,
      v: 1650,
      l: 1.75,
      w: 4.5,
      tk: 8,
      hs: 2.8,
      knock: 320,
      z: 0.96,
    },
    lmg: {
      cat: '경기관총',
      ty: '분대지원 중기관총',
      cal: '7.62mm NATO',
      mech: 'open',
      bulletKind: 'rifle',
      d: 36,
      r: 0.075,
      b: spec.dual ? 2 : 1,
      s: 0.055,
      p: 2,
      pen: 6,
      v: 1000,
      l: 1.3,
      w: 3.6,
      tk: 100,
      hs: 1.55,
      knock: 145,
      z: 0.96,
    },
    gatling: {
      cat: '중화기',
      ty: spec.dual ? '듀얼 개틀링 기관총' : '회전식 개틀링포',
      cal: spec.energy ? 'Plasma 7.62' : '7.62mm Minigun',
      mech: 'open',
      bulletKind: spec.energy ? 'tracer' : 'tracer',
      d: 25,
      r: 0.045,
      b: spec.dual ? 2 : 1,
      s: 0.075,
      p: 2,
      pen: 6,
      v: 1040,
      l: 1.2,
      w: 3.4,
      tk: 160,
      hs: 1.45,
      knock: 120,
      z: 1.0,
    },
    launcher: {
      cat: '중화기',
      ty: '고폭 로켓 런처',
      cal: '85mm HE',
      mech: 'rocket',
      bulletKind: spec.explicitHoming ? 'missile' : 'rocket',
      d: 195,
      r: 0.92,
      b: 1,
      s: 0.025,
      p: 1,
      pen: 8,
      v: 680,
      l: 2.2,
      w: 6.5,
      tk: spec.drumMag ? 6 : 2,
      hs: 1.4,
      knock: 460,
      z: 1.0,
    },
  };

  const base = defaults[spec.weaponClass];
  let d = spec.explicitDamage ?? base.d;
  let r = spec.explicitRpm ? Math.max(0.035, Math.min(2.2, 60 / spec.explicitRpm)) : base.r;
  let b = spec.explicitPellets ?? base.b;
  if (spec.dual && b === 1) b = 2;
  const p = spec.explicitPierce ?? base.p;
  const pen = Math.max(base.pen, Math.min(10, p + 2));
  const hitSlow = spec.explicitSlow ?? 0;
  const homing = spec.explicitHoming ?? 0;
  const blast = spec.explicitBlast ?? (spec.weaponClass === 'launcher' ? 85 : 0);
  const knock = spec.explicitKnock ?? base.knock;
  const tk = spec.explicitMag ?? base.tk;
  const bulletKind: BulletKind =
    blast > 0 && spec.weaponClass !== 'launcher'
      ? 'grenade'
      : spec.energy && base.bulletKind !== 'rocket' && base.bulletKind !== 'missile'
      ? 'tracer'
      : base.bulletKind;

  if (spec.fireMode === 'burst' && !spec.explicitRpm) {
    r = Math.max(0.11, Math.min(0.26, r));
  }

  const featureTags: string[] = [];
  if (spec.dual) featureTags.push('듀얼');
  if (spec.gatling) featureTags.push('개틀링');
  if (spec.scoped) featureTags.push('스코프');
  if (spec.silenced) featureTags.push('소음기');
  if (p >= 2) featureTags.push(`${p}명 관통`);
  if (hitSlow > 0) featureTags.push(`${Math.round(hitSlow * 100)}% 둔화`);
  if (homing > 0) featureTags.push('유도탄');
  if (blast > 0) featureTags.push(`폭발 반경 ${blast}`);

  const fallbackName = `${spec.energy ? '플라즈마 ' : spec.frost ? '크라이오 ' : ''}${base.ty}`;
  const desc =
    spec.details.trim().slice(0, 110) ||
    `${featureTags.length ? featureTags.join(' · ') + ' 탑재 ' : ''}${base.ty} 커스텀 모델입니다.`;

  return sanitizeCustomGun(
    {
      cat: base.cat,
      n: (spec.gunName || fallbackName).slice(0, 28),
      ty: base.ty,
      desc,
      cal: base.cal,
      mech: base.mech,
      bulletKind,
      c: spec.colorHex,
      z: base.z,
      d,
      r,
      rpm: Math.round(60 / r),
      b,
      s: base.s,
      f: b > 1 ? 0.075 : 0.12,
      p,
      pen,
      v: base.v,
      l: base.l,
      w: base.w,
      x: blast,
      tk,
      mag: tk,
      hs: base.hs,
      knock,
      homing,
      hitSlow,
      silenced: spec.silenced,
      scoped: spec.scoped,
      dual: spec.dual,
      alternateFire: spec.alternateFire,
      gatling: spec.gatling,
      fireMode: spec.fireMode,
      a: parts,
    },
    {
      createdBy: spec.targetNick || 'AI 무기 공방',
      prompt: `${spec.gunName ? `[${spec.gunName}] ` : ''}${spec.details}`.slice(0, 240),
    }
  )!;
}

const PALETTE_RGB: Record<Exclude<PartColorKey, 'a'>, [number, number, number]> = {
  d: [56, 61, 74],
  k: [26, 28, 36],
  m: [138, 148, 163],
  s: [207, 217, 230],
  w: [117, 219, 255],
  r: [209, 64, 46],
  f: [128, 79, 43],
  b: [163, 74, 33],
  t: [179, 148, 107],
  o: [79, 94, 61],
  g: [209, 171, 74],
  p: [235, 230, 217],
};

function normalizeAiColorKey(raw: unknown, accentHex?: string): PartColorKey {
  if (typeof raw !== 'string') return 'd';
  const s = raw.trim().toLowerCase();
  if (VALID_PART_COLORS.has(s as PartColorKey)) return s as PartColorKey;
  if (/^#[0-9a-f]{6}$/.test(s)) {
    const r = parseInt(s.slice(1, 3), 16);
    const g = parseInt(s.slice(3, 5), 16);
    const b = parseInt(s.slice(5, 7), 16);
    let bestKey: PartColorKey = 'a';
    let bestDist = Infinity;
    if (accentHex && /^#[0-9a-fA-F]{6}$/.test(accentHex)) {
      const ar = parseInt(accentHex.slice(1, 3), 16);
      const ag = parseInt(accentHex.slice(3, 5), 16);
      const ab = parseInt(accentHex.slice(5, 7), 16);
      bestDist = (r - ar) ** 2 + (g - ag) ** 2 + (b - ab) ** 2;
    }
    for (const key of Object.keys(PALETTE_RGB) as Array<Exclude<PartColorKey, 'a'>>) {
      const [pr, pg, pb] = PALETTE_RGB[key];
      const dist = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        bestKey = key;
      }
    }
    return bestKey;
  }
  if (/black|dark|carbon|검정|흑색/.test(s)) return 'k';
  if (/white|ivory|pearl|하양|백색|흰색/.test(s)) return 'p';
  if (/gold|brass|yellow|banana|노랑|노란|황금|금색/.test(s)) return 'g';
  if (/red|crimson|ruby|빨강|붉은|적색/.test(s)) return 'r';
  if (/green|olive|emerald|초록|녹색|올리브/.test(s)) return 'o';
  if (/cyan|ice|blue|sky|light|glow|파랑|하늘|시안/.test(s)) return 'w';
  if (/silver|chrome|nickel|은색|실버/.test(s)) return 's';
  if (/steel|metal|grey|gray|철|회색/.test(s)) return 'm';
  if (/wood|brown|walnut|나무|갈색/.test(s)) return 'f';
  if (/orange|bakelite|rust|주황/.test(s)) return 'b';
  if (/tan|sand|khaki|beige|사막|베이지/.test(s)) return 't';
  if (/purple|pink|neon|accent|보라|핑크|분홍/.test(s)) return 'a';
  return 'd';
}

function normalizeAiPartShape(raw: unknown): GunPartShape {
  if (typeof raw !== 'string') return 'poly';
  const s = raw.trim().toLowerCase();
  if (VALID_PART_SHAPES.has(s as GunPartShape)) return s as GunPartShape;
  if (/cyl|tube|pipe|round|barrel/.test(s)) return 'cyl';
  if (/cone|taper|funnel|flare|nozzle/.test(s)) return 'cone';
  if (/bipod/.test(s)) return 'bipod';
  return 'poly';
}

function convertAiPartsToGunParts(rawParts: unknown, accentHex?: string): GunPart[] {
  if (!Array.isArray(rawParts)) return [];
  const converted: GunPart[] = [];
  for (const item of rawParts) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const c = normalizeAiColorKey(p.c, accentHex);
    const shape = normalizeAiPartShape(p.shape);
    const role =
      typeof p.role === 'string' && VALID_PART_ROLES.has(p.role as GunPartRole) ? (p.role as GunPartRole) : undefined;

    let pts: number[] | null = null;
    if (Array.isArray(p.pts)) {
      const nums = p.pts.map(Number).filter((n) => Number.isFinite(n));
      if (nums.length === 4) {
        const x0 = Math.min(nums[0], nums[2]);
        const x1 = Math.max(nums[0], nums[2]);
        const y0 = Math.min(nums[1], nums[3]);
        const y1 = Math.max(nums[1], nums[3]);
        if (Math.abs(x1 - x0) >= 0.3 || Math.abs(y1 - y0) >= 0.3) {
          pts = [x0, y0, x1, y0, x1, y1, x0, y1];
        }
      } else if (nums.length >= 6) {
        let even = nums.length % 2 === 1 ? nums.slice(0, nums.length - 1) : nums;
        if (even.length > 16) {
          // Downsample evenly to 8 vertices so rich organic polygons are kept instead of discarded
          const vertCount = even.length / 2;
          const sampled: number[] = [];
          for (let i = 0; i < 8; i++) {
            const vi = Math.floor((i * vertCount) / 8);
            sampled.push(even[vi * 2], even[vi * 2 + 1]);
          }
          even = sampled;
        }
        pts = even;
      }
    }
    if (
      !pts &&
      typeof p.x === 'number' &&
      typeof p.y === 'number' &&
      typeof p.w === 'number' &&
      typeof p.h === 'number' &&
      Number.isFinite(p.x) &&
      Number.isFinite(p.y) &&
      Number.isFinite(p.w) &&
      Number.isFinite(p.h)
    ) {
      const w = Math.max(0.4, Math.abs(p.w));
      const h = Math.max(0.4, Math.abs(p.h));
      pts = [p.x, p.y, p.x + w, p.y, p.x + w, p.y + h, p.x, p.y + h];
    } else if (
      !pts &&
      typeof p.x1 === 'number' &&
      typeof p.y1 === 'number' &&
      typeof p.x2 === 'number' &&
      typeof p.y2 === 'number' &&
      Number.isFinite(p.x1) &&
      Number.isFinite(p.y1) &&
      Number.isFinite(p.x2) &&
      Number.isFinite(p.y2)
    ) {
      pts = [p.x1, p.y1, p.x2, p.y1, p.x2, p.y2, p.x1, p.y2];
    }
    if (!pts) continue;
    converted.push(role ? [c, pts, shape, role] : [c, pts, shape]);
  }
  return sanitizeGunParts(converted);
}

function detectRequestedDesignCount(text: string): number | undefined {
  const q = text.toLowerCase();
  const numericMatches = [
    q.match(/(?:총기?\s*)?(\d{1,2})\s*(?:개|종|가지|정|시안|디자인|버전)(?!\s*(?:관통|도탄|연쇄|갈래|분열|발|점사|배|명|마리|회|번|초|m|%|rpm))/)?.[1],
    q.match(/(?:시안|디자인|버전|옵션)\s*(\d{1,2})\s*(?:개|종|가지|정)?/)?.[1],
    q.match(/\b(\d{1,2})\s*(?:designs?|variants?|options?|models?|concepts?|guns?)\b/)?.[1],
  ];
  for (const m of numericMatches) {
    if (m) {
      const n = Number(m);
      if (Number.isFinite(n) && n >= 1 && n <= 20) return Math.min(5, Math.max(1, Math.round(n)));
    }
  }
  if (/(?:두|2)\s*(?:개|종|가지|정|안|버전)|(?:둘|두가지)/.test(q)) return 2;
  if (/(?:세|3)\s*(?:개|종|가지|정|안|버전)|(?:셋|세가지)/.test(q)) return 3;
  if (/(?:네|4)\s*(?:개|종|가지|정|안|버전)|(?:넷|네가지)/.test(q)) return 4;
  if (/(?:다섯|5)\s*(?:개|종|가지|정|안|버전)/.test(q)) return 5;
  if (/여러\s*(?:개|종|가지|시안|버전|디자인)|다양한\s*(?:시안|디자인|버전)|몇\s*개/.test(q)) return 3;
  return undefined;
}

export async function designCustomGunsWithAi(input: {
  gunName: string;
  details: string;
  projectileDetails?: string;
  projShape?: ProjectileShape;
  projTraits?: ProjectileTrait[];
  projTraitDetails?: string;
  projGrenadeId?: string;
  targetNick?: string;
  attempt?: number;
  count?: number;
}): Promise<CustomGunDef[]> {
  const spec = parseWeaponPromptSpec(input);
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY가 설정되어 있지 않아 AI 총기 설계를 실행할 수 없어요. Settings > Secrets에 API 키를 설정해 주세요.');
  }

  const promptRequestedCount = detectRequestedDesignCount(`${input.gunName} ${input.details}`);
  const explicitCount =
    typeof input.count === 'number' && Number.isFinite(input.count) ? Math.round(input.count) : undefined;
  const targetCount = Math.max(1, Math.min(5, promptRequestedCount ?? explicitCount ?? 1));
  const partBudget =
    targetCount === 1 ? '14 to 26 parts (<= 22 if dual=true)' : targetCount <= 3 ? '10 to 18 parts (<= 14 if dual=true)' : '8 to 14 parts (<= 12 if dual=true)';

  // Prefer gemini-3.5-flash-lite (500/day free tier, fast!) with gemini-helium fallback (20/day free tier)
  const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-helium'];
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const systemInstruction = [
    'You are the Lead Weapon & Projectile Designer and 3D Voxel Modeler for "Gun Evolution", a 3D voxel shooter.',
    'Your #1 ABSOLUTE LAW is OBEYING EVERY WORD the user wrote EXACTLY AND LITERALLY — NEVER default every gun to a boring rectangular assault rifle box!',
    '',
    'DISTINCT SILHOUETTE SCULPTING LAW (CRITICAL):',
    `- Output a JSON object with a "designs" array containing EXACTLY ${targetCount} distinct weapon design${targetCount > 1 ? 's' : ''}.`,
    '- NEVER build a weapon out of 3 plain horizontal rectangles! Sculpt its UNMISTAKABLE real or fantasy silhouette using angled polygons ("poly"), smooth round barrels/tanks ("cyl"), flared/tapered nozzles/tips/horns ("cone"), and bipods ("bipod").',
    '- Concrete sculpting examples (copy the level of detail and angled polygon craft, NOT the theme!):',
    '  * Curved Banana Cannon: 5 overlapping curved arc "poly" segments (c:"a" with colorHex:"#facc15") rising upward at muzzle + green stem handle (c:"o") + flared cone muzzle opening (shape:"cone", c:"k") + subtle ridge stripes (c:"g").',
    '  * Dragon Shotgun: open upper jaw & lower jaw angled "poly" teeth (c:"r"/"p") + curved horns angled backward (shape:"cone", c:"g") + swept layered wings along receiver sides (c:"r"/"b") + glowing eye/throat core (c:"w") + stout flame barrel (shape:"cyl").',
    '  * Sword-Gun / Blade Weapon: tapered long blade polygon (6-point pts, c:"s"/"w") + crossguard (vertical poly, c:"g") + wrapped hilt grip (angled poly, c:"f") + gem pommel (c:"a").',
    '  * Bolt-Action Sniper / AWP: thumbhole skeletal stock (3 angled poly pieces) + stepped receiver + long thin cylindrical barrel (shape:"cyl", len 34..46) + muzzle brake + tall dual-ring scope (cyl + w glass) + angled bipod (shape:"bipod").',
    '  * Classic SMG / Pistol / Shotgun / Gatling: give EACH class its own true iconic proportions (angled grip, curved magazine, pump/underbarrel tube, rotating gatling barrel cluster, top handle, iron sights).',
    '- Match "ty" and "cat" strictly to what the user described (e.g. "바나나 캐논" / "드래곤 샷건" / "레이저 대검" / "중형 대포"), NEVER default to "돌격소총" unless it really is an assault rifle!',
    targetCount > 1
      ? `- Make EVERY design in "designs" genuinely DIFFERENT in silhouette, proportions, attachment layout, and subtle styling while obeying 100% of mandatory specs.`
      : '- Craft one ultra-detailed, unmistakably iconic weapon design.',
    targetCount > 1 && spec.gunName
      ? `- Keep "${spec.gunName}" in every design's "n" and add a distinct short suffix (e.g. "${spec.gunName} Mk.I", "${spec.gunName} Mk.II").`
      : '- EXACT NAME: Set "n" to the user\'s requested gun name verbatim. Only invent fitting Korean names if the user gave none.',
    '',
    'LITERAL FIDELITY RULES (MANDATORY):',
    '1. EXACT STATS (NO NERFING / NO BALANCING): Match EVERY requested number or extreme trait EXACTLY (damage, RPM, magazine, pellets, pierce, explosion radius, homing, slow, knockback, headshot multiplier, bullet speed, size, silenced, scoped, dual, gatling, fireMode).',
    '   - NOTE on bullet speed "v": the client DOUBLES "v", so output base scale (pistol ~660, rifle ~820, sniper ~1180, rocket ~240, railgun ~1800, up to 2500 if requested).',
    '   - "r" is seconds between shots (600 RPM -> r=0.1, 1200 RPM -> r=0.05, 3000 RPM -> r=0.02, 60 RPM -> r=1.0).',
    '2. RESPECT NEGATIONS STRICTLY: If the user says "소음기 없는 / no silencer", set silenced=false and DO NOT draw a suppressor. Same for "스코프 빼고", "듀얼 아닌", "개틀링 아닌", "양각대 없는", "유도 없는", "폭발 없이".',
    `3. EXACT PART FORMAT (REQUIRED): Build ${partBudget}.`,
    '   - EVERY element in "parts" and "projParts" MUST have:',
    '     * "c": ONE single lowercase letter from [d, k, m, s, w, r, f, b, t, o, g, p, a] — NEVER omit it!',
    '       Palette: d=dark gunmetal, k=matte black, m=machined steel, s=silver/chrome, w=luminous cyan/optic glass, r=crimson red, f=walnut wood, b=bakelite/orange-brown, t=coyote tan, o=olive/green, g=gold/yellow/brass, p=pearl white, a=weapon colorHex (use "a" for the main requested theme color like yellow, purple, pink, blue, neon green!).',
    '     * "shape": "poly" | "cyl" | "cone" | "bipod".',
    '     * "pts": flat array of 6 to 16 EVEN numbers [x1,y1, x2,y2, x3,y3, x4,y4] (3..8 vertices forming a closed polygon/trapezoid/curve). For rectangles/cylinders you can pass 4 corners [x,y, x+w,y, x+w,y+h, x,y+h] OR numeric x,y,w,h.',
    '   - NEVER omit "pts" (or x,y,w,h)! Always double-check pts has an EVEN count >= 6.',
    '4. EXACT PROJECTILE SHAPE (MANDATORY):',
    '   - Set "projShape" to match the user\'s requested projectile shape verbatim:',
    '     * preset shapes: "orb", "beam", "blade", "shuriken", "arrow", "spear", "star", "heart", "ring", "cube", "diamond", "cross", "spike", "rocket", "missile", "grenade", "auto".',
    '     * "custom": Whenever the user requests a unique/creative projectile shape NOT covered by presets, SET projShape="custom" AND sculpt it clearly in "projParts" (4 to 12 parts, centered near (0,0), pointing toward +X, coordinates within -14..14).',
    '   - Set "projColor" (#rrggbb), "projScale" (0.5..3.5), "projSpin" (0..25), "projTrail" ("none"|"spark"|"smoke"|"glow"|"flame"|"ice"), "projDesc" (Korean).',
    '   - Set "projTraits" from ["bounce","split","chain","burn","poison","freeze","stun","gravity","boomerang","lifesteal","vortex","homing","pierce","explosive"], plus "projBounces", "projSplitCount", "projChainCount", "projTraitDesc" (Korean).',
    '   - RESPECT TRAIT NEGATIONS strictly.',
    '5. GEOMETRY COORDINATES & RULES (GUN):',
    '   - +X = muzzle right, -X = stock/rear left, -Y = top (rails/optics/horns), +Y = bottom (grip/mag/jaw/bipod).',
    '   - Keep X within -52..95 and Y within -36..36.',
    '   - Only use role="slide" for thin pistol top slides. Leave "role" omitted on main body/custom shapes.',
    '   - Every part MUST touch or overlap adjacent parts so nothing floats.',
    '   - For gatling=true guns, include a barrel with shape="cyl", height 2.5..4.5, length 26..48.',
    '6. Scale "z": 0.45..1.6. Write ty, cal, cat, desc, projDesc (and n only if omitted) in natural Korean.',
    spec.attempt > 1
      ? `7. REGENERATION ATTEMPT #${spec.attempt}: Build a noticeably fresher, even more detailed silhouette while keeping every user requirement verbatim.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const mandatoryHints: string[] = [
    `생성할 서로 다른 시안 개수(필수): ${targetCount}개`,
    `무기 계열 추정: ${spec.weaponClass}`,
    `기본 강조 색상(colorHex): ${spec.colorHex}`,
    spec.explicitFireMode ? `발사 방식(필수): ${spec.fireMode}` : '',
    spec.dual ? '듀얼(쌍수) 모드: dual=true' : '',
    spec.alternateFire ? '쌍수 번갈아 발사: alternateFire=true' : '',
    spec.gatling ? '개틀링(회전 총열): gatling=true' : '',
    spec.silenced ? '소음기 장착(silenced=true)' : spec.negSilenced ? '소음기 금지(silenced=false)' : '',
    spec.scoped ? '스코프 장착(scoped=true)' : spec.negScoped ? '스코프 금지(scoped=false)' : '',
    spec.bipod ? '양각대(bipod) 부품 포함' : '',
    spec.drumMag ? '드럼/대용량 탄창 포함' : '',
    spec.bayonet ? '총검(칼날) 포함' : '',
    spec.laserSight ? '레이저 사이트 포함' : '',
    spec.explicitDamage !== undefined ? `피해량(d): ${spec.explicitDamage}` : '',
    spec.explicitRpm !== undefined ? `발사속도: ${spec.explicitRpm} RPM (r=${(60 / spec.explicitRpm).toFixed(4)})` : '',
    spec.explicitMag !== undefined ? `탄창(tk): ${spec.explicitMag}` : '',
    spec.explicitPellets !== undefined ? `동시 발사 펠릿(b): ${spec.explicitPellets}` : '',
    spec.explicitPierce !== undefined ? `관통 인원(p): ${spec.explicitPierce}` : '',
    spec.explicitPen !== undefined ? `관통력(pen): ${spec.explicitPen}` : '',
    spec.explicitHs !== undefined ? `치명타 배율(hs): ${spec.explicitHs}` : '',
    spec.explicitSpeed !== undefined ? `기본 탄속(v): ${spec.explicitSpeed}` : '',
    spec.explicitSpread !== undefined ? `탄퍼짐(s): ${spec.explicitSpread}` : '',
    spec.explicitSlow !== undefined ? `명중 둔화(hitSlow): ${spec.explicitSlow}` : '',
    spec.explicitHoming !== undefined ? `유도력(homing): ${spec.explicitHoming}` : '',
    spec.explicitBlast !== undefined ? `폭발 반경(x): ${spec.explicitBlast}` : '',
    spec.explicitKnock !== undefined ? `넉백(knock): ${spec.explicitKnock}` : '',
    spec.explicitProjShape ? `발사체 형태(projShape, 필수): ${spec.explicitProjShape}` : '',
    spec.projectileDetails ? `발사체 상세 설명(그대로 조형): ${spec.projectileDetails}` : '',
    spec.explicitProjColor ? `발사체 색상(projColor): ${spec.explicitProjColor}` : '',
    spec.explicitProjScale !== undefined ? `발사체 크기(projScale): ${spec.explicitProjScale}` : '',
    spec.explicitProjSpin !== undefined ? `발사체 회전속도(projSpin): ${spec.explicitProjSpin}` : '',
    spec.explicitProjTrail ? `발사체 궤적(projTrail): ${spec.explicitProjTrail}` : '',
    spec.explicitProjTraits.length > 0 ? `발사체 특성(projTraits, 필수): ${spec.explicitProjTraits.join(', ')}` : '',
    spec.negProjTraits.length > 0 ? `발사체 금지 특성: ${spec.negProjTraits.join(', ')}` : '',
    spec.explicitProjBounces !== undefined ? `도탄 횟수(projBounces): ${spec.explicitProjBounces}` : '',
    spec.explicitProjSplitCount !== undefined ? `분열 개수(projSplitCount): ${spec.explicitProjSplitCount}` : '',
    spec.explicitProjChainCount !== undefined ? `연쇄 횟수(projChainCount): ${spec.explicitProjChainCount}` : '',
    spec.projTraitDetails ? `발사체 특성 상세 설명(그대로 구현): ${spec.projTraitDetails}` : '',
    ...(spec.explicitProjGrenadeId
      ? (() => {
          const lg = getLauncherGrenadeSpec(spec.explicitProjGrenadeId);
          const shopGr = getGrenadeById(spec.explicitProjGrenadeId);
          return [
            `발사할 상점 수류탄(필수): ${lg.n} (projGrenadeId=${lg.id}, fx=${lg.fx}, 색상=${lg.color})`,
            `총기용 약화 수류탄 밸런스(필수 — 상점 수류탄 ${shopGr.dmg.toLocaleString()} 피해보다 훨씬 약하게!): 기본 피해량 d=${spec.explicitDamage ?? lg.dmg}, 폭발 반경 x=${spec.explicitBlast ?? lg.blast}, 넉백 knock=${spec.explicitKnock ?? lg.knock}${lg.hitSlow > 0 ? `, 둔화 hitSlow=${spec.explicitSlow ?? lg.hitSlow}` : ''}, bulletKind=grenade, projShape=grenade`,
          ];
        })()
      : []),
  ].filter(Boolean);

  const userPrompt = [
    spec.targetNick ? `대상 플레이어: ${spec.targetNick}` : '',
    spec.gunName
      ? targetCount > 1
        ? `총기 이름 기본(각 시안마다 구분되는 짧은 접미사 추가): ${spec.gunName}`
        : `총기 이름(그대로 사용): ${spec.gunName}`
      : '총기 이름: 요청 내용에 맞춰 각 시안마다 어울리는 서로 다른 한국어 이름 지정',
    `사용자 상세 요청(최우선으로 그대로 구현):\n${spec.details || '(별도 설명 없음)'}`,
    spec.projectileDetails ? `발사체 형태 요청(최우선으로 그대로 구현):\n${spec.projectileDetails}` : '',
    spec.projTraitDetails || spec.explicitProjTraits.length > 0
      ? `발사체 특성 요청(최우선으로 그대로 구현):\n${spec.projTraitDetails || spec.explicitProjTraits.join(', ')}`
      : '',
    `[추출된 필수 사양 — 누락·임의 변경·하향 금지]\n- ${mandatoryHints.join('\n- ')}`,
    `시안 회차: #${spec.attempt} · 총 ${targetCount}개의 서로 다른 디자인을 designs 배열에 담아 반환하세요.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const partItemSchema = {
    type: 'object',
    required: ['c', 'shape', 'pts'],
    properties: {
      c: { type: 'string', enum: ['d', 'k', 'm', 's', 'w', 'r', 'f', 'b', 't', 'o', 'g', 'p', 'a'] },
      shape: { type: 'string', enum: ['poly', 'cyl', 'cone', 'bipod'] },
      role: { type: 'string', enum: ['slide', 'bolt', 'handle', 'cyl', 'hammer', 'barrel'] },
      pts: { type: 'array', items: { type: 'number' } },
    },
  };

  const gunItemSchema = {
    type: 'object',
    required: [
      'n',
      'ty',
      'cat',
      'desc',
      'cal',
      'mech',
      'bulletKind',
      'fireMode',
      'colorHex',
      'z',
      'd',
      'r',
      'b',
      's',
      'p',
      'pen',
      'v',
      'l',
      'w',
      'x',
      'tk',
      'hs',
      'knock',
      'homing',
      'hitSlow',
      'silenced',
      'scoped',
      'dual',
      'alternateFire',
      'gatling',
      'projShape',
      'projColor',
      'projScale',
      'projSpin',
      'projTrail',
      'projDesc',
      'parts',
    ],
    properties: {
      n: { type: 'string' },
      ty: { type: 'string' },
      cat: { type: 'string' },
      desc: { type: 'string' },
      cal: { type: 'string' },
      mech: { type: 'string', enum: ['closed', 'open', 'bolt', 'revolver', 'rocket', 'break', 'muzzle'] },
      bulletKind: {
        type: 'string',
        enum: ['ball', 'bullet', 'slug', 'rifle', 'sniper', 'tracer', 'grenade', 'rocket', 'missile'],
      },
      fireMode: { type: 'string', enum: ['semi', 'burst', 'auto'] },
      colorHex: { type: 'string' },
      z: { type: 'number' },
      d: { type: 'number' },
      r: { type: 'number' },
      b: { type: 'integer' },
      s: { type: 'number' },
      p: { type: 'integer' },
      pen: { type: 'integer' },
      v: { type: 'number' },
      l: { type: 'number' },
      w: { type: 'number' },
      x: { type: 'number' },
      tk: { type: 'integer' },
      hs: { type: 'number' },
      knock: { type: 'number' },
      homing: { type: 'number' },
      hitSlow: { type: 'number' },
      silenced: { type: 'boolean' },
      scoped: { type: 'boolean' },
      dual: { type: 'boolean' },
      alternateFire: { type: 'boolean' },
      gatling: { type: 'boolean' },
      projShape: {
        type: 'string',
        enum: [
          'auto',
          'orb',
          'beam',
          'blade',
          'shuriken',
          'arrow',
          'spear',
          'star',
          'heart',
          'ring',
          'cube',
          'diamond',
          'cross',
          'spike',
          'rocket',
          'missile',
          'grenade',
          'custom',
        ],
      },
      projColor: { type: 'string' },
      projScale: { type: 'number' },
      projSpin: { type: 'number' },
      projTrail: { type: 'string', enum: ['none', 'spark', 'smoke', 'glow', 'flame', 'ice'] },
      projDesc: { type: 'string' },
      projTraits: {
        type: 'array',
        items: {
          type: 'string',
          enum: [
            'bounce',
            'split',
            'chain',
            'burn',
            'poison',
            'freeze',
            'stun',
            'gravity',
            'boomerang',
            'lifesteal',
            'vortex',
            'homing',
            'pierce',
            'explosive',
          ],
        },
      },
      projBounces: { type: 'integer' },
      projSplitCount: { type: 'integer' },
      projChainCount: { type: 'integer' },
      projTraitDesc: { type: 'string' },
      projGrenadeId: { type: 'string', enum: GRENADE_WEAPONS.map((g) => g.id) },
      projParts: { type: 'array', items: partItemSchema },
      parts: { type: 'array', items: partItemSchema },
    },
  };

  const jsonSchema = {
    type: 'object',
    required: ['designs'],
    properties: {
      designs: {
        type: 'array',
        items: gunItemSchema,
      },
    },
  };

  const finalizeParsedGun = (parsed: Record<string, unknown>, idx: number, totalReturned: number): CustomGunDef | null => {
    const resolvedAccentHex = spec.explicitColorHex
      ? spec.explicitColorHex
      : typeof parsed.colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.colorHex)
      ? parsed.colorHex
      : spec.colorHex;
    const converted = convertAiPartsToGunParts(parsed.parts, resolvedAccentHex);
    if (converted.length < 3) return null;

    const repairedParts = repairAndCoheseGunParts(converted, spec);
    const dual = spec.negDual ? false : Boolean(parsed.dual) || spec.dual;
    const alternateFire = spec.negDual ? false : Boolean(parsed.alternateFire) || spec.alternateFire;
    const gatling = spec.negGatling ? false : Boolean(parsed.gatling) || spec.gatling;
    const silenced = spec.negSilenced ? false : Boolean(parsed.silenced) || spec.silenced;
    const scoped = spec.negScoped ? false : Boolean(parsed.scoped) || spec.scoped;

    const rVal = spec.explicitRpm
      ? Math.max(0.01, Math.min(3.0, 60 / spec.explicitRpm))
      : clampNum(parsed.r, 0.01, 3.0, 0.12);
    const rawB = spec.explicitPellets ?? Math.round(clampNum(parsed.b, 1, 32, dual ? 2 : 1));
    const bVal = dual && rawB === 1 && !spec.explicitPellets ? 2 : rawB;
    const tkVal = spec.explicitMag ?? Math.round(clampNum(parsed.tk, 1, 999, 30));

    const aiName = typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim() : '';
    const roman = ['I', 'II', 'III', 'IV', 'V'][idx] || String(idx + 1);
    const exactName = spec.gunName
      ? totalReturned > 1
        ? aiName && aiName.includes(spec.gunName) && aiName !== spec.gunName
          ? aiName.slice(0, 40)
          : `${spec.gunName} Mk.${roman}`.slice(0, 40)
        : spec.gunName.slice(0, 40)
      : aiName
        ? aiName.slice(0, 40)
        : undefined;

    const convertedProjParts = sanitizeProjParts(convertAiPartsToGunParts(parsed.projParts, typeof parsed.projColor === 'string' ? parsed.projColor : resolvedAccentHex));
    const chosenProjShape: ProjectileShape =
      spec.explicitProjShape && spec.explicitProjShape !== 'auto'
        ? spec.explicitProjShape === 'custom' &&
          convertedProjParts.length === 0 &&
          typeof parsed.projShape === 'string' &&
          VALID_PROJ_SHAPES.has(parsed.projShape as ProjectileShape)
          ? (parsed.projShape as ProjectileShape)
          : spec.explicitProjShape
        : typeof parsed.projShape === 'string' && VALID_PROJ_SHAPES.has(parsed.projShape as ProjectileShape)
        ? (parsed.projShape as ProjectileShape)
        : convertedProjParts.length > 0
        ? 'custom'
        : 'auto';

    const chosenGrenadeId =
      chosenProjShape === 'grenade'
        ? spec.explicitProjGrenadeId ||
          (typeof parsed.projGrenadeId === 'string' && VALID_GRENADE_IDS.has(parsed.projGrenadeId)
            ? parsed.projGrenadeId
            : undefined)
        : undefined;
    const launcherGr = chosenGrenadeId ? getLauncherGrenadeSpec(chosenGrenadeId) : null;

    return sanitizeCustomGun(
      {
        ...parsed,
        ...(exactName ? { n: exactName } : {}),
        c: resolvedAccentHex,
        a: repairedParts,
        r: rVal,
        rpm: Math.round(60 / rVal),
        b: bVal,
        f: clampNum(parsed.f, 0.01, 0.32, bVal > 1 ? 0.075 : 0.12),
        tk: tkVal,
        mag: tkVal,
        fireMode: spec.explicitFireMode ? spec.fireMode : parsed.fireMode,
        dual,
        alternateFire,
        gatling,
        silenced,
        scoped,
        bulletKind: launcherGr ? 'grenade' : parsed.bulletKind,
        d: spec.explicitDamage ?? (launcherGr ? launcherGr.dmg : parsed.d),
        p: spec.explicitPierce ?? (launcherGr ? 1 : parsed.p),
        pen: spec.explicitPen ?? parsed.pen,
        hs: spec.explicitHs ?? parsed.hs,
        v: spec.explicitSpeed ?? (launcherGr ? 680 : parsed.v),
        s: spec.explicitSpread ?? parsed.s,
        hitSlow: spec.explicitSlow ?? (launcherGr && launcherGr.hitSlow > 0 ? launcherGr.hitSlow : parsed.hitSlow),
        homing: spec.negHoming ? 0 : spec.explicitHoming ?? parsed.homing,
        x: spec.negBlast ? 0 : spec.explicitBlast ?? (launcherGr ? launcherGr.blast : parsed.x),
        knock: spec.explicitKnock ?? (launcherGr ? launcherGr.knock : parsed.knock),
        projShape: chosenProjShape,
        projParts: convertedProjParts,
        projColor:
          spec.explicitProjColor ||
          (launcherGr
            ? launcherGr.color
            : typeof parsed.projColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.projColor)
            ? parsed.projColor
            : undefined),
        projScale: spec.explicitProjScale ?? parsed.projScale,
        projSpin: spec.explicitProjSpin ?? parsed.projSpin,
        projTrail: spec.explicitProjTrail ?? (launcherGr ? launcherGr.trail : parsed.projTrail),
        projDesc:
          typeof parsed.projDesc === 'string' && parsed.projDesc.trim()
            ? parsed.projDesc.trim().slice(0, 80)
            : launcherGr
            ? `${launcherGr.n} (총기용 약화 피해 ${launcherGr.dmg})`
            : spec.projectileDetails?.slice(0, 80),
        ...(chosenGrenadeId ? { projGrenadeId: chosenGrenadeId } : {}),
        ...(() => {
          const mergedTraits = new Set<ProjectileTrait>([
            ...spec.explicitProjTraits,
            ...sanitizeProjTraits(parsed.projTraits),
          ]);
          for (const neg of spec.negProjTraits) mergedTraits.delete(neg);
          const finalTraits = [...mergedTraits];
          const bounces = finalTraits.includes('bounce')
            ? spec.explicitProjBounces ?? (typeof parsed.projBounces === 'number' && parsed.projBounces > 0 ? parsed.projBounces : 3)
            : 0;
          const splitCount = finalTraits.includes('split')
            ? spec.explicitProjSplitCount ?? (typeof parsed.projSplitCount === 'number' && parsed.projSplitCount > 1 ? parsed.projSplitCount : 4)
            : 0;
          const chainCount = finalTraits.includes('chain')
            ? spec.explicitProjChainCount ?? (typeof parsed.projChainCount === 'number' && parsed.projChainCount > 0 ? parsed.projChainCount : 3)
            : 0;
          return {
            ...(finalTraits.length > 0 ? { projTraits: finalTraits } : {}),
            ...(bounces > 0 ? { projBounces: bounces } : {}),
            ...(splitCount > 0 ? { projSplitCount: splitCount } : {}),
            ...(chainCount > 0 ? { projChainCount: chainCount } : {}),
            ...(typeof parsed.projTraitDesc === 'string' && parsed.projTraitDesc.trim()
              ? { projTraitDesc: parsed.projTraitDesc.trim().slice(0, 120) }
              : spec.projTraitDetails
              ? { projTraitDesc: spec.projTraitDetails.slice(0, 120) }
              : {}),
            ...(finalTraits.includes('homing') && !(spec.negHoming || spec.explicitHoming !== undefined)
              ? { homing: Math.max(5.5, Number(parsed.homing) || 0) }
              : {}),
            ...(finalTraits.includes('explosive') && !(spec.negBlast || spec.explicitBlast !== undefined)
              ? { x: Math.max(75, launcherGr ? launcherGr.blast : Number(parsed.x) || 0) }
              : {}),
            ...(finalTraits.includes('pierce') && spec.explicitPierce === undefined
              ? { p: Math.max(4, Number(parsed.p) || 0) }
              : {}),
            ...(finalTraits.includes('freeze') && spec.explicitSlow === undefined
              ? { hitSlow: Math.max(0.45, Number(parsed.hitSlow) || 0) }
              : {}),
          };
        })(),
      },
      {
        createdBy: spec.targetNick || 'Gemini 무기 공방',
        prompt: `${spec.gunName ? `[${spec.gunName}] ` : ''}${spec.details}${launcherGr ? ` | 수류탄: ${launcherGr.n}(약화)` : ''}${spec.projectileDetails ? ` | 발사체: ${spec.projectileDetails}` : ''}${spec.projTraitDetails ? ` | 특성: ${spec.projTraitDetails}` : ''}`.slice(0, 240),
      }
    );
  };

  let lastError: unknown = null;
  let bestResult: CustomGunDef[] = [];
  const timeoutMs = targetCount === 1 ? 35000 : targetCount <= 3 ? 50000 : 65000;

  for (const modelName of modelsToTry) {
    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          model: modelName,
          input: userPrompt,
          system_instruction: systemInstruction,
          ...(modelName === 'gemini-3.5-flash-lite'
            ? {}
            : { generation_config: { thinking_level: 'medium' } }),
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: jsonSchema,
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('AI 총기 설계 응답 시간이 초과되었어요.')), timeoutMs)
        ),
      ]);

      const rawText = (interaction.output_text || '').trim();
      const text = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      if (!text) {
        lastError = new Error(`AI(${modelName})가 빈 응답을 반환했어요.`);
        continue;
      }

      const parsedRoot = JSON.parse(text) as Record<string, unknown>;
      const rawDesigns: unknown[] = Array.isArray(parsedRoot.designs)
        ? parsedRoot.designs
        : Array.isArray(parsedRoot.guns)
        ? parsedRoot.guns
        : parsedRoot.parts
        ? [parsedRoot]
        : [];

      if (rawDesigns.length === 0) {
        lastError = new Error(`AI(${modelName})가 유효한 총기 시안을 반환하지 못했어요.`);
        continue;
      }

      const validGuns: CustomGunDef[] = [];
      for (let i = 0; i < Math.min(rawDesigns.length, targetCount); i++) {
        const rawItem = rawDesigns[i];
        if (!rawItem || typeof rawItem !== 'object') continue;
        const gun = finalizeParsedGun(rawItem as Record<string, unknown>, validGuns.length, Math.min(rawDesigns.length, targetCount));
        if (gun) validGuns.push(gun);
      }

      if (validGuns.length === 0) {
        lastError = new Error(`AI(${modelName})가 생성한 총기 파츠가 너무 적어요.`);
        continue;
      }

      if (validGuns.length > bestResult.length) {
        bestResult = validGuns;
      }

      if (validGuns.length >= targetCount) {
        return validGuns.slice(0, targetCount);
      }

      lastError = new Error(`AI(${modelName})가 요청한 ${targetCount}개 중 ${validGuns.length}개만 생성했어요.`);
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err || '');
      console.warn(`Gemini model ${modelName} failed:`, errMsg);
      if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(errMsg)) {
        break;
      }
    }
  }

  if (bestResult.length > 0) {
    return bestResult;
  }

  const msg = lastError instanceof Error ? lastError.message : String(lastError || '');
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(msg)) {
    throw new Error('GEMINI_API_KEY가 유효하지 않거나 권한이 없어요. Settings > Secrets에서 API 키를 확인해 주세요.');
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|Rate limit/i.test(msg)) {
    throw new Error('현재 무료 API 일일 한도를 초과했어요. 잠시 후 다시 시도하거나 Settings > Secrets에서 유료 API 키를 연결해 주세요.');
  }
  throw new Error(msg || 'AI 총기 설계에 실패했어요. 잠시 후 다시 시도해 주세요.');
}

export async function designCustomGunWithAi(input: {
  gunName: string;
  details: string;
  projectileDetails?: string;
  projShape?: ProjectileShape;
  projTraits?: ProjectileTrait[];
  projTraitDetails?: string;
  projGrenadeId?: string;
  targetNick?: string;
  attempt?: number;
}): Promise<CustomGunDef> {
  const guns = await designCustomGunsWithAi({ ...input, count: 1 });
  return guns[0];
}


