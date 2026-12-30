import type { GunPart, MeleeDef, PartColorKey } from './types.ts';
import { resolveWeaponColorHex, type WeaponSkinId } from './weaponSkins.ts';

const MC: Record<PartColorKey, string> = {
  d: '#353a45',
  k: '#181a20',
  m: '#8d96a3',
  s: '#cfd6df',
  w: '#dff5ff',
  r: '#c83e2b',
  f: '#8a5832',
  b: '#a64d24',
  t: '#b59873',
  o: '#535e40',
  g: '#c7a246',
  p: '#ece8dc',
  a: '#ffd166',
};

const bx = (x: number, y: number, w: number, h: number): number[] => [x, y, x + w, y, x + w, y + h, x, y + h];

export const MELEE_WEAPONS: MeleeDef[] = [
  {
    id: 'm9',
    n: 'M9 전투 단검',
    ty: '택티컬 바요넷',
    desc: '톱날 척추와 딥 풀러가 새겨진 미군 제식 총검. 빠른 연속 베기와 출혈.',
    p: 0,
    dmg: 40,
    range: 62,
    arc: 0.95,
    cd: 0.34,
    knock: 48,
    bleed: 6,
    crit: 0.18,
    c: '#6e7b58',
    z: 1.0,
    parts: [
      ['k', bx(-2, -1.7, 3.2, 3.4), 'cyl'], // pommel cap
      ['o', bx(1, -1.9, 10.5, 3.8), 'cyl'], // ribbed polymer handle
      ['k', bx(3, -2.05, 1.4, 4.1)],
      ['k', bx(6, -2.05, 1.4, 4.1)],
      ['k', bx(9, -2.05, 1.4, 4.1)],
      ['d', bx(11.5, -4.8, 2.4, 9.6)], // steel crossguard with muzzle ring
      ['d', bx(11.5, -5.8, 2.4, 1.6)],
      // Main dark parkerized blade spine + beveled silver cutting edge
      ['d', [13.9, -2.7, 33, -2.7, 36.5, -1.3, 41, 0, 33, 0.2, 13.9, 0.2]],
      ['s', [13.9, 0.2, 33, 0.2, 41, 0, 35.5, 2.5, 13.9, 2.6]],
      // Fuller groove
      ['k', bx(16, -1.3, 13, 0.9)],
    ],
  },
  {
    id: 'karambit',
    n: '전술 카람빗',
    ty: '커브드 나이프',
    desc: '핑거 링과 갈고리형 티타늄 날로 치명타를 노리는 근접 특화 나이프.',
    p: 350,
    dmg: 46,
    range: 58,
    arc: 1.05,
    cd: 0.28,
    knock: 36,
    bleed: 12,
    crit: 0.28,
    c: '#38bdf8',
    z: 1.0,
    parts: [
      // Finger ring pommel
      ['d', [-4.5, -2.6, 0.5, -2.6, 0.5, 2.6, -4.5, 2.6]],
      ['k', [-3.1, -1.3, -0.8, -1.3, -0.8, 1.3, -3.1, 1.3]],
      // Contoured G10 handle
      ['k', [0.5, -2.1, 10.5, -2.4, 11.5, 1.6, 0.5, 2.0]],
      ['a', [2.5, -1.2, 8.8, -1.4, 9.2, 0.6, 2.5, 0.8]],
      // Steel bolster
      ['m', bx(10.8, -2.6, 2.4, 4.6)],
      // Curved hawkbill titanium blade + honed inner edge
      ['d', [13.2, -2.4, 21.5, -2.0, 29.0, 0.6, 35.0, 5.2, 29.5, 3.0, 22.0, 0.7, 13.2, 0.5]],
      ['s', [13.2, 0.5, 22.0, 0.7, 29.5, 3.0, 35.0, 5.2, 27.5, 3.6, 19.5, 1.9, 13.2, 1.8]],
    ],
  },
  {
    id: 'balisong',
    n: '발리송 (버터플라이)',
    ty: '트릭 발리송 나이프',
    desc: '이중 채널 티타늄 핸들을 회전시켜 전개하는 발리송. 초고속 연속 베기와 치명타·출혈에 특화 (R: 스핀 트릭).',
    p: 450,
    dmg: 52,
    range: 64,
    arc: 1.12,
    cd: 0.24,
    knock: 34,
    bleed: 14,
    crit: 0.34,
    c: '#2dd4bf',
    z: 1.0,
    parts: [
      // Safe upper titanium channel handle + skeleton cutouts
      ['m', bx(-2.0, -3.0, 15.6, 2.0)],
      ['k', bx(0.5, -2.5, 2.2, 1.0)],
      ['k', bx(4.2, -2.5, 2.2, 1.0)],
      ['k', bx(7.9, -2.5, 2.2, 1.0)],
      // Bite lower dark titanium handle + teal accent inlay + brass T-latch
      ['d', bx(-2.0, 1.0, 15.6, 2.0)],
      ['a', bx(0.2, 1.45, 9.8, 0.9)],
      ['k', bx(1.5, 1.5, 1.8, 0.9)],
      ['k', bx(5.0, 1.5, 1.8, 0.9)],
      ['k', bx(8.5, 1.5, 1.8, 0.9)],
      ['g', bx(-4.2, 0.9, 2.4, 1.6)],
      // Twin pivot pins & tang block
      ['s', bx(12.2, -2.7, 2.2, 1.6)],
      ['s', bx(12.2, 1.1, 2.2, 1.6)],
      ['m', bx(12.4, -1.35, 3.2, 2.7)],
      // Sleek tanto balisong blade + fuller + honed silver edge
      ['d', [15.4, -1.5, 29.8, -1.5, 36.8, -0.35, 29.0, 0.15, 15.4, 0.15]],
      ['k', bx(17.5, -0.85, 9.5, 0.65)],
      ['s', [15.4, 0.15, 29.0, 0.15, 36.8, -0.35, 31.2, 1.65, 15.4, 1.65]],
    ],
  },
  {
    id: 'tomahawk',
    n: '전술 토마호크',
    ty: '컴뱃 액스',
    desc: '후방 스파이크와 경량 폴리머 자루를 결합한 전술 도끼. 강한 넉백.',
    p: 550,
    dmg: 60,
    range: 72,
    arc: 1.05,
    cd: 0.44,
    knock: 95,
    bleed: 8,
    crit: 0.16,
    c: '#94a3b8',
    z: 1.05,
    parts: [
      ['k', bx(-2, -1.6, 29, 3.2)], // reinforced nylon haft
      ['t', bx(0, -1.8, 9, 3.6)], // textured grip wrap
      ['m', bx(20.5, -2.3, 6.2, 4.6)], // bolted head collar
      // Rear armor-piercing spike
      ['d', [21.5, -2.3, 25.0, -2.3, 23.8, -9.8, 21.2, -9.8]],
      // Main bearded axe head + bright ground bevel
      ['d', [19.5, 2.0, 27.5, 2.0, 29.5, 11.2, 17.5, 10.6]],
      ['s', [17.5, 9.6, 29.5, 10.2, 30.2, 13.2, 16.5, 12.2]],
      ['m', [22.2, 3.6, 25.2, 3.6, 25.2, 5.4, 22.2, 5.4]], // lightning cutout accent
    ],
  },
  {
    id: 'machete',
    n: '쿠크리 마체테',
    ty: '정글 도검',
    desc: '전방으로 꺾인 묵직한 블레이드가 깊게 파고드는 정글용 쿠크리.',
    p: 750,
    dmg: 66,
    range: 78,
    arc: 1.15,
    cd: 0.4,
    knock: 68,
    bleed: 15,
    crit: 0.15,
    c: '#b59873',
    z: 1.05,
    parts: [
      ['g', bx(-2, -2.0, 2.5, 4.0)], // brass pommel cap
      ['f', [0.5, -1.9, 11.5, -1.8, 11.5, 1.9, 0.5, 2.0]], // walnut grip
      ['g', bx(3.5, -0.5, 1.4, 1.0)], // brass pins
      ['g', bx(8.0, -0.5, 1.4, 1.0)],
      ['m', bx(11.5, -2.4, 2.2, 4.8)], // brass/steel bolster
      // Forward-angled kukri dark spine & wide silver edge
      ['d', [13.7, -2.2, 26.0, -3.5, 39.0, -1.2, 45.5, 2.2, 35.5, 1.4, 23.0, 0.2, 13.7, 0.4]],
      ['s', [13.7, 0.4, 23.0, 0.2, 35.5, 1.4, 45.5, 2.2, 37.5, 5.6, 24.5, 3.2, 13.7, 2.2]],
    ],
  },
  {
    id: 'crowbar',
    n: '강화 크로우바',
    ty: '중량 공구',
    desc: '경화 강철 6각 바의 압도적인 충격량으로 적을 멀리 날려버림.',
    p: 950,
    dmg: 74,
    range: 76,
    arc: 1.02,
    cd: 0.46,
    knock: 150,
    bleed: 0,
    crit: 0.14,
    c: '#ef4444',
    z: 1.05,
    parts: [
      // Chisel pry tail
      ['s', [-4.5, 0.8, 2.5, -1.4, 3.5, 1.4, -4.0, 2.4]],
      // Red powder-coated octagonal shaft
      ['r', bx(2.5, -1.55, 28.5, 3.1)],
      ['k', bx(6.0, -1.75, 9.0, 3.5)], // rubber grip tape
      // Curved polished steel gooseneck claw
      ['r', [31.0, -1.55, 36.5, -1.1, 40.5, 2.4, 39.2, 5.0, 34.5, 1.8, 31.0, 1.55]],
      ['s', [38.2, 3.6, 40.5, 2.4, 42.2, 6.8, 36.2, 8.2, 38.0, 5.2]],
    ],
  },
  {
    id: 'fireaxe',
    n: '소방용 도끼',
    ty: '헤비 액스',
    desc: '묵직한 붉은 단조 도끼날과 후방 곡괭이로 일격에 전열을 붕괴.',
    p: 1200,
    dmg: 90,
    range: 88,
    arc: 1.15,
    cd: 0.56,
    knock: 135,
    bleed: 10,
    crit: 0.16,
    c: '#dc2626',
    z: 1.1,
    parts: [
      ['k', bx(-2, -1.8, 9, 3.6)], // rubberized grip end
      ['a', bx(7, -1.65, 24, 3.3)], // high-vis fiberglass shaft
      ['b', bx(31, -1.8, 4.5, 3.6)],
      // Rear pick spike
      ['r', [29.5, -1.8, 34.0, -1.8, 32.5, -11.5, 30.2, -10.8]],
      // Crimson forged axe head + honed silver bit
      ['r', [27.0, 1.8, 35.5, 1.8, 38.0, 11.8, 25.0, 11.0]],
      ['s', [25.0, 10.6, 38.0, 11.4, 38.8, 14.6, 24.2, 13.4]],
    ],
  },
  {
    id: 'wakizashi',
    n: '와키자시',
    ty: '중형 일본도',
    desc: '날렵한 곡선 도신과 청동 쓰바로 빠른 연격과 깊은 출혈을 유발.',
    p: 1500,
    dmg: 80,
    range: 90,
    arc: 1.25,
    cd: 0.36,
    knock: 60,
    bleed: 18,
    crit: 0.25,
    c: '#eab308',
    z: 1.05,
    parts: [
      ['g', bx(-2, -1.75, 2.2, 3.5)], // kashira pommel
      ['k', bx(0.2, -1.7, 11.5, 3.4)], // wrapped tsuka
      ['r', bx(2.2, -0.7, 1.5, 1.4)], // diamond ito wrap
      ['r', bx(5.2, -0.7, 1.5, 1.4)],
      ['r', bx(8.2, -0.7, 1.5, 1.4)],
      ['g', bx(11.7, -4.2, 1.6, 8.4)], // brass tsuba
      ['g', bx(13.3, -1.65, 2.0, 3.3)], // habaki collar
      // Gently curved blade spine + bright edge + kisaki tip
      ['m', [15.3, -1.5, 34.0, -2.0, 47.0, -2.8, 44.0, -0.8, 33.0, -0.2, 15.3, 0.2]],
      ['s', [15.3, 0.2, 33.0, -0.2, 44.0, -0.8, 47.0, -2.8, 45.2, 0.5, 33.5, 1.4, 15.3, 1.6]],
    ],
  },
  {
    id: 'longsword',
    n: '중세 롱소드',
    ty: '양손 장검',
    desc: '넓은 십자 코등이와 양날 풀러 도신으로 광범위 적을 베어내는 기사검.',
    p: 1900,
    dmg: 105,
    range: 104,
    arc: 1.32,
    cd: 0.5,
    knock: 105,
    bleed: 12,
    crit: 0.2,
    c: '#cbd5e1',
    z: 1.1,
    parts: [
      // Scent-stopper steel pommel
      ['m', [-4.5, -2.4, 0, -1.8, 0, 1.8, -4.5, 2.4]],
      ['f', bx(0, -1.55, 13.5, 3.1)], // leather-wrapped grip
      ['g', bx(6.0, -1.7, 1.6, 3.4)], // center waist ring
      // Wide steel crossguard
      ['m', bx(13.5, -7.2, 2.5, 14.4)],
      ['s', bx(13.2, -7.8, 3.0, 1.8)],
      ['s', bx(13.2, 6.0, 3.0, 1.8)],
      // Double-edged long blade + central ridge/fuller
      ['s', [16.0, -2.3, 50.0, -1.5, 57.5, 0, 50.0, 1.5, 16.0, 2.3]],
      ['d', bx(16.0, -0.65, 28.0, 1.3)],
    ],
  },
  {
    id: 'katana',
    n: '타치 카타나',
    ty: '명검 장검',
    desc: '아름다운 파문(하몬)이 깃든 장검. 넓은 호를 그리며 치명적 출혈을 가함.',
    p: 2400,
    dmg: 116,
    range: 114,
    arc: 1.42,
    cd: 0.42,
    knock: 82,
    bleed: 24,
    crit: 0.28,
    c: '#f43f5e',
    z: 1.12,
    parts: [
      ['g', bx(-2.5, -1.7, 2.5, 3.4)], // gold kashira
      ['k', bx(0, -1.65, 13.5, 3.3)], // black tsuka
      ['r', bx(2.0, -0.75, 1.6, 1.5)], // crimson silk ito diamonds
      ['r', bx(5.2, -0.75, 1.6, 1.5)],
      ['r', bx(8.4, -0.75, 1.6, 1.5)],
      ['r', bx(11.3, -0.75, 1.4, 1.5)],
      ['g', bx(13.5, -4.8, 1.8, 9.6)], // engraved tsuba
      ['g', bx(15.3, -1.6, 2.2, 3.2)], // habaki
      // Sweeping curved katana blade
      ['d', [17.5, -1.5, 36.0, -2.2, 54.0, -3.6, 61.5, -4.6, 58.0, -2.4, 36.0, -0.6, 17.5, 0.1]],
      ['s', [17.5, 0.1, 36.0, -0.6, 58.0, -2.4, 61.5, -4.6, 59.8, -0.8, 36.5, 1.1, 17.5, 1.6]],
    ],
  },
  {
    id: 'zweihander',
    n: '플람베르주 대검',
    ty: '초대형 대검',
    desc: '파링 러그와 황금 코등이를 갖춘 압도적 길이의 전설적 양손 대검.',
    p: 3200,
    dmg: 152,
    range: 128,
    arc: 1.55,
    cd: 0.62,
    knock: 170,
    bleed: 18,
    crit: 0.24,
    c: '#fbbf24',
    z: 1.15,
    parts: [
      ['g', [-5.5, -2.6, 0, -1.8, 0, 1.8, -5.5, 2.6]], // heavy brass pommel
      ['b', bx(0, -1.7, 15.0, 3.4)], // crimson leather grip
      ['g', bx(15.0, -9.2, 3.0, 18.4)], // ornate golden crossguard
      ['g', bx(14.5, -10.0, 3.8, 2.2)],
      ['g', bx(14.5, 7.8, 3.8, 2.2)],
      // Ricasso + parrying lugs
      ['d', bx(18.0, -2.5, 7.0, 5.0)],
      ['m', bx(24.5, -4.8, 2.0, 9.6)],
      // Massive greatsword double-beveled blade + dark fuller
      ['s', [26.5, -2.9, 58.0, -2.1, 68.5, 0, 58.0, 2.1, 26.5, 2.9]],
      ['d', bx(26.5, -0.85, 31.0, 1.7)],
    ],
  },
];

export interface BalisongPose {
  safeAng: number;
  biteAng: number;
  bladeAng: number;
  spinZ: number;
  wholeRoll: number;
  wholePitch: number;
  wholeYaw: number;
  offX: number;
  offY: number;
  offZ: number;
  handTilt: number;
  handDetach?: number;
  handOpen?: number;
}

export const BALISONG_PIVOT_X = 14.0;
export const BALISONG_SAFE_PIN_Y2D = -1.95;
export const BALISONG_BITE_PIN_Y2D = 1.95;

export const BALISONG_TRICK_NAMES: readonly string[] = [
  '플리핑 콤보',
  '플리핑 콤보',
  '플리핑 콤보',
  '플리핑 콤보',
  '그립 전환',
];

export function getBalisongTrickResultGrip(
  startGrip: 'normal' | 'reverse' = 'normal',
  trickKind = 0
): 'normal' | 'reverse' {
  if (trickKind === 4) return startGrip === 'reverse' ? 'normal' : 'reverse';
  return 'normal';
}

function getBalisongIdlePose(grip: 'normal' | 'reverse' = 'normal'): BalisongPose {
  if (grip === 'reverse') {
    return {
      safeAng: 0,
      biteAng: 0,
      bladeAng: 0,
      spinZ: Math.PI,
      wholeRoll: 0.34,
      wholePitch: 0.22,
      wholeYaw: -0.14,
      offX: 0.6,
      offY: 1.1,
      offZ: -0.4,
      handTilt: 0.25,
      handDetach: 0,
      handOpen: 0,
    };
  }
  return {
    safeAng: 0,
    biteAng: 0,
    bladeAng: 0,
    spinZ: 0,
    wholeRoll: 0,
    wholePitch: 0,
    wholeYaw: 0,
    offX: 0,
    offY: 0,
    offZ: 0,
    handTilt: 0,
    handDetach: 0,
    handOpen: 0,
  };
}

export const BALISONG_PARTS: {
  safeHandle: GunPart[];
  biteHandle: GunPart[];
  blade: GunPart[];
} = {
  safeHandle: [
    ['m', bx(-16.0, -1.0, 17.2, 2.0)],
    ['k', bx(-13.5, -0.45, 2.2, 0.9)],
    ['k', bx(-9.8, -0.45, 2.2, 0.9)],
    ['k', bx(-6.1, -0.45, 2.2, 0.9)],
    ['s', bx(-1.4, -0.85, 2.0, 1.7)],
  ],
  biteHandle: [
    ['d', bx(-16.0, -1.0, 17.2, 2.0)],
    ['a', bx(-13.6, -0.45, 9.8, 0.9)],
    ['k', bx(-12.5, -0.4, 1.8, 0.8)],
    ['k', bx(-9.0, -0.4, 1.8, 0.8)],
    ['k', bx(-5.5, -0.4, 1.8, 0.8)],
    ['g', bx(-18.2, -0.9, 2.4, 1.6)],
    ['s', bx(-1.4, -0.85, 2.0, 1.7)],
  ],
  blade: [
    ['m', bx(-1.6, -1.35, 3.2, 2.7)],
    ['d', [1.4, -1.5, 15.8, -1.5, 22.8, -0.35, 15.0, 0.15, 1.4, 0.15]],
    ['k', bx(3.5, -0.85, 9.5, 0.65)],
    ['s', [1.4, 0.15, 15.0, 0.15, 22.8, -0.35, 17.2, 1.65, 1.4, 1.65]],
  ],
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth01 = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

type BalisongKeyframe = [number, Partial<BalisongPose>];

function sampleBalisongKeyframes(
  frames: BalisongKeyframe[],
  u: number,
  base: BalisongPose
): BalisongPose {
  const t = clamp01(u);
  if (frames.length === 0) return base;
  const resolve = (p: Partial<BalisongPose>): BalisongPose => ({
    safeAng: p.safeAng ?? base.safeAng,
    biteAng: p.biteAng ?? base.biteAng,
    bladeAng: p.bladeAng ?? base.bladeAng,
    spinZ: p.spinZ ?? base.spinZ,
    wholeRoll: p.wholeRoll ?? base.wholeRoll,
    wholePitch: p.wholePitch ?? base.wholePitch,
    wholeYaw: p.wholeYaw ?? base.wholeYaw,
    offX: p.offX ?? base.offX,
    offY: p.offY ?? base.offY,
    offZ: p.offZ ?? base.offZ,
    handTilt: p.handTilt ?? base.handTilt,
    handDetach: p.handDetach ?? 0,
    handOpen: p.handOpen ?? 0,
  });
  if (t <= frames[0][0]) return resolve(frames[0][1]);
  const last = frames[frames.length - 1];
  if (t >= last[0]) return resolve(last[1]);
  for (let i = 0; i < frames.length - 1; i++) {
    const f0 = frames[i];
    const f1 = frames[i + 1];
    if (t >= f0[0] && t <= f1[0]) {
      const span = Math.max(0.0001, f1[0] - f0[0]);
      const p = smooth01((t - f0[0]) / span);
      const a = resolve(f0[1]);
      const b = resolve(f1[1]);
      return {
        safeAng: lerp(a.safeAng, b.safeAng, p),
        biteAng: lerp(a.biteAng, b.biteAng, p),
        bladeAng: lerp(a.bladeAng, b.bladeAng, p),
        spinZ: lerp(a.spinZ, b.spinZ, p),
        wholeRoll: lerp(a.wholeRoll, b.wholeRoll, p),
        wholePitch: lerp(a.wholePitch, b.wholePitch, p),
        wholeYaw: lerp(a.wholeYaw, b.wholeYaw, p),
        offX: lerp(a.offX, b.offX, p),
        offY: lerp(a.offY, b.offY, p),
        offZ: lerp(a.offZ, b.offZ, p),
        handTilt: lerp(a.handTilt, b.handTilt, p),
        handDetach: lerp(a.handDetach || 0, b.handDetach || 0, p),
        handOpen: lerp(a.handOpen || 0, b.handOpen || 0, p),
      };
    }
  }
  return resolve(last[1]);
}

export function computeBalisongPose(
  drawT = 0,
  trickT = 0,
  swingT = 0,
  combo = 0,
  showcaseT?: number,
  recoverT = 0,
  grip: 'normal' | 'reverse' = 'normal',
  trickKind = 0
): BalisongPose {
  const zeroBase: BalisongPose = {
    safeAng: 0,
    biteAng: 0,
    bladeAng: 0,
    spinZ: 0,
    wholeRoll: 0,
    wholePitch: 0,
    wholeYaw: 0,
    offX: 0,
    offY: 0,
    offZ: 0,
    handTilt: 0,
    handDetach: 0,
    handOpen: 0,
  };

  // Shared full continuous GIF flipping sequence (closed/L-split -> edge-on whip ->
  // V-rollover -> foreground sweep -> T-split windmill -> palm-down dip -> Chaplin ->
  // Helix scissor -> vertical open flick -> hero Y-fan -> reverse/icepick hold ->
  // seagull T-flare -> vertical open freeze -> crisp closing whip).
  const buildGifComboFrames = (
    startPose: BalisongPose,
    endPose: BalisongPose,
    closedBookends: boolean
  ): BalisongKeyframe[] => {
    const s = startPose.spinZ;
    const eSpin = s + Math.PI * 10 - (s % (Math.PI * 2));
    const core: BalisongKeyframe[] = [
      // 90° L-split opening flick (0.2s)
      [0.05, { safeAng: -1.65, biteAng: 0.25, bladeAng: 0.35, spinZ: s + 0.85, wholeRoll: 0.45, wholePitch: 0.38, wholeYaw: 0.28, offX: 0.8, offY: 1.4, offZ: -0.6, handTilt: 0.35 }],
      // Edge-on wrist whip (0.4s)
      [0.1, { safeAng: -0.55, biteAng: 1.55, bladeAng: -0.15, spinZ: s + 1.75, wholeRoll: -1.25, wholePitch: 0.52, wholeYaw: -0.35, offX: 2.2, offY: 2.0, offZ: -1.4, handTilt: 0.55 }],
      // Wide V-split rollover (0.6s)
      [0.15, { safeAng: -1.85, biteAng: 1.12, bladeAng: 0.28, spinZ: s + 2.65, wholeRoll: 0.32, wholePitch: 0.22, wholeYaw: 0.12, offX: 1.4, offY: 1.0, offZ: 0.2, handTilt: 0.22 }],
      // High foreground diagonal rollover sweep (0.8s)
      [0.2, { safeAng: -0.78, biteAng: 1.92, bladeAng: -0.18, spinZ: s + 3.85, wholeRoll: 1.05, wholePitch: -0.28, wholeYaw: -0.42, offX: 3.6, offY: 2.4, offZ: 2.2, handTilt: 0.65 }],
      // T-split windmill (1.2s)
      [0.25, { safeAng: -1.62, biteAng: 0.18, bladeAng: 0.42, spinZ: s + Math.PI * 2 - 0.3, wholeRoll: -0.45, wholePitch: 0.48, wholeYaw: 0.35, offX: 0.6, offY: 1.6, offZ: -0.8, handTilt: -0.25 }],
      // Compact vertical pinch flip (1.4s)
      [0.29, { safeAng: -0.22, biteAng: 0.35, bladeAng: 0, spinZ: s + Math.PI * 2 + 0.35, wholeRoll: 0.88, wholePitch: 0.68, wholeYaw: 0.08, offX: 0.2, offY: 0.6, offZ: -0.4, handTilt: 0.42 }],
      // Palm-down low momentum dip (1.6s)
      [0.33, { safeAng: -1.15, biteAng: 0.92, bladeAng: -0.2, spinZ: s + Math.PI * 2 + 1.1, wholeRoll: -1.15, wholePitch: -0.45, wholeYaw: -0.22, offX: -1.4, offY: -2.8, offZ: 1.2, handTilt: -0.48 }],
      // Open-finger Chaplin / windmill launch (1.8s–2.0s)
      [0.38, { safeAng: -1.52, biteAng: 1.72, bladeAng: 0.12, spinZ: s + Math.PI * 4 - 0.4, wholeRoll: 0.58, wholePitch: 0.35, wholeYaw: -0.18, offX: 1.8, offY: 2.2, offZ: -0.6, handTilt: 0.72, handDetach: 0.22, handOpen: 0.78 }],
      // Asymmetric Helix scissor (2.4s)
      [0.44, { safeAng: 0.38, biteAng: -1.68, bladeAng: -0.35, spinZ: s + Math.PI * 4 + 1.2, wholeRoll: -0.68, wholePitch: 0.18, wholeYaw: 0.32, offX: 0.8, offY: 1.2, offZ: -1.2, handTilt: -0.32, handDetach: 0.06, handOpen: 0.35 }],
      // Vertical open flick (2.6s)
      [0.48, { safeAng: -0.18, biteAng: 1.18, bladeAng: 0.12, spinZ: s + Math.PI * 4 + 1.55, wholeRoll: 0.24, wholePitch: 1.05, wholeYaw: -0.08, offX: 0.6, offY: 2.6, offZ: -0.4, handTilt: 0.45 }],
      // Low palm-down sweep left (2.8s–3.0s)
      [0.52, { safeAng: -1.45, biteAng: 0.28, bladeAng: -0.25, spinZ: s + Math.PI * 4 + 2.95, wholeRoll: -1.05, wholePitch: -0.32, wholeYaw: -0.35, offX: -1.2, offY: -2.0, offZ: 1.0, handTilt: -0.4 }],
      // HERO Y-FAN OPEN POSE (4.4s)
      [0.58, { safeAng: -0.52, biteAng: 0.56, bladeAng: 0, spinZ: s + Math.PI * 6 - 0.55, wholeRoll: 0.18, wholePitch: 0.78, wholeYaw: -0.12, offX: 1.6, offY: 2.4, offZ: 0.4, handTilt: 0.35, handDetach: 0.14, handOpen: 0.62 }],
      // Snap-fanning pass across fingers (4.6s–5.0s)
      [0.64, { safeAng: -1.62, biteAng: 1.48, bladeAng: 0.22, spinZ: s + Math.PI * 6 + 0.9, wholeRoll: 1.12, wholePitch: -0.18, wholeYaw: 0.38, offX: 2.8, offY: 1.4, offZ: 1.8, handTilt: 0.65, handDetach: 0.18, handOpen: 0.68 }],
      // Left-facing diagonal windmill (6.2s)
      [0.69, { safeAng: -1.38, biteAng: 0.42, bladeAng: -0.32, spinZ: s + Math.PI * 7 + 0.5, wholeRoll: -0.72, wholePitch: 0.45, wholeYaw: -0.28, offX: 0.4, offY: 1.8, offZ: -1.0, handTilt: -0.28 }],
      // Foreground thumb rollover into open-finger catch (6.6s–6.8s)
      [0.74, { safeAng: -0.82, biteAng: 1.58, bladeAng: 0.15, spinZ: s + Math.PI * 8 + 0.25, wholeRoll: 0.92, wholePitch: 0.18, wholeYaw: 0.22, offX: 2.6, offY: 2.0, offZ: 1.6, handTilt: 0.52, handDetach: 0.16, handOpen: 0.6 }],
      // Crisp Reverse / Icepick Hold! (7.2s–7.4s)
      [0.79, { safeAng: -0.05, biteAng: 0.05, bladeAng: 0, spinZ: s + Math.PI * 9 - 0.1, wholeRoll: 0.32, wholePitch: 0.38, wholeYaw: -0.14, offX: 0.6, offY: 1.1, offZ: -0.4, handTilt: 0.25 }],
      // Open-palm V-reverse balance (7.8s–8.0s)
      [0.83, { safeAng: -0.48, biteAng: 0.54, bladeAng: 0, spinZ: s + Math.PI * 9 + 0.15, wholeRoll: -0.28, wholePitch: -0.22, wholeYaw: 0.24, offX: 1.2, offY: 0.4, offZ: 0.6, handTilt: 0.48, handDetach: 0.12, handOpen: 0.55 }],
      // Dynamic seagull T-flare (8.4s–8.6s)
      [0.88, { safeAng: -2.02, biteAng: 1.94, bladeAng: 0.24, spinZ: eSpin - 0.35, wholeRoll: -0.88, wholePitch: 0.42, wholeYaw: -0.32, offX: 1.4, offY: 1.8, offZ: -0.8, handTilt: -0.35 }],
      // Rising scissor arc into crisp vertical open freeze (9.2s–9.4s)
      [0.92, { safeAng: -0.04, biteAng: 0.04, bladeAng: 0, spinZ: eSpin, wholeRoll: 0.08, wholePitch: 0.92, wholeYaw: 0, offX: 0.2, offY: 1.4, offZ: 0, handTilt: 0.1 }],
    ];
    if (closedBookends) {
      return [
        [0.0, { safeAng: -Math.PI, biteAng: Math.PI, bladeAng: 0, spinZ: s, wholeRoll: -0.22, wholePitch: -0.1, wholeYaw: -0.18, offX: -0.8, offY: -1.4, offZ: 0.4, handTilt: -0.18 }],
        ...core,
        // Snappy closing edge-on whip (9.6s)
        [0.96, { safeAng: -Math.PI * 0.72, biteAng: Math.PI * 0.68, bladeAng: 0, spinZ: eSpin - 0.45, wholeRoll: -0.95, wholePitch: 0.42, wholeYaw: -0.18, offX: -0.4, offY: 0.2, offZ: 0.2, handTilt: -0.2 }],
        // Clean closed latch hold (9.8s–10.0s)
        [1.0, { safeAng: -Math.PI, biteAng: Math.PI, bladeAng: 0, spinZ: eSpin, wholeRoll: -0.22, wholePitch: -0.1, wholeYaw: -0.18, offX: -0.8, offY: -1.4, offZ: 0.4, handTilt: -0.18 }],
      ];
    }
    return [
      [0.0, startPose],
      ...core,
      // Subtle damped settle into crisp ready stance
      [0.96, { ...endPose, safeAng: 0.05, biteAng: -0.06, bladeAng: 0, spinZ: eSpin, wholePitch: endPose.wholePitch - 0.12, offY: endPose.offY - 0.45 }],
      [1.0, { ...endPose, spinZ: eSpin }],
    ];
  };

  if (showcaseT !== undefined) {
    const c = (((showcaseT % 10.0) + 10.0) % 10.0) / 10.0;
    return sampleBalisongKeyframes(buildGifComboFrames(zeroBase, zeroBase, true), c, zeroBase);
  }

  const idle = getBalisongIdlePose(grip);
  const baseSpinZ = idle.spinZ;
  const comboIdx = ((combo % 4) + 4) % 4;

  // 1. 4-Hit Combat Swing Combos (Forehand Whip, Reverse Icepick, Quick Open-Handle Lunge Flick, Reverse Uppercut)
  if (swingT > 0) {
    const sw = clamp01(swingT);
    if (comboIdx === 0) {
      // Forehand whip-crack slash sweeping across into left follow-through
      const flare = sw < 0.36 ? Math.sin((sw / 0.36) * Math.PI) * 0.45 : 0;
      const crackAfter = sw > 0.62 ? smooth01((sw - 0.62) / 0.38) : 0;
      const wind = -smooth01(sw / 0.2) * 0.55;
      const arc = sw < 0.2 ? wind : lerp(-0.55, 0.72, smooth01((sw - 0.2) / 0.8));
      const swingCurve = Math.sin(sw * Math.PI);
      return {
        safeAng: -flare * 0.82 - crackAfter * 0.28,
        biteAng: flare * 0.65 + crackAfter * 0.38,
        bladeAng: flare * 0.14,
        spinZ: baseSpinZ + (sw < 0.25 ? -Math.sin((sw / 0.25) * Math.PI) * 0.4 : 0),
        wholeRoll: lerp(idle.wholeRoll - 0.35, 0.55, smooth01(sw)) + swingCurve * 0.78,
        wholePitch: lerp(idle.wholePitch + 0.55, -0.35, smooth01(sw)),
        wholeYaw: arc,
        offX: swingCurve * 6.8,
        offY: -swingCurve * 1.4,
        offZ: -swingCurve * 5.2 - smooth01(sw) * 2.2,
        handTilt: swingCurve * 0.5 + crackAfter * 0.2,
      };
    }

    if (comboIdx === 1) {
      // Reverse-grip icepick flip + diagonal plunge (matches GIF 7.2s reverse hold snap!)
      const flipIn = smooth01(sw / 0.24);
      const crack = Math.sin(Math.min(1, sw / 0.32) * Math.PI) * 0.62;
      const crackAfter = sw > 0.64 ? smooth01((sw - 0.64) / 0.36) : 0;
      const plunge = sw > 0.22 ? Math.sin(((sw - 0.22) / 0.78) * Math.PI) : 0;
      return {
        safeAng: -crack * 0.72 - crackAfter * 0.22,
        biteAng: crack * 1.05 + crackAfter * 0.32,
        bladeAng: -crack * 0.15,
        spinZ: lerp(baseSpinZ, Math.PI, flipIn),
        wholeRoll: 0.48 + plunge * 0.78,
        wholePitch: lerp(0.88, -0.45, smooth01(sw)) - plunge * 0.52,
        wholeYaw: lerp(-0.25, 0.45, smooth01(sw)) + plunge * 0.45,
        offX: plunge * 8.4,
        offY: plunge * 1.8 - flipIn * 0.8,
        offZ: -plunge * 3.8 - smooth01(sw) * 1.8,
        handTilt: flipIn * 0.55 + crackAfter * 0.2,
      };
    }

    if (comboIdx === 2) {
      // Snappy GIF L-Whip Extension Slash (fast rollover snap forward, stays grounded in hand)
      const lungeFrames: BalisongKeyframe[] = [
        [0.0, { safeAng: 0, biteAng: 0, bladeAng: 0, spinZ: baseSpinZ, wholeRoll: idle.wholeRoll, wholePitch: idle.wholePitch, wholeYaw: idle.wholeYaw }],
        [0.2, { safeAng: -1.35, biteAng: 0.38, bladeAng: 0.25, spinZ: baseSpinZ + 0.55, wholeRoll: -0.95, wholePitch: 0.48, wholeYaw: -0.42, offX: -1.8, offY: 1.4, offZ: 1.6, handTilt: -0.35 }],
        [0.52, { safeAng: -0.25, biteAng: 1.08, bladeAng: -0.15, spinZ: baseSpinZ + Math.PI * 2 - 0.2, wholeRoll: 0.92, wholePitch: -0.22, wholeYaw: 0.38, offX: 9.2, offY: 0.6, offZ: -3.8, handTilt: 0.62, handDetach: 0.14, handOpen: 0.45 }],
        [0.78, { safeAng: -0.62, biteAng: 0.52, bladeAng: 0, spinZ: baseSpinZ + Math.PI * 2 + 0.12, wholeRoll: 0.36, wholePitch: -0.32, wholeYaw: 0.55, offX: 4.8, offY: -0.6, offZ: -2.4, handTilt: 0.32 }],
        [1.0, { safeAng: -0.22, biteAng: 0.32, bladeAng: 0, spinZ: baseSpinZ + Math.PI * 2, wholeRoll: 0.42, wholePitch: -0.32, wholeYaw: 0.55, offX: 1.8, offY: 0.4, offZ: -2.0, handTilt: 0.2 }],
      ];
      return sampleBalisongKeyframes(lungeFrames, sw, idle);
    }

    // Combo 3: Reverse-grip backhand rising uppercut (역수 어퍼컷)
    const flipIn = smooth01(sw / 0.22);
    const sweep = smooth01(sw);
    const arc = Math.sin(sw * Math.PI);
    const crackAfter = sw > 0.66 ? smooth01((sw - 0.66) / 0.34) : 0;
    return {
      safeAng: -arc * 0.68 - crackAfter * 0.22,
      biteAng: arc * 0.92 + crackAfter * 0.32,
      bladeAng: arc * 0.14,
      spinZ: lerp(baseSpinZ, Math.PI, flipIn),
      wholeRoll: lerp(-0.15, -0.78, sweep) - arc * 0.48,
      wholePitch: lerp(-0.62, 0.58, sweep) + arc * 0.28,
      wholeYaw: lerp(0.65, -0.38, sweep),
      offX: arc * 7.6 + sweep * 1.2,
      offY: lerp(-2.2, 1.4, sweep) + arc * 2.6,
      offZ: lerp(1.8, -1.4, sweep) - arc * 2.4,
      handTilt: 0.2 + arc * 0.45,
    };
  }

  // 1b. Post-slash Spin-Back & Ready Stance Recovery (crisp GIF L-rollover reset)
  if (recoverT > 0) {
    const u = clamp01(recoverT);
    const sYaw = comboIdx === 1 ? 0.45 : comboIdx === 2 ? 0.55 : comboIdx === 3 ? -0.38 : 0.72;
    const sPitch = comboIdx === 1 ? -0.45 : comboIdx === 2 ? -0.32 : comboIdx === 3 ? 0.52 : -0.35;
    const sRoll = comboIdx === 1 ? 0.45 : comboIdx === 2 ? 0.42 : comboIdx === 3 ? -0.65 : 0.55;
    const sOffX = comboIdx === 2 ? 1.8 : comboIdx === 3 ? 1.2 : 0;
    const sOffY = comboIdx === 1 ? -0.8 : comboIdx === 2 ? 0.4 : comboIdx === 3 ? 1.2 : 0;
    const sOffZ = comboIdx === 1 ? -1.8 : comboIdx === 2 ? -2.0 : comboIdx === 3 ? -1.4 : -2.4;
    const sSpinZ = comboIdx === 1 || comboIdx === 3 ? Math.PI : baseSpinZ;
    const sameParity = Math.abs((sSpinZ % (Math.PI * 2)) - (idle.spinZ % (Math.PI * 2))) < 0.1;
    const spinSweep = sameParity ? Math.PI * 2 : Math.PI * 3;
    const recFrames: BalisongKeyframe[] = [
      [0.0, { safeAng: -0.22, biteAng: 0.32, bladeAng: 0, spinZ: sSpinZ, wholeRoll: sRoll, wholePitch: sPitch, wholeYaw: sYaw, offX: sOffX, offY: sOffY, offZ: sOffZ, handTilt: 0.2 }],
      [0.24, { safeAng: -1.42, biteAng: 0.45, bladeAng: 0.22, spinZ: sSpinZ + spinSweep * 0.42, wholeRoll: -0.92, wholePitch: 0.36, wholeYaw: -0.2, offX: sOffX + 1.4, offY: sOffY + 1.2, offZ: sOffZ - 1.2, handTilt: 0.52 }],
      [0.52, { safeAng: 0.24, biteAng: -1.28, bladeAng: -0.18, spinZ: sSpinZ + spinSweep * 0.88, wholeRoll: 0.86, wholePitch: 0.22, wholeYaw: idle.wholeYaw + 0.18, offX: idle.offX + 1.0, offY: idle.offY + 1.4, offZ: idle.offZ - 0.6, handTilt: 0.42 }],
      [0.74, { safeAng: -0.12, biteAng: 0.16, bladeAng: 0, spinZ: idle.spinZ, wholeRoll: idle.wholeRoll - 0.14, wholePitch: idle.wholePitch + 0.22, wholeYaw: idle.wholeYaw, offX: idle.offX, offY: idle.offY + 0.4, offZ: idle.offZ, handTilt: idle.handTilt + 0.08 }],
      [0.88, { safeAng: 0.05, biteAng: -0.06, bladeAng: 0, spinZ: idle.spinZ, wholeRoll: idle.wholeRoll + 0.06, wholePitch: idle.wholePitch - 0.06, wholeYaw: idle.wholeYaw, offX: idle.offX, offY: idle.offY - 0.35, offZ: idle.offZ, handTilt: idle.handTilt }],
      [1.0, idle],
    ];
    return sampleBalisongKeyframes(recFrames, u, idle);
  }

  // 2. Flourish Trick (R key: ONE unified full continuous GIF combo; Right-Click: quick grip toggle)
  if (trickT > 0) {
    const u = clamp01(trickT);
    const tk = trickKind === 4 ? 4 : 0;
    const endGrip = getBalisongTrickResultGrip(grip, tk);
    const endPose = getBalisongIdlePose(endGrip);

    // Quick Grip Toggle (Right-Click: "반대로 잡기 <-> 정방향 잡기")
    if (tk === 4) {
      const target = endGrip === grip ? idle.spinZ + Math.PI * 2 : idle.spinZ + Math.PI * 3;
      const frames: BalisongKeyframe[] = [
        [0.0, idle],
        [0.24, { safeAng: -1.32, biteAng: 0.44, bladeAng: 0.2, spinZ: lerp(idle.spinZ, target, 0.3), wholeRoll: -0.98, wholePitch: 0.36, wholeYaw: -0.24, offX: 0.8, offY: 1.6, offZ: -0.4, handTilt: 0.42, handDetach: 0.1, handOpen: 0.38 }],
        [0.54, { safeAng: 0.28, biteAng: -1.38, bladeAng: -0.15, spinZ: lerp(idle.spinZ, target, 0.78), wholeRoll: 0.92, wholePitch: 0.24, wholeYaw: endPose.wholeYaw + 0.16, offX: 1.4, offY: 2.2, offZ: -0.8, handTilt: 0.56, handDetach: 0.12, handOpen: 0.42 }],
        [0.76, { ...endPose, safeAng: -0.12, biteAng: 0.16, bladeAng: 0, spinZ: target, wholeRoll: endPose.wholeRoll - 0.18, wholePitch: endPose.wholePitch + 0.16, offY: endPose.offY - 0.45 }],
        [1.0, { ...endPose, spinZ: target }],
      ];
      return sampleBalisongKeyframes(frames, u, idle);
    }

    // Unified Full GIF Freestyle Combo
    return sampleBalisongKeyframes(buildGifComboFrames(idle, endPose, false), u, idle);
  }

  // 3. Draw / Equip Opening (GIF 0.0s -> 1.4s condensed: Closed -> L-Split -> Edge-On Roll -> V-Split -> Lock!)
  if (drawT > 0) {
    const u = clamp01(drawT);
    const spinTarget = grip === 'reverse' ? Math.PI * 3 : Math.PI * 2;
    const drawFrames: BalisongKeyframe[] = [
      // Closed palm-down draw (GIF 0.0s)
      [0.0, { safeAng: -Math.PI, biteAng: Math.PI, bladeAng: 0, spinZ: 0, wholeRoll: -0.45, wholePitch: -0.38, wholeYaw: -0.3, offX: -2.0, offY: -2.6, offZ: 0.4, handTilt: -0.22 }],
      // Crisp 90° L-split flick open (GIF 0.2s)
      [0.22, { safeAng: -1.68, biteAng: 0.32, bladeAng: 0.3, spinZ: spinTarget * 0.28, wholeRoll: 0.52, wholePitch: 0.38, wholeYaw: 0.24, offX: 0.4, offY: 1.0, offZ: -0.6, handTilt: 0.36 }],
      // Fast edge-on wrist whip (GIF 0.4s)
      [0.42, { safeAng: -0.58, biteAng: 1.54, bladeAng: -0.18, spinZ: spinTarget * 0.62, wholeRoll: -1.16, wholePitch: 0.42, wholeYaw: -0.24, offX: 1.8, offY: 1.8, offZ: -1.0, handTilt: 0.58 }],
      // Wide V-rollover flair (GIF 0.6s)
      [0.62, { safeAng: -1.42, biteAng: 0.92, bladeAng: 0.14, spinZ: spinTarget * 0.92, wholeRoll: 0.44, wholePitch: 0.22, wholeYaw: 0.12, offX: 1.0, offY: 1.2, offZ: -0.2, handTilt: 0.32 }],
      // Snap lock into normal or reverse stance
      [0.78, { ...idle, safeAng: -0.14, biteAng: 0.18, bladeAng: 0, spinZ: spinTarget, wholeRoll: idle.wholeRoll - 0.18, wholePitch: idle.wholePitch + 0.26, offY: idle.offY - 0.7 }],
      [0.9, { ...idle, safeAng: 0.04, biteAng: -0.05, bladeAng: 0, spinZ: spinTarget, wholePitch: idle.wholePitch - 0.1, offY: idle.offY + 0.25 }],
      [1.0, { ...idle, spinZ: spinTarget }],
    ];
    return sampleBalisongKeyframes(drawFrames, u, idle);
  }

  return idle;
}

export function getMeleeById(id?: string | null): MeleeDef {
  return MELEE_WEAPONS.find((m) => m.id === id) || MELEE_WEAPONS[0];
}

function drawMeleeHand2D(
  X: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  scale: number,
  skin: string,
  accent: string
): void {
  const w = 9.2 * scale;
  const h = 6.2 * scale;
  X.save();
  X.translate(x, y);
  X.rotate(ang);
  X.fillStyle = accent;
  X.strokeStyle = 'rgba(0,0,0,0.78)';
  X.lineWidth = 0.75;
  X.fillRect(-w * 0.82, -h * 0.5, w * 0.48, h);
  X.strokeRect(-w * 0.82, -h * 0.5, w * 0.48, h);
  X.fillStyle = 'rgba(255,255,255,0.18)';
  X.fillRect(-w * 0.44, -h * 0.46, w * 0.1, h * 0.92);
  X.fillStyle = skin;
  X.fillRect(-w * 0.34, -h * 0.52, w * 0.8, h * 1.04);
  X.strokeRect(-w * 0.34, -h * 0.52, w * 0.8, h * 1.04);
  X.fillStyle = 'rgba(0,0,0,0.2)';
  X.fillRect(w * 0.16, -h * 0.44, w * 0.24, h * 0.88);
  X.restore();
}

function drawPartList2D(
  X: CanvasRenderingContext2D,
  parts: GunPart[],
  accentHex: string,
  skinId?: WeaponSkinId | null
): void {
  for (const p of parts) {
    const rawCol = p[0] === 'a' ? accentHex : MC[p[0]];
    const col = resolveWeaponColorHex(p[0], rawCol, null, skinId);
    const q = p[1];
    X.fillStyle = col;
    X.beginPath();
    X.moveTo(q[0], q[1]);
    for (let j = 2; j < q.length; j += 2) X.lineTo(q[j], q[j + 1]);
    X.closePath();
    X.fill();
    X.stroke();
  }
}

export function drawMelee2D(
  X: CanvasRenderingContext2D,
  meleeId: string,
  x: number,
  y: number,
  a: number,
  s: number,
  swingT = 0,
  hand?: { skin: string; accent: string },
  extra?: {
    drawT?: number;
    trickT?: number;
    recoverT?: number;
    combo?: number;
    grip?: 'normal' | 'reverse';
    trickKind?: number;
    skinId?: WeaponSkinId | null;
  }
): void {
  const mw = getMeleeById(meleeId);
  const drawT = extra?.drawT || 0;
  const trickT = extra?.trickT || 0;
  const recoverT = extra?.recoverT || 0;
  const combo = extra?.combo || 0;
  const grip = extra?.grip || 'normal';
  const trickKind = extra?.trickKind || 0;
  const skinId = extra?.skinId || null;
  const isBalisong = mw.id === 'balisong';
  const bPose = isBalisong ? computeBalisongPose(drawT, trickT, swingT, combo, undefined, recoverT, grip, trickKind) : null;

  X.save();
  X.translate(x, y);
  // Swing sweep arc: wind back slightly then slash swiftly across
  const swingAngle = bPose
    ? -bPose.wholeYaw - bPose.spinZ
    : swingT > 0
    ? Math.sin(swingT * Math.PI) * 1.45 - 0.55
    : recoverT > 0
    ? Math.sin(recoverT * Math.PI) * 0.4
    : trickT > 0
    ? Math.sin(trickT * Math.PI * 2) * 0.55
    : drawT > 0
    ? -(1 - drawT) * 0.65
    : 0;
  X.rotate(a + swingAngle);
  const z = s * mw.z;
  X.scale(z, Math.cos(a) < 0 ? -z : z);
  const detach = bPose?.handDetach || 0;
  const knifeScale = 1 + detach * 0.24;
  if (bPose) {
    X.translate(bPose.offX, -bPose.offY);
    if (knifeScale !== 1) X.scale(knifeScale, knifeScale);
  } else if (swingT > 0) {
    X.translate(Math.sin(swingT * Math.PI) * 6, 0);
  }

  X.strokeStyle = 'rgba(0,0,0,0.65)';
  X.lineWidth = 0.75;
  if (bPose && (drawT > 0 || trickT > 0 || swingT > 0 || recoverT > 0 || grip === 'reverse')) {
    X.save();
    X.translate(BALISONG_PIVOT_X, BALISONG_SAFE_PIN_Y2D);
    X.rotate(-bPose.safeAng);
    drawPartList2D(X, BALISONG_PARTS.safeHandle, mw.c, skinId);
    X.restore();

    X.save();
    X.translate(BALISONG_PIVOT_X, BALISONG_BITE_PIN_Y2D);
    X.rotate(-bPose.biteAng);
    drawPartList2D(X, BALISONG_PARTS.biteHandle, mw.c, skinId);
    X.restore();

    X.save();
    X.translate(BALISONG_PIVOT_X, 0);
    X.rotate(-bPose.bladeAng);
    drawPartList2D(X, BALISONG_PARTS.blade, mw.c, skinId);
    X.restore();
  } else {
    drawPartList2D(X, mw.parts, mw.c, skinId);
  }

  if (hand) {
    const hScale2d = Math.max(0.84, Math.min(1.22, 1.04 / Math.max(0.65, mw.z || 1)));
    const hx = 6.2 - (bPose ? bPose.offX * detach * 0.85 : 0);
    const hy = 0.4 + (bPose ? bPose.offY * detach * 0.85 : 0);
    drawMeleeHand2D(X, hx, hy, 0.38 + (bPose ? bPose.handTilt * 0.4 : 0), hScale2d, hand.skin, hand.accent);
  }
  X.restore();
}

export function createMeleeIcon(meleeId: string, skinId?: WeaponSkinId | null): HTMLCanvasElement {
  const c2 = document.createElement('canvas');
  c2.width = 128;
  c2.height = 56;
  const mw = getMeleeById(meleeId);
  let minX = 0;
  let maxX = 40;
  for (const p of mw.parts) {
    for (let k = 0; k < p[1].length; k += 2) {
      if (p[1][k] < minX) minX = p[1][k];
      if (p[1][k] > maxX) maxX = p[1][k];
    }
  }
  const span = Math.max(24, maxX - minX);
  const sc = Math.min(1.85, 108 / span);
  const ctx2 = c2.getContext('2d');
  if (ctx2) drawMelee2D(ctx2, meleeId, 10 - minX * sc, 28, 0, sc / mw.z, 0, undefined, skinId ? { skinId } : undefined);
  return c2;
}
