export type GrenadeFxStyle = 'normal' | 'shockwave' | 'redwave';

export interface GrenadeDef {
  id: string;
  n: string;
  ty: string;
  desc: string;
  p: number; // coin price in shop
  dmg: number; // center damage (distance falloff applies)
  radius: number; // blast / shockwave radius
  count: number; // granted per spawn / respawn
  speed: number; // throw speed
  bodyColor: string; // main body hex
  bandColor: string; // glowing band / wave hex
  fx: GrenadeFxStyle;
  knock: number; // knockback power
  throwCd: number; // seconds between throws
  tier: number;
}

export const GRENADE_WEAPONS: GrenadeDef[] = [
  {
    id: 'rgn',
    n: 'RGN 수류탄',
    ty: '충격식 파편 수류탄',
    desc: '던져 닿는 즉시 폭발하는 기본 RGN 수류탄. 중심 피해 60,000 (거리에 따라 감소).',
    p: 0,
    dmg: 60000,
    radius: 225,
    count: 1,
    speed: 690,
    bodyColor: '#556b2f',
    bandColor: '#facc15',
    fx: 'normal',
    knock: 340,
    throwCd: 0.45,
    tier: 1,
  },
  {
    id: 'rgn_mk2',
    n: 'RGN Mk.II 고폭탄',
    ty: '강화 충격 고폭 수류탄',
    desc: '작약을 증량한 강화 RGN 수류탄. 중심 피해 75,000, 폭발 반경 확대.',
    p: 250,
    dmg: 75000,
    radius: 280,
    count: 1,
    speed: 730,
    bodyColor: '#44403c',
    bandColor: '#f59e0b',
    fx: 'normal',
    knock: 400,
    throwCd: 0.42,
    tier: 2,
  },
  {
    id: 'shockwave_rgn',
    n: 'Shockwave RGN',
    ty: '파란색 구형 충격파 수류탄',
    desc: '터지면 거대한 파란색 구(공 모형 도형)형 충격파가 사방으로 퍼집니다. 중심 피해 90,000.',
    p: 600,
    dmg: 90000,
    radius: 355,
    count: 2,
    speed: 760,
    bodyColor: '#1e3a5f',
    bandColor: '#38bdf8',
    fx: 'shockwave',
    knock: 520,
    throwCd: 0.38,
    tier: 3,
  },
  {
    id: 'redwave_rgn',
    n: 'Redwave RGN',
    ty: '빨간색 광역 구형 충격파 수류탄',
    desc: 'Shockwave의 최종 진화형. 훨씬 넓고 강렬한 빨간색 구(공 모형 도형)형 충격파를 일으킵니다. 중심 피해 120,000.',
    p: 1200,
    dmg: 120000,
    radius: 475,
    count: 2,
    speed: 800,
    bodyColor: '#5c1414',
    bandColor: '#ef4444',
    fx: 'redwave',
    knock: 660,
    throwCd: 0.35,
    tier: 4,
  },
  {
    id: 'plasma_rgn',
    n: 'Plasma RGN',
    ty: '초고온 플라즈마 충격 수류탄',
    desc: '초고온 플라즈마 에너지를 방출하는 강력한 RGN 수류탄. 중심 피해 140,000, 반경 500.',
    p: 2200,
    dmg: 140000,
    radius: 500,
    count: 2,
    speed: 820,
    bodyColor: '#0f5132',
    bandColor: '#22c55e',
    fx: 'shockwave',
    knock: 720,
    throwCd: 0.32,
    tier: 5,
  },
  {
    id: 'cryo_rgn',
    n: 'Cryo RGN',
    ty: '급속 빙결 냉동 수류탄',
    desc: '주변을 얼어붙게 만드는 극저온 충격파 수류탄. 중심 피해 110,000 및 광역 슬로우 효과.',
    p: 3000,
    dmg: 110000,
    radius: 450,
    count: 3,
    speed: 840,
    bodyColor: '#0c4a6e',
    bandColor: '#38bdf8',
    fx: 'shockwave',
    knock: 580,
    throwCd: 0.30,
    tier: 6,
  },
  {
    id: 'nuclear_rgn',
    n: 'Nuclear RGN',
    ty: '궁극의 핵융합 광역 수류탄',
    desc: '건 에볼루션 최강의 파괴력을 지닌 핵융합 RGN. 거대한 황금빛 충격파와 함께 중심 피해 220,000.',
    p: 6000,
    dmg: 220000,
    radius: 600,
    count: 3,
    speed: 880,
    bodyColor: '#78350f',
    bandColor: '#fbbf24',
    fx: 'redwave',
    knock: 950,
    throwCd: 0.28,
    tier: 7,
  },
];

export const VALID_GRENADE_IDS = new Set(GRENADE_WEAPONS.map((g) => g.id));

export function getGrenadeById(id?: string | null): GrenadeDef {
  if (id) {
    const found = GRENADE_WEAPONS.find((g) => g.id === id);
    if (found) return found;
  }
  return GRENADE_WEAPONS[0];
}

/**
 * Compute distance-falloff damage for an RGN grenade blast.
 * Full damage (100%) at epicenter, falling smoothly down to 15% at max radius.
 */
export function calcGrenadeDamage(baseDmg: number, dist: number, radius: number): number {
  const safeR = Math.max(1, radius);
  if (dist > safeR) return 0;
  const falloff = Math.max(0.15, 1 - (Math.max(0, dist) / safeR) * 0.85);
  return Math.max(1, Math.round(baseDmg * falloff));
}

export interface LauncherGrenadeSpec {
  id: string;
  n: string;
  fx: GrenadeFxStyle;
  dmg: number; // Much weaker gun-launcher damage compared to shop hand-thrown grenades
  blast: number; // Scaled blast radius for gun-launched rounds
  knock: number;
  hitSlow: number;
  color: string;
  trail: 'smoke' | 'glow' | 'flame' | 'ice';
}

const LAUNCHER_GRENADE_TABLE: Record<string, Omit<LauncherGrenadeSpec, 'id' | 'n' | 'fx' | 'color'>> = {
  rgn: { dmg: 45, blast: 105, knock: 180, hitSlow: 0, trail: 'smoke' },
  rgn_mk2: { dmg: 58, blast: 120, knock: 210, hitSlow: 0, trail: 'flame' },
  shockwave_rgn: { dmg: 72, blast: 145, knock: 260, hitSlow: 0, trail: 'glow' },
  redwave_rgn: { dmg: 95, blast: 175, knock: 310, hitSlow: 0, trail: 'flame' },
  plasma_rgn: { dmg: 115, blast: 185, knock: 340, hitSlow: 0, trail: 'glow' },
  cryo_rgn: { dmg: 82, blast: 165, knock: 270, hitSlow: 0.55, trail: 'ice' },
  nuclear_rgn: { dmg: 160, blast: 220, knock: 420, hitSlow: 0, trail: 'flame' },
};

export function getLauncherGrenadeSpec(id?: string | null): LauncherGrenadeSpec {
  const gr = getGrenadeById(id);
  const t = LAUNCHER_GRENADE_TABLE[gr.id] || LAUNCHER_GRENADE_TABLE.rgn;
  return {
    id: gr.id,
    n: gr.n,
    fx: gr.fx,
    color: gr.bandColor,
    ...t,
  };
}

