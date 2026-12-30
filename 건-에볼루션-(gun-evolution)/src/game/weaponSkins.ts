import { MELEE_WEAPONS } from './melee.ts';
import { getGunGradeKey, resolveGradeColorHex, resolveGradeColorVec3, type WeaponGrade } from './progression.ts';
import type { CustomGunDef, GunDef, PartColorKey } from './types.ts';

export type WeaponSkinId = 'crimson' | 'arctic' | 'emerald' | 'royal' | 'cyber';

export const WEAPON_SKIN_ORDER: readonly WeaponSkinId[] = [
  'crimson',
  'arctic',
  'emerald',
  'royal',
  'cyber',
];

export interface WeaponSkinThemeDef {
  id: WeaponSkinId;
  name: string;
  tagline: string;
  swatch: string;
  swatchInner: string;
  accentHex: string;
  accentVec3: [number, number, number];
  hex: Record<PartColorKey, string>;
  vec3: Record<PartColorKey, [number, number, number]>;
}

function hexToVec3(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function makeSkinVec3(hexMap: Record<PartColorKey, string>): Record<PartColorKey, [number, number, number]> {
  return {
    d: hexToVec3(hexMap.d),
    k: hexToVec3(hexMap.k),
    m: hexToVec3(hexMap.m),
    s: hexToVec3(hexMap.s),
    w: hexToVec3(hexMap.w),
    r: hexToVec3(hexMap.r),
    f: hexToVec3(hexMap.f),
    b: hexToVec3(hexMap.b),
    t: hexToVec3(hexMap.t),
    o: hexToVec3(hexMap.o),
    g: hexToVec3(hexMap.g),
    p: hexToVec3(hexMap.p),
    a: hexToVec3(hexMap.a),
  };
}

const CRIMSON_HEX: Record<PartColorKey, string> = {
  k: '#14151a',
  d: '#2c171d',
  o: '#4f1b24',
  f: '#6e1925',
  b: '#881f2b',
  t: '#a32934',
  m: '#b91c1c',
  r: '#ef4444',
  s: '#cbd5e1',
  g: '#f87171',
  p: '#e2e8f0',
  w: '#ff6b8b',
  a: '#ff3b5c',
};

const ARCTIC_HEX: Record<PartColorKey, string> = {
  k: '#162032',
  d: '#2b3b55',
  o: '#3c5574',
  f: '#6283a8',
  b: '#7b9ec4',
  t: '#9fbdd9',
  m: '#b8d3eb',
  r: '#38bdf8',
  s: '#f1f5f9',
  g: '#7dd3fc',
  p: '#ffffff',
  w: '#a5f3fc',
  a: '#38bdf8',
};

const EMERALD_HEX: Record<PartColorKey, string> = {
  k: '#0d1914',
  d: '#183328',
  o: '#166534',
  f: '#1f5c3a',
  b: '#15803d',
  t: '#22c55e',
  m: '#10b981',
  r: '#34d399',
  s: '#d1fae5',
  g: '#a3e635',
  p: '#ecfdf5',
  w: '#6ee7b7',
  a: '#4ade80',
};

const ROYAL_HEX: Record<PartColorKey, string> = {
  k: '#1a1510',
  d: '#3b2c15',
  o: '#5c4119',
  f: '#78521a',
  b: '#9c6e1d',
  t: '#d4a12a',
  m: '#eab308',
  r: '#f59e0b',
  s: '#fef08a',
  g: '#facc15',
  p: '#fffbeb',
  w: '#fde047',
  a: '#fbbf24',
};

const CYBER_HEX: Record<PartColorKey, string> = {
  k: '#111024',
  d: '#251d4d',
  o: '#3b2478',
  f: '#4c1d95',
  b: '#6d28d9',
  t: '#7c3aed',
  m: '#06b6d4',
  r: '#f43f5e',
  s: '#67e8f9',
  g: '#f472b6',
  p: '#e0f2fe',
  w: '#22d3ee',
  a: '#ec4899',
};

export const WEAPON_SKINS: readonly WeaponSkinThemeDef[] = [
  {
    id: 'crimson',
    name: '블러드 카본',
    tagline: '무광 카본 프레임 + 핏빛 크림슨 코팅',
    swatch: '#b91c1c',
    swatchInner: '#14151a',
    accentHex: '#ef4444',
    accentVec3: hexToVec3('#ef4444'),
    hex: CRIMSON_HEX,
    vec3: makeSkinVec3(CRIMSON_HEX),
  },
  {
    id: 'arctic',
    name: '아크틱 프로스트',
    tagline: '글래시어 화이트 + 빙하 시안 마감',
    swatch: '#e2e8f0',
    swatchInner: '#38bdf8',
    accentHex: '#38bdf8',
    accentVec3: hexToVec3('#38bdf8'),
    hex: ARCTIC_HEX,
    vec3: makeSkinVec3(ARCTIC_HEX),
  },
  {
    id: 'emerald',
    name: '베놈 에메랄드',
    tagline: '옵시디언 바디 + 네온 에메랄드 아노다이징',
    swatch: '#10b981',
    swatchInner: '#0d1914',
    accentHex: '#4ade80',
    accentVec3: hexToVec3('#4ade80'),
    hex: EMERALD_HEX,
    vec3: makeSkinVec3(EMERALD_HEX),
  },
  {
    id: 'royal',
    name: '로열 골드',
    tagline: '24K 브러시드 골드 + 아이보리 펄 인레이',
    swatch: '#eab308',
    swatchInner: '#fef08a',
    accentHex: '#fbbf24',
    accentVec3: hexToVec3('#fbbf24'),
    hex: ROYAL_HEX,
    vec3: makeSkinVec3(ROYAL_HEX),
  },
  {
    id: 'cyber',
    name: '사이버 플라즈마',
    tagline: '일렉트릭 바이올렛 + 네온 시안·마젠타',
    swatch: 'linear-gradient(135deg,#06b6d4,#6d28d9,#ec4899)',
    swatchInner: '#22d3ee',
    accentHex: '#ec4899',
    accentVec3: hexToVec3('#ec4899'),
    hex: CYBER_HEX,
    vec3: makeSkinVec3(CYBER_HEX),
  },
];

export const WEAPON_SKIN_MAP: Record<WeaponSkinId, WeaponSkinThemeDef> = {
  crimson: WEAPON_SKINS[0],
  arctic: WEAPON_SKINS[1],
  emerald: WEAPON_SKINS[2],
  royal: WEAPON_SKINS[3],
  cyber: WEAPON_SKINS[4],
};

export function isWeaponSkinId(v: unknown): v is WeaponSkinId {
  return v === 'crimson' || v === 'arctic' || v === 'emerald' || v === 'royal' || v === 'cyber';
}

export function getWeaponSkinDef(skinId?: WeaponSkinId | null): WeaponSkinThemeDef | null {
  return skinId && isWeaponSkinId(skinId) ? WEAPON_SKIN_MAP[skinId] : null;
}

export function getGunSkinKey(g: GunDef): string {
  return getGunGradeKey(g);
}

export function getMeleeSkinKey(meleeId: string): string {
  return `m:${meleeId}`;
}

export function isValidWeaponSkinKey(key: string, customGuns?: CustomGunDef[]): boolean {
  if (/^g:([1-9]|[1-9][0-9]|1[01][0-9]|120)$/.test(key)) return true;
  if (key.startsWith('m:')) {
    const mid = key.slice(2);
    return MELEE_WEAPONS.some((m) => m.id === mid);
  }
  if (key.startsWith('cg_') && Array.isArray(customGuns)) {
    return customGuns.some((cg) => cg.cid === key);
  }
  return false;
}

export function parseWeaponSkinEntry(raw: unknown): {
  owned: WeaponSkinId[];
  equipped: WeaponSkinId | null;
} {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { owned: [], equipped: null };
  }
  const [ownedPart = '', eqPart = ''] = raw.split('|');
  const ownedSet = new Set<WeaponSkinId>();
  for (const token of ownedPart.split(',')) {
    const id = token.trim();
    if (isWeaponSkinId(id)) ownedSet.add(id);
  }
  const owned = WEAPON_SKIN_ORDER.filter((id) => ownedSet.has(id));
  const eqTrim = eqPart.trim();
  const equipped = isWeaponSkinId(eqTrim) && ownedSet.has(eqTrim) ? eqTrim : null;
  return { owned, equipped };
}

export function formatWeaponSkinEntry(owned: WeaponSkinId[], equipped: WeaponSkinId | null): string {
  const cleanOwned = WEAPON_SKIN_ORDER.filter((id) => owned.includes(id));
  if (cleanOwned.length === 0) return '';
  const cleanEq = equipped && cleanOwned.includes(equipped) ? equipped : '';
  return `${cleanOwned.join(',')}|${cleanEq}`;
}

export function getEquippedSkinFromMap(
  map: Record<string, string> | undefined,
  weaponKey: string
): WeaponSkinId | null {
  if (!map) return null;
  return parseWeaponSkinEntry(map[weaponKey]).equipped;
}

export function sanitizeWeaponSkins(
  raw: unknown,
  customGuns?: CustomGunDef[]
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  const ownedCustom = Array.isArray(customGuns) ? new Set(customGuns.map((cg) => cg.cid)) : null;
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 180) break;
    if (!k || k.length > 64) continue;
    const isValidStd = /^g:([1-9]|[1-9][0-9]|1[01][0-9]|120)$/.test(k);
    const isValidMelee = k.startsWith('m:') && MELEE_WEAPONS.some((m) => m.id === k.slice(2));
    const isValidCustom = ownedCustom ? ownedCustom.has(k) : /^cg_[a-zA-Z0-9_-]{1,60}$/.test(k);
    if (!isValidStd && !isValidMelee && !isValidCustom) continue;
    const parsed = parseWeaponSkinEntry(v);
    const encoded = formatWeaponSkinEntry(parsed.owned, parsed.equipped);
    if (!encoded) continue;
    out[k] = encoded;
    count++;
  }
  return out;
}

export function mergeWeaponSkins(
  baseMap: Record<string, string> | undefined,
  incomingMap: Record<string, string> | undefined,
  preferIncomingEq = true
): Record<string, string> {
  const out: Record<string, string> = {};
  const keys = new Set<string>([
    ...Object.keys(baseMap || {}),
    ...Object.keys(incomingMap || {}),
  ]);
  for (const k of keys) {
    const hasA = Boolean(baseMap && Object.prototype.hasOwnProperty.call(baseMap, k));
    const hasB = Boolean(incomingMap && Object.prototype.hasOwnProperty.call(incomingMap, k));
    const a = parseWeaponSkinEntry(baseMap?.[k]);
    const b = parseWeaponSkinEntry(incomingMap?.[k]);
    const owned = WEAPON_SKIN_ORDER.filter((id) => a.owned.includes(id) || b.owned.includes(id));
    if (owned.length === 0) continue;
    const eq = preferIncomingEq
      ? hasB
        ? b.equipped
        : a.equipped
      : hasA
      ? a.equipped
      : b.equipped;
    const encoded = formatWeaponSkinEntry(owned, eq);
    if (encoded) out[k] = encoded;
  }
  return out;
}

const SKIN_BASE_PRICES: Record<WeaponSkinId, number> = {
  crimson: 160,
  arctic: 230,
  emerald: 320,
  royal: 440,
  cyber: 580,
};

export function getWeaponSkinPrice(weaponKey: string, skinId: WeaponSkinId): number {
  const base = SKIN_BASE_PRICES[skinId];
  let tierBump = 0;
  if (weaponKey.startsWith('g:')) {
    const idNum = Math.max(1, Math.min(120, Number(weaponKey.slice(2)) || 1));
    tierBump = Math.floor((idNum - 1) / 24) * 55;
  } else if (weaponKey.startsWith('cg_')) {
    tierBump = 180;
  } else if (weaponKey.startsWith('m:')) {
    const mw = MELEE_WEAPONS.find((m) => m.id === weaponKey.slice(2));
    tierBump = Math.min(4, Math.floor((mw?.p || 0) / 650)) * 55;
  }
  return base + tierBump;
}

export function resolveWeaponColorHex(
  key: PartColorKey,
  baseHex: string,
  grade?: WeaponGrade | null,
  skinId?: WeaponSkinId | null
): string {
  const sk = getWeaponSkinDef(skinId);
  if (sk) return sk.hex[key] || baseHex;
  return resolveGradeColorHex(key, baseHex, grade);
}

export function resolveWeaponColorVec3(
  key: PartColorKey | string,
  baseVec: [number, number, number],
  grade?: WeaponGrade | null,
  skinId?: WeaponSkinId | null
): [number, number, number] {
  const sk = getWeaponSkinDef(skinId);
  if (sk) {
    const c = sk.vec3[key as PartColorKey];
    if (c) return [c[0], c[1], c[2]];
  }
  return resolveGradeColorVec3(key, baseVec, grade);
}
