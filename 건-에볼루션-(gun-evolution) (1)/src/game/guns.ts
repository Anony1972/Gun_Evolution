import {
  getPartShadeTier,
  sampleFgWaveHex,
  type WeaponGrade,
} from './progression.ts';
import type { BulletKind, CustomGunDef, GunDef, GunMechanism, GunPart, PartColorKey, WeaponAnimState } from './types.ts';
import { resolveWeaponColorHex, type WeaponSkinId } from './weaponSkins.ts';
import { getGunCsvTier } from './csvTier.ts';

export const GC: Record<Exclude<PartColorKey, 'a'>, string> = {
  d: '#353a45', // dark gunmetal
  k: '#171920', // matte black
  m: '#8f98a6', // machined steel
  s: '#cfd6e0', // silver / chrome / nickel
  w: '#dff4ff', // optic lens / bright edge
  r: '#c8402f', // crimson / warhead / red accent
  f: '#8a5a33', // walnut / wood
  b: '#a84f24', // bakelite / reddish wood
  t: '#b59a72', // FDE / coyote tan
  o: '#515e40', // olive drab
  g: '#c7a44b', // brass / gold
  p: '#ece8dc', // pearl / ivory
};

const bx = (c: PartColorKey, x: number, y: number, w: number, h: number): GunPart => [
  c,
  [x, y, x + w, y, x + w, y + h, x, y + h],
  'poly',
];
const cyl = (c: PartColorKey, x: number, y: number, w: number, h: number): GunPart => [
  c,
  [x, y, x + w, y, x + w, y + h, x, y + h],
  'cyl',
];
const br = (c: PartColorKey, x: number, y: number, w: number, h: number): GunPart => [
  c,
  [x, y, x + w, y, x + w, y + h, x, y + h],
  'cyl',
  'barrel',
];
const sl = (c: PartColorKey, x: number, y: number, w: number, h: number): GunPart => [
  c,
  [x, y, x + w, y, x + w, y + h, x, y + h],
  'poly',
  'slide',
];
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
const sight = (x: number, y: number, h = 2.0, w = 2.2, c: PartColorKey = 'k'): GunPart => {
  const th = Math.max(1.9, h * 1.45);
  const tw = Math.max(2.1, w * 1.45);
  return bx(c, x - (tw - w) * 0.5, y - th, tw, th);
};
const fh = (x: number, y: number, w = 3.8, h = 3.2, c: PartColorKey = 'k'): GunPart[] => [
  bx(c, x, y, w, h),
  bx('d', x + 0.8, y + h * 0.25, w * 0.55, h * 0.5),
];
const optic = (x: number, y: number, w = 6.5, h = 3.2, c: PartColorKey = 'k'): GunPart[] => [
  bx('d', x + 0.8, y - 1.0, w - 1.6, 1.0),
  bx(c, x, y - h - 0.8, w, h),
  bx('w', x + w - 1.1, y - h - 0.4, 1.1, h - 0.8),
];
const scope = (x: number, y: number, w: number, h = 4, c: PartColorKey = 'k'): GunPart[] => [
  bx('m', x + 2, y - 1.5, 2.2, 2),
  bx('m', x + w - 4.2, y - 1.5, 2.2, 2),
  cyl(c, x, y - h - 1, w, h),
  cone(c, x + w, y - h - 1, y - 1, x + w + 2.6, y - h - 1.6, y - 0.4),
  bx('w', x + w + 1.4, y - h - 1.3, 1.2, h + 0.6),
  bx('w', x, y - h - 0.7, 1.2, h - 0.6),
];
const bipod = (x: number, y: number, len = 10): GunPart[] => [
  bx('k', x - 1.5, y, 4.5, 2.2),
  ['d', [x + 0.2, y + 1.5, x + 2.2, y + 1.5, x + 3.4, y + len, x + 1.2, y + len], 'bipod'],
];

function buildGunParts(
  id: number,
  _cat: string,
  opts: { silenced?: boolean; scoped?: boolean; gatling?: boolean }
): GunPart[] {
  const P: GunPart[] = [];

  switch (id) {
    // ===== 1~6 수동 권총 =====
    case 1: // 웰로드 Mk.IIA - Seamless continuous 32mm matte black cylindrical tube + vertical checkered grip + rear knurled cocking knob
      P.push(
        gr('k', 0, 1.0, 12.2, 5.6),
        bx('d', -0.2, 13.0, 5.2, 1.2),
        cyl('d', -1.5, -5.2, 16.5, 6.2),
        bx('k', 14.5, -5.3, 0.8, 6.4),
        br('k', 15.3, -5.2, 21.5, 6.2),
        bx('m', -4.8, -3.7, 3.3, 3.2),
        bx('s', -6.0, -4.2, 1.6, 4.2),
        bx('k', 5.6, 0.9, 4.4, 2.0),
        sight(34.2, -5.2, 1.1, 1.3, 'm'),
        sight(1.5, -5.2, 1.0, 1.4, 'm')
      );
      break;
    case 2: // 톰슨 센터 컨텐더 - Blued steel octagon barrel & frame + sculpted walnut forend & spurred grip + target scope
      P.push(
        pl('f', -6.8, 1.4, 2.2, 0, 4.2, 12.4, -2.5, 13.6, -7.8, 6.6),
        bx('k', -1.0, 12.6, 4.2, 1.0),
        pl('f', 11.5, -0.2, 23.5, -0.2, 21.5, 2.9, 11.5, 2.6),
        bx('d', 1.2, -4.3, 9.8, 5.8),
        br('d', 11.0, -4.6, 25.5, 3.8),
        bx('k', 5.0, 1.5, 6.2, 2.5),
        pl('k', -1.0, -4.3, 1.2, -6.5, 2.6, -4.0, 0, -2.4),
        ...scope(10.5, -4.6, 15.5, 3.4, 'k'),
        sight(34.5, -4.6, 1.2, 1.3, 'k')
      );
      break;
    case 3: // 레밍턴 XP-100 - Reddish-brown Zytel nylon center-grip stock + white diamond spacer + blued vent-rib barrel + bolt
      P.push(
        pl('b', -9.8, -2.5, 18.8, -2.7, 17.4, 2.8, -4.2, 2.8, -10.8, 0.9),
        gr('b', 1.5, 2.8, 10.2, 6.4),
        bx('w', 0.2, 12.6, 6.2, 0.9),
        bx('k', 0.0, 13.5, 6.2, 1.1),
        cyl('d', 2.2, -5.6, 14.8, 3.3),
        br('d', 17.0, -4.9, 20.5, 2.6),
        bx('k', 17.0, -6.0, 19.0, 1.1),
        bx('s', 5.4, -6.4, 2.8, 2.5),
        sight(35.2, -6.0, 1.3, 1.5, 'k')
      );
      break;
    case 4: // 레밍턴 모델 95 데린저 - Nickel/chrome over-under hinged barrels + exposed spur trigger (no guard) + ivory birdhead grip
      P.push(
        pl('p', -4.8, 1.0, 2.0, -0.2, 3.8, 8.8, -3.0, 10.0, -5.8, 5.2),
        bx('s', 1.5, -4.2, 7.5, 5.2),
        br('s', 9.0, -4.5, 10.6, 2.4),
        br('s', 9.0, -1.7, 10.6, 2.4),
        bx('d', 9.0, -2.1, 9.8, 0.5),
        bx('k', 4.4, 1.0, 1.6, 2.3),
        pl('k', -0.6, -4.2, 1.4, -6.2, 2.4, -4.2),
        sight(18.2, -4.5, 1.0, 1.2, 's')
      );
      break;
    case 5: // 화승식 단발 권총 - Curved walnut stock + brass barrel + flared bell muzzle + S-curved serpentine
      P.push(
        pl('f', -11.2, 1.5, -2, -2.2, 17, -2.2, 16, 2.4, 1, 3, -8.5, 10.8, -13, 8.2),
        bx('g', -12.5, 7.5, 3.6, 3.2),
        br('g', 1, -4.2, 20, 2.8),
        cone('g', 21, -4.4, -1.2, 26.5, -5.3, -0.3),
        bx('f', 6, 1.4, 15, 1.2),
        bx('d', 2, -2.6, 7.5, 2.8),
        pl('d', 3, -5.2, 6.2, -8.2, 8.2, -5.4, 5.4, -2.2)
      );
      break;
    case 6: // 플린트락 결투용 권총 - Carved walnut grip with brass buttcap + deep blued octagonal barrel + steel lock & cock/frizzen
      P.push(
        pl('f', -12.2, 2, -2, -2.2, 18.5, -2.2, 17.5, 2.2, 1, 3, -9.5, 11.4, -13.5, 9),
        br('d', 1, -4.3, 23.5, 2.7),
        bx('g', -13.2, 8, 3.8, 3.2),
        bx('f', 7, 1.4, 16, 1.2),
        bx('m', 3.6, -3.4, 5.4, 2.6),
        pl('m', 1.8, -5.4, 4.8, -8.2, 6.8, -4.8, 4, -2),
        pl('m', 8.5, -4.2, 10.5, -7.2, 11.8, -6.8, 9.8, -3.8),
        bx('g', 4, 2.2, 5.5, 2.2)
      );
      break;

    // ===== 7~22 자동 권총 =====
    case 7: // 콜트 M1911 - Parkerized charcoal steel frame/slide + reddish-brown checkered grip + beavertail
      P.push(
        gr('b', -0.4, 2.0, 11.5, 6.8),
        bx('d', -1.5, 0, 20.5, 3.2),
        bx('d', -2.6, -1.2, 2.5, 1.6),
        sl('d', 0, -4.8, 21.5, 4.8),
        bx('k', 2.4, -4.2, 5.0, 3.4),
        br('m', 21.5, -3.7, 1.6, 2.2),
        bx('k', 6.8, 3.2, 5.8, 1.5),
        pl('d', -2.2, -3.8, 0.8, -6.2, 2.2, -3.6, 0, -1.6),
        sight(19.5, -4.8, 1.2, 1.5, 'k'),
        sight(1.5, -4.8, 1.1, 1.8, 'k')
      );
      break;
    case 8: // 글록 17 - Full-size Gen4/5 matte black Tenifer slide + textured polymer frame + rail + U-sights
      P.push(
        gr('k', 0, 2.0, 12.4, 6.8),
        bx('k', 0, 0, 20.5, 3.3),
        bx('d', 13.8, 3.0, 5.8, 0.9),
        sl('d', 0, -4.7, 21.2, 4.7),
        bx('k', 1.8, -4.1, 5.5, 3.4),
        br('k', 21.2, -3.8, 0.8, 2.4),
        bx('k', 7.0, 3.3, 6.4, 1.5),
        bx('w', 18.6, -5.8, 1.6, 1.1),
        bx('w', 1.8, -5.8, 1.8, 1.1)
      );
      break;
    case 9: // 글록 19 - Compact shorter 15rd grip & shorter slide than G17
      P.push(
        gr('k', 0, 2.0, 10.0, 6.6),
        bx('k', 0, 0, 17.2, 3.2),
        bx('d', 11.4, 2.9, 4.8, 0.8),
        sl('d', 0, -4.6, 17.8, 4.6),
        bx('k', 1.6, -4.0, 4.8, 3.2),
        br('k', 17.8, -3.7, 0.8, 2.3),
        bx('k', 6.4, 3.2, 5.8, 1.4),
        bx('w', 15.4, -5.7, 1.5, 1.1),
        bx('w', 1.5, -5.7, 1.7, 1.1)
      );
      break;
    case 10: // 베레타 92FS / M9 - Matte black frame & open-top cutaway slide exposing dark military steel barrel
      P.push(
        gr('k', 0, 2.0, 11.6, 7.0),
        bx('k', 0.5, 0, 18.8, 3.2),
        sl('k', 0, -4.5, 13.5, 4.5),
        br('d', 13.5, -4.3, 10.4, 2.9),
        bx('d', 13.5, -1.5, 6.2, 1.8),
        bx('k', 7.0, 3.2, 6.4, 1.6),
        pl('k', -2, -4, 1, -6.2, 2.2, -3.5, 0, -1.5),
        sight(22.2, -4.3, 1.1, 1.3, 'k')
      );
      break;
    case 11: // SIG Sauer P226 - Anodized alloy frame + tall Nitron stainless slide + front rail + white contrast sights
      P.push(
        gr('k', 0, 2.0, 12.0, 7.2),
        bx('d', 0.5, 0, 19.6, 3.4),
        bx('k', 13.2, 3.3, 6.4, 0.9),
        sl('k', 0, -5.4, 21.2, 5.4),
        bx('d', 2.0, -4.5, 5.0, 3.6),
        br('m', 21.2, -3.9, 0.9, 2.3),
        bx('k', 7.0, 3.4, 6.4, 1.5),
        pl('k', -2, -4.2, 0.8, -6.2, 2, -3.5, 0, -2),
        sight(19.2, -5.4, 1.2, 1.5, 'w')
      );
      break;
    case 12: // SIG Sauer P320 / M17 - Coyote tan carry grip + PVD Coyote slide + black controls & flush rear optic plate
      P.push(
        gr('t', 0, 2.0, 12.2, 7.0),
        bx('t', -0.2, 13.6, 6.4, 1.3),
        bx('t', 0.5, 0, 19.6, 3.2),
        bx('k', 13.2, 3.1, 6.0, 0.8),
        sl('t', 0, -5.0, 21.0, 5.0),
        bx('k', 2.2, -5.0, 5.6, 1.2),
        bx('k', 7.2, 0.8, 3.6, 1.4),
        br('k', 21.0, -3.8, 0.9, 2.3),
        bx('t', 7.0, 3.2, 6.4, 1.5),
        sight(19.2, -5.0, 1.1, 1.4, 'k')
      );
      break;
    case 13: // 발터 P38 - Dark blued open-top slide + slender blued exposed barrel + dark reddish-brown ribbed Bakelite grip
      P.push(
        gr('b', 0, 2.0, 11.0, 6.8),
        bx('d', 0.5, 0, 14.0, 3.0),
        sl('d', 0, -4.5, 13.0, 4.5),
        br('d', 13.0, -4.1, 10.5, 2.3),
        bx('k', 6.0, 3.0, 6.0, 1.4),
        pl('d', -2, -4, 0.6, -5.8, 2, -3.2, 0, -2),
        sight(22.0, -4.1, 1.2, 1.4, 'k')
      );
      break;
    case 14: // 발터 PPK - Compact blued steel blowback slide & frame + dark brown grip + black pinky-rest floorplate
      P.push(
        gr('b', 0, 1.5, 9.2, 5.8),
        bx('k', -1.0, 10.3, 6.6, 2.1),
        bx('d', 0, 0, 14.6, 2.4),
        sl('d', 0, -3.9, 16.0, 3.9),
        br('d', 16.0, -3.4, 0.6, 1.8),
        bx('k', 5.8, 1.0, 4.8, 1.3),
        sight(14.2, -3.9, 1.0, 1.2, 'k'),
        sight(1.2, -3.9, 1.0, 1.4, 'k')
      );
      break;
    case 15: // 루거 P08 - Deep blued frame + tapered pencil barrel + checkered walnut grip + straw-gold trigger + knee toggle
      P.push(
        pl('f', -2.5, 1.0, 3.8, 1.0, 0.6, 13.2, -6.4, 12.8),
        bx('d', 0, -3.6, 12.0, 4.6),
        cone('d', 12.0, -3.9, -0.8, 25.5, -3.1, -1.5),
        ['m', [4, -6.0, 8.5, -6.0, 8.5, -3.6, 4, -3.6], 'poly', 'bolt'],
        bx('g', 5.2, 1.0, 4.8, 2.0),
        sight(23.8, -3.1, 1.1, 1.2, 'k')
      );
      break;
    case 16: // 마우저 C96 - Deep blued receiver + forward 10rd integral box + grooved walnut broomhandle + tangent sight
      P.push(
        pl('f', -6.5, 2.0, 0, 1.0, -2.5, 13.5, -8.5, 12.2),
        bx('m', -6.8, 12.4, 2.0, 1.8),
        bx('d', 0, -4.2, 14.0, 5.2),
        bx('d', 7.0, 1.0, 6.0, 7.2),
        br('d', 14.0, -3.8, 13.5, 2.3),
        ['m', [3, -5.8, 9, -5.8, 9, -4.2, 3, -4.2], 'poly', 'bolt'],
        bx('k', 9.5, -5.1, 3.8, 1.1),
        bx('k', 2.0, 1.0, 4.6, 2.5),
        sight(26.0, -3.8, 1.1, 1.3, 'k')
      );
      break;
    case 17: // CZ 75 - Deep blued full frame wrapping low-profile internal slide rails + rounded dustcover + beavertail
      P.push(
        gr('k', -1.0, 1.5, 11.5, 6.8),
        bx('d', -1.8, -1.2, 21.8, 3.8),
        sl('d', 0, -4.2, 19.2, 3.1),
        br('m', 19.2, -3.6, 2.0, 2.2),
        bx('k', 7.0, 2.6, 6.0, 1.5),
        pl('d', -2.2, -3.6, 0.5, -5.8, 1.8, -3.4, 0, -1.8),
        sight(17.5, -4.2, 1.1, 1.4, 'w')
      );
      break;
    case 18: // HK USP - Matte black polymer frame + beveled Hostile Environment slide + USP rail + paddle release
      P.push(
        gr('k', 0, 2.0, 12.2, 7.5),
        bx('k', 0.5, 0, 19.5, 3.8),
        sl('d', 0, -5.6, 21.2, 5.6),
        br('m', 21.2, -3.9, 1.0, 2.3),
        bx('k', 7.0, 3.8, 7.0, 1.6),
        sight(19.2, -5.6, 1.2, 1.5, 'k')
      );
      break;
    case 19: // HK Mk23 - Dark matte slide + SOCOM frame + oversized trigger guard + LAM unit + KAC suppressor
      P.push(
        gr('k', 0, 2.0, 12.6, 7.6),
        bx('k', 0.5, 0, 21.2, 3.9),
        sl('d', 0, -5.8, 22.8, 5.8),
        bx('k', 12.5, 3.9, 8.8, 3.4),
        bx('d', 20.3, 4.9, 1.2, 1.4),
        br('k', 22.8, -5.3, 15.8, 4.7),
        bx('k', 7.0, 3.9, 6.8, 1.6),
        sight(20.6, -5.8, 1.3, 1.5, 'w')
      );
      break;
    case 20: // FN Five-seveN - Wide 20rd polymer grip + shrouded matte polymer slide with top serrations + grey controls
      P.push(
        gr('k', 0, 2.0, 12.0, 8.2),
        bx('d', 0.5, 0, 20.2, 3.1),
        sl('k', 0, -4.9, 22.0, 4.9),
        bx('m', 15.0, -4.5, 4.5, 3.8),
        bx('m', 6.5, 0.2, 3.2, 1.3),
        br('k', 22.0, -3.7, 1.1, 2.1),
        bx('k', 8.0, 3.1, 6.5, 1.5),
        sight(20.0, -4.9, 1.1, 1.4, 'w')
      );
      break;
    case 21: // 데저트 이글 - Brushed satin chrome frame & triangular full-rib barrel shroud + Picatinny rib + black wraparound grip
      P.push(
        gr('k', 0, 2.0, 13.2, 8.2),
        bx('s', 0.5, 0, 23.5, 3.8),
        pl('s', 0, -6.3, 26.5, -5.4, 26.5, 0, 0, 0),
        sl('m', 0, -5.8, 10.5, 5.6),
        bx('d', 11.0, -6.4, 15.2, 0.9),
        br('d', 26.5, -4.4, 1.2, 3.0),
        bx('k', 9.0, 3.8, 7.5, 1.8),
        pl('s', -2, -4, 1, -6.5, 2.5, -3.5, 0, -2)
      );
      break;
    case 22: // K5 권총 - Anodized dark alloy frame + matte black squared slide + Daewoo contoured checkered grip
      P.push(
        gr('k', 0, 2.0, 11.5, 6.8),
        bx('d', 0.5, 0, 18.2, 3.2),
        sl('k', 0, -4.6, 20.0, 4.6),
        br('m', 20.0, -3.6, 1.0, 2.1),
        bx('k', 7.0, 3.2, 6.0, 1.4),
        sight(18.2, -4.6, 1.1, 1.3, 'w')
      );
      break;

    // ===== 23~30 기관 권총 =====
    case 23: // 글록 18 - Selector switch + compensated barrel slots + 33-round extended polymer mag
      P.push(
        gr('k', 0, 2.0, 11.5, 6.8),
        mg('k', 0, 13.0, 5.4, 10.5, -2.0),
        bx('k', 0, 0, 19.2, 3.2),
        sl('d', 0, -4.8, 21.0, 4.8),
        bx('k', 15.2, -5.2, 3.2, 0.9),
        bx('s', 1.4, -4.1, 2.2, 2.2),
        br('m', 21.0, -3.7, 1.1, 2.2),
        bx('k', 7.0, 3.2, 6.5, 1.5),
        sight(19.2, -4.8, 1.1, 1.3, 'w')
      );
      break;
    case 24: // 베레타 93R - Open slide + ported compensator + folding steel foregrip + 20rd mag
      P.push(
        gr('k', 0, 2.0, 11.5, 7.0),
        mg('k', 0, 13.0, 5.5, 8.5, -2.0),
        bx('d', 0.5, 0, 19.0, 3.2),
        sl('k', 0, -4.5, 14.5, 4.5),
        br('d', 14.5, -4.3, 12.5, 3.0),
        bx('k', 24.0, -4.9, 3.5, 3.9),
        pl('d', 14, 3, 18, 3, 16, 11.2, 12, 11.2),
        bx('k', 7.0, 3.2, 7.5, 1.5),
        pl('k', -2, -4, 1, -6, 2, -3, 0, -1)
      );
      break;
    case 25: // 마우저 M712 슈넬포이어 - Detachable wooden holster stock + blued body + 20rd box mag + broomhandle
      P.push(
        pl('f', -22.5, -1, -4, -1, -2, 3.2, -20.5, 6.5),
        bx('m', -4, -1.5, 3.0, 3.0),
        pl('f', -6, 2, 0, 1, -2, 12, -7, 11),
        bx('d', 0, -4.2, 14.0, 5.2),
        bx('d', 7.0, 1.0, 6.0, 17.5),
        br('d', 14.0, -3.8, 13.5, 2.3),
        ['m', [3, -5.8, 9, -5.8, 9, -4.2, 3, -4.2], 'poly', 'bolt'],
        bx('k', 2.0, 1.0, 4.5, 2.5)
      );
      break;
    case 26: // 스테츠킨 APS - Bakelite holster stock + Bakelite grip + rounded blued slide + 20rd mag
      P.push(
        pl('b', -22, -2, -2, -1, -1, 3.2, -20, 7.2),
        gr('b', 0, 2, 11.5, 6.8),
        bx('d', 0, 0, 20.0, 3.2),
        sl('d', 0, -4.6, 21.5, 4.6),
        br('m', 21.5, -3.7, 1.2, 2.2),
        mg('k', 0, 13.0, 5.4, 6.5, -1.5),
        bx('k', 7.0, 3.2, 6.0, 1.4)
      );
      break;
    case 27: // 스콜피온 Vz.61 - Wood grip + blued upper + forward curved 20rd mag + OVER-TOP folded wire stock w/ hooked front buttplate
      P.push(
        gr('f', 0, 2.0, 10.5, 6.0),
        bx('d', 0, -4.5, 17.8, 5.2),
        br('m', 17.8, -3.5, 6.5, 2.4),
        mg('d', 10.2, 0.7, 4.8, 11.5, 3.2),
        pl('m', -0.5, -4.6, 15.8, -6.2, 16.2, -7.2, -0.5, -5.6),
        bx('d', 14.0, -7.8, 3.2, 2.4),
        bx('k', 5.0, 0.7, 4.5, 2.4)
      );
      break;
    case 28: // 잉그램 MAC-10 - Bare boxy parkerized steel receiver + short threaded barrel + front canvas strap + retracted rear wire loop
      P.push(
        bx('d', 0, -5.0, 20.8, 7.6),
        gr('k', 6.0, 2.6, 11.0, 6.6),
        mg('d', 7.0, 13.0, 4.8, 10.2, -1.0),
        br('m', 20.8, -3.4, 4.6, 2.8),
        bx('k', 23.2, -3.8, 2.2, 3.5),
        bx('t', 16.5, 2.6, 2.0, 7.2),
        bx('m', -3.5, -2.6, 3.5, 1.4),
        bx('k', -4.8, -4.2, 1.6, 5.2),
        bx('k', 1.5, -6.2, 2.5, 1.2)
      );
      break;
    case 29: // HK VP70Z / VP70M - Polymer holster stock + grooved blocky dark slide + deep polymer grip
      P.push(
        pl('k', -22, -2, -1, -1, 0, 4.2, -20, 8.2),
        gr('k', 0, 2.0, 12.0, 7.0),
        bx('k', 0.5, 0, 21.0, 3.5),
        sl('d', 0, -5.0, 22.0, 5.0),
        br('m', 22.0, -3.8, 1.2, 2.2),
        bx('r', -2.0, -1.0, 3.0, 2.0)
      );
      break;
    case 30: // B&T MP9 - Extended side-folding polymer stock + integral foregrip + translucent 30rd mag + rail micro-optic
      P.push(
        pl('k', -16.5, -3.2, -1, -3.2, -1, 1.2, -16.5, 4.2),
        bx('k', 0, -4.6, 22.5, 6.2),
        bx('d', 1.5, -6.0, 19.0, 1.4),
        ...optic(7.0, -6.0, 6.2, 3.0, 'k'),
        gr('k', 3.0, 1.6, 11.0, 6.5),
        mg('w', 4.0, 12.0, 4.5, 9.5, -1.5),
        gr('k', 16.0, 1.6, 8.6, 4.2),
        br('m', 22.5, -3.4, 4.5, 2.4)
      );
      break;

    // ===== 31~38 리볼버 =====
    case 31: // 콜트 싱글 액션 아미 - Case-hardened frame + blued barrel & cylinder + curved walnut plowhandle + ejector rod
      P.push(
        pl('f', -6.5, 2.0, 1.0, 0, 1.0, 13.2, -7.2, 12.2),
        bx('m', 0, -4.0, 4.0, 6.0),
        cyl('d', 4.0, -5.0, 8.5, 8.0),
        br('d', 12.5, -4.0, 16.5, 2.7),
        cyl('m', 12.5, -1.3, 14.0, 1.7),
        pl('k', -1, -4, 1.2, -6.6, 2.6, -4),
        bx('g', 4.0, 3.0, 5.2, 2.2),
        sight(27.5, -4.0, 1.3, 1.2, 'd')
      );
      break;
    case 32: // 콜트 파이슨 - Bright stainless steel + ventilated full-lug rib with 3 vent slots + walnut target grip
      P.push(
        gr('f', -1.0, 1.0, 12.2, 7.2),
        bx('s', 0, -4.0, 4.0, 6.0),
        cyl('s', 4.0, -5.5, 9.0, 9.0),
        br('s', 13.0, -4.5, 16.0, 5.2),
        bx('s', 14.0, -5.6, 14.0, 1.2),
        bx('k', 16.0, -5.4, 2.0, 0.9),
        bx('k', 20.0, -5.4, 2.0, 0.9),
        bx('k', 24.0, -5.4, 2.0, 0.9),
        sight(27.2, -5.6, 1.2, 1.4, 'k')
      );
      break;
    case 33: // S&W 모델 10 - Blued steel service frame + slender tapered 4" barrel + exposed ejector rod + walnut grip
      P.push(
        gr('f', -1.0, 1.0, 11.2, 6.5),
        bx('d', 0, -3.5, 4.0, 5.5),
        cyl('d', 4.0, -5.0, 8.0, 8.0),
        br('d', 12.0, -3.8, 12.5, 2.5),
        cyl('m', 12.0, -1.2, 8.5, 1.4),
        sight(23.2, -3.8, 1.1, 1.2, 'd')
      );
      break;
    case 34: // S&W 모델 29 - Deep blued .44 Magnum half-lug heavy barrel + oversized walnut target grip + red ramp sight
      P.push(
        gr('f', -2.0, 1.0, 13.2, 7.6),
        bx('d', 0, -4.0, 4.0, 6.0),
        cyl('d', 4.0, -6.0, 10.0, 10.0),
        br('d', 14.0, -4.8, 19.5, 3.6),
        bx('d', 14.0, -1.2, 10.5, 2.2),
        sight(31.5, -4.8, 1.6, 1.8, 'r')
      );
      break;
    case 35: // S&W 모델 500 - Massive satin stainless X-frame + full underlug shroud + slotted ported muzzle brake + black Hogue grip
      P.push(
        gr('k', -2.0, 1.0, 14.0, 8.0),
        bx('s', 0, -4.5, 4.5, 7.0),
        cyl('s', 4.5, -6.5, 11.0, 11.5),
        br('s', 15.5, -5.2, 21.5, 6.0),
        bx('k', 32.2, -5.5, 5.2, 6.5),
        bx('d', 33.0, -4.0, 1.2, 3.0),
        bx('d', 35.2, -4.0, 1.2, 3.0),
        sight(31.0, -5.2, 1.4, 1.6, 'k')
      );
      break;
    case 36: // 나강 M1895 - Blued tapered gas-seal cylinder + slender barrel + Bramit suppressor tube
      P.push(
        pl('f', -5.5, 1.0, 1.0, 0, -1.0, 11.2, -6.2, 10.2),
        bx('d', 0, -3.5, 4.0, 5.5),
        cone('d', 4.0, -4.8, 2.8, 12.5, -4.2, 2.2),
        cyl('d', 12.5, -3.5, 12.0, 2.4),
        br('k', 24.5, -4.2, 10.5, 3.8)
      );
      break;
    case 37: // 웨블리 리볼버 - Gunmetal top-break frame + top latch + ribbed barrel + black birdshead grip
      P.push(
        pl('k', -6.5, 2.0, 1.0, 0, 1.0, 11.2, -7.2, 13.2, -9.2, 10.0),
        bx('d', 0, -4.0, 4.0, 6.5),
        cyl('d', 4.0, -5.5, 9.0, 9.2),
        br('d', 13.0, -4.2, 13.5, 3.4),
        pl('m', 13.0, -4.2, 24.0, -4.2, 25.0, -5.8, 15.0, -5.8),
        sight(25.0, -4.2, 1.2, 1.3, 'k')
      );
      break;
    case 38: // 치아파 라이노 - Matte black hexagonal barrel shroud + LOW-BORE bottom barrel + walnut grip + fiber front sight
      P.push(
        gr('f', -1.0, 1.0, 12.0, 7.2),
        bx('k', 0, -5.0, 4.0, 7.5),
        bx('d', 4.0, -6.0, 9.0, 9.5),
        bx('k', 13.0, -5.5, 16.0, 6.2),
        br('m', 13.0, -0.8, 17.5, 2.5),
        bx('m', 16.0, -4.6, 10.0, 1.0),
        sight(27.5, -5.5, 1.2, 1.4, 'r')
      );
      break;

    // ===== 39~51 기관단총 =====
    case 39: // MP18 - Full-length walnut carbine stock + perforated cooling barrel shroud + Luger snail drum
      P.push(
        pl('f', -20.5, -2.0, -2, -3.2, 18.0, -3.2, 18.0, 3.0, -2, 3.0, -18.5, 9.2, -21.5, 7.0),
        bx('d', 2.0, -5.5, 18.0, 4.5),
        br('d', 20.0, -5.0, 19.5, 3.8),
        bx('k', 22.5, -4.2, 2.2, 2.0),
        bx('k', 27.5, -4.2, 2.2, 2.0),
        bx('k', 32.5, -4.2, 2.2, 2.0),
        cyl('k', 11.0, 2.0, 9.2, 9.2),
        mg('d', 13.0, 3.0, 4.2, 9.0, 2.0),
        sight(38.0, -5.0, 1.3, 1.4, 'k')
      );
      break;
    case 40: // 톰슨 M1928 - Walnut buttstock, grip & vertical foregrip + blued finned barrel + Cutts compensator + 50rd drum
      P.push(
        pl('f', -20.5, -2.0, -2, -3.2, -2, 4.2, -20.5, 9.2),
        bx('d', 0, -5.0, 22.0, 6.5),
        bx('k', 3.0, -6.4, 3.0, 1.4),
        br('k', 22.0, -4.2, 16.5, 2.9),
        bx('d', 24.0, -4.6, 1.2, 3.8),
        bx('d', 27.0, -4.6, 1.2, 3.8),
        bx('d', 30.0, -4.6, 1.2, 3.8),
        bx('k', 38.5, -4.7, 4.2, 3.9),
        gr('f', 0, 1.5, 11.0, 6.5),
        gr('f', 23.5, 1.0, 9.2, 5.5),
        cyl('k', 9.0, 1.5, 11.2, 11.2),
        sight(40.5, -4.7, 1.3, 1.4, 'k')
      );
      break;
    case 41: // MP40 - Underfolded steel wire stock + blued cylindrical receiver + dark Bakelite lower + resting bar + 32rd stick mag
      P.push(
        pl('m', -17.5, -2.2, 0, -2.2, 0, 0.2, -17.5, 1.2),
        bx('d', -19.5, -4.2, 2.8, 8.2),
        cyl('d', 0, -4.5, 22.5, 6.0),
        bx('b', 7.5, 1.5, 14.5, 2.6),
        br('d', 22.5, -3.5, 14.5, 2.4),
        bx('k', 23.0, -1.0, 10.5, 2.0),
        gr('k', 0, 1.5, 11.0, 6.2),
        mg('k', 12.0, 1.5, 4.8, 16.5, 0),
        sight(35.2, -3.5, 1.5, 1.4, 'k')
      );
      break;
    case 42: // PPSh-41 - Birch wood stock + perforated barrel shroud + iconic angled stamped compensator + 71rd drum
      P.push(
        pl('f', -20.5, -2.0, -2, -3.2, 18.0, -3.2, 16.0, 3.0, -2, 4.0, -18.0, 9.2, -21.0, 7.0),
        cyl('d', 2.0, -5.5, 16.0, 4.5),
        br('d', 18.0, -5.4, 18.5, 4.5),
        bx('k', 21.0, -4.2, 3.0, 2.0),
        bx('k', 26.0, -4.2, 3.0, 2.0),
        bx('k', 31.0, -4.2, 3.0, 2.0),
        pl('d', 36.5, -5.4, 39.8, -5.4, 37.5, -0.8, 36.5, -0.8),
        cyl('k', 8.5, 2.0, 13.5, 13.5),
        sight(35.0, -5.4, 1.2, 1.3, 'k')
      );
      break;
    case 43: // 스텐 기관단총 - Tubular steel T-stock + pipe receiver + perforated barrel jacket + side-feed mag housing
      P.push(
        bx('m', -18.5, -2.0, 18.5, 2.0),
        bx('d', -20.5, -4.0, 3.0, 8.0),
        cyl('d', 0, -4.5, 22.0, 4.8),
        bx('k', 22.0, -4.4, 7.2, 4.2),
        bx('d', 23.0, -3.8, 2.0, 1.8),
        bx('d', 26.2, -3.8, 2.0, 1.8),
        br('m', 22.0, -3.4, 12.5, 2.3),
        bx('k', 9.0, 0.3, 12.0, 3.2),
        mg('k', 12.5, 2.2, 4.2, 11.5, 0),
        gr('k', 1.0, 0.5, 10.0, 5.5),
        sight(33.0, -3.4, 1.3, 1.2, 'k')
      );
      break;
    case 44: // 우지 - Stamped steel rectangular receiver + folding stock + ribbed handguard + grip-fed 32rd mag
      P.push(
        pl('d', -16.5, -3.2, 0, -3.2, 0, 2.0, -16.5, 5.2),
        bx('d', 0, -5.0, 22.0, 7.5),
        bx('k', 11.0, 2.5, 10.5, 3.0),
        br('m', 22.0, -3.5, 7.5, 2.6),
        gr('k', 4.0, 2.5, 11.0, 6.5),
        mg('k', 5.0, 13.0, 4.6, 10.2, 0),
        bx('k', 3.0, -6.4, 3.5, 1.4),
        sight(20.0, -5.0, 1.4, 1.4, 'k')
      );
      break;
    case 45: // HK MP5 - Extended A3 sliding wire stock + slim tropical polymer handguard + hooded sight + curved 30rd mag
      P.push(
        pl('m', -17.5, -2.5, 0, -2.5, 0, 0, -17.5, 0),
        bx('k', -19.5, -4.2, 2.5, 7.5),
        bx('d', 0, -5.0, 22.0, 7.0),
        bx('k', 16.0, -3.2, 13.0, 5.0),
        br('m', 29.0, -3.6, 8.5, 2.5),
        gr('k', 0, 2.0, 11.0, 6.5),
        mg('k', 10.0, 2.0, 4.8, 15.5, 4.0),
        bx('k', 28.5, -5.8, 2.5, 2.8),
        bx('k', 2.0, -6.2, 2.6, 1.2)
      );
      break;
    case 46: // HK MP5K - Flat rear receiver endcap w/ sling ring + stubby upper + vertical K-foregrip w/ handstop + flush muzzle
      P.push(
        bx('k', -2.8, -4.0, 2.8, 7.2),
        bx('d', -4.2, -1.5, 1.4, 2.2),
        bx('d', 0, -5.0, 15.8, 7.0),
        bx('k', 14.5, -3.4, 7.8, 5.2),
        br('m', 22.3, -3.5, 1.8, 2.3),
        gr('k', 0, 2.0, 11.0, 6.4),
        mg('k', 9.2, 2.0, 4.6, 14.5, 3.5),
        gr('k', 16.8, 1.8, 8.6, 4.4),
        bx('k', 19.6, -5.6, 2.2, 2.4),
        bx('k', 2.0, -6.2, 2.4, 1.2)
      );
      break;
    case 47: // HK UMP45 - Folding skeletal polymer stock + vented polymer upper + straight .45 stick mag
      P.push(
        pl('k', -17.5, -4.2, 0, -4.2, 0, 2.2, -15.5, 5.2),
        bx('k', 0, -5.5, 24.5, 8.0),
        bx('d', 1.5, -6.8, 21.5, 1.3),
        ...optic(7.5, -6.8, 6.5, 3.0, 'k'),
        br('m', 24.5, -3.5, 7.5, 2.6),
        gr('k', 0, 2.5, 11.5, 6.5),
        mg('k', 11.0, 2.5, 5.2, 17.0, 0)
      );
      break;
    case 48: // FN P90 - Sculpted thumbhole bullpup polymer shell + translucent top horizontal 50rd mag + integrated optic bridge
      P.push(
        pl('k', -16.5, -4.0, 22.0, -4.0, 26.5, 0, 26.5, 5.2, -16.5, 6.0),
        bx('w', -10.0, -7.0, 26.0, 3.0),
        bx('t', -8.0, -6.4, 21.0, 1.6),
        bx('k', 21.5, -7.4, 4.8, 3.4),
        bx('w', 22.4, -6.8, 1.4, 1.8),
        br('m', 26.5, -2.6, 4.0, 2.4),
        gr('k', 6.0, 4.0, 9.2, 6.5),
        bx('k', -16.5, -2.0, 3.0, 8.2)
      );
      break;
    case 49: // HK MP7 - Retractable steel rail stock + flip-up sights + folding foregrip + 40rd stick mag
      P.push(
        bx('m', -14.5, -2.5, 14.5, 1.6),
        bx('k', -16.5, -4.2, 2.5, 7.2),
        bx('k', 0, -5.0, 23.0, 6.5),
        bx('d', 1.0, -6.2, 21.5, 1.2),
        ...optic(8.0, -6.2, 6.0, 2.8, 'k'),
        gr('k', 3.0, 1.5, 11.5, 6.8),
        mg('k', 4.0, 13.0, 4.5, 9.2, -1.0),
        gr('k', 17.0, 1.5, 8.2, 4.2),
        br('m', 23.0, -3.5, 5.5, 2.3)
      );
      break;
    case 50: // 크리스 벡터 - Dropped Super V recoil housing + angled Glock magwell + full top rail + reflex optic
      P.push(
        pl('k', -16.5, -3.6, 0, -3.6, 0, 1.2, -15.5, 5.2),
        bx('k', 0, -5.5, 24.5, 6.5),
        pl('d', 7.0, 1.0, 23.5, 1.0, 18.5, 12.5, 10.0, 12.5),
        mg('k', 11.0, 11.0, 5.0, 11.2, -3.0),
        gr('k', 0, 1.0, 11.2, 6.5),
        br('m', 24.5, -3.5, 6.5, 2.6),
        bx('d', 2.0, -6.8, 20.5, 1.3),
        ...optic(7.0, -6.8, 6.5, 3.0, 'k')
      );
      break;
    case 51: // K1A - Wire collapsible stock + ribbed tubular handguard + slotted 3-prong flash suppressor + aluminum mag
      P.push(
        bx('m', -14.5, -2.0, 14.5, 1.5),
        bx('k', -16.5, -4.0, 2.5, 7.0),
        bx('d', 0, -5.0, 18.0, 7.0),
        cyl('k', 18.0, -4.5, 13.5, 5.5),
        br('m', 31.5, -3.4, 5.0, 2.1),
        ...fh(36.5, -3.8, 3.6, 2.9, 'k'),
        gr('k', 0, 2.0, 11.0, 6.5),
        mg('m', 10.0, 2.0, 5.5, 14.2, 2.0),
        pl('k', 31.0, -3.5, 34.0, -3.5, 33.0, -8.0, 31.5, -8.0)
      );
      break;

    // ===== 64~88 소총 =====
    // ===== 52~63 산탄총 =====
    case 52: // 더블 배럴 산탄총 (소드오프) - Side-by-side short twin steel barrels, walnut sawed-off bird's-head grip, double exposed hammers, top break lever
      P.push(
        pl('f', -11.5, 4.2, -3.5, 1.0, 4.8, 0.8, 4.5, 4.8, -5.8, 10.6, -12.2, 8.8),
        bx('d', 4.5, -2.6, 7.2, 5.2),
        pl('s', 4.0, -3.4, 7.4, -3.4, 6.2, -2.6, 4.0, -2.6),
        pl('k', 3.4, -4.6, 5.2, -4.6, 6.2, -2.6, 4.2, -2.6),
        pl('m', 1.8, -4.1, 3.6, -4.1, 4.8, -2.6, 3.0, -2.6),
        bx('k', 5.8, 2.6, 4.8, 2.0),
        br('m', 11.7, -3.2, 24.5, 2.5),
        br('d', 11.7, -1.2, 24.5, 2.4),
        bx('s', 11.7, -3.5, 24.5, 0.7),
        bx('f', 12.2, 1.0, 12.6, 3.4),
        bx('d', 23.8, -3.4, 1.8, 4.8),
        sight(35.0, -3.5, 0.9, 1.1, 'g')
      );
      break;
    case 53: // 윈체스터 M1887 - Iconic western rolling-block lever-action shotgun, walnut stock, rounded steel receiver, large loop lever, 5rd under-tube
      P.push(
        pl('f', -25.5, 2.0, -5.0, 1.2, 3.6, 0.4, 2.0, 6.2, -7.8, 7.2, -25.0, 11.8),
        bx('k', -26.2, 1.8, 1.4, 10.2),
        bx('s', 2.4, -2.8, 12.6, 6.4),
        cyl('d', 3.4, -3.3, 10.2, 1.8),
        pl('s', 1.8, 3.2, 6.4, 3.2, 8.2, 9.2, 2.0, 10.4, 0.4, 8.2, 2.4, 4.6),
        pl('k', 3.2, 4.2, 5.6, 4.2, 6.8, 8.2, 3.0, 9.0, 1.8, 7.6),
        br('k', 15.0, -2.8, 34.0, 2.8),
        cyl('d', 15.0, 0.4, 23.5, 2.6),
        bx('s', 37.6, -2.8, 1.6, 6.0),
        bx('f', 15.6, 0.0, 10.5, 3.2),
        sight(47.2, -2.8, 1.1, 1.2, 'g')
      );
      break;
    case 54: // 레밍턴 M870 - Classic blued steel receiver, walnut stock & ribbed corn-cob pump forend, long cylindrical barrel & under-tube
      P.push(
        pl('f', -25.5, 1.8, -4.5, 1.2, 2.6, 0.2, 1.5, 6.2, -7.2, 7.2, -25.0, 11.4),
        bx('k', -26.4, 1.6, 1.5, 10.0),
        bx('d', 1.8, -3.2, 14.5, 5.8),
        bx('s', 7.2, -2.2, 6.8, 2.3),
        bx('k', 4.0, 2.6, 5.2, 2.4),
        br('k', 16.3, -3.2, 35.5, 2.6),
        cyl('d', 16.3, 0.0, 26.8, 2.4),
        bx('m', 41.2, -3.2, 1.8, 5.6),
        bx('f', 21.5, -0.4, 14.5, 4.2),
        bx('b', 23.0, 0.0, 11.5, 3.6),
        sight(50.2, -3.2, 1.1, 1.2, 'g')
      );
      break;
    case 55: // 모스버그 590A1 - Heavy parkerized barrel, perforated heat shield, extended 8-shell mag tube, bayonet lug, bead sight & tang safety
      P.push(
        pl('k', -25.0, 1.6, -4.5, 1.0, 2.4, 0.0, 1.8, 6.0, -7.2, 7.0, -24.8, 11.2),
        bx('d', -25.9, 1.5, 1.4, 9.8),
        bx('d', 1.8, -3.6, 15.0, 6.2),
        bx('m', 7.8, -2.5, 6.6, 2.3),
        bx('s', -0.2, -3.8, 2.4, 0.9),
        bx('k', 4.0, 2.6, 5.6, 2.6),
        br('k', 16.8, -3.4, 34.0, 2.8),
        bx('d', 17.4, -3.9, 25.0, 1.8),
        bx('m', 19.0, -3.4, 1.8, 0.9),
        bx('m', 23.0, -3.4, 1.8, 0.9),
        bx('m', 27.0, -3.4, 1.8, 0.9),
        bx('m', 31.0, -3.4, 1.8, 0.9),
        bx('m', 35.0, -3.4, 1.8, 0.9),
        bx('m', 39.0, -3.4, 1.8, 0.9),
        cyl('d', 16.8, -0.2, 33.2, 2.5),
        bx('k', 46.8, -3.5, 2.6, 6.6),
        bx('k', 22.0, -0.6, 14.5, 4.4),
        sight(48.8, -3.6, 1.4, 1.6, 'w'),
        sight(2.4, -3.6, 1.3, 2.0, 'k')
      );
      break;
    case 56: // SPAS-12 - Iconic boxy perforated heat shield, folded top-mounted steel hook stock, chunky angled pump forend & pistol grip
      P.push(
        gr('k', -1.8, 1.8, 10.6, 6.2),
        bx('d', 3.4, 2.6, 5.2, 2.4),
        bx('k', 0.8, -3.8, 16.2, 6.6),
        bx('s', 8.2, -2.5, 6.6, 2.4),
        // Folded top metal stock & signature hook
        bx('d', -0.4, -5.8, 30.5, 1.8),
        bx('m', -1.4, -5.4, 2.8, 2.0),
        pl('k', 28.5, -5.8, 32.0, -5.8, 32.8, -9.2, 27.6, -9.6, 28.0, -7.8, 30.4, -7.8),
        // Square ventilated shroud & heavy pump
        br('k', 17.0, -3.2, 27.5, 2.8),
        bx('d', 17.0, -3.8, 24.5, 4.2),
        bx('k', 19.2, -2.8, 2.2, 1.6),
        bx('k', 23.2, -2.8, 2.2, 1.6),
        bx('k', 27.2, -2.8, 2.2, 1.6),
        bx('k', 31.2, -2.8, 2.2, 1.6),
        bx('k', 35.2, -2.8, 2.2, 1.6),
        cyl('d', 17.0, 0.2, 26.8, 2.4),
        bx('k', 18.8, 0.0, 15.8, 4.8),
        bx('d', 20.5, 1.2, 12.6, 2.6),
        sight(42.6, -3.2, 2.0, 1.6, 'k'),
        sight(3.5, -3.8, 1.8, 2.2, 'k')
      );
      break;
    case 57: // 베넬리 M4 (M1014) - Telescoping pistol-grip stock, Picatinny top rail with ghost-ring sight, cylindrical extended 7rd tube
      P.push(
        pl('k', -24.5, 1.2, -16.2, 0.8, -15.4, 8.8, -24.8, 10.6),
        bx('d', -25.4, 1.0, 1.4, 9.8),
        bx('m', -16.2, 1.6, 15.8, 2.8),
        gr('k', -2.0, 1.6, 10.8, 6.4),
        bx('k', 0.8, -3.4, 16.5, 6.0),
        bx('d', 2.0, -4.4, 13.5, 1.0),
        bx('s', 8.0, -2.2, 6.6, 2.3),
        bx('k', 3.8, 2.6, 5.2, 2.2),
        br('k', 17.3, -3.0, 32.5, 2.6),
        cyl('d', 17.3, 0.0, 31.8, 2.5),
        bx('k', 17.5, -0.8, 15.5, 4.2),
        bx('d', 31.5, -3.2, 1.6, 6.0),
        bx('k', 47.2, -3.2, 1.8, 5.8),
        sight(47.2, -3.2, 2.4, 1.8, 'k'),
        sight(4.2, -4.4, 2.2, 2.4, 'k')
      );
      break;
    case 58: // 켈텍 KSG - Compact boxy bullpup polymer body, dual side-by-side under-tubes (14+1), top rail, downward-angled pump forend
      P.push(
        bx('k', -16.5, -2.8, 28.5, 8.6),
        bx('d', -17.8, -2.6, 2.2, 10.8),
        bx('k', -13.5, 5.2, 10.2, 2.8),
        gr('k', 2.4, 5.0, 8.6, 5.6),
        bx('d', 5.2, 5.6, 4.8, 2.4),
        bx('m', -8.0, -4.0, 26.5, 1.2),
        br('k', 12.0, -2.6, 17.5, 2.8),
        cyl('d', 12.0, 0.2, 16.8, 2.8),
        cyl('m', 12.0, 2.8, 16.8, 2.6),
        bx('k', 13.5, 0.2, 12.2, 5.6),
        bx('d', 27.6, -2.8, 2.0, 8.4),
        ...optic(2.0, -4.0, 7.2, 3.4, 'k'),
        sight(27.0, -2.8, 1.8, 1.4, 'k'),
        sight(-9.5, -2.8, 1.6, 1.8, 'k')
      );
      break;
    case 59: // DP-12 - Heavy twin-barrel bullpup aluminum pump shotgun with integrated vertical foregrip and dual under-tubes
      P.push(
        bx('d', -17.5, -3.2, 31.0, 9.6),
        bx('k', -19.0, -3.0, 2.4, 11.4),
        bx('m', -10.5, -4.4, 30.5, 1.3),
        gr('k', 2.6, 5.8, 8.8, 6.0),
        bx('k', -12.5, 5.8, 11.8, 3.2),
        // Twin stacked/parallel barrels & dual tubes
        br('k', 13.5, -3.0, 19.5, 3.2),
        br('d', 13.5, -0.4, 19.5, 2.8),
        cyl('d', 13.5, 2.4, 18.8, 2.8),
        cyl('m', 13.5, 4.4, 18.8, 2.4),
        bx('k', 15.0, 1.2, 12.5, 5.6),
        // Signature vertical front pump grip
        gr('k', 18.5, 6.6, 7.2, 4.6),
        bx('m', 30.6, -3.2, 2.6, 9.4),
        ...optic(3.0, -4.4, 7.8, 3.6, 'k'),
        sight(30.4, -3.2, 2.0, 1.6, 'k')
      );
      break;
    case 60: // 사이가-12 (Saiga-12) - AK-pattern heavy receiver, classic AK stock & curved selector, massive 8rd box magazine
      P.push(
        pl('k', -24.5, 0.2, -5.5, -0.6, -5.5, 4.6, -24.5, 8.8),
        bx('d', -25.4, 0.0, 1.5, 9.0),
        gr('k', -3.0, 4.2, 9.4, 5.8),
        bx('d', -4.2, -2.8, 20.5, 7.2),
        bx('k', -4.0, -3.8, 19.8, 1.6),
        bx('m', 6.2, -1.8, 6.8, 2.8),
        bx('k', 2.2, 4.4, 4.8, 2.2),
        // Massive thick 12ga box magazine
        mg('k', 9.2, 4.2, 6.8, 15.2, 2.6),
        bx('d', 11.4, 18.4, 7.4, 1.6),
        // Thick shotgun handguard, gas block & heavy barrel
        bx('k', 16.3, -1.2, 14.5, 5.4),
        bx('d', 30.8, -3.0, 3.4, 4.6),
        br('k', 16.3, -2.6, 33.5, 2.9),
        bx('m', 48.2, -2.8, 2.6, 3.4),
        sight(47.2, -2.8, 2.0, 1.4, 'k'),
        sight(13.8, -3.8, 1.6, 2.4, 'd')
      );
      break;
    case 61: // Origin-12 - AR-style collapsible stock, huge blocky ejection port, M-LOK rail handguard, 20rd circular drum mag
      P.push(
        pl('k', -21.5, -2.4, -10.0, -2.4, -10.0, 5.6, -18.5, 7.8, -21.5, 7.8),
        bx('d', -10.0, -2.2, 8.2, 2.8),
        gr('k', -2.8, 4.0, 9.2, 5.6),
        bx('k', -2.0, -3.8, 20.5, 8.0),
        bx('m', -1.8, -4.8, 34.0, 1.1),
        bx('s', 6.5, -2.6, 9.8, 3.8),
        // Heavy M-LOK rail handguard
        bx('d', 18.5, -3.8, 16.5, 6.8),
        bx('k', 20.2, -2.0, 2.8, 1.4),
        bx('k', 24.8, -2.0, 2.8, 1.4),
        bx('k', 29.4, -2.0, 2.8, 1.4),
        br('k', 35.0, -2.4, 8.5, 3.0),
        bx('d', 42.2, -2.8, 3.2, 3.8),
        // Large 20rd circular drum magazine
        cyl('k', 9.0, 4.0, 11.2, 11.2),
        cyl('d', 10.6, 5.6, 8.0, 8.0),
        ...optic(1.0, -4.8, 7.5, 3.4, 'k'),
        sight(33.2, -4.8, 1.8, 1.6, 'k')
      );
      break;
    case 62: // USAS-12 - Iconic massive M16-style carry handle, chunky boxy Daewoo polymer body, 20rd round drum magazine
      P.push(
        pl('k', -22.5, -2.4, -2.5, -2.8, -2.5, 4.8, -22.5, 8.6),
        bx('d', -23.5, -2.6, 1.5, 11.4),
        gr('k', -2.2, 4.2, 9.6, 6.0),
        bx('k', -2.5, -3.8, 31.5, 8.4),
        bx('d', 16.0, -2.8, 11.5, 5.6),
        bx('k', 17.5, -1.6, 2.0, 2.8),
        bx('k', 21.0, -1.6, 2.0, 2.8),
        bx('k', 24.5, -1.6, 2.0, 2.8),
        // Signature oversized rectangular carry handle
        bx('k', -0.5, -8.2, 23.5, 2.2),
        bx('k', -0.5, -6.4, 3.8, 2.8),
        bx('k', 19.2, -6.4, 3.8, 2.8),
        bx('m', 7.5, -2.6, 7.8, 2.6),
        br('k', 29.0, -2.6, 14.5, 3.2),
        bx('d', 42.2, -3.0, 2.6, 4.0),
        // Huge 20rd drum magazine
        cyl('k', 9.0, 4.6, 12.2, 12.2),
        cyl('m', 10.8, 6.4, 8.6, 8.6),
        sight(26.2, -3.8, 3.6, 2.2, 'k')
      );
      break;
    case 63: // AA-12 - Smooth monolithic stainless-gray/silver polymer boxy housing, integrated vertical rear butt, huge 20-32rd drum
      P.push(
        // Monolithic smooth gray-silver box body
        bx('s', -20.5, -3.4, 48.5, 8.2),
        bx('m', -21.8, -3.4, 2.2, 13.8),
        bx('s', -20.5, 4.8, 18.0, 4.6),
        gr('m', -1.8, 4.6, 9.6, 6.2),
        bx('d', 4.4, 4.8, 5.2, 2.6),
        bx('k', 10.2, -2.4, 6.2, 2.6),
        bx('d', 20.5, -3.6, 7.8, 8.4),
        // Thick short heavy barrel protruding from front shroud
        br('k', 28.0, -2.2, 13.5, 3.4),
        bx('d', 40.4, -2.4, 2.4, 3.8),
        // Massive 20rd circular drum mag
        cyl('k', 9.0, 4.8, 12.8, 12.8),
        cyl('s', 10.8, 6.6, 9.2, 9.2),
        bx('d', 13.5, 9.2, 3.8, 4.0),
        // Low-profile top rail & iron sights
        bx('d', -4.0, -4.4, 29.0, 1.0),
        sight(25.2, -3.4, 2.6, 2.0, 'k'),
        sight(-1.5, -4.4, 2.4, 2.4, 'k')
      );
      break;
    case 64: // 모신나강 M1891/30 - Long reddish-brown birch stock + straight bolt + brass barrel bands + hooded post
      P.push(
        pl('b', -23.0, -2.0, -3.0, -3.2, 34.0, -3.2, 34.0, 2.5, -3.0, 3.0, -19.5, 9.2, -24.0, 7.0),
        bx('g', 14.0, -3.4, 1.5, 6.0),
        bx('g', 28.5, -3.4, 1.5, 5.8),
        cyl('d', 1.0, -4.8, 14.5, 3.0),
        br('m', 15.5, -4.3, 33.5, 2.1),
        bx('s', 6.0, -5.5, 3.2, 2.2),
        bx('k', 10.0, 2.5, 8.2, 3.6),
        bx('k', 45.5, -6.6, 2.6, 2.5)
      );
      break;
    case 65: // 마우저 Kar98k - Dark walnut stock with silver bolt disassembly disk + bent bolt handle + cleaning rod
      P.push(
        pl('f', -21.5, -2.0, -3.0, -3.2, 30.5, -3.2, 30.5, 2.5, -3.0, 3.0, -19.0, 9.2, -22.5, 7.0),
        cyl('d', 1.0, -4.8, 14.0, 3.0),
        br('m', 15.0, -4.3, 26.5, 2.1),
        bx('s', -11.0, 1.0, 2.6, 2.6),
        pl('s', 6.0, -4.5, 9.0, -4.5, 10.0, -1.0, 7.0, -1.0),
        bx('d', 30.5, -1.5, 8.0, 1.1),
        sight(39.5, -4.3, 1.5, 1.4, 'k')
      );
      break;
    case 66: // 리-엔필드 No.4 Mk I - Full-length British walnut stock + brass buttplate + stubby nose muzzle + 10rd box mag
      P.push(
        pl('f', -21.5, -2.0, -3.0, -3.2, 36.5, -3.2, 36.5, 2.4, -3.0, 3.0, -19.0, 9.2, -22.5, 7.0),
        bx('g', -22.0, -2.2, 1.5, 9.2),
        cyl('d', 1.0, -4.8, 13.5, 3.0),
        br('m', 36.5, -4.1, 5.5, 2.1),
        bx('m', 22.0, -3.5, 2.2, 6.0),
        bx('k', 8.0, 2.4, 8.0, 6.2),
        sight(36.5, -4.1, 1.6, 1.4, 'k')
      );
      break;
    case 67: // M1 가랜드 - En-bloc clip receiver + rich walnut stock + full-length underbarrel gas cylinder
      P.push(
        pl('f', -21.5, -2.0, -3.0, -3.2, 28.5, -3.2, 28.5, 2.5, -3.0, 3.0, -19.0, 9.2, -22.5, 7.0),
        bx('d', 0, -5.0, 14.5, 3.2),
        br('m', 14.5, -4.3, 25.5, 2.1),
        cyl('d', 28.5, -2.2, 9.5, 1.8),
        bx('s', 5.0, -5.6, 4.2, 1.6),
        sight(37.5, -4.3, 1.5, 1.5, 'k')
      );
      break;
    case 68: // M1 카빈 - Lightweight walnut carbine stock with oval sling cutout + slim 15rd straight mag
      P.push(
        pl('f', -18.5, -2.0, -2.0, -3.1, 22.5, -3.1, 22.5, 2.2, -2.0, 3.0, -17.0, 8.0, -19.5, 6.0),
        bx('k', -15.5, 0.2, 4.2, 2.6),
        bx('d', 0, -4.6, 12.5, 3.0),
        br('m', 12.5, -4.0, 19.5, 2.0),
        mg('k', 8.0, 2.2, 4.8, 11.2, 0),
        sight(30.2, -4.0, 1.3, 1.4, 'k')
      );
      break;
    case 69: // SKS - Laminated stock + bright silver bolt carrier + integral 10rd hinged box + folded blade bayonet
      P.push(
        pl('f', -20.5, -2.0, -2.0, -3.2, 26.5, -3.2, 26.5, 2.5, -2.0, 3.0, -18.0, 9.2, -21.5, 7.0),
        bx('s', 2.0, -4.8, 12.5, 3.0),
        br('m', 14.5, -4.2, 24.5, 2.1),
        pl('k', 8.0, 2.5, 15.5, 2.5, 14.5, 6.8, 9.0, 6.2),
        pl('s', 20.0, -1.0, 35.5, -1.0, 34.5, 1.0, 20.0, 1.0),
        sight(37.0, -4.2, 1.4, 1.4, 'k')
      );
      break;
    case 70: // StG44 - Straight-line wood stock + stamped long steel shroud + iconic long curved 30rd mag
      P.push(
        pl('f', -20.5, -2.0, -1.0, -3.2, -1.0, 4.0, -20.5, 8.2),
        bx('d', 0, -5.2, 22.0, 6.6),
        cyl('k', 22.0, -4.4, 14.5, 4.5),
        br('m', 36.5, -3.5, 7.5, 2.1),
        gr('k', 0, 1.6, 11.0, 6.5),
        mg('d', 11.0, 1.6, 5.5, 16.5, 5.0),
        pl('k', 35.0, -3.5, 37.5, -3.5, 37.0, -7.8, 35.2, -7.8)
      );
      break;
    case 71: // AK-47 - Milled receiver + smooth hardwood stock/handguard + curved steel 7.62 mag + muzzle nut
      P.push(
        pl('f', -20.5, -2.5, -1.0, -3.2, -1.0, 3.0, -20.5, 8.2),
        bx('d', 0, -5.2, 20.5, 7.2),
        bx('f', 20.5, -4.0, 14.0, 5.2),
        cyl('k', 20.5, -5.4, 11.5, 2.0),
        br('m', 34.5, -3.4, 9.5, 2.1),
        bx('k', 44.0, -3.8, 1.8, 2.8),
        pl('k', 38.5, -3.4, 40.5, -3.4, 40.0, -7.8, 38.5, -7.8),
        gr('f', 0, 2.0, 11.0, 6.5),
        mg('d', 10.0, 2.0, 5.6, 16.5, 4.5),
        bx('m', 34.5, -1.2, 8.5, 0.9)
      );
      break;
    case 72: // AKM - Laminated reddish wood palm-swell handguard + 45° slant-cut muzzle brake + ribbed steel/Bakelite mag
      P.push(
        pl('b', -20.5, -2.5, -1.0, -3.2, -1.0, 3.0, -20.5, 8.2),
        bx('d', 0, -5.2, 20.5, 7.2),
        bx('b', 20.5, -4.1, 14.2, 5.4),
        cyl('k', 20.5, -5.4, 11.5, 2.0),
        br('m', 34.7, -3.4, 9.3, 2.1),
        pl('k', 44.0, -3.8, 46.8, -4.3, 45.2, -1.0, 44.0, -1.0),
        pl('k', 38.5, -3.4, 40.5, -3.4, 40.0, -7.8, 38.5, -7.8),
        gr('k', 0, 2.0, 11.0, 6.5),
        mg('b', 10.0, 2.0, 5.6, 16.5, 4.5),
        bx('m', 34.7, -1.2, 8.5, 0.9)
      );
      break;
    case 73: // AK-74 - Plum/Bakelite stock & forend + orange Bakelite 5.45 mag + iconic 2-chamber Zig-Zag muzzle brake
      P.push(
        pl('b', -20.5, -2.5, -1.0, -3.2, -1.0, 3.0, -20.5, 8.2),
        bx('d', 0, -5.2, 20.5, 7.2),
        bx('b', 20.5, -4.0, 14.0, 5.2),
        cyl('k', 20.5, -5.4, 11.5, 2.0),
        br('m', 34.5, -3.4, 9.5, 2.1),
        bx('k', 44.0, -4.2, 5.8, 3.6),
        bx('d', 45.4, -3.8, 1.4, 2.8),
        pl('k', 38.5, -3.4, 40.5, -3.4, 40.0, -7.8, 38.5, -7.8),
        gr('b', 0, 2.0, 11.0, 6.5),
        mg('b', 10.0, 2.0, 5.5, 16.2, 3.8),
        bx('m', 34.5, -1.2, 8.5, 0.9)
      );
      break;
    case 74: // AK-12 - Telescoping black polymer stock + free-float railed handguard + full top rail + windowed black mag
      P.push(
        pl('k', -20.0, -3.5, -1.0, -3.5, -1.0, 2.0, -18.0, 6.2, -20.0, 6.2),
        bx('d', 0, -5.2, 20.5, 7.2),
        bx('k', 20.5, -4.6, 15.0, 5.8),
        bx('k', 1.0, -6.5, 34.0, 1.3),
        ...optic(8.0, -6.5, 6.5, 3.0, 'k'),
        br('m', 35.5, -3.4, 8.5, 2.1),
        bx('k', 44.0, -4.2, 5.4, 3.6),
        pl('k', 38.5, -3.4, 40.5, -3.4, 40.0, -7.8, 38.5, -7.8),
        gr('k', 0, 2.0, 11.0, 6.5),
        mg('k', 10.0, 2.0, 5.6, 16.2, 3.8),
        bx('w', 12.2, 8.0, 1.4, 6.2)
      );
      break;
    case 75: // M16A1 - Fixed A1 black stock + fixed carry handle + triangular ribbed A1 handguard + 20rd straight aluminum mag
      P.push(
        pl('k', -20.5, -3.0, -2.0, -3.5, -2.0, 2.5, -20.5, 7.8),
        bx('d', 0, -5.0, 19.0, 7.5),
        bx('d', 2.0, -8.2, 14.0, 3.2),
        pl('k', 19.0, -4.4, 38.5, -3.5, 38.5, 1.5, 19.0, 2.4),
        br('m', 38.5, -3.2, 10.5, 2.0),
        ...fh(49.0, -3.8, 3.4, 3.1, 'k'),
        pl('k', 40.3, -3.2, 42.3, -3.2, 41.8, -8.2, 40.3, -8.2),
        gr('k', 0, 2.5, 11.0, 6.5),
        mg('m', 10.0, 2.5, 5.4, 9.8, 0)
      );
      break;
    case 76: // M16A4 - Fixed A2 stock + quad Picatinny KAC handguard + ACOG optic + 30rd curved STANAG mag
      P.push(
        pl('k', -20.5, -3.0, -2.0, -3.5, -2.0, 2.5, -20.5, 7.8),
        bx('d', 0, -5.0, 19.0, 7.5),
        bx('k', 1.0, -6.5, 37.5, 1.5),
        bx('d', 19.0, -4.6, 19.5, 5.8),
        ...optic(5.0, -6.5, 7.6, 3.4, 'k'),
        br('m', 38.5, -3.2, 10.5, 2.0),
        ...fh(49.0, -3.8, 3.4, 3.1, 'k'),
        pl('k', 40.3, -3.2, 42.3, -3.2, 41.8, -8.2, 40.3, -8.2),
        gr('k', 0, 2.5, 11.0, 6.5),
        mg('m', 10.0, 2.5, 5.5, 13.8, 1.8)
      );
      break;
    case 77: // M4A1 카빈 - Collapsible waffle stock + short quad rail + PEQ laser + CCO optic + vertical grip + step-cut barrel
      P.push(
        pl('k', -19.5, -3.5, -2.0, -3.5, -2.0, 2.0, -17.5, 6.8, -19.5, 6.8),
        bx('d', 0, -5.0, 19.0, 7.5),
        bx('k', 1.0, -6.5, 31.5, 1.5),
        bx('d', 19.0, -4.6, 13.5, 5.8),
        ...optic(5.0, -6.5, 6.8, 3.2, 'k'),
        bx('t', 25.0, -6.2, 5.5, 1.6),
        br('m', 32.5, -3.2, 8.5, 2.0),
        ...fh(41.0, -3.8, 3.4, 3.1, 'k'),
        pl('k', 34.3, -3.2, 36.3, -3.2, 35.8, -8.2, 34.3, -8.2),
        gr('k', 0, 2.5, 11.0, 6.5),
        gr('k', 23.0, 1.2, 7.5, 3.8),
        mg('m', 10.0, 2.5, 5.5, 13.8, 1.8)
      );
      break;
    case 78: // FN FAL - Straight dark battle stock + folding carry handle + long ribbed Belgian forend + combo flash hider
      P.push(
        pl('k', -20.5, -2.5, -1.0, -3.5, -1.0, 3.0, -20.5, 8.2),
        bx('d', 0, -5.2, 21.5, 7.5),
        bx('k', 12.0, -7.2, 8.0, 1.6),
        bx('k', 21.5, -4.2, 16.5, 5.5),
        br('m', 38.0, -3.4, 11.5, 2.1),
        ...fh(49.5, -4.1, 4.2, 3.5, 'k'),
        gr('k', 0, 2.3, 11.0, 6.5),
        mg('d', 11.0, 2.3, 6.2, 11.5, 0),
        sight(36.5, -4.2, 1.6, 1.4, 'k')
      );
      break;
    case 79: // HK G3 - Signature Olive Drab fixed stock, grip & wide ventilated handguard + rotary drum sight + cocking tube
      P.push(
        pl('o', -20.5, -2.5, -1.0, -3.5, -1.0, 3.0, -20.5, 8.2),
        bx('d', 0, -5.2, 21.5, 7.5),
        bx('k', 2.0, -6.6, 2.5, 1.5),
        bx('o', 21.5, -4.4, 16.5, 5.8),
        cyl('d', 21.5, -5.6, 14.5, 1.8),
        br('m', 38.0, -3.4, 10.5, 2.1),
        ...fh(48.5, -4.1, 4.0, 3.4, 'k'),
        bx('k', 35.5, -5.8, 2.2, 1.8),
        gr('o', 0, 2.3, 11.0, 6.5),
        mg('d', 11.0, 2.3, 6.2, 11.5, 0)
      );
      break;
    case 80: // M14 - Full walnut battle stock (NO separate pistol grip) + brown fiberglass handguard + 20rd steel mag + flash hider
      P.push(
        pl('f', -20.5, -2.5, -1.0, -3.5, 22.0, -3.5, 22.0, 2.4, -1.0, 3.0, -20.5, 8.2),
        bx('d', 0, -5.2, 21.5, 3.4),
        bx('b', 21.5, -4.4, 16.5, 3.2),
        br('m', 38.0, -3.4, 11.5, 2.1),
        ...fh(49.5, -4.1, 4.2, 3.5, 'k'),
        mg('d', 11.0, 2.3, 6.2, 11.5, 0),
        sight(47.0, -3.4, 1.6, 1.4, 'k')
      );
      break;
    case 81: // Steyr AUG - Olive drab bullpup shell + integrated Swarovski tube optic + folding foregrip + translucent mag
      P.push(
        pl('o', -18.5, -5.0, 22.0, -5.0, 25.5, -1.0, 24.5, 4.2, -18.5, 6.2),
        bx('k', -18.5, -3.2, 2.5, 8.5),
        ...scope(2.0, -5.0, 14.5, 3.2, 'o'),
        br('m', 25.5, -3.2, 12.5, 2.2),
        ...fh(38.0, -3.8, 3.6, 3.3, 'k'),
        gr('o', 4.0, 3.0, 10.0, 6.0),
        gr('o', 19.0, 3.0, 8.5, 4.5),
        mg('w', -10.0, 4.2, 5.2, 12.2, 1.0)
      );
      break;
    case 82: // FAMAS - Huge French bugle carry handle + integrated top folding bipod legs + straight steel 25rd rear mag
      P.push(
        pl('k', -18.5, -5.0, 22.5, -5.0, 22.5, 4.2, -18.5, 5.2),
        bx('d', -12.0, -10.5, 30.0, 5.5),
        bx('k', -12.0, -10.5, 30.0, 1.4),
        br('m', 22.5, -3.4, 11.5, 2.1),
        bx('m', 12.0, -4.0, 13.5, 1.5),
        gr('k', 4.0, 4.2, 10.0, 6.0),
        mg('d', -11.0, 5.2, 5.2, 11.2, 0),
        sight(16.0, -10.5, 1.2, 1.5, 'k')
      );
      break;
    case 83: // L85A2 / SA80 - Gunmetal chassis + olive drab handguard + SUSAT angular prism scope + rear steel STANAG mag
      P.push(
        bx('d', -17.5, -5.0, 26.5, 8.5),
        bx('o', 9.0, -4.6, 16.5, 6.6),
        br('m', 25.5, -3.4, 10.5, 2.1),
        ...fh(36.0, -3.9, 3.4, 3.2, 'k'),
        ...scope(1.0, -5.0, 11.5, 4.4, 'k'),
        gr('k', 5.0, 3.5, 10.5, 6.0),
        mg('m', -10.0, 3.5, 5.5, 12.2, 0)
      );
      break;
    case 84: // K2 소총 - Side-folding dark stock + ribbed curved black Daewoo handguard + hooded FSP + 3-prong flash hider
      P.push(
        pl('d', -19.5, -3.5, -1.0, -3.5, -1.0, 3.0, -19.5, 7.2),
        bx('d', 0, -5.2, 19.5, 7.5),
        cyl('k', 19.5, -4.5, 16.0, 5.5),
        br('m', 35.5, -3.4, 9.5, 2.1),
        ...fh(45.0, -4.0, 3.8, 3.3, 'k'),
        pl('k', 35.0, -3.4, 37.0, -3.4, 36.5, -7.5, 35.0, -7.5),
        gr('k', 0, 2.3, 11.0, 6.5),
        mg('m', 10.0, 2.3, 5.5, 13.8, 2.0)
      );
      break;
    case 85: // K2C1 - Collapsible M4-style stock + full-length quad Picatinny rail + vertical foregrip + red dot optic
      P.push(
        pl('k', -19.5, -3.5, -1.0, -3.5, -1.0, 2.0, -17.5, 6.8, -19.5, 6.8),
        bx('d', 0, -5.2, 19.5, 7.5),
        bx('d', 19.5, -4.5, 16.5, 5.5),
        bx('k', 1.0, -6.5, 34.5, 1.3),
        ...optic(6.0, -6.5, 6.5, 3.1, 'k'),
        br('m', 36.0, -3.4, 9.5, 2.1),
        ...fh(45.5, -4.0, 3.8, 3.3, 'k'),
        pl('k', 35.0, -3.4, 37.0, -3.4, 36.5, -7.5, 35.0, -7.5),
        gr('k', 0, 2.3, 11.0, 6.5),
        gr('k', 24.5, 1.0, 7.6, 3.8),
        mg('m', 10.0, 2.3, 5.5, 13.8, 2.0)
      );
      break;
    case 86: // HK G36 - Skeletonized folding stock + tall dual-optic carry handle + translucent polymer mag
      P.push(
        pl('k', -18.5, -4.0, 0, -4.0, 0, 2.0, -16.5, 6.2),
        bx('d', -12.0, -2.0, 8.0, 2.0),
        bx('k', 0, -5.0, 34.5, 8.0),
        bx('d', 1.0, -9.6, 22.5, 4.6),
        bx('w', 18.5, -8.9, 2.6, 3.1),
        br('m', 34.5, -3.4, 9.5, 2.1),
        ...fh(44.0, -3.9, 3.4, 3.1, 'k'),
        gr('k', 1.0, 3.0, 11.0, 6.5),
        mg('w', 11.0, 3.0, 5.5, 14.2, 2.0)
      );
      break;
    case 87: // HK416 - Chunky raised quad-rail upper + E1 buttstock + tactical red dot + angled foregrip
      P.push(
        pl('k', -19.5, -3.5, -1.0, -3.5, -1.0, 2.5, -17.5, 7.0, -19.5, 7.0),
        bx('d', 0, -5.8, 19.5, 8.2),
        bx('d', 19.5, -5.5, 15.5, 6.5),
        bx('k', 1.0, -7.0, 33.5, 1.3),
        ...optic(5.5, -7.0, 7.0, 3.3, 'k'),
        br('m', 35.0, -3.4, 9.5, 2.1),
        ...fh(44.5, -3.9, 3.5, 3.1, 'k'),
        gr('k', 0, 2.4, 11.0, 6.5),
        gr('k', 24.0, 1.0, 7.8, 4.0),
        mg('k', 10.0, 2.4, 5.5, 13.5, 1.5)
      );
      break;
    case 88: // SIG MCX Spear / XM7 - Coyote FDE chassis + folding adjustable stock + M-LOK handguard + SLX suppressor
      P.push(
        pl('t', -19.5, -3.5, -1.0, -3.5, -1.0, 2.0, -17.5, 6.8, -19.5, 6.8),
        bx('t', 0, -5.5, 20.5, 7.8),
        bx('t', 20.5, -4.8, 17.5, 6.2),
        bx('k', 1.0, -6.8, 36.5, 1.3),
        ...optic(5.5, -6.8, 8.5, 3.5, 't'),
        br('t', 38.0, -4.8, 12.5, 4.8),
        gr('t', 0, 2.3, 11.0, 6.5),
        mg('t', 10.0, 2.3, 5.8, 11.8, 0.5)
      );
      break;

    // ===== 89~95 지정사수소총 =====
    case 89: // 드라구노프 SVD - Iconic skeletonized walnut thumbhole stock + vented wood handguard + PSO-1 scope
      P.push(
        pl('f', -22.5, -3.2, -1.5, -3.5, -1.5, 3.5, -16, 8.2, -22.5, 8.2),
        bx('k', -16.5, -1.3, 9.5, 4.4),
        bx('d', 0, -5, 20, 7),
        bx('f', 20, -4.2, 20.5, 5),
        br('m', 40.5, -3.4, 15.5, 2.1),
        ...fh(56, -4.1, 4.2, 3.5, 'k'),
        mg('d', 11, 2, 5.5, 9.2, 2.5),
        ...scope(2, -5.2, 16, 4.2, 'd')
      );
      break;
    case 90: // Mk 12 SPR - Fixed A2 stock + free-float PRI tubular handguard + Ops Inc suppressor + bipod
      P.push(
        pl('k', -20.5, -3.5, -1, -3.5, -1, 2.5, -20.5, 7.8),
        bx('d', 0, -5.2, 19.5, 7.5),
        cyl('k', 19.5, -4.8, 18.5, 5.8),
        bx('k', 2.0, -6.5, 35.5, 1.3),
        br('d', 38, -4.6, 13.5, 4.6),
        ...scope(4, -6.5, 20.5, 4.5, 'k'),
        ...bipod(34.5, 1, 10),
        gr('k', 0, 2.3, 11, 6.5),
        mg('m', 10, 2.3, 5.5, 9.8, 0)
      );
      break;
    case 91: // M14 EBR - Sage telescoping twin-rod steel stock + CNC machined aluminum chassis + ribbed rail + bipod
      P.push(
        bx('m', -18.5, -3.2, 18.5, 1.8),
        bx('k', -20.5, -4.6, 3.8, 8.4),
        bx('k', -13.0, -5.0, 7.5, 2.0),
        bx('m', 0, -5, 36.5, 7.2),
        bx('k', 2, -6.2, 32, 1.2),
        br('d', 36.5, -3.4, 12.5, 2.2),
        ...fh(49, -4.2, 4.2, 3.8, 'k'),
        gr('k', 0, 2.2, 11, 6.5),
        mg('d', 12, 2.2, 6, 11.2, 0),
        ...scope(8, -6.2, 18, 4.4, 'k'),
        ...bipod(33, 2, 10)
      );
      break;
    case 92: // HK417 / G28 - Tan precision DMR stock + RAL8000 chassis + Schmidt & Bender long scope + 20rd translucent mag
      P.push(
        pl('t', -20.5, -4, -1, -4, -1, 3, -20.5, 7.8),
        bx('o', 0, -5.8, 21.5, 8.2),
        bx('t', 21.5, -5.4, 18.5, 6.5),
        br('m', 40, -3.4, 11.5, 2.3),
        ...fh(51.5, -4.1, 4.0, 3.6, 'k'),
        gr('t', 0, 2.4, 11, 6.5),
        mg('b', 11, 2.4, 6.5, 11.2, 0),
        ...scope(3, -6, 20.5, 4.8, 't'),
        ...bipod(36.5, 1.2, 10)
      );
      break;
    case 93: // FN SCAR-H TPR / Mk 20 SSR - Boot-style precision FDE stock + monolithic SCAR upper + heavy barrel
      P.push(
        pl('t', -21.0, -4.4, -1, -4.2, -1, 3.2, -16, 7.6, -21.0, 8.2),
        bx('k', -22.2, -4.4, 2.0, 12.4),
        bx('k', -15.5, -5.5, 8.5, 1.4),
        bx('t', 0, -5.8, 41.5, 8.2),
        bx('k', 1.5, -7.0, 38.5, 1.2),
        br('m', 41.5, -3.4, 12.5, 2.3),
        ...fh(54, -4.1, 3.8, 3.5, 'k'),
        gr('k', 0, 2.4, 11, 6.5),
        mg('t', 11, 2.4, 6.4, 11.0, 0),
        ...scope(4, -7.0, 20.5, 4.6, 't'),
        ...bipod(37.5, 2.4, 10)
      );
      break;
    case 94: // L129A1 - Black LMT SOPMOD crane stock + Tan monolithic quad-rail chassis + black mag + ACOG/scope + bipod
      P.push(
        pl('k', -19.5, -3.6, -1, -3.8, -1, 2.6, -16.5, 7.6, -19.5, 7.6),
        bx('t', 0, -5.6, 20.5, 8),
        bx('t', 20.5, -5.2, 18.5, 6.4),
        bx('k', 1.0, -6.8, 36.5, 1.2),
        br('m', 39, -3.4, 10.5, 2.2),
        ...fh(49.5, -4.0, 3.6, 3.2, 'k'),
        gr('k', 0, 2.4, 11, 6.5),
        mg('k', 11, 2.4, 6.2, 10.8, 0),
        ...scope(5, -6.8, 16.5, 4.4, 'k'),
        ...bipod(35.5, 1.2, 10)
      );
      break;
    case 95: // KAC SR-25 / Mk 11 Mod 0 - Black A2 fixed stock + AR-10 receiver + KAC RAS quad rail + long Mk11 suppressor
      P.push(
        pl('k', -20.5, -3.8, -1, -3.8, -1, 2.8, -20.5, 7.8),
        bx('d', 0, -5.6, 20.5, 8),
        bx('k', 20.5, -5.1, 19.5, 6.2),
        br('m', 40, -3.4, 5.5, 2.2),
        br('k', 45.5, -4.6, 14.5, 4.6),
        gr('k', 0, 2.4, 11, 6.5),
        mg('d', 11, 2.4, 6.2, 10.8, 0),
        ...scope(4, -5.8, 19.5, 4.6, 'k'),
        ...bipod(36.5, 1.1, 10)
      );
      break;

    // ===== 96~103 저격소총 =====
    case 96: // 레밍턴 M24 - Matte black HS-Precision composite stock + heavy free-float barrel + internal floorplate + Leupold
      P.push(
        pl('k', -22.5, -2.2, -2, -4, 28.5, -3, 28.5, 2.5, 4, 3, -3, 10.2, -21.5, 8.2),
        bx('d', -23.5, -2.4, 1.5, 10.2),
        cyl('d', 1, -5.5, 16.5, 3.6),
        br('d', 17.5, -4.8, 35.5, 2.8),
        ...scope(4, -5.8, 22, 5, 'k'),
        ...bipod(26.5, 2.5, 11)
      );
      break;
    case 97: // M40A5 - Olive drab McMillan A4 tactical stock + detachable 5rd box + Badger muzzle brake
      P.push(
        pl('o', -22.5, -2, -2, -4, 28.5, -3, 28.5, 2.5, 4, 3, -3, 10.2, -21.5, 8.2),
        bx('k', -17.5, -4.4, 8.5, 2.0),
        cyl('d', 1, -5.5, 16.5, 3.6),
        br('d', 17.5, -4.8, 33.5, 2.8),
        ...fh(51, -5.5, 5.2, 4.2, 'k'),
        bx('d', 9, 2.5, 6.2, 5.2),
        ...scope(4, -5.8, 22, 5, 'k'),
        ...bipod(26.5, 2.5, 11)
      );
      break;
    case 98: // AWM / L115A3 - Olive green Accuracy International thumbhole chassis + fluted barrel + massive baffle brake
      P.push(
        pl('o', -22.5, -3.5, 24.5, -3.5, 24.5, 3.5, -2, 3.5, -6, 10.2, -22.5, 8.2),
        bx('k', -15.5, -1, 8.2, 5),
        cyl('d', 2, -5.5, 18.5, 3.4),
        br('m', 20.5, -4.8, 33.5, 2.8),
        ...fh(54, -5.8, 6.2, 4.8, 'k'),
        mg('d', 10, 3.5, 6.5, 6.2, 0),
        ...scope(4, -5.8, 22.5, 5, 'k'),
        ...bipod(23.5, 3.5, 11)
      );
      break;
    case 99: // 사코 TRG-42 - Angled Finnish composite stock with adjustable cheekpiece + heavy phosphated barrel + brake
      P.push(
        pl('k', -22.5, -3, -2, -4, 25.5, -3.5, 25.5, 3, 2, 3, -4, 11.2, -22.5, 8.2),
        bx('d', -17.0, -4.5, 8.5, 1.8),
        cyl('d', 2, -5.5, 17.5, 3.4),
        br('d', 19.5, -4.8, 33.5, 2.8),
        ...fh(53, -5.8, 6.0, 4.6, 'k'),
        mg('k', 10, 3, 6.5, 6.2, 0),
        ...scope(4, -5.8, 22.5, 5, 'k'),
        ...bipod(24.5, 3, 11)
      );
      break;
    case 100: // 체이탁 M200 인터벤션 - Sliding tubular stock + carry handle + full fluted barrel + huge intervention brake
      P.push(
        bx('m', -19.5, -2.5, 19.5, 1.8),
        bx('k', -22.5, -4.5, 4, 9.2),
        cyl('d', 0, -5.8, 24.5, 7.5),
        br('m', 24.5, -4.6, 36.5, 3.6),
        ...fh(61, -6, 6.6, 5.5, 'k'),
        gr('k', 1, 2, 11.5, 6.5),
        mg('d', 11, 2, 7.2, 10.2, 0),
        ...scope(5, -6, 22.5, 5.2, 'k'),
        ...bipod(24.5, -1, 12)
      );
      break;
    case 101: // K14 저격소총 - Black Korean tactical chassis + thumbhole cheekrest + slotted rail shroud + baffled brake
      P.push(
        pl('k', -22.5, -4, -1, -4, -1, 3, -6, 11.2, -22.5, 8.2),
        bx('k', -15.5, -1.2, 8.2, 4.8),
        bx('k', 0, -5.5, 19.5, 7.5),
        bx('d', 19.5, -5, 19.5, 6),
        br('m', 39, -4.2, 16.5, 2.6),
        ...fh(55.5, -5.2, 5.2, 4.2, 'k'),
        mg('d', 10, 2, 6, 7.8, 0),
        ...scope(3, -5.8, 21.5, 4.8, 'k'),
        ...bipod(35.5, 1, 11)
      );
      break;
    case 102: // 맥밀란 TAC-50 - Coyote tan/FDE heavy anti-materiel fiberglass stock + thick .50 fluted barrel + giant brake
      P.push(
        pl('t', -24.5, -3, -2, -4.5, 24.5, -4, 24.5, 3.5, 4, 3.5, -4, 11.2, -24.5, 9.2),
        cyl('d', 1, -6.5, 22.5, 4.5),
        br('m', 23.5, -5.6, 40.5, 3.8),
        ...fh(64, -7, 8.2, 6.5, 'k'),
        mg('d', 10, 3.5, 8.5, 9.2, 0),
        ...scope(4, -6.8, 24.5, 5.4, 'k'),
        ...bipod(24.5, 3.5, 13)
      );
      break;
    case 103: // 바렛 MRAD / Mk 22 - Coyote folding multi-role chassis + full monolithic top rail + slotted muzzle brake
      P.push(
        pl('t', -21.5, -4, -2, -4, -2, 3, -21.5, 7.8),
        bx('k', -15.5, -1.5, 7.5, 3.2),
        bx('t', 0, -5.8, 39.5, 7.5),
        bx('k', 1, -7, 37.5, 1.2),
        br('m', 39.5, -4.4, 18.5, 2.8),
        ...fh(58, -5.6, 6.2, 4.8, 'k'),
        gr('k', 0, 2, 11, 6.5),
        mg('k', 11, 2, 6.5, 10.2, 2),
        ...scope(4, -7.2, 22.5, 5, 't'),
        ...bipod(36.5, 1.8, 11)
      );
      break;

    // ===== 104~108 반자동저격소총 =====
    case 104: // 바렛 M82A1 / M107 - Massive slab .50 BMG receiver + carry handle on stanchions + V tanker muzzle brake + monopod
      P.push(
        bx('d', -21.5, -5, 47, 9.2),
        bx('k', -23.5, -5, 3, 9.6),
        bx('k', -20, 4.2, 4, 4.5),
        br('m', 25.5, -4.2, 36.5, 3.8),
        pl('k', 62, -6.8, 70.5, -4.2, 70.5, -0.5, 62, 2.1),
        bx('w', 64.5, -4.2, 2.2, 3.6),
        gr('k', 1, 4.2, 11, 6.5),
        mg('d', 12, 4.2, 9.2, 10.2, 3.5),
        bx('d', 18, -7.8, 12, 2.0),
        bx('k', 19.5, -5.8, 2.0, 1.2),
        bx('k', 27.0, -5.8, 2.0, 1.2),
        ...scope(4, -5.4, 14.0, 5.2, 'k'),
        ...bipod(26.5, 4.2, 13)
      );
      break;
    case 105: // M110 SASS - Full coyote FDE KAC SR-25 chassis + fixed A2 FDE stock + long Knight's suppressor
      P.push(
        pl('t', -20.5, -4, -1, -4, -1, 3, -20.5, 7.8),
        bx('t', 0, -5.6, 20.5, 8),
        bx('t', 20.5, -5, 18.5, 6.2),
        br('t', 39, -4.6, 18.5, 4.8),
        gr('t', 0, 2.4, 11, 6.5),
        mg('t', 11, 2.4, 6.2, 10.2, 0),
        ...scope(4, -5.8, 21.5, 4.8, 't'),
        ...bipod(35.5, 1.2, 10)
      );
      break;
    case 106: // 발터 WA 2000 - Iconic twin parallel aluminum frame rails + walnut bullpup body + thumbhole stock + top bipod
      P.push(
        bx('m', -16.5, -6.5, 49, 2.2),
        bx('m', -16.5, 2, 49, 2.2),
        pl('f', -16.5, -4.5, 22.5, -4.5, 22.5, 2.2, -16.5, 2.2),
        br('d', 22.5, -3.5, 18.5, 2.8),
        ...fh(41, -4.2, 4.2, 4.0, 'k'),
        gr('f', 0, 4.2, 11, 6.5),
        mg('k', -11, 4.2, 5.5, 9.2, 0),
        ...scope(2, -6.8, 20.5, 4.8, 'k'),
        ...bipod(28.5, -4.5, 11)
      );
      break;
    case 107: // PSG1 - Adjustable sniper stock + walnut ergonomic grip + heavy free-float shroud + Hensoldt scope
      P.push(
        pl('k', -21.5, -4, -1, -4, -1, 3.5, -21.5, 8.8),
        bx('d', 0, -5.2, 21.5, 7.5),
        cyl('d', 21.5, -4.8, 20.5, 5.8),
        br('m', 42, -3.5, 14.5, 2.5),
        gr('f', 0, 2.3, 12, 7.2),
        mg('d', 11, 2.3, 6, 10.8, 0),
        ...scope(3, -5.4, 21.5, 4.8, 'k')
      );
      break;
    case 108: // 드라구노프 SVU - Compact bullpup Dragunov chassis + ribbed integral brake/suppressor + 10rd rear mag
      P.push(
        bx('d', -17.5, -5, 34.5, 7.8),
        bx('k', -19.5, -5, 2.5, 9.2),
        cyl('m', 17, -3.6, 9.5, 2.2),
        br('k', 26.5, -4.6, 15.5, 4.6),
        gr('k', 5, 2.8, 10.5, 6),
        mg('d', -10, 2.8, 5.8, 9.2, 2),
        ...scope(-3, -5.2, 16, 4.2, 'd')
      );
      break;

    // ===== 109~112 자동저격소총 =====
    case 109: // VSS 빈토레즈 - Skeletonized wooden stock + massive integral 9x39 suppressor + PSO-1 scope
      P.push(
        pl('f', -20.5, -3, -2, -3.5, -2, 3.5, -15.5, 8.2, -20.5, 8.2),
        bx('k', -13, -1, 7, 4),
        bx('d', 0, -5, 15.5, 7),
        br('k', 15.5, -5.6, 26.5, 6.2),
        mg('k', 8, 2, 5.2, 8.8, 1.5),
        ...scope(1, -5.2, 15.5, 4, 'd')
      );
      break;
    case 110: // OTs-03 SVU-A - Full-auto bullpup SVU + extended 20rd curved rear magazine + integral folding bipod
      P.push(
        bx('d', -17.5, -5, 34.5, 7.8),
        bx('k', -19.5, -5, 2.5, 9.2),
        cyl('m', 17, -3.6, 9.5, 2.2),
        br('k', 26.5, -4.6, 14.5, 4.6),
        gr('k', 5, 2.8, 10.5, 6),
        mg('d', -10, 2.8, 5.8, 14.2, 2),
        ...scope(-3, -5.2, 16, 4.2, 'd'),
        ...bipod(15.5, 2.8, 10)
      );
      break;
    case 111: // M21A5 크레이지 호스 - Olive Sage/fiberglass M14 rifle stock (no pistol grip) + fluted barrel + scope + bipod
      P.push(
        pl('o', -20.5, -2.5, -6.5, -2.8, 0, -1.8, 39, -1.5, 39, 3.0, 4, 3.2, -20.5, 8.2),
        bx('d', 0, -5.2, 21.5, 5.2),
        br('m', 39, -3.4, 12.5, 2.2),
        ...fh(51.5, -4.2, 4.2, 3.8, 'k'),
        mg('d', 11, 2.3, 6, 11.2, 0),
        ...scope(4, -5.5, 19.5, 4.6, 'k'),
        ...bipod(35.5, 3.0, 10)
      );
      break;
    case 112: // H&K G3SG/1 - Black G3 sniper stock with cheekpiece + wide HK forend + pistol grip + claw Zeiss scope + bipod
      P.push(
        pl('k', -20.5, -3.4, -1, -4, -1, 3, -20.5, 8.2),
        bx('d', 0, -5.2, 21.5, 7.5),
        bx('k', 21.5, -4.4, 17.5, 5.6),
        br('m', 39, -3.4, 12.5, 2.2),
        ...fh(51.5, -4.2, 4.2, 3.8, 'k'),
        gr('k', 0, 2.3, 11, 6.5),
        mg('d', 11, 2.3, 6, 11.2, 0),
        ...scope(4, -5.5, 19.5, 4.6, 'k'),
        ...bipod(35.5, 1.2, 10)
      );
      break;

    // ===== 113~118 분대지원화기 =====
    case 113: // M249 SAW - Tubular Para/SAW stock + heavy steel receiver + 200rd green ammo pouch + brass belt + carry handle
      P.push(
        bx('k', -19.5, -3.5, 19.5, 6.5),
        bx('k', -13.5, -1.2, 10.5, 2.8),
        bx('d', 0, -5.8, 25.5, 9),
        bx('k', 2, -7.2, 17.5, 1.5),
        br('m', 25.5, -4, 18.5, 2.8),
        bx('k', 25.5, -1, 12.5, 4.2),
        ...fh(44, -4.5, 3.8, 3.8, 'k'),
        bx('o', 8, 3.2, 12.5, 10.2),
        bx('g', 9, 4.5, 10.5, 1.4),
        gr('k', 0, 3.2, 11, 6.5),
        ...bipod(35.5, 3, 12),
        pl('m', 26, -4, 28, -9, 34, -9, 34, -7.5, 29, -7.5, 27, -4)
      );
      break;
    case 114: // K3 기관총 - Angled Korean buttstock + perforated shroud + olive 200rd ammo box + carry handle + bipod
      P.push(
        pl('k', -19.5, -3.5, 0, -4, 0, 3, -19.5, 7.8),
        bx('d', 0, -5.8, 25.5, 9),
        bx('k', 2, -7.2, 17.5, 1.5),
        br('m', 25.5, -4, 18.5, 2.8),
        bx('d', 25.5, -1.2, 13.5, 4.2),
        bx('k', 27.5, -0.4, 2.2, 2.0),
        bx('k', 32.0, -0.4, 2.2, 2.0),
        ...fh(44, -4.5, 3.8, 3.8, 'k'),
        bx('o', 8, 3.2, 13.5, 10.6),
        bx('g', 9.2, 4.5, 11.0, 1.4),
        gr('k', 0, 3.2, 11, 6.5),
        ...bipod(35.5, 3, 12),
        pl('m', 26, -4, 28, -9, 34, -9, 34, -7.5, 29, -7.5, 27, -4)
      );
      break;
    case 115: // M27 IAR - HK416 long quad rail + heavy 16.5" barrel + ACOG + vertical grip + Harris bipod
      P.push(
        pl('k', -19.5, -3.5, -1, -3.5, -1, 2.5, -17.5, 7, -19.5, 7),
        bx('d', 0, -5.8, 20.5, 8),
        bx('d', 20.5, -5.2, 20.5, 6.2),
        bx('k', 1, -7.0, 39, 1.3),
        br('m', 41, -3.4, 9.5, 2.2),
        ...fh(50.5, -3.9, 3.5, 3.1, 'k'),
        gr('k', 0, 2.2, 11, 6.5),
        gr('k', 27.5, 1, 8, 4.2),
        mg('k', 10, 2.2, 5.5, 13.5, 1.5),
        ...scope(5, -7.0, 10.5, 3.4, 'k'),
        ...bipod(37.5, 1, 10)
      );
      break;
    case 116: // RPK - Club-foot laminated wood LMG stock + long heavy barrel + 75rd steel drum + muzzle bipod
      P.push(
        pl('f', -20.5, -3, -1, -3.5, -1, 3, -16, 9.2, -20.5, 9.2),
        bx('d', 0, -5.2, 21.5, 7.2),
        bx('f', 21.5, -4, 14.5, 5.2),
        cyl('k', 21.5, -5.3, 11, 1.8),
        br('m', 36, -3.4, 18.5, 2.2),
        bx('k', 54.5, -4, 2.4, 3.2),
        gr('f', 0, 2, 11, 6.5),
        cyl('k', 9, 2, 12.2, 12.2),
        ...bipod(49.5, -1.2, 12)
      );
      break;
    case 117: // RPK-74 - Laminated club-foot stock + orange Bakelite 45rd long curved mag + slotted flash hider + muzzle bipod
      P.push(
        pl('f', -20.5, -3, -1, -3.5, -1, 3, -16, 9.2, -20.5, 9.2),
        bx('d', 0, -5.2, 21.5, 7.2),
        bx('f', 21.5, -4, 14.5, 5.2),
        cyl('k', 21.5, -5.3, 11, 1.8),
        br('m', 36, -3.4, 17.5, 2.2),
        bx('k', 53.5, -4.1, 4.2, 3.4),
        gr('f', 0, 2, 11, 6.5),
        mg('b', 10, 2, 5.6, 19.5, 5.5),
        ...bipod(49, -1.2, 12)
      );
      break;
    case 118: // SIG XM250 - Coyote FDE NGSW belt-fed chassis + perforated soft ammo box + NGW suppressor
      P.push(
        pl('t', -19.5, -3.5, 0, -3.5, 0, 2.5, -19.5, 6.8),
        bx('t', 0, -5.8, 24.5, 8.5),
        bx('k', 2, -7.0, 21, 1.2),
        ...optic(6, -7.0, 8, 3.4, 't'),
        bx('t', 24.5, -5, 15.5, 6),
        br('t', 40, -4.8, 12.5, 4.8),
        bx('t', 8, 2.7, 12.5, 9.2),
        bx('g', 9, 3.8, 10, 1.4),
        gr('t', 0, 2.7, 11, 6.5),
        ...bipod(36.5, 1, 11)
      );
      break;

    // ===== 119~124 경기관총 =====
    case 119: // 브렌 경기관총 - Walnut buttstock + iconic curved 30rd TOP magazine + tapered conical flash hider
      P.push(
        pl('f', -21.5, -2.5, -1, -3.5, -1, 3.5, -21.5, 9.2),
        bx('d', 0, -5, 25.5, 7.5),
        br('m', 25.5, -3.6, 20.5, 2.4),
        cone('k', 46, -3.8, -1.0, 51, -4.9, -0.1),
        gr('f', 0, 2.5, 11, 6.5),
        mg('k', 12, -20.5, 5.6, 15.5, 3.5),
        bx('f', 26, -1.2, 6, 3.2),
        ...bipod(38.5, -1.2, 12)
      );
      break;
    case 120: // 네게브 NG7 - Galil-style folding tube stock + vented handguard + compact 7.62 drum + foregrip
      P.push(
        pl('k', -19.5, -3.5, 0, -3.5, 0, 2, -19.5, 6.8),
        bx('d', 0, -5.8, 24.5, 8.5),
        bx('k', 24.5, -5, 14.5, 5.8),
        br('m', 39, -3.5, 11.5, 2.4),
        ...fh(50.5, -4.0, 3.8, 3.4, 'k'),
        cyl('k', 9, 2.7, 11.2, 11.2),
        gr('k', 0, 2.7, 11, 6.5),
        gr('k', 28.5, 0.8, 8.2, 4),
        ...bipod(36.5, 0.8, 11)
      );
      break;
    case 121: // MG42 - Angled wood buttstock + perforated square cooling shroud + flared Trumpeted muzzle booster + drum
      P.push(
        pl('f', -21.5, -3, -1, -3.5, -1, 4, -21.5, 9.2),
        bx('d', 0, -5.5, 24.5, 8),
        br('d', 24.5, -5, 24.5, 6),
        bx('k', 27.5, -3.8, 3, 2.4),
        bx('k', 33.5, -3.8, 3, 2.4),
        bx('k', 39.5, -3.8, 3, 2.4),
        cone('k', 49, -4.6, 0.2, 55, -5.9, 1.5),
        gr('k', 0, 2.5, 11, 6.5),
        bx('k', 10, 2.5, 9.5, 6.2),
        ...bipod(44.5, 1, 12)
      );
      break;
    case 122: // FN MAG / M240 - Heavy steel GPMG receiver + polymer stock + OD ammo belt box + conical flash hider
      P.push(
        pl('k', -21.5, -3, -1, -4, -1, 3.5, -21.5, 9.2),
        bx('d', 0, -6, 26.5, 9),
        br('m', 26.5, -4.2, 22.5, 2.8),
        bx('d', 26.5, -1.2, 15.5, 4),
        cone('k', 49, -4.4, -1.2, 53.5, -5.3, -0.3),
        gr('k', 0, 3, 11, 6.5),
        bx('o', 9, 3, 12.5, 9.6),
        bx('g', 10, 4.2, 10.5, 1.4),
        ...bipod(38.5, 2.8, 12)
      );
      break;
    case 123: // PKM - Laminated wood stock with shoulder plate + fluted barrel + brass belt + flared flash hider
      P.push(
        pl('f', -20.5, -3, -1, -3.5, -1, 3.5, -15.5, 9.2, -20.5, 9.2),
        bx('d', 0, -5.6, 24.5, 8.2),
        br('m', 24.5, -4.2, 24.5, 2.6),
        cyl('d', 24.5, -1.5, 14.5, 2.2),
        cone('k', 49, -4.4, -1.4, 54.5, -5.5, -0.3),
        gr('k', 0, 2.6, 11, 6.5),
        bx('o', 9, 2.6, 12.5, 9.6),
        bx('g', 10, 3.8, 10.5, 1.4),
        ...bipod(37.5, 0.7, 12)
      );
      break;
    case 124: // K12 기관총 - Modern Korean 7.62 GPMG with top rail, reflex optic, vertical foregrip & heat shield
      P.push(
        pl('k', -21.5, -3.2, -1, -4, -1, 3.5, -21.5, 9.0),
        bx('d', 0, -6, 26.5, 9),
        bx('k', 1, -7.2, 23.5, 1.2),
        ...optic(6, -7.2, 7.2, 3.2, 'k'),
        br('m', 26.5, -4.2, 22.5, 2.8),
        bx('d', 26.5, -1.2, 15.5, 4.2),
        cone('k', 49, -4.4, -1.2, 53.5, -5.3, -0.3),
        gr('k', 0, 3, 11, 6.5),
        gr('k', 30.5, 2.8, 8.5, 4.2),
        bx('o', 9, 3, 12.5, 9.6),
        bx('g', 10, 4.2, 10.5, 1.4),
        ...bipod(38.5, 2.8, 12)
      );
      break;

    // ===== 125~132 중화기 =====
    case 125: // 브라우닝 M2HB - Iconic boxy .50 BMG receiver + spade grips + ventilated barrel support + heavy barrel
      P.push(
        bx('d', 0, -7, 30.5, 12),
        bx('d', 30.5, -6, 14.5, 8.5),
        bx('k', 32.5, -4.5, 2.5, 3),
        bx('k', 37.5, -4.5, 2.5, 3),
        br('m', 45, -4.5, 28.5, 3.6),
        bx('k', -5, -5, 5, 11),
        bx('k', -8.5, -4, 3.5, 2.5),
        bx('k', -8.5, 2, 3.5, 2.5),
        bx('o', 10, 5, 15.5, 10.2),
        bx('g', 11.5, 6.4, 12.5, 1.6)
      );
      break;
    case 126: // DShK - Heavy Soviet 12.7mm receiver + finned radial cooling ribs + giant T-shaped muzzle brake
      P.push(
        bx('d', 0, -7, 29.5, 12),
        br('m', 29.5, -4.5, 38.5, 3.4),
        bx('k', 31.5, -5.8, 1.8, 6),
        bx('k', 35.5, -5.8, 1.8, 6),
        bx('k', 39.5, -5.8, 1.8, 6),
        bx('k', 43.5, -5.8, 1.8, 6),
        bx('k', 47.5, -5.8, 1.8, 6),
        bx('k', 68, -7.2, 4.5, 8.8),
        bx('k', -5, -5, 5, 11),
        bx('k', -8.5, -4, 3.5, 2.5),
        bx('k', -8.5, 2, 3.5, 2.5),
        bx('o', 11, 5, 14.5, 10.2),
        bx('g', 12, 6.4, 12, 1.6)
      );
      break;
    case 127: // K6 중기관총 - Boxy .50 receiver + slotted barrel support + quick-change wood carry handle + spade grips
      P.push(
        bx('d', 0, -7, 30.5, 12),
        bx('d', 30.5, -6, 14.5, 8.5),
        bx('k', 32.5, -4.5, 2.5, 3),
        bx('k', 37.5, -4.5, 2.5, 3),
        br('m', 45, -4.5, 28.5, 3.6),
        pl('f', 48.5, -4.5, 50.5, -9.2, 56.5, -9.2, 56.5, -7.2, 51.5, -7.2, 49.5, -4.5),
        bx('k', -5, -5, 5, 11),
        bx('k', -8.5, -4, 3.5, 2.5),
        bx('k', -8.5, 2, 3.5, 2.5),
        bx('o', 10, 5, 15.5, 10.2),
        bx('g', 11.5, 6.4, 12.5, 1.6)
      );
      break;
    case 128: // K4 고속유탄기관총 - Heavy automatic 40mm grenade launcher + wide barrel shroud + linked gold grenades
      P.push(
        bx('d', 0, -7.5, 30.5, 13),
        br('k', 30.5, -5, 16.5, 6.2),
        bx('k', -5, -5, 5, 11),
        bx('k', -8.5, -4, 3.5, 2.5),
        bx('k', -8.5, 2, 3.5, 2.5),
        bx('o', 9, 5.5, 16.5, 10.2),
        bx('g', 11, 7, 12.5, 1.8),
        bx('m', 12, -9.8, 10.5, 2.2)
      );
      break;
    case 129: // M134 미니건 - Electric drive motor housing + top carry handle + 6-barrel cluster + twin clamp rings
      P.push(
        cyl('d', 0, -7.5, 22.5, 13),
        bx('k', -6, -5.5, 6, 9),
        bx('d', 4, 5.5, 4.2, 9),
        bx('d', 13, 5.5, 4.2, 8.2),
        bx('m', 7, -10.8, 11.5, 3.2),
        br('m', 22.5, -6.5, 32.5, 2),
        br('m', 22.5, -3.5, 32.5, 2),
        br('m', 22.5, -0.5, 32.5, 2),
        br('m', 22.5, 2.5, 32.5, 2),
        bx('k', 34.5, -7.2, 3.2, 12.4),
        bx('k', 49.5, -7.2, 3.2, 12.4)
      );
      break;
    case 130: // 칼 구스타프 M4 - Flared rear venturi cone + carbon/titanium OD tube + twin pistol grips + side scope
      P.push(
        cone('k', -14.5, -7.6, 7.6, -4, -4.8, 4.8),
        br('o', -4, -4.8, 40.5, 9.6),
        bx('k', 34.5, -5.3, 4.2, 10.6),
        gr('k', 10, 4.8, 10, 5.5),
        gr('k', 24.5, 4.8, 9, 5),
        ...scope(14, -5, 11.5, 3.8, 'k')
      );
      break;
    case 131: // RPG-7 - Rear blast cone + wooden heat shield wrap + protruding PG-7VR warhead nose + twin wood grips
      P.push(
        cone('d', -14.5, -7, 7, -5, -3.5, 3.5),
        br('d', -5, -3.5, 40, 7),
        bx('f', 6, -4, 15.5, 8),
        cone('o', 35, -3, 3, 42.5, -7.6, 7.6),
        cone('r', 42.5, -7.6, 7.6, 53.5, -1, 1),
        gr('f', 12, 4, 10, 5.5),
        gr('f', 24.5, 4, 9.5, 5)
      );
      break;
    case 132: // FGM-148 재블린 - Heavy olive launch tube + thick rubber front/rear endcaps + prominent CLU thermal optic pod
      P.push(
        bx('k', -16.0, -8.5, 6.0, 16.0),
        br('o', -10.0, -6.8, 46.5, 12.6),
        bx('k', 36.5, -8.5, 6.0, 16.0),
        bx('d', 7.5, 5.8, 16.0, 10.0),
        bx('w', 16.5, 7.8, 4.2, 3.6),
        gr('k', 3.5, 5.8, 10.5, 4.8),
        gr('k', 24.0, 5.8, 10.5, 4.8)
      );
      break;
    default:
      P.push(bx('d', 0, -4, 24, 7), br('m', 24, -3, 10, 2.2), gr('k', 2, 3, 10));
  }

  // Suppressed/scoped accents if requested
  if (opts.silenced && ![1, 19, 36, 76, 78, 83, 93, 96, 97, 106].includes(id)) {
    const mx = Math.max(...P.map((p) => Math.max(...p[1].filter((_, idx) => idx % 2 === 0))));
    P.push(br('k', mx - 1, -4.4, 11, 4.2));
  }
  return P;
}

export function computeGunMuzzle(
  parts: GunPart[],
  id: number,
  z: number,
  opts?: { gatling?: boolean; mech?: GunMechanism }
): { ml: number; muzzleY: number } {
  let maxX = -999;
  for (const p of parts) {
    if (p[2] === 'bipod') continue;
    const q = p[1];
    for (let k = 0; k < q.length; k += 2) {
      if (q[k] > maxX) maxX = q[k];
    }
  }
  if (!Number.isFinite(maxX) || maxX < 4) maxX = 24;

  let muzzleY = -2.2;
  if (opts?.gatling && id <= 132) {
    muzzleY = -2.0;
  } else if (id === 4) {
    // Upper/lower derringer midpoint (flash & shots alternate between upper -3.3 and lower -0.5)
    muzzleY = -3.3;
  } else if (id === 38) {
    muzzleY = 0.45;
  } else if (id === 130 || id === 131) {
    muzzleY = 0;
  } else if (id === 132) {
    muzzleY = -0.5;
  } else {
    // Find barrel/muzzle part extending closest to maxX within bore band
    let bestScore = -1e9;
    let bestY = -2.2;
    for (const p of parts) {
      if (p[2] === 'bipod') continue;
      const q = p[1];
      let x0 = q[0];
      let x1 = q[0];
      let y0 = q[1];
      let y1 = q[1];
      for (let k = 2; k < q.length; k += 2) {
        if (q[k] < x0) x0 = q[k];
        if (q[k] > x1) x1 = q[k];
        if (q[k + 1] < y0) y0 = q[k + 1];
        if (q[k + 1] > y1) y1 = q[k + 1];
      }
      const h = y1 - y0;
      const yc = p[2] === 'cone' && q.length >= 6 ? (q[3] + q[5]) * 0.5 : (y0 + y1) * 0.5;
      // Ignore scopes/top sights/rails sitting high above the bore
      if (yc < -5.4 && p[3] !== 'barrel') continue;
      if (yc > 4.5 && opts?.mech !== 'rocket') continue;
      const reachBias = x1 - (p[3] === 'barrel' ? 0 : 1.5);
      const shapeBonus = p[3] === 'barrel' ? 12 : p[2] === 'cyl' || p[2] === 'cone' ? 5 : 0;
      const thinBonus = h <= 6.5 ? 2 : 0;
      const score = reachBias + shapeBonus + thinBonus;
      if (score > bestScore && x1 >= maxX - 5.5) {
        bestScore = score;
        bestY = yc;
      }
    }
    muzzleY = Math.max(-5.2, Math.min(2.5, bestY));
  }

  return {
    ml: maxX * (z || 0.85),
    muzzleY,
  };
}

interface RawGunRow {
  id: number;
  cat: string;
  n: string;
  ty: string;
  desc: string;
  cal: string;
  lenCm: number;
  rpm: number;
  baseDmg: number;
  pen: number;
  hs: number;
  mech: GunMechanism;
  silenced?: boolean;
  scoped?: boolean;
  dual?: boolean;
  gatling?: boolean;
  pellets?: number;
  blast?: number;
  mag?: number;
  magChamber?: number;
  reloadTac?: number;
  reloadEmpty?: number;
  dps?: number;
  db?: number;
  csvTier?: number;
  speed?: number;
  pierce?: number;
  spread?: number;
  color: string;
}

const RAW_GUNS: RawGunRow[] = [
  { id: 1, cat: '수동 권총', n: '웰로드 Mk.IIA', ty: '볼트액션 소음 권총', desc: '격발 소음을 극한으로 줄인 2차대전 암살용 권총', cal: '.32 ACP (7.65×17mm SR)', lenCm: 31.0, rpm: 35, baseDmg: 42, dps: 24.5, pen: 0.35, hs: 2.50, mech: 'bolt', mag: 6, magChamber: 1, reloadTac: 2.3, reloadEmpty: 2.8, db: 98, csvTier: 1, silenced: true, color: '#6b7280' },
  { id: 2, cat: '수동 권총', n: '톰슨 센터 컨텐더', ty: '중절식 단발 권총', desc: '소총탄을 장전해 사용하는 정밀 단발 권총', cal: '.30-30 Winchester', lenCm: 44.5, rpm: 25, baseDmg: 88, dps: 36.7, pen: 0.78, hs: 2.50, mech: 'break', mag: 1, magChamber: 0, reloadTac: 2.2, reloadEmpty: 2.2, db: 162, csvTier: 2, scoped: true, color: '#a1aab8' },
  { id: 3, cat: '수동 권총', n: '레밍턴 XP-100', ty: '볼트액션 정밀 권총', desc: '볼트액션 소총 약실을 축소한 장거리 표적용 권총', cal: '.221 Remington Fireball', lenCm: 45.7, rpm: 30, baseDmg: 82, dps: 41.0, pen: 0.75, hs: 2.50, mech: 'bolt', mag: 1, magChamber: 0, reloadTac: 2.4, reloadEmpty: 2.4, db: 160, csvTier: 2, color: '#a8653e' },
  { id: 4, cat: '수동 권총', n: '레밍턴 모델 95 데린저', ty: '상하쌍대 단발식 호신 권총', desc: '초소형 2연발 호신용 권총', cal: '.41 Short Rimfire', lenCm: 12.4, rpm: 60, baseDmg: 38, dps: 38.0, pen: 0.20, hs: 2.00, mech: 'break', mag: 2, magChamber: 0, reloadTac: 2.6, reloadEmpty: 2.6, db: 146, csvTier: 1, pellets: 2, color: '#e5e7eb' },
  { id: 5, cat: '수동 권총', n: '화승식 단발 권총', ty: '전장식 수동 권총', desc: '총구로 화약을 다져 넣는 초창기 수동 권총', cal: '.50 구경 흑색화약 연탄 (Lead Ball)', lenCm: 42.0, rpm: 4, baseDmg: 95, dps: 6.3, pen: 0.15, hs: 2.00, mech: 'muzzle', mag: 1, magChamber: 0, reloadTac: 6.5, reloadEmpty: 6.5, db: 152, csvTier: 1, color: '#d49a4c' },
  { id: 6, cat: '수동 권총', n: '플린트락 결투용 권총', ty: '수석식 단발 권총', desc: '부싯돌 마찰 불꽃으로 점화하는 수동 권총', cal: '.54 구경 흑색화약 연탄 (Lead Ball)', lenCm: 38.5, rpm: 5, baseDmg: 92, dps: 7.7, pen: 0.18, hs: 2.00, mech: 'muzzle', mag: 1, magChamber: 0, reloadTac: 6.0, reloadEmpty: 6.0, db: 154, csvTier: 1, color: '#c47b40' },

  { id: 7, cat: '자동 권총', n: '콜트 M1911', ty: '단동식 반자동 권총', desc: '.45 ACP 구경의 강한 저지력을 지닌 반자동 권총', cal: '.45 ACP (11.43×23mm)', lenCm: 21.6, rpm: 320, baseDmg: 40, dps: 213.3, pen: 0.38, hs: 2.20, mech: 'closed', mag: 7, magChamber: 1, reloadTac: 1.6, reloadEmpty: 2.0, db: 157, csvTier: 3, color: '#94a3b8' },
  { id: 8, cat: '자동 권총', n: '글록 17', ty: '스트라이커 격발식 반자동 권총', desc: '현대 전술 권총의 표준이 된 9mm 반자동 권총', cal: '9×19mm Parabellum', lenCm: 20.4, rpm: 380, baseDmg: 30, dps: 190.0, pen: 0.42, hs: 2.20, mech: 'closed', mag: 17, magChamber: 1, reloadTac: 1.5, reloadEmpty: 1.9, db: 156, csvTier: 3, color: '#64748b' },
  { id: 9, cat: '자동 권총', n: '글록 19', ty: '컴팩트 반자동 권총', desc: '글록 17의 크기를 줄인 은닉 휴대용 권총', cal: '9×19mm Parabellum', lenCm: 18.7, rpm: 380, baseDmg: 29, dps: 183.7, pen: 0.40, hs: 2.20, mech: 'closed', mag: 15, magChamber: 1, reloadTac: 1.5, reloadEmpty: 1.9, db: 157, csvTier: 2, color: '#64748b' },
  { id: 10, cat: '자동 권총', n: '베레타 92FS / M9', ty: '복동식 반자동 권총', desc: '오픈 슬라이드 구조의 전 미군 제식 반자동 권총', cal: '9×19mm Parabellum', lenCm: 21.7, rpm: 360, baseDmg: 31, dps: 186.0, pen: 0.43, hs: 2.20, mech: 'closed', mag: 15, magChamber: 1, reloadTac: 1.6, reloadEmpty: 2.0, db: 155, csvTier: 3, color: '#9ca3af' },
  { id: 11, cat: '자동 권총', n: 'SIG Sauer P226', ty: '복동식 반자동 권총', desc: '높은 명중률과 내구성을 갖춘 특수부대용 권총', cal: '9×19mm Parabellum', lenCm: 19.6, rpm: 370, baseDmg: 32, dps: 197.3, pen: 0.44, hs: 2.20, mech: 'closed', mag: 15, magChamber: 1, reloadTac: 1.6, reloadEmpty: 2.0, db: 156, csvTier: 3, color: '#60a5fa' },
  { id: 12, cat: '자동 권총', n: 'SIG Sauer P320 / M17', ty: '모듈러 반자동 권총', desc: '격발 유닛 분리가 가능한 현용 미군 제식 권총', cal: '9×19mm Parabellum', lenCm: 20.3, rpm: 380, baseDmg: 31, dps: 196.3, pen: 0.43, hs: 2.20, mech: 'closed', mag: 17, magChamber: 1, reloadTac: 1.5, reloadEmpty: 1.9, db: 156, csvTier: 3, color: '#d4b483' },
  { id: 13, cat: '자동 권총', n: '발터 P38', ty: '복동식 반자동 권총', desc: '현대 복동식 권총의 시초가 된 2차대전 독일군 권총', cal: '9×19mm Parabellum', lenCm: 21.6, rpm: 340, baseDmg: 30, dps: 170.0, pen: 0.41, hs: 2.20, mech: 'closed', mag: 8, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.4, db: 155, csvTier: 2, color: '#a86442' },
  { id: 14, cat: '자동 권총', n: '발터 PPK', ty: '소형 반자동 권총', desc: '블로우백 방식의 호신용 소형 권총', cal: '.32 ACP (7.65×17mm SR)', lenCm: 15.5, rpm: 350, baseDmg: 24, dps: 140.0, pen: 0.28, hs: 2.00, mech: 'closed', mag: 7, magChamber: 1, reloadTac: 1.7, reloadEmpty: 2.2, db: 150, csvTier: 1, color: '#cbd5e1' },
  { id: 15, cat: '자동 권총', n: '루거 P08', ty: '토글액션 반자동 권총', desc: '무릎 관절형 노리쇠 방식을 가진 독일제 권총', cal: '9×19mm Parabellum', lenCm: 22.2, rpm: 340, baseDmg: 30, dps: 170.0, pen: 0.42, hs: 2.20, mech: 'closed', mag: 8, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.3, db: 155, csvTier: 2, color: '#94a3b8' },
  { id: 16, cat: '자동 권총', n: '마우저 C96', ty: '내장 탄창식 반자동 권총', desc: '빗자루 손잡이 모양의 초기 반자동 권총', cal: '7.63×25mm Mauser', lenCm: 29.6, rpm: 300, baseDmg: 34, dps: 170.0, pen: 0.48, hs: 2.20, mech: 'closed', mag: 10, magChamber: 0, reloadTac: 2.8, reloadEmpty: 3.2, db: 158, csvTier: 2, color: '#b07b4f' },
  { id: 17, cat: '자동 권총', n: 'CZ 75', ty: '복동식 반자동 권총', desc: '낮은 총열 축선으로 반동 제어가 뛰어난 체코제 권총', cal: '9×19mm Parabellum', lenCm: 20.6, rpm: 390, baseDmg: 31, dps: 201.5, pen: 0.43, hs: 2.20, mech: 'closed', mag: 16, magChamber: 1, reloadTac: 1.6, reloadEmpty: 2.0, db: 155, csvTier: 3, color: '#7dd3fc' },
  { id: 18, cat: '자동 권총', n: 'HK USP', ty: '범용 반자동 권총', desc: '극한 환경 내구성을 갖춘 독일제 전술 권총', cal: '.45 ACP (11.43×23mm)', lenCm: 19.4, rpm: 340, baseDmg: 39, dps: 221.0, pen: 0.40, hs: 2.20, mech: 'closed', mag: 12, magChamber: 1, reloadTac: 1.6, reloadEmpty: 2.0, db: 157, csvTier: 4, color: '#9ca3af' },
  { id: 19, cat: '자동 권총', n: 'HK Mk23', ty: '특수작전용 반자동 권총', desc: '소음기 운용을 전제로 개발된 대형 공격용 권총', cal: '.45 ACP (11.43×23mm)', lenCm: 42.0, rpm: 320, baseDmg: 42, dps: 224.0, pen: 0.42, hs: 2.30, mech: 'closed', mag: 12, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.3, db: 132, csvTier: 5, silenced: true, color: '#6b7280' },
  { id: 20, cat: '자동 권총', n: 'FN Five-seveN', ty: '고속탄 반자동 권총', desc: '방탄복 관통을 위해 5.7x28mm 고속탄을 쓰는 권총', cal: 'FN 5.7×28mm', lenCm: 20.8, rpm: 400, baseDmg: 27, dps: 180.0, pen: 0.72, hs: 2.30, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 1.6, reloadEmpty: 2.0, db: 159, csvTier: 4, color: '#38bdf8' },
  { id: 21, cat: '자동 권총', n: '데저트 이글', ty: '가스 작동식 대구경 반자동 권총', desc: '.50 AE 매그넘 탄을 발사하는 초대형 권총', cal: '.50 Action Express (.50 AE)', lenCm: 27.3, rpm: 220, baseDmg: 68, dps: 249.3, pen: 0.62, hs: 2.50, mech: 'closed', mag: 7, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.4, db: 168, csvTier: 7, color: '#e2e8f0' },
  { id: 22, cat: '자동 권총', n: 'K5 권총', ty: '패스트 액션 반자동 권총', desc: '초탄 사격이 빠른 국산 제식 권총', cal: '9×19mm Parabellum', lenCm: 18.5, rpm: 360, baseDmg: 30, dps: 180.0, pen: 0.42, hs: 2.20, mech: 'closed', mag: 15, magChamber: 1, reloadTac: 1.6, reloadEmpty: 2.0, db: 155, csvTier: 2, color: '#94a3b8' },

  { id: 23, cat: '기관 권총', n: '글록 18', ty: '완전자동 기관 권총', desc: '분당 1,200발의 극단적 연사력을 가진 기관 권총', cal: '9×19mm Parabellum', lenCm: 20.4, rpm: 1200, baseDmg: 26, dps: 520.0, pen: 0.40, hs: 2.00, mech: 'closed', mag: 33, magChamber: 1, reloadTac: 1.7, reloadEmpty: 2.1, db: 157, csvTier: 10, color: '#60a5fa' },
  { id: 24, cat: '기관 권총', n: '베레타 93R', ty: '3점사 기관 권총', desc: '반동 제어를 위해 3점사 기능을 탑재한 기관 권총', cal: '9×19mm Parabellum', lenCm: 24.0, rpm: 1100, baseDmg: 29, dps: 531.7, pen: 0.43, hs: 2.10, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 156, csvTier: 10, color: '#94a3b8' },
  { id: 25, cat: '기관 권총', n: '마우저 M712 슈넬포이어', ty: '완전자동 기관 권총', desc: '착탈식 대용량 탄창과 연사 기능을 갖춘 초기 기관 권총', cal: '7.63×25mm Mauser', lenCm: 63.0, rpm: 900, baseDmg: 32, dps: 480.0, pen: 0.46, hs: 2.00, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.4, db: 159, csvTier: 9, color: '#b47c48' },
  { id: 26, cat: '기관 권총', n: '스테츠킨 APS', ty: '완전자동 기관 권총', desc: '홀스터 개머리판을 결합해 사격하는 구소련 기관 권총', cal: '9×18mm Makarov', lenCm: 54.0, rpm: 750, baseDmg: 26, dps: 325.0, pen: 0.32, hs: 2.00, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 1.7, reloadEmpty: 2.2, db: 153, csvTier: 6, color: '#a84f24' },
  { id: 27, cat: '기관 권총', n: '스콜피온 Vz.61', ty: '초소형 기관 권총', desc: '전차병·특수요원 호신용 체코제 소구경 기관 권총', cal: '.32 ACP (7.65×17mm SR)', lenCm: 27.5, rpm: 850, baseDmg: 23, dps: 325.8, pen: 0.28, hs: 2.00, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.3, db: 148, csvTier: 5, color: '#a1a1aa' },
  { id: 28, cat: '기관 권총', n: '잉그램 MAC-10', ty: '오픈볼트 기관 권총', desc: '단순 박스형 구조와 초고속 연사를 지닌 미국제 기관 권총', cal: '.45 ACP (11.43×23mm)', lenCm: 29.5, rpm: 1150, baseDmg: 33, dps: 632.5, pen: 0.36, hs: 2.00, mech: 'open', mag: 30, magChamber: 0, reloadTac: 2.1, reloadEmpty: 2.4, db: 158, csvTier: 12, color: '#71717a' },
  { id: 29, cat: '기관 권총', n: 'HK VP70Z / VP70M', ty: '점사형 기관 권총', desc: '전용 개머리판 결합 시 3점사 연사가 가능한 최초의 폴리머 권총', cal: '9×19mm Parabellum', lenCm: 54.5, rpm: 1200, baseDmg: 28, dps: 560.0, pen: 0.41, hs: 2.00, mech: 'closed', mag: 18, magChamber: 1, reloadTac: 1.7, reloadEmpty: 2.2, db: 156, csvTier: 11, color: '#737373' },
  { id: 30, cat: '기관 권총', n: 'B&T MP9', ty: '현대식 전술 기관 권총', desc: '피카티니 레일과 접이식 개머리판을 갖춘 경호·특수전용 기관 권총', cal: '9×19mm Parabellum', lenCm: 52.3, rpm: 900, baseDmg: 29, dps: 435.0, pen: 0.44, hs: 2.10, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.6, reloadEmpty: 2.0, db: 155, csvTier: 8, color: '#38bdf8' },

  { id: 31, cat: '리볼버', n: '콜트 싱글 액션 아미', ty: '싱글 액션 리볼버', desc: '격발 전마다 해머를 수동으로 젖히는 서부시대 명총', cal: '.45 Colt (.45 Long Colt)', lenCm: 27.9, rpm: 90, baseDmg: 54, dps: 81.0, pen: 0.42, hs: 2.40, mech: 'revolver', mag: 6, magChamber: 0, reloadTac: 4.8, reloadEmpty: 5.5, db: 158, csvTier: 1, color: '#e2e8f0' },
  { id: 32, cat: '리볼버', n: '콜트 파이슨', ty: '더블 액션 매그넘 리볼버', desc: '뛰어난 명중률을 지닌 .357 매그넘 명품 리볼버', cal: '.357 S&W Magnum', lenCm: 29.2, rpm: 180, baseDmg: 56, dps: 168.0, pen: 0.55, hs: 2.40, mech: 'revolver', mag: 6, magChamber: 0, reloadTac: 2.6, reloadEmpty: 2.8, db: 161, csvTier: 4, color: '#f1f5f9' },
  { id: 33, cat: '리볼버', n: 'S&W 모델 10', ty: '더블 액션 서비스 리볼버', desc: '.38 스페셜 구경을 사용하는 표준 경찰·군용 리볼버', cal: '.38 S&W Special', lenCm: 24.5, rpm: 200, baseDmg: 38, dps: 126.7, pen: 0.34, hs: 2.20, mech: 'revolver', mag: 6, magChamber: 0, reloadTac: 2.5, reloadEmpty: 2.7, db: 153, csvTier: 1, color: '#9ca3af' },
  { id: 34, cat: '리볼버', n: 'S&W 모델 29', ty: '대구경 매그넘 리볼버', desc: '강력한 파괴력의 .44 매그넘 리볼버', cal: '.44 Remington Magnum', lenCm: 30.5, rpm: 150, baseDmg: 66, dps: 165.0, pen: 0.60, hs: 2.50, mech: 'revolver', mag: 6, magChamber: 0, reloadTac: 2.8, reloadEmpty: 3.0, db: 165, csvTier: 5, color: '#f8fafc' },
  { id: 35, cat: '리볼버', n: 'S&W 모델 500', ty: '초대구경 매그넘 리볼버', desc: '세계 최강급 위력의 .500 S&W 매그넘 리볼버', cal: '.500 S&W Magnum', lenCm: 38.1, rpm: 110, baseDmg: 85, dps: 155.8, pen: 0.68, hs: 2.50, mech: 'revolver', mag: 5, magChamber: 0, reloadTac: 3.1, reloadEmpty: 3.3, db: 170, csvTier: 6, color: '#fbbf24' },
  { id: 36, cat: '리볼버', n: '나강 M1895', ty: '가스 밀폐식 리볼버', desc: '실린더 전진 밀폐 구조로 소음기 장착이 가능한 리볼버', cal: '7.62×38mmR Nagant', lenCm: 35.0, rpm: 160, baseDmg: 36, dps: 96.0, pen: 0.36, hs: 2.20, mech: 'revolver', mag: 7, magChamber: 0, reloadTac: 5.2, reloadEmpty: 6.0, db: 130, csvTier: 1, silenced: true, color: '#94a3b8' },
  { id: 37, cat: '리볼버', n: '웨블리 리볼버', ty: '중절식 리볼버', desc: '총열을 아래로 꺾어 탄피를 일괄 배출하는 영국군 제식 리볼버', cal: '.455 Webley', lenCm: 28.6, rpm: 180, baseDmg: 48, dps: 144.0, pen: 0.35, hs: 2.30, mech: 'revolver', mag: 6, magChamber: 0, reloadTac: 2.2, reloadEmpty: 2.4, db: 156, csvTier: 2, color: '#9ca3af' },
  { id: 38, cat: '리볼버', n: '치아파 라이노', ty: '하부 총열식 리볼버', desc: '총열을 하단에 배치해 반동을 억제한 현대적 리볼버', cal: '.357 S&W Magnum', lenCm: 26.7, rpm: 210, baseDmg: 54, dps: 189.0, pen: 0.54, hs: 2.40, mech: 'revolver', mag: 6, magChamber: 0, reloadTac: 2.6, reloadEmpty: 2.8, db: 160, csvTier: 4, color: '#60a5fa' },

  { id: 39, cat: '기관단총', n: 'MP18', ty: '초기형 기관단총', desc: '세계 최초의 실용화 기관단총', cal: '9×19mm Parabellum', lenCm: 83.2, rpm: 500, baseDmg: 31, dps: 258.3, pen: 0.42, hs: 2.00, mech: 'open', mag: 32, magChamber: 0, reloadTac: 2.7, reloadEmpty: 3.1, db: 154, csvTier: 5, color: '#b07b4f' },
  { id: 40, cat: '기관단총', n: '톰슨 M1928', ty: '블리시 록 기관단총', desc: '.45 ACP 탄을 사용하는 2차대전 미군 주력 기관단총', cal: '.45 ACP (11.43×23mm)', lenCm: 85.2, rpm: 700, baseDmg: 37, dps: 431.7, pen: 0.38, hs: 2.00, mech: 'open', mag: 50, magChamber: 0, reloadTac: 2.9, reloadEmpty: 3.3, db: 158, csvTier: 8, color: '#c08457' },
  { id: 41, cat: '기관단총', n: 'MP40', ty: '오픈볼트 기관단총', desc: '프레스 가공 철판 공법을 도입한 독일군 기관단총', cal: '9×19mm Parabellum', lenCm: 83.3, rpm: 550, baseDmg: 32, dps: 293.3, pen: 0.43, hs: 2.00, mech: 'open', mag: 32, magChamber: 0, reloadTac: 2.1, reloadEmpty: 2.5, db: 154, csvTier: 6, color: '#94a3b8' },
  { id: 42, cat: '기관단총', n: 'PPSh-41', ty: '드럼탄창식 기관단총', desc: '71발 드럼탄창과 고연사력을 갖춘 소련제 기관단총', cal: '7.62×25mm Tokarev', lenCm: 84.3, rpm: 950, baseDmg: 28, dps: 443.3, pen: 0.48, hs: 2.00, mech: 'open', mag: 71, magChamber: 0, reloadTac: 3.0, reloadEmpty: 3.4, db: 157, csvTier: 9, color: '#b47c48' },
  { id: 43, cat: '기관단총', n: '스텐 기관단총', ty: '저가형 오픈볼트 기관단총', desc: '파이프 형태로 단순화해 대량 생산한 영국제 기관단총', cal: '9×19mm Parabellum', lenCm: 76.2, rpm: 550, baseDmg: 30, dps: 275.0, pen: 0.41, hs: 2.00, mech: 'open', mag: 32, magChamber: 0, reloadTac: 2.0, reloadEmpty: 2.4, db: 154, csvTier: 6, color: '#a1aab8' },
  { id: 44, cat: '기관단총', n: '우지', ty: '텔레스코픽 볼트 기관단총', desc: '노리쇠가 총열을 감싸 전장을 대폭 줄인 이스라엘제 기관단총', cal: '9×19mm Parabellum', lenCm: 65.0, rpm: 600, baseDmg: 31, dps: 310.0, pen: 0.42, hs: 2.00, mech: 'open', mag: 32, magChamber: 0, reloadTac: 1.9, reloadEmpty: 2.3, db: 155, csvTier: 6, color: '#94a3b8' },
  { id: 45, cat: '기관단총', n: 'HK MP5', ty: '롤러 지연 블로우백 기관단총', desc: '기관단총 중 최고의 명중률을 자랑하는 대테러 표준 총기', cal: '9×19mm Parabellum', lenCm: 68.0, rpm: 800, baseDmg: 31, dps: 413.3, pen: 0.45, hs: 2.10, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.4, db: 154, csvTier: 8, color: '#60a5fa' },
  { id: 46, cat: '기관단총', n: 'HK MP5K', ty: '초소형 기관단총', desc: '개머리판을 제거하고 총열을 줄인 은닉 경호용 모델', cal: '9×19mm Parabellum', lenCm: 32.5, rpm: 900, baseDmg: 29, dps: 435.0, pen: 0.42, hs: 2.10, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.4, db: 156, csvTier: 8, color: '#60a5fa' },
  { id: 47, cat: '기관단총', n: 'HK UMP45', ty: '대구경 폴리머 기관단총', desc: '.45 ACP 구경의 강한 저지력을 확보한 기관단총', cal: '.45 ACP (11.43×23mm)', lenCm: 69.0, rpm: 600, baseDmg: 39, dps: 390.0, pen: 0.40, hs: 2.10, mech: 'closed', mag: 25, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 157, csvTier: 7, color: '#9ca3af' },
  { id: 48, cat: '기관단총', n: 'FN P90', ty: '불펍식 개인방어화기/PDW', desc: '5.7mm 고속탄과 50발 상단 탄창을 갖춘 개인방어화기', cal: 'FN 5.7×28mm', lenCm: 50.5, rpm: 900, baseDmg: 26, dps: 390.0, pen: 0.74, hs: 2.10, mech: 'closed', mag: 50, magChamber: 1, reloadTac: 2.5, reloadEmpty: 3.0, db: 156, csvTier: 10, color: '#38bdf8' },
  { id: 49, cat: '기관단총', n: 'HK MP7', ty: '권총형 개인방어화기/PDW', desc: '4.6x30mm 철갑탄으로 방탄복을 관통하는 초경량 PDW', cal: 'HK 4.6×30mm', lenCm: 63.8, rpm: 950, baseDmg: 25, dps: 395.8, pen: 0.76, hs: 2.10, mech: 'closed', mag: 40, magChamber: 1, reloadTac: 1.7, reloadEmpty: 2.1, db: 155, csvTier: 10, color: '#38bdf8' },
  { id: 50, cat: '기관단총', n: '크리스 벡터', ty: '반동 억제식 기관단총', desc: '노리쇠 하강 구조로 총구 들림을 억제한 초고연사 기관단총', cal: '.45 ACP (11.43×23mm)', lenCm: 61.7, rpm: 1200, baseDmg: 34, dps: 680.0, pen: 0.39, hs: 2.00, mech: 'closed', mag: 25, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 158, csvTier: 13, color: '#fbbf24' },
  { id: 51, cat: '기관단총', n: 'K1A', ty: '가스 직동식 기관단총', desc: '5.56mm 소총탄을 사용하는 한국군 제식 단축형 카빈/기관단총', cal: '5.56×45mm NATO (KM193)', lenCm: 83.8, rpm: 750, baseDmg: 34, dps: 425.0, pen: 0.68, hs: 2.20, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 162, csvTier: 11, color: '#34d399' },

  { id: 52, cat: '산탄총', n: '더블 배럴 산탄총 (소드오프)', ty: '중절식 쌍열 단축 산탄총', desc: '총열과 개머리판을 짧게 자른 수평쌍대(Side-by-Side) 근접 산탄총. 극단적인 확산도와 순간 화력을 지님.', cal: '12 게이지 벅샷 (12 Gauge 00 Buck)', lenCm: 52.0, rpm: 120, baseDmg: 115, dps: 230.0, pen: 0.18, hs: 1.35, mech: 'break', mag: 2, magChamber: 0, reloadTac: 2.4, reloadEmpty: 2.4, db: 164, csvTier: 6, pellets: 8, color: '#b45309' },
  { id: 53, cat: '산탄총', n: '윈체스터 M1887', ty: '레버액션 산탄총', desc: '서부시대 감성의 회전식 레버액션 샷건. 발사 후 하단 레버를 크게 돌려 탄피를 배출하고 차탄을 장전.', cal: '12 게이지 벅샷 (12 Gauge)', lenCm: 99.7, rpm: 65, baseDmg: 105, dps: 113.7, pen: 0.22, hs: 1.35, mech: 'closed', mag: 5, magChamber: 1, reloadTac: 4.2, reloadEmpty: 4.8, db: 161, csvTier: 3, pellets: 7, color: '#c08457' },
  { id: 54, cat: '산탄총', n: '레밍턴 M870', ty: '펌프액션 전투 산탄총', desc: '세계에서 가장 널리 쓰이는 표준 펌프액션 샷건. 높은 신뢰성과 안정적인 근거리 제압력을 보유.', cal: '12 게이지 00 벅샷 (12 Gauge)', lenCm: 105.0, rpm: 72, baseDmg: 100, dps: 120.0, pen: 0.25, hs: 1.40, mech: 'closed', mag: 6, magChamber: 1, reloadTac: 4.2, reloadEmpty: 4.9, db: 160, csvTier: 3, pellets: 7, color: '#b47c48' },
  { id: 55, cat: '산탄총', n: '모스버그 590A1', ty: '군용 펌프액션 산탄총', desc: '미군 표준 제식 사양으로 두꺼운 총열과 금속 방아쇠울, 대검 장착구 및 8발 대용량 관형 탄창을 탑재.', cal: '12 게이지 00 벅샷 (12 Gauge)', lenCm: 104.1, rpm: 75, baseDmg: 102, dps: 127.5, pen: 0.27, hs: 1.40, mech: 'closed', mag: 8, magChamber: 1, reloadTac: 5.2, reloadEmpty: 5.9, db: 160, csvTier: 4, pellets: 7, color: '#64748b' },
  { id: 56, cat: '산탄총', n: 'SPAS-12', ty: '펌프/반자동 전환식 산탄총', desc: '아이코닉한 천공 방열판과 접이식 철제 개머리판을 갖춘 이탈리아제 전술 산탄총. 고화력과 빠른 연사력이 특징.', cal: '12 게이지 00 벅샷 (12 Gauge)', lenCm: 84.0, rpm: 180, baseDmg: 98, dps: 294.0, pen: 0.28, hs: 1.40, mech: 'closed', mag: 8, magChamber: 1, reloadTac: 5.0, reloadEmpty: 5.7, db: 161, csvTier: 7, pellets: 7, color: '#94a3b8' },
  { id: 57, cat: '산탄총', n: '베넬리 M4 (M1014)', ty: '가스압 반자동 전투 산탄총', desc: '미 해병대 제식(M1014). 독자적인 ARGO 듀얼 가스 시스템으로 반동을 억제하고 매우 빠른 반자동 속사가 가능.', cal: '12 게이지 00 벅샷 (12 Gauge)', lenCm: 101.0, rpm: 240, baseDmg: 94, dps: 376.0, pen: 0.30, hs: 1.40, mech: 'closed', mag: 7, magChamber: 1, reloadTac: 4.3, reloadEmpty: 4.9, db: 159, csvTier: 8, pellets: 7, color: '#71717a' },
  { id: 58, cat: '산탄총', n: '켈텍 KSG', ty: '불펍 듀얼 튜브 펌프 산탄총', desc: '짧은 전장에 2개의 관형 탄창(각 7발)을 나란히 탑재해 총 14+1발의 압도적 장탄수를 자랑하는 불펍 펌프 샷건.', cal: '12 게이지 벅샷 / 슬러그 (12 Gauge)', lenCm: 66.3, rpm: 78, baseDmg: 98, dps: 127.4, pen: 0.28, hs: 1.40, mech: 'closed', mag: 14, magChamber: 1, reloadTac: 7.5, reloadEmpty: 8.2, db: 161, csvTier: 4, pellets: 7, color: '#38bdf8' },
  { id: 59, cat: '산탄총', n: 'DP-12', ty: '쌍열 불펍 펌프액션 산탄총', desc: '한 번의 펌프 작동으로 2발을 장전하고 방아쇠를 2번 연속 격발하는 괴물 같은 16발 쌍열 펌프 샷건.', cal: '12 게이지 00 벅샷 (12 Gauge)', lenCm: 74.9, rpm: 160, baseDmg: 102, dps: 272.0, pen: 0.30, hs: 1.38, mech: 'closed', mag: 14, magChamber: 2, reloadTac: 7.6, reloadEmpty: 8.4, db: 162, csvTier: 7, pellets: 8, color: '#60a5fa' },
  { id: 60, cat: '산탄총', n: '사이가-12 (Saiga-12)', ty: '탄창식 반자동 산탄총', desc: 'AK 소총 플랫폼을 기반으로 설계된 탄창식 반자동 샷건. 튜브 장전 대신 박스 탄창이나 드럼 탄창을 고속 교체.', cal: '12 게이지 00 벅샷 (12 Gauge)', lenCm: 106.0, rpm: 260, baseDmg: 88, dps: 381.3, pen: 0.30, hs: 1.38, mech: 'closed', mag: 8, magChamber: 1, reloadTac: 2.3, reloadEmpty: 2.9, db: 160, csvTier: 8, pellets: 6, color: '#9ca3af' },
  { id: 61, cat: '산탄총', n: 'Origin-12', ty: '전술 모듈러 반자동 산탄총', desc: '현대 전술 사격에 최적화된 초고속 반자동 탄창식 샷건. 드럼 탄창과 전방 피카티니 레일 확장성을 지원.', cal: '12 게이지 벅샷 (12 Gauge)', lenCm: 90.5, rpm: 300, baseDmg: 86, dps: 430.0, pen: 0.32, hs: 1.38, mech: 'closed', mag: 10, magChamber: 1, reloadTac: 2.1, reloadEmpty: 2.6, db: 159, csvTier: 9, pellets: 6, color: '#a3a3a3' },
  { id: 62, cat: '산탄총', n: 'USAS-12', ty: '완전자동 전투 산탄총', desc: '대한민국 대우정밀이 개발한 대표적 완전자동 샷건. 20발 드럼 탄창을 끼워 좁은 복도를 제압하는 화력을 보유.', cal: '12 게이지 벅샷 / 고폭탄 (12 Gauge)', lenCm: 96.0, rpm: 360, baseDmg: 82, dps: 492.0, pen: 0.34, hs: 1.35, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.7, reloadEmpty: 3.3, db: 160, csvTier: 11, pellets: 6, color: '#6b7280' },
  { id: 63, cat: '산탄총', n: 'AA-12', ty: '저반동 완전자동 산탄총', desc: '특수 완충 스프링(콘스탄트 리코일)으로 반동을 극한까지 억제한 완전자동 산탄총. 최상위 티어 근접 화력 화기.', cal: '12 게이지 벅샷 / FRAG-12 유탄', lenCm: 99.1, rpm: 300, baseDmg: 85, dps: 425.0, pen: 0.36, hs: 1.38, mech: 'closed', mag: 20, magChamber: 0, reloadTac: 2.6, reloadEmpty: 3.1, db: 158, csvTier: 10, pellets: 6, color: '#e2e8f0' },

  { id: 64, cat: '소총', n: '모신나강 M1891/30', ty: '볼트액션 소총', desc: '7.62x54mmR 강선탄을 쓰는 러시아·소련 제식 볼트액션 소총', cal: '7.62×54mmR', lenCm: 123.2, rpm: 38, baseDmg: 86, dps: 54.5, pen: 0.82, hs: 2.50, mech: 'bolt', mag: 5, magChamber: 0, reloadTac: 3.2, reloadEmpty: 3.6, db: 164, csvTier: 4, color: '#b45309' },
  { id: 65, cat: '소총', n: '마우저 Kar98k', ty: '볼트액션 소총', desc: '현대 볼트액션 소총의 기준을 확립한 독일군 제식 소총', cal: '7.92×57mm Mauser', lenCm: 111.0, rpm: 40, baseDmg: 85, dps: 56.7, pen: 0.81, hs: 2.50, mech: 'bolt', mag: 5, magChamber: 0, reloadTac: 3.0, reloadEmpty: 3.4, db: 163, csvTier: 4, color: '#a16207' },
  { id: 66, cat: '소총', n: '리-엔필드 No.4 Mk I', ty: '볼트액션 소총', desc: '매끄러운 노리쇠 작동으로 빠른 속사가 가능했던 영국군 소총', cal: '.303 British (7.7×56mmR)', lenCm: 112.9, rpm: 48, baseDmg: 82, dps: 65.6, pen: 0.79, hs: 2.50, mech: 'bolt', mag: 10, magChamber: 0, reloadTac: 3.5, reloadEmpty: 4.2, db: 162, csvTier: 4, color: '#b47c48' },
  { id: 67, cat: '소총', n: 'M1 가랜드', ty: '가스 작동식 반자동 소총', desc: '.30-06 스프링필드 강탄을 쓰는 2차대전 미군 제식 반자동 소총', cal: '.30-06 Springfield (7.62×63mm)', lenCm: 110.7, rpm: 240, baseDmg: 64, dps: 256.0, pen: 0.80, hs: 2.40, mech: 'closed', mag: 8, magChamber: 0, reloadTac: 2.8, reloadEmpty: 2.8, db: 163, csvTier: 7, color: '#c08457' },
  { id: 68, cat: '소총', n: 'M1 카빈', ty: '쇼트 스트로크 반자동 카빈', desc: '경량 탄환을 사용해 반동이 적고 기동성이 뛰어난 반자동 카빈', cal: '.30 Carbine (7.62×33mm)', lenCm: 90.4, rpm: 320, baseDmg: 42, dps: 224.0, pen: 0.52, hs: 2.20, mech: 'closed', mag: 15, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.4, db: 156, csvTier: 5, color: '#b47c48' },
  { id: 69, cat: '소총', n: 'SKS', ty: '틸팅 볼트 반자동 소총', desc: '7.62x39mm탄을 사용하는 내구성 높은 구소련 반자동 소총', cal: '7.62×39mm M43', lenCm: 102.1, rpm: 280, baseDmg: 52, dps: 242.7, pen: 0.68, hs: 2.30, mech: 'closed', mag: 10, magChamber: 0, reloadTac: 3.0, reloadEmpty: 3.3, db: 160, csvTier: 6, color: '#b47c48' },
  { id: 70, cat: '소총', n: 'StG44', ty: '초기형 돌격소총', desc: '현대 돌격소총 개념을 창시한 독일제 7.92mm 쿠르츠 소총', cal: '7.92×33mm Kurz', lenCm: 94.0, rpm: 550, baseDmg: 41, dps: 375.8, pen: 0.64, hs: 2.20, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 2.1, reloadEmpty: 2.6, db: 159, csvTier: 9, color: '#94a3b8' },
  { id: 71, cat: '소총', n: 'AK-47', ty: '롱 스트로크 가스 피스톤 돌격소총', desc: '7.62x39mm탄의 강한 저지력과 압도적 신뢰성의 돌격소총', cal: '7.62×39mm M43', lenCm: 88.0, rpm: 600, baseDmg: 44, dps: 440.0, pen: 0.70, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.5, db: 162, csvTier: 12, color: '#c08457' },
  { id: 72, cat: '소총', n: 'AKM', ty: '프레스 가공 돌격소총', desc: '철판 프레스 공법으로 경량화하고 총구 앙등 억제기를 단 AK 개량형', cal: '7.62×39mm M43', lenCm: 88.0, rpm: 600, baseDmg: 44, dps: 440.0, pen: 0.70, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.5, db: 162, csvTier: 12, color: '#c08457' },
  { id: 73, cat: '소총', n: 'AK-74', ty: '소구경 고속탄 돌격소총', desc: '5.45x39mm 고속탄으로 반동을 줄이고 명중률을 높인 소총', cal: '5.45×39mm M74', lenCm: 94.3, rpm: 650, baseDmg: 36, dps: 390.0, pen: 0.74, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.5, db: 160, csvTier: 10, color: '#e07a3d' },
  { id: 74, cat: '소총', n: 'AK-12', ty: '현대화 돌격소총', desc: '피카티니 레일과 인체공학적 개량을 거친 현용 러시아군 제식 소총', cal: '5.45×39mm (7N6 / 7N10)', lenCm: 92.2, rpm: 700, baseDmg: 36, dps: 420.0, pen: 0.75, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.4, db: 160, csvTier: 12, color: '#94a3b8' },
  { id: 75, cat: '소총', n: 'M16A1', ty: '가스 직동식 돌격소총', desc: '5.56mm탄과 경량 소재를 도입한 베트남전 미군 주력 소총', cal: '5.56×45mm NATO (M193)', lenCm: 98.6, rpm: 800, baseDmg: 37, dps: 493.3, pen: 0.76, hs: 2.30, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 159, csvTier: 13, color: '#60a5fa' },
  { id: 76, cat: '소총', n: 'M16A4', ty: '3점사 돌격소총', desc: '긴 총열의 높은 탄속과 모듈러 레일을 갖춘 소총', cal: '5.56×45mm NATO (M855)', lenCm: 100.0, rpm: 800, baseDmg: 38, dps: 506.7, pen: 0.78, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 160, csvTier: 13, color: '#60a5fa' },
  { id: 77, cat: '소총', n: 'M4A1 카빈', ty: '단축형 돌격소총', desc: '근접전과 기동성에 최적화된 현용 미군 주력 카빈', cal: '5.56×45mm NATO (M855A1)', lenCm: 83.8, rpm: 800, baseDmg: 35, dps: 466.7, pen: 0.73, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.7, reloadEmpty: 2.1, db: 161, csvTier: 12, color: '#38bdf8' },
  { id: 78, cat: '소총', n: 'FN FAL', ty: '전투소총', desc: '7.62x51mm NATO탄을 사용하는 냉전기 서방 표준 전투소총', cal: '7.62×51mm NATO', lenCm: 109.0, rpm: 650, baseDmg: 54, dps: 585.0, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.1, reloadEmpty: 2.5, db: 164, csvTier: 14, color: '#a1aab8' },
  { id: 79, cat: '소총', n: 'HK G3', ty: '롤러 지연 블로우백 전투소총', desc: '강한 반동과 높은 정밀도를 지닌 독일제 7.62mm 전투소총', cal: '7.62×51mm NATO', lenCm: 102.5, rpm: 550, baseDmg: 55, dps: 504.2, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.2, reloadEmpty: 2.7, db: 164, csvTier: 14, color: '#84cc16' },
  { id: 80, cat: '소총', n: 'M14', ty: '가스 작동식 전투소총', desc: 'M1 가랜드에 연사 기능과 20발 탄창을 결합한 미군 전투소총', cal: '7.62×51mm NATO', lenCm: 112.6, rpm: 700, baseDmg: 54, dps: 630.0, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.1, reloadEmpty: 2.6, db: 164, csvTier: 15, color: '#b47c48' },
  { id: 81, cat: '소총', n: 'Steyr AUG', ty: '불펍식 돌격소총', desc: '긴 총열의 탄속을 유지하면서 전장을 줄인 오스트리아 불펍 소총', cal: '5.56×45mm NATO', lenCm: 79.0, rpm: 700, baseDmg: 37, dps: 431.7, pen: 0.77, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 2.2, reloadEmpty: 2.7, db: 159, csvTier: 12, scoped: true, color: '#84cc16' },
  { id: 82, cat: '소총', n: 'FAMAS', ty: '레버 지연 블로우백 불펍 돌격소총', desc: '분당 1,000발에 달하는 고연사력을 지닌 프랑스제 불펍 소총', cal: '5.56×45mm NATO', lenCm: 75.7, rpm: 1000, baseDmg: 34, dps: 566.7, pen: 0.74, hs: 2.20, mech: 'closed', mag: 25, magChamber: 1, reloadTac: 2.3, reloadEmpty: 2.8, db: 158, csvTier: 14, color: '#94a3b8' },
  { id: 83, cat: '소총', n: 'L85A2 / SA80', ty: '불펍식 돌격소총', desc: '높은 단발 명중률을 자랑하는 영국군 제식 불펍 소총', cal: '5.56×45mm NATO', lenCm: 78.5, rpm: 650, baseDmg: 37, dps: 400.8, pen: 0.77, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 2.2, reloadEmpty: 2.7, db: 159, csvTier: 11, scoped: true, color: '#84cc16' },
  { id: 84, cat: '소총', n: 'K2 소총', ty: '가스 피스톤 돌격소총', desc: '한국군 주력 5.56mm 돌격소총', cal: '5.56×45mm NATO (K100)', lenCm: 98.0, rpm: 750, baseDmg: 37, dps: 462.5, pen: 0.76, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 160, csvTier: 12, color: '#34d399' },
  { id: 85, cat: '소총', n: 'K2C1', ty: '레일 개량형 돌격소총', desc: '피카티니 레일과 신축식 개머리판을 적용한 K2 현대화 모델', cal: '5.56×45mm NATO (K100)', lenCm: 97.5, rpm: 750, baseDmg: 37, dps: 462.5, pen: 0.76, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 160, csvTier: 12, color: '#34d399' },
  { id: 86, cat: '소총', n: 'HK G36', ty: '쇼트 스트로크 가스 피스톤 돌격소총', desc: '강화 폴리머 소재를 대거 적용한 경량 독일 연방군 소총', cal: '5.56×45mm NATO', lenCm: 99.9, rpm: 750, baseDmg: 36, dps: 450.0, pen: 0.75, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.3, db: 158, csvTier: 12, scoped: true, color: '#60a5fa' },
  { id: 87, cat: '소총', n: 'HK416', ty: '쇼트 스트로크 가스 피스톤 돌격소총', desc: '내구성과 신뢰성을 극대화한 특수부대 선호 돌격소총', cal: '5.56×45mm NATO', lenCm: 85.0, rpm: 850, baseDmg: 36, dps: 510.0, pen: 0.75, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.7, reloadEmpty: 2.1, db: 160, csvTier: 13, color: '#38bdf8' },
  { id: 88, cat: '소총', n: 'SIG MCX Spear / XM7', ty: '차세대 돌격/전투소총', desc: '최신 방탄복 관통을 위해 6.8x51mm 고압탄을 쓰는 미 육군 차세대 소총', cal: '6.8×51mm Common Cartridge (.277 SIG Fury)', lenCm: 91.4, rpm: 800, baseDmg: 48, dps: 640.0, pen: 0.88, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.3, db: 165, csvTier: 15, silenced: true, color: '#d4b483' },

  { id: 89, cat: '지정사수소총', n: '드라구노프 SVD', ty: '반자동 지정사수소총', desc: '7.62x54mmR탄을 쓰는 세계 최초의 정립된 지정사수소총', cal: '7.62×54mmR (7N1 / 7N14 저격탄)', lenCm: 122.5, rpm: 240, baseDmg: 66, dps: 264.0, pen: 0.83, hs: 2.40, mech: 'closed', mag: 10, magChamber: 1, reloadTac: 2.2, reloadEmpty: 2.7, db: 163, csvTier: 8, scoped: true, color: '#c08457' },
  { id: 90, cat: '지정사수소총', n: 'Mk 12 SPR', ty: '특수목적 지정사수소총', desc: '정밀 자유유동 총열을 장착한 5.56mm 중거리 지정사수소총', cal: '5.56×45mm NATO (Mk 262 Mod 1)', lenCm: 105.0, rpm: 350, baseDmg: 46, dps: 268.3, pen: 0.79, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 1.9, reloadEmpty: 2.3, db: 134, csvTier: 7, silenced: true, scoped: true, color: '#64748b' },
  { id: 91, cat: '지정사수소총', n: 'M14 EBR', ty: '개량형 전투/지정사수소총', desc: '알루미늄 섀시로 명중률을 높인 7.62mm 지정사수소총', cal: '7.62×51mm NATO (M118LR)', lenCm: 96.0, rpm: 260, baseDmg: 62, dps: 268.7, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.2, reloadEmpty: 2.7, db: 163, csvTier: 9, scoped: true, color: '#cbd5e1' },
  { id: 92, cat: '지정사수소총', n: 'HK417 / G28', ty: '7.62mm 지정사수소총', desc: 'HK416을 7.62mm 구경으로 확대한 독일 연방군 지정사수소총', cal: '7.62×51mm NATO', lenCm: 108.2, rpm: 280, baseDmg: 61, dps: 284.7, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.4, db: 163, csvTier: 9, scoped: true, color: '#d4b483' },
  { id: 93, cat: '지정사수소총', n: 'FN SCAR-H TPR / Mk 20 SSR', ty: '저격지원 지정사수소총', desc: '연장 총열과 정밀 방아쇠를 탑재한 특수전 DMR', cal: '7.62×51mm NATO (M118LR)', lenCm: 103.0, rpm: 270, baseDmg: 63, dps: 283.5, pen: 0.83, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.4, db: 163, csvTier: 10, scoped: true, color: '#d4b483' },
  { id: 94, cat: '지정사수소총', n: 'L129A1', ty: '샤프슈터 지정사수소총', desc: '산악전 장거리 교전을 위해 영국군이 도입한 7.62mm DMR', cal: '7.62×51mm NATO', lenCm: 99.0, rpm: 280, baseDmg: 61, dps: 284.7, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.4, db: 163, csvTier: 9, scoped: true, color: '#a3a3a3' },
  { id: 95, cat: '지정사수소총', n: 'KAC SR-25 / Mk 11 Mod 0', ty: '정밀 지정사수소총', desc: 'AR-10 구조를 현대화해 저격총급 명중률을 구현한 DMR', cal: '7.62×51mm NATO (M118LR)', lenCm: 115.0, rpm: 290, baseDmg: 62, dps: 299.7, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.4, db: 136, csvTier: 10, silenced: true, scoped: true, color: '#94a3b8' },

  { id: 96, cat: '저격소총', n: '레밍턴 M24', ty: '볼트액션 저격소총', desc: '7.62mm NATO탄을 쓰는 미 육군 표준 볼트액션 저격총', cal: '7.62×51mm NATO (M118LR)', lenCm: 109.2, rpm: 36, baseDmg: 92, dps: 55.2, pen: 0.84, hs: 2.60, mech: 'bolt', mag: 5, magChamber: 0, reloadTac: 3.4, reloadEmpty: 3.8, db: 164, csvTier: 5, scoped: true, color: '#94a3b8' },
  { id: 97, cat: '저격소총', n: 'M40A5', ty: '볼트액션 저격소총', desc: '미 해병대 총기 제작창에서 수작업 정밀 튜닝한 볼트액션 저격총', cal: '7.62×51mm NATO (M118LR)', lenCm: 112.4, rpm: 38, baseDmg: 93, dps: 58.9, pen: 0.84, hs: 2.60, mech: 'bolt', mag: 5, magChamber: 1, reloadTac: 2.4, reloadEmpty: 3.0, db: 165, csvTier: 5, scoped: true, color: '#84cc16' },
  { id: 98, cat: '저격소총', n: 'AWM / L115A3', ty: '매그넘 볼트액션 저격소총', desc: '.338 라푸아 매그넘 탄으로 초장거리 표적을 제압하는 저격총', cal: '.338 Lapua Magnum (8.6×70mm)', lenCm: 127.0, rpm: 32, baseDmg: 112, dps: 59.7, pen: 0.92, hs: 2.80, mech: 'bolt', mag: 5, magChamber: 1, reloadTac: 2.5, reloadEmpty: 3.1, db: 168, csvTier: 7, scoped: true, color: '#84cc16' },
  { id: 99, cat: '저격소총', n: '사코 TRG-42', ty: '볼트액션 저격소총', desc: '극한의 혹한 환경에서도 완벽 작동하는 핀란드제 .338 저격총', cal: '.338 Lapua Magnum (8.6×70mm)', lenCm: 120.0, rpm: 34, baseDmg: 110, dps: 62.3, pen: 0.91, hs: 2.80, mech: 'bolt', mag: 5, magChamber: 1, reloadTac: 2.5, reloadEmpty: 3.1, db: 168, csvTier: 6, scoped: true, color: '#38bdf8' },
  { id: 100, cat: '저격소총', n: '체이탁 M200 인터벤션', ty: '초장거리 볼트액션 저격소총', desc: '.408 체이탁 특수탄으로 2km 이상 정밀 사격이 가능한 저격총', cal: '.408 CheyTac (10.3×77mm)', lenCm: 134.6, rpm: 28, baseDmg: 125, dps: 58.3, pen: 0.95, hs: 3.00, mech: 'bolt', mag: 7, magChamber: 1, reloadTac: 2.8, reloadEmpty: 3.5, db: 171, csvTier: 8, scoped: true, color: '#fbbf24' },
  { id: 101, cat: '저격소총', n: 'K14 저격소총', ty: '볼트액션 저격소총', desc: '독자 기술로 개발되어 한국군에 보급된 7.62mm 정밀 저격총', cal: '7.62×51mm NATO (정밀저격탄)', lenCm: 115.0, rpm: 38, baseDmg: 92, dps: 58.3, pen: 0.84, hs: 2.60, mech: 'bolt', mag: 5, magChamber: 1, reloadTac: 2.4, reloadEmpty: 3.0, db: 164, csvTier: 5, scoped: true, color: '#34d399' },
  { id: 102, cat: '저격소총', n: '맥밀란 TAC-50', ty: '볼트액션 대물 저격소총', desc: '3,540m 실전 최장거리 저격 기록을 보유한 .50구경 저격총', cal: '.50 BMG (12.7×99mm NATO)', lenCm: 144.8, rpm: 24, baseDmg: 145, dps: 58.0, pen: 0.98, hs: 3.00, mech: 'bolt', mag: 5, magChamber: 1, reloadTac: 3.1, reloadEmpty: 3.9, db: 175, csvTier: 9, scoped: true, color: '#f59e0b' },
  { id: 103, cat: '저격소총', n: '바렛 MRAD / Mk 22', ty: '멀티 구경 볼트액션 저격소총', desc: '현장에서 총열을 교체해 다중 구경을 쓰는 차세대 저격총', cal: '.338 Norma Magnum (및 .300 NM / 7.62mm)', lenCm: 125.5, rpm: 35, baseDmg: 114, dps: 66.5, pen: 0.92, hs: 2.80, mech: 'bolt', mag: 10, magChamber: 1, reloadTac: 2.5, reloadEmpty: 3.1, db: 168, csvTier: 7, scoped: true, color: '#d4b483' },

  { id: 104, cat: '반자동저격소총', n: '바렛 M82A1 / M107', ty: '반자동 대물 저격소총', desc: '.50 BMG 탄을 연달아 사격해 차량·장비를 파괴하는 대물 저격총', cal: '.50 BMG (12.7×99mm Mk 211 Raufoss)', lenCm: 144.8, rpm: 140, baseDmg: 138, dps: 322.0, pen: 0.96, hs: 2.80, mech: 'closed', mag: 10, magChamber: 1, reloadTac: 2.9, reloadEmpty: 3.6, db: 176, csvTier: 14, scoped: true, color: '#f97316' },
  { id: 105, cat: '반자동저격소총', n: 'M110 SASS', ty: '반자동 저격 시스템', desc: '소음기 운용과 빠른 후속타 사격이 가능한 미 육군 반자동 저격총', cal: '7.62×51mm NATO (M118LR)', lenCm: 118.1, rpm: 260, baseDmg: 68, dps: 294.7, pen: 0.83, hs: 2.50, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.4, db: 136, csvTier: 11, silenced: true, scoped: true, color: '#d4b483' },
  { id: 106, cat: '반자동저격소총', n: '발터 WA 2000', ty: '불펍식 반자동 저격소총', desc: '대테러 작전용으로 극소량 수제작된 최고급 불펍 반자동 저격총', cal: '.300 Winchester Magnum', lenCm: 90.5, rpm: 200, baseDmg: 84, dps: 280.0, pen: 0.86, hs: 2.60, mech: 'closed', mag: 6, magChamber: 1, reloadTac: 2.5, reloadEmpty: 3.0, db: 167, csvTier: 11, scoped: true, color: '#f59e0b' },
  { id: 107, cat: '반자동저격소총', n: 'PSG1', ty: '롤러 지연 블로우백 반자동 저격소총', desc: '반자동 저격총 중 최고 수준의 명중률을 지닌 독일제 명총', cal: '7.62×51mm NATO', lenCm: 123.0, rpm: 240, baseDmg: 72, dps: 288.0, pen: 0.84, hs: 2.50, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.2, reloadEmpty: 2.7, db: 164, csvTier: 11, scoped: true, color: '#60a5fa' },
  { id: 108, cat: '반자동저격소총', n: '드라구노프 SVU', ty: '불펍식 반자동 저격소총', desc: '시가전·공수작전용으로 SVD를 불펍 형태로 단축한 반자동 저격총', cal: '7.62×54mmR', lenCm: 90.0, rpm: 240, baseDmg: 65, dps: 260.0, pen: 0.82, hs: 2.40, mech: 'closed', mag: 10, magChamber: 1, reloadTac: 2.3, reloadEmpty: 2.8, db: 145, csvTier: 8, silenced: true, scoped: true, color: '#94a3b8' },

  { id: 109, cat: '자동저격소총', n: 'VSS 빈토레즈', ty: '일체형 소음 자동저격소총', desc: '9x39mm 아음속 철갑탄과 완전자동 사격을 지원하는 러시아 특수부대 저격총', cal: '9×39mm (SP-5 / SP-6 아음속 철갑탄)', lenCm: 89.4, rpm: 700, baseDmg: 48, dps: 560.0, pen: 0.85, hs: 2.30, mech: 'closed', mag: 10, magChamber: 1, reloadTac: 2.0, reloadEmpty: 2.5, db: 118, csvTier: 14, silenced: true, scoped: true, color: '#a78bfa' },
  { id: 110, cat: '자동저격소총', n: 'OTs-03 SVU-A', ty: '완전자동 불펍 저격소총', desc: '근접 돌입 시 비상 화력 투사를 위해 완전자동 기능을 추가한 저격총', cal: '7.62×54mmR', lenCm: 90.0, rpm: 650, baseDmg: 64, dps: 693.3, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.4, reloadEmpty: 2.9, db: 146, csvTier: 15, scoped: true, color: '#94a3b8' },
  { id: 111, cat: '자동저격소총', n: 'M21A5 크레이지 호스', ty: '선택사격 저격소총', desc: 'M14 저격 버전에 근접 방어용 완전자동 기능을 유지한 개량 저격총', cal: '7.62×51mm NATO (M118LR)', lenCm: 112.6, rpm: 700, baseDmg: 60, dps: 700.0, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.1, reloadEmpty: 2.6, db: 164, csvTier: 15, scoped: true, color: '#84cc16' },
  { id: 112, cat: '자동저격소총', n: 'H&K G3SG/1', ty: '선택사격 저격소총', desc: '정밀 선별된 G3에 조준경을 달되 완전자동 조정간을 남긴 저격총', cal: '7.62×51mm NATO', lenCm: 102.5, rpm: 550, baseDmg: 61, dps: 559.2, pen: 0.82, hs: 2.40, mech: 'closed', mag: 20, magChamber: 1, reloadTac: 2.2, reloadEmpty: 2.7, db: 164, csvTier: 14, scoped: true, color: '#60a5fa' },

  { id: 113, cat: '분대지원화기', n: 'M249 SAW', ty: '탄띠/탄창 겸용 분대지원화기', desc: '보병 분대 화력 지원을 담당하는 5.56mm 분대지원화기', cal: '5.56×45mm NATO (M855 / M856 예광탄)', lenCm: 104.0, rpm: 800, baseDmg: 36, dps: 480.0, pen: 0.76, hs: 2.20, mech: 'open', mag: 200, magChamber: 0, reloadTac: 4.6, reloadEmpty: 5.2, db: 161, csvTier: 13, color: '#38bdf8' },
  { id: 114, cat: '분대지원화기', n: 'K3 기관총', ty: '분대지원화기', desc: '보병 분대의 지속 제압 사격을 위해 개발된 국산 5.56mm 분대지원화기', cal: '5.56×45mm NATO (K100)', lenCm: 103.0, rpm: 850, baseDmg: 36, dps: 510.0, pen: 0.76, hs: 2.20, mech: 'open', mag: 200, magChamber: 0, reloadTac: 4.5, reloadEmpty: 5.1, db: 161, csvTier: 14, color: '#34d399' },
  { id: 115, cat: '분대지원화기', n: 'M27 IAR', ty: '탄창식 보병자동소총', desc: '기동성과 정밀 사격으로 분대지원화기를 대체한 미 해병대 화기', cal: '5.56×45mm NATO (M855A1)', lenCm: 93.7, rpm: 850, baseDmg: 37, dps: 524.2, pen: 0.77, hs: 2.30, mech: 'closed', mag: 30, magChamber: 1, reloadTac: 1.8, reloadEmpty: 2.2, db: 160, csvTier: 13, scoped: true, color: '#60a5fa' },
  { id: 116, cat: '분대지원화기', n: 'RPK', ty: '탄창식 분대지원화기', desc: 'AK-47의 총열을 늘리고 양각대를 달아 분대 화력을 보강한 7.62mm 화기', cal: '7.62×39mm M43', lenCm: 104.0, rpm: 600, baseDmg: 45, dps: 450.0, pen: 0.71, hs: 2.20, mech: 'closed', mag: 40, magChamber: 1, reloadTac: 2.3, reloadEmpty: 2.8, db: 162, csvTier: 12, color: '#c08457' },
  { id: 117, cat: '분대지원화기', n: 'RPK-74', ty: '소구경 분대지원화기', desc: '5.45mm탄과 45발 대용량 탄창을 사용하는 러시아 보병 분대지원화기', cal: '5.45×39mm M74', lenCm: 106.0, rpm: 650, baseDmg: 37, dps: 400.8, pen: 0.75, hs: 2.20, mech: 'closed', mag: 45, magChamber: 1, reloadTac: 2.2, reloadEmpty: 2.7, db: 160, csvTier: 11, color: '#e07a3d' },
  { id: 118, cat: '분대지원화기', n: 'SIG XM250', ty: '차세대 분대지원화기', desc: 'M249를 대체하기 위해 도입된 신형 6.8mm 구경 초경량 분대지원화기', cal: '6.8×51mm Common Cartridge', lenCm: 106.3, rpm: 750, baseDmg: 47, dps: 587.5, pen: 0.88, hs: 2.30, mech: 'open', mag: 100, magChamber: 0, reloadTac: 3.5, reloadEmpty: 4.0, db: 164, csvTier: 15, silenced: true, color: '#d4b483' },

  { id: 119, cat: '경기관총', n: '브렌 경기관총', ty: '상부 탄창식 경기관총', desc: '상부 탄창 구조와 높은 명중률을 지닌 2차대전 영국군 경기관총', cal: '.303 British (7.7×56mmR)', lenCm: 115.6, rpm: 500, baseDmg: 52, dps: 433.3, pen: 0.79, hs: 2.30, mech: 'open', mag: 30, magChamber: 0, reloadTac: 2.3, reloadEmpty: 2.7, db: 163, csvTier: 13, color: '#b47c48' },
  { id: 120, cat: '경기관총', n: '네게브 NG7', ty: '경기관총', desc: '단발 사격이 가능할 정도로 반동 제어가 뛰어난 7.62mm 경기관총', cal: '7.62×51mm NATO', lenCm: 102.0, rpm: 700, baseDmg: 51, dps: 595.0, pen: 0.82, hs: 2.30, mech: 'open', mag: 100, magChamber: 0, reloadTac: 4.4, reloadEmpty: 5.0, db: 164, csvTier: 14, color: '#60a5fa' },
  { id: 121, cat: '경기관총', n: 'MG42', ty: '다목적 기관총', desc: '분당 1,200발의 압도적 발사 속도로 적을 제압하는 독일군 다목적 기관총', cal: '7.92×57mm Mauser', lenCm: 122.0, rpm: 1200, baseDmg: 50, dps: 1000.0, pen: 0.81, hs: 2.20, mech: 'open', mag: 50, magChamber: 0, reloadTac: 4.2, reloadEmpty: 4.8, db: 166, csvTier: 16, color: '#f87171' },
  { id: 122, cat: '경기관총', n: 'FN MAG / M240', ty: '다목적 기관총', desc: '서방 국가 표준으로 쓰이는 고신뢰성 7.62mm 다목적 기관총', cal: '7.62×51mm NATO (M80)', lenCm: 126.3, rpm: 750, baseDmg: 52, dps: 650.0, pen: 0.82, hs: 2.30, mech: 'open', mag: 100, magChamber: 0, reloadTac: 4.5, reloadEmpty: 5.1, db: 165, csvTier: 15, color: '#fbbf24' },
  { id: 123, cat: '경기관총', n: 'PKM', ty: '다목적 기관총', desc: '동급 중 가장 가벼운 무게와 강한 내구성을 지닌 7.62x54mmR 기관총', cal: '7.62×54mmR', lenCm: 120.3, rpm: 650, baseDmg: 54, dps: 585.0, pen: 0.83, hs: 2.30, mech: 'open', mag: 100, magChamber: 0, reloadTac: 4.6, reloadEmpty: 5.2, db: 164, csvTier: 14, color: '#b47c48' },
  { id: 124, cat: '경기관총', n: 'K12 기관총', ty: '다목적 기관총', desc: 'M60을 대체하기 위해 개발된 국산 7.62mm 다목적 기관총', cal: '7.62×51mm NATO', lenCm: 125.6, rpm: 750, baseDmg: 52, dps: 650.0, pen: 0.82, hs: 2.30, mech: 'open', mag: 100, magChamber: 0, reloadTac: 4.5, reloadEmpty: 5.1, db: 165, csvTier: 15, color: '#34d399' },

  { id: 125, cat: '중화기', n: '브라우닝 M2HB', ty: '중기관총', desc: '12.7mm(.50구경) 중기관총의 절대강자', cal: '.50 BMG (12.7×99mm NATO)', lenCm: 165.0, rpm: 550, baseDmg: 95, dps: 870.8, pen: 0.95, hs: 2.50, mech: 'closed', mag: 100, magChamber: 0, reloadTac: 5.2, reloadEmpty: 6.2, db: 176, csvTier: 16, color: '#f59e0b' },
  { id: 126, cat: '중화기', n: 'DShK', ty: '중기관총', desc: '구소련 및 공산권 차량·대공 진지에 배치된 12.7x108mm 중기관총', cal: '12.7×108mm', lenCm: 162.5, rpm: 600, baseDmg: 96, dps: 960.0, pen: 0.95, hs: 2.50, mech: 'closed', mag: 50, magChamber: 0, reloadTac: 5.0, reloadEmpty: 5.8, db: 176, csvTier: 16, color: '#ef4444' },
  { id: 127, cat: '중화기', n: 'K6 중기관총', ty: '중기관총', desc: '총열 교환 편의성을 높인 한국군 제식 12.7mm 중기관총', cal: '.50 BMG (12.7×99mm NATO)', lenCm: 165.4, rpm: 550, baseDmg: 95, dps: 870.8, pen: 0.95, hs: 2.50, mech: 'closed', mag: 100, magChamber: 0, reloadTac: 5.2, reloadEmpty: 6.2, db: 176, csvTier: 16, color: '#34d399' },
  { id: 128, cat: '중화기', n: 'K4 고속유탄기관총', ty: '삼각대 거치식 자동 유탄발사기', desc: '40mm 고속 유탄을 연속 발사해 광범위한 지역을 제압하는 중화기', cal: '40×53mm 고속유탄 (KM430 고폭이중목적탄)', lenCm: 107.2, rpm: 325, baseDmg: 140, dps: 758.3, pen: 0.85, hs: 1.20, mech: 'open', mag: 32, magChamber: 0, reloadTac: 5.0, reloadEmpty: 5.8, db: 168, csvTier: 16, blast: 65, color: '#fb923c' },
  { id: 129, cat: '중화기', n: 'M134 미니건', ty: '개틀링 방식 회전총열 기관총', desc: '6개 총열이 회전하며 분당 최대 6,000발을 퍼붓는 화력 투사 무기', cal: '7.62×51mm NATO', lenCm: 95.0, rpm: 4000, baseDmg: 48, dps: 3200.0, pen: 0.82, hs: 2.00, mech: 'open', mag: 2000, magChamber: 0, reloadTac: 4.5, reloadEmpty: 5.0, db: 172, csvTier: 16, gatling: true, color: '#facc15' },
  { id: 130, cat: '중화기', n: '칼 구스타프 M4', ty: '다목적 무반동포', desc: '대전차 고폭탄·연막탄 등 다양한 탄종을 발사하는 재장전식 무반동포', cal: '84×246mmR 무반동포탄 (FFV751 탠덤 대전차고폭탄 등)', lenCm: 95.0, rpm: 6, baseDmg: 450, dps: 45.0, pen: 1.00, hs: 1.00, mech: 'rocket', mag: 1, magChamber: 0, reloadTac: 4.2, reloadEmpty: 4.2, db: 182, csvTier: 16, scoped: true, blast: 95, color: '#22d3ee' },
  { id: 131, cat: '중화기', n: 'RPG-7', ty: '휴대용 대전차 로켓 발사기', desc: '단순한 구조로 전 세계 분쟁 지역에서 쓰이는 대전차 로켓', cal: 'PG-7V / PG-7VR (85mm/105mm 성형작약 대전차 로켓탄)', lenCm: 134.0, rpm: 6, baseDmg: 420, dps: 42.0, pen: 1.00, hs: 1.00, mech: 'rocket', mag: 1, magChamber: 0, reloadTac: 4.0, reloadEmpty: 4.0, db: 178, csvTier: 16, blast: 105, color: '#f97316' },
  { id: 132, cat: '중화기', n: 'FGM-148 재블린', ty: '휴대용 대전차 유도미사일', desc: '전차 상부 장갑을 내리꽂는 파이어 앤 포겟 방식 유도미사일', cal: '127mm 적외선 유도 탠덤 성형작약 미사일', lenCm: 120.0, rpm: 3, baseDmg: 850, dps: 42.5, pen: 1.00, hs: 1.00, mech: 'rocket', mag: 1, magChamber: 0, reloadTac: 5.5, reloadEmpty: 5.5, db: 170, csvTier: 16, scoped: true, blast: 135, color: '#fbbf24' },
];

const CAT_IDX: Record<string, number> = {
  '수동 권총': 0,
  '자동 권총': 1,
  '기관 권총': 2,
  '리볼버': 3,
  '기관단총': 4,
  '산탄총': 5,
  '소총': 6,
  '지정사수소총': 7,
  '저격소총': 8,
  '반자동저격소총': 9,
  '자동저격소총': 10,
  '분대지원화기': 11,
  '경기관총': 12,
  '중화기': 13,
};

const TARGET_UNITS_PER_CM = 0.56;

function computeGunScale(parts: GunPart[], lenCm: number): number {
  let structMinX = 999;
  let structMaxX = -999;
  for (const p of parts) {
    if (p[2] === 'bipod') continue;
    const q = p[1];
    for (let k = 0; k < q.length; k += 2) {
      if (q[k] < structMinX) structMinX = q[k];
      if (q[k] > structMaxX) structMaxX = q[k];
    }
  }
  const localSpan = Math.max(12, structMaxX - structMinX);
  return Math.max(0.28, Math.min(1.48, (lenCm * TARGET_UNITS_PER_CM) / localSpan));
}

function computeCooldown(row: RawGunRow): number {
  const cat = row.cat;
  if (row.mech === 'rocket') return row.id === 132 ? 1.45 : 1.15;
  if (row.mech === 'muzzle') return 0.95;
  if (cat === '수동 권총') return Math.max(0.55, Math.min(0.95, 22 / row.rpm));
  if (cat === '저격소총') return Math.max(0.68, Math.min(1.05, 26 / row.rpm));
  if (cat === '산탄총') return Math.max(0.16, Math.min(0.92, 60 / row.rpm));
  if (row.gatling) return 0.045;
  return Math.max(0.055, Math.min(0.65, 60 / row.rpm));
}

function computeBulletSpeed(row: RawGunRow): number {
  const base = (() => {
    if (row.speed) return row.speed;
    if (row.id === 131) return 195;
    if (row.id === 130) return 235;
    if (row.id === 132) return 255;
    if (row.mech === 'rocket') return 215;
    if (row.id === 128) return 285;
    if (row.cat === '산탄총') return 610;
    if (row.cat === '저격소총' || row.cat === '반자동저격소총') return 1180;
    if (row.cat === '지정사수소총' || row.cat === '자동저격소총') return 980;
    if (row.cat === '소총' || row.cat === '분대지원화기' || row.cat === '경기관총' || row.cat === '중화기') return 820;
    return 660;
  })();
  return Math.round(base * 2);
}

function computeSpread(row: RawGunRow): number {
  if (row.cat === '저격소총' || row.cat === '지정사수소총' || row.cat === '반자동저격소총') return 0.012;
  if (row.gatling) return 0.16;
  if (row.cat === '분대지원화기' || row.cat === '경기관총') return 0.095;
  if (row.cat === '산탄총') return row.id === 52 ? 0.24 : 0.16;
  if (row.cat === '기관 권총' || row.cat === '기관단총') return 0.085;
  if (row.cat === '소총' || row.cat === '자동저격소총') return 0.045;
  if (row.mech === 'rocket') return 0.01;
  return 0.032;
}

function computePierce(row: RawGunRow): number {
  if (row.pierce !== undefined) return row.pierce;
  if (row.mech === 'rocket') return 0;
  if (row.cat === '저격소총') return row.pen >= 0.9 ? 4 : 3;
  if (row.cat === '반자동저격소총') return row.pen >= 0.9 ? 3 : 2;
  if (row.cat === '지정사수소총' || row.cat === '자동저격소총') return 1;
  if (row.id >= 125 && row.id <= 127) return 2;
  if (row.pen >= 0.72) return 1;
  return 0;
}

function computeProjectileBehavior(row: RawGunRow): {
  bulletKind: BulletKind;
  knock: number;
  homing?: number;
  hitSlow?: number;
} {
  const cal = row.cal || '';
  const heavyCal =
    cal.includes('.50') ||
    cal.includes('.338') ||
    cal.includes('.408') ||
    cal.includes('12.7') ||
    cal.includes('.44') ||
    cal.includes('.300');

  if (row.id === 132) return { bulletKind: 'missile', knock: 220, homing: 3.4 };
  if (row.mech === 'rocket') return { bulletKind: 'rocket', knock: 185 };
  if (row.id === 128) return { bulletKind: 'grenade', knock: 145 };
  if (row.mech === 'muzzle') return { bulletKind: 'ball', knock: 150 };
  if (
    row.cat === '저격소총' ||
    row.cat === '반자동저격소총' ||
    row.cat === '지정사수소총' ||
    row.cat === '자동저격소총'
  ) {
    return { bulletKind: 'sniper', knock: heavyCal ? 140 : 85 };
  }
  if (row.cat === '분대지원화기' || row.cat === '경기관총' || row.cat === '중화기') {
    return {
      bulletKind: 'tracer',
      knock: heavyCal ? 95 : 44,
      hitSlow: row.id >= 125 ? 0.65 : 0.45,
    };
  }
  if (row.cat === '리볼버' || row.id === 21 || row.id === 19 || row.id === 2 || (row.pellets && row.pellets > 1)) {
    return { bulletKind: 'slug', knock: heavyCal ? 130 : 75 };
  }
  if (row.cat === '소총') {
    return { bulletKind: 'rifle', knock: 48 };
  }
  return { bulletKind: 'bullet', knock: 24 };
}

function computeFireMode(row: RawGunRow): 'semi' | 'burst' | 'auto' {
  if ([24, 29, 76].includes(row.id)) return 'burst';
  if (row.cat === '산탄총') return row.id === 62 || row.id === 63 ? 'auto' : 'semi';
  if (row.cat === '기관 권총' || row.cat === '기관단총' || row.cat === '분대지원화기' || row.cat === '경기관총' || row.cat === '중화기') {
    return 'auto';
  }
  if (row.cat === '소총') {
    if ([70, 71, 72, 73, 74, 75, 77, 78, 79, 80, 81, 82, 84, 85, 86, 87, 88].includes(row.id)) {
      return 'auto';
    }
    return 'semi';
  }
  if (row.cat === '자동저격소총') return 'auto';
  return 'semi';
}

export const G: GunDef[] = RAW_GUNS.map((row, idx) => {
  const parts = buildGunParts(row.id, row.cat, {
    silenced: row.silenced,
    scoped: row.scoped,
    gatling: row.gatling,
  });
  const r = computeCooldown(row);
  const b = row.pellets ?? 1;
  const x = row.blast ?? 0;
  // Balanced survivor scaling: honors CSV Damage/RPM/penetration while scaling smoothly across 120 tiers
  const tierScale = Math.pow(1.029, idx);
  const roleWeight =
    row.mech === 'rocket'
      ? 2.2
      : row.cat === '수동 권총' || row.cat === '저격소총'
      ? 1.45
      : row.cat === '리볼버' || row.cat === '반자동저격소총' || row.cat === '지정사수소총'
      ? 1.25
      : row.gatling
      ? 0.48
      : 1.0;
  const d = Math.max(12, Math.round((row.baseDmg * 0.55 * tierScale * roleWeight) / b));
  const v = computeBulletSpeed(row);
  const s = computeSpread(row);
  const p = computePierce(row);
  const behavior = computeProjectileBehavior(row);
  const w =
    behavior.bulletKind === 'rocket' || behavior.bulletKind === 'missile'
      ? 6.5
      : behavior.bulletKind === 'grenade'
      ? 5
      : behavior.bulletKind === 'ball'
      ? 4.6
      : row.cat === '저격소총' || row.id >= 125
      ? 4
      : 3;
  const l =
    behavior.bulletKind === 'missile'
      ? 3.6
      : behavior.bulletKind === 'rocket'
      ? 2.9
      : behavior.bulletKind === 'grenade'
      ? 2.0
      : row.cat === '저격소총' || row.cat === '지정사수소총' || row.cat === '반자동저격소총'
      ? 1.65
      : 1.35;
  const z = computeGunScale(parts, row.lenCm);
  const muzzle = computeGunMuzzle(parts, row.id, z, { gatling: row.gatling, mech: row.mech });
  return {
    id: row.id,
    cat: row.cat,
    n: row.n,
    ty: row.ty,
    desc: row.desc,
    cal: row.cal,
    lenCm: row.lenCm,
    rpm: row.rpm,
    pen: row.pen,
    hs: row.hs,
    mech: row.mech,
    ...behavior,
    silenced: !!row.silenced,
    scoped: !!row.scoped,
    dual: !!row.dual,
    gatling: !!row.gatling,
    fireMode: computeFireMode(row),
    mag: row.mag,
    magChamber: row.magChamber,
    reloadTac: row.reloadTac,
    reloadEmpty: row.reloadEmpty,
    dps: row.dps,
    db: row.db,
    csvTier: row.csvTier ?? getGunCsvTier({ id: row.id, d: row.baseDmg, rpm: row.rpm, pen: row.pen, hs: row.hs, dps: row.dps, mag: row.mag, magChamber: row.magChamber, reloadEmpty: row.reloadEmpty, reloadTac: row.reloadTac, x }).tier,
    tk: CAT_IDX[row.cat] ?? 0,
    r,
    b,
    s,
    f: b > 1 ? 0.08 : 0.13,
    p,
    v,
    l,
    w,
    x,
    d,
    c: row.color,
    a: parts,
    z,
    ml: muzzle.ml,
    muzzleY: muzzle.muzzleY,
  };
});

export const BASE_GUN_COUNT = G.length;

function ensureDualPartsClient(parts: GunPart[], dual?: boolean): GunPart[] {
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
  const cloned = parts.map((p): GunPart => [p[0], [...p[1]], ...(p[2] ? [p[2]] : []), ...(p[3] ? [p[3]] : [])] as GunPart);
  const cloned2 = parts.map((p): GunPart => [p[0], [...p[1]], ...(p[2] ? [p[2]] : []), ...(p[3] ? [p[3]] : [])] as GunPart);
  return [...cloned, ...cloned2];
}

export function customGunToGunDef(cg: CustomGunDef, idx: number): GunDef {
  const rawParts = Array.isArray(cg.a) && cg.a.length > 0 ? cg.a : G[0].a;
  const parts = ensureDualPartsClient(rawParts, Boolean(cg.dual));
  const rawF = typeof cg.f === 'number' && Number.isFinite(cg.f) ? cg.f : cg.b > 1 ? 0.08 : 0.12;
  const safeF = rawF > 0.35 ? (cg.b > 1 ? 0.08 : 0.12) : Math.max(0.02, Math.min(0.28, rawF));
  const inferredMag =
    typeof cg.mag === 'number' && Number.isFinite(cg.mag) && cg.mag >= 1
      ? Math.round(cg.mag)
      : typeof cg.tk === 'number' && Number.isFinite(cg.tk) && cg.tk >= 1
      ? Math.round(cg.tk)
      : 30;
  const inferredFireMode: 'semi' | 'burst' | 'auto' =
    cg.fireMode === 'semi' || cg.fireMode === 'burst' || cg.fireMode === 'auto'
      ? cg.fireMode
      : cg.gatling || cg.cat.includes('기관') || cg.cat.includes('소총') || cg.ty.includes('기관')
      ? 'auto'
      : 'semi';

  const scaleZ = cg.z || 0.85;
  const customMuzzle = computeGunMuzzle(parts, BASE_GUN_COUNT + idx + 1, scaleZ, {
    gatling: Boolean(cg.gatling),
    mech: cg.mech || 'closed',
  });
  return {
    id: BASE_GUN_COUNT + idx + 1,
    cid: cg.cid,
    cat: cg.cat || '특수 커스텀',
    n: cg.n,
    ty: cg.ty || 'AI 커스텀',
    desc: cg.desc || '관리자 AI가 제작한 전용 커스텀 화기',
    cal: cg.cal || 'Custom',
    rpm: cg.rpm || 450,
    pen: cg.pen ?? 4,
    hs: cg.hs ?? 1.6,
    mech: cg.mech || 'closed',
    bulletKind: cg.bulletKind || 'rifle',
    knock: cg.knock ?? 65,
    homing: cg.homing || 0,
    hitSlow: cg.hitSlow || 0,
    silenced: Boolean(cg.silenced),
    scoped: Boolean(cg.scoped),
    ...(typeof cg.scopeMag === 'number' && Number.isFinite(cg.scopeMag) ? { scopeMag: cg.scopeMag } : {}),
    ...(Array.isArray(cg.attachments) && cg.attachments.length > 0 ? { attachments: cg.attachments } : {}),
    dual: Boolean(cg.dual),
    alternateFire: Boolean(cg.alternateFire),
    gatling: Boolean(cg.gatling),
    fireMode: inferredFireMode,
    mag: inferredMag,
    tk: inferredMag,
    r: cg.r || Math.max(0.03, 60 / Math.max(40, cg.rpm || 450)),
    b: Math.max(1, cg.b || 1),
    s: cg.s ?? 0.04,
    f: safeF,
    p: Math.max(1, cg.p || 1),
    v: Math.max(700, Math.round((cg.v || 820) * 2)),
    l: Math.max(0.25, cg.l || 1.4),
    w: Math.max(1.5, cg.w || 3.4),
    x: Math.max(0, cg.x || 0),
    d: Math.max(1, cg.d || 40),
    c: cg.c || '#38bdf8',
    a: parts,
    z: scaleZ,
    ml: cg.ml || customMuzzle.ml,
    muzzleY: customMuzzle.muzzleY,
    ...(cg.projShape ? { projShape: cg.projShape } : {}),
    ...(Array.isArray(cg.projParts) && cg.projParts.length > 0 ? { projParts: cg.projParts } : {}),
    ...(cg.projColor ? { projColor: cg.projColor } : {}),
    ...(typeof cg.projScale === 'number' && Number.isFinite(cg.projScale) ? { projScale: cg.projScale } : {}),
    ...(typeof cg.projSpin === 'number' && Number.isFinite(cg.projSpin) ? { projSpin: cg.projSpin } : {}),
    ...(cg.projTrail ? { projTrail: cg.projTrail } : {}),
    ...(cg.projDesc ? { projDesc: cg.projDesc } : {}),
    ...(Array.isArray(cg.projTraits) && cg.projTraits.length > 0 ? { projTraits: cg.projTraits } : {}),
    ...(typeof cg.projBounces === 'number' && cg.projBounces > 0 ? { projBounces: Math.round(cg.projBounces) } : {}),
    ...(typeof cg.projSplitCount === 'number' && cg.projSplitCount > 0
      ? { projSplitCount: Math.round(cg.projSplitCount) }
      : {}),
    ...(typeof cg.projChainCount === 'number' && cg.projChainCount > 0
      ? { projChainCount: Math.round(cg.projChainCount) }
      : {}),
    ...(cg.projTraitDesc ? { projTraitDesc: cg.projTraitDesc } : {}),
    ...(cg.projGrenadeId ? { projGrenadeId: cg.projGrenadeId } : {}),
  };
}

export function setCustomGuns(customs: CustomGunDef[]): void {
  G.length = BASE_GUN_COUNT;
  if (!Array.isArray(customs)) return;
  customs.forEach((cg, idx) => {
    if (cg && typeof cg.n === 'string') {
      G.push(customGunToGunDef(cg, idx));
    }
  });
}

export type GripStyle = 'pistol' | 'dual' | 'smg' | 'rifle' | 'heavy' | 'rocket';

export interface GunHandPose {
  style: GripStyle;
  handScale: number;
  rightGrip: [number, number, number]; // gun-local [x, y_2d_down, z_right]
  leftGrip: [number, number, number];
  boltPivot: [number, number, number];
}

export function getGunHandPose(g: GunDef): GunHandPose {
  const cal = g.cal || '';
  const heavyCal =
    cal.includes('.50') ||
    cal.includes('.338') ||
    cal.includes('.408') ||
    cal.includes('12.7') ||
    cal.includes('.44') ||
    cal.includes('.300');

  if (g.dual) {
    return {
      style: 'dual',
      handScale: 1.14,
      rightGrip: [1.5, 5.8, 6.4],
      leftGrip: [1.5, 5.8, -6.4],
      boltPivot: [7, -3.5, 5.8],
    };
  }
  if (g.mech === 'rocket') {
    if (g.id === 130) {
      return { style: 'rocket', handScale: 1.56, rightGrip: [9.5, 9.2, 2.6], leftGrip: [24.0, 8.8, -3.0], boltPivot: [0, -2, 0] };
    }
    if (g.id === 131) {
      return { style: 'rocket', handScale: 1.56, rightGrip: [11.5, 8.8, 2.6], leftGrip: [24.0, 8.5, -3.0], boltPivot: [0, -2, 0] };
    }
    if (g.id === 132) {
      return { style: 'rocket', handScale: 1.56, rightGrip: [3.0, 10.5, 3.4], leftGrip: [23.5, 10.5, -3.6], boltPivot: [0, -2, 0] };
    }
    return {
      style: 'rocket',
      handScale: 1.56,
      rightGrip: [6.5, 6.2, 2.8],
      leftGrip: [21, 5.2, -3.4],
      boltPivot: [0, -2, 0],
    };
  }
  if (g.gatling || g.cat === '분대지원화기' || g.cat === '경기관총' || g.cat === '중화기' || g.ty.includes('기관총') || g.ty.includes('개틀링')) {
    const hs = g.cat === '중화기' || g.gatling ? 1.56 : 1.46;
    if (g.gatling && g.id <= BASE_GUN_COUNT) {
      return {
        style: 'heavy',
        handScale: 1.58,
        rightGrip: [3, -5.8, 3.0],
        leftGrip: [21, -6.5, -3.6],
        boltPivot: [12, 1.0, 0],
      };
    }
    if (g.id >= 125 && g.id <= 128 && g.id <= BASE_GUN_COUNT) {
      return {
        style: 'heavy',
        handScale: 1.56,
        rightGrip: [-6.5, 1.0, 2.8],
        leftGrip: [-6.5, -1.0, -2.8],
        boltPivot: [8, -4.0, 0],
      };
    }
    return {
      style: 'heavy',
      handScale: hs,
      rightGrip: [2.2, 7.2, 2.2],
      leftGrip: [22, 3.8, -3.8],
      boltPivot: [8, -3.6, 0],
    };
  }
  if (g.cat === '리볼버' || g.mech === 'revolver') {
    return {
      style: 'pistol',
      handScale: g.id === 34 || g.id === 35 ? 1.3 : 1.18,
      rightGrip: [0.5, 6.6, 2.0],
      leftGrip: [2.2, 7.2, -2.5],
      boltPivot: [8.5, -1.2, 0],
    };
  }
  if (g.cat === '수동 권총' || g.cat === '자동 권총' || g.cat === '기관 권총' || g.ty.includes('권총')) {
    const hs = g.id === 21 || g.id === 19 || g.id === 2 ? 1.26 : 1.14;
    return {
      style: 'pistol',
      handScale: hs,
      rightGrip: [2.0, 6.2, 2.0],
      leftGrip: [3.2, 6.9, -2.6],
      boltPivot: [7, -3.6, 0],
    };
  }
  if (g.cat === '산탄총') {
    return {
      style: 'rifle',
      handScale: 1.4,
      rightGrip: g.id === 52 ? [-1.5, 5.2, 2.1] : [1.8, 6.2, 2.1],
      leftGrip: g.id === 52 ? [17.5, 2.8, -2.6] : g.id === 58 || g.id === 59 ? [19.5, 3.8, -2.8] : [25.5, 2.6, -2.9],
      boltPivot: [7.5, -2.4, 0],
    };
  }
  if (g.cat === '기관단총' || g.ty.includes('기관단총')) {
    return {
      style: 'smg',
      handScale: 1.28,
      rightGrip: [2.2, 6.8, 2.0],
      leftGrip: [15.5, 3.2, -2.8],
      boltPivot: [7, -3.5, 0],
    };
  }
  const hs = g.cat === '저격소총' || g.cat === '반자동저격소총' ? (heavyCal ? 1.5 : 1.42) : 1.38;
  return {
    style: 'rifle',
    handScale: hs,
    rightGrip: [2.0, 6.8, 2.1],
    leftGrip: [22, 2.0, -3.0],
    boltPivot: [6.8, -3.6, 0],
  };
}

export function isSlidePart(g: GunDef, p: GunPart, idx: number): boolean {
  if (p[3] === 'slide' || p[3] === 'bolt') return true;
  if (p[2] === 'bipod') return false;
  if (p[0] === 'w' || p[0] === 'f' || p[0] === 'b') return false;
  const q = p[1];
  if (q.length < 6) return false;
  let minX = q[0];
  let maxX = q[0];
  let minY = q[1];
  let maxY = q[1];
  for (let k = 2; k < q.length; k += 2) {
    if (q[k] < minX) minX = q[k];
    if (q[k] > maxX) maxX = q[k];
    if (q[k + 1] < minY) minY = q[k + 1];
    if (q[k + 1] > maxY) maxY = q[k + 1];
  }
  // Auto pistols & machine pistols: upper reciprocating slide bar
  if ((g.cat === '자동 권총' || g.cat === '기관 권총') && g.id !== 16 && idx > 0) {
    if (minY <= -4 && maxY <= 0.6 && maxX - minX >= 13 && maxX - minX <= 30) {
      return true;
    }
  }
  return false;
}

export function getMagDirection(g: GunDef, p: GunPart): 'down' | 'up' | null {
  if (p[2] === 'bipod') return null;
  const q = p[1];
  if (q.length < 6) return null;
  let minX = q[0];
  let maxX = q[0];
  let minY = q[1];
  let maxY = q[1];
  for (let k = 2; k < q.length; k += 2) {
    if (q[k] < minX) minX = q[k];
    if (q[k] > maxX) maxX = q[k];
    if (q[k + 1] < minY) minY = q[k + 1];
    if (q[k + 1] > maxY) maxY = q[k + 1];
  }
  // Top-mounted magazines (Bren LMG, FN P90)
  if (g.id === 119 && maxY <= -4 && minX >= 10) return 'up';
  if (g.id === 48 && p[0] === 'w' && minY <= -6) return 'up';

  // Ignore upper parts, optics, and anything spanning across the upper receiver
  if (minY < 0.8 || maxY < 7.0) return null;
  if (p[0] === 'w' && minY < 1.5) return null;

  // Extended pistol/SMG magazines below grip
  if (minY >= 10.5 && maxY >= 15) return 'down';

  // Bullpup rifles / DMRs (magazine behind trigger grip)
  if (
    (g.id === 81 || g.id === 82 || g.id === 83 || g.id === 106 || g.id === 108 || g.id === 110) &&
    minY >= 2.0 &&
    maxY >= 10.0 &&
    maxX <= -2
  ) {
    return 'down';
  }

  // Drum & box magazines on SMGs, LMGs, heavy weapons
  if ((p[2] === 'cyl' || maxX - minX >= 7.5) && minX >= 7.0 && maxX <= 26 && maxY >= 8.5) {
    return 'down';
  }

  // Exclude backward-slanted foregrips (gr helper leans left: bottom corners shifted left vs top corners)
  const isBackSlantedGrip =
    q.length === 8 &&
    q[6] < q[0] &&
    q[4] < q[2] &&
    maxX - minX <= 8.5 &&
    minY <= 5.5 &&
    (minX <= 6.8 || minX >= 15);
  if (isBackSlantedGrip) return null;

  if (minX >= 6.8 && maxX <= 24 && maxY >= 7.5) return 'down';
  return null;
}

export interface GunMagWell {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: 'down' | 'up';
  hasBuiltInPart: boolean;
}

export function getGunMagWell(g: GunDef): GunMagWell {
  let minX = 999;
  let maxX = -999;
  let minY = 999;
  let maxY = -999;
  let dir: 'down' | 'up' = 'down';
  let found = false;

  for (const p of g.a) {
    const d = getMagDirection(g, p);
    if (!d) continue;
    found = true;
    dir = d;
    const q = p[1];
    for (let k = 0; k < q.length; k += 2) {
      if (q[k] < minX) minX = q[k];
      if (q[k] > maxX) maxX = q[k];
      if (q[k + 1] < minY) minY = q[k + 1];
      if (q[k + 1] > maxY) maxY = q[k + 1];
    }
  }

  if (found) {
    return {
      x: minX,
      y: minY,
      w: Math.max(4, maxX - minX),
      h: Math.max(6, maxY - minY),
      dir,
      hasBuiltInPart: true,
    };
  }

  const pose = getGunHandPose(g);
  return {
    x: pose.rightGrip[0] - 0.8,
    y: 2.0,
    w: 4.8,
    h: 11.2,
    dir: 'down',
    hasBuiltInPart: false,
  };
}

export type ReloadMode = 'mag' | 'break' | 'revolver' | 'saa' | 'muzzle' | 'rocket';

export function getReloadMode(g: GunDef): ReloadMode {
  if (g.id === 37 || g.mech === 'break') return 'break';
  if (g.id === 31 || g.id === 36) return 'saa';
  if (g.mech === 'revolver') return 'revolver';
  if (g.mech === 'muzzle') return 'muzzle';
  if (g.mech === 'rocket') return 'rocket';
  return 'mag';
}

export function getBreakHinge(g: GunDef): [number, number] {
  if (g.id === 2) return [11, -1.5];
  if (g.id === 4) return [9, -0.5];
  if (g.id === 37) return [4, 2.2];
  if (g.id === 52) return [11.5, 1.2];
  if (g.id === 130) return [-4, 4.4];
  return [10, 0];
}

export function isBreakBarrelPart(g: GunDef, p: GunPart): boolean {
  const q = p[1];
  if (q.length < 6) return false;
  let minX = q[0];
  let maxX = q[0];
  for (let k = 2; k < q.length; k += 2) {
    if (q[k] < minX) minX = q[k];
    if (q[k] > maxX) maxX = q[k];
  }
  if (g.id === 2) return minX >= 10;
  if (g.id === 4) return minX >= 9;
  if (g.id === 37) return minX >= 4;
  if (g.id === 52) return minX >= 11.4;
  if (g.id === 130) return maxX <= -4;
  if (g.id === 131) return minX >= 35;
  return false;
}

export function isRevCylPart(g: GunDef, p: GunPart): boolean {
  if (g.mech !== 'revolver' || g.id === 37) return false;
  const q = p[1];
  if (q.length < 8) return false;
  let minX = q[0];
  let maxX = q[0];
  let minY = q[1];
  let maxY = q[1];
  for (let k = 2; k < q.length; k += 2) {
    if (q[k] < minX) minX = q[k];
    if (q[k] > maxX) maxX = q[k];
    if (q[k + 1] < minY) minY = q[k + 1];
    if (q[k + 1] > maxY) maxY = q[k + 1];
  }
  if (p[2] === 'cyl' && maxY - minY >= 6.5 && maxX - minX >= 6.5) return true;
  if (g.id === 36 && p[2] === 'cone' && minX >= 3.5 && maxX <= 13) return true;
  if (g.id === 38 && minX >= 3.5 && maxX <= 13.5 && maxY - minY >= 8) return true;
  return false;
}

export interface ReloadMagPose {
  active: boolean;
  mode: ReloadMode;
  phase: 'release' | 'pullout' | 'swap' | 'insert' | 'tap' | 'rack';
  magDx: number;
  magDy: number;
  magRot: number;
  magAlpha: number;
  isFreshMag: boolean;
  handBlend: number;
  handDx: number;
  handDy: number;
  gunTilt: number;
  gunBumpY: number;
  slideRack: number;
  breakOpen: number;
  cylOut: number;
  cylSpinAdd: number;
  ejectProg: number;
  loadProg: number;
  gunRoll: number;
  gunPitchExtra: number;
}

export function getReloadMagPose(
  rtRaw: number,
  dir: 'down' | 'up',
  mode: ReloadMode = 'mag',
  gunId = 0
): ReloadMagPose {
  const rt = Math.max(0, Math.min(1, rtRaw));
  const smooth = (u: number) => {
    const c = Math.max(0, Math.min(1, u));
    return c * c * (3 - 2 * c);
  };

  if (mode === 'break') {
    const breakOpen =
      rt < 0.16
        ? smooth(rt / 0.16)
        : rt < 0.72
        ? 1
        : rt < 0.88
        ? 1 - smooth((rt - 0.72) / 0.16)
        : 0;
    const ejectProg = rt >= 0.12 && rt < 0.42 ? (rt - 0.12) / 0.3 : -1;
    const loadProg = rt >= 0.38 && rt < 0.72 ? (rt - 0.38) / 0.34 : -1;
    const gunTilt =
      rt < 0.14
        ? (rt / 0.14) * 0.65
        : rt < 0.84
        ? 0.65
        : Math.max(0, 0.65 * (1 - (rt - 0.84) / 0.16));
    const handBlend =
      rt < 0.25
        ? smooth(rt / 0.25)
        : rt < 0.8
        ? 1
        : Math.max(0, 1 - (rt - 0.8) / 0.18);
    const snap = rt >= 0.74 && rt < 0.88 ? Math.sin(((rt - 0.74) / 0.14) * Math.PI) : 0;
    const phase: ReloadMagPose['phase'] =
      rt < 0.16 ? 'release' : rt < 0.38 ? 'pullout' : rt < 0.72 ? 'insert' : rt < 0.88 ? 'tap' : 'rack';

    return {
      active: true,
      mode,
      phase,
      magDx: 0,
      magDy: 0,
      magRot: 0,
      magAlpha: 0,
      isFreshMag: rt >= 0.42,
      handBlend,
      handDx: loadProg >= 0 ? -9 * (1 - smooth(loadProg)) : rt < 0.38 ? 2 : 0,
      handDy: loadProg >= 0 ? 7 * (1 - smooth(loadProg)) : 3,
      gunTilt,
      gunBumpY: -snap * 2.2,
      slideRack: 0,
      breakOpen,
      cylOut: 0,
      cylSpinAdd: 0,
      ejectProg,
      loadProg,
      gunRoll: -breakOpen * 0.22,
      gunPitchExtra: breakOpen * 0.18,
    };
  }

  if (mode === 'revolver' || mode === 'saa') {
    const isSaa = mode === 'saa';
    const cylOut = isSaa
      ? 0
      : rt < 0.16
      ? smooth(rt / 0.16)
      : rt < 0.74
      ? 1
      : rt < 0.86
      ? 1 - smooth((rt - 0.74) / 0.12)
      : 0;
    const ejectProg = rt >= 0.18 && rt < 0.44 ? (rt - 0.18) / 0.26 : -1;
    const loadProg = rt >= 0.42 && rt < 0.72 ? (rt - 0.42) / 0.3 : -1;
    const gunTilt =
      rt < 0.14
        ? (rt / 0.14) * 0.72
        : rt < 0.86
        ? 0.72
        : Math.max(0, 0.72 * (1 - (rt - 0.86) / 0.14));
    const handBlend =
      rt < 0.14
        ? smooth(rt / 0.14)
        : rt < 0.82
        ? 1
        : Math.max(0, 1 - (rt - 0.82) / 0.16);
    const snap = rt >= 0.76 && rt < 0.88 ? Math.sin(((rt - 0.76) / 0.12) * Math.PI) : 0;
    const spinBurst =
      isSaa
        ? rt * Math.PI * 4
        : rt >= 0.82
        ? smooth((rt - 0.82) / 0.18) * Math.PI * 2.66
        : rt >= 0.18 && rt < 0.42
        ? ((rt - 0.18) / 0.24) * 0.6
        : 0;
    const phase: ReloadMagPose['phase'] =
      rt < 0.16 ? 'release' : rt < 0.42 ? 'pullout' : rt < 0.72 ? 'insert' : rt < 0.86 ? 'tap' : 'rack';

    return {
      active: true,
      mode,
      phase,
      magDx: 0,
      magDy: 0,
      magRot: 0,
      magAlpha: 0,
      isFreshMag: rt >= 0.45,
      handBlend,
      handDx: loadProg >= 0 ? -10 * (1 - smooth(loadProg)) : ejectProg >= 0 ? 4.5 * Math.sin(ejectProg * Math.PI) : 0,
      handDy: loadProg >= 0 ? 6 * (1 - smooth(loadProg)) : 2,
      gunTilt,
      gunBumpY: -snap * 2.0,
      slideRack: 0,
      breakOpen: 0,
      cylOut,
      cylSpinAdd: spinBurst,
      ejectProg,
      loadProg,
      gunRoll: isSaa ? -gunTilt * 0.88 : -cylOut * 0.65,
      gunPitchExtra: cylOut * 0.24 + (isSaa ? 0.18 : 0),
    };
  }

  if (mode === 'muzzle') {
    const tilt = rt < 0.16 ? smooth(rt / 0.16) : rt < 0.84 ? 1 : 1 - smooth((rt - 0.84) / 0.16);
    const ramCycle = rt >= 0.28 && rt < 0.78 ? Math.sin(((rt - 0.28) / 0.5) * Math.PI * 2) * 0.5 + 0.5 : 0;
    const loadProg = rt >= 0.22 && rt < 0.8 ? (rt - 0.22) / 0.58 : -1;
    return {
      active: true,
      mode,
      phase: rt < 0.22 ? 'release' : rt < 0.8 ? 'insert' : 'rack',
      magDx: 0,
      magDy: 0,
      magRot: 0,
      magAlpha: 0,
      isFreshMag: rt >= 0.4,
      handBlend: tilt,
      handDx: loadProg >= 0 ? -ramCycle * 10 : 0,
      handDy: loadProg >= 0 ? -2.2 : 0,
      gunTilt: tilt * 0.9,
      gunBumpY: ramCycle * 1.4,
      slideRack: 0,
      breakOpen: 0,
      cylOut: 0,
      cylSpinAdd: 0,
      ejectProg: -1,
      loadProg,
      gunRoll: -tilt * 0.18,
      gunPitchExtra: tilt * 0.55,
    };
  }

  if (mode === 'rocket') {
    const tilt = rt < 0.14 ? smooth(rt / 0.14) : rt < 0.86 ? 1 : 1 - smooth((rt - 0.86) / 0.14);
    const isCarlGustaf = gunId === 118;
    const isRpg = gunId === 119;
    const breakOpen = isCarlGustaf
      ? rt < 0.16
        ? smooth(rt / 0.16)
        : rt < 0.72
        ? 1
        : rt < 0.86
        ? 1 - smooth((rt - 0.72) / 0.14)
        : 0
      : 0;
    const loadProg = rt >= 0.34 && rt < 0.78 ? (rt - 0.34) / 0.44 : -1;
    const ejectProg = isCarlGustaf && rt >= 0.14 && rt < 0.34 ? (rt - 0.14) / 0.2 : -1;
    const snap = rt >= 0.76 && rt < 0.88 ? Math.sin(((rt - 0.76) / 0.12) * Math.PI) : 0;
    return {
      active: true,
      mode,
      phase: rt < 0.18 ? 'release' : rt < 0.34 ? 'pullout' : rt < 0.78 ? 'insert' : 'tap',
      magDx: 0,
      magDy: 0,
      magRot: 0,
      magAlpha: 0,
      isFreshMag: isRpg ? rt >= 0.34 : rt >= 0.5,
      handBlend: tilt,
      handDx: loadProg >= 0 ? (isRpg ? 16 * (1 - smooth(loadProg)) : -14 * (1 - smooth(loadProg))) : 0,
      handDy: loadProg >= 0 ? 4 * (1 - smooth(loadProg)) : 0,
      gunTilt: tilt * 0.58,
      gunBumpY: -snap * 2.4,
      slideRack: 0,
      breakOpen,
      cylOut: 0,
      cylSpinAdd: 0,
      ejectProg,
      loadProg,
      gunRoll: -tilt * 0.25,
      gunPitchExtra: tilt * 0.2,
    };
  }

  // Standard magazine reload ('mag')
  const s = dir === 'up' ? -1 : 1;

  const gunTilt =
    rt < 0.16
      ? rt / 0.16
      : rt < 0.82
      ? 1
      : Math.max(0, 1 - (rt - 0.82) / 0.18);

  const handBlend =
    rt < 0.14
      ? 1 - Math.pow(1 - rt / 0.14, 2)
      : rt < 0.78
      ? 1
      : Math.max(0, 1 - (rt - 0.78) / 0.18);

  let phase: ReloadMagPose['phase'] = 'release';
  let magDx = 0;
  let magDy = 0;
  let magRot = 0;
  let magAlpha = 1;
  let isFreshMag = false;
  let handDx = 0;
  let handDy = 0;
  let gunBumpY = 0;
  let slideRack = 0;

  if (rt < 0.14) {
    phase = 'release';
  } else if (rt < 0.44) {
    phase = 'pullout';
    const u = (rt - 0.14) / 0.3;
    const ease = u * u * (3 - 2 * u);
    magDy = s * ease * 21;
    magDx = -ease * 3.6;
    magRot = s * ease * 0.28;
    magAlpha = rt > 0.35 ? Math.max(0, 1 - (rt - 0.35) / 0.09) : 1;
    handDx = magDx;
    handDy = magDy;
  } else if (rt < 0.52) {
    phase = 'swap';
    magDy = s * 23;
    magDx = 1.5;
    magAlpha = 0;
    const w = (rt - 0.44) / 0.08;
    handDx = -3.6 + w * 6.8;
    handDy = s * (21 + Math.sin(w * Math.PI) * 3.5);
  } else if (rt < 0.74) {
    phase = 'insert';
    isFreshMag = true;
    const v = (rt - 0.52) / 0.22;
    const ease = 1 - Math.pow(1 - v, 2);
    magDy = s * (1 - ease) * 22;
    magDx = (1 - ease) * 3.2;
    magRot = -s * (1 - ease) * 0.22;
    magAlpha = Math.min(1, (rt - 0.52) / 0.06);
    handDx = magDx;
    handDy = magDy;
  } else if (rt < 0.8) {
    phase = 'tap';
    isFreshMag = true;
    const w = (rt - 0.74) / 0.06;
    const slap = Math.sin(w * Math.PI);
    magDy = -s * slap * 1.1;
    gunBumpY = -s * slap * 1.9;
    handDy = s * (1.2 - slap * 2.2);
  } else {
    phase = 'rack';
    isFreshMag = true;
    const r = (rt - 0.8) / 0.16;
    slideRack = r >= 0 && r <= 1 ? Math.sin(r * Math.PI) : 0;
  }

  return {
    active: true,
    mode: 'mag',
    phase,
    magDx,
    magDy,
    magRot,
    magAlpha,
    isFreshMag,
    handBlend,
    handDx,
    handDy,
    gunTilt,
    gunBumpY,
    slideRack,
    breakOpen: 0,
    cylOut: 0,
    cylSpinAdd: 0,
    ejectProg: -1,
    loadProg: -1,
    gunRoll: 0,
    gunPitchExtra: 0,
  };
}

export function getGunMagSpec(g: GunDef): { mag: number; reloadDur: number } {
  if (g.id <= BASE_GUN_COUNT && typeof g.mag === 'number' && g.mag >= 1) {
    const rawRel = g.reloadEmpty ?? g.reloadTac ?? 2.2;
    const reloadDur = Math.max(0.9, Math.min(2.85, rawRel * 0.56 + 0.35));
    return { mag: Math.round(g.mag), reloadDur };
  }
  if (g.id > BASE_GUN_COUNT) {
    const customMag = typeof g.mag === 'number' && g.mag >= 1 ? Math.round(g.mag) : Math.max(1, Math.min(250, Math.round(g.tk || 30)));
    const reloadDur =
      g.gatling || customMag >= 80
        ? 2.2
        : g.mech === 'rocket'
        ? 1.7
        : customMag <= 10
        ? 1.2
        : 1.35;
    return { mag: customMag, reloadDur };
  }
  if (g.mech === 'muzzle') return { mag: 1, reloadDur: 1.55 };
  if (g.gatling) return { mag: 200, reloadDur: 2.5 };
  if (g.mech === 'revolver') {
    return {
      mag: g.id === 36 ? 7 : 6,
      reloadDur: g.id === 37 ? 1.35 : g.id === 31 || g.id === 36 ? 1.6 : 1.45,
    };
  }
  if (g.mech === 'break') return { mag: g.id === 2 ? 1 : 2, reloadDur: g.id === 2 ? 1.25 : 1.35 };
  if (g.mech === 'rocket') {
    if (g.n.includes('MGL') || g.n.includes('밀코')) return { mag: 6, reloadDur: 1.9 };
    return { mag: 1, reloadDur: 1.8 };
  }
  if (g.mech === 'bolt') {
    const heavy = g.cal.includes('.50') || g.cal.includes('.338') || g.cal.includes('.408') || g.cal.includes('14.5') || g.cal.includes('20mm');
    return { mag: heavy ? 5 : 8, reloadDur: heavy ? 1.75 : 1.5 };
  }
  if (g.cat === '산탄총') {
    const drumOrBox = g.n.includes('AA-12') || g.n.includes('Saiga') || g.n.includes('사이거') || g.n.includes('USAS');
    return { mag: drumOrBox ? 12 : 8, reloadDur: 1.5 };
  }
  if (g.cat === '경기관총' || g.cat === '중화기') {
    return { mag: g.rpm >= 700 ? 100 : 75, reloadDur: 2.2 };
  }
  if (g.cat === '반자동저격소총' || g.cat === '저격소총') {
    return { mag: 10, reloadDur: 1.45 };
  }
  if (g.cat === '기관단총') {
    const hiCap = g.n.includes('P90') || g.n.includes('비존') || g.n.includes('PP-19') ? 50 : 30;
    return { mag: hiCap, reloadDur: 1.28 };
  }
  if (g.cat === '기관 권총') {
    return { mag: g.dual ? 36 : 24, reloadDur: 1.2 };
  }
  if (g.cat === '자동 권총' || g.cat === '수동 권총') {
    const base = g.cal.includes('.45') || g.cal.includes('.50') ? 8 : 15;
    return { mag: g.dual ? base * 2 : base, reloadDur: 1.1 };
  }
  return { mag: g.cal.includes('7.62') ? 25 : 30, reloadDur: 1.35 };
}

function adjustHexColor(hex: string, factor: number): string {
  if (!hex || hex[0] !== '#' || (hex.length !== 7 && hex.length !== 4)) return hex;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hex.length === 4) {
    r = parseInt(hex[1] + hex[1], 16);
    g = parseInt(hex[2] + hex[2], 16);
    b = parseInt(hex[3] + hex[3], 16);
  } else {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  }
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${cl(r * factor)},${cl(g * factor)},${cl(b * factor)})`;
}

function drawMcHand2D(
  X: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  scale: number,
  skin: string,
  accent: string,
  isLeft: boolean
): void {
  const w = 9.2 * scale;
  const h = 6.2 * scale;
  X.save();
  X.translate(x, y);
  X.rotate(ang);
  X.fillStyle = isLeft ? '#272b36' : accent;
  X.strokeStyle = 'rgba(0,0,0,0.78)';
  X.lineWidth = 0.75;
  // Chunky Minecraft forearm sleeve
  X.fillRect(-w * 0.82, -h * 0.5, w * 0.48, h);
  X.strokeRect(-w * 0.82, -h * 0.5, w * 0.48, h);
  // Sleeve cuff highlight strip
  X.fillStyle = 'rgba(255,255,255,0.18)';
  X.fillRect(-w * 0.44, -h * 0.46, w * 0.1, h * 0.92);
  // Blocky Minecraft hand palm
  X.fillStyle = skin;
  X.fillRect(-w * 0.34, -h * 0.52, w * 0.8, h * 1.04);
  X.strokeRect(-w * 0.34, -h * 0.52, w * 0.8, h * 1.04);
  // Blocky thumb voxel along upper edge
  X.fillStyle = adjustHexColor(skin, 0.9);
  X.fillRect(-w * 0.08, -h * 0.68, w * 0.42, h * 0.34);
  X.strokeRect(-w * 0.08, -h * 0.68, w * 0.42, h * 0.34);
  // Knuckle pixel shading
  X.fillStyle = 'rgba(0,0,0,0.22)';
  X.fillRect(w * 0.16, -h * 0.44, w * 0.24, h * 0.88);
  X.restore();
}

export function drawGun(
  X: CanvasRenderingContext2D,
  i: number,
  x: number,
  y: number,
  a: number,
  s: number,
  anim?: WeaponAnimState,
  hand?: { skin: string; accent: string },
  grade?: WeaponGrade | null,
  timeSec = 0,
  skinId?: WeaponSkinId | null
): void {
  const g = G[i] || G[0];
  return drawGunDef(X, g, x, y, a, s, anim, hand, grade, timeSec, skinId);
}

export function drawGunDef(
  X: CanvasRenderingContext2D,
  g: GunDef,
  x: number,
  y: number,
  a: number,
  s: number,
  anim?: WeaponAnimState,
  hand?: { skin: string; accent: string },
  grade?: WeaponGrade | null,
  timeSec = 0,
  skinId?: WeaponSkinId | null
): void {
  const effSkin = skinId ?? anim?.gunSkin ?? null;
  const useFgWave = grade === 'FG' && !effSkin;
  const pose = getGunHandPose(g);
  const magWell = getGunMagWell(g);
  const rMode = getReloadMode(g);
  const hinge = getBreakHinge(g);
  const rp = anim?.reloading ? getReloadMagPose(anim.reloadT, magWell.dir, rMode, g.id) : null;
  const showsExternalMag = rMode === 'mag' && g.mech !== 'muzzle' && g.mech !== 'rocket' && g.mech !== 'revolver' && g.mech !== 'break';
  const gradeDark = resolveWeaponColorHex('d', GC.d, grade, effSkin);
  const gradeBlack = resolveWeaponColorHex('k', GC.k, grade, effSkin);
  const gradeSilver = resolveWeaponColorHex('s', GC.s, grade, effSkin);
  const gradeSteel = resolveWeaponColorHex('m', GC.m, grade, effSkin);

  X.save();
  X.translate(x, y);
  X.rotate(a);
  const z = s * (g.z || 1);
  const hScale2d = Math.max(
    0.65,
    Math.min(2.2, ((0.94 + (pose.handScale - 1.2) * 0.14) * 0.85) / Math.max(0.34, g.z || 0.85))
  );
  X.scale(z, Math.cos(a) < 0 ? -z : z);

  // Subtle recoil kickback along barrel (-X)
  if (anim && anim.recoil > 0.005) {
    X.translate(-anim.recoil * (g.mech === 'bolt' || g.mech === 'rocket' ? 4.2 : 2.6), 0);
  }
  // Survival mode reload tilt + tap bump
  if (rp && (rp.gunTilt > 0.01 || Math.abs(rp.gunBumpY) > 0.05)) {
    X.rotate(-0.34 * rp.gunTilt);
    X.translate(-1.8 * rp.gunTilt, -2.2 * rp.gunTilt + rp.gunBumpY);
  }

  // Far/support blocky Minecraft hand (follows reload mechanism target!)
  if (hand && pose.style !== 'dual') {
    let lx = pose.leftGrip[0];
    let ly = pose.leftGrip[1];
    let lAng = pose.style === 'pistol' ? 0.34 : 0.46;
    if (rp && rp.handBlend > 0.01) {
      let targetX = magWell.x + magWell.w * 0.45 + rp.handDx;
      let targetY = (magWell.dir === 'up' ? magWell.y + 2 : magWell.y + magWell.h * 0.78) + rp.handDy;
      if (rp.mode === 'break') {
        targetX = hinge[0] - 2.5 + rp.handDx;
        targetY = hinge[1] - 1.5 + rp.handDy;
      } else if (rp.mode === 'revolver' || rp.mode === 'saa') {
        targetX = 4 + rp.handDx;
        targetY = 3.2 + rp.cylOut * 4.5 + rp.handDy;
      } else if (rp.mode === 'muzzle') {
        targetX = g.ml / (g.z || 1) + 1.5 + rp.handDx;
        targetY = -2.5 + rp.handDy;
      } else if (rp.mode === 'rocket') {
        targetX = g.id === 131 ? 40 + rp.handDx : -7 + rp.handDx;
        targetY = 1 + rp.handDy;
      }
      lx = pose.leftGrip[0] + (targetX - pose.leftGrip[0]) * rp.handBlend;
      ly = pose.leftGrip[1] + (targetY - pose.leftGrip[1]) * rp.handBlend;
      lAng += rp.handBlend * (magWell.dir === 'up' ? -0.35 : 0.3);
    }
    drawMcHand2D(X, lx, ly + 0.9, lAng, hScale2d * 0.95, hand.skin, hand.accent, true);
  }

  // Synthetic pistol / internal magazine drawn during reload when no protruding mag part exists
  if (rp && rp.mode === 'mag' && !magWell.hasBuiltInPart && showsExternalMag && rp.magAlpha > 0.03) {
    X.save();
    X.globalAlpha *= rp.magAlpha;
    const pivX = magWell.x + magWell.w * 0.5;
    const pivY = magWell.y;
    X.translate(pivX + rp.magDx, pivY + rp.magDy);
    X.rotate(rp.magRot);
    X.fillStyle = useFgWave ? sampleFgWaveHex(0, magWell.y + magWell.h * 0.5, timeSec, 0.72) : gradeDark;
    X.strokeStyle = 'rgba(0,0,0,0.75)';
    X.lineWidth = 0.7;
    X.beginPath();
    X.moveTo(-2.1, 0);
    X.lineTo(2.1, 0);
    X.lineTo(1.2, magWell.h);
    X.lineTo(-3.0, magWell.h);
    X.closePath();
    X.fill();
    X.stroke();
    X.fillStyle = gradeBlack;
    X.fillRect(-3.4, magWell.h - 1.5, 5.0, 1.8);
    if (rp.isFreshMag && Math.abs(rp.magDy) > 2.2) {
      X.fillStyle = GC.g;
      X.fillRect(-1.5, -1.6, 3.0, 1.7);
    }
    X.restore();
  }

  X.strokeStyle = useFgWave ? 'rgba(216,180,254,0.72)' : 'rgba(0,0,0,.68)';
  X.lineWidth = 0.72;
  let recMinX = 999;
  let recMaxX = -999;
  let recTopY = 999;

  const effSlideBack = Math.max(anim ? anim.boltBack : 0, rp ? rp.slideRack : 0);

  g.a.forEach((p, idx) => {
    const rawCol = p[0] === 'a' ? g.c : GC[p[0]];
    const baseCol = resolveWeaponColorHex(p[0], rawCol, grade, effSkin);
    const q = p[1];
    const slideShift = effSlideBack > 0 && isSlidePart(g, p, idx) ? -effSlideBack * 5.4 : 0;

    let minY = q[1];
    let maxY = q[1];
    let minX = q[0];
    let maxX = q[0];
    for (let j = 2; j < q.length; j += 2) {
      if (q[j] < minX) minX = q[j];
      if (q[j] > maxX) maxX = q[j];
      if (q[j + 1] < minY) minY = q[j + 1];
      if (q[j + 1] > maxY) maxY = q[j + 1];
    }
    if (p[0] !== 'w' && minY < 1 && maxX - minX >= 8 && maxY - minY >= 2.2) {
      if (minX < recMinX) recMinX = minX;
      if (maxX > recMaxX) recMaxX = maxX;
      if (minY < recTopY) recTopY = minY;
    }

    const magDir = rMode === 'mag' ? getMagDirection(g, p) : null;
    if (rp && magDir && rp.magAlpha <= 0.03) {
      return;
    }

    // RPG-7 (id 119) spent warhead disappears before fresh warhead slides in
    if (rp && rp.mode === 'rocket' && g.id === 131 && isBreakBarrelPart(g, p)) {
      if (!rp.isFreshMag) return;
    }

    X.save();
    if (slideShift !== 0) X.translate(slideShift, 0);

    // Hinged break-action barrel / Webley top-break cylinder+barrel / Carl Gustaf rear venturi
    if (rp && isBreakBarrelPart(g, p)) {
      if (rp.mode === 'break' && rp.breakOpen > 0.01) {
        X.translate(hinge[0], hinge[1]);
        X.rotate(rp.breakOpen * 0.62);
        X.translate(-hinge[0], -hinge[1]);
      } else if (g.id === 130 && rp.breakOpen > 0.01) {
        X.translate(hinge[0], hinge[1]);
        X.rotate(-rp.breakOpen * 0.85);
        X.translate(-hinge[0], -hinge[1]);
      } else if (g.id === 131 && rp.loadProg >= 0) {
        const u = Math.min(1, rp.loadProg);
        const ease = 1 - Math.pow(1 - u, 2);
        X.translate((1 - ease) * 18, 0);
      }
    }

    // Swing-out cylinder in 2D for DA revolvers
    if (rp && rp.cylOut > 0.01 && isRevCylPart(g, p)) {
      X.translate(-rp.cylOut * 0.8, rp.cylOut * 7.2);
    }

    if (rp && magDir) {
      X.globalAlpha *= rp.magAlpha;
      const cx = (minX + maxX) * 0.5;
      const cy = magDir === 'up' ? maxY : minY;
      X.translate(cx + rp.magDx, cy + rp.magDy);
      X.rotate(rp.magRot);
      X.translate(-cx, -cy);
    }

    if (useFgWave && p[0] !== 'w') {
      const tier = getPartShadeTier(p[0]);
      const shadeW = tier === 'dark' ? 0.68 : tier === 'light' ? 1.18 : 0.95;
      const midY = (minY + maxY) * 0.5;
      if (maxX - minX >= 2.2) {
        const wGrad = X.createLinearGradient(minX, minY, maxX, maxY);
        for (let st = 0; st <= 4; st++) {
          const u = st / 4;
          wGrad.addColorStop(u, sampleFgWaveHex(minX + (maxX - minX) * u, midY, timeSec, shadeW));
        }
        X.fillStyle = wGrad;
      } else {
        X.fillStyle = sampleFgWaveHex((minX + maxX) * 0.5, midY, timeSec, shadeW);
      }
    } else if (maxY - minY >= 1.8) {
      const grad = X.createLinearGradient(0, minY, 0, maxY);
      grad.addColorStop(0, adjustHexColor(baseCol, 1.24));
      grad.addColorStop(0.42, baseCol);
      grad.addColorStop(1, adjustHexColor(baseCol, 0.72));
      X.fillStyle = grad;
    } else {
      X.fillStyle = baseCol;
    }

    X.beginPath();
    X.moveTo(q[0], q[1]);
    for (let j = 2; j < q.length; j += 2) X.lineTo(q[j], q[j + 1]);
    X.closePath();
    X.fill();
    X.stroke();

    // Brass cartridge peek on top of fresh magazine while inserting
    if (rp && magDir && rp.isFreshMag && Math.abs(rp.magDy) > 2.2) {
      X.fillStyle = GC.g;
      X.fillRect(minX + 0.8, (magDir === 'up' ? maxY : minY) - 1.5, Math.max(2.5, (maxX - minX) * 0.55), 1.6);
    }

    // Specular edge bevel on top of horizontal structural receivers/slides
    if (p[0] !== 'w' && maxX - minX >= 7 && maxY - minY >= 2.4 && p[2] !== 'bipod') {
      X.fillStyle = 'rgba(255,255,255,0.16)';
      X.fillRect(minX + 0.8, minY + 0.35, Math.max(2, maxX - minX - 1.6), 0.75);
    }

    // Optic glass diagonal specular glint
    if (p[0] === 'w' && maxX - minX >= 2 && !magDir) {
      X.fillStyle = 'rgba(255,255,255,0.58)';
      X.beginPath();
      X.moveTo(minX + 0.4, minY + 0.4);
      X.lineTo(minX + (maxX - minX) * 0.6, minY + 0.4);
      X.lineTo(minX + 0.4, maxY - 0.4);
      X.closePath();
      X.fill();
    }

    // Side-view bipod rubber foot pad
    if (p[2] === 'bipod' && q.length >= 8) {
      const fx = Math.min(q[4], q[6]) - 0.5;
      const fy = Math.max(q[5], q[7]) - 1.5;
      X.fillStyle = gradeBlack;
      X.fillRect(fx, fy, 3.2, 1.7);
      X.strokeRect(fx, fy, 3.2, 1.7);
    }

    // Cylindrical highlight for barrels / suppressors / launch tubes
    if (p[2] === 'cyl' && q.length === 8) {
      const cy0 = Math.min(q[1], q[5]);
      const cy1 = Math.max(q[1], q[5]);
      const cx0 = Math.min(q[0], q[2]);
      const cx1 = Math.max(q[0], q[2]);
      if (cy1 - cy0 >= 1.6 && cx1 - cx0 >= 4) {
        const spinShift = g.gatling && anim ? ((anim.barrelSpin * 1.5) % (cy1 - cy0)) * 0.35 : 0;
        X.fillStyle = 'rgba(255,255,255,0.28)';
        X.fillRect(
          cx0 + 0.5,
          cy0 + ((cy1 - cy0) * 0.22 + spinShift) % Math.max(1, cy1 - cy0 - 0.8),
          cx1 - cx0 - 1,
          Math.max(0.65, (cy1 - cy0) * 0.22)
        );
      }
      if (g.mech === 'revolver' && cy1 - cy0 >= 7 && cx1 - cx0 >= 7 && anim) {
        const cylAngle = anim.cylSpin + (rp ? rp.cylSpinAdd : 0);
        const phase = (cylAngle / (Math.PI / 3)) % 1;
        X.fillStyle = 'rgba(0,0,0,0.38)';
        for (let f = 0; f < 3; f++) {
          const fy = cy0 + ((f + phase) / 3) * (cy1 - cy0);
          if (fy > cy0 + 0.5 && fy < cy1 - 1) {
            X.fillRect(cx0 + 1, fy, cx1 - cx0 - 2, 1.1);
          }
        }
      }
    }
    X.restore();
  });

  // 2D Special Reload Visuals: spent brass ejecting + fresh shells / speedloader / ramrod entering
  if (rp) {
    if (rp.mode === 'break' && rp.breakOpen > 0.2) {
      // Dark exposed breech face gap
      X.fillStyle = '#0f1218';
      X.fillRect(hinge[0] - 1.2, hinge[1] - 3.6, 2.2, 4.2);
      const count = g.id === 4 ? 2 : 1;
      if (rp.ejectProg >= 0) {
        const eu = rp.ejectProg;
        for (let c = 0; c < count; c++) {
          const sx = hinge[0] - 1.5 - eu * 15 - c * 1.8;
          const sy = hinge[1] - 2.6 - Math.sin(eu * Math.PI) * 8 + eu * 13 + c * 2.1;
          X.save();
          X.translate(sx, sy);
          X.rotate(-eu * 3.8);
          X.globalAlpha *= Math.max(0, 1 - Math.max(0, eu - 0.6) / 0.4);
          X.fillStyle = GC.g;
          X.fillRect(-3.2, -0.9, 5.5, 1.8);
          X.restore();
        }
      }
      if (rp.loadProg >= 0) {
        const lu = 1 - Math.pow(1 - Math.min(1, rp.loadProg), 2);
        for (let c = 0; c < count; c++) {
          const sx = hinge[0] - 12 * (1 - lu) - 1.0;
          const sy = hinge[1] - 2.2 + 5 * (1 - lu) + c * 2.1;
          X.save();
          X.translate(sx, sy);
          X.rotate(rp.breakOpen * 0.35 * (1 - lu));
          X.fillStyle = GC.g;
          X.fillRect(-3.2, -0.9, 5.5, 1.8);
          X.fillStyle = GC.b;
          X.fillRect(2.1, -0.7, 1.8, 1.4);
          X.restore();
        }
      }
    } else if (rp.mode === 'revolver' || rp.mode === 'saa') {
      const cyOff = rp.cylOut * 7.2;
      if (rp.ejectProg >= 0) {
        const eu = rp.ejectProg;
        const cnt = rp.mode === 'saa' ? 2 : 4;
        for (let c = 0; c < cnt; c++) {
          const sx = 4 - eu * 14 - c * 1.5;
          const sy = -1.5 + cyOff + c * 1.5 + eu * 14 - Math.sin(eu * Math.PI) * 5;
          X.save();
          X.translate(sx, sy);
          X.rotate(-eu * 4.5 + c);
          X.globalAlpha *= Math.max(0, 1 - Math.max(0, eu - 0.55) / 0.45);
          X.fillStyle = GC.g;
          X.fillRect(-2.4, -0.75, 4.2, 1.5);
          X.restore();
        }
      }
      if (rp.loadProg >= 0) {
        const lu = 1 - Math.pow(1 - Math.min(1, rp.loadProg), 2);
        const sx = 3.5 - 11 * (1 - lu);
        const sy = -1.2 + cyOff + 4 * (1 - lu);
        X.save();
        X.translate(sx, sy);
        if (rp.mode === 'revolver') {
          X.fillStyle = GC.k;
          X.fillRect(-4.2, -3.0, 2.2, 6.0);
        }
        X.fillStyle = GC.g;
        X.fillRect(-2.0, -2.2, 4.5, 1.4);
        X.fillRect(-2.0, 0.4, 4.5, 1.4);
        X.restore();
      }
    } else if (rp.mode === 'muzzle' && rp.loadProg >= 0) {
      const mx = g.ml / (g.z || 1);
      const ram = Math.sin(rp.loadProg * Math.PI * 2) * 5.5;
      X.fillStyle = GC.f;
      X.fillRect(mx - 6 + Math.max(0, ram), -3.4, 15, 1.2);
      X.fillStyle = GC.m;
      X.fillRect(mx - 6.5 + Math.max(0, ram), -3.7, 2.2, 1.8);
    } else if (rp.mode === 'rocket' && g.id === 130 && rp.loadProg >= 0) {
      const lu = 1 - Math.pow(1 - Math.min(1, rp.loadProg), 2);
      X.fillStyle = GC.o;
      X.fillRect(-16 * (1 - lu) - 6, -2.5, 12, 5);
      X.fillStyle = GC.g;
      X.fillRect(-16 * (1 - lu) - 8, -2.5, 2.5, 5);
    }
  }

  // Picatinny rail notches on upper receiver for modern tactical guns
  const isClassic2d =
    g.id <= 18 ||
    g.id === 25 ||
    g.id === 26 ||
    g.id === 27 ||
    (g.id >= 31 && g.id <= 43) ||
    g.id === 48 ||
    (g.id >= 52 && g.id <= 54) ||
    (g.id >= 64 && g.id <= 73) ||
    g.id === 80 ||
    g.id === 116 ||
    g.id === 117 ||
    g.id === 119 ||
    g.id >= 130;
  if (!isClassic2d && !g.gatling && recMaxX - recMinX >= 10 && recTopY < 0) {
    const rStart = Math.max(recMinX + 2, 2);
    const rEnd = Math.min(recMaxX - 2, 22);
    if (rEnd - rStart >= 6) {
      X.fillStyle = effSkin || grade ? gradeBlack : 'rgba(15,18,24,0.85)';
      for (let rx = rStart; rx < rEnd; rx += 2.2) {
        X.fillRect(rx, recTopY - 0.85, 1.2, 0.9);
      }
    }
  }

  // Trigger guard & trigger blade silhouette at grip (skip open spur-trigger derringer #4)
  if (!g.gatling && g.mech !== 'rocket' && g.id !== 4) {
    const tx = pose.rightGrip[0] + 2.8;
    const ty = pose.rightGrip[1] - 2.6;
    X.strokeStyle = effSkin || grade ? gradeBlack : 'rgba(20,24,32,0.85)';
    X.lineWidth = 0.85;
    X.beginPath();
    X.moveTo(tx - 1.5, ty);
    X.quadraticCurveTo(tx + 1.4, ty + 3.4, tx + 3.5, ty);
    X.stroke();
    X.fillStyle = useFgWave ? sampleFgWaveHex(tx, ty, timeSec, 1.1) : gradeSilver;
    X.fillRect(tx + 0.8, ty + 0.2, 0.9, 1.8);
  }

  // Muzzle bore crown & dark inner bore opening (skipped if barrel is hinged open)
  const muzzleX = g.ml / (g.z || 1);
  const boreY = g.muzzleY ?? -2.2;
  if (muzzleX > 8 && !(rp && rp.breakOpen > 0.05)) {
    X.fillStyle = '#0d1016';
    if (g.id === 4) {
      X.fillRect(muzzleX - 0.8, -4.1, 1.1, 1.6);
      X.fillRect(muzzleX - 0.8, -1.3, 1.1, 1.6);
    } else {
      X.fillRect(muzzleX - 0.8, boreY - 1.0, 1.1, 2.0);
    }
  }

  // Realistic Muzzle Flash when firing (anim.shotT < 0.08)
  if (anim && anim.shotT < 0.08 && muzzleX > 6) {
    const shotCount = anim.shotCount || 0;
    const isDual = g.dual;
    const isAlt = g.alternateFire;

    const drawMuzzleFlash = (mx: number, my: number) => {
      X.save();
      X.translate(mx, my);
      X.fillStyle = '#ffffff';
      X.shadowColor = '#ffd166';
      X.shadowBlur = 18;
      X.beginPath();
      X.arc(0, 0, 4.2 + Math.random() * 2, 0, Math.PI * 2);
      X.fill();
      X.fillStyle = '#ffaa00';
      X.strokeStyle = '#ff3b30';
      X.lineWidth = 1.4;
      X.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const r1 = 2.0;
        const r2 = 8.5 + Math.random() * 5;
        X.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        X.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
      }
      X.stroke();
      X.fillStyle = '#ffff55';
      for (let k = 0; k < 3; k++) {
        const sa = (k - 1) * 0.35 + (Math.random() - 0.5) * 0.25;
        const dist = 10 + Math.random() * 7;
        X.fillRect(Math.cos(sa) * dist, Math.sin(sa) * dist - 1, 2.2, 2.2);
      }
      X.restore();
    };

    if (isDual) {
      if (isAlt) {
        if (shotCount % 2 === 1) {
          drawMuzzleFlash(muzzleX, boreY - 3.5);
        } else {
          drawMuzzleFlash(muzzleX, boreY + 3.5);
        }
      } else {
        drawMuzzleFlash(muzzleX, boreY - 3.5);
        drawMuzzleFlash(muzzleX, boreY + 3.5);
      }
    } else if (g.id === 4) {
      drawMuzzleFlash(muzzleX, shotCount % 2 === 1 ? -3.3 : -0.5);
    } else {
      drawMuzzleFlash(muzzleX, boreY);
    }
  }

  // Animated bolt / breech detail in 2D
  if (anim) {
    const bx = pose.boltPivot[0];
    const by = pose.boltPivot[1];
    if (g.mech === 'bolt') {
      const back = effSlideBack * 7.5;
      const lift = anim.boltLift * 3.4;
      if (effSlideBack > 0.15) {
        X.fillStyle = '#11131a';
        X.fillRect(bx - 2, by - 1.4, 8, 2.8);
      }
      X.fillStyle = useFgWave ? sampleFgWaveHex(bx - back, by, timeSec, 1.1) : gradeSilver;
      X.strokeStyle = 'rgba(0,0,0,0.75)';
      X.lineWidth = 0.65;
      X.fillRect(bx - 3 - back, by - 1.4, 7.5, 2.8);
      X.strokeRect(bx - 3 - back, by - 1.4, 7.5, 2.8);
      X.strokeStyle = useFgWave ? sampleFgWaveHex(bx - back, by + 1, timeSec, 1.1) : gradeSilver;
      X.lineWidth = 1.5;
      X.beginPath();
      X.moveTo(bx + 1 - back, by);
      X.lineTo(bx + 0.2 - back, by + 2.8 - lift * 1.4);
      X.stroke();
      X.fillStyle = gradeSteel;
      X.beginPath();
      X.arc(bx + 0.2 - back, by + 2.8 - lift * 1.4, 1.7, 0, Math.PI * 2);
      X.fill();
      X.strokeStyle = 'rgba(0,0,0,0.7)';
      X.lineWidth = 0.5;
      X.stroke();
    } else if ((g.mech === 'closed' || g.mech === 'open') && g.cat !== '자동 권총' && g.cat !== '기관 권총' && !g.gatling) {
      const back = effSlideBack * 5.8;
      if (effSlideBack > 0.12) {
        X.fillStyle = '#151821';
        X.fillRect(bx - 2, by - 1.2, 7.5, 2.4);
      }
      X.fillStyle = useFgWave ? sampleFgWaveHex(bx - back, by, timeSec, 1.1) : gradeSilver;
      X.fillRect(bx - 2.5 - back, by - 1.1, 6, 2.2);
    }
  }

  // Trigger Minecraft hand (animates to bolt handle on bolt-action reload)
  if (hand) {
    const reach = anim ? anim.handReach : 0;
    const bx = pose.boltPivot[0] - (anim ? effSlideBack * 7.5 : 0);
    const by = pose.boltPivot[1] + 2.6 - (anim ? anim.boltLift * 4.5 : 0);
    const rx = pose.rightGrip[0] + (bx - pose.rightGrip[0]) * reach;
    const ry = pose.rightGrip[1] + (by - pose.rightGrip[1]) * reach;
    const rAng = pose.style === 'rocket' ? 0.25 : 0.42 - reach * 0.65;
    drawMcHand2D(X, rx, ry, rAng, hScale2d, hand.skin, hand.accent, false);
  }

  X.restore();
}

export function createGunIcon(
  i: number,
  grade?: WeaponGrade | null,
  timeSec = 0,
  skinId?: WeaponSkinId | null
): HTMLCanvasElement {
  const c2 = document.createElement('canvas');
  c2.width = 128;
  c2.height = 56;
  const g = G[i];
  if (!g) return c2;
  const minX = Math.min(...g.a.map((p) => Math.min(...p[1].filter((_, k) => k % 2 === 0))));
  const maxX = g.ml / (g.z || 0.85);
  const span = Math.max(24, maxX - minX);
  const sc = Math.min(1.5, 108 / span);
  const ctx2 = c2.getContext('2d');
  if (ctx2) drawGunDef(ctx2, g, 10 - minX * sc, 28, 0, sc / (g.z || 0.85), undefined, undefined, grade, timeSec, skinId);
  return c2;
}
