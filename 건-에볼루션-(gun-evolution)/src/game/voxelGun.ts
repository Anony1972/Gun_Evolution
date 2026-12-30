import { WeaponGrade } from './progression';
import { GunDef, GunPart } from './types';
import { resolveWeaponColorVec3, WeaponSkinId } from './weaponSkins';

export type Vec3 = [number, number, number];

export interface VoxelGunSpec {
  parts: GunPart[];
  dual: boolean;
  halfIdx: number;
  gatling?: boolean;
  revolver?: boolean;
  id: number;
  cat: string;
  mech: GunDef['mech'];
  ml: number;
  z: number;
  rightGrip: [number, number];
  boltPivot: [number, number];
  accentColor: Vec3;
  grade?: WeaponGrade | null;
  skinId?: WeaponSkinId | null;
  isBody?: boolean;
  hasSlide?: boolean;
  isSlide?: boolean;
}

const VX = 0.72;

const PAL_BASE: Record<string, Vec3> = {
  d: [0.22, 0.24, 0.29],
  k: [0.1, 0.11, 0.14],
  m: [0.54, 0.58, 0.64],
  s: [0.81, 0.85, 0.9],
  w: [0.46, 0.86, 1.0],
  r: [0.82, 0.25, 0.18],
  f: [0.5, 0.31, 0.17],
  b: [0.64, 0.29, 0.13],
  t: [0.7, 0.58, 0.42],
  o: [0.31, 0.37, 0.24],
  g: [0.82, 0.67, 0.29],
  p: [0.92, 0.9, 0.85],
};

const DEP_BASE: Record<string, number> = {
  a: 5.4,
  d: 5.2,
  k: 4.5,
  m: 3.7,
  s: 3.4,
  w: 2.9,
  r: 4.8,
  f: 5.8,
  b: 5.4,
  t: 5.2,
  o: 5.2,
  g: 3.9,
  p: 4.9,
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function packColor(c: Vec3, em: boolean, tag: number): number {
  const r = Math.min(255, Math.max(0, Math.round(c[0] * 255)));
  const g = Math.min(255, Math.max(0, Math.round(c[1] * 255)));
  const b = Math.min(255, Math.max(0, Math.round(c[2] * 255)));
  // Bit 29 = occupied sentinel so pure black (0,0,0) voxels remain non-zero
  return (1 << 29) | (r << 21) | (g << 13) | (b << 5) | ((em ? 1 : 0) << 4) | (tag & 15);
}

function unpackR(v: number): number {
  return ((v >>> 21) & 255) / 255;
}
function unpackG(v: number): number {
  return ((v >>> 13) & 255) / 255;
}
function unpackB(v: number): number {
  return ((v >>> 5) & 255) / 255;
}
function unpackEm(v: number): number {
  return (v & 16) !== 0 ? 0.62 : 0;
}

function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function shadeVoxelColor(base: Vec3, key: string, ix: number, iy: number, iz: number): Vec3 {
  // Blockbench / Poxel.io micro-texel grain: 2x1x1 pixel streaks on wood, crisp pixel dither on metal/polymer
  const gx = key === 'f' || key === 'b' ? ix >> 2 : ix >> 1;
  const h = hash3(gx, iy, iz);
  const amp = key === 'f' || key === 'b' ? 0.1 : key === 'w' ? 0.04 : 0.065;
  const factor = 1 + (h - 0.5) * amp * 2;
  if (key === 'f' || key === 'b') {
    const grain = Math.sin(iy * 1.4 + h * 1.8) * 0.04;
    return [clamp01(base[0] * (factor + grain)), clamp01(base[1] * (factor + grain * 0.85)), clamp01(base[2] * factor)];
  }
  return [clamp01(base[0] * factor), clamp01(base[1] * factor), clamp01(base[2] * factor)];
}

function pointInPolyOrEdge(px: number, py: number, pts: [number, number][], edgeTol: number): boolean {
  let inside = false;
  const n = pts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  if (inside) return true;
  if (edgeTol <= 0) return false;
  const tolSq = edgeTol * edgeTol;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = pts[j][0];
    const ay = pts[j][1];
    const bx = pts[i][0];
    const by = pts[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 1e-8 ? clamp01(((px - ax) * dx + (py - ay) * dy) / lenSq) : 0;
    const cx = ax + dx * t;
    const cy = ay + dy * t;
    if ((px - cx) * (px - cx) + (py - cy) * (py - cy) <= tolSq) return true;
  }
  return false;
}

class VoxelVolume {
  readonly minX: number;
  readonly minY: number;
  readonly minZ: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly data: Int32Array;

  constructor(minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number) {
    this.minX = minX;
    this.minY = minY;
    this.minZ = minZ;
    this.nx = Math.max(1, maxX - minX + 1);
    this.ny = Math.max(1, maxY - minY + 1);
    this.nz = Math.max(1, maxZ - minZ + 1);
    this.data = new Int32Array(this.nx * this.ny * this.nz);
  }

  inBounds(ix: number, iy: number, iz: number): boolean {
    return (
      ix >= this.minX &&
      ix < this.minX + this.nx &&
      iy >= this.minY &&
      iy < this.minY + this.ny &&
      iz >= this.minZ &&
      iz < this.minZ + this.nz
    );
  }

  get(ix: number, iy: number, iz: number): number {
    if (!this.inBounds(ix, iy, iz)) return 0;
    return this.data[(iz - this.minZ) * this.nx * this.ny + (iy - this.minY) * this.nx + (ix - this.minX)];
  }

  set(ix: number, iy: number, iz: number, val: number): void {
    if (!this.inBounds(ix, iy, iz)) return;
    this.data[(iz - this.minZ) * this.nx * this.ny + (iy - this.minY) * this.nx + (ix - this.minX)] = val;
  }
}

function getPartPaletteColor(
  key: string,
  accent: Vec3,
  grade?: WeaponGrade | null,
  skinId?: WeaponSkinId | null
): Vec3 {
  const base = key === 'a' ? accent : PAL_BASE[key] || PAL_BASE.d;
  return resolveWeaponColorVec3(key, base, grade, skinId);
}

function rasterizePartIntoVolume(
  vol: VoxelVolume,
  p: GunPart,
  j: number,
  spec: VoxelGunSpec,
  origin: Vec3
): void {
  const key = p[0];
  const q = p[1];
  const shape = p[2] || 'poly';
  const baseCol = getPartPaletteColor(key, spec.accentColor, spec.grade, spec.skinId);
  const em = key === 'w';
  const dep = (DEP_BASE[key] ?? 4.8) + (j % 3) * 0.22;
  const zc = spec.dual ? (j < spec.halfIdx ? -5.8 : 5.8) : 0;
  const ox = origin[0];
  const oy = origin[1];
  const oz = origin[2];

  if (shape === 'bipod' && q.length >= 8) {
    const xt = (q[0] + q[2]) * 0.5 - ox;
    const yt = -((q[1] + q[3]) * 0.5) - oy;
    const xb = (q[4] + q[6]) * 0.5 - ox;
    const yb = -((q[5] + q[7]) * 0.5) - oy;
    for (const side of [-1, 1]) {
      const z0 = zc + side * 1.3 - oz;
      const z1 = zc + side * 5.6 - oz;
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const wx = xt + (xb - xt) * u;
        const wy = yt + (yb - yt) * u;
        const wz = z0 + (z1 - z0) * u;
        const ix = Math.round(wx / VX);
        const iy = Math.round(wy / VX);
        const iz = Math.round(wz / VX);
        const col = shadeVoxelColor(baseCol, key, ix, iy, iz);
        vol.set(ix, iy, iz, packColor(col, em, 1));
        vol.set(ix + 1, iy, iz, packColor(col, em, 1));
      }
      // Chunky voxel rubber foot pad
      const fx = Math.round(xb / VX);
      const fy = Math.round(yb / VX);
      const fz = Math.round(z1 / VX);
      const footCol = resolveWeaponColorVec3('k', PAL_BASE.k, spec.grade, spec.skinId);
      for (let dx = -1; dx <= 2; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          vol.set(fx + dx, fy, fz + dz, packColor(footCol, false, 1));
        }
      }
    }
    return;
  }

  if (shape === 'cone' && q.length === 8) {
    const x0 = q[0] - ox;
    const x1 = q[2] - ox;
    const y0 = -((q[1] + q[7]) / 2) - oy;
    const r0 = Math.abs(q[7] - q[1]) / 2;
    const y1 = -((q[3] + q[5]) / 2) - oy;
    const r1 = Math.abs(q[5] - q[3]) / 2;
    const xMin = Math.min(x0, x1);
    const xMax = Math.max(x0, x1);
    const ix0 = Math.floor(xMin / VX);
    const ix1 = Math.ceil(xMax / VX);
    const spanX = x1 - x0 || 1;
    for (let ix = ix0; ix <= ix1; ix++) {
      const wx = ix * VX;
      const u = clamp01((wx - x0) / spanX);
      const yc = y0 + (y1 - y0) * u;
      const r = Math.max(VX * 0.62, r0 + (r1 - r0) * u);
      const ir = Math.ceil(r / VX) + 1;
      const cy = Math.round(yc / VX);
      const cz = Math.round((zc - oz) / VX);
      for (let dy = -ir; dy <= ir; dy++) {
        for (let dz = -ir; dz <= ir; dz++) {
          const wy = (cy + dy) * VX - yc;
          const wz = (cz + dz) * VX - (zc - oz);
          if (wy * wy + wz * wz <= (r + VX * 0.16) * (r + VX * 0.16)) {
            const col = shadeVoxelColor(baseCol, key, ix, cy + dy, cz + dz);
            vol.set(ix, cy + dy, cz + dz, packColor(col, em, 2));
          }
        }
      }
    }
    return;
  }

  if (shape === 'cyl' && q.length === 8) {
    const x0 = Math.min(q[0], q[2]) - ox;
    const x1 = Math.max(q[0], q[2]) - ox;
    const yTop = Math.min(q[1], q[5]);
    const yBot = Math.max(q[1], q[5]);
    const yc = -(yTop + yBot) * 0.5 - oy;
    const rRaw = (yBot - yTop) * 0.5;
    const r = Math.max(VX * 0.66, rRaw);
    const ix0 = Math.floor(x0 / VX);
    const ix1 = Math.ceil(x1 / VX);
    const cy = Math.round(yc / VX);
    const cz = Math.round((zc - oz) / VX);
    const ir = Math.ceil(r / VX) + 1;
    const isScope = !spec.dual && yTop < -3.2 && rRaw >= 1.25 && x1 - x0 >= 7;
    const isBarrelOrShroud = !spec.dual && rRaw <= 3.6 && x1 - x0 >= 6 && !isScope;
    const isSuppressor = !spec.dual && rRaw >= 1.75 && x1 - x0 >= 10 && !isScope;

    for (let ix = ix0; ix <= ix1; ix++) {
      const bandDark = isSuppressor && (ix - ix0) % 5 === 0 ? 0.84 : 1;
      for (let dy = -ir; dy <= ir; dy++) {
        for (let dz = -ir; dz <= ir; dz++) {
          const wy = (cy + dy) * VX - yc;
          const wz = (cz + dz) * VX - (zc - oz);
          const dSq = wy * wy + wz * wz;
          if (dSq <= (r + VX * 0.18) * (r + VX * 0.18)) {
            // Carve hollow muzzle bore at front tip of barrels & suppressors
            if (isBarrelOrShroud && ix >= ix1 - 1 && dy === 0 && dz === 0 && ir >= 1) {
              vol.set(ix, cy, cz, packColor([0.03, 0.03, 0.04], false, 9));
              continue;
            }
            // Carve glowing cyan glass optic lenses at front & rear of scope tubes
            if (isScope && (ix <= ix0 + 1 || ix >= ix1 - 1) && dSq <= (r * 0.68) * (r * 0.68)) {
              const lensCol: Vec3 = ix >= ix1 - 1 ? [0.42, 0.88, 1.0] : [0.24, 0.62, 0.92];
              vol.set(ix, cy + dy, cz + dz, packColor(lensCol, true, 7));
              continue;
            }
            const cMod: Vec3 = [baseCol[0] * bandDark, baseCol[1] * bandDark, baseCol[2] * bandDark];
            const col = shadeVoxelColor(cMod, key, ix, cy + dy, cz + dz);
            vol.set(ix, cy + dy, cz + dz, packColor(col, em, 2));
          }
        }
      }
    }

    // Scope mounting rings down to receiver top
    if (isScope && spec.isBody) {
      const ringCol = resolveWeaponColorVec3('k', PAL_BASE.k, spec.grade, spec.skinId);
      for (const mxFrac of [0.28, 0.72]) {
        const mx = Math.round((x0 + (x1 - x0) * mxFrac) / VX);
        for (let rx = mx - 1; rx <= mx + 1; rx++) {
          for (let ry = cy - ir - 3; ry <= cy - 1; ry++) {
            for (let rz = cz - 1; rz <= cz + 1; rz++) {
              if (!vol.get(rx, ry, rz)) {
                vol.set(rx, ry, rz, packColor(ringCol, false, 3));
              }
            }
          }
        }
      }
    }
    return;
  }

  // Polygon voxelization with 3D beveled chamfering along outer edges
  const pts: [number, number][] = [];
  let minX = 1e9;
  let maxX = -1e9;
  let minY = 1e9;
  let maxY = -1e9;
  for (let k = 0; k < q.length; k += 2) {
    const px = q[k] - ox;
    const py = -q[k + 1] - oy;
    pts.push([px, py]);
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const ix0 = Math.floor(minX / VX);
  const ix1 = Math.ceil(maxX / VX);
  const iy0 = Math.floor(minY / VX);
  const iy1 = Math.ceil(maxY / VX);
  const cz = Math.round((zc - oz) / VX);
  const halfZ = Math.max(1, Math.round((dep * 0.5) / VX));
  const tallEnoughToBevel = maxY - minY >= VX * 3.4 && halfZ >= 3;
  const gridW = ix1 - ix0 + 1;
  const gridH = iy1 - iy0 + 1;
  const mask = new Uint8Array(gridW * gridH);

  for (let iy = iy0; iy <= iy1; iy++) {
    const wy = iy * VX;
    for (let ix = ix0; ix <= ix1; ix++) {
      const wx = ix * VX;
      if (pointInPolyOrEdge(wx, wy, pts, VX * 0.34)) {
        mask[(iy - iy0) * gridW + (ix - ix0)] = 1;
      }
    }
  }

  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      if (!mask[(iy - iy0) * gridW + (ix - ix0)]) continue;
      let isEdge = false;
      if (tallEnoughToBevel) {
        const up = iy < iy1 ? mask[(iy + 1 - iy0) * gridW + (ix - ix0)] : 0;
        const dn = iy > iy0 ? mask[(iy - 1 - iy0) * gridW + (ix - ix0)] : 0;
        if (!up || !dn) isEdge = true;
      }
      const hz = isEdge ? Math.max(1, halfZ - 1) : halfZ;
      for (let dz = -hz; dz <= hz; dz++) {
        const iz = cz + dz;
        // Subtle grip stipple ridge on pistol/rifle grips extending low
        const isGripStipple =
          !em &&
          (key === 'k' || key === 'd' || key === 't' || key === 'f') &&
          iy * VX + oy < -4.5 &&
          Math.abs(dz) === hz &&
          ((ix + iy) & 1) === 0;
        const col = shadeVoxelColor(baseCol, key, ix, iy, iz);
        const finalCol: Vec3 = isGripStipple ? [col[0] * 0.84, col[1] * 0.84, col[2] * 0.84] : col;
        vol.set(ix, iy, iz, packColor(finalCol, em, key === 'w' ? 7 : 4));
      }
    }
  }
}

function addTacticalBodyDetails(vol: VoxelVolume, spec: VoxelGunSpec): void {
  if (spec.dual || !spec.isBody) return;
  const kCol = resolveWeaponColorVec3('k', PAL_BASE.k, spec.grade, spec.skinId);
  const sCol = resolveWeaponColorVec3('s', PAL_BASE.s, spec.grade, spec.skinId);

  // Find upper receiver span
  let recMinX = 999;
  let recMaxX = -999;
  let recTopY = 999;
  for (const p of spec.parts) {
    const q = p[1];
    if (p[0] === 'w' || q.length < 6) continue;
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
    if (y0 < 1 && x1 - x0 >= 8 && y1 - y0 >= 2.2) {
      if (x0 < recMinX) recMinX = x0;
      if (x1 > recMaxX) recMaxX = x1;
      if (y0 < recTopY) recTopY = y0;
    }
  }

  // 1. Picatinny top rail teeth on modern tactical rifles/SMGs/snipers/shotguns
  const skipAutoRail =
    spec.id <= 18 ||
    spec.id === 25 ||
    spec.id === 26 ||
    spec.id === 27 ||
    (spec.id >= 31 && spec.id <= 43) ||
    spec.id === 48 ||
    (spec.id >= 52 && spec.id <= 54) ||
    (spec.id >= 64 && spec.id <= 73) ||
    spec.id === 80 ||
    spec.id === 116 ||
    spec.id === 117 ||
    spec.id === 119 ||
    spec.id === 130 ||
    spec.id === 131 ||
    spec.id === 132;
  if (!skipAutoRail && spec.cat !== '전근대/단발' && !spec.gatling && recMaxX - recMinX >= 10 && recTopY < 0) {
    const rStart = Math.round(Math.max(recMinX + 2, 2) / VX);
    const rEnd = Math.round(Math.min(recMaxX - 2, 24) / VX);
    const railY = Math.round(-recTopY / VX);
    for (let ix = rStart; ix <= rEnd; ix++) {
      const isTooth = (ix - rStart) % 3 !== 2;
      if (!isTooth) continue;
      for (let iz = -2; iz <= 2; iz++) {
        // Place rail teeth just above existing top surface
        let topY = railY;
        while (topY < vol.minY + vol.ny - 2 && vol.get(ix, topY, iz)) topY++;
        if (topY - railY <= 2) {
          vol.set(ix, topY, iz, packColor(kCol, false, 5));
        }
      }
    }
  }

  // 2. Recessed right-side ejection port & brushed steel bolt carrier block
  if (spec.mech !== 'rocket' && spec.mech !== 'muzzle' && spec.mech !== 'revolver' && !spec.gatling && spec.id >= 12) {
    const px = Math.round(spec.boltPivot[0] / VX);
    const py = Math.round(-spec.boltPivot[1] / VX);
    for (let ix = px - 2; ix <= px + 3; ix++) {
      for (let iy = py - 1; iy <= py + 1; iy++) {
        // Find outermost +Z voxel and recess it to expose brushed steel bolt carrier
        for (let iz = vol.minZ + vol.nz - 1; iz >= 1; iz--) {
          if (vol.get(ix, iy, iz)) {
            vol.set(ix, iy, iz, 0);
            if (iz - 1 >= 0 && vol.get(ix, iy, iz - 1)) {
              const boltCol = shadeVoxelColor(sCol, 's', ix, iy, iz - 1);
              vol.set(ix, iy, iz - 1, packColor(boltCol, false, 6));
            }
            break;
          }
        }
      }
    }
  }

  // 3. Handguard M-LOK / cooling vents on long handguards
  const localReach = spec.ml / (spec.z || 1);
  if (spec.id >= 35 && !spec.gatling && spec.mech !== 'rocket' && localReach >= 42) {
    const startX = Math.round((spec.boltPivot[0] + 10) / VX);
    const endX = Math.round(Math.min(localReach - 8, startX * VX + 20) / VX);
    for (let ix = startX; ix <= endX; ix += 4) {
      for (const side of [-1, 1]) {
        for (let step = 0; step <= 1; step++) {
          const sx = ix + step;
          for (let iz = side > 0 ? vol.minZ + vol.nz - 1 : vol.minZ; side > 0 ? iz >= 2 : iz <= -2; iz -= side) {
            if (vol.get(sx, 0, iz)) {
              vol.set(sx, 0, iz, packColor(kCol, false, 8));
              break;
            }
          }
        }
      }
    }
  }

  // 4. Stepped voxel trigger & trigger guard
  if (!spec.gatling && spec.mech !== 'rocket') {
    const tx = Math.round((spec.rightGrip[0] + 2.6) / VX);
    const ty = Math.round((-spec.rightGrip[1] + 2.4) / VX);
    for (let ix = tx - 1; ix <= tx + 4; ix++) {
      vol.set(ix, ty - 3, 0, packColor(kCol, false, 5));
    }
    for (let iy = ty - 3; iy <= ty; iy++) {
      vol.set(tx + 4, iy, 0, packColor(kCol, false, 5));
    }
    vol.set(tx + 1, ty - 2, 0, packColor(sCol, false, 6));
    vol.set(tx + 1, ty - 1, 0, packColor(sCol, false, 6));
  }
}

const PISTOL_CATS = new Set(['수동 권총', '자동 권총', '기관 권총', '리볼버']);
const RIFLE_CATS = new Set(['소총', '지정사수소총', '저격소총', '반자동저격소총', '자동저격소총']);

export interface IronSightLayout {
  isPistol: boolean;
  isRifle: boolean;
  mountOnSlide: boolean;
  drawRear: boolean;
  drawFront: boolean;
  rx: number;
  fx: number;
  rTop: number;
  fTop: number;
  sightLineY: number; // Shared level voxel Y for both front bead and rear notch top
  localFrontX: number;
  localFrontY: number;
  localRearX: number;
  localRearY: number;
}

function computeIronSightLayout(spec: {
  parts: GunPart[];
  cat: string;
  mech: GunDef['mech'];
  ml: number;
  z: number;
  dual?: boolean;
  gatling?: boolean;
  hasSlide?: boolean;
}): IronSightLayout | null {
  if (spec.dual || spec.gatling || spec.mech === 'rocket') return null;
  const isPistol = PISTOL_CATS.has(spec.cat);
  const isRifle = RIFLE_CATS.has(spec.cat);
  if (!isPistol && !isRifle) return null;

  const mountOnSlide = isPistol && !!spec.hasSlide;

  // Inspect all weapon parts to locate upper slide/receiver/barrel bounds and detect scopes/optics.
  let hasScopeTube = false;
  let scopeMinX = 9999;
  let scopeMaxX = -9999;
  const opticSpans: [number, number][] = [];
  const upperBoxes: { x0: number; x1: number; yTop: number; yBot: number; isSlideRole: boolean; isBarrelRole: boolean }[] = [];

  for (const p of spec.parts) {
    const key = p[0];
    const q = p[1];
    const shape = p[2] || 'poly';
    const role = p[3];
    if (key === 'w' || shape === 'bipod' || q.length < 6) continue;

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
    const w = x1 - x0;
    const h = y1 - y0;

    // Detect scope tubes & cone bells sitting above the bore
    if ((shape === 'cyl' || shape === 'cone') && y0 < -3.2 && h * 0.5 >= 1.25 && w >= 7) {
      hasScopeTube = true;
      if (x0 < scopeMinX) scopeMinX = x0;
      if (x1 > scopeMaxX) scopeMaxX = x1;
      continue;
    }

    // Detect red-dot / holographic / ACOG optic boxes sitting above the receiver
    if (shape === 'poly' && y1 <= -4.4 && y0 <= -6.8 && w >= 4.0 && h >= 2.2) {
      opticSpans.push([x0 - 1.2, x1 + 1.2]);
      continue;
    }

    // Skip old tiny sight nubs and thin high hammers so thick iron sights seat cleanly on the gun body/slide
    if (w <= 3.6 && h <= 3.8 && y1 <= -3.0) continue;
    // Skip grips/mags/stocks hanging strictly below the bore line
    if (y0 > 0.5) continue;

    upperBoxes.push({
      x0,
      x1,
      yTop: y0,
      yBot: y1,
      isSlideRole: role === 'slide',
      isBarrelRole: role === 'barrel',
    });
  }

  if (upperBoxes.length === 0) return null;

  const sourceBoxes = mountOnSlide ? upperBoxes.filter((b) => b.isSlideRole) : upperBoxes;
  const activeBoxes = sourceBoxes.length > 0 ? sourceBoxes : upperBoxes;

  let minX = 9999;
  let maxX = -9999;
  for (const b of activeBoxes) {
    if (b.x0 < minX) minX = b.x0;
    if (b.x1 > maxX) maxX = b.x1;
  }
  if (maxX - minX < 8) return null;

  const findTopYAtX = (gx: number): number => {
    let bestTopGunY = 999;
    for (const b of activeBoxes) {
      if (gx >= b.x0 - 0.8 && gx <= b.x1 + 0.8) {
        if (b.yTop < bestTopGunY) bestTopGunY = b.yTop;
      }
    }
    if (bestTopGunY > 500) {
      let bestDist = 9999;
      for (const b of activeBoxes) {
        const d = gx < b.x0 ? b.x0 - gx : gx > b.x1 ? gx - b.x1 : 0;
        if (d < bestDist) {
          bestDist = d;
          bestTopGunY = b.yTop;
        }
      }
    }
    return Math.round(-bestTopGunY / VX);
  };

  const inOptic = (gx: number) => opticSpans.some(([o0, o1]) => gx >= o0 && gx <= o1);
  const inScope = (gx: number) => hasScopeTube && gx >= scopeMinX - 1.2 && gx <= scopeMaxX + 1.2;

  const localReach = spec.ml / (spec.z || 1);
  let frontX = mountOnSlide ? maxX - 2.0 : Math.min(maxX - 2.4, localReach - 2.6);
  let rearX = mountOnSlide ? minX + 2.4 : Math.max(minX + 2.6, isRifle ? 0.5 : minX + 2.0);
  if (isRifle && inOptic(rearX)) {
    const blockingOptic = opticSpans.find(([o0, o1]) => rearX >= o0 && rearX <= o1);
    if (blockingOptic) rearX = Math.max(minX + 1.8, blockingOptic[0] - 2.2);
  }
  if (frontX - rearX < 6) frontX = rearX + 6;

  const drawRear = !inScope(rearX) && !inOptic(rearX);
  const drawFront = !inScope(frontX);
  if (!drawRear && !drawFront) return null;

  const rx = Math.round(rearX / VX);
  const fx = Math.round(frontX / VX);
  const rTop = findTopYAtX(rearX);
  const fTop = findTopYAtX(frontX);
  const baseH = isRifle ? 5 : 4;
  // Level sightline so rear U-notch and front glowing bead sit at exact same height
  const sightLineY = Math.max(rTop, fTop) + baseH;

  return {
    isPistol,
    isRifle,
    mountOnSlide,
    drawRear,
    drawFront,
    rx,
    fx,
    rTop,
    fTop,
    sightLineY,
    localFrontX: fx * VX,
    localFrontY: sightLineY * VX,
    localRearX: rx * VX,
    localRearY: sightLineY * VX,
  };
}

export function computeIronSightLocal(spec: {
  parts: GunPart[];
  cat: string;
  mech: GunDef['mech'];
  ml: number;
  z: number;
  dual?: boolean;
  gatling?: boolean;
  hasSlide?: boolean;
}): { frontX: number; frontY: number; rearX: number; rearY: number } | null {
  const layout = computeIronSightLayout(spec);
  if (!layout || !layout.drawFront) return null;
  return {
    frontX: layout.localFrontX,
    frontY: layout.localFrontY,
    rearX: layout.localRearX,
    rearY: layout.localRearY,
  };
}

function addThickIronSights(vol: VoxelVolume, spec: VoxelGunSpec): void {
  const layout = computeIronSightLayout(spec);
  if (!layout) return;
  if (layout.mountOnSlide && !spec.isSlide) return;
  if (!layout.mountOnSlide && !spec.isBody) return;

  const kCol = resolveWeaponColorVec3('k', PAL_BASE.k, spec.grade, spec.skinId);
  const dCol = resolveWeaponColorVec3('d', PAL_BASE.d, spec.grade, spec.skinId);
  const rearDotCol: Vec3 = [0.62, 0.96, 1.0]; // Crisp cyan-white tritium rear dots
  const frontDotCol: Vec3 = [0.36, 1.0, 0.56]; // High-visibility lime-green fiber front dot

  // Helper to ensure sight sits flush against any existing voxel or slightly below topY
  const stampBase = (cx: number, topY: number, halfX: number, halfZ: number, downDepth: number) => {
    for (let ix = cx - halfX; ix <= cx + halfX; ix++) {
      for (let iz = -halfZ; iz <= halfZ; iz++) {
        for (let iy = topY - downDepth; iy <= topY + 1; iy++) {
          vol.set(ix, iy, iz, packColor(dCol, false, 10));
        }
      }
    }
  };

  const { isRifle, drawRear, drawFront, rx, fx, rTop, fTop, sightLineY } = layout;

  // Build thick rear iron sight (U-notch with protective thick ears & glowing rear tritium dots)
  if (drawRear) {
    // Wide solid saddle base (3 voxels long x 7 voxels wide)
    stampBase(rx, rTop, 1, 3, 2);
    // Thick left & right rear sight ears rising flush to sightLineY
    for (let ix = rx - 1; ix <= rx + 1; ix++) {
      for (let iy = rTop + 1; iy <= sightLineY; iy++) {
        for (const iz of [-3, -2, 2, 3]) {
          vol.set(ix, iy, iz, packColor(kCol, false, 10));
        }
      }
      // Low bridge floor inside U-notch so notch stays completely open up to sightLineY
      const floorTop = Math.min(rTop + 1, sightLineY - 2);
      for (let iy = rTop + 1; iy <= floorTop; iy++) {
        vol.set(ix, iy, -1, packColor(kCol, false, 10));
        vol.set(ix, iy, 0, packColor(kCol, false, 10));
        vol.set(ix, iy, 1, packColor(kCol, false, 10));
      }
    }
    // Glowing tritium dots on the rear face facing the shooter, aligned directly with sightLineY
    const dotY0 = Math.max(rTop + 1, sightLineY - 1);
    const dotY1 = sightLineY;
    for (const dotY of [dotY0, dotY1]) {
      vol.set(rx - 1, dotY, -2, packColor(rearDotCol, true, 11));
      vol.set(rx - 1, dotY, 2, packColor(rearDotCol, true, 11));
    }
  }

  // Build thick front iron sight (chunky 3-voxel-wide post rising to exact sightLineY + glowing fiber bead)
  if (drawFront) {
    // Thick clamp block around top of barrel/slide
    stampBase(fx, fTop, 1, isRifle ? 3 : 2, isRifle ? 3 : 2);
    // Chunky center aiming post (3 voxels wide x 3 voxels long) rising level to sightLineY
    for (let ix = fx - 1; ix <= fx + 1; ix++) {
      for (let iy = fTop + 1; iy <= sightLineY; iy++) {
        for (let iz = -1; iz <= 1; iz++) {
          vol.set(ix, iy, iz, packColor(kCol, false, 10));
        }
      }
    }
    // Protective thick side wings on rifles
    if (isRifle) {
      for (let ix = fx - 1; ix <= fx + 1; ix++) {
        for (let iy = fTop + 1; iy <= sightLineY + 1; iy++) {
          vol.set(ix, iy, -3, packColor(dCol, false, 10));
          vol.set(ix, iy, 3, packColor(dCol, false, 10));
        }
      }
    }
    // High-visibility glowing front bead centered dead-on sightLineY
    const beadY = sightLineY;
    for (let iz = -1; iz <= 1; iz++) {
      vol.set(fx - 1, beadY, iz, packColor(frontDotCol, true, 11));
      vol.set(fx - 1, beadY - 1, 0, packColor(frontDotCol, true, 11));
      vol.set(fx, beadY, 0, packColor(frontDotCol, true, 11));
    }
  }
}

const FACE_DIRS: {
  axis: 0 | 1 | 2;
  sign: 1 | -1;
  n: Vec3;
  // uAxis, vAxis along face plane
  u: [number, number, number];
  v: [number, number, number];
}[] = [
  { axis: 0, sign: 1, n: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { axis: 0, sign: -1, n: [-1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { axis: 1, sign: 1, n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { axis: 1, sign: -1, n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { axis: 2, sign: 1, n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { axis: 2, sign: -1, n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];

function emitQuadAO(
  out: number[],
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  n: Vec3,
  c: Vec3,
  em: number,
  ao0: number,
  ao1: number,
  ao2: number,
  ao3: number
): void {
  const pushV = (p: Vec3, ao: number) => {
    const f = em > 0 ? 1 : ao;
    out.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0] * f, c[1] * f, c[2] * f, em);
  };
  // Flip quad split diagonal to prevent anisotropy artifacts in voxel AO
  if (ao0 + ao2 > ao1 + ao3) {
    pushV(p0, ao0);
    pushV(p1, ao1);
    pushV(p2, ao2);
    pushV(p0, ao0);
    pushV(p2, ao2);
    pushV(p3, ao3);
  } else {
    pushV(p1, ao1);
    pushV(p2, ao2);
    pushV(p3, ao3);
    pushV(p1, ao1);
    pushV(p3, ao3);
    pushV(p0, ao0);
  }
}

function vertexAO(side1: number, side2: number, corner: number): number {
  const s1 = side1 ? 1 : 0;
  const s2 = side2 ? 1 : 0;
  const c = corner ? 1 : 0;
  const occ = s1 && s2 ? 3 : s1 + s2 + c;
  // Crisp Blockbench voxel crevice shading
  return occ === 0 ? 1.0 : occ === 1 ? 0.91 : occ === 2 ? 0.82 : 0.72;
}

function meshVoxelVolume(vol: VoxelVolume): number[] {
  const out: number[] = [];
  const xEnd = vol.minX + vol.nx;
  const yEnd = vol.minY + vol.ny;
  const zEnd = vol.minZ + vol.nz;

  for (let iz = vol.minZ; iz < zEnd; iz++) {
    for (let iy = vol.minY; iy < yEnd; iy++) {
      for (let ix = vol.minX; ix < xEnd; ix++) {
        const val = vol.get(ix, iy, iz);
        if (!val) continue;
        const c: Vec3 = [unpackR(val), unpackG(val), unpackB(val)];
        const em = unpackEm(val);
        const cx = ix * VX;
        const cy = iy * VX;
        const cz = iz * VX;
        const h = VX * 0.5;

        for (const fd of FACE_DIRS) {
          const nx = ix + (fd.axis === 0 ? fd.sign : 0);
          const ny = iy + (fd.axis === 1 ? fd.sign : 0);
          const nz = iz + (fd.axis === 2 ? fd.sign : 0);
          if (vol.get(nx, ny, nz)) continue;

          // Compute 4 corner AO values in neighbor slice (nx, ny, nz)
          const u = fd.u;
          const v = fd.v;
          const sU1 = vol.get(nx + u[0], ny + u[1], nz + u[2]);
          const sU0 = vol.get(nx - u[0], ny - u[1], nz - u[2]);
          const sV1 = vol.get(nx + v[0], ny + v[1], nz + v[2]);
          const sV0 = vol.get(nx - v[0], ny - v[1], nz - v[2]);
          const c00 = vol.get(nx - u[0] - v[0], ny - u[1] - v[1], nz - u[2] - v[2]);
          const c10 = vol.get(nx + u[0] - v[0], ny + u[1] - v[1], nz + u[2] - v[2]);
          const c11 = vol.get(nx + u[0] + v[0], ny + u[1] + v[1], nz + u[2] + v[2]);
          const c01 = vol.get(nx - u[0] + v[0], ny - u[1] + v[1], nz - u[2] + v[2]);

          const ao0 = vertexAO(sU0, sV0, c00);
          const ao1 = vertexAO(sU1, sV0, c10);
          const ao2 = vertexAO(sU1, sV1, c11);
          const ao3 = vertexAO(sU0, sV1, c01);

          const fx = cx + (fd.axis === 0 ? fd.sign * h : 0);
          const fy = cy + (fd.axis === 1 ? fd.sign * h : 0);
          const fz = cz + (fd.axis === 2 ? fd.sign * h : 0);
          const p0: Vec3 = [fx - (u[0] + v[0]) * h, fy - (u[1] + v[1]) * h, fz - (u[2] + v[2]) * h];
          const p1: Vec3 = [fx + (u[0] - v[0]) * h, fy + (u[1] - v[1]) * h, fz + (u[2] - v[2]) * h];
          const p2: Vec3 = [fx + (u[0] + v[0]) * h, fy + (u[1] + v[1]) * h, fz + (u[2] + v[2]) * h];
          const p3: Vec3 = [fx + (-u[0] + v[0]) * h, fy + (-u[1] + v[1]) * h, fz + (-u[2] + v[2]) * h];

          emitQuadAO(out, p0, p1, p2, p3, fd.n, c, em, ao0, ao1, ao2, ao3);
        }
      }
    }
  }
  return out;
}

export function buildVoxelSubMesh(
  parts: { part: GunPart; idx: number }[],
  spec: VoxelGunSpec,
  origin: Vec3 = [0, 0, 0]
): number[] {
  if (parts.length === 0) return [];
  let minX = 1e9;
  let maxX = -1e9;
  let minY = 1e9;
  let maxY = -1e9;
  let minZ = 1e9;
  let maxZ = -1e9;

  for (const item of parts) {
    const q = item.part[1];
    const zc = spec.dual ? (item.idx < spec.halfIdx ? -5.8 : 5.8) : 0;
    const dep = DEP_BASE[item.part[0]] ?? 5.5;
    minZ = Math.min(minZ, zc - dep * 0.65 - origin[2] - 4);
    maxZ = Math.max(maxZ, zc + dep * 0.65 - origin[2] + 4);
    for (let k = 0; k < q.length; k += 2) {
      const px = q[k] - origin[0];
      const py = -q[k + 1] - origin[1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }

  const vol = new VoxelVolume(
    Math.floor((minX - 6) / VX),
    Math.ceil((maxX + 6) / VX),
    Math.floor((minY - 6) / VX),
    Math.ceil((maxY + 9) / VX),
    Math.floor((minZ - 3) / VX),
    Math.ceil((maxZ + 3) / VX)
  );

  for (const item of parts) {
    rasterizePartIntoVolume(vol, item.part, item.idx, spec, origin);
  }
  addTacticalBodyDetails(vol, spec);
  addThickIronSights(vol, spec);
  return meshVoxelVolume(vol);
}

export function buildVoxelCylinderMesh(
  x0: number,
  x1: number,
  yc: number,
  zc: number,
  r: number,
  c: Vec3,
  key = 'd',
  flutedRevolver = false
): number[] {
  const vx = VX;
  const pad = r + 2;
  const vol = new VoxelVolume(
    Math.floor((Math.min(x0, x1) - 1) / vx),
    Math.ceil((Math.max(x0, x1) + 1) / vx),
    Math.floor((yc - pad) / vx),
    Math.ceil((yc + pad) / vx),
    Math.floor((zc - pad) / vx),
    Math.ceil((zc + pad) / vx)
  );
  const ix0 = Math.floor(Math.min(x0, x1) / vx);
  const ix1 = Math.ceil(Math.max(x0, x1) / vx);
  const cy = Math.round(yc / vx);
  const cz = Math.round(zc / vx);
  const ir = Math.ceil(r / vx) + 1;
  for (let ix = ix0; ix <= ix1; ix++) {
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dz = -ir; dz <= ir; dz++) {
        const wy = (cy + dy) * vx - yc;
        const wz = (cz + dz) * vx - zc;
        const dist = Math.hypot(wy, wz);
        if (dist <= r + vx * 0.16) {
          if (flutedRevolver && ix > ix0 && ix < ix1 && dist >= r * 0.72) {
            const ang = Math.atan2(wz, wy);
            const chamberMod = Math.abs(Math.sin(ang * 3));
            if (chamberMod < 0.34) continue;
          }
          const col = shadeVoxelColor(c, key, ix, cy + dy, cz + dz);
          vol.set(ix, cy + dy, cz + dz, packColor(col, false, 2));
        }
      }
    }
  }
  return meshVoxelVolume(vol);
}

export function buildVoxelBoxSpan(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  c: Vec3,
  key = 'd',
  em = false
): number[] {
  const vol = new VoxelVolume(
    Math.floor(x0 / VX),
    Math.ceil(x1 / VX),
    Math.floor(y0 / VX),
    Math.ceil(y1 / VX),
    Math.floor(z0 / VX),
    Math.ceil(z1 / VX)
  );
  for (let iz = vol.minZ; iz < vol.minZ + vol.nz; iz++) {
    for (let iy = vol.minY; iy < vol.minY + vol.ny; iy++) {
      for (let ix = vol.minX; ix < vol.minX + vol.nx; ix++) {
        const col = shadeVoxelColor(c, key, ix, iy, iz);
        vol.set(ix, iy, iz, packColor(col, em, 4));
      }
    }
  }
  return meshVoxelVolume(vol);
}
