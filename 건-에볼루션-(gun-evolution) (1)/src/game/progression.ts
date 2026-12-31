import type { GunDef, PartColorKey } from './types.ts';

export type WeaponGrade = '1G' | '2G' | '3G' | 'FG';

export const GRADE_ORDER: readonly WeaponGrade[] = ['1G', '2G', '3G', 'FG'];

export interface GradePassiveBonus {
  dmMult: number;
  rmMult: number; // fire rate cooldown multiplier (< 1 = faster)
  crBonus: number;
  cmBonus: number;
  mmBonus: number; // magazine bonus ratio
  piBonus: number;
  killHeal: number;
  bsMult: number;
  xbBonus: number;
  slBonus: number;
}

export interface GradeMetaInfo {
  grade: WeaponGrade;
  label: string;
  name: string;
  skinName: string;
  color: string;
  badgeBg: string;
  border: string;
  passiveSummary: string;
  passive: GradePassiveBonus;
}

export const GRADE_META: Record<WeaponGrade, GradeMetaInfo> = {
  '1G': {
    grade: '1G',
    label: '1G',
    name: '1G 실버',
    skinName: '은색 스킨',
    color: '#e2e8f0',
    badgeBg: '#334155',
    border: '#94a3b8',
    passiveSummary: '공격 +12% · 연사 +6% · 치명 +5% · 장탄 +15% · 탄속 +5%',
    passive: {
      dmMult: 1.12,
      rmMult: 0.94,
      crBonus: 0.05,
      cmBonus: 0,
      mmBonus: 0.15,
      piBonus: 0,
      killHeal: 0,
      bsMult: 1.05,
      xbBonus: 0,
      slBonus: 0,
    },
  },
  '2G': {
    grade: '2G',
    label: '2G',
    name: '2G 골드',
    skinName: '금색 스킨',
    color: '#fcd34d',
    badgeBg: '#452b05',
    border: '#f59e0b',
    passiveSummary: '공격 +28% · 연사 +14% · 치명 +10% · 치명피해 +25% · 관통 +1 · 장탄 +30% · 탄속 +10%',
    passive: {
      dmMult: 1.28,
      rmMult: 0.86,
      crBonus: 0.1,
      cmBonus: 0.25,
      mmBonus: 0.3,
      piBonus: 1,
      killHeal: 0,
      bsMult: 1.1,
      xbBonus: 0,
      slBonus: 0,
    },
  },
  '3G': {
    grade: '3G',
    label: '3G',
    name: '3G 퍼플',
    skinName: '보라색 스킨',
    color: '#c084fc',
    badgeBg: '#2e1065',
    border: '#a855f7',
    passiveSummary: '공격 +52% · 연사 +24% · 치명 +16% · 치명피해 +50% · 관통 +1 · 처치회복 +1 · 장탄 +45% · 탄속 +15%',
    passive: {
      dmMult: 1.52,
      rmMult: 0.76,
      crBonus: 0.16,
      cmBonus: 0.5,
      mmBonus: 0.45,
      piBonus: 1,
      killHeal: 1,
      bsMult: 1.15,
      xbBonus: 0,
      slBonus: 0,
    },
  },
  FG: {
    grade: 'FG',
    label: 'FG',
    name: 'FG 웨이브 퍼플',
    skinName: '물결치는 보라색 스킨',
    color: '#f0abfc',
    badgeBg: '#4a044e',
    border: '#e879f9',
    passiveSummary: '공격 +90% · 연사 +36% · 치명 +24% · 치명피해 +85% · 관통 +2 · 처치회복 +2 · 장탄 +65% · 탄속 +25% · 폭발 +18 · 둔화',
    passive: {
      dmMult: 1.9,
      rmMult: 0.64,
      crBonus: 0.24,
      cmBonus: 0.85,
      mmBonus: 0.65,
      piBonus: 2,
      killHeal: 2,
      bsMult: 1.25,
      xbBonus: 18,
      slBonus: 0.12,
    },
  },
};

export const EMPTY_GRADE_PASSIVE: GradePassiveBonus = {
  dmMult: 1,
  rmMult: 1,
  crBonus: 0,
  cmBonus: 0,
  mmBonus: 0,
  piBonus: 0,
  killHeal: 0,
  bsMult: 1,
  xbBonus: 0,
  slBonus: 0,
};

export function isWeaponGrade(val: unknown): val is WeaponGrade {
  return val === '1G' || val === '2G' || val === '3G' || val === 'FG';
}

export function nextWeaponGrade(cur?: WeaponGrade | null): WeaponGrade | null {
  if (!cur) return '1G';
  if (cur === '1G') return '2G';
  if (cur === '2G') return '3G';
  if (cur === '3G') return 'FG';
  return null;
}

export function getGradePassives(grade?: WeaponGrade | null): GradePassiveBonus {
  if (!grade || !GRADE_META[grade]) return EMPTY_GRADE_PASSIVE;
  return GRADE_META[grade].passive;
}

export function getWeaponGradeKey(weaponIdOrIdx: number, customCid?: string | null): string {
  if (customCid && typeof customCid === 'string') return customCid;
  const clampedId = Math.max(1, Math.min(132, Math.floor(weaponIdOrIdx)));
  return `g:${clampedId}`;
}

export function getGunGradeKey(g: Pick<GunDef, 'id' | 'cid'>): string {
  if (g.cid) return g.cid;
  return `g:${Math.max(1, Math.min(132, g.id || 1))}`;
}

/**
 * Geometric coin cost scaling (x4 per grade step: 일반→1G→2G→3G→FG).
 */
export function getForgeUpgradeCost(weaponKey: string, targetGrade: WeaponGrade): number {
  const sIdx = GRADE_ORDER.indexOf(targetGrade);
  if (sIdx < 0) return 0;
  let step0 = 250;
  if (weaponKey.startsWith('cg_')) {
    step0 = 450;
  } else if (weaponKey.startsWith('g:')) {
    const idNum = Number(weaponKey.slice(2)) || 1;
    step0 = 250 + Math.floor((Math.max(1, Math.min(132, idNum)) - 1) / 30) * 50;
  }
  return step0 * Math.pow(4, sIdx);
}

// ===== Weapon Grade Skin Color Mapping (2D Hex + 3D Vec3 + FG Flowing Wave) =====

export type GradeShadeTier = 'dark' | 'mid' | 'light' | 'lens';

export function getPartShadeTier(key: PartColorKey | string): GradeShadeTier {
  if (key === 'w') return 'lens';
  if (key === 'k' || key === 'd' || key === 'o') return 'dark';
  if (key === 's' || key === 'g' || key === 'p') return 'light';
  return 'mid'; // m, f, b, t, r, a
}

const GRADE_HEX_PALETTE: Record<WeaponGrade, Record<GradeShadeTier, string>> = {
  '1G': { dark: '#5d6675', mid: '#b2becd', light: '#eef3f8', lens: '#dff4ff' },
  '2G': { dark: '#6e4b0e', mid: '#e3b228', light: '#fef08a', lens: '#dff4ff' },
  '3G': { dark: '#311259', mid: '#8b3dff', light: '#d8b4fe', lens: '#e9d5ff' },
  FG: { dark: '#260749', mid: '#7e22ce', light: '#e879f9', lens: '#f5d0fe' },
};

const GRADE_VEC3_PALETTE: Record<WeaponGrade, Record<GradeShadeTier, [number, number, number]>> = {
  '1G': { dark: [0.34, 0.38, 0.44], mid: [0.7, 0.75, 0.82], light: [0.93, 0.96, 0.99], lens: [0.46, 0.86, 1.0] },
  '2G': { dark: [0.4, 0.27, 0.06], mid: [0.88, 0.68, 0.16], light: [1.0, 0.92, 0.52], lens: [0.56, 0.9, 1.0] },
  '3G': { dark: [0.2, 0.08, 0.36], mid: [0.56, 0.22, 0.95], light: [0.85, 0.7, 0.99], lens: [0.84, 0.72, 1.0] },
  FG: { dark: [0.16, 0.04, 0.3], mid: [0.5, 0.14, 0.84], light: [0.9, 0.48, 0.98], lens: [0.94, 0.78, 1.0] },
};

export function resolveGradeColorHex(key: PartColorKey, baseHex: string, grade?: WeaponGrade | null): string {
  if (!grade) return baseHex;
  const pal = GRADE_HEX_PALETTE[grade];
  if (!pal) return baseHex;
  return pal[getPartShadeTier(key)];
}

export function resolveGradeColorVec3(
  key: PartColorKey | string,
  baseVec: [number, number, number],
  grade?: WeaponGrade | null
): [number, number, number] {
  if (!grade) return baseVec;
  const pal = GRADE_VEC3_PALETTE[grade];
  if (!pal) return baseVec;
  const c = pal[getPartShadeTier(key)];
  return [c[0], c[1], c[2]];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sampleFgWaveRgb(
  posX: number,
  posY: number,
  timeSec: number,
  shadeWeight = 1
): { rgb: [number, number, number]; crest: number } {
  const phase = posX * 0.21 + posY * 0.09 - timeSec * 4.4;
  const wave = 0.5 + 0.5 * Math.sin(phase);
  const crest = Math.pow(wave, 2.2);
  // Deep royal purple -> electric violet -> luminous lavender-magenta crest
  let r: number;
  let g: number;
  let b: number;
  if (crest < 0.52) {
    const u = crest / 0.52;
    r = lerp(0.24, 0.65, u);
    g = lerp(0.05, 0.16, u);
    b = lerp(0.45, 0.96, u);
  } else {
    const u = (crest - 0.52) / 0.48;
    r = lerp(0.65, 0.98, u);
    g = lerp(0.16, 0.72, u);
    b = lerp(0.96, 1.0, u);
  }
  const mod = 0.55 + 0.45 * Math.max(0.2, Math.min(1.25, shadeWeight));
  return {
    rgb: [Math.min(1, r * mod), Math.min(1, g * mod), Math.min(1, b * mod)],
    crest,
  };
}

export function sampleFgWaveHex(posX: number, posY: number, timeSec: number, shadeWeight = 1): string {
  const { rgb } = sampleFgWaveRgb(posX, posY, timeSec, shadeWeight);
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

// ===== Account XP & Military Rank System (계급 + 그림) =====

export type RankShape =
  | 'chevron'
  | 'bar1'
  | 'bar2'
  | 'bar3'
  | 'bar4'
  | 'wing1'
  | 'wing2'
  | 'wing3'
  | 'dia1'
  | 'dia3'
  | 'star2'
  | 'crown';

export interface RankDef {
  idx: number;
  name: string;
  minXp: number;
  color: string;
  bgColor: string;
  shape: RankShape;
}

export const RANKS: readonly RankDef[] = [
  { idx: 0, name: '훈련병', minXp: 0, color: '#94a3b8', bgColor: '#1e293b', shape: 'chevron' },
  { idx: 1, name: '이병', minXp: 80, color: '#cbd5e1', bgColor: '#273244', shape: 'bar1' },
  { idx: 2, name: '일병', minXp: 220, color: '#7dd3fc', bgColor: '#172e44', shape: 'bar2' },
  { idx: 3, name: '상병', minXp: 440, color: '#38bdf8', bgColor: '#10344d', shape: 'bar3' },
  { idx: 4, name: '병장', minXp: 760, color: '#34d399', bgColor: '#0e372b', shape: 'bar4' },
  { idx: 5, name: '하사', minXp: 1200, color: '#a3e635', bgColor: '#243610', shape: 'wing1' },
  { idx: 6, name: '중사', minXp: 1800, color: '#facc15', bgColor: '#3d3008', shape: 'wing2' },
  { idx: 7, name: '상사', minXp: 2600, color: '#fb923c', bgColor: '#422209', shape: 'wing3' },
  { idx: 8, name: '소위', minXp: 3600, color: '#f472b6', bgColor: '#42142b', shape: 'dia1' },
  { idx: 9, name: '대위', minXp: 5000, color: '#c084fc', bgColor: '#2e1065', shape: 'dia3' },
  { idx: 10, name: '장군', minXp: 6800, color: '#fbbf24', bgColor: '#452b05', shape: 'star2' },
  { idx: 11, name: '원수', minXp: 9200, color: '#f0abfc', bgColor: '#4a044e', shape: 'crown' },
];

export function getRankForXp(xpRaw: number): {
  rank: RankDef;
  nextRank: RankDef | null;
  xp: number;
  progressPct: number;
} {
  const xp = Math.max(0, Math.floor(Number.isFinite(xpRaw) ? xpRaw : 0));
  let rank = RANKS[0];
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (xp >= RANKS[i].minXp) {
      rank = RANKS[i];
      break;
    }
  }
  const nextRank = RANKS[rank.idx + 1] || null;
  let progressPct = 100;
  if (nextRank) {
    const span = Math.max(1, nextRank.minXp - rank.minXp);
    progressPct = Math.max(0, Math.min(100, Math.round(((xp - rank.minXp) / span) * 100)));
  }
  return { rank, nextRank, xp, progressPct };
}

function drawPolygonStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 5
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  ctx.fill();
}

export function drawRankEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rankIdx: number
): void {
  const rank = RANKS[Math.max(0, Math.min(RANKS.length - 1, Math.floor(rankIdx)))];
  const r = size * 0.5;

  ctx.save();
  // Shield / badge backdrop
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.88, cy - r * 0.85);
  ctx.lineTo(cx + r * 0.88, cy - r * 0.85);
  ctx.lineTo(cx + r * 0.88, cy + r * 0.22);
  ctx.lineTo(cx, cy + r * 0.96);
  ctx.lineTo(cx - r * 0.88, cy + r * 0.22);
  ctx.closePath();
  ctx.fillStyle = rank.bgColor;
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, size * 0.085);
  ctx.strokeStyle = rank.color;
  ctx.stroke();

  ctx.fillStyle = rank.color;
  ctx.strokeStyle = rank.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawBarSet = (count: number, startY: number, stepY: number, barW: number, barH: number) => {
    for (let i = 0; i < count; i++) {
      const yy = startY + i * stepY;
      ctx.fillRect(cx - barW * 0.5, yy - barH * 0.5, barW, barH);
    }
  };

  const drawVChevron = (yMid: number, w: number, h: number, thick: number) => {
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(cx - w, yMid - h);
    ctx.lineTo(cx, yMid + h * 0.65);
    ctx.lineTo(cx + w, yMid - h);
    ctx.stroke();
  };

  switch (rank.shape) {
    case 'chevron': {
      drawVChevron(cy - r * 0.05, r * 0.45, r * 0.28, Math.max(1.8, size * 0.12));
      break;
    }
    case 'bar1':
      drawBarSet(1, cy, 0, r * 0.95, Math.max(2, size * 0.14));
      break;
    case 'bar2':
      drawBarSet(2, cy - r * 0.17, r * 0.34, r * 0.95, Math.max(1.8, size * 0.12));
      break;
    case 'bar3':
      drawBarSet(3, cy - r * 0.28, r * 0.28, r * 0.95, Math.max(1.6, size * 0.1));
      break;
    case 'bar4':
      drawBarSet(4, cy - r * 0.36, r * 0.24, r * 0.95, Math.max(1.4, size * 0.09));
      break;
    case 'wing1':
      drawVChevron(cy - r * 0.18, r * 0.48, r * 0.24, Math.max(1.7, size * 0.11));
      drawBarSet(1, cy + r * 0.26, 0, r * 0.9, Math.max(1.7, size * 0.11));
      break;
    case 'wing2':
      drawVChevron(cy - r * 0.26, r * 0.48, r * 0.2, Math.max(1.6, size * 0.1));
      drawBarSet(2, cy + r * 0.12, r * 0.25, r * 0.9, Math.max(1.5, size * 0.09));
      break;
    case 'wing3':
      drawVChevron(cy - r * 0.34, r * 0.48, r * 0.18, Math.max(1.5, size * 0.095));
      drawBarSet(3, cy + r * 0.04, r * 0.22, r * 0.9, Math.max(1.4, size * 0.085));
      break;
    case 'dia1':
      drawDiamond(ctx, cx, cy, r * 0.44, r * 0.48);
      break;
    case 'dia3':
      drawDiamond(ctx, cx, cy - r * 0.36, r * 0.25, r * 0.26);
      drawDiamond(ctx, cx - r * 0.34, cy + r * 0.18, r * 0.24, r * 0.25);
      drawDiamond(ctx, cx + r * 0.34, cy + r * 0.18, r * 0.24, r * 0.25);
      break;
    case 'star2':
      drawPolygonStar(ctx, cx - r * 0.33, cy + r * 0.08, r * 0.32, r * 0.14);
      drawPolygonStar(ctx, cx + r * 0.33, cy + r * 0.08, r * 0.32, r * 0.14);
      drawPolygonStar(ctx, cx, cy - r * 0.34, r * 0.28, r * 0.12);
      break;
    case 'crown': {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.56, cy + r * 0.32);
      ctx.lineTo(cx - r * 0.62, cy - r * 0.28);
      ctx.lineTo(cx - r * 0.24, cy + r * 0.02);
      ctx.lineTo(cx, cy - r * 0.48);
      ctx.lineTo(cx + r * 0.24, cy + r * 0.02);
      ctx.lineTo(cx + r * 0.62, cy - r * 0.28);
      ctx.lineTo(cx + r * 0.56, cy + r * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff5fe';
      drawDiamond(ctx, cx, cy + r * 0.08, r * 0.16, r * 0.16);
      break;
    }
  }

  ctx.restore();
}

const rankIconCache = new Map<number, string>();

export function getRankIconUrl(rankIdx: number): string {
  const clamped = Math.max(0, Math.min(RANKS.length - 1, Math.floor(rankIdx)));
  const cached = rankIconCache.get(clamped);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = 40;
  c.height = 40;
  const ctx = c.getContext('2d');
  if (ctx) {
    drawRankEmblem(ctx, 20, 20, 34, clamped);
    const url = c.toDataURL();
    rankIconCache.set(clamped, url);
    return url;
  }
  return '';
}

export function drawRankTaggedNick(
  ctx: CanvasRenderingContext2D,
  nick: string,
  accountXp: number,
  x: number,
  y: number,
  opts?: {
    align?: 'center' | 'left';
    fontSize?: number;
    nickColor?: string;
    emblemSize?: number;
  }
): { totalWidth: number } {
  const { rank } = getRankForXp(accountXp);
  const fontSize = opts?.fontSize ?? 11;
  const emblemSize = opts?.emblemSize ?? Math.max(12, Math.round(fontSize * 1.25));
  const align = opts?.align ?? 'center';
  const nickColor = opts?.nickColor ?? '#ffffff';
  const rankTag = `[${rank.name}]`;

  ctx.save();
  ctx.font = `700 ${fontSize}px sans-serif`;
  const tagW = ctx.measureText(rankTag).width;
  const nickW = ctx.measureText(nick).width;
  const gap1 = 4;
  const gap2 = 4;
  const totalWidth = emblemSize + gap1 + tagW + gap2 + nickW;

  const startX = align === 'center' ? x - totalWidth * 0.5 : x;
  drawRankEmblem(ctx, startX + emblemSize * 0.5, y, emblemSize, rank.idx);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.82)';

  const tagX = startX + emblemSize + gap1;
  ctx.strokeText(rankTag, tagX, y + 0.5);
  ctx.fillStyle = rank.color;
  ctx.fillText(rankTag, tagX, y + 0.5);

  const nickX = tagX + tagW + gap2;
  ctx.strokeText(nick, nickX, y + 0.5);
  ctx.fillStyle = nickColor;
  ctx.fillText(nick, nickX, y + 0.5);

  ctx.restore();
  return { totalWidth };
}

// ===== Daily Missions (일일 미션, KST Reset) =====

export type DailyMissionType =
  | 'enemy_kill'
  | 'boss_kill'
  | 'orb_collect'
  | 'crit_hit'
  | 'gun_evolve'
  | 'play_match'
  | 'forge_upgrade';

export interface DailyMissionDef {
  id: string;
  type: DailyMissionType;
  title: string;
  desc: string;
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface DailyMissionState {
  dateKey: string;
  progress: Record<string, number>;
  claimed: string[];
}

export function getKstDateKey(nowMs = Date.now()): string {
  const kst = new Date(nowMs + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const DAILY_MISSION_POOL: readonly Omit<DailyMissionDef, 'id'>[][] = [
  [
    { type: 'enemy_kill', title: '적 소탕 작전', desc: '전투에서 적 60마리 처치', target: 60, rewardCoins: 100, rewardXp: 55 },
    { type: 'enemy_kill', title: '전장 청소부', desc: '전투에서 적 120마리 처치', target: 120, rewardCoins: 180, rewardXp: 90 },
  ],
  [
    { type: 'orb_collect', title: '에너지 수집가', desc: '경험치 구슬 45개 획득', target: 45, rewardCoins: 90, rewardXp: 50 },
    { type: 'crit_hit', title: '정밀 사격수', desc: '치명타 40회 적중', target: 40, rewardCoins: 120, rewardXp: 65 },
  ],
  [
    { type: 'gun_evolve', title: '화기 진화 전문가', desc: '전투 중 총기 진화 6회 달성', target: 6, rewardCoins: 130, rewardXp: 70 },
    { type: 'boss_kill', title: '보스 헌터', desc: '보스 1회 이상 처치', target: 1, rewardCoins: 220, rewardXp: 110 },
  ],
  [
    { type: 'play_match', title: '실전 투입', desc: '전투(솔로/협동/PvP) 1판 이상 완료', target: 1, rewardCoins: 110, rewardXp: 60 },
    { type: 'forge_upgrade', title: '대장간의 불꽃', desc: '대장간에서 무기 등급 강화 1회', target: 1, rewardCoins: 260, rewardXp: 130 },
  ],
];

function dateHash(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyMissionsForDate(dateKey: string): DailyMissionDef[] {
  const h = dateHash(dateKey);
  return DAILY_MISSION_POOL.map((slot, idx) => {
    const pickIdx = ((h >>> (idx * 3)) % slot.length + slot.length) % slot.length;
    const pick = slot[pickIdx] || slot[0];
    return {
      ...pick,
      id: `dm_${idx}_${pick.type}`,
    };
  });
}

export function normalizeDailyMissionState(raw: unknown, nowMs = Date.now()): DailyMissionState {
  const today = getKstDateKey(nowMs);
  const defs = getDailyMissionsForDate(today);
  const validIds = new Set(defs.map((d) => d.id));
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<DailyMissionState>;

  if (d.dateKey !== today) {
    return { dateKey: today, progress: {}, claimed: [] };
  }

  const progress: Record<string, number> = {};
  if (d.progress && typeof d.progress === 'object') {
    for (const def of defs) {
      const val = (d.progress as Record<string, unknown>)[def.id];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        progress[def.id] = Math.min(def.target * 2, Math.floor(val));
      }
    }
  }

  const claimed: string[] = [];
  if (Array.isArray(d.claimed)) {
    for (const id of d.claimed) {
      if (typeof id === 'string' && validIds.has(id) && !claimed.includes(id)) {
        claimed.push(id);
      }
    }
  }

  return { dateKey: today, progress, claimed };
}
