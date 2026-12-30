import { AU, SK, ST } from './data';
import {
  BASE_GUN_COUNT,
  drawGunDef,
  G,
  getBreakHinge,
  getGunHandPose,
  getGunMagWell,
  getMagDirection,
  getReloadMagPose,
  getReloadMode,
  isBreakBarrelPart,
  isRevCylPart,
  isSlidePart,
} from './guns';
import { BALISONG_OBJ_HALF_PIN_Y, buildBalisongObjMeshes } from './balisongMesh';
import {
  BALISONG_PIVOT_X,
  BalisongPose,
  computeBalisongPose,
  getMeleeById,
} from './melee';
import { getGrenadeById } from './grenades';
import {
  getMapFloorHeight,
  getStageStructures,
  MAX_VIEW_DISTANCE,
  WORLD_H,
  WORLD_W,
} from './mapStructures';
import { buildRealisticMapMesh, buildSkyDomeMesh, getWeatherAtmosphere } from './mapWorld3d';
import {
  getGunGradeKey,
  sampleFgWaveRgb,
  WeaponGrade,
} from './progression';
import {
  AllyBulletFx,
  BulletEntity,
  DebrisFx,
  EnemyBulletEntity,
  EnemyEntity,
  ExplosionFx,
  GrenadeAimPreview,
  GunDef,
  GunPart,
  OrbEntity,
  PlayerState,
  RoomPeerInfo,
  ShellFx,
  SmokeFx,
  SpectateCamState,
  StuckBulletEntity,
  WeaponAnimState,
  WeatherMode,
} from './types';
import { buildVoxelSubMesh, computeIronSightLocal, VoxelGunSpec } from './voxelGun';
import {
  getEquippedSkinFromMap,
  getGunSkinKey,
  getMeleeSkinKey,
  resolveWeaponColorVec3,
  WeaponSkinId,
} from './weaponSkins';

export { WORLD_W, WORLD_H };

const VSH =
  'attribute vec3 p;attribute vec3 n;attribute vec4 c;uniform mat4 M;uniform vec3 eye;uniform vec3 uSunDir;uniform vec3 uSunCol;uniform vec2 uLight;varying vec3 vc;varying float vd;void main(){vec3 N=normalize(n);float l=max(dot(N,normalize(uSunDir)),0.);vec3 lit=vec3(uLight.x)+(uLight.y*l)*uSunCol+vec3(0.08*max(N.y,0.));vc=mix(c.rgb*lit,c.rgb,c.a);vd=length(p-eye);gl_Position=M*vec4(p,1.);}';
const FSH =
  'precision mediump float;varying vec3 vc;varying float vd;uniform vec3 fog;uniform vec4 uFogParams;uniform float uAlpha;void main(){vec3 col=vc;if(uFogParams.w>1.){float pt=clamp(1.-vd/uFogParams.w,0.,1.);col=mix(col,col*1.75+vec3(0.08,0.11,0.16),pt*pt*0.72);}float f=clamp((vd-uFogParams.x)/max(uFogParams.y,1.),0.,1.)*uFogParams.z;gl_FragColor=vec4(mix(col,fog,f),uAlpha);}';

const SHC: [number, number, number] = [0.02, 0.03, 0.05];
const WH: [number, number, number] = [1, 1, 1];
const BLK: [number, number, number] = [0.05, 0.05, 0.07];
const DIMC: [number, number, number] = [0.22, 0.23, 0.28];
const ORB3: [number, number, number] = [0.3, 0.85, 1];

type Vec3 = [number, number, number];

interface MeshBuilder {
  a: number[];
  v: (p: Vec3, n: Vec3, c: Vec3, e?: number) => void;
  tri: (p: Vec3, q: Vec3, r: Vec3, n: Vec3, c: Vec3, e?: number) => void;
  quad: (p: Vec3, q: Vec3, r: Vec3, s: Vec3, n: Vec3, c: Vec3, e?: number) => void;
}

function MBd(): MeshBuilder {
  const a: number[] = [];
  const v = (p: Vec3, n: Vec3, c: Vec3, e = 0) =>
    a.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], e);
  const tri = (p: Vec3, q: Vec3, r: Vec3, n: Vec3, c: Vec3, e = 0) => {
    v(p, n, c, e);
    v(q, n, c, e);
    v(r, n, c, e);
  };
  const quad = (p: Vec3, q: Vec3, r: Vec3, s: Vec3, n: Vec3, c: Vec3, e = 0) => {
    tri(p, q, r, n, c, e);
    tri(p, r, s, n, c, e);
  };
  return { a, v, tri, quad };
}

function boxExt(
  m: MeshBuilder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  c: Vec3,
  e = 0
): void {
  const P = (a: number, b: number, d: number): Vec3 => [a ? x1 : x0, b ? y1 : y0, d ? z1 : z0];
  m.quad(P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1), [1, 0, 0], c, e);
  m.quad(P(0, 0, 1), P(0, 1, 1), P(0, 1, 0), P(0, 0, 0), [-1, 0, 0], c, e);
  m.quad(P(0, 1, 0), P(0, 1, 1), P(1, 1, 1), P(1, 1, 0), [0, 1, 0], c, e);
  m.quad(P(0, 0, 1), P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), [0, -1, 0], c, e);
  m.quad(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1), [0, 0, 1], c, e);
  m.quad(P(1, 0, 0), P(0, 0, 0), P(0, 1, 0), P(1, 1, 0), [0, 0, -1], c, e);
}

const boxM = (c: Vec3, e = 0): number[] => {
  const m = MBd();
  boxExt(m, -0.5, -0.5, -0.5, 0.5, 0.5, 0.5, c, e);
  return m.a;
};

function sphM(sg: number, rg: number, c: Vec3, e = 0): number[] {
  const m = MBd();
  for (let j = 0; j < rg; j++) {
    const t0 = (j / rg) * Math.PI;
    const t1 = ((j + 1) / rg) * Math.PI;
    for (let i = 0; i < sg; i++) {
      const p0 = (i / sg) * 6.2832;
      const p1 = ((i + 1) / sg) * 6.2832;
      const P = (t: number, p: number): Vec3 => [
        Math.sin(t) * Math.cos(p),
        Math.cos(t),
        Math.sin(t) * Math.sin(p),
      ];
      const A = P(t0, p0);
      const B = P(t0, p1);
      const C = P(t1, p1);
      const D = P(t1, p0);
      m.v(A, A, c, e);
      m.v(B, B, c, e);
      m.v(C, C, c, e);
      m.v(A, A, c, e);
      m.v(C, C, c, e);
      m.v(D, D, c, e);
    }
  }
  return m.a;
}

function coneM(sg: number, c: Vec3, e = 0): number[] {
  const m = MBd();
  for (let i = 0; i < sg; i++) {
    const a0 = (i / sg) * 6.2832;
    const a1 = ((i + 1) / sg) * 6.2832;
    const am = (a0 + a1) / 2;
    const n: Vec3 = [Math.cos(am) * 0.707, 0.707, Math.sin(am) * 0.707];
    m.tri([Math.cos(a0), 0, Math.sin(a0)], [Math.cos(a1), 0, Math.sin(a1)], [0, 1, 0], n, c, e);
    m.tri([0, 0, 0], [Math.cos(a1), 0, Math.sin(a1)], [Math.cos(a0), 0, Math.sin(a0)], [0, -1, 0], c, e);
  }
  return m.a;
}

function cylM(sg: number, c: Vec3, e = 0): number[] {
  const m = MBd();
  for (let i = 0; i < sg; i++) {
    const a0 = (i / sg) * 6.2832;
    const a1 = ((i + 1) / sg) * 6.2832;
    const am = (a0 + a1) / 2;
    const n: Vec3 = [Math.cos(am), 0, Math.sin(am)];
    const x0 = Math.cos(a0);
    const z0 = Math.sin(a0);
    const x1 = Math.cos(a1);
    const z1 = Math.sin(a1);
    m.quad([x0, 0, z0], [x1, 0, z1], [x1, 1, z1], [x0, 1, z0], n, c, e);
    m.tri([0, 1, 0], [x0, 1, z0], [x1, 1, z1], [0, 1, 0], c, e);
    m.tri([0, 0, 0], [x1, 0, z1], [x0, 0, z0], [0, -1, 0], c, e);
  }
  return m.a;
}

function ringM(sg: number, c: Vec3, e = 0): number[] {
  const m = MBd();
  const n: Vec3 = [0, 1, 0];
  for (let i = 0; i < sg; i++) {
    const a0 = (i / sg) * 6.2832;
    const a1 = ((i + 1) / sg) * 6.2832;
    const x0 = Math.cos(a0);
    const z0 = Math.sin(a0);
    const x1 = Math.cos(a1);
    const z1 = Math.sin(a1);
    m.quad([x0 * 0.8, 0, z0 * 0.8], [x0, 0, z0], [x1, 0, z1], [x1 * 0.8, 0, z1 * 0.8], n, c, e);
  }
  return m.a;
}

function discM(sg: number, c: Vec3, e = 0): number[] {
  const m = MBd();
  const n: Vec3 = [0, 1, 0];
  for (let i = 0; i < sg; i++) {
    const a0 = (i / sg) * 6.2832;
    const a1 = ((i + 1) / sg) * 6.2832;
    m.tri([0, 0, 0], [Math.cos(a0), 0, Math.sin(a0)], [Math.cos(a1), 0, Math.sin(a1)], n, c, e);
  }
  return m.a;
}

function wedgeM(c: Vec3, e = 0): number[] {
  const m = MBd();
  const sg = 7;
  for (let i = 0; i < sg; i++) {
    const a0 = (i / sg) * 6.2832;
    const a1 = ((i + 1) / sg) * 6.2832;
    const am = (a0 + a1) / 2;
    const n: Vec3 = [0.45, Math.cos(am) * 0.9, Math.sin(am) * 0.9];
    m.tri([0, Math.cos(a0) * 0.9, Math.sin(a0) * 0.9], [0, Math.cos(a1) * 0.9, Math.sin(a1) * 0.9], [2, 0, 0], n, c, e);
    m.tri([0, 0, 0], [0, Math.cos(a1) * 0.9, Math.sin(a1) * 0.9], [0, Math.cos(a0) * 0.9, Math.sin(a0) * 0.9], [-1, 0, 0], c, e);
  }
  return m.a;
}

function spkM(c: Vec3, e = 0): number[] {
  const a = sphM(6, 4, c, e).map((v, i) => (i % 10 < 3 ? v * 0.8 : v));
  const m = MBd();
  const D: Vec3[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0.58, 0.58, 0.58],
    [-0.58, 0.58, 0.58],
    [0.58, 0.58, -0.58],
    [-0.58, 0.58, -0.58],
    [0.58, -0.58, 0.58],
    [-0.58, -0.58, 0.58],
  ];
  for (const d of D) {
    const u: Vec3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ax: Vec3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const l = Math.hypot(...ax);
    ax = [ax[0] / l, ax[1] / l, ax[2] / l];
    const bx: Vec3 = [d[1] * ax[2] - d[2] * ax[1], d[2] * ax[0] - d[0] * ax[2], d[0] * ax[1] - d[1] * ax[0]];
    const base: Vec3 = [d[0] * 0.74, d[1] * 0.74, d[2] * 0.74];
    const tip: Vec3 = [d[0] * 1.38, d[1] * 1.38, d[2] * 1.38];
    for (let i = 0; i < 5; i++) {
      const a0 = (i / 5) * 6.2832;
      const a1 = ((i + 1) / 5) * 6.2832;
      const P = (q: number): Vec3 => [
        base[0] + (ax[0] * Math.cos(q) + bx[0] * Math.sin(q)) * 0.22,
        base[1] + (ax[1] * Math.cos(q) + bx[1] * Math.sin(q)) * 0.22,
        base[2] + (ax[2] * Math.cos(q) + bx[2] * Math.sin(q)) * 0.22,
      ];
      m.tri(P(a0), P(a1), tip, d, c, e);
    }
  }
  return a.concat(m.a);
}

function earclip(P: [number, number][]): { T: [number, number, number][]; ord: number[] } {
  const n = P.length;
  const idx = [...Array(n).keys()];
  let ar = 0;
  for (let i = 0; i < n; i++) {
    const a = P[i];
    const b = P[(i + 1) % n];
    ar += a[0] * b[1] - b[0] * a[1];
  }
  if (ar < 0) idx.reverse();
  const ord = idx.slice();
  const T: [number, number, number][] = [];
  const cr = (a: [number, number], b: [number, number], c: [number, number]) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const ins = (p: [number, number], a: [number, number], b: [number, number], c: [number, number]) =>
    cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0;
  let g = 0;
  while (idx.length > 3 && g++ < 400) {
    let ok = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i + idx.length - 1) % idx.length];
      const i1 = idx[i];
      const i2 = idx[(i + 1) % idx.length];
      const a = P[i0];
      const b = P[i1];
      const c = P[i2];
      if (cr(a, b, c) <= 1e-9) continue;
      let bad = false;
      for (const k of idx) {
        if (k === i0 || k === i1 || k === i2) continue;
        if (ins(P[k], a, b, c)) {
          bad = true;
          break;
        }
      }
      if (bad) continue;
      T.push([i0, i1, i2]);
      idx.splice(i, 1);
      ok = true;
      break;
    }
    if (!ok) break;
  }
  if (idx.length === 3) T.push([idx[0], idx[1], idx[2]]);
  return { T, ord };
}

function extM(pts: [number, number][], z0: number, z1: number, c: Vec3, e = 0): number[] {
  const m = MBd();
  const { T, ord } = earclip(pts);
  const cTop: Vec3 = [Math.min(1, c[0] * 1.07), Math.min(1, c[1] * 1.07), Math.min(1, c[2] * 1.07)];
  const cBot: Vec3 = [c[0] * 0.86, c[1] * 0.86, c[2] * 0.86];
  for (const t of T) {
    const A = pts[t[0]];
    const B = pts[t[1]];
    const C = pts[t[2]];
    m.tri([A[0], A[1], z1], [B[0], B[1], z1], [C[0], C[1], z1], [0, 0, 1], c, e);
    m.tri([A[0], A[1], z0], [C[0], C[1], z0], [B[0], B[1], z0], [0, 0, -1], c, e);
  }
  for (let i = 0; i < ord.length; i++) {
    const A = pts[ord[i]];
    const B = pts[ord[(i + 1) % ord.length]];
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const l = Math.hypot(dx, dy) || 1;
    const n: Vec3 = [dy / l, -dx / l, 0];
    const sideCol = n[1] > 0.35 ? cTop : n[1] < -0.35 ? cBot : c;
    m.quad([A[0], A[1], z0], [B[0], B[1], z0], [B[0], B[1], z1], [A[0], A[1], z1], n, sideCol, e);
  }
  return m.a;
}

function cylXM(
  x0: number,
  x1: number,
  yc: number,
  r: number,
  sg: number,
  c: Vec3,
  e: number,
  zc: number
): number[] {
  const m = MBd();
  const safeR = Math.max(0.35, r);
  for (let i = 0; i < sg; i++) {
    const a0 = (i / sg) * 6.2832;
    const a1 = ((i + 1) / sg) * 6.2832;
    const am = (a0 + a1) / 2;
    const n: Vec3 = [0, Math.cos(am), Math.sin(am)];
    const P = (x: number, a: number): Vec3 => [x, yc + Math.cos(a) * safeR, zc + Math.sin(a) * safeR];
    m.quad(P(x0, a0), P(x1, a0), P(x1, a1), P(x0, a1), n, c, e);
    m.tri([x1, yc, zc], P(x1, a0), P(x1, a1), [1, 0, 0], c, e);
    m.tri([x0, yc, zc], P(x0, a1), P(x0, a0), [-1, 0, 0], c, e);
  }
  return m.a;
}

function cylSeg3D(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  r: number,
  sg: number,
  c: Vec3,
  e = 0
): number[] {
  const m = MBd();
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;
  const up: Vec3 = Math.abs(uy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let ax: Vec3 = [uy * up[2] - uz * up[1], uz * up[0] - ux * up[2], ux * up[1] - uy * up[0]];
  const al = Math.hypot(ax[0], ax[1], ax[2]) || 1;
  ax = [ax[0] / al, ax[1] / al, ax[2] / al];
  const bx: Vec3 = [uy * ax[2] - uz * ax[1], uz * ax[0] - ux * ax[2], ux * ax[1] - uy * ax[0]];
  const P = (bx0: number, by0: number, bz0: number, a: number): Vec3 => {
    const ca = Math.cos(a) * r;
    const sa = Math.sin(a) * r;
    return [bx0 + ax[0] * ca + bx[0] * sa, by0 + ax[1] * ca + bx[1] * sa, bz0 + ax[2] * ca + bx[2] * sa];
  };
  for (let i = 0; i < sg; i++) {
    const a0 = (i / sg) * 6.2832;
    const a1 = ((i + 1) / sg) * 6.2832;
    const am = (a0 + a1) * 0.5;
    const cm = Math.cos(am);
    const sm = Math.sin(am);
    const n: Vec3 = [ax[0] * cm + bx[0] * sm, ax[1] * cm + bx[1] * sm, ax[2] * cm + bx[2] * sm];
    m.quad(P(x0, y0, z0, a0), P(x1, y1, z1, a0), P(x1, y1, z1, a1), P(x0, y0, z0, a1), n, c, e);
    m.tri([x1, y1, z1], P(x1, y1, z1, a0), P(x1, y1, z1, a1), [ux, uy, uz], c, e);
    m.tri([x0, y0, z0], P(x0, y0, z0, a1), P(x0, y0, z0, a0), [-ux, -uy, -uz], c, e);
  }
  return m.a;
}

function coneXM(
  x0: number,
  x1: number,
  y0: number,
  r0: number,
  y1: number,
  r1: number,
  sg: number,
  c: Vec3,
  e: number,
  zc: number
): number[] {
  const m = MBd();
  const sr0 = Math.max(0.05, r0);
  const sr1 = Math.max(0.05, r1);
  const dx = x1 - x0 || 1;
  const dr = sr0 - sr1;
  const nl = Math.hypot(dr, dx) || 1;
  const nx = dr / nl;
  const nr = Math.abs(dx) / nl;
  for (let i = 0; i < sg; i++) {
    const a0 = (i / sg) * 6.2832;
    const a1 = ((i + 1) / sg) * 6.2832;
    const am = (a0 + a1) / 2;
    const n: Vec3 = [nx, Math.cos(am) * nr, Math.sin(am) * nr];
    const P0 = (a: number): Vec3 => [x0, y0 + Math.cos(a) * sr0, zc + Math.sin(a) * sr0];
    const P1 = (a: number): Vec3 => [x1, y1 + Math.cos(a) * sr1, zc + Math.sin(a) * sr1];
    m.quad(P0(a0), P1(a0), P1(a1), P0(a1), n, c, e);
    m.tri([x1, y1, zc], P1(a0), P1(a1), [1, 0, 0], c, e);
    m.tri([x0, y0, zc], P0(a1), P0(a0), [-1, 0, 0], c, e);
  }
  return m.a;
}

function starM(c: Vec3, e = 0): number[] {
  const pts: [number, number][] = [];
  for (let j = 0; j < 10; j++) {
    const q = (j / 10) * 6.2832;
    const k = j % 2 ? 0.5 : 1.1;
    pts.push([Math.cos(q) * k, Math.sin(q) * k]);
  }
  const a = extM(pts, -0.4, 0.4, c, e);
  for (let i = 0; i < a.length; i += 10) {
    let y = a[i + 1];
    a[i + 1] = a[i + 2];
    a[i + 2] = y;
    y = a[i + 4];
    a[i + 4] = a[i + 5];
    a[i + 5] = y;
  }
  return a;
}

const F32 = (a: number[]): Float32Array => new Float32Array(a);

function persp(f: number, a: number, n: number, fa: number): Float32Array {
  const t = 1 / Math.tan(f / 2);
  return F32([
    t / a, 0, 0, 0,
    0, t, 0, 0,
    0, 0, (fa + n) / (n - fa), -1,
    0, 0, (2 * fa * n) / (n - fa), 0,
  ]);
}

function look(ex: number, ey: number, ez: number, cx: number, cy: number, cz: number): Float32Array {
  let zx = ex - cx;
  let zy = ey - cy;
  let zz = ez - cz;
  const zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl;
  zy /= zl;
  zz /= zl;
  let xx = zz;
  let xz = -zx;
  const xl = Math.hypot(xx, xz) || 1;
  xx /= xl;
  xz /= xl;
  const yx = zy * xz;
  const yy = zz * xx - zx * xz;
  const yz = -zy * xx;
  return F32([
    xx, yx, zx, 0,
    0, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * ex + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1,
  ]);
}

function rollView(roll: number, view: Float32Array): Float32Array {
  if (!roll) return view;
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  return mm(
    F32([
      c, s, 0, 0,
      -s, c, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ]),
    view
  );
}

function mm(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
      o[i * 4 + j] = s;
    }
  }
  return o;
}

function pj(m: Float32Array, x: number, y: number, z: number): [number, number, number] {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    w,
  ];
}

function col(s: string): Vec3 {
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
    ];
  }
  const m = (s.match(/[\d.]+/g) || ['0', '50', '50']).map(Number);
  const h = m[0] / 360;
  const sa = m[1] / 100;
  const l = m[2] / 100;
  const a = sa * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

const CC = new Map<string, Vec3>();
const colm = (s: string): Vec3 => {
  let c = CC.get(s);
  if (!c) {
    c = col(s);
    CC.set(s, c);
  }
  return c;
};

const lw3 = (x: number, z: number, yaw: number, lx: number, lz: number): [number, number] => {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x + lx * c + lz * s, z - lx * s + lz * c];
};

export interface Render3DContext {
  glc: HTMLCanvasElement;
  ok: boolean;
  active: boolean;
  vp: Float32Array | null;
  init: () => boolean;
  projectScreen: (x: number, y: number, h: number, w: number, hScreen: number) => { x: number; y: number } | null;
  drawWorld: (params: {
    ctx: CanvasRenderingContext2D;
    W: number;
    H: number;
    stg: number;
    fpsActive: boolean;
    P: PlayerState;
    EQ: { s: string; a: string };
    PZ: number;
    RC: number;
    adsAmt: number;
    sprintAmt: number;
    t: number;
    isMoving: boolean;
    E: EnemyEntity[];
    B: BulletEntity[];
    EB: EnemyBulletEntity[];
    O: OrbEntity[];
    F: ExplosionFx[];
    SH: ShellFx[];
    SM: SmokeFx[];
    SB?: StuckBulletEntity[];
    DB?: DebrisFx[];
    AQ: AllyBulletFx[];
    allies: RoomPeerInfo[];
    anim?: WeaponAnimState;
    gunGrades?: Record<string, WeaponGrade>;
    weaponSkins?: Record<string, string>;
    drawHUD: () => void;
    overlayHUD: (names: Record<string, string>) => void;
    names: Record<string, string>;
    effectScale?: number;
    grenadeAim?: GrenadeAimPreview | null;
    spectateCam?: SpectateCamState | null;
    weather?: WeatherMode;
  }) => void;
  showShowcase: (params: {
    ctx: CanvasRenderingContext2D;
    W: number;
    H: number;
    gi: number;
    rx: number;
    ry: number;
    rw: number;
    rh: number;
    T: number;
    mode: number;
    seenHas: boolean;
    eqSkin: string;
    eqAura: string;
    eqMelee?: string;
    eqGrenade?: string;
    gvr: number;
    grade?: WeaponGrade | null;
    gunSkin?: WeaponSkinId | null;
    meleeSkin?: WeaponSkinId | null;
  }) => boolean;
  invalidateCustomGuns: () => void;
  showCustomGunPreview: (params: {
    ctx: CanvasRenderingContext2D;
    W: number;
    H: number;
    gun: GunDef;
    yaw: number;
    pitch: number;
    grade?: WeaponGrade | null;
    skinId?: WeaponSkinId | null;
    time?: number;
    maxDpr?: number;
  }) => boolean;
  dispose: () => void;
  getViewmodelMuzzleWorld: (params: {
    P: PlayerState;
    PZ: number;
    RC: number;
    adsAmt: number;
    sprintAmt: number;
    W: number;
    H: number;
    t: number;
    isMoving: boolean;
    anim?: WeaponAnimState;
    barrelIdx?: number;
    shotCount?: number;
  }) => [number, number, number];
  getThirdPersonMuzzleWorld: (params: {
    px: number;
    py: number;
    pz: number;
    sc: number;
    ang: number;
    pitch?: number;
    gi: number;
    anim?: WeaponAnimState;
    barrelIdx?: number;
    shotCount?: number;
    t?: number;
  }) => [number, number, number];
}

interface GunMeshParts {
  body: Float32Array;
  slide: Float32Array | null;
  mag: Float32Array | null;
  magDir: 'down' | 'up';
  magIsSynthetic: boolean;
  magTopRound: Float32Array | null;
  bolt: Float32Array | null;
  handle: Float32Array | null;
  boltOrigin: Vec3;
  cyl: Float32Array | null;
  cylOrigin: Vec3;
  breakParts: Float32Array | null;
  breakOrigin: Vec3;
  revSpeedloader: Float32Array | null;
  brassShell: Float32Array | null;
  gatling: Float32Array | null;
  gatlingY: number;
}

export function createRenderer3D(maxVerts = 750000): Render3DContext {
  const glc = document.createElement('canvas');
  let GL: WebGLRenderingContext | null = null;
  let GP: WebGLProgram | null = null;
  let GB: WebGLBuffer | null = null;
  const GU: Record<string, WebGLUniformLocation | null> = {};
  const V = new Float32Array(10 * maxVerts);
  let VN = 0;
  const U: Record<string, Float32Array> = {};
  const GM: Record<string, GunMeshParts> = {};
  const MM: Record<string, Float32Array> = {};
  const HM: Record<string, Float32Array> = {};
  const PM: Record<string, Float32Array> = {};
  let previewMeshCache: { key: string; parts: GunMeshParts } | null = null;
  let GRM: { k: string; m: Float32Array } | null = null;
  let SKYM: { k: string; m: Float32Array } | null = null;
  let envSunDir: Vec3 = [-0.45, 1, 0.55];
  let envSunCol: Vec3 = [1, 1, 1];
  let envLight: [number, number] = [0.46, 0.6];
  let envFogParams: [number, number, number, number] = [99999, 1000, 0, 0];
  let LIFT = 0;
  let ES = 1;
  let curStg = 1;
  let inShowcase = false;
  let camX = WORLD_W / 2;
  let camZ = WORLD_H / 2;
  let fgWaveActive = false;
  let fgFrameTime = 0;
  const moveTrack = new Map<string, { x: number; z: number; phase: number; amp: number }>();

  const state: Render3DContext = {
    glc,
    ok: false,
    active: false,
    vp: null,
    init,
    projectScreen,
    drawWorld,
    showShowcase,
    invalidateCustomGuns,
    showCustomGunPreview,
    dispose,
    getViewmodelMuzzleWorld,
    getThirdPersonMuzzleWorld,
  };

  function buildU(): void {
    U.sph = F32(sphM(8, 6, WH, 0));
    U.sphL = F32(sphM(6, 4, WH, 0));
    U.sphH = F32(sphM(14, 10, WH, 0));
    U.box = F32(boxM(WH, 0));
    U.cone = F32(coneM(8, WH, 0));
    U.cyl = F32(cylM(10, WH, 0));
    U.hex = F32(cylM(6, WH, 0));
    U.ring = F32(ringM(28, WH, 0));
    U.disc = F32(discM(18, WH, 0));
    U.wedge = F32(wedgeM(WH, 0));
    U.spk = F32(spkM(WH, 0));
    U.star = F32(starM(WH, 0));
    U.sphE = F32(sphM(6, 4, WH, 1));
    U.waveSph = F32(sphM(20, 14, WH, 1));
    U.discE = F32(discM(22, WH, 1));
    U.ringE = F32(ringM(32, WH, 1));
    U.coneE = F32(coneM(6, WH, 1));
    U.boxE = F32(boxM(WH, 1));
    U.bolt = F32(coneXM(-0.6, 0.7, 0, 0.38, 0, 0.06, 8, WH, 1, 0));
    U.capsule = F32(cylXM(-0.5, 0.5, 0, 0.4, 8, WH, 1, 0));
    U.warhead = F32(coneXM(-0.15, 0.65, 0, 0.48, 0, 0.06, 8, WH, 0, 0));
    U.canister = F32(cylXM(-0.5, 0.5, 0, 0.48, 8, WH, 0, 0));

    // Detailed RPG-7 rocket projectile mesh (tail pipe, nozzle, 4 stabilizer fins, bulbous shaped-charge warhead, fuse tip)
    {
      const rm = MBd();
      const olive: Vec3 = [0.33, 0.41, 0.25];
      const darkOlive: Vec3 = [0.24, 0.31, 0.19];
      const steel: Vec3 = [0.26, 0.28, 0.32];
      const copperBand: Vec3 = [0.76, 0.58, 0.26];
      const fuseRed: Vec3 = [0.88, 0.22, 0.16];
      const pushMesh = (arr: number[]) => {
        for (let k = 0; k < arr.length; k++) rm.a.push(arr[k]);
      };
      pushMesh(coneXM(-13.4, -11.4, 0, 1.85, 0, 1.25, 8, steel, 0, 0));
      pushMesh(cylXM(-11.4, 0.2, 0, 1.32, 8, steel, 0, 0));
      // 4 rear cross stabilizer fins
      boxExt(rm, -12.6, -3.7, -0.22, -7.8, 3.7, 0.22, darkOlive, 0);
      boxExt(rm, -12.6, -0.22, -3.7, -7.8, 0.22, 3.7, darkOlive, 0);
      // Collar + bulbous PG-7V warhead
      pushMesh(cylXM(0.2, 2.2, 0, 1.68, 8, copperBand, 0, 0));
      pushMesh(coneXM(2.1, 5.6, 0, 1.72, 0, 4.15, 10, darkOlive, 0, 0));
      pushMesh(cylXM(5.6, 7.3, 0, 4.15, 10, olive, 0, 0));
      pushMesh(coneXM(7.3, 13.0, 0, 4.15, 0, 1.15, 10, olive, 0, 0));
      pushMesh(coneXM(13.0, 15.6, 0, 1.15, 0, 0.22, 8, fuseRed, 0.18, 0));
      U.rpgRocket = F32(rm.a);

      const fm = MBd();
      const pushFlame = (arr: number[]) => {
        for (let k = 0; k < arr.length; k++) fm.a.push(arr[k]);
      };
      pushFlame(coneXM(-13.2, -21.5, 0, 1.95, 0, 0.2, 8, [1, 0.56, 0.14], 1, 0));
      pushFlame(coneXM(-13.2, -17.8, 0, 1.2, 0, 0.15, 8, [1, 0.92, 0.58], 1, 0));
      U.rpgFlame = F32(fm.a);
    }

    // Preset custom projectile meshes (pointing toward +X, normalized around ~10–14 units span)
    {
      const push = (out: number[], a: number[]) => {
        for (let k = 0; k < a.length; k++) out.push(a[k]);
      };
      // Blade / crescent sword wave
      U.pBlade = F32(
        extM(
          [
            [-4, -1.6],
            [1.5, -1.2],
            [5.8, -0.35],
            [7.5, 0],
            [5.8, 0.35],
            [1.5, 1.2],
            [-4, 1.6],
            [-2.2, 0],
          ],
          -0.45,
          0.45,
          WH,
          0.75
        )
      );
      // 4-point spinning shuriken (flat on XZ plane so rx spins or yaw spins cleanly)
      {
        const sPts: [number, number][] = [];
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const rad = i % 2 === 0 ? 6.5 : 2.1;
          sPts.push([Math.cos(ang) * rad, Math.sin(ang) * rad]);
        }
        const sa: number[] = [];
        push(sa, extM(sPts, -0.75, 0.75, WH, 0.35));
        push(sa, cylXM(-1.4, 1.4, 0, 1.2, 8, [0.18, 0.2, 0.24], 0, 0));
        U.pShuriken = F32(sa);
      }
      // Arrow with shaft, broadhead tip, and tail fletching
      {
        const aa: number[] = [];
        push(aa, cylXM(-8.5, 4.2, 0, 0.55, 8, WH, 0.2, 0));
        push(aa, coneXM(4.0, 9.5, 0, 1.85, 0, 0.12, 6, WH, 0.45, 0));
        push(aa, extM([[-8.8, 0], [-5.4, 2.2], [-6.6, 0], [-5.4, -2.2]], -0.25, 0.25, WH, 0.25));
        U.pArrow = F32(aa);
      }
      // Spear / lance
      {
        const spa: number[] = [];
        push(spa, cylXM(-12, 5.5, 0, 0.65, 8, WH, 0.18, 0));
        push(spa, coneXM(5.0, 13.5, 0, 2.05, 0, 0.08, 4, WH, 0.55, 0));
        U.pSpear = F32(spa);
      }
      // 5-point star
      {
        const pts: [number, number][] = [];
        for (let i = 0; i < 10; i++) {
          const ang = (i * Math.PI) / 5 - Math.PI / 2;
          const rad = i % 2 === 0 ? 5.6 : 2.4;
          pts.push([Math.cos(ang) * rad, Math.sin(ang) * rad]);
        }
        U.pStar = F32(extM(pts, -1.0, 1.0, WH, 0.85));
      }
      // Chunky heart
      {
        const pts: [number, number][] = [
          [0, -4.6],
          [-2.6, -2.4],
          [-4.8, 0.4],
          [-4.2, 3.0],
          [-2.1, 4.1],
          [0, 2.3],
          [2.1, 4.1],
          [4.2, 3.0],
          [4.8, 0.4],
          [2.6, -2.4],
        ];
        U.pHeart = F32(extM(pts, -1.6, 1.6, WH, 0.8));
      }
      // Diamond / crystal octahedron
      {
        const da: number[] = [];
        push(da, coneXM(-6.5, 0, 0, 0.12, 0, 3.2, 4, WH, 0.65, 0));
        push(da, coneXM(0, 6.5, 0, 3.2, 0, 0.12, 4, WH, 0.85, 0));
        U.pDiamond = F32(da);
      }
      // Cross
      {
        const cm = MBd();
        boxExt(cm, -5.5, -1.2, -1.2, 5.5, 1.2, 1.2, WH, 0.72);
        boxExt(cm, -1.2, -5.2, -1.2, 1.2, 5.2, 1.2, WH, 0.72);
        boxExt(cm, -1.2, -1.2, -4.0, 1.2, 1.2, 4.0, WH, 0.72);
        U.pCross = F32(cm.a);
      }
      // Spike / icicle needle
      {
        const ka: number[] = [];
        push(ka, coneXM(-4.5, 0, 0, 0.6, 0, 1.9, 6, WH, 0.5, 0));
        push(ka, coneXM(0, 10.5, 0, 1.9, 0, 0.08, 6, WH, 0.85, 0));
        U.pSpike = F32(ka);
      }
    }
  }

  function mcDecorCuff(sleeve: Vec3, decor?: string): Vec3 {
    if (decor === 'ninja') return [0.84, 0.27, 0.27];
    if (decor === 'crown') return [1.0, 0.82, 0.28];
    if (decor === 'robot') return [0.3, 0.8, 0.95];
    if (decor === 'astro') return [0.16, 0.28, 0.56];
    if (decor === 'skull') return [0.14, 0.14, 0.16];
    if (decor === 'cat') return [0.94, 0.64, 0.37];
    return [sleeve[0] * 0.68, sleeve[1] * 0.68, sleeve[2] * 0.68];
  }

  function mcFistMesh(skin: Vec3, isLeft: boolean, decor?: string): Float32Array {
    const key = `fist:${skin[0].toFixed(2)},${skin[1].toFixed(2)},${skin[2].toFixed(2)}:${isLeft ? 1 : 0}:${decor || ''}`;
    if (HM[key]) return HM[key];
    const m = MBd();
    const skinShade: Vec3 = [skin[0] * 0.86, skin[1] * 0.84, skin[2] * 0.82];
    const fingerShade: Vec3 = [skin[0] * 0.78, skin[1] * 0.76, skin[2] * 0.74];
    // Chunky blocky Minecraft fist / palm centered at origin
    boxExt(m, -3.4, -2.65, -2.65, 3.2, 2.65, 2.65, skin, 0);
    // Blocky front finger / knuckle pixel ridge
    boxExt(m, 2.4, -2.35, -2.45, 3.6, 1.35, 2.45, fingerShade, 0);
    // Blocky thumb voxel on inner top side
    const tz0 = isLeft ? 0.65 : -2.95;
    const tz1 = isLeft ? 2.95 : -0.65;
    boxExt(m, -0.8, 1.15, tz0, 2.55, 3.65, tz1, skinShade, 0);
    if (decor === 'skull') {
      boxExt(m, -1.8, 2.5, -2.05, 2.2, 2.86, 2.05, [0.15, 0.15, 0.17], 0);
    }
    HM[key] = F32(m.a);
    return HM[key];
  }

  function mcSleeveMesh(sleeve: Vec3, decor?: string): Float32Array {
    const key = `sleeve:${sleeve[0].toFixed(2)},${sleeve[1].toFixed(2)},${sleeve[2].toFixed(2)}:${decor || ''}`;
    if (HM[key]) return HM[key];
    const m = MBd();
    const cuffTrim = mcDecorCuff(sleeve, decor);
    // Normalized forearm sleeve along x: 0 (shoulder) .. 1 (wrist socket)
    boxExt(m, 0.0, -2.75, -2.75, 0.84, 2.75, 2.75, sleeve, 0);
    // Wrist cuff trim
    boxExt(m, 0.84, -2.95, -2.95, 1.0, 2.95, 2.95, cuffTrim, decor === 'robot' ? 0.55 : 0);
    if (decor === 'ninja') {
      boxExt(m, 0.38, -2.88, -2.88, 0.56, 2.88, 2.88, [0.84, 0.27, 0.27], 0);
    } else if (decor === 'crown') {
      boxExt(m, 0.34, -2.9, -2.9, 0.46, 2.9, 2.9, [1.0, 0.82, 0.28], 0.25);
    } else if (decor === 'skull') {
      boxExt(m, 0.42, -2.85, -2.85, 0.54, 2.85, 2.85, [0.15, 0.15, 0.17], 0);
    } else if (decor === 'robot') {
      boxExt(m, 0.36, 2.45, -1.4, 0.68, 2.92, 1.4, [0.3, 0.8, 0.95], 0.7);
    }
    HM[key] = F32(m.a);
    return HM[key];
  }

  function buildRevolverCylM(len: number, r: number, c: Vec3): Float32Array {
    const m = MBd();
    const core = cylXM(-len * 0.5, len * 0.5, 0, Math.max(2.6, r * 0.88), 16, c, 0, 0);
    for (let i = 0; i < core.length; i++) m.a.push(core[i]);
    const darkRib: Vec3 = [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const ry = Math.cos(a) * r * 0.82;
      const rz = Math.sin(a) * r * 0.82;
      const flute = cylXM(-len * 0.42, len * 0.42, ry, Math.max(0.55, r * 0.16), 8, darkRib, 0, rz);
      for (let i = 0; i < flute.length; i++) m.a.push(flute[i]);
    }
    return F32(m.a);
  }

  function buildMeleePartListMesh(
    parts: GunPart[],
    accentColor: string,
    depthFor?: (key: string, minX: number, maxY: number, minY: number) => number,
    skinId?: WeaponSkinId | null
  ): Float32Array {
    const accCol = col(accentColor).map((v) => Math.min(1, v * 1.15 + 0.05)) as Vec3;
    const BASE_PAL: Record<string, Vec3> = {
      d: [0.21, 0.23, 0.27],
      k: [0.09, 0.1, 0.13],
      m: [0.56, 0.6, 0.65],
      s: [0.84, 0.88, 0.92],
      w: [0.87, 0.96, 1.0],
      r: [0.78, 0.25, 0.18],
      f: [0.54, 0.35, 0.2],
      b: [0.66, 0.31, 0.14],
      t: [0.71, 0.6, 0.45],
      o: [0.32, 0.37, 0.25],
      g: [0.82, 0.68, 0.31],
      p: [0.92, 0.91, 0.86],
      a: accCol,
    };
    const PAL: Record<string, Vec3> = {};
    for (const k of Object.keys(BASE_PAL)) {
      PAL[k] = resolveWeaponColorVec3(k, BASE_PAL[k], null, skinId);
    }
    const arr: number[] = [];
    for (const p of parts) {
      const key = p[0];
      const q = p[1];
      const shape = p[2] || 'poly';
      const c = PAL[key] || PAL.d;
      if (shape === 'cyl' && q.length === 8) {
        const x0 = Math.min(q[0], q[2]);
        const x1 = Math.max(q[0], q[2]);
        const y0 = Math.min(q[1], q[5]);
        const y1 = Math.max(q[1], q[5]);
        const cyl = cylXM(x0, x1, -(y0 + y1) * 0.5, (y1 - y0) * 0.5, 10, c, 0, 0);
        for (let k = 0; k < cyl.length; k++) arr.push(cyl[k]);
      } else {
        let minX = q[0];
        let maxY = q[1];
        let minY = q[1];
        const pts: [number, number][] = [];
        for (let k = 0; k < q.length; k += 2) {
          if (q[k] < minX) minX = q[k];
          if (q[k + 1] < minY) minY = q[k + 1];
          if (q[k + 1] > maxY) maxY = q[k + 1];
          pts.push([q[k], -q[k + 1]]);
        }
        const isGuard = maxY - minY >= 7.5;
        const isEdge = key === 's' && minX >= 12;
        const dep = depthFor
          ? depthFor(key, minX, maxY, minY)
          : isGuard
          ? 4.4
          : isEdge
          ? 1.1
          : key === 'd' || key === 'm'
          ? 1.9
          : 3.2;
        const part = extM(pts, -dep * 0.5, dep * 0.5, c, 0);
        for (let k = 0; k < part.length; k++) arr.push(part[k]);
      }
    }
    return F32(arr);
  }

  const balisongMeshesBySkin: Record<string, { safe: Float32Array; bite: Float32Array; blade: Float32Array }> = {};
  function getBalisongMeshes(
    skinId?: WeaponSkinId | null
  ): { safe: Float32Array; bite: Float32Array; blade: Float32Array } {
    const cacheKey = skinId || '0';
    if (balisongMeshesBySkin[cacheKey]) return balisongMeshesBySkin[cacheKey];
    const mw = getMeleeById('balisong');
    const accCol = col(mw.c).map((v) => Math.min(1, v * 1.15 + 0.05)) as Vec3;
    const built = buildBalisongObjMeshes({
      m: resolveWeaponColorVec3('m', [0.56, 0.6, 0.65], null, skinId),
      d: resolveWeaponColorVec3('d', [0.21, 0.23, 0.27], null, skinId),
      s: resolveWeaponColorVec3('s', [0.84, 0.88, 0.92], null, skinId),
      g: resolveWeaponColorVec3('g', [0.82, 0.68, 0.31], null, skinId),
      a: resolveWeaponColorVec3('a', accCol, null, skinId),
    });
    balisongMeshesBySkin[cacheKey] = built;
    return built;
  }

  function putArticulatedBalisong(
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    pitch: number,
    gunRoll: number,
    ms: number,
    pose: BalisongPose,
    skinId?: WeaponSkinId | null
  ): void {
    const bm = getBalisongMeshes(skinId);
    const spinCenter = 10.5;
    const sz = pose.spinZ;
    const csz = Math.cos(sz);
    const ssz = Math.sin(sz);
    const putPart = (mesh: Float32Array, px: number, py: number, partAng: number) => {
      const dx = px - spinCenter;
      const dy = py;
      const rx = spinCenter + dx * csz - dy * ssz;
      const ry = dx * ssz + dy * csz;
      putGunSub(mesh, gx, gy, gz, yaw, pitch, ms, rx, ry, 0, null, 0, ms, ms, ms, 0, gunRoll, sz + partAng);
    };
    putPart(bm.safe, BALISONG_PIVOT_X, BALISONG_OBJ_HALF_PIN_Y, pose.safeAng);
    putPart(bm.bite, BALISONG_PIVOT_X, -BALISONG_OBJ_HALF_PIN_Y, pose.biteAng);
    putPart(bm.blade, BALISONG_PIVOT_X, 0, pose.bladeAng);
  }

  function meleeMesh(meleeId: string, skinId?: WeaponSkinId | null): Float32Array {
    const k = `${meleeId}|${skinId || '0'}`;
    if (MM[k]) return MM[k];
    const mw = getMeleeById(meleeId);
    MM[k] = buildMeleePartListMesh(mw.parts, mw.c, undefined, skinId);
    return MM[k];
  }

  function appendRoundGunParts(
    out: number[],
    items: { part: GunPart; idx: number }[],
    dual: boolean,
    half: number,
    PAL: Record<string, Vec3>,
    origin: Vec3,
    isBody: boolean
  ): void {
    const pushArr = (arr: number[]) => {
      for (let k = 0; k < arr.length; k++) out.push(arr[k]);
    };
    for (const item of items) {
      const p = item.part;
      const j = item.idx;
      const key = p[0];
      const q = p[1];
      const shape = p[2] || 'poly';
      const c = PAL[key] || PAL.d;
      const em = key === 'w' ? 0.58 : 0;
      const zc = (dual ? (j < half ? -5.8 : 5.8) : 0) - origin[2];

      if (shape === 'cone' && q.length === 8) {
        const x0 = q[0] - origin[0];
        const x1 = q[2] - origin[0];
        const y0 = -((q[1] + q[7]) / 2) - origin[1];
        const r0 = Math.abs(q[7] - q[1]) / 2;
        const y1 = -((q[3] + q[5]) / 2) - origin[1];
        const r1 = Math.abs(q[5] - q[3]) / 2;
        pushArr(coneXM(x0, x1, y0, r0, y1, r1, 16, c, em, zc));
      } else if (shape === 'cyl' && q.length === 8) {
        const x0 = Math.min(q[0], q[2]) - origin[0];
        const x1 = Math.max(q[0], q[2]) - origin[0];
        const yTop = Math.min(q[1], q[5]);
        const yBot = Math.max(q[1], q[5]);
        const rRaw = (yBot - yTop) * 0.5;
        const yc = -(yTop + yBot) * 0.5 - origin[1];
        const isScope = !dual && yTop < -3.2 && rRaw >= 1.25 && x1 - x0 >= 7;
        const isBarrelOrShroud = !dual && rRaw <= 2.4 && x1 - x0 >= 12 && !isScope;
        const isSuppressor = !dual && rRaw >= 1.75 && x1 - x0 >= 10 && !isScope;

        pushArr(cylXM(x0, x1, yc, rRaw, 16, c, em, zc));

        // Realistic round details: suppressor bands, hollow dark muzzle bore, flared scope bells + glowing glass lens + rings
        if (isSuppressor) {
          const bandCol: Vec3 = [c[0] * 0.68, c[1] * 0.68, c[2] * 0.68];
          const span = x1 - x0;
          for (const f of [0.08, 0.5, 0.92]) {
            const bx = x0 + span * f;
            pushArr(cylXM(bx - 0.55, bx + 0.55, yc, rRaw + 0.16, 16, bandCol, 0, zc));
          }
          pushArr(cylXM(x1 - 0.8, x1 + 0.12, yc, Math.max(0.55, rRaw * 0.56), 14, [0.03, 0.03, 0.04], 0, zc));
        } else if (isBarrelOrShroud && rRaw >= 0.85) {
          pushArr(cylXM(x1 - 0.8, x1 + 0.12, yc, Math.max(0.45, rRaw * 0.58), 12, [0.03, 0.03, 0.04], 0, zc));
        }

        if (isScope) {
          const bellLen = Math.min(3.4, (x1 - x0) * 0.2);
          pushArr(coneXM(x1 - bellLen, x1 + 0.4, yc, rRaw, yc, rRaw * 1.18, 16, c, 0, zc));
          pushArr(cylXM(x1 + 0.1, x1 + 0.48, yc, rRaw * 0.86, 16, [0.42, 0.88, 1.0], 0.65, zc));
          pushArr(cylXM(x0 - 0.22, x0 + 0.15, yc, rRaw * 0.78, 16, [0.24, 0.62, 0.92], 0.55, zc));
          if (isBody) {
            const mRings = MBd();
            for (const f of [0.28, 0.72]) {
              const mx = x0 + (x1 - x0) * f;
              pushArr(cylXM(mx - 0.9, mx + 0.9, yc, rRaw + 0.28, 16, PAL.k, 0, zc));
              boxExt(mRings, mx - 0.8, yc - rRaw - 2.3, zc - 0.85, mx + 0.8, yc - rRaw * 0.5, zc + 0.85, PAL.k, 0);
            }
            pushArr(mRings.a);
          }
        }
      }
    }
  }

  function buildGunMeshParts(g: GunDef, grade?: WeaponGrade | null, skinId?: WeaponSkinId | null): GunMeshParts {
    const accCol = col(g.c).map((v) => Math.min(1, v * 1.15 + 0.05)) as Vec3;
    const gatArr: number[] = [];
    let cylMesh: Float32Array | null = null;
    let cylOrigin: Vec3 = [8.5, 1.2, 0];
    const rMode = getReloadMode(g);
    const hinge2d = getBreakHinge(g);
    const breakOrigin: Vec3 = [hinge2d[0], -hinge2d[1], 0];
    const pose = getGunHandPose(g);
    const magWell = getGunMagWell(g);

    const BASE_PAL: Record<string, Vec3> = {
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
      a: accCol,
    };
    const PAL: Record<string, Vec3> = {};
    for (const key of Object.keys(BASE_PAL)) {
      PAL[key] = resolveWeaponColorVec3(key, BASE_PAL[key], grade, skinId);
    }

    const dual = !!g.dual;
    const half = g.a.length / 2;
    let addedGatlingLeft = false;
    let addedGatlingRight = false;
    let addedRevCyl = false;

    const bodyVoxelParts: { part: GunPart; idx: number }[] = [];
    const bodyRoundParts: { part: GunPart; idx: number }[] = [];
    const slideVoxelParts: { part: GunPart; idx: number }[] = [];
    const slideRoundParts: { part: GunPart; idx: number }[] = [];
    const magVoxelParts: { part: GunPart; idx: number }[] = [];
    const magRoundParts: { part: GunPart; idx: number }[] = [];
    const breakVoxelParts: { part: GunPart; idx: number }[] = [];
    const breakRoundParts: { part: GunPart; idx: number }[] = [];

    g.a.forEach((p, j) => {
      const q = p[1];
      const shape = p[2] || 'poly';
      const c = PAL[p[0]] || PAL.d;
      const isRightSide = dual && j >= half;
      const zc = dual ? (isRightSide ? 5.8 : -5.8) : 0;

      let pMinX = q[0];
      let pMaxX = q[0];
      let pMinY = q[1];
      let pMaxY = q[1];
      for (let k = 2; k < q.length; k += 2) {
        if (q[k] < pMinX) pMinX = q[k];
        if (q[k] > pMaxX) pMaxX = q[k];
        if (q[k + 1] < pMinY) pMinY = q[k + 1];
        if (q[k + 1] > pMaxY) pMaxY = q[k + 1];
      }

      // Special 3D 6-barrel smooth rotating gatling cluster for M134 Minigun & custom gatlings
      const isGatlingBarrelCand =
        g.gatling &&
        shape === 'cyl' &&
        q.length === 8 &&
        pMaxX - pMinX >= (g.id > BASE_GUN_COUNT ? 16 : 25) &&
        pMaxY - pMinY <= (g.id > BASE_GUN_COUNT ? 6.5 : 3.2);
      if (isGatlingBarrelCand) {
        const alreadyAdded = isRightSide ? addedGatlingRight : addedGatlingLeft;
        if (!alreadyAdded) {
          if (isRightSide) addedGatlingRight = true;
          else addedGatlingLeft = true;
          const x0 = pMinX;
          const x1 = pMaxX;
          const yc = g.id > BASE_GUN_COUNT ? -((pMinY + pMaxY) * 0.5) : 0;
          const ringR = g.id > BASE_GUN_COUNT ? 3.2 : 4.2;
          const brlR = g.id > BASE_GUN_COUNT ? 0.88 : 1.08;
          for (let k = 0; k < 6; k++) {
            const ang = (k / 6) * Math.PI * 2;
            const by = yc + Math.cos(ang) * ringR;
            const bz = zc + Math.sin(ang) * ringR;
            const part = cylXM(x0, x1, by, brlR, 12, c, 0, bz);
            for (let m = 0; m < part.length; m++) gatArr.push(part[m]);
          }
          const span = Math.max(8, x1 - x0);
          const collars = g.id > BASE_GUN_COUNT ? [x0 + span * 0.36, x0 + span * 0.78] : [34, 49];
          for (const cx of collars) {
            const disc = cylXM(cx, cx + 2.4, yc, ringR + 1.35, 18, PAL.k, 0, zc);
            for (let m = 0; m < disc.length; m++) gatArr.push(disc[m]);
          }
        }
        return;
      }

      if (g.gatling && g.id <= BASE_GUN_COUNT && shape === 'poly' && q.length === 8 && (q[0] === 34 || q[0] === 49)) {
        return;
      }

      // Smooth fluted 3D revolver cylinder (excluding top-break Webley id 37)
      if (!dual && isRevCylPart(g, p) && !addedRevCyl) {
        addedRevCyl = true;
        cylOrigin = [(pMinX + pMaxX) * 0.5, -((pMinY + pMaxY) * 0.5), zc];
        cylMesh = buildRevolverCylM(pMaxX - pMinX, (pMaxY - pMinY) * 0.5, c);
        return;
      }

      const isRound = shape === 'cyl' || shape === 'cone';
      if (!dual && isBreakBarrelPart(g, p)) {
        (isRound ? breakRoundParts : breakVoxelParts).push({ part: p, idx: j });
        return;
      }

      const magDir = !dual && rMode === 'mag' ? getMagDirection(g, p) : null;
      if (isSlidePart(g, p, j)) (isRound ? slideRoundParts : slideVoxelParts).push({ part: p, idx: j });
      else if (magDir) (isRound ? magRoundParts : magVoxelParts).push({ part: p, idx: j });
      else (isRound ? bodyRoundParts : bodyVoxelParts).push({ part: p, idx: j });
    });

    const baseSpec: VoxelGunSpec = {
      parts: g.a,
      dual,
      halfIdx: half,
      gatling: g.gatling,
      revolver: g.mech === 'revolver',
      id: g.id,
      cat: g.cat,
      mech: g.mech,
      ml: g.ml,
      z: g.z || 1,
      rightGrip: [pose.rightGrip[0], pose.rightGrip[1]],
      boltPivot: [pose.boltPivot[0], pose.boltPivot[1]],
      accentColor: accCol,
      grade,
      skinId,
      isBody: true,
    };

    const hasSlide = slideVoxelParts.length > 0;
    const bodyArr = buildVoxelSubMesh(bodyVoxelParts, { ...baseSpec, isBody: true, hasSlide, isSlide: false });
    appendRoundGunParts(bodyArr, bodyRoundParts, dual, half, PAL, [0, 0, 0], true);

    const slideArr = buildVoxelSubMesh(slideVoxelParts, { ...baseSpec, isBody: false, hasSlide, isSlide: true });
    appendRoundGunParts(slideArr, slideRoundParts, dual, half, PAL, [0, 0, 0], false);

    const breakArr = buildVoxelSubMesh(breakVoxelParts, { ...baseSpec, isBody: false }, breakOrigin);
    appendRoundGunParts(breakArr, breakRoundParts, dual, half, PAL, breakOrigin, false);

    let magArr = buildVoxelSubMesh(magVoxelParts, { ...baseSpec, isBody: false });
    appendRoundGunParts(magArr, magRoundParts, dual, half, PAL, [0, 0, 0], false);

    let magIsSynthetic = false;
    if (magArr.length === 0 && !dual && rMode === 'mag') {
      magIsSynthetic = true;
      const mx = magWell.x;
      const my = magWell.y;
      const mw = magWell.w;
      const mh = magWell.h;
      const synthParts: { part: GunPart; idx: number }[] = [
        {
          part: ['d', [mx + 0.6, my, mx + mw - 0.6, my, mx + mw - 1.3, my + mh, mx - 0.2, my + mh]],
          idx: 0,
        },
        {
          part: ['k', [mx - 0.6, my + mh - 1.3, mx + mw - 1.0, my + mh - 1.3, mx + mw - 1.0, my + mh + 0.4, mx - 0.6, my + mh + 0.4]],
          idx: 1,
        },
      ];
      magArr = buildVoxelSubMesh(synthParts, { ...baseSpec, isBody: false });
    }

    let magTopRound: Float32Array | null = null;
    if (magArr.length > 0 && !dual && rMode === 'mag') {
      const topY = magWell.dir === 'up' ? magWell.y + magWell.h : magWell.y;
      const rx0 = magWell.x + 1.0;
      const rx1 = magWell.x + Math.max(3.0, magWell.w * 0.72);
      magTopRound = F32(cylXM(rx0, rx1, -topY + 0.6, 0.85, 12, PAL.g, 0, 0));
    }

    // Smooth round brass cartridge & revolver speedloader meshes for special reloads (always true brass)
    let brassShell: Float32Array | null = null;
    let revSpeedloader: Float32Array | null = null;
    if (!dual && (rMode === 'break' || rMode === 'revolver' || rMode === 'saa' || rMode === 'muzzle')) {
      const cs = cylXM(-2.4, 1.6, 0, 0.85, 12, BASE_PAL.g, 0, 0);
      const tip = coneXM(1.6, 3.0, 0, 0.85, 0, 0.25, 12, BASE_PAL.b, 0, 0);
      brassShell = F32([...cs, ...tip]);
    }
    if (!dual && rMode === 'revolver') {
      const slParts: number[] = [];
      const knob = cylXM(-5.6, -3.2, 0, 2.2, 14, PAL.k, 0, 0);
      const bodyDisk = cylXM(-3.2, -1.8, 0, 3.6, 14, PAL.d, 0, 0);
      for (let k = 0; k < knob.length; k++) slParts.push(knob[k]);
      for (let k = 0; k < bodyDisk.length; k++) slParts.push(bodyDisk[k]);
      for (let c = 0; c < 6; c++) {
        const a = (c / 6) * Math.PI * 2;
        const cy = Math.cos(a) * 2.55;
        const cz = Math.sin(a) * 2.55;
        const rnd = cylXM(-1.8, 2.5, cy, 0.75, 10, BASE_PAL.g, 0, cz);
        for (let k = 0; k < rnd.length; k++) slParts.push(rnd[k]);
      }
      revSpeedloader = F32(slParts);
    }

    // Smooth rounded bolt-action sleeve & rotating bolt handle+knob for 'bolt' weapons
    let boltMesh: Float32Array | null = null;
    let handleMesh: Float32Array | null = null;
    const boltOrigin: Vec3 = [pose.boltPivot[0], -pose.boltPivot[1], 0];
    if (g.mech === 'bolt') {
      boltMesh = F32(cylXM(-5.2, 4.4, 0, 1.45, 14, PAL.s, 0, 0));
      const hm: number[] = [];
      const stem = cylSeg3D(0, 0, 1.2, -0.6, -2.6, 4.6, 0.72, 10, PAL.s, 0);
      for (let k = 0; k < stem.length; k++) hm.push(stem[k]);
      const knobPts = sphM(10, 7, PAL.m, 0);
      for (let k = 0; k < knobPts.length; k += 10) {
        hm.push(
          knobPts[k] * 1.45 - 0.6,
          knobPts[k + 1] * 1.45 - 2.6,
          knobPts[k + 2] * 1.45 + 4.8,
          knobPts[k + 3],
          knobPts[k + 4],
          knobPts[k + 5],
          knobPts[k + 6],
          knobPts[k + 7],
          knobPts[k + 8],
          knobPts[k + 9]
        );
      }
      handleMesh = F32(hm);
    } else if ((g.mech === 'closed' || g.mech === 'open') && slideArr.length === 0 && !g.gatling) {
      const carrier = cylXM(pose.boltPivot[0] - 3.6, pose.boltPivot[0] + 4.2, -pose.boltPivot[1], 1.25, 12, PAL.s, 0, 2.2);
      const ch = cylSeg3D(pose.boltPivot[0] + 1, -pose.boltPivot[1], 2.2, pose.boltPivot[0] + 0.5, -pose.boltPivot[1] + 0.4, 4.6, 0.65, 10, PAL.k, 0);
      for (let k = 0; k < carrier.length; k++) slideArr.push(carrier[k]);
      for (let k = 0; k < ch.length; k++) slideArr.push(ch[k]);
    }

    return {
      body: F32(bodyArr),
      slide: slideArr.length > 0 ? F32(slideArr) : null,
      mag: magArr.length > 0 ? F32(magArr) : null,
      magDir: magWell.dir,
      magIsSynthetic,
      magTopRound,
      bolt: boltMesh,
      handle: handleMesh,
      boltOrigin,
      cyl: cylMesh,
      cylOrigin,
      breakParts: breakArr.length > 0 ? F32(breakArr) : null,
      breakOrigin,
      revSpeedloader,
      brassShell,
      gatling: gatArr.length > 0 ? F32(gatArr) : null,
      gatlingY: 1.0,
    };
  }

  function gunMesh(i: number, grade?: WeaponGrade | null, skinId?: WeaponSkinId | null): GunMeshParts {
    const k = `${i}|${grade || '0'}|${skinId || '0'}`;
    if (GM[k]) return GM[k];
    const g = G[i] || G[0];
    GM[k] = buildGunMeshParts(g, grade, skinId);
    return GM[k];
  }

  function invalidateCustomGuns(): void {
    for (const k of Object.keys(GM)) {
      const idx = Number(k.split('|')[0]);
      if (Number.isFinite(idx) && idx >= BASE_GUN_COUNT) {
        delete GM[k];
      }
    }
    for (const k of Object.keys(PM)) delete PM[k];
  }

  function getCustomProjMesh(parts: GunPart[], accentColor: string): Float32Array {
    const key = `${accentColor}|${JSON.stringify(parts)}`;
    if (PM[key]) return PM[key];
    const accCol = col(accentColor).map((v) => Math.min(1, v * 1.15 + 0.08)) as Vec3;
    const PAL: Record<string, Vec3> = {
      d: [0.24, 0.27, 0.32],
      k: [0.1, 0.11, 0.14],
      m: [0.6, 0.65, 0.72],
      s: [0.88, 0.92, 0.96],
      w: [0.95, 0.98, 1.0],
      r: [0.88, 0.25, 0.2],
      f: [0.62, 0.39, 0.2],
      b: [0.76, 0.35, 0.15],
      t: [0.76, 0.64, 0.46],
      o: [0.34, 0.44, 0.26],
      g: [0.92, 0.76, 0.3],
      p: [0.95, 0.94, 0.9],
      a: accCol,
    };
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of parts) {
      const q = p[1];
      if (!Array.isArray(q)) continue;
      for (let i = 0; i < q.length; i += 2) {
        if (q[i] < minX) minX = q[i];
        if (q[i] > maxX) maxX = q[i];
        if (q[i + 1] < minY) minY = q[i + 1];
        if (q[i + 1] > maxY) maxY = q[i + 1];
      }
    }
    const cx = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
    const cy = Number.isFinite(minY) ? -(minY + maxY) * 0.5 : 0;
    const span = Number.isFinite(minX) ? Math.max(4, maxX - minX, maxY - minY) : 12;
    const norm = 12 / span;
    const arr: number[] = [];
    const push = (a: number[]) => {
      for (let i = 0; i < a.length; i++) arr.push(a[i]);
    };
    for (const p of parts.slice(0, 12)) {
      const pKey = p[0];
      const q = p[1];
      if (!Array.isArray(q) || q.length < 6) continue;
      const shape = p[2] || 'poly';
      const c = PAL[pKey] || accCol;
      const em = pKey === 'w' ? 0.92 : pKey === 'a' ? 0.52 : 0.14;
      if (shape === 'cone' && q.length === 8) {
        const x0 = (q[0] - cx) * norm;
        const x1 = (q[2] - cx) * norm;
        const y0 = (-(q[1] + q[7]) * 0.5 - cy) * norm;
        const r0 = Math.max(0.25, Math.abs(q[7] - q[1]) * 0.5 * norm);
        const y1 = (-(q[3] + q[5]) * 0.5 - cy) * norm;
        const r1 = Math.max(0.15, Math.abs(q[5] - q[3]) * 0.5 * norm);
        push(coneXM(x0, x1, y0, r0, y1, r1, 10, c, em, 0));
      } else if (shape === 'cyl' && q.length === 8) {
        const x0 = (Math.min(q[0], q[2]) - cx) * norm;
        const x1 = (Math.max(q[0], q[2]) - cx) * norm;
        const yTop = Math.min(q[1], q[5]);
        const yBot = Math.max(q[1], q[5]);
        const yc = (-(yTop + yBot) * 0.5 - cy) * norm;
        const r = Math.max(0.35, (yBot - yTop) * 0.5 * norm);
        push(cylXM(x0, x1, yc, r, 10, c, em, 0));
      } else {
        const pts: [number, number][] = [];
        for (let i = 0; i < q.length; i += 2) {
          pts.push([(q[i] - cx) * norm, (-q[i + 1] - cy) * norm]);
        }
        const dep = pKey === 'w' ? 1.4 : 2.1;
        push(extM(pts, -dep * 0.5, dep * 0.5, c, em));
      }
    }
    const mesh = arr.length > 0 ? F32(arr) : U.pDiamond;
    if (Object.keys(PM).length > 64) {
      for (const k of Object.keys(PM)) delete PM[k];
    }
    PM[key] = mesh;
    return mesh;
  }

  function putCustomProjectile(
    shape: string,
    colorHex: string,
    scale: number,
    spin: number,
    projParts: GunPart[] | undefined,
    px: number,
    py: number,
    pz: number,
    yaw: number,
    pitch: number,
    t: number,
    baseW: number,
    grenadeId?: string
  ): void {
    const c = colm(colorHex);
    const glow: Vec3 = [
      Math.min(1, c[0] * 1.38 + 0.14),
      Math.min(1, c[1] * 1.38 + 0.14),
      Math.min(1, c[2] * 1.38 + 0.14),
    ];
    const s = Math.max(0.45, Math.min(3.5, scale || 1)) * Math.max(0.9, baseW * 0.28 + 0.4);
    const roll = spin ? t * spin : 0;
    if (shape === 'custom' && projParts && projParts.length > 0) {
      const mesh = getCustomProjMesh(projParts, colorHex);
      put(mesh, px, py, pz, yaw, s * 1.1, null, 0, s * 1.1, s * 1.1, roll, pitch);
      return;
    }
    if (shape === 'orb') {
      put(U.sphH, px, py, pz, 0, 3.8 * s, glow, 0);
      put(U.sphE, px, py, pz, 0, 4.9 * s, [glow[0] * 0.8, glow[1] * 0.8, glow[2] * 0.8], 0);
    } else if (shape === 'beam') {
      put(U.capsule, px, py, pz, yaw, 28 * s, glow, 0, 1.85 * s, 1.85 * s, 0, pitch);
      put(U.capsule, px, py, pz, yaw, 22 * s, [1, 1, 1], 0, 0.9 * s, 0.9 * s, 0, pitch);
    } else if (shape === 'blade') {
      put(U.pBlade, px, py, pz, yaw, 1.85 * s, glow, 0, 1.85 * s, 1.85 * s, roll, pitch);
    } else if (shape === 'shuriken') {
      put(U.pShuriken, px, py, pz, yaw + (spin ? roll : t * 14), 1.3 * s, glow, 0, 1.3 * s, 1.3 * s, 0, pitch);
    } else if (shape === 'arrow') {
      put(U.pArrow, px, py, pz, yaw, 1.65 * s, glow, 0, 1.65 * s, 1.65 * s, roll, pitch);
    } else if (shape === 'spear') {
      put(U.pSpear, px, py, pz, yaw, 1.55 * s, glow, 0, 1.55 * s, 1.55 * s, roll, pitch);
    } else if (shape === 'star') {
      put(U.pStar, px, py, pz, yaw + roll * 0.35, 1.25 * s, glow, 0, 1.25 * s, 1.25 * s, roll, pitch);
    } else if (shape === 'heart') {
      put(U.pHeart, px, py, pz, yaw, 1.25 * s, glow, 0, 1.25 * s, 1.25 * s, roll, pitch);
    } else if (shape === 'ring') {
      put(U.ringE, px, py, pz, yaw + roll * 0.5, 4.6 * s, glow, 0, 4.6 * s, 4.6 * s, roll, pitch);
    } else if (shape === 'cube') {
      put(U.boxE, px, py, pz, yaw + roll * 0.6, 5.2 * s, glow, 0, 5.2 * s, 5.2 * s, roll, pitch);
    } else if (shape === 'diamond') {
      put(U.pDiamond, px, py, pz, yaw, 1.3 * s, glow, 0, 1.3 * s, 1.3 * s, roll, pitch);
    } else if (shape === 'cross') {
      put(U.pCross, px, py, pz, yaw, 1.2 * s, glow, 0, 1.2 * s, 1.2 * s, roll, pitch);
    } else if (shape === 'spike') {
      put(U.pSpike, px, py, pz, yaw, 1.55 * s, glow, 0, 1.55 * s, 1.55 * s, roll, pitch);
    } else if (shape === 'rocket') {
      put(U.rpgRocket, px, py, pz, yaw, 0.9 * s, null, 0, 0.9 * s, 0.9 * s, roll || t * 4, pitch);
      put(U.rpgFlame, px, py, pz, yaw, 0.9 * s, null, 0, 0.9 * s, 0.9 * s, t * 9, pitch);
    } else if (shape === 'missile') {
      put(U.canister, px, py, pz, yaw, 12 * s, glow, 0, 3.2 * s, 3.2 * s, roll, pitch);
      put(U.warhead, px, py, pz, yaw, 6.5 * s, [1, 0.3, 0.2], 0, 3.2 * s, 3.2 * s, roll, pitch);
    } else if (shape === 'grenade') {
      if (grenadeId) {
        putGrenadeModel(grenadeId, px, py, pz, yaw + t * 8, pitch + t * 6, roll || t * 5, 0.56 * s);
      } else {
        put(U.canister, px, py, pz, yaw + t * 8, 5.2 * s, glow, 0, 2.8 * s, 2.8 * s, roll || t * 5, pitch);
      }
    } else {
      put(U.bolt, px, py, pz, yaw, Math.max(12, baseW * 4) * s, glow, 0, Math.max(1, baseW) * s, Math.max(1, baseW) * s, roll, pitch);
    }
  }

  function putGunSub(
    m: Float32Array,
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    pitch: number,
    vs: number,
    lx: number,
    ly: number,
    lz: number,
    tint: Vec3 | null,
    lrx = 0,
    sx = vs,
    sy = vs,
    sz = vs,
    lrz = 0,
    gunRoll = 0,
    preLrz = 0
  ): void {
    const slx = lx * vs;
    const sly0 = ly * vs;
    const slz0 = lz * vs;
    const crx = gunRoll ? Math.cos(gunRoll) : 1;
    const srx = gunRoll ? Math.sin(gunRoll) : 0;
    const sly = sly0 * crx - slz0 * srx;
    const slz = sly0 * srx + slz0 * crx;
    const crz = Math.cos(pitch);
    const srz = Math.sin(pitch);
    const x1 = slx * crz - sly * srz;
    const y1 = slx * srz + sly * crz;
    const cy = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const wx = gx + x1 * cy + slz * sn;
    const wy = gy + y1;
    const wz = gz - x1 * sn + slz * cy;
    put(m, wx, wy, wz, yaw, sx, tint, 0, sy, sz, lrx + gunRoll, pitch + lrz, preLrz);
  }

  function putAnimatedGun(
    gi: number,
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    pitch: number,
    vs: number,
    tint: Vec3 | null,
    anim?: WeaponAnimState,
    gunRoll = 0,
    grade?: WeaponGrade | null,
    skinId?: WeaponSkinId | null
  ): void {
    const effSkin = skinId ?? anim?.gunSkin ?? null;
    const parts = gunMesh(gi, grade, effSkin);
    const g = G[gi] || G[0];
    putAnimatedGunParts(parts, g, gx, gy, gz, yaw, pitch, vs, tint, anim, gunRoll, grade, effSkin);
  }

  function putAnimatedGunParts(
    parts: GunMeshParts,
    g: GunDef,
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    pitch: number,
    vs: number,
    tint: Vec3 | null,
    anim?: WeaponAnimState,
    gunRoll = 0,
    grade?: WeaponGrade | null,
    skinId?: WeaponSkinId | null
  ): void {
    const effSkin = skinId ?? anim?.gunSkin ?? null;
    const rMode = getReloadMode(g);
    const back = anim ? anim.boltBack : g.mech === 'open' ? 0.78 : 0;
    const lift = anim ? anim.boltLift : 0;
    const rp = anim?.reloading ? getReloadMagPose(anim.reloadT, parts.magDir, rMode, g.id) : null;
    const effBack = Math.max(back, rp ? rp.slideRack : 0);
    const prevFg = fgWaveActive;
    fgWaveActive = grade === 'FG' && !effSkin;
    try {
      put(parts.body, gx, gy, gz, yaw, vs, tint, 0, undefined, undefined, gunRoll, pitch);
      if (parts.slide) {
        putGunSub(parts.slide, gx, gy, gz, yaw, pitch, vs, -effBack * 6.4, 0, 0, tint, 0, vs, vs, vs, 0, gunRoll);
      }

    if (parts.breakParts) {
      if (rp && rp.mode === 'rocket' && g.id === 131) {
        if (rp.isFreshMag) {
          const u = rp.loadProg >= 0 ? Math.min(1, rp.loadProg) : 1;
          const ease = 1 - Math.pow(1 - u, 2);
          const slideX = rp.loadProg >= 0 ? (1 - ease) * 18 : 0;
          putGunSub(
            parts.breakParts,
            gx,
            gy,
            gz,
            yaw,
            pitch,
            vs,
            parts.breakOrigin[0] + slideX,
            parts.breakOrigin[1],
            parts.breakOrigin[2],
            tint,
            0,
            vs,
            vs,
            vs,
            0,
            gunRoll
          );
        }
      } else {
        const breakAng = rp ? (g.id === 130 ? rp.breakOpen * 0.85 : -rp.breakOpen * 0.68) : 0;
        putGunSub(
          parts.breakParts,
          gx,
          gy,
          gz,
          yaw,
          pitch,
          vs,
          parts.breakOrigin[0],
          parts.breakOrigin[1],
          parts.breakOrigin[2],
          tint,
          0,
          vs,
          vs,
          vs,
          breakAng,
          gunRoll
        );
      }
    }

    if (rp && rp.mode === 'break' && rp.breakOpen > 0.16) {
      putGunSub(
        U.box,
        gx,
        gy,
        gz,
        yaw,
        pitch,
        vs,
        parts.breakOrigin[0] - 0.5,
        parts.breakOrigin[1] + 1.8,
        0,
        [0.06, 0.07, 0.09],
        0,
        1.2 * vs,
        3.8 * vs,
        2.6 * vs,
        0,
        gunRoll
      );
      if (parts.brassShell) {
        fgWaveActive = false;
        const cnt = g.id === 4 ? 2 : 1;
        if (rp.ejectProg >= 0) {
          const eu = rp.ejectProg;
          for (let c = 0; c < cnt; c++) {
            const sx = parts.breakOrigin[0] - 2 - eu * 15 - c * 1.6;
            const sy = parts.breakOrigin[1] + 2.4 + Math.sin(eu * Math.PI) * 9 - eu * 14 - c * 2.2;
            const sz = (c === 0 ? -1 : 1) * 1.1 - eu * 4.2;
            putGunSub(parts.brassShell, gx, gy, gz, yaw, pitch, vs, sx, sy, sz, tint, eu * 5, vs, vs, vs, eu * 3.5, gunRoll);
          }
        }
        if (rp.loadProg >= 0) {
          const lu = 1 - Math.pow(1 - Math.min(1, rp.loadProg), 2);
          for (let c = 0; c < cnt; c++) {
            const sx = parts.breakOrigin[0] - 1.2 - (1 - lu) * 12;
            const sy = parts.breakOrigin[1] + 2.2 - (1 - lu) * 6 - c * 2.2;
            const sz = (cnt > 1 ? (c === 0 ? -0.9 : 0.9) : 0) - (1 - lu) * 2.5;
            putGunSub(
              parts.brassShell,
              gx,
              gy,
              gz,
              yaw,
              pitch,
              vs,
              sx,
              sy,
              sz,
              tint,
              0,
              vs,
              vs,
              vs,
              -rp.breakOpen * 0.35 * (1 - lu),
              gunRoll
            );
          }
        }
      }
    }

    if (rp && rp.mode === 'rocket' && g.id === 130 && rp.loadProg >= 0) {
      const lu = 1 - Math.pow(1 - Math.min(1, rp.loadProg), 2);
      const rx = -6 - (1 - lu) * 18;
      putGunSub(U.canister, gx, gy, gz, yaw, pitch, vs, rx, 0, 0, [0.35, 0.42, 0.28], 0, vs * 12, vs * 4.5, vs * 4.5, 0, gunRoll);
    }

    if (rp && rp.mode === 'muzzle' && rp.loadProg >= 0) {
      const mx = g.ml / (g.z || 1);
      const ram = Math.sin(rp.loadProg * Math.PI * 2) * 6.5;
      putGunSub(
        U.capsule,
        gx,
        gy,
        gz,
        yaw,
        pitch,
        vs,
        mx - 4 + Math.max(0, ram),
        2.6,
        0,
        [0.54, 0.35, 0.2],
        0,
        vs * 16,
        vs * 1.1,
        vs * 1.1,
        0,
        gunRoll
      );
    }

    if (parts.mag && (!rp || rp.mode === 'mag')) {
      if (!rp) {
        if (!parts.magIsSynthetic) {
          putGunSub(parts.mag, gx, gy, gz, yaw, pitch, vs, 0, 0, 0, tint, 0, vs, vs, vs, 0, gunRoll);
        }
      } else if (rp.magAlpha > 0.03 && (!parts.magIsSynthetic || Math.abs(rp.magDy) > 0.25)) {
        const magX = rp.magDx;
        const magY = -rp.magDy;
        const magRot = -rp.magRot;
        const magScale = vs * (0.35 + 0.65 * rp.magAlpha);
        putGunSub(parts.mag, gx, gy, gz, yaw, pitch, vs, magX, magY, 0, tint, 0, magScale, magScale, magScale, magRot, gunRoll);
        if (parts.magTopRound && rp.isFreshMag && Math.abs(rp.magDy) > 2.2) {
          putGunSub(parts.magTopRound, gx, gy, gz, yaw, pitch, vs, magX, magY, 0, tint, 0, magScale, magScale, magScale, magRot, gunRoll);
        }
      }
    }

    if (parts.cyl) {
      const cylOutZ = rp && (rp.mode === 'revolver' || rp.mode === 'saa') ? -rp.cylOut * 6.6 : 0;
      const cylOutY = rp && (rp.mode === 'revolver' || rp.mode === 'saa') ? -rp.cylOut * 1.4 : 0;
      const cylSpin = (anim ? anim.cylSpin : 0) + (rp ? rp.cylSpinAdd : 0);
      putGunSub(
        parts.cyl,
        gx,
        gy,
        gz,
        yaw,
        pitch,
        vs,
        parts.cylOrigin[0],
        parts.cylOrigin[1] + cylOutY,
        parts.cylOrigin[2] + cylOutZ,
        tint,
        cylSpin,
        vs,
        vs,
        vs,
        0,
        gunRoll
      );
      if (rp && (rp.mode === 'revolver' || rp.mode === 'saa')) {
        fgWaveActive = false;
        if (rp.ejectProg >= 0 && parts.brassShell) {
          const eu = rp.ejectProg;
          const cnt = rp.mode === 'saa' ? 2 : 5;
          for (let c = 0; c < cnt; c++) {
            const angC = (c / cnt) * Math.PI * 2;
            const sx = parts.cylOrigin[0] - 4.5 - eu * 13;
            const sy = parts.cylOrigin[1] + cylOutY + Math.cos(angC) * 2.0 - eu * 14 + Math.sin(eu * Math.PI) * 5;
            const sz = parts.cylOrigin[2] + cylOutZ + Math.sin(angC) * 2.0 - eu * 4;
            putGunSub(parts.brassShell, gx, gy, gz, yaw, pitch, vs, sx, sy, sz, tint, eu * 5 + c, vs * 0.85, vs * 0.85, vs * 0.85, eu * 3, gunRoll);
          }
        }
        if (rp.loadProg >= 0) {
          const lu = 1 - Math.pow(1 - Math.min(1, rp.loadProg), 2);
          const loadMesh = rp.mode === 'revolver' && parts.revSpeedloader ? parts.revSpeedloader : parts.brassShell;
          if (loadMesh) {
            const sx = parts.cylOrigin[0] - 2.0 - (1 - lu) * 14;
            const sy = parts.cylOrigin[1] + cylOutY - (1 - lu) * 3;
            const sz = parts.cylOrigin[2] + cylOutZ - (1 - lu) * 4;
            putGunSub(loadMesh, gx, gy, gz, yaw, pitch, vs, sx, sy, sz, tint, cylSpin, vs, vs, vs, 0, gunRoll);
          }
        }
      }
      fgWaveActive = grade === 'FG';
    }

    if (parts.gatling) {
      putGunSub(parts.gatling, gx, gy, gz, yaw, pitch, vs, 0, parts.gatlingY, 0, tint, anim ? anim.barrelSpin : 0, vs, vs, vs, 0, gunRoll);
    }
    if (parts.bolt && parts.handle) {
      const bx = parts.boltOrigin[0] - effBack * 8.4;
      const by = parts.boltOrigin[1];
      const bz = parts.boltOrigin[2];
      if (effBack > 0.15) {
        fgWaveActive = false;
        putGunSub(U.box, gx, gy, gz, yaw, pitch, vs, parts.boltOrigin[0] + 1, by, 1.5, [0.08, 0.09, 0.11], 0, 6.2 * vs, 2.2 * vs, 1.6 * vs, 0, gunRoll);
        fgWaveActive = grade === 'FG';
      }
      putGunSub(parts.bolt, gx, gy, gz, yaw, pitch, vs, bx, by, bz, tint, 0, vs, vs, vs, 0, gunRoll);
      putGunSub(parts.handle, gx, gy, gz, yaw, pitch, vs, bx, by, bz, tint, lift * 1.25, vs, vs, vs, 0, gunRoll);
    }
    } finally {
      fgWaveActive = prevFg;
    }
  }

  function gunLocalToWorld(
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    pitch: number,
    vs: number,
    lx: number,
    ly: number,
    lz: number,
    gunRoll = 0
  ): Vec3 {
    const slx = lx * vs;
    const sly0 = ly * vs;
    const slz0 = lz * vs;
    const crx = gunRoll ? Math.cos(gunRoll) : 1;
    const srx = gunRoll ? Math.sin(gunRoll) : 0;
    const sly = sly0 * crx - slz0 * srx;
    const slz = sly0 * srx + slz0 * crx;
    const crz = Math.cos(pitch);
    const srz = Math.sin(pitch);
    const x1 = slx * crz - sly * srz;
    const y1 = slx * srz + sly * crz;
    const cy = Math.cos(yaw);
    const sn = Math.sin(yaw);
    return [gx + x1 * cy + slz * sn, gy + y1, gz - x1 * sn + slz * cy];
  }

  function lerpAngle(a: number, b: number, t: number): number {
    const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    return a + diff * t;
  }

  function putShoulderArm(
    shoulder: Vec3,
    handWorld: Vec3,
    fistYaw: number,
    fistPitch: number,
    fistRoll: number,
    hs: number,
    skin: Vec3,
    sleeve: Vec3,
    isLeft: boolean,
    decor?: string
  ): void {
    const fistMesh = mcFistMesh(skin, isLeft, decor);
    put(fistMesh, handWorld[0], handWorld[1], handWorld[2], fistYaw, hs, null, 0, hs, hs, fistRoll, fistPitch);

    const wOff = -2.2 * hs;
    const cf = Math.cos(fistPitch);
    const sf = Math.sin(fistPitch);
    const cy = Math.cos(fistYaw);
    const sy = Math.sin(fistYaw);
    const wx = handWorld[0] + wOff * cf * cy;
    const wy = handWorld[1] + wOff * sf;
    const wz = handWorld[2] - wOff * cf * sy;

    const dx = wx - shoulder[0];
    const dy = wy - shoulder[1];
    const dz = wz - shoulder[2];
    const horiz = Math.hypot(dx, dz);
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 0.001) {
      const armYaw = Math.atan2(-dz, dx);
      const armPitch = Math.atan2(dy, horiz);
      const sleeveMesh = mcSleeveMesh(sleeve, decor);
      put(sleeveMesh, shoulder[0], shoulder[1], shoulder[2], armYaw, dist, null, 0, hs, hs, fistRoll * 0.5, armPitch);
    }
  }

  function putMcHands(
    gi: number,
    skin: Vec3,
    sleeve: Vec3,
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    pitch: number,
    vs: number,
    anim?: WeaponAnimState,
    decor?: string,
    gunRoll = 0,
    leftShoulder?: Vec3,
    rightShoulder?: Vec3,
    humanBodyScale?: number
  ): void {
    const g = G[gi] || G[0];
    const pose = getGunHandPose(g);
    const magWell = getGunMagWell(g);
    const rMode = getReloadMode(g);
    const hinge = getBreakHinge(g);
    const rp = anim?.reloading ? getReloadMagPose(anim.reloadT, magWell.dir, rMode, g.id) : null;
    // Keep 3rd-person arm thickness locked to human body scale (~3.6*sc sleeve width vs 4.1*sc legs & 9.2*sc torso),
    // and normalize FPS viewmodel arms so small pistols don't give twig arms or heavy guns giant Popeye arms.
    const hs =
      humanBodyScale !== undefined
        ? 0.74 * humanBodyScale
        : Math.max(0.35, Math.min(0.44, 0.36 + (pose.handScale - 1.14) * 0.14));
    const reach = anim ? anim.handReach : 0;
    const back = anim ? anim.boltBack : 0;
    const lift = anim ? anim.boltLift : 0;
    const reloadBlend = rp ? rp.handBlend : 0;

    // Left support hand (routes to mechanism target: magwell, open breech, swung cylinder, muzzle, or rocket warhead)
    let targetLx = magWell.x + magWell.w * 0.45 + (rp ? rp.handDx : 0);
    let targetLy = -((magWell.dir === 'up' ? magWell.y + 2 : magWell.y + magWell.h * 0.8) + (rp ? rp.handDy : 0));
    let targetLz = -2.2;
    if (rp && rp.mode === 'break') {
      targetLx = hinge[0] - 2.5 + rp.handDx;
      targetLy = -hinge[1] + 1.2 - rp.handDy;
      targetLz = -2.8;
    } else if (rp && (rp.mode === 'revolver' || rp.mode === 'saa')) {
      targetLx = 3.5 + rp.handDx;
      targetLy = -1.5 - rp.handDy;
      targetLz = -3.0 - rp.cylOut * 6.0;
    } else if (rp && rp.mode === 'muzzle') {
      targetLx = g.ml / (g.z || 1) + 1.5 + rp.handDx;
      targetLy = 2.6 - rp.handDy;
      targetLz = -2.2;
    } else if (rp && rp.mode === 'rocket') {
      targetLx = (g.id === 131 ? 40 : -7) + rp.handDx;
      targetLy = -1.0 - rp.handDy;
      targetLz = -2.6;
    }

    let lx = pose.leftGrip[0] + (targetLx - pose.leftGrip[0]) * reloadBlend;
    if (humanBodyScale !== undefined && pose.style !== 'dual') {
      // Keep 3rd-person support hand gripping the handguard/receiver within natural arm reach for chunkier Poxel torso
      const maxForwardLocal = (8.0 * humanBodyScale) / Math.max(0.25, vs);
      lx = Math.min(lx, maxForwardLocal);
    }
    const ly = -pose.leftGrip[1] + (targetLy - -pose.leftGrip[1]) * reloadBlend;
    const lz = pose.leftGrip[2] + (targetLz - pose.leftGrip[2]) * reloadBlend;
    const handL = gunLocalToWorld(gx, gy, gz, yaw, pitch, vs, lx, ly, lz, gunRoll);
    const shL = leftShoulder || gunLocalToWorld(gx, gy, gz, yaw, pitch, vs, -18, -6, -9.5, gunRoll);
    const armYawL = Math.atan2(-(handL[2] - shL[2]), handL[0] - shL[0]);
    const armPitchL = Math.atan2(handL[1] - shL[1], Math.hypot(handL[0] - shL[0], handL[2] - shL[2]));
    const fistYawL = pose.style === 'dual' ? lerpAngle(yaw, armYawL, 0.28) : lerpAngle(yaw, armYawL, 0.48) + reloadBlend * 0.18;
    const fistPitchL = armPitchL * 0.45 + pitch * 0.55 - reloadBlend * 0.25;
    const leftRoll = gunRoll + (pose.style === 'dual' ? 0 : 0.16);
    putShoulderArm(shL, handL, fistYawL, fistPitchL, leftRoll, hs, skin, sleeve, true, decor);

    // Right trigger hand — anchored to right shoulder & right grip, reaches bolt during bolt-action cycle
    const bx = pose.boltPivot[0] - back * 8.4;
    const by = -pose.boltPivot[1] + Math.sin(lift * 1.25) * 3.4 - 1.6;
    const bz = 5.8;
    let rx = pose.rightGrip[0] + (bx - pose.rightGrip[0]) * reach;
    if (humanBodyScale !== undefined && pose.style !== 'dual') {
      const maxRightLocal = (6.6 * humanBodyScale) / Math.max(0.25, vs);
      rx = Math.min(rx, maxRightLocal);
    }
    const ry = -pose.rightGrip[1] + (by - -pose.rightGrip[1]) * reach;
    const rz = pose.rightGrip[2] + (bz - pose.rightGrip[2]) * reach;
    const handR = gunLocalToWorld(gx, gy, gz, yaw, pitch, vs, rx, ry, rz, gunRoll);
    const shR = rightShoulder || gunLocalToWorld(gx, gy, gz, yaw, pitch, vs, -18, -6, 9.5, gunRoll);
    const armYawR = Math.atan2(-(handR[2] - shR[2]), handR[0] - shR[0]);
    const armPitchR = Math.atan2(handR[1] - shR[1], Math.hypot(handR[0] - shR[0], handR[2] - shR[2]));
    const fistYawR = pose.style === 'dual' ? lerpAngle(yaw, armYawR, 0.28) : lerpAngle(yaw, armYawR, 0.42) + reach * 0.18;
    const fistPitchR = armPitchR * 0.55 + pitch * 0.45 - reach * 0.25;
    const rightRoll = gunRoll - 0.14 + reach * 0.32;
    putShoulderArm(shR, handR, fistYawR, fistPitchR, rightRoll, hs, skin, sleeve, false, decor);
  }

  function put(
    m: Float32Array,
    tx: number,
    ty: number,
    tz: number,
    yaw: number,
    sx: number,
    tint: Vec3 | null,
    fl: boolean | number,
    sy?: number,
    sz?: number,
    rx?: number,
    rz?: number,
    preRz?: number
  ): void {
    const n = m.length;
    if (VN + n > V.length) return;
    const cy = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const cprz = preRz ? Math.cos(preRz) : 1;
    const sprz = preRz ? Math.sin(preRz) : 0;
    const crx = rx ? Math.cos(rx) : 1;
    const srx = rx ? Math.sin(rx) : 0;
    const crz = rz ? Math.cos(rz) : 1;
    const srz = rz ? Math.sin(rz) : 0;
    const SY = sy == null ? sx : sy;
    const SZ = sz == null ? sx : sz;
    const tr = tint ? tint[0] : 1;
    const tg = tint ? tint[1] : 1;
    const tb = tint ? tint[2] : 1;
    for (let i = 0; i < n; i += 10) {
      let x = m[i] * sx;
      let y = m[i + 1] * SY;
      let z = m[i + 2] * SZ;
      let nx = m[i + 3];
      let ny = m[i + 4];
      let nz = m[i + 5];
      if (preRz) {
        const x2 = x * cprz - y * sprz;
        const y2 = x * sprz + y * cprz;
        x = x2;
        y = y2;
        const nx2 = nx * cprz - ny * sprz;
        const ny2 = nx * sprz + ny * cprz;
        nx = nx2;
        ny = ny2;
      }
      if (rx) {
        const y2 = y * crx - z * srx;
        const z2 = y * srx + z * crx;
        y = y2;
        z = z2;
        const ny2 = ny * crx - nz * srx;
        const nz2 = ny * srx + nz * crx;
        ny = ny2;
        nz = nz2;
      }
      if (rz) {
        const x2 = x * crz - y * srz;
        const y2 = x * srz + y * crz;
        x = x2;
        y = y2;
        const nx2 = nx * crz - ny * srz;
        const ny2 = nx * srz + ny * crz;
        nx = nx2;
        ny = ny2;
      }
      V[VN++] = x * cy + z * sn + tx;
      V[VN++] = y + ty + LIFT;
      V[VN++] = -x * sn + z * cy + tz;
      V[VN++] = nx * cy + nz * sn;
      V[VN++] = ny;
      V[VN++] = -nx * sn + nz * cy;
      if (fl) {
        V[VN++] = 1;
        V[VN++] = 1;
        V[VN++] = 1;
        V[VN++] = 0.65;
      } else if (fgWaveActive && m[i + 9] < 0.52) {
        const lum = m[i + 6] * 0.3 + m[i + 7] * 0.59 + m[i + 8] * 0.11;
        const shadeWeight = Math.max(0.28, Math.min(1.24, lum * 2.15));
        const { rgb, crest } = sampleFgWaveRgb(m[i], m[i + 1], fgFrameTime, shadeWeight);
        V[VN++] = rgb[0] * tr;
        V[VN++] = rgb[1] * tg;
        V[VN++] = rgb[2] * tb;
        V[VN++] = Math.max(m[i + 9], 0.14 + crest * 0.62);
      } else {
        V[VN++] = m[i + 6] * tr;
        V[VN++] = m[i + 7] * tg;
        V[VN++] = m[i + 8] * tb;
        V[VN++] = m[i + 9];
      }
    }
  }

  function setShaderEnv(
    sunDir: Vec3,
    sunCol: Vec3,
    light: [number, number],
    fogParams: [number, number, number, number]
  ): void {
    envSunDir = sunDir;
    envSunCol = sunCol;
    envLight = light;
    envFogParams = fogParams;
  }

  function applyShaderEnv(): void {
    if (!GL) return;
    if (GU.uSunDir) GL.uniform3f(GU.uSunDir, envSunDir[0], envSunDir[1], envSunDir[2]);
    if (GU.uSunCol) GL.uniform3f(GU.uSunCol, envSunCol[0], envSunCol[1], envSunCol[2]);
    if (GU.uLight) GL.uniform2f(GU.uLight, envLight[0], envLight[1]);
    if (GU.uFogParams) {
      GL.uniform4f(GU.uFogParams, envFogParams[0], envFogParams[1], envFogParams[2], envFogParams[3]);
    }
  }

  function flush(m: Float32Array, eye: Vec3, fc: Vec3): void {
    if (!GL || !GP || !GB || VN <= 0) return;
    GL.useProgram(GP);
    GL.uniformMatrix4fv(GU.M, false, m);
    GL.uniform3f(GU.eye, eye[0], eye[1], eye[2]);
    GL.uniform3f(GU.fog, fc[0], fc[1], fc[2]);
    applyShaderEnv();
    if (GU.uAlpha) GL.uniform1f(GU.uAlpha, 1.0);
    GL.bindBuffer(GL.ARRAY_BUFFER, GB);
    GL.bufferData(GL.ARRAY_BUFFER, V.subarray(0, VN), GL.DYNAMIC_DRAW);
    GL.drawArrays(GL.TRIANGLES, 0, VN / 10);
  }

  function flushAlpha(m: Float32Array, eye: Vec3, fc: Vec3, alpha: number): void {
    if (!GL || !GP || !GB || VN <= 0 || alpha <= 0.01) return;
    GL.useProgram(GP);
    GL.uniformMatrix4fv(GU.M, false, m);
    GL.uniform3f(GU.eye, eye[0], eye[1], eye[2]);
    GL.uniform3f(GU.fog, fc[0], fc[1], fc[2]);
    applyShaderEnv();
    if (GU.uAlpha) GL.uniform1f(GU.uAlpha, alpha);
    GL.enable(GL.BLEND);
    GL.blendFunc(GL.SRC_ALPHA, GL.ONE);
    GL.depthMask(false);
    GL.disable(GL.CULL_FACE);
    GL.bindBuffer(GL.ARRAY_BUFFER, GB);
    GL.bufferData(GL.ARRAY_BUFFER, V.subarray(0, VN), GL.DYNAMIC_DRAW);
    GL.drawArrays(GL.TRIANGLES, 0, VN / 10);
    GL.depthMask(true);
    GL.disable(GL.BLEND);
    if (GU.uAlpha) GL.uniform1f(GU.uAlpha, 1.0);
  }

  function putGrenadeModel(
    grenadeId: string | undefined,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    roll: number,
    sc: number
  ): void {
    const gr = getGrenadeById(grenadeId);
    const bodyCol = colm(gr.bodyColor);
    const bandCol = colm(gr.bandColor);
    const steel: Vec3 = [0.68, 0.72, 0.78];
    // Rounded RGN body
    put(U.sphH, x, y, z, yaw, 3.8 * sc, bodyCol, 0, 3.8 * sc, 4.35 * sc, roll, pitch);
    // Glowing equatorial band matching upgrade tier
    put(U.cyl, x, y, z, yaw, 4.18 * sc, bandCol, 0, 1.25 * sc, 4.18 * sc, roll, pitch);
    // Glowing shockwave ring accents on Shockwave / Redwave evolutions
    if (gr.fx === 'shockwave' || gr.fx === 'redwave') {
      put(U.ringE, x, y + 0.1 * sc, z, yaw * 1.4, 4.65 * sc, bandCol, 0, 0.75 * sc);
      put(U.sphE, x, y, z, yaw, 2.0 * sc, bandCol, 0);
    }
    // Fuse neck, lever spoon, and pull-pin ring
    const up = gunLocalToWorld(x, y, z, yaw, pitch, sc, 0, 4.7, 0, roll);
    put(U.cyl, up[0], up[1], up[2], yaw, 1.5 * sc, steel, 0, 2.4 * sc, 1.5 * sc, roll, pitch);
    const topCap = gunLocalToWorld(x, y, z, yaw, pitch, sc, 0, 5.9, 0, roll);
    put(U.box, topCap[0], topCap[1], topCap[2], yaw, 2.4 * sc, steel, 0, 1.1 * sc, 1.6 * sc, roll, pitch);
    const spoon = gunLocalToWorld(x, y, z, yaw, pitch, sc, -3.9, 1.6, 0, roll);
    put(U.box, spoon[0], spoon[1], spoon[2], yaw, 0.85 * sc, gr.fx === 'normal' ? [0.76, 0.72, 0.42] : bandCol, 0, 6.2 * sc, 1.3 * sc, roll, pitch);
    const pin = gunLocalToWorld(x, y, z, yaw, pitch, sc, 2.4, 5.5, 0.5, roll);
    put(U.ringE, pin[0], pin[1], pin[2], yaw, 1.15 * sc, [0.98, 0.88, 0.3], 0, 0.35 * sc);
  }

  function setupProgram(): boolean {
    try {
      GL = glc.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
      if (!GL) return false;
      const sh = (t: number, src: string) => {
        const s = GL!.createShader(t)!;
        GL!.shaderSource(s, src);
        GL!.compileShader(s);
        if (!GL!.getShaderParameter(s, GL!.COMPILE_STATUS)) throw new Error('shader');
        return s;
      };
      GP = GL.createProgram()!;
      GL.attachShader(GP, sh(GL.VERTEX_SHADER, VSH));
      GL.attachShader(GP, sh(GL.FRAGMENT_SHADER, FSH));
      GL.linkProgram(GP);
      if (!GL.getProgramParameter(GP, GL.LINK_STATUS)) throw new Error('link');
      GL.useProgram(GP);
      GB = GL.createBuffer();
      GL.bindBuffer(GL.ARRAY_BUFFER, GB);
      (
        [
          ['p', 3, 0],
          ['n', 3, 12],
          ['c', 4, 24],
        ] as [string, number, number][]
      ).forEach(([n, z, o]) => {
        const l = GL!.getAttribLocation(GP!, n);
        GL!.enableVertexAttribArray(l);
        GL!.vertexAttribPointer(l, z, GL!.FLOAT, false, 40, o);
      });
      ['M', 'eye', 'fog', 'uAlpha', 'uSunDir', 'uSunCol', 'uLight', 'uFogParams'].forEach((n) => {
        GU[n] = GL!.getUniformLocation(GP!, n);
      });
      GL.enable(GL.DEPTH_TEST);
      GL.depthFunc(GL.LEQUAL);
      GL.disable(GL.CULL_FACE);
      buildU();
      return true;
    } catch {
      return false;
    }
  }

  function init(): boolean {
    glc.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      state.ok = false;
    });
    glc.addEventListener('webglcontextrestored', () => {
      state.ok = setupProgram();
    });
    state.ok = setupProgram();
    return state.ok;
  }

  function groundM(stg: number, fpsActive: boolean, weather: WeatherMode): Float32Array {
    const key = `${stg}:${WORLD_W}:${WORLD_H}:${fpsActive ? 1 : 0}:${weather}:real`;
    if (GRM && GRM.k === key) return GRM.m;
    GRM = { k: key, m: buildRealisticMapMesh(stg, WORLD_W, WORLD_H, fpsActive, weather) };
    return GRM.m;
  }

  function skyM(stg: number, fpsActive: boolean, weather: WeatherMode): Float32Array {
    const key = `${stg}:${fpsActive ? 1 : 0}:${weather}:sky`;
    if (SKYM && SKYM.k === key) return SKYM.m;
    SKYM = { k: key, m: buildSkyDomeMesh(stg, fpsActive, weather) };
    return SKYM.m;
  }

  function putAura(
    A: (typeof AU)[number],
    x: number,
    z: number,
    r: number,
    T: number
  ): void {
    const c0 = A.k === 'rainbow' ? col(`hsl(${(T * 90) % 360},90%,60%)`) : colm(A.c || '#fff');
    put(U.discE, x, 0.8, z, 0, r * 2.4, [c0[0] * 0.4, c0[1] * 0.4, c0[2] * 0.4], 0);
    if (A.k === 'flame') {
      for (let j = 0; j < 7; j++) {
        const q = (j / 7) * 6.283 + T * 0.6;
        const h = r * (1.5 + 0.5 * Math.sin(T * 9 + j * 2));
        put(U.coneE, x + Math.cos(q) * r * 1.15, 0, z + Math.sin(q) * r * 1.15, 0, r * 0.42, c0, 0, h);
      }
    }
    if (A.k === 'ring') {
      put(U.ringE, x, 1.2, z, T * 0.5, r * 1.8, c0, 0, 1);
      put(U.ringE, x, 1.6, z, -T * 0.7, r * 1.45, c0, 0, 1);
      for (let j = 0; j < 6; j++) {
        const q = (j / 6) * 6.283 + T;
        put(
          U.boxE,
          x + Math.cos(q) * r * 1.62,
          r * 0.5,
          z + Math.sin(q) * r * 1.62,
          -q,
          r * 0.22,
          c0,
          0,
          r * 0.5 + Math.sin(T * 3 + j) * 2
        );
      }
    }
    if (A.k === 'spark') {
      const f = Math.floor(T * 14);
      for (let j = 0; j < 5; j++) {
        const q = (((f * 37 + j * 71) % 100) / 100) * 6.283;
        const h = r * (1 + ((f * 13 + j * 29) % 7) / 7);
        put(U.boxE, x + Math.cos(q) * r * 1.6, h / 2, z + Math.sin(q) * r * 1.6, q, r * 0.12, c0, 0, h);
      }
    }
    if (A.k === 'orbit' || A.k === 'rainbow') {
      for (let j = 0; j < 6; j++) {
        const q = (j / 6) * 6.283 + T * 1.4;
        const cc = A.k === 'rainbow' ? col(`hsl(${(T * 90 + j * 60) % 360},90%,60%)`) : c0;
        put(U.sphE, x + Math.cos(q) * r * 1.9, r * 0.9 + Math.sin(T * 3 + j) * r * 0.2, z + Math.sin(q) * r * 1.9, 0, r * 0.24, cc, 0);
      }
    }
    if (A.k === 'halo' || A.k === 'rainbow') {
      put(U.ringE, x, r * 2.5, z, T, r * 0.95, c0, 0, 1);
    }
  }

  function putShadowOnFloor(x: number, z: number, radius: number, elevHint: number): void {
    const savedLift = LIFT;
    const floorY = inShowcase ? 0 : getMapFloorHeight(curStg, x, z, elevHint + 10);
    LIFT = 0;
    put(U.disc, x, floorY + 0.42, z, 0, radius, SHC, 0);
    LIFT = savedLift;
  }

  function getGunMuzzleLocal(g: GunDef, barrelIdx = 0, shotCount = 0): [number, number, number] {
    const muzzleX = Math.max(7, g.ml / (g.z || 1));
    let boreY = -(g.muzzleY ?? -2.2);
    let lz = 0;
    if (g.dual) {
      const pickLeft = g.alternateFire ? shotCount % 2 === 1 : barrelIdx % 2 === 0;
      lz = pickLeft ? -5.8 : 5.8;
    } else if (g.id === 4) {
      const upper = g.alternateFire ? shotCount % 2 === 1 : barrelIdx % 2 === 0;
      boreY = upper ? 3.3 : 0.5;
    } else if (g.n.includes('더블')) {
      const pickLeft = g.alternateFire ? shotCount % 2 === 1 : barrelIdx % 2 === 0;
      lz = pickLeft ? -1.2 : 1.2;
    }
    return [muzzleX, boreY, lz];
  }

  function render3DMuzzleFlash(
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    pitch: number,
    vs: number,
    gunRoll: number,
    g: GunDef,
    anim?: WeaponAnimState,
    shotCount = 0,
    recoilVal = 0
  ): void {
    const isFiring = (anim && anim.shotT < 0.085) || recoilVal > 0.032;
    if (!isFiring) return;

    const muzzleX = Math.max(7, g.ml / (g.z || 1));
    const baseBoreY = -(g.muzzleY ?? -2.2);

    const isDual = Boolean(g.dual);
    const isOU = g.id === 4;
    const isDoubleBarrel = !isDual && !isOU && g.n.includes('더블');
    const isAlt = Boolean(g.alternateFire);

    const spawnPoints: [number, number][] = [];
    if (isDual) {
      if (isAlt) {
        spawnPoints.push([baseBoreY, shotCount % 2 === 1 ? -5.8 : 5.8]);
      } else {
        spawnPoints.push([baseBoreY, -5.8], [baseBoreY, 5.8]);
      }
    } else if (isOU) {
      if (isAlt) {
        spawnPoints.push([shotCount % 2 === 1 ? 3.3 : 0.5, 0]);
      } else {
        spawnPoints.push([3.3, 0], [0.5, 0]);
      }
    } else if (isDoubleBarrel) {
      if (isAlt) {
        spawnPoints.push([baseBoreY, shotCount % 2 === 1 ? -1.2 : 1.2]);
      } else {
        spawnPoints.push([baseBoreY, -1.2], [baseBoreY, 1.2]);
      }
    } else {
      spawnPoints.push([baseBoreY, 0]);
    }

    const flashProg = anim ? Math.min(1, Math.max(0, anim.shotT / 0.085)) : 0;
    const flashIntensity = anim ? 1 - flashProg * 0.75 : Math.min(1.2, recoilVal * 2.8);

    for (const [boreY, lz] of spawnPoints) {
      if (g.silenced) {
        putGunSub(
          U.sphE,
          gx, gy, gz, yaw, pitch, vs,
          muzzleX + 0.6, boreY, lz,
          [0.92, 0.52, 0.2],
          0,
          1.4 * vs * flashIntensity, 1.4 * vs * flashIntensity, 1.4 * vs * flashIntensity,
          0,
          gunRoll
        );
        putGunSub(
          U.sph,
          gx, gy, gz, yaw, pitch, vs,
          muzzleX + 1.8, boreY, lz,
          [0.26, 0.27, 0.3],
          0,
          2.2 * vs * flashIntensity, 2.0 * vs * flashIntensity, 2.0 * vs * flashIntensity,
          0,
          gunRoll
        );
      } else {
        const blastScale =
          Math.min(1.8, Math.max(0.8, Math.sqrt((g.d || 30) / 32))) *
          (0.88 + Math.random() * 0.26) *
          flashIntensity;

        putGunSub(
          U.sphE,
          gx, gy, gz, yaw, pitch, vs,
          muzzleX + 0.5, boreY, lz,
          [1.0, 0.99, 0.94],
          0,
          3.4 * vs * blastScale, 3.4 * vs * blastScale, 3.4 * vs * blastScale,
          0,
          gunRoll
        );
        putGunSub(
          U.sphE,
          gx, gy, gz, yaw, pitch, vs,
          muzzleX + 2.2, boreY, lz,
          [1.0, 0.82, 0.22],
          0,
          5.6 * vs * blastScale, 4.6 * vs * blastScale, 4.6 * vs * blastScale,
          0,
          gunRoll
        );
        putGunSub(
          U.sphE,
          gx, gy, gz, yaw, pitch, vs,
          muzzleX + 4.5, boreY, lz,
          [1.0, 0.48, 0.1],
          0,
          8.2 * vs * blastScale, 5.8 * vs * blastScale, 5.8 * vs * blastScale,
          0,
          gunRoll
        );

        for (let k = 0; k < 4; k++) {
          const jetAng = (k * Math.PI) / 2 + Math.PI / 4 + (Math.random() - 0.5) * 0.22;
          const jetLen = (8.5 + Math.random() * 4.5) * vs * blastScale;
          const jetThick = (1.8 + Math.random() * 0.8) * vs * blastScale;
          const offY = Math.sin(jetAng) * (jetLen * 0.45);
          const offZ = Math.cos(jetAng) * (jetLen * 0.45);
          putGunSub(
            U.boxE,
            gx, gy, gz, yaw, pitch, vs,
            muzzleX + 1.2, boreY + offY, lz + offZ,
            [1.0, 0.88, 0.3],
            jetAng,
            jetLen * 0.5, jetThick, jetThick,
            0,
            gunRoll
          );
        }

        putGunSub(
          U.boxE,
          gx, gy, gz, yaw, pitch, vs,
          muzzleX + 6.2, boreY, lz,
          [1.0, 0.72, 0.16],
          0,
          8.5 * vs * blastScale, 1.5 * vs * blastScale, 1.5 * vs * blastScale,
          0,
          gunRoll
        );

        for (let s = 0; s < 5; s++) {
          const sDist = (5.5 + s * 3.6 + Math.random() * 3.2) * vs * blastScale;
          const spreadAng = Math.random() * Math.PI * 2;
          const spreadR = (1.2 + Math.random() * 3.4) * vs * blastScale;
          const sOffY = Math.sin(spreadAng) * spreadR;
          const sOffZ = Math.cos(spreadAng) * spreadR;
          const sparkSize = (1.0 + Math.random() * 1.2) * vs;
          putGunSub(
            U.boxE,
            gx, gy, gz, yaw, pitch, vs,
            muzzleX + sDist, boreY + sOffY, lz + sOffZ,
            [1.0, 0.95, 0.42],
            spreadAng,
            sparkSize, sparkSize, sparkSize,
            0,
            gunRoll
          );
        }

        putGunSub(
          U.sph,
          gx, gy, gz, yaw, pitch, vs,
          muzzleX + 5.2, boreY - 0.4, lz,
          [0.34, 0.35, 0.38],
          0,
          4.8 * vs * blastScale, 4.2 * vs * blastScale, 4.2 * vs * blastScale,
          0,
          gunRoll
        );
      }
    }
  }

  function updateEntityStride(trackId: string | undefined, x: number, z: number, forceMoving?: boolean): { phase: number; amp: number } {
    if (!trackId) return { phase: 0, amp: 0 };
    const prev = moveTrack.get(trackId);
    if (!prev) {
      moveTrack.set(trackId, { x, z, phase: 0, amp: forceMoving ? 1 : 0 });
      return { phase: 0, amp: forceMoving ? 1 : 0 };
    }
    const dist = Math.hypot(x - prev.x, z - prev.z);
    const moved = forceMoving !== undefined ? forceMoving : dist > 0.25;
    if (moved) {
      prev.phase += Math.max(0.22, Math.min(0.85, dist * 0.14));
      prev.amp = Math.min(1, prev.amp + 0.28);
    } else {
      prev.amp = Math.max(0, prev.amp - 0.18);
    }
    prev.x = x;
    prev.z = z;
    return { phase: prev.phase, amp: prev.amp };
  }

  function getThirdPersonGunPose(
    x: number,
    z: number,
    sc: number,
    ang: number,
    pitch: number,
    gi: number,
    T: number,
    anim?: WeaponAnimState,
    elevY = 0
  ) {
    const g = G[gi] || G[0];
    const pose = getGunHandPose(g);
    const yaw = -ang;
    const lw = (lx: number, lz: number) => lw3(x, z, yaw, lx, lz);
    const bob = Math.sin(T * 5.2) * 0.45 * sc;
    const fwdDist = g.dual ? 9.2 * sc : pose.style === 'pistol' ? 9.6 * sc : 7.8 * sc;
    const sideDist = g.dual ? 0 : 5.8 * sc;
    const [gx, gz] = lw(fwdDist, sideDist);
    const gy = (g.dual ? 15.6 : 15.8) * sc + bob + elevY;
    const vs = g.z * sc * 0.92;
    const recOff = anim ? -anim.recoil * 3.2 * vs : 0;
    const gx2 = gx + Math.cos(ang) * recOff;
    const gz2 = gz + Math.sin(ang) * recOff;
    const rWave = anim?.reloading ? Math.sin(anim.reloadT * Math.PI) : 0;
    const gYaw = yaw + rWave * 0.24;
    const gPitch = pitch + rWave * 0.25;
    return { g, yaw, bob, gx2, gy, gz2, gYaw, gPitch, vs };
  }

  function getThirdPersonMuzzleWorld({
    px,
    py,
    pz,
    sc,
    ang,
    pitch = 0,
    gi,
    anim,
    barrelIdx = 0,
    shotCount = 0,
    t = 0,
  }: Parameters<Render3DContext['getThirdPersonMuzzleWorld']>[0]): [number, number, number] {
    const tp = getThirdPersonGunPose(px, py, sc, ang, pitch, gi, t, anim, pz);
    const [mx, my, mz] = getGunMuzzleLocal(tp.g, barrelIdx, shotCount);
    return gunLocalToWorld(tp.gx2, tp.gy, tp.gz2, tp.gYaw, tp.gPitch, tp.vs, mx, my, mz, 0);
  }

  // Articulated Poxel.io-style Voxel Human (boots, animated legs, tactical torso vest, blocky face/head + all 9 skin accessories)
  function putPlayer(
    sk: string,
    au: string,
    gi: number,
    x: number,
    z: number,
    ang: number,
    sc: number,
    T: number,
    anim?: WeaponAnimState,
    withHands = true,
    grade?: WeaponGrade | null,
    pitch = 0,
    trackId?: string,
    forceMoving?: boolean,
    gunSkin?: WeaponSkinId | null,
    meleeSkin?: WeaponSkinId | null,
    hideAura = false
  ): void {
    const S = SK.find((k) => k.id === sk) || SK[0];
    const A = AU.find((k) => k.id === au) || AU[0];
    const g = G[gi] || G[0];
    const r = 13 * sc;
    const yaw = -ang;
    const lw = (lx: number, lz: number) => lw3(x, z, yaw, lx, lz);
    const o = col(S.o);
    const inn = col(S.i || g.c);
    const d = S.d;
    const { phase, amp } = updateEntityStride(trackId, x, z, forceMoving);
    const airborne = LIFT > 2.5;
    const stride = airborne ? 0.55 : Math.sin(phase) * 0.62 * amp;
    const bob = (airborne ? 0 : Math.abs(Math.sin(phase)) * 0.55 * amp) + Math.sin(T * 4.5) * 0.35 * sc;

    if (A.k && !hideAura) putAura(A, x, z, r, T);
    putShadowOnFloor(x, z, r * 1.12, LIFT);

    // 1. Boots & Articulated Legs (Poxel.io blocky two-tone trousers & tactical boots)
    const pantsCol: Vec3 =
      d === 'ninja'
        ? [0.1, 0.11, 0.15]
        : d === 'robot'
        ? [0.34, 0.39, 0.46]
        : d === 'astro'
        ? [0.82, 0.85, 0.9]
        : d === 'skull'
        ? [0.16, 0.16, 0.2]
        : d === 'crown'
        ? [0.46, 0.34, 0.12]
        : [inn[0] * 0.58 + 0.08, inn[1] * 0.58 + 0.08, inn[2] * 0.62 + 0.1];
    const bootCol: Vec3 =
      d === 'crown' ? [0.76, 0.58, 0.18] : d === 'astro' ? [0.64, 0.68, 0.74] : [0.14, 0.15, 0.19];
    const hipY = 9.8 * sc + bob;
    for (const side of [-1, 1] as const) {
      const legPitch = side * stride + (airborne ? (side < 0 ? 0.18 : -0.22) : 0);
      const legSin = Math.sin(legPitch);
      const legCos = Math.cos(legPitch);
      const legCenter = 3.0 * sc;
      const bootCenter = 7.9 * sc;
      const [llx, llz] = lw(legSin * legCenter, side * 2.9 * sc);
      put(
        U.box,
        llx,
        hipY - legCos * legCenter,
        llz,
        yaw,
        5.2 * sc,
        pantsCol,
        0,
        6.0 * sc,
        5.2 * sc,
        0,
        legPitch
      );
      const [blx, blz] = lw(legSin * bootCenter + 0.45 * sc, side * 2.9 * sc);
      put(
        U.box,
        blx,
        Math.max(1.8 * sc, hipY - legCos * bootCenter),
        blz,
        yaw,
        5.8 * sc,
        bootCol,
        0,
        3.8 * sc,
        5.5 * sc,
        0,
        legPitch
      );
    }

    // 2. Tactical Belt & Buckle (chunky Poxel.io waist)
    put(U.box, x, 10.6 * sc + bob, z, yaw, 7.6 * sc, [0.12, 0.13, 0.17], 0, 1.9 * sc, 11.8 * sc);
    const [bkx, bkz] = lw(3.95 * sc, 0);
    put(U.box, bkx, 10.6 * sc + bob, bkz, yaw, 0.9 * sc, d === 'crown' ? [1, 0.84, 0.35] : [0.75, 0.78, 0.84], 0, 1.4 * sc, 2.8 * sc);

    // 3. Chunky Blocky Torso + Tactical Vest + Shoulder Pads + Backpack
    const torsoCol: Vec3 =
      d === 'robot' || d === 'astro' || d === 'ninja' || d === 'crown'
        ? o
        : [inn[0] * 0.92 + 0.04, inn[1] * 0.92 + 0.04, inn[2] * 0.92 + 0.04];
    const vestCol: Vec3 =
      d === 'ninja'
        ? [0.18, 0.2, 0.26]
        : d === 'skull'
        ? [0.22, 0.22, 0.26]
        : d === 'crown'
        ? [0.95, 0.74, 0.16]
        : [o[0] * 0.85, o[1] * 0.85, o[2] * 0.85];
    put(U.box, x, 15.0 * sc + bob, z, yaw, 7.4 * sc, torsoCol, 0, 7.8 * sc, 11.6 * sc);
    // Chest armor vest plate
    put(U.box, x, 15.3 * sc + bob, z, yaw, 8.0 * sc, vestCol, 0, 5.6 * sc, 10.4 * sc);
    // Chest accent stripe / robot core
    const [chx, chz] = lw(4.15 * sc, 0);
    if (d === 'robot') {
      put(U.boxE, chx, 15.7 * sc + bob, chz, yaw, 0.9 * sc, [0.28, 0.86, 1.0], 0, 2.4 * sc, 2.6 * sc);
    } else {
      put(U.box, chx, 15.6 * sc + bob, chz, yaw, 0.7 * sc, inn, 0, 2.8 * sc, 4.2 * sc);
    }
    // Back pack / oxygen tank
    const [bpx, bpz] = lw(-4.8 * sc, 0);
    if (d === 'astro') {
      for (const side of [-1, 1]) {
        const [tx, tz] = lw(-5.0 * sc, side * 2.4 * sc);
        put(U.box, tx, 15.1 * sc + bob, tz, yaw, 2.8 * sc, [0.85, 0.88, 0.94], 0, 6.5 * sc, 3.0 * sc);
      }
    } else {
      put(U.box, bpx, 14.9 * sc + bob, bpz, yaw, 2.8 * sc, [0.18, 0.2, 0.25], 0, 5.6 * sc, 6.8 * sc);
    }
    // Shoulder pauldrons
    for (const side of [-1, 1]) {
      const [spx, spz] = lw(0, side * 6.9 * sc);
      put(U.box, spx, 17.5 * sc + bob, spz, yaw, 5.2 * sc, vestCol, 0, 3.4 * sc, 3.0 * sc);
    }

    // 4. Neck & Blocky Voxel Head
    put(U.box, x, 19.5 * sc + bob, z, yaw, 3.0 * sc, d === 'robot' ? inn : [0.88, 0.72, 0.58], 0, 1.6 * sc, 3.0 * sc);
    const headY = 24.1 * sc + bob;
    const headCol: Vec3 =
      d === 'ninja' || d === 'robot' || d === 'astro' || d === 'skull' || d === 'cat'
        ? inn
        : [0.95, 0.8, 0.66];
    put(U.box, x, headY, z, yaw, 8.6 * sc, headCol, 0, 8.4 * sc, 8.6 * sc);

    // Hair / Tactical Helmet / Hood top cap
    if (!d || d === 'crown') {
      const capCol: Vec3 = d === 'crown' ? [0.95, 0.76, 0.18] : [o[0] * 0.72, o[1] * 0.72, o[2] * 0.75];
      put(U.box, x, headY + 3.4 * sc, z, yaw, 9.0 * sc, capCol, 0, 2.4 * sc, 9.0 * sc);
      const [hbx, hbz] = lw(-1.1 * sc, 0);
      put(U.box, hbx, headY + 0.6 * sc, hbz, yaw, 7.2 * sc, capCol, 0, 5.6 * sc, 9.0 * sc);
    }

    // Crisp Voxel Eyes & Skin-Specific Head Details
    if (d !== 'skull' && d !== 'robot' && d !== 'astro') {
      const [fx, fz] = lw(4.36 * sc, 0);
      if (d === 'ninja') {
        // Exposed eye slit band on ninja hood
        put(U.box, fx, headY + 0.4 * sc, fz, yaw, 0.4 * sc, [0.92, 0.78, 0.64], 0, 2.2 * sc, 6.4 * sc);
      }
      for (const k of [-1, 1]) {
        const [ex, ez] = lw(4.42 * sc, k * 1.9 * sc);
        const [px, pz] = lw(4.52 * sc, k * 1.75 * sc);
        put(U.box, ex, headY + 0.35 * sc, ez, yaw, 0.45 * sc, WH, 0, 1.55 * sc, 1.7 * sc);
        put(U.box, px, headY + 0.3 * sc, pz, yaw, 0.48 * sc, BLK, 0, 1.15 * sc, 0.95 * sc);
      }
    }
    if (d === 'ninja') {
      // Red voxel headband + trailing back knot
      put(U.box, x, headY + 2.55 * sc, z, yaw, 9.1 * sc, [0.84, 0.22, 0.24], 0, 1.5 * sc, 9.1 * sc);
      for (const side of [-1, 1]) {
        const [kx, kz] = lw(-4.9 * sc, side * 1.1 * sc);
        put(U.box, kx, headY + 1.8 * sc, kz, yaw, 2.6 * sc, [0.84, 0.22, 0.24], 0, 1.0 * sc, 1.1 * sc, 0, side * 0.28);
      }
    }
    if (d === 'robot') {
      const [vx, vz] = lw(4.42 * sc, 0);
      put(U.boxE, vx, headY + 0.4 * sc, vz, yaw, 0.7 * sc, [0.28, 0.86, 0.98], 0, 2.3 * sc, 6.6 * sc);
      put(U.box, x, headY + 5.6 * sc, z, yaw, 0.9 * sc, [0.42, 0.48, 0.54], 0, 3.2 * sc, 0.9 * sc);
      put(U.boxE, x, headY + 7.4 * sc, z, yaw, 1.5 * sc, [0.95, 0.28, 0.28], 0, 1.5 * sc, 1.5 * sc);
    }
    if (d === 'astro') {
      // Full white astronaut helmet shell + glowing dark glass visor
      put(U.box, x, headY + 0.2 * sc, z, yaw, 9.4 * sc, [0.92, 0.94, 0.98], 0, 9.0 * sc, 9.4 * sc);
      const [vx, vz] = lw(4.62 * sc, 0);
      put(U.box, vx, headY + 0.1 * sc, vz, yaw, 0.9 * sc, [0.08, 0.14, 0.3], 0, 4.8 * sc, 7.0 * sc);
      const [gx, gz] = lw(5.05 * sc, -1.6 * sc);
      put(U.boxE, gx, headY + 1.1 * sc, gz, yaw, 0.3 * sc, [0.55, 0.82, 1.0], 0, 1.2 * sc, 2.1 * sc);
    }
    if (d === 'skull') {
      for (const k of [-1, 1]) {
        const [ex, ez] = lw(4.42 * sc, k * 2.0 * sc);
        put(U.box, ex, headY + 0.5 * sc, ez, yaw, 0.55 * sc, BLK, 0, 2.1 * sc, 2.1 * sc);
      }
      const [nx, nz] = lw(4.44 * sc, 0);
      put(U.box, nx, headY - 1.2 * sc, nz, yaw, 0.55 * sc, BLK, 0, 1.3 * sc, 1.1 * sc);
      for (let t = -2; t <= 2; t++) {
        const [tx, tz] = lw(4.44 * sc, t * 1.1 * sc);
        put(U.box, tx, headY - 2.9 * sc, tz, yaw, 0.55 * sc, t % 2 === 0 ? [0.94, 0.94, 0.92] : BLK, 0, 1.1 * sc, 0.85 * sc);
      }
    }
    if (d === 'crown') {
      put(U.box, x, headY + 4.9 * sc, z, yaw, 8.8 * sc, [1, 0.82, 0.32], 0, 1.6 * sc, 8.8 * sc);
      for (let j = 0; j < 4; j++) {
        const sx = (j < 2 ? -1 : 1) * 3.1 * sc;
        const sz = (j % 2 === 0 ? -1 : 1) * 3.1 * sc;
        const [cx, cz] = lw(sx, sz);
        put(U.box, cx, headY + 6.5 * sc, cz, yaw, 1.8 * sc, [1, 0.86, 0.38], 0, 2.0 * sc, 1.8 * sc);
      }
      const [gx, gz] = lw(4.5 * sc, 0);
      put(U.boxE, gx, headY + 5.1 * sc, gz, yaw, 0.5 * sc, [0.22, 0.9, 0.65], 0, 1.2 * sc, 1.4 * sc);
    }
    if (d === 'cat') {
      for (const k of [-1, 1]) {
        const [ex, ez] = lw(0.3 * sc, k * 2.8 * sc);
        put(U.box, ex, headY + 5.2 * sc, ez, yaw, 2.2 * sc, inn, 0, 2.4 * sc, 2.2 * sc);
        const [ix, iz] = lw(1.0 * sc, k * 2.8 * sc);
        put(U.box, ix, headY + 5.0 * sc, iz, yaw, 1.0 * sc, [0.98, 0.65, 0.72], 0, 1.4 * sc, 1.1 * sc);
      }
      const [nx, nz] = lw(4.45 * sc, 0);
      put(U.box, nx, headY - 1.1 * sc, nz, yaw, 0.6 * sc, [0.98, 0.58, 0.66], 0, 0.9 * sc, 1.3 * sc);
    }

    // 5. Shoulders, Equipped Weapon (Gun or Melee) & Muzzle Flash
    const [lsx, lsz] = lw(-0.2 * sc, -7.2 * sc);
    const [rsx, rsz] = lw(-0.2 * sc, 7.2 * sc);
    const leftShoulder: Vec3 = [lsx, 17.2 * sc + bob, lsz];
    const rightShoulder: Vec3 = [rsx, 17.2 * sc + bob, rsz];
    const tp = getThirdPersonGunPose(x, z, sc, ang, pitch, gi, T, anim, 0);
    const effGunSkin = gunSkin ?? anim?.gunSkin ?? null;
    const effMeleeSkin = meleeSkin ?? anim?.meleeSkin ?? null;
    const showMelee = !!(anim && (anim.activeSlot === 'melee' || anim.meleeSwingT > 0));
    if (showMelee && anim) {
      const mw = getMeleeById(anim.meleeId);
      const ms = mw.z * sc * 0.95;
      let mYaw = yaw;
      let mPitch = 0.28;
      let mRoll = 0.2;
      let handDetach3p = 0;
      let handOpen3p = 0;
      let gripX = 5.2;
      let gripY = -0.8;
      let handFlipRoll = 0;
      if (mw.id === 'balisong') {
        const bPose = computeBalisongPose(
          anim.meleeDrawT || 0,
          anim.meleeTrickT || 0,
          anim.meleeSwingT || 0,
          anim.meleeCombo || 0,
          undefined,
          anim.meleeRecoverT || 0,
          anim.meleeGrip || 'normal',
          anim.meleeTrickKind || 0
        );
        mYaw = yaw - bPose.wholeYaw;
        mPitch = 0.24 + bPose.wholePitch;
        mRoll = 0.16 + bPose.wholeRoll;
        handDetach3p = bPose.handDetach || 0;
        handOpen3p = bPose.handOpen || 0;
        putArticulatedBalisong(
          tp.gx2 + Math.cos(ang) * bPose.offX * 0.28,
          tp.gy + bPose.offY * 0.35,
          tp.gz2 + Math.sin(ang) * bPose.offX * 0.28,
          mYaw,
          mPitch,
          mRoll,
          ms,
          bPose,
          effMeleeSkin
        );
        gripX = 5.8 + bPose.handTilt * 3.0;
        gripY = -0.6;
        handFlipRoll = bPose.handTilt * 0.45;
      } else {
        const swingAng = anim.meleeSwingT > 0 ? Math.sin(anim.meleeSwingT * Math.PI) * 1.45 - 0.5 : 0;
        mYaw = yaw - swingAng;
        mPitch = anim.meleeSwingT > 0 ? 0.35 - anim.meleeSwingT * 0.7 : 0.28;
        put(meleeMesh(mw.id, effMeleeSkin), tp.gx2, tp.gy, tp.gz2, mYaw, ms, null, 0, undefined, undefined, mRoll, mPitch);
      }
      if (withHands) {
        const armScale3d = 0.74 * sc;
        const knifeHandR = gunLocalToWorld(tp.gx2, tp.gy, tp.gz2, mYaw, mPitch, ms, gripX, gripY, 0.8, mRoll);
        const catchHandR = gunLocalToWorld(tp.gx2, tp.gy + handOpen3p * 1.2 * sc, tp.gz2, yaw, 0.35 + handOpen3p * 0.3, ms, 5.4, -0.5, 0.8, 0.1);
        const handR: Vec3 = [
          knifeHandR[0] + (catchHandR[0] - knifeHandR[0]) * handDetach3p,
          knifeHandR[1] + (catchHandR[1] - knifeHandR[1]) * handDetach3p,
          knifeHandR[2] + (catchHandR[2] - knifeHandR[2]) * handDetach3p,
        ];
        const armYawR = Math.atan2(-(handR[2] - rightShoulder[2]), handR[0] - rightShoulder[0]);
        const armPitchR = Math.atan2(handR[1] - rightShoulder[1], Math.hypot(handR[0] - rightShoulder[0], handR[2] - rightShoulder[2]));
        const wristYawR = lerpAngle(mYaw, yaw, handDetach3p);
        const wristPitchR = mPitch * (1 - handDetach3p) + (0.35 + handOpen3p * 0.3) * handDetach3p;
        putShoulderArm(rightShoulder, handR, lerpAngle(wristYawR, armYawR, 0.4), armPitchR * 0.6 + wristPitchR * 0.4, 0.06 + handFlipRoll * (1 - handDetach3p * 0.6), armScale3d, o, inn, false, d);

        const [lgx, lgz] = lw(7.8 * sc, -7.6 * sc);
        const handL: Vec3 = [lgx, 13.6 * sc + bob, lgz];
        const armYawL = Math.atan2(-(handL[2] - leftShoulder[2]), handL[0] - leftShoulder[0]);
        const armPitchL = Math.atan2(handL[1] - leftShoulder[1], Math.hypot(handL[0] - leftShoulder[0], handL[2] - leftShoulder[2]));
        putShoulderArm(leftShoulder, handL, lerpAngle(yaw, armYawL, 0.4), armPitchL, 0.14, armScale3d, o, inn, true, d);
      }
    } else if (anim?.activeSlot === 'grenade') {
      const thT = anim.grenadeThrowT || 0;
      const aimHold = anim.grenadeAiming ? 0.78 : 0;
      const pull = Math.max(aimHold, thT > 0 ? Math.sin(Math.min(1, thT) * Math.PI) : 0);
      const gpx = tp.gx2 - Math.cos(ang) * pull * 4.5 * sc;
      const gpy = tp.gy + pull * 3.5 * sc;
      const gpz = tp.gz2 - Math.sin(ang) * pull * 4.5 * sc;
      if ((anim.grenadeCount ?? 1) > 0 || thT > 0) {
        putGrenadeModel(anim.grenadeId, gpx, gpy, gpz, yaw + T * 0.4, 0.25 - pull * 0.5, 0.15, 0.58 * sc);
      }
      if (withHands) {
        const armScale3d = 0.74 * sc;
        const handR: Vec3 = [gpx, gpy - 0.8 * sc, gpz];
        const armYawR = Math.atan2(-(handR[2] - rightShoulder[2]), handR[0] - rightShoulder[0]);
        const armPitchR = Math.atan2(handR[1] - rightShoulder[1], Math.hypot(handR[0] - rightShoulder[0], handR[2] - rightShoulder[2]));
        putShoulderArm(rightShoulder, handR, lerpAngle(yaw, armYawR, 0.45), armPitchR, 0.15, armScale3d, o, inn, false, d);
        const handL: Vec3 = [
          x + Math.cos(ang - 0.45) * 8.5 * sc,
          14.8 * sc + bob,
          z + Math.sin(ang - 0.45) * 8.5 * sc,
        ];
        const armYawL = Math.atan2(-(handL[2] - leftShoulder[2]), handL[0] - leftShoulder[0]);
        const armPitchL = Math.atan2(handL[1] - leftShoulder[1], Math.hypot(handL[0] - leftShoulder[0], handL[2] - leftShoulder[2]));
        putShoulderArm(leftShoulder, handL, lerpAngle(yaw, armYawL, 0.4), armPitchL, 0.1, armScale3d, o, inn, true, d);
      }
    } else {
      putAnimatedGun(gi, tp.gx2, tp.gy, tp.gz2, tp.gYaw, tp.gPitch, tp.vs, null, anim, 0, grade, effGunSkin);
      if (withHands) {
        putMcHands(gi, o, inn, tp.gx2, tp.gy, tp.gz2, tp.gYaw, tp.gPitch, tp.vs, anim, d, 0, leftShoulder, rightShoulder, sc);
      }
      render3DMuzzleFlash(tp.gx2, tp.gy, tp.gz2, tp.gYaw, tp.gPitch, tp.vs, 0, g, anim, anim?.shotCount || 0, anim?.recoil || 0);
    }
  }

  function putEnemy(e: EnemyEntity, T: number): void {
    const r = e.r * ES;
    const x = e.x;
    const z = e.y;
    const a = e.a || 0;
    const yaw = -a;
    const fl = e.f > 0;
    const c = colm(e.c);
    const sh = e.sh;
    const ph = e.ph || 0;
    const lw = (lx: number, lz: number) => lw3(x, z, yaw, lx, lz);
    const savedLift = LIFT;
    LIFT = e.z || 0;
    putShadowOnFloor(x, z, r * 1.15, LIFT);
    let eh = r * 1.05;
    if (sh === 'tri') {
      put(U.wedge, x, r * 0.85, z, yaw, r, c, fl, r * 0.8);
      eh = r * 1.1;
    } else if (sh === 'box') {
      put(U.box, x, r * 0.8, z, 0, r * 2, c, fl, r * 1.6);
      put(U.box, x, r * 0.4, z, 0, r * 2.06, [0.35, 0.36, 0.42], fl, r * 0.34);
      eh = r * 1.25;
    } else if (sh === 'hex') {
      put(U.hex, x, 0, z, 0, r * 1.1, c, fl, r * 1.7);
      eh = r * 1.3;
    } else if (sh === 'wing') {
      const b = Math.sin(T * 18 + ph);
      const by = r * 1.4 + Math.sin(T * 4 + ph) * 2;
      put(U.sph, x, by, z, yaw, r * 0.75, c, fl);
      for (const k of [-1, 1]) {
        const [wx, wz] = lw(0, k * r * 0.95);
        put(U.box, wx, by + r * 0.2, wz, yaw, r * 0.8, c, fl, r * 0.1, r * 1.1, k * (0.35 + 0.5 * b));
      }
      eh = by + r * 0.1;
    } else if (sh === 'ghost') {
      const bob = Math.sin(T * 4 + ph) * 2;
      put(U.cone, x, bob, z, 0, r * 1.0, c, fl, r * 1.8);
      put(U.sph, x, r * 1.4 + bob, z, yaw, r * 0.9, c, fl);
      eh = r * 1.5 + bob;
    } else if (sh === 'spike') {
      put(U.spk, x, r, z, T * 0.5 + ph, r, c, fl);
      eh = r * 1.05;
    } else if (sh === 'blob') {
      const q = 0.78 + 0.1 * Math.sin(T * 5 + ph);
      put(U.sph, x, r * q, z, yaw, r * 1.1, c, fl, r * q, r * 1.1);
      eh = r * q * 1.1;
    } else if (sh === 'star') {
      put(U.star, x, r * 0.9, z, T * 1.5, r * 1.3, c, fl, r * 1.2);
      eh = r * 1.0;
    } else if (sh === 'drop') {
      put(U.cone, x, r * 0.3, z, 0, r * 0.9, c, fl, r * (1.7 + 0.2 * Math.sin(T * 10 + ph)));
      put(U.sph, x, r * 0.85, z, yaw, r * 0.9, c, fl);
      eh = r * 0.9;
    } else {
      put(U.sph, x, r, z, yaw, r, c, fl);
    }
    if (e.hn) {
      for (const k of [-1, 1]) {
        const [hx, hz] = lw(r * 0.1, k * r * 0.55);
        put(U.cone, hx, r * 1.55, hz, 0, r * 0.28, [0.91, 0.88, 0.81], 0, r * 0.65);
      }
    }
    if (sh !== 'star' && sh !== 'spike') {
      for (const k of [-1, 1]) {
        const [ex, ez] = lw(r * 0.78, k * r * 0.3);
        put(U.box, ex, eh, ez, yaw, r * 0.16, BLK, 0, r * 0.2, r * 0.16);
      }
    }
    LIFT = savedLift;
  }

  function putBoss(e: EnemyEntity): void {
    const r = e.r * ES;
    const x = e.x;
    const z = e.y;
    const yaw = -(e.a || 0);
    const fl = e.f > 0;
    const c = colm(e.c);
    const gi = e.gi ?? 0;
    const savedLift = LIFT;
    LIFT = e.z || 0;
    putShadowOnFloor(x, z, r * 1.25, LIFT);
    put(U.sphH, x, r * 0.95, z, yaw, r, c, fl, r * 0.9);
    for (const k of [-1, 1]) {
      const [hx, hz] = lw3(x, z, yaw, r * 0.15, k * r * 0.58);
      put(U.cone, hx, r * 1.5, hz, 0, r * 0.32, [0.92, 0.9, 0.85], 0, r * 0.75);
      const [ex, ez] = lw3(x, z, yaw, r * 0.86, k * r * 0.36);
      const [px, pz] = lw3(x, z, yaw, r * 1.03, k * r * 0.36);
      put(U.sph, ex, r * 1.1, ez, 0, r * 0.2, WH, 0);
      put(U.sphL, px, r * 1.1, pz, 0, r * 0.1, BLK, 0);
    }
    const [gx, gz] = lw3(x, z, yaw, r * 0.7, r * 0.95);
    putAnimatedGun(gi, gx, r * 0.85, gz, yaw, 0, (G[gi]?.z || 0.85) * 2.2, null);
    LIFT = savedLift;
  }

  function computeViewmodelTransform(
    P: PlayerState,
    PZ: number,
    RC: number,
    adsAmt: number,
    sprintAmt: number,
    W: number,
    H: number,
    T: number,
    isMoving: boolean,
    anim?: WeaponAnimState
  ) {
    const g = G[P.tier] || G[0];
    const a = P.ang;
    const pitch = Math.max(-1.15, Math.min(1.15, P.pitch || 0));
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const fx = Math.cos(a) * cp;
    const fy = sp;
    const fz = Math.sin(a) * cp;
    const rx = -Math.sin(a);
    const rz = Math.cos(a);
    const ux = -Math.cos(a) * sp;
    const uy = cp;
    const uz = -Math.sin(a) * sp;

    const pose = getGunHandPose(g);
    const isDual = pose.style === 'dual';
    const zScale = g.z || 0.85;
    const sizeDelta = zScale - 0.85;
    const hipRight = isDual ? 0 : Math.min(6.4, Math.max(4.4, (W / Math.max(1, H)) * 6.8));
    const stanceRight = isDual ? 0 : pose.style === 'rocket' ? 1.0 : pose.style === 'pistol' ? -0.4 : 0;
    const stanceUp = pose.style === 'rocket' ? 1.8 : pose.style === 'heavy' ? -0.9 : 0;
    const stanceFwd = pose.style === 'pistol' ? -1.2 : pose.style === 'smg' ? -0.7 : isDual ? -0.9 : 0;
    const sizeFwd = Math.max(-4.2, Math.min(5.2, sizeDelta * 6.4));
    const sizeUp = Math.max(-1.0, Math.min(1.4, -sizeDelta * 1.3));

    const vs = g.z * 0.34;
    const adsEase = adsAmt * adsAmt * (3 - 2 * adsAmt);
    const hipRightOff = isDual ? 0 : hipRight + stanceRight - sprintAmt * (1 - adsEase) * 2.2;
    const hipUpOff = -7.2 + stanceUp + sizeUp - sprintAmt * (1 - adsEase) * 1.6;
    let adsUpOff = hipUpOff * 0.34;
    if (!isDual && !g.scoped) {
      const iron = computeIronSightLocal({
        parts: g.a,
        cat: g.cat,
        mech: g.mech,
        ml: g.ml,
        z: g.z || 1,
        dual: g.dual,
        gatling: g.gatling,
        hasSlide: g.cat === '자동 권총' || g.cat === '기관 권총',
      });
      if (iron) {
        adsUpOff = -iron.frontY * vs;
      }
    }

    const rightOff = isDual ? 0 : hipRightOff * (1 - adsEase);
    const upOff = hipUpOff * (1 - adsEase) + adsUpOff * adsEase;
    const fwdBase = 19.5 + stanceFwd + sizeFwd - adsEase * (3.1 - Math.max(0, sizeDelta) * 0.9);

    const bobAmp = isMoving ? (sprintAmt > 0.5 ? 1.35 : 0.72) * (1 - adsEase * 0.95) : 0.16 * (1 - adsEase * 0.94);
    const bobSpeed = sprintAmt > 0.5 ? 13 : 8;
    const bobY = Math.sin(T * bobSpeed) * bobAmp;
    const bobX = Math.cos(T * (bobSpeed * 0.5)) * bobAmp * 0.55;

    const recVal = anim ? anim.recoil : RC * 10;
    const isHeavyKick = g.mech === 'bolt' || g.mech === 'rocket' || g.cat === '산탄총' || g.cat === '저격소총' || g.cat === '반자동저격소총';
    const isMedKick = g.cat === '리볼버' || g.cat === '중화기' || g.cat === '경기관총' || g.cat === '지정사수소총' || g.cat === '자동저격소총';
    const kickBackAmp = isHeavyKick ? 8.2 : isMedKick ? 6.0 : g.cat === '소총' || g.cat === '분대지원화기' ? 4.8 : 3.9;
    const kickPitchAmp = isHeavyKick ? 0.36 : isMedKick ? 0.25 : g.cat === '소총' || g.cat === '분대지원화기' ? 0.19 : 0.15;
    const rec = recVal * kickBackAmp * (1 - adsEase * 0.35);
    const kickPitch = recVal * kickPitchAmp * (1 - adsEase * 0.28);
    const recSideDir = ((anim?.shotCount || 0) % 2 === 0 ? 1 : -1);
    const recRoll = recVal * (isHeavyKick ? 0.11 : 0.065) * recSideDir * (1 - adsEase * 0.85);
    const boltTilt = anim ? anim.handReach * 0.12 : 0;

    const ey = 17 + PZ;
    const px = P.x + fx * (fwdBase - rec) + rx * (rightOff + bobX) + ux * (upOff + bobY);
    const py = ey + fy * (fwdBase - rec) + uy * (upOff + bobY);
    const pz = P.y + fz * (fwdBase - rec) + rz * (rightOff + bobX) + uz * (upOff + bobY);

    const rp = anim?.reloading ? getReloadMagPose(anim.reloadT, getGunMagWell(g).dir, getReloadMode(g), g.id) : null;
    const rTilt = rp ? rp.gunTilt : 0;
    const rBump = rp ? rp.gunBumpY : 0;
    const rRoll = (rp ? rp.gunRoll : 0) + recRoll;
    const rPitchExtra = rp ? rp.gunPitchExtra : 0;
    const yawTilt = -a + sprintAmt * (1 - adsAmt) * 0.38 - boltTilt + rTilt * 0.48 + recVal * 0.032 * recSideDir;
    const pitchTilt = pitch + kickPitch - sprintAmt * (1 - adsAmt) * 0.24 + rTilt * 0.16 + rPitchExtra - rBump * 0.028;
    const rShiftRight = -rTilt * 2.0;
    const rShiftUp = rTilt * 1.9 - rBump * 0.42;
    const rpx = px + rx * rShiftRight + ux * rShiftUp;
    const rpy = py + uy * rShiftUp;
    const rpz = pz + rz * rShiftRight + uz * rShiftUp;
    return { g, a, pitch, fx, fy, fz, rx, rz, ux, uy, uz, ey, px, py, pz, rpx, rpy, rpz, yawTilt, pitchTilt, rRoll, vs, hipRight, bobX, bobY };
  }

  function getViewmodelMuzzleWorld({
    P,
    PZ,
    RC,
    adsAmt,
    sprintAmt,
    W,
    H,
    t,
    isMoving,
    anim,
    barrelIdx = 0,
    shotCount = 0,
  }: Parameters<Render3DContext['getViewmodelMuzzleWorld']>[0]): [number, number, number] {
    const vm = computeViewmodelTransform(P, PZ, RC, adsAmt, sprintAmt, W, H, t, isMoving, anim);
    if (vm.g.scoped && adsAmt > 0.74) {
      return [P.x + vm.fx * 12, vm.ey + vm.fy * 12 - 0.6, P.y + vm.fz * 12];
    }
    const [mx, my, mz] = getGunMuzzleLocal(vm.g, barrelIdx, shotCount);
    return gunLocalToWorld(vm.rpx, vm.rpy, vm.rpz, vm.yawTilt, vm.pitchTilt, vm.vs, mx, my, mz, vm.rRoll);
  }

  function putViewmodel(
    P: PlayerState,
    EQ: { s: string; a: string },
    PZ: number,
    RC: number,
    adsAmt: number,
    sprintAmt: number,
    W: number,
    H: number,
    T: number,
    isMoving: boolean,
    anim?: WeaponAnimState,
    grade?: WeaponGrade | null,
    gunSkin?: WeaponSkinId | null,
    meleeSkin?: WeaponSkinId | null
  ): void {
    const vm = computeViewmodelTransform(P, PZ, RC, adsAmt, sprintAmt, W, H, T, isMoving, anim);
    const { g, a, pitch, fx, fy, fz, rx, rz, ux, uy, uz, ey, px, py, pz, rpx, rpy, rpz, yawTilt, pitchTilt, rRoll, vs, hipRight, bobX, bobY } = vm;
    if (g.scoped && adsAmt > 0.74) return;

    const S = SK.find((k) => k.id === EQ.s) || SK[0];
    const skinCol = col(S.o);
    const sleeveCol = col(S.i || g.c);

    // Camera-anchored human left and right shoulder sockets below/outside FOV edges
    const leftShoulder: Vec3 = [
      P.x + fx * 3.2 - rx * 10.6 - ux * 8.5,
      ey + fy * 3.2 - uy * 8.5,
      P.y + fz * 3.2 - rz * 10.6 - uz * 8.5,
    ];
    const rightShoulder: Vec3 = [
      P.x + fx * 3.2 + rx * 10.6 - ux * 8.5,
      ey + fy * 3.2 - uy * 8.5,
      P.y + fz * 3.2 + rz * 10.6 - uz * 8.5,
    ];

    const effGunSkin = gunSkin ?? anim?.gunSkin ?? null;
    const effMeleeSkin = meleeSkin ?? anim?.meleeSkin ?? null;
    const showMelee = !!(anim && (anim.activeSlot === 'melee' || anim.meleeSwingT > 0));
    if (showMelee && anim) {
      const mw = getMeleeById(anim.meleeId);
      const sw = anim.meleeSwingT;
      const dtT = anim.meleeDrawT || 0;
      const trT = anim.meleeTrickT || 0;
      const rcT = anim.meleeRecoverT || 0;
      const ms = mw.z * 0.42;
      const meleeRightBase = Math.max(4.6, hipRight * 0.78);

      if (mw.id === 'balisong') {
        const grip = anim.meleeGrip || 'normal';
        const trickKind = anim.meleeTrickKind || 0;
        const bPose = computeBalisongPose(dtT, trT, sw, anim.meleeCombo || 0, undefined, rcT, grip, trickKind);
        const mYaw = -a + bPose.wholeYaw;
        const mPitch = pitch + 0.18 + bPose.wholePitch;
        const mRoll = -0.18 + bPose.wholeRoll;
        const fShift = 15.2 + bPose.offX;
        const rShift = meleeRightBase * 0.88 + bPose.offZ + bobX;
        const uShift = -4.6 + bPose.offY + bobY;
        const mpx = P.x + fx * fShift + rx * rShift + ux * uShift;
        const mpy = ey + fy * fShift + uy * uShift;
        const mpz = P.y + fz * fShift + rz * rShift + uz * uShift;
        putArticulatedBalisong(mpx, mpy, mpz, mYaw, mPitch, mRoll, ms, bPose, effMeleeSkin);

        // Anchor right hand cleanly: tracks bolster during spins, or stays poised below/ready during aerial throws
        const detach = bPose.handDetach || 0;
        const open = bPose.handOpen || 0;
        const inFlip = (dtT > 0.22 && dtT < 0.72) || (trT > 0.18 && trT < 0.84) || (rcT > 0.05 && rcT < 0.65);
        const isIdleReverse = grip === 'reverse' && sw === 0 && trT === 0 && dtT === 0 && rcT === 0;
        const handGripX = inFlip ? 9.2 : isIdleReverse ? 7.2 : 5.6;
        const handGripY = inFlip ? -0.2 : isIdleReverse ? 0.15 : -0.6;
        const knifeHandR = gunLocalToWorld(mpx, mpy, mpz, mYaw, mPitch, ms, handGripX, handGripY, 0.9, mRoll);

        const hf = 15.2 + bPose.offX * (1 - detach) + open * 1.1;
        const hr = meleeRightBase * 0.88 + bPose.offZ * (1 - detach) + bobX;
        const hu = -4.6 + bPose.offY * (1 - detach) + open * 0.65 + bobY;
        const hAnchorX = P.x + fx * hf + rx * hr + ux * hu;
        const hAnchorY = ey + fy * hf + uy * hu;
        const hAnchorZ = P.y + fz * hf + rz * hr + uz * hu;
        const catchYaw = -a + 0.12;
        const catchPitch = pitch + 0.36 + open * 0.26;
        const catchRoll = -0.28 + open * 0.38;
        const catchHandR = gunLocalToWorld(hAnchorX, hAnchorY, hAnchorZ, catchYaw, catchPitch, ms, 5.8, -0.4, 0.9, catchRoll);

        const handR: Vec3 = [
          knifeHandR[0] + (catchHandR[0] - knifeHandR[0]) * detach,
          knifeHandR[1] + (catchHandR[1] - knifeHandR[1]) * detach,
          knifeHandR[2] + (catchHandR[2] - knifeHandR[2]) * detach,
        ];
        const wYaw = lerpAngle(mYaw, catchYaw, detach);
        const wPitch = mPitch * (1 - detach) + catchPitch * detach;
        const wRoll = mRoll * (1 - detach) + catchRoll * detach;
        const armYawR = Math.atan2(-(handR[2] - rightShoulder[2]), handR[0] - rightShoulder[0]);
        const armPitchR = Math.atan2(handR[1] - rightShoulder[1], Math.hypot(handR[0] - rightShoulder[0], handR[2] - rightShoulder[2]));
        putShoulderArm(
          rightShoulder,
          handR,
          lerpAngle(wYaw, armYawR, 0.36),
          armPitchR * 0.52 + wPitch * 0.48 + bPose.handTilt * 0.18 * (1 - detach * 0.6),
          wRoll * 0.55 - 0.12 + bPose.handTilt * 0.35 * (1 - detach * 0.6),
          0.4,
          skinCol,
          sleeveCol,
          false,
          S.d
        );

        const swingProg = sw > 0 ? Math.sin(sw * Math.PI) : 0;
        const guardFwd = 12.2 - swingProg * 1.1 + (trT > 0 ? Math.sin(trT * Math.PI) * 1.4 : 0);
        const handL: Vec3 = [
          P.x + fx * guardFwd - rx * (6.5 + bobX * 0.5) + ux * (-5.1 + bobY * 0.7 + (trT > 0 ? Math.sin(trT * Math.PI) * 0.8 : 0)),
          ey + fy * guardFwd + uy * (-5.1 + bobY * 0.7 + (trT > 0 ? Math.sin(trT * Math.PI) * 0.8 : 0)),
          P.y + fz * guardFwd - rz * (6.5 + bobX * 0.5) + uz * (-5.1 + bobY * 0.7 + (trT > 0 ? Math.sin(trT * Math.PI) * 0.8 : 0)),
        ];
        const armYawL = Math.atan2(-(handL[2] - leftShoulder[2]), handL[0] - leftShoulder[0]);
        const armPitchL = Math.atan2(handL[1] - leftShoulder[1], Math.hypot(handL[0] - leftShoulder[0], handL[2] - leftShoulder[2]));
        putShoulderArm(leftShoulder, handL, lerpAngle(-a + 0.35, armYawL, 0.35), armPitchL, 0.18, 0.4, skinCol, sleeveCol, true, S.d);
      } else {
        const swingProg = sw > 0 ? Math.sin(sw * Math.PI) : 0;
        const drawRaise = dtT > 0 ? Math.sin(dtT * Math.PI) * 0.45 : 0;
        const trickSpin = trT > 0 ? Math.sin(trT * Math.PI * 2) * (mw.id === 'karambit' ? 1.8 : 0.45) : 0;
        const rcTwirl = rcT > 0 ? Math.sin(rcT * Math.PI) * (mw.id === 'karambit' ? 2.1 : 0.35) : 0;
        const mYaw = -a + swingProg * 1.45 - 0.15 + (trT > 0 ? Math.sin(trT * Math.PI) * 0.4 : 0);
        const mPitch = pitch + 0.65 - sw * 1.35 - (dtT > 0 ? (1 - dtT) * 0.65 : 0) + (trT > 0 ? Math.sin(trT * Math.PI) * 0.35 : 0) - (rcT > 0 ? (1 - rcT) * 0.35 : 0);
        const mRoll = -0.35 + swingProg * 0.8 + drawRaise + trickSpin + rcTwirl;
        const mpx = P.x + fx * (15.5 + swingProg * 5.2) + rx * (meleeRightBase - swingProg * 7.5 + bobX) + ux * (-5.2 - swingProg * 1.5 - (dtT > 0 ? (1 - dtT) * 3.0 : 0) + bobY);
        const mpy = ey + fy * (15.5 + swingProg * 5.2) + uy * (-5.2 - swingProg * 1.5 - (dtT > 0 ? (1 - dtT) * 3.0 : 0) + bobY);
        const mpz = P.y + fz * (15.5 + swingProg * 5.2) + rz * (meleeRightBase - swingProg * 7.5 + bobX) + uz * (-5.2 - swingProg * 1.5 - (dtT > 0 ? (1 - dtT) * 3.0 : 0) + bobY);
        put(meleeMesh(mw.id, effMeleeSkin), mpx, mpy, mpz, mYaw, ms, null, 0, undefined, undefined, mRoll, mPitch);

        const handR = gunLocalToWorld(mpx, mpy, mpz, mYaw, mPitch, ms, 4.8, -0.8, 0.9, mRoll);
        const armYawR = Math.atan2(-(handR[2] - rightShoulder[2]), handR[0] - rightShoulder[0]);
        const armPitchR = Math.atan2(handR[1] - rightShoulder[1], Math.hypot(handR[0] - rightShoulder[0], handR[2] - rightShoulder[2]));
        putShoulderArm(rightShoulder, handR, lerpAngle(mYaw, armYawR, 0.38), armPitchR * 0.55 + mPitch * 0.45, mRoll - 0.12, 0.4, skinCol, sleeveCol, false, S.d);

        const guardFwd = 12.5 - swingProg * 1.2;
        const handL: Vec3 = [
          P.x + fx * guardFwd - rx * (6.6 + bobX * 0.5) + ux * (-5.0 + bobY * 0.7),
          ey + fy * guardFwd + uy * (-5.0 + bobY * 0.7),
          P.y + fz * guardFwd - rz * (6.6 + bobX * 0.5) + uz * (-5.0 + bobY * 0.7),
        ];
        const armYawL = Math.atan2(-(handL[2] - leftShoulder[2]), handL[0] - leftShoulder[0]);
        const armPitchL = Math.atan2(handL[1] - leftShoulder[1], Math.hypot(handL[0] - leftShoulder[0], handL[2] - leftShoulder[2]));
        putShoulderArm(leftShoulder, handL, lerpAngle(-a + 0.35, armYawL, 0.35), armPitchL, 0.18, 0.4, skinCol, sleeveCol, true, S.d);
      }
    } else if (anim?.activeSlot === 'grenade') {
      const thT = anim.grenadeThrowT || 0;
      const aimHold = anim.grenadeAiming ? 0.78 : 0;
      const pull = Math.max(aimHold, thT > 0 ? Math.sin(Math.min(1, thT) * Math.PI) : 0);
      const fShift = 15.2 - pull * 4.5 + (thT > 0.5 ? (thT - 0.5) * 14 : 0);
      const rShift = Math.max(5.2, hipRight * 0.85) + bobX;
      const uShift = -4.2 + pull * 2.2 + bobY + Math.sin(T * 2.4) * 0.2;
      const gpx = P.x + fx * fShift + rx * rShift + ux * uShift;
      const gpy = ey + fy * fShift + uy * uShift;
      const gpz = P.y + fz * fShift + rz * rShift + uz * uShift;
      const gYaw = -a - 0.15 + Math.sin(T * 1.4) * 0.08;
      const gPitch = pitch + 0.18 - pull * 0.65;
      const gRoll = -0.15 + pull * 0.35;
      const hasCount = (anim.grenadeCount ?? 1) > 0;
      if (hasCount) {
        putGrenadeModel(anim.grenadeId, gpx, gpy, gpz, gYaw, gPitch, gRoll, 0.48);
      }
      const handR: Vec3 = [gpx - ux * 1.6, gpy - uy * 1.6, gpz - uz * 1.6];
      const armYawR = Math.atan2(-(handR[2] - rightShoulder[2]), handR[0] - rightShoulder[0]);
      const armPitchR = Math.atan2(handR[1] - rightShoulder[1], Math.hypot(handR[0] - rightShoulder[0], handR[2] - rightShoulder[2]));
      putShoulderArm(rightShoulder, handR, lerpAngle(gYaw, armYawR, 0.4), armPitchR * 0.5 + gPitch * 0.5, gRoll, 0.4, skinCol, sleeveCol, false, S.d);
      const handL: Vec3 = [
        P.x + fx * (12.0 + pull * 2.4) - rx * (6.2 - pull * 2.8 + bobX * 0.5) + ux * (-4.9 + bobY * 0.6 + pull * 1.1),
        ey + fy * (12.0 + pull * 2.4) + uy * (-4.9 + bobY * 0.6 + pull * 1.1),
        P.y + fz * (12.0 + pull * 2.4) - rz * (6.2 - pull * 2.8 + bobX * 0.5) + uz * (-4.9 + bobY * 0.6 + pull * 1.1),
      ];
      const armYawL = Math.atan2(-(handL[2] - leftShoulder[2]), handL[0] - leftShoulder[0]);
      const armPitchL = Math.atan2(handL[1] - leftShoulder[1], Math.hypot(handL[0] - leftShoulder[0], handL[2] - leftShoulder[2]));
      putShoulderArm(leftShoulder, handL, lerpAngle(-a + 0.35, armYawL, 0.35), armPitchL, 0.16, 0.4, skinCol, sleeveCol, true, S.d);
    } else {
      putAnimatedGun(P.tier, rpx, rpy, rpz, yawTilt, pitchTilt, vs, null, anim, rRoll, grade, effGunSkin);
      putMcHands(P.tier, skinCol, sleeveCol, rpx, rpy, rpz, yawTilt, pitchTilt, vs, anim, S.d, rRoll, leftShoulder, rightShoulder);
      render3DMuzzleFlash(rpx, rpy, rpz, yawTilt, pitchTilt, vs, rRoll, g, anim, anim?.shotCount ?? P.shotCount ?? 0, RC);
    }

    // Subtle FPS aura motes around weapon/wrist perimeter so equipped auras show in 1st-person view
    const A = AU.find((k) => k.id === EQ.a);
    if (A && A.k) {
      const baseC = A.k === 'rainbow' ? col(`hsl(${(T * 110) % 360},90%,60%)`) : colm(A.c || '#fff');
      const count = A.k === 'spark' ? 4 : 5;
      for (let j = 0; j < count; j++) {
        const q = T * (A.k === 'spark' ? 5.5 : 2.1) + (j / count) * 6.283;
        const radR = 2.6 + (j % 2) * 1.1;
        const mF = Math.cos(q) * 3.5;
        const mR = Math.sin(q) * radR * (1 - adsAmt * 0.45);
        const mU = Math.sin(q * 1.7 + j) * 1.3 - 0.8;
        const mc = A.k === 'rainbow' ? col(`hsl(${(T * 110 + j * 72) % 360},90%,62%)`) : baseC;
        const mx = px + fx * mF + rx * mR + ux * mU;
        const my = py + fy * mF + uy * mU;
        const mz = pz + fz * mF + rz * mR + uz * mU;
        if (A.k === 'flame') put(U.coneE, mx, my - 0.3, mz, 0, 0.34, mc, 0, 0.85);
        else if (A.k === 'ring' || A.k === 'spark') put(U.boxE, mx, my, mz, q, 0.28, mc, 0, 0.55);
        else put(U.sphE, mx, my, mz, 0, 0.32, mc, 0);
      }
    }
  }

  function projectScreen(x: number, y: number, h: number, W: number, H: number): { x: number; y: number } | null {
    if (!state.vp) return { x, y };
    const p = pj(state.vp, x, h, y);
    if (p[2] <= 0.5) return null;
    return { x: (p[0] * 0.5 + 0.5) * W, y: (1 - (p[1] * 0.5 + 0.5)) * H };
  }

  function drawWorld({
    ctx,
    W,
    H,
    stg,
    fpsActive,
    P,
    EQ,
    PZ,
    RC,
    adsAmt,
    sprintAmt,
    t,
    isMoving,
    E,
    B,
    EB,
    O,
    F,
    SH,
    SM,
    SB,
    DB,
    AQ,
    allies,
    anim,
    gunGrades,
    weaponSkins,
    drawHUD,
    overlayHUD,
    names,
    effectScale = 1,
    grenadeAim = null,
    spectateCam = null,
    weather = 'clear',
  }: Parameters<Render3DContext['drawWorld']>[0]): void {
    if (!GL || !state.ok) return;
    fgFrameTime = t;
    curStg = stg;
    inShowcase = false;
    const st = ST[stg - 1] || ST[0];
    const atmo = getWeatherAtmosphere(st.theme, weather);
    const pal = atmo.pal;
    let eye: Vec3;
    const g = G[P.tier] || G[0];
    const playerGrade = gunGrades?.[getGunGradeKey(g)] || null;
    const playerGunSkin = getEquippedSkinFromMap(weaponSkins, getGunSkinKey(g)) ?? anim?.gunSkin ?? null;
    const playerMeleeSkin = getEquippedSkinFromMap(weaponSkins, getMeleeSkinKey(anim?.meleeId || 'm9')) ?? anim?.meleeSkin ?? null;
    const effectiveFps = fpsActive || Boolean(spectateCam?.active);
    let skyVP: Float32Array | null = null;
    const worldFar = effectiveFps
      ? Math.min(MAX_VIEW_DISTANCE, atmo.farClip)
      : Math.min(MAX_VIEW_DISTANCE + 420, atmo.farClip + 420);

    if (spectateCam?.active) {
      ES = 1.35;
      const a = spectateCam.ang;
      const pitch = Math.max(-1.15, Math.min(1.15, spectateCam.pitch || 0));
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const ey = spectateCam.eyeZ;
      eye = [spectateCam.eyeX, ey, spectateCam.eyeY];
      const baseFov = W >= H ? 1.15 : 1.55;
      const fov = Math.max(0.35, Math.min(1.65, baseFov));
      const camRoll = spectateCam.showViewmodel ? 0 : (spectateCam.roll || 0);
      const viewMat = rollView(
        camRoll,
        look(eye[0], ey, eye[2], eye[0] + Math.cos(a) * cp, ey + sp, eye[2] + Math.sin(a) * cp)
      );
      state.vp = mm(persp(fov, W / H, 0.6, worldFar), viewMat);
      const skyView = rollView(camRoll, look(0, ey, 0, Math.cos(a) * cp, ey + sp, Math.sin(a) * cp));
      skyVP = mm(persp(fov, W / H, 0.6, 5200), skyView);
    } else if (fpsActive) {
      ES = 1.35;
      const a = P.ang;
      const pitch = Math.max(-1.15, Math.min(1.15, P.pitch || 0));
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const ey = 17 + PZ;
      eye = [P.x, ey, P.y];
      const baseFov = W >= H ? 1.15 : 1.55;
      const zoomFactor = g.scoped ? 1 - 0.62 * adsAmt : 1 - 0.34 * adsAmt;
      const sprintBoost = 0.09 * sprintAmt * (1 - adsAmt);
      const fov = Math.max(0.32, Math.min(1.85, baseFov * zoomFactor + sprintBoost));
      state.vp = mm(
        persp(fov, W / H, 0.6, worldFar),
        look(P.x, ey, P.y, P.x + Math.cos(a) * cp, ey + sp, P.y + Math.sin(a) * cp)
      );
      skyVP = mm(
        persp(fov, W / H, 0.6, 5200),
        look(0, ey, 0, Math.cos(a) * cp, ey + sp, Math.sin(a) * cp)
      );
    } else {
      ES = 1;
      camX += (P.x - camX) * 0.14;
      camZ += (P.y - camZ) * 0.14;
      const hg = W < 640 ? 520 : 590;
      const dz = hg / Math.tan(1.06);
      eye = [camX, hg, camZ + dz];
      const fov3d = 0.8 * (1 - 0.14 * adsAmt) + 0.04 * sprintAmt;
      state.vp = mm(persp(fov3d, W / H, 10, worldFar), look(eye[0], eye[1], eye[2], camX, 0, camZ));
    }

    state.active = true;
    GL.disable(GL.SCISSOR_TEST);
    GL.viewport(0, 0, glc.width, glc.height);
    const fc: Vec3 = effectiveFps
      ? pal.fog
      : [
          pal.outerGround[0] * 0.45 + pal.fog[0] * 0.55,
          pal.outerGround[1] * 0.45 + pal.fog[1] * 0.55,
          pal.outerGround[2] * 0.45 + pal.fog[2] * 0.55,
        ];
    GL.clearColor(fc[0], fc[1], fc[2], 1);
    GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);

    // Pass 0: Render origin-centered atmospheric sky dome so sky & horizon never clip into half-map fog
    if (effectiveFps && skyVP) {
      const skym = skyM(stg, true, weather);
      if (skym.length > 0) {
        VN = 0;
        V.set(skym, 0);
        VN = skym.length;
        setShaderEnv(pal.sunDir, pal.sunCol, [0.46, 0.6], [99999, 1000, 0, 0]);
        GL.depthMask(false);
        flush(skyVP, [0, eye[1], 0], fc);
        GL.depthMask(true);
        GL.clear(GL.DEPTH_BUFFER_BIT);
      }
    }

    // Configure weather/time lighting & fog cutoff (strictly <= half map from player)
    const fogStart = effectiveFps ? atmo.fogStart : Math.max(760, atmo.fogStart + 260);
    const fogSpan = effectiveFps ? atmo.fogSpan : Math.max(580, atmo.fogSpan - 160);
    setShaderEnv(
      pal.sunDir,
      pal.sunCol,
      [atmo.ambient, atmo.litScale],
      [fogStart, fogSpan, atmo.fogMax, effectiveFps ? atmo.pointLightRange : atmo.pointLightRange * 2.1]
    );

    VN = 0;
    const gm = groundM(stg, effectiveFps, weather);
    V.set(gm, 0);
    VN = gm.length;

    // Animated glowing yellow jump pads next to tall structures
    const jPads = getStageStructures(stg).jumpPads;
    for (let j = 0; j < jPads.length; j++) {
      const jp = jPads[j];
      const pulse = 0.92 + Math.sin(t * 7.5 + j * 1.4) * 0.1;
      put(U.ringE, jp.x, jp.y + 4.8, jp.z, t * 2.1 + j, jp.r * 0.92 * pulse, [1.0, 0.94, 0.12], 0, 1);
      for (let k = 0; k < 2; k++) {
        const ph = (t * 1.35 + k * 0.5 + j * 0.23) % 1;
        const ry = jp.y + 5.0 + ph * 34;
        const rs = jp.r * (0.82 - ph * 0.34);
        const fade = 1 - ph * 0.7;
        put(U.ringE, jp.x, ry, jp.z, -t * 2.6 + k, rs, [1.0 * fade, 0.92 * fade, 0.18 * fade], 0, 1);
      }
    }

    // Distant culling beyond MAX_VIEW_DISTANCE + padding so hidden units cannot poke past fog
    const cullLimitSq = (atmo.sightLimit + 260) * (atmo.sightLimit + 260);
    const refX = spectateCam?.active ? spectateCam.eyeX : P.x;
    const refZ = spectateCam?.active ? spectateCam.eyeY : P.y;

    for (const o of O) {
      if ((o.x - refX) * (o.x - refX) + (o.y - refZ) * (o.y - refZ) > cullLimitSq) continue;
      put(U.sphE, o.x, 6 + Math.sin(t * 6 + o.x) * 1.5, o.y, 0, 4.5, ORB3, 0);
    }
    for (const e of E) {
      if ((e.x - refX) * (e.x - refX) + (e.y - refZ) * (e.y - refZ) > cullLimitSq) continue;
      if (e.boss) putBoss(e);
      else putEnemy(e, t);
    }
    for (const b of B) {
      const c = colm(b.c);
      const glow: Vec3 = [Math.min(1, c[0] * 1.45 + 0.2), Math.min(1, c[1] * 1.45 + 0.2), Math.min(1, c[2] * 1.45 + 0.2)];
      const hSpd = Math.hypot(b.vx, b.vy);
      const ang = hSpd > 0.01 ? Math.atan2(b.vy, b.vx) : P.ang;
      const yaw = -ang;
      const bPitch = b.pitch ?? Math.atan2(b.vz ?? 0, Math.max(1, hSpd));
      const cp = Math.cos(bPitch);
      const sp = Math.sin(bPitch);
      const fx = Math.cos(ang) * cp;
      const fz = Math.sin(ang) * cp;
      const by = Math.max(0.8, b.z ?? 12);
      const kind = b.kind || 'bullet';
      const pShape = b.projShape;
      if (pShape && pShape !== 'auto') {
        const pCol = b.projColor || b.c;
        putCustomProjectile(
          pShape,
          pCol,
          b.projScale ?? 1,
          b.projSpin ?? 0,
          b.projParts,
          b.x,
          by,
          b.y,
          yaw,
          bPitch,
          t,
          b.w,
          b.grenadeId
        );
        if (b.projTrail && b.projTrail !== 'none' && effectScale >= 0.45 && b.trail && b.trail.length > 1) {
          const trailCol: Vec3 =
            b.projTrail === 'flame'
              ? [1, 0.48, 0.14]
              : b.projTrail === 'ice'
              ? [0.42, 0.88, 1]
              : b.projTrail === 'smoke'
              ? [0.58, 0.62, 0.68]
              : b.projTrail === 'spark'
              ? [1, 0.9, 0.35]
              : colm(pCol);
          const stepT = effectScale < 0.75 ? 2 : 1;
          for (let j = 0; j < b.trail.length; j += stepT) {
            const tp = b.trail[j];
            const frac = (j + 1) / b.trail.length;
            const trSize = (0.7 + frac * 1.4) * Math.min(2.2, b.projScale ?? 1);
            put(U.sphE, tp.x, Math.max(0.8, tp.z ?? by), tp.y, 0, trSize, trailCol, 0);
          }
        }
      } else if (kind === 'missile') {
        put(U.canister, b.x, by, b.y, yaw, 17, [0.85, 0.88, 0.9], 0, 4.4, 4.4, 0, bPitch);
        put(U.warhead, b.x + fx * 8.5, by + sp * 8.5, b.y + fz * 8.5, yaw, 7, [0.88, 0.24, 0.18], 0, 4.2, 4.2, 0, bPitch);
        put(U.box, b.x - fx * 6.5, by - sp * 6.5, b.y - fz * 6.5, yaw, 3.6, [0.22, 0.25, 0.3], 0, 6.2, 1.1, 0, bPitch);
        put(U.box, b.x - fx * 6.5, by - sp * 6.5, b.y - fz * 6.5, yaw, 3.6, [0.22, 0.25, 0.3], 0, 1.1, 6.2, 0, bPitch);
        put(U.sphE, b.x - fx * 10, by - sp * 10, b.y - fz * 10, 0, 2.2 + Math.sin(t * 45) * 0.7, [0.6, 0.92, 1], 0);
      } else if (kind === 'rocket') {
        const rs = 1.08;
        put(U.rpgRocket, b.x, by, b.y, yaw, rs, null, 0, rs, rs, t * 5.2, bPitch);
        const flamePulse = 0.86 + Math.sin(t * 58 + b.x * 0.1) * 0.26;
        put(U.rpgFlame, b.x, by, b.y, yaw, rs * flamePulse, null, 0, rs * (0.9 + flamePulse * 0.2), rs * (0.9 + flamePulse * 0.2), t * 9, bPitch);
      } else if (kind === 'grenade') {
        if (b.isRgn) {
          putGrenadeModel(b.grenadeId, b.x, by, b.y, yaw + t * 10, bPitch + t * 8, t * 7, 0.58);
        } else {
          put(U.canister, b.x, by, b.y, yaw + t * 8, 5.2, [0.35, 0.42, 0.26], 0, 2.6, 2.6, t * 4, bPitch);
          put(U.sphE, b.x + fx * 2.2, by + sp * 2.2, b.y + fz * 2.2, 0, 1.4, [0.95, 0.78, 0.25], 0);
        }
      } else if (kind === 'sniper') {
        put(U.bolt, b.x, by, b.y, yaw, Math.max(24, b.w * 6.2), [0.95, 0.98, 1], 0, b.w * 1.15, b.w * 1.15, 0, bPitch);
        if (effectScale >= 0.55 && b.trail && b.trail.length > 1) {
          const stepT = effectScale < 0.8 ? 3 : 2;
          for (let j = 0; j < b.trail.length; j += stepT) {
            const tp = b.trail[j];
            put(U.sphE, tp.x, Math.max(0.8, tp.z ?? 12), tp.y, 0, 0.8 + (j / b.trail.length) * 0.8, [0.75, 0.92, 1], 0);
          }
        }
      } else if (kind === 'tracer') {
        const len = b.tracer ? 26 : 16;
        const colT: Vec3 = b.tracer ? [1, 0.84, 0.28] : glow;
        put(U.capsule, b.x, by, b.y, yaw, len, colT, 0, b.w * 1.15, b.w * 1.15, 0, bPitch);
      } else if (kind === 'rifle') {
        put(U.bolt, b.x, by, b.y, yaw, Math.max(16, b.w * 4.5), glow, 0, b.w * 1.1, b.w * 1.1, 0, bPitch);
      } else if (kind === 'slug') {
        put(U.capsule, b.x, by, b.y, yaw, Math.max(8, b.w * 2.8), glow, 0, b.w * 1.35, b.w * 1.35, 0, bPitch);
      } else if (kind === 'ball') {
        put(U.sph, b.x, by, b.y, 0, b.w * 1.25, [0.42, 0.44, 0.48], 0);
      } else {
        put(U.bolt, b.x, by, b.y, yaw, Math.max(11, b.w * 3.8), glow, 0, b.w * 1.05, b.w * 1.05, 0, bPitch);
      }
    }
    if (SB) {
      for (const sb of SB) {
        const fade = sb.life < 0.45 ? Math.max(0, sb.life / 0.45) : 1;
        if (fade <= 0.04) continue;
        const sc = colm(sb.c);
        const metalCol: Vec3 = [
          Math.min(1, sc[0] * 0.65 + 0.38),
          Math.min(1, sc[1] * 0.62 + 0.3),
          Math.min(1, sc[2] * 0.45 + 0.14),
        ];
        const surfY = (sb.z ?? 0) <= 0.6 ? 0 : sb.z;
        put(U.disc, sb.x, surfY + 0.28, sb.y, 0, Math.max(1.2, sb.w * 0.62) * fade, SHC, 0);
        if (sb.kind === 'ball') {
          put(U.sph, sb.x, Math.max(surfY + 0.5, surfY + sb.w * 0.42 * fade), sb.y, 0, sb.w * 1.05 * fade, [0.42, 0.44, 0.48], 0);
        } else {
          const cp = Math.cos(sb.pitch);
          const sp = Math.sin(sb.pitch);
          const fx = Math.cos(sb.yaw) * cp;
          const fz = Math.sin(sb.yaw) * cp;
          const len = (sb.kind === 'sniper' ? 9.5 : sb.kind === 'rifle' || sb.kind === 'tracer' ? 7.2 : 5.4) * fade;
          const stickBack = len * 0.3;
          put(
            U.warhead,
            sb.x - fx * stickBack,
            Math.max(surfY + 0.65, surfY - sp * stickBack + 0.35),
            sb.y - fz * stickBack,
            -sb.yaw,
            len,
            metalCol,
            0,
            Math.max(0.9, sb.w * 0.85) * fade,
            Math.max(0.9, sb.w * 0.85) * fade,
            0,
            sb.pitch
          );
        }
      }
    }
    for (const q of EB) put(U.sphE, q.x, 12, q.y, 0, 5.5, [1, 0.3, 0.4], 0);
    for (const s of SM) {
      const k = Math.max(0, Math.min(1, s.life / (s.maxLife || 0.5)));
      const rad = s.r * (0.45 + (1 - k) * 0.85);
      const sc = colm(s.c);
      put(U.sph, s.x, Math.max(1.5, s.z), s.y, 0, rad, [sc[0] * (0.45 + 0.55 * k), sc[1] * (0.45 + 0.55 * k), sc[2] * (0.45 + 0.55 * k)], 0);
    }
    for (const f of F) {
      const maxT = f.maxT || 0.45;
      const prog = Math.max(0, Math.min(1, 1 - f.t / maxT));
      const inv = 1 - prog;
      const seed = f.seed || 1;
      const fxType = f.fx || 'normal';
      const fyCenter = Math.max(4, f.z ?? 10);
      if (fxType === 'shockwave' || fxType === 'redwave') {
        const isRed = fxType === 'redwave';
        const waveCol: Vec3 = isRed ? [1.0, 0.14, 0.16] : [0.18, 0.74, 1.0];
        const coreCol: Vec3 = isRed ? [1.0, 0.55, 0.45] : [0.7, 0.94, 1.0];
        // Expanding ground shockwave rings
        const rk = Math.min(1, prog / 0.85);
        put(U.ringE, f.x, 1.8, f.y, seed, f.r * (0.2 + rk * 0.95), waveCol, 0, 1.2);
        if (isRed) {
          put(U.ringE, f.x, 3.2, f.y, -seed, f.r * (0.12 + rk * 0.82), coreCol, 0, 0.95);
        }
        // Bright brief core flash
        if (prog < 0.35) {
          const fc = 1 - prog / 0.35;
          put(U.sphE, f.x, fyCenter, f.y, 0, f.r * (isRed ? 0.34 : 0.28) * fc, coreCol, 0);
        }
        continue;
      }
      // Expanding thin blast shockwave
      if (prog < 0.72) {
        const rk = prog / 0.72;
        put(U.ringE, f.x, 1.5, f.y, seed, f.r * (0.28 + rk * 0.92), [1, 0.76 * (1 - rk * 0.5), 0.32 * (1 - rk)], 0, 1);
      }
      // Bright brief initial core flash
      if (prog < 0.3) {
        const fc = (1 - prog / 0.3);
        put(U.sphE, f.x, fyCenter, f.y, 0, f.r * 0.38 * (0.6 + prog * 1.4) * fc, [1, 0.95, 0.75], 0);
      }
      // Multi-lobe billowing fireball -> rising dark smoke (scaled to device tier)
      const lobeCount = effectScale < 0.55 ? 3 : effectScale < 0.8 ? 5 : 7;
      for (let j = 0; j < lobeCount; j++) {
        const a = seed * 3.1 + j * 1.15 + Math.sin(seed + j) * 0.35;
        const dist = f.r * (0.12 + prog * (0.36 + (j % 3) * 0.14));
        const px = f.x + Math.cos(a) * dist;
        const pz = f.y + Math.sin(a) * dist;
        const py = 5 + prog * (16 + (j % 4) * 9);
        const rad = f.r * (0.18 + Math.sin(Math.min(1, prog * 1.25) * Math.PI * 0.85) * 0.24) * inv * 1.35;
        if (rad <= 0.8) continue;
        if (prog < 0.45) {
          const hot = 1 - prog / 0.45;
          put(U.sphE, px, py, pz, 0, rad, [1, 0.38 + hot * 0.48, 0.1 + hot * 0.25], 0);
        } else {
          const smk = 0.2 + 0.18 * inv;
          put(U.sph, px, py, pz, 0, rad * 1.05, [smk, smk * 0.96, smk * 0.98], 0);
        }
      }
      // Flying embers/sparks
      const sparkCount = effectScale < 0.55 ? 2 : effectScale < 0.8 ? 4 : 6;
      for (let j = 0; j < sparkCount; j++) {
        const a = seed * 5.7 + j * 1.047;
        const spDist = f.r * (0.18 + prog * (0.95 + (j % 2) * 0.3));
        const sy = Math.max(1.5, 8 + prog * 28 * (1 - prog) * 3.2);
        put(
          U.boxE,
          f.x + Math.cos(a) * spDist,
          sy,
          f.y + Math.sin(a) * spDist,
          -a,
          Math.max(0.8, 3.4 * inv),
          [1, 0.78 * inv + 0.2, 0.2],
          0,
          Math.max(0.8, 2.2 * inv),
          Math.max(0.8, 2.2 * inv)
        );
      }
    }
    for (const sh of SH) {
      put(U.box, sh.x, Math.max(0.8, sh.z), sh.y, sh.rot, 2.2, colm(sh.c), 0, 0.9, 0.9);
    }
    if (DB) {
      for (const d of DB) {
        const fade = d.restTime > 2.0 ? Math.max(0, 1 - (d.restTime - 2.0) / 0.35) : 1;
        if (fade <= 0.02) continue;
        const dc = colm(d.c);
        if (effectScale >= 0.7) {
          const shRad = Math.max(1.8, Math.max(d.sx, d.sz) * 0.72 * fade);
          put(U.disc, d.x, 0.35, d.y, 0, shRad, SHC, 0);
        }
        const mesh = d.shape === 'wedge' ? U.wedge : d.shape === 'sph' ? U.sphL : U.box;
        const mul = d.shape === 'wedge' ? 0.65 : d.shape === 'sph' ? 0.55 : 1;
        put(
          mesh,
          d.x,
          Math.max(d.sy * 0.45 * fade, d.z),
          d.y,
          d.ry,
          d.sx * fade * mul,
          dc,
          0,
          d.sy * fade * mul,
          d.sz * fade * mul,
          d.rx,
          d.rz
        );
      }
    }
    for (const b of AQ) put(U.sphE, b.x, 12, b.y, 0, 3.2, colm(b.c), 0);
    for (const p of allies) {
      if (spectateCam?.active && spectateCam.hidePeerId && p.peer === spectateCam.hidePeerId) continue;
      const q = p.presence;
      const ax = (q.x ?? 0.5) * WORLD_W;
      const ay = (q.y ?? 0.5) * WORLD_H;
      if ((ax - refX) * (ax - refX) + (ay - refZ) * (ay - refZ) > cullLimitSq) continue;
      const az = Math.max(0, q.pz ?? 0);
      LIFT = az;
      const isStealth = Boolean(q.stealth);
      if (q.rmode === 'pvp' && !isStealth) {
        const ringCol: [number, number, number] = q.invuln
          ? [0.3, 0.85, 1]
          : q.team === 'blue'
          ? [0.23, 0.55, 1.0]
          : q.team === 'red'
          ? [1.0, 0.25, 0.28]
          : [1, 0.25, 0.35];
        put(U.ringE, ax, 1.4, ay, t * 1.4, effectiveFps ? 22 : 16, ringCol, 0, 1);
      }
      putPlayer(
        q.sk || 'base',
        q.au || 'none',
        G[q.g ?? 0] ? q.g ?? 0 : 0,
        ax,
        ay,
        +(q.a ?? 0),
        (effectiveFps ? 1.35 : 1) * (isStealth ? 0.86 : 1),
        t,
        undefined,
        true,
        q.wg || null,
        +(q.pitch ?? 0),
        p.peer,
        undefined,
        undefined,
        undefined,
        isStealth
      );
      LIFT = 0;
    }
    if (!effectiveFps) {
      LIFT = PZ;
      putPlayer(EQ.s, EQ.a, P.tier, P.x, P.y, P.ang, 1, t, anim, true, playerGrade, P.pitch || 0, 'local', isMoving, playerGunSkin, playerMeleeSkin);
      LIFT = 0;
    }

    // Hold-to-aim RGN grenade trajectory arc & landing ring
    if (grenadeAim) {
      const aimCol = colm(grenadeAim.color);
      const pts = grenadeAim.points;
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const pulse = 0.8 + Math.sin(t * 9 - i * 0.65) * 0.22;
        const rad = (0.9 + (i / Math.max(1, pts.length)) * 0.65) * pulse;
        put(U.sphE, pt.x, Math.max(1.2, pt.z), pt.y, 0, rad, aimCol, 0);
      }
      const imp = grenadeAim.impact;
      const iy = Math.max(1.2, imp.z + 1.0);
      const ringPulse = 0.96 + Math.sin(t * 7.5) * 0.04;
      put(U.ringE, imp.x, iy, imp.y, t * 1.8, grenadeAim.radius * ringPulse, aimCol, 0, 1.4);
      put(U.ringE, imp.x, iy + 0.5, imp.y, -t * 2.4, Math.max(14, grenadeAim.radius * 0.22), [1, 1, 1], 0, 1.1);
      put(U.sphE, imp.x, iy + 1.2, imp.y, 0, 3.6 + Math.sin(t * 10) * 0.7, aimCol, 0);
    }

    // 3D dynamic rain streaks & splash rings around the player in Rain mode
    if (atmo.rainIntensity > 0) {
      const rCol: Vec3 = [0.76, 0.86, 0.96];
      const dropCount = effectScale < 0.55 ? 45 : 88;
      for (let i = 0; i < dropCount; i++) {
        const ang = (i * 2.39996) % 6.2832;
        const rad = 28 + ((i * 73) % 520);
        const rx = refX + Math.cos(ang) * rad;
        const rz = refZ + Math.sin(ang) * rad;
        const cycle = (t * 2.15 + (i * 0.137)) % 1;
        const ry = (1 - cycle) * 240;
        const floorY = Math.max(0, getMapFloorHeight(stg, rx, rz, ry));
        if (ry > floorY + 2) {
          put(U.boxE, rx, ry, rz, 0.12, 0.55, rCol, 0, 14, 0.55, 0.08, 0);
        }
        if (i % 5 === 0 && cycle > 0.88) {
          const spR = 3 + ((cycle - 0.88) / 0.12) * 14;
          put(U.ringE, rx, floorY + 0.8, rz, i, spR, [0.72, 0.84, 0.94], 0, 0.6);
        }
      }
    }

    flush(state.vp, eye, fc);

    // Translucent blast radius preview dome when holding grenade to aim
    if (grenadeAim) {
      const aimCol = colm(grenadeAim.color);
      const imp = grenadeAim.impact;
      VN = 0;
      put(U.waveSph, imp.x, Math.max(2, imp.z), imp.y, t * 0.7, grenadeAim.radius, aimCol, 0);
      flushAlpha(state.vp, eye, fc, 0.14);
    }

    // Translucent glowing 3D shockwave spheres (Shockwave RGN = blue sphere, Redwave RGN = wider red sphere)
    const waveExpls = F.filter((f) => f.fx === 'shockwave' || f.fx === 'redwave');
    if (waveExpls.length > 0) {
      for (const wf of waveExpls) {
        const maxT = wf.maxT || 0.72;
        const prog = Math.max(0, Math.min(1, 1 - wf.t / maxT));
        const ease = 1 - Math.pow(1 - prog, 2.6);
        const fade = Math.max(0, 1 - prog);
        const isRed = wf.fx === 'redwave';
        const outerCol: Vec3 = isRed ? [1.0, 0.12, 0.14] : [0.12, 0.66, 1.0];
        const innerCol: Vec3 = isRed ? [1.0, 0.42, 0.28] : [0.52, 0.88, 1.0];
        const fy = Math.max(6, wf.z ?? 12);
        const rad = wf.r * (0.14 + ease * 0.92);

        VN = 0;
        put(U.waveSph, wf.x, fy, wf.y, wf.seed || 0, rad, outerCol, 0);
        flushAlpha(state.vp, eye, fc, (isRed ? 0.52 : 0.46) * fade);

        VN = 0;
        put(U.waveSph, wf.x, fy, wf.y, -(wf.seed || 0), rad * (isRed ? 0.72 : 0.64), innerCol, 0);
        flushAlpha(state.vp, eye, fc, (isRed ? 0.44 : 0.36) * fade * fade);
      }
    }

    // Keep FPS viewmodels clear of fog and readable at night
    setShaderEnv(
      pal.sunDir,
      pal.sunCol,
      [Math.max(0.32, atmo.ambient), atmo.litScale],
      [99999, 1000, 0, 0]
    );

    if (spectateCam?.active) {
      if (spectateCam.showViewmodel) {
        const spP: PlayerState = {
          ...P,
          x: spectateCam.eyeX,
          y: spectateCam.eyeY,
          ang: spectateCam.ang,
          pitch: spectateCam.pitch,
          tier: G[spectateCam.gunTier] ? spectateCam.gunTier : 0,
        };
        const spAnim: WeaponAnimState = {
          shotT: 0,
          cycleDur: 0.15,
          recoil: 0,
          boltBack: 0,
          boltLift: 0,
          handReach: 0,
          cylSpin: 0,
          hammerBack: 0,
          barrelSpin: 0,
          actionType: (G[spectateCam.gunTier] || G[0]).mech || 'closed',
          reloadT: 0,
          reloading: false,
          activeSlot: spectateCam.slot,
          meleeId: spectateCam.meleeId,
          grenadeId: spectateCam.grenadeId,
          grenadeCount: 1,
          grenadeThrowT: 0,
          grenadeAiming: false,
          meleeSwingT: 0,
          meleeCombo: 0,
          meleeDrawT: 0,
          meleeTrickT: 0,
          meleeRecoverT: 0,
          meleeGrip: 'normal',
          meleeTrickKind: 0,
        };
        VN = 0;
        putViewmodel(
          spP,
          { s: spectateCam.sk, a: spectateCam.au },
          spectateCam.eyeZ - 17,
          0,
          0,
          0,
          W,
          H,
          t,
          spectateCam.isMoving,
          spAnim,
          spectateCam.gunGrade ?? null,
          null,
          null
        );
        GL.clear(GL.DEPTH_BUFFER_BIT);
        flush(state.vp, eye, fc);
      }
    } else if (fpsActive) {
      VN = 0;
      putViewmodel(P, EQ, PZ, RC, adsAmt, sprintAmt, W, H, t, isMoving, anim, playerGrade, playerGunSkin, playerMeleeSkin);
      GL.clear(GL.DEPTH_BUFFER_BIT);
      flush(state.vp, eye, fc);
    }

    ctx.drawImage(glc, 0, 0, W, H);
    overlayHUD(names);
    drawHUD();
  }

  function showShowcase({
    ctx,
    W,
    H,
    gi,
    rx,
    ry,
    rw,
    rh,
    T,
    mode,
    seenHas,
    eqSkin,
    eqAura,
    eqMelee,
    eqGrenade,
    gvr,
    grade,
    gunSkin,
    meleeSkin,
  }: Parameters<Render3DContext['showShowcase']>[0]): boolean {
    if (!state.ok || !GL || rw <= 4 || rh <= 4) return false;
    fgFrameTime = T;
    inShowcase = true;
    try {
      const D = glc.width / W;
      const g = G[gi] || G[0];
      const nonBipod = g.a.filter((p) => p[2] !== 'bipod');
      const xsSrc = nonBipod.length ? nonBipod : g.a;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY2 = Infinity;
      let maxY2 = -Infinity;
      for (const part of xsSrc) {
        const pts = part[1];
        for (let i = 0; i < pts.length; i += 2) {
          if (pts[i] < minX) minX = pts[i];
          if (pts[i] > maxX) maxX = pts[i];
        }
      }
      for (const part of g.a) {
        const pts = part[1];
        for (let i = 1; i < pts.length; i += 2) {
          if (pts[i] < minY2) minY2 = pts[i];
          if (pts[i] > maxY2) maxY2 = pts[i];
        }
      }
      if (!Number.isFinite(minX)) {
        minX = -15;
        maxX = 25;
      }
      if (!Number.isFinite(minY2)) {
        minY2 = -10;
        maxY2 = 12;
      }
      const midX = (minX + maxX) * 0.5;
      const spanX = Math.max(18, maxX - minX);
      const spanY = Math.max(12, maxY2 - minY2);
      const midY3d = -(minY2 + maxY2) * 0.5;
      const asp = rw / rh;
      GL.disable(GL.SCISSOR_TEST);
      GL.viewport(0, 0, glc.width, glc.height);
      GL.clearColor(0, 0, 0, 0);
      GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
      GL.viewport(Math.round(rx * D), Math.round((H - ry - rh) * D), Math.round(rw * D), Math.round(rh * D));
      VN = 0;
      let cx = 0;
      let cy = 10;
      let R = 92;
      if (mode === 0) {
        cy = 2;
        putAnimatedGun(gi, -midX, cy - midY3d, 0, 0, 0, 1, seenHas ? null : DIMC, undefined, 0, grade, gunSkin);
        R = Math.max(46, (spanX * 0.66) / (Math.tan(0.3) * asp), (spanY * 0.72) / Math.tan(0.3));
      } else if (mode === 1) {
        putPlayer(eqSkin, eqAura, gi, 0, 0, 0, 1, T, undefined, true, grade, 0, undefined, undefined, gunSkin, meleeSkin);
        const pose = getGunHandPose(g);
        const vsMenu = (g.z || 0.85) * 0.92;
        const gunBaseX = g.dual ? 9.2 : pose.style === 'pistol' ? 9.6 : 7.8;
        const worldMinX = Math.min(-12, gunBaseX + minX * vsMenu);
        const worldMaxX = Math.max(14, gunBaseX + maxX * vsMenu);
        const worldSpan = Math.max(28, worldMaxX - worldMinX);
        cx = (worldMinX + worldMaxX) * 0.42;
        cy = 14;
        R = Math.max(96, ((worldSpan + 24) * 0.56) / (Math.tan(0.3) * asp));
      } else if (mode === 3) {
        const mw = getMeleeById(eqMelee || 'm9');
        const span = Math.max(42, mw.range * 0.72);
        if (mw.id === 'balisong') {
          const bPose = computeBalisongPose(0, 0, 0, 0, T);
          putArticulatedBalisong(-span * 0.32, 10 + bPose.offY, 0, bPose.wholeYaw, 0.14 + bPose.wholePitch, 0.18 + bPose.wholeRoll, 1.15 * mw.z, bPose, meleeSkin);
        } else {
          put(meleeMesh(mw.id, meleeSkin), -span * 0.36, 10, 0, 0, 1.15 * mw.z, null, 0, undefined, undefined, 0.18, 0.14);
        }
        R = Math.max(82, (span * 1.25) / (2 * Math.tan(0.3) * asp));
      } else if (mode === 4) {
        const gr = getGrenadeById(eqGrenade || 'rgn');
        cy = 10;
        putGrenadeModel(gr.id, 0, cy, 0, T * 0.8 + gvr, 0.25, 0.14, 2.2);
        if (gr.fx === 'shockwave' || gr.fx === 'redwave') {
          const pulse = 0.82 + Math.sin(T * 3.8) * 0.18;
          const ringCol = colm(gr.bandColor);
          put(U.ringE, 0, cy, 0, T * 1.6, 17 * pulse, ringCol, 0, 1.2);
          put(U.ringE, 0, cy - 8, 0, -T * 1.2, 12 * pulse, ringCol, 0, 0.95);
        }
        R = 62;
      } else {
        putPlayer(eqSkin, eqAura, 0, 0, 0, 0, 1, T, undefined, true);
        cy = 14.5;
        R = 102;
      }
      const az = T * 0.55 + (mode === 0 || mode === 2 || mode === 3 || mode === 4 ? gvr : 0) + (mode === 1 ? 0.35 : 0);
      const el = mode === 3 || mode === 4 ? 0.25 : 0.36;
      const eye: Vec3 = [cx + Math.sin(az) * R * Math.cos(el), cy + 2 + R * Math.sin(el), Math.cos(az) * R * Math.cos(el)];
      setShaderEnv([-0.45, 1, 0.55], [1, 1, 1], [0.46, 0.6], [99999, 1000, 0, 0]);
      flush(mm(persp(0.6, asp, 5, 3000), look(eye[0], eye[1], eye[2], cx, cy, 0)), eye, [0, 0, 0]);
      ctx.drawImage(
        glc,
        Math.round(rx * D),
        Math.round(ry * D),
        Math.round(rw * D),
        Math.round(rh * D),
        rx,
        ry,
        rw,
        rh
      );
      return true;
    } catch {
      return false;
    } finally {
      inShowcase = false;
    }
  }

  function showCustomGunPreview({
    ctx,
    W,
    H,
    gun,
    yaw,
    pitch,
    grade,
    skinId,
    time,
  }: Parameters<Render3DContext['showCustomGunPreview']>[0]): boolean {
    if (!state.ok || !GL || W <= 4 || H <= 4) return false;
    fgFrameTime = typeof time === 'number' ? time : performance.now() / 1000;
    try {
      const key = `${gun.id}|${gun.n}|${gun.c}|${gun.mech}|${gun.z}|${gun.dual ? 1 : 0}|${gun.alternateFire ? 1 : 0}|${gun.gatling ? 1 : 0}|${gun.silenced ? 1 : 0}|${gun.scoped ? 1 : 0}|${gun.bulletKind || ''}|${gun.projShape || ''}|${gun.projGrenadeId || ''}|${gun.projColor || ''}|${gun.projScale || 1}|${gun.projSpin || 0}|${gun.projTrail || ''}|${grade || '0'}|${skinId || '0'}|${JSON.stringify(gun.a)}|${JSON.stringify(gun.projParts || [])}`;
      if (!previewMeshCache || previewMeshCache.key !== key) {
        previewMeshCache = { key, parts: buildGunMeshParts(gun, grade, skinId) };
      }
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of gun.a) {
        for (let k = 0; k < p[1].length; k += 2) {
          const x = p[1][k];
          const y = p[1][k + 1];
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      if (!Number.isFinite(minX)) {
        minX = -10;
        maxX = 30;
        minY = -6;
        maxY = 10;
      }
      const hasProjPreview = Boolean(gun.projShape && gun.projShape !== 'auto');
      const cx = (minX + maxX) * 0.5 + (hasProjPreview ? 6 : 0);
      const cy = -(minY + maxY) * 0.5;
      const spanX = Math.max(24, maxX - minX + (hasProjPreview ? 18 : 0));
      const spanY = Math.max(14, maxY - minY);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.round(W * dpr));
      const targetH = Math.max(1, Math.round(H * dpr));
      if (glc.width !== targetW || glc.height !== targetH) {
        glc.width = targetW;
        glc.height = targetH;
      }
      const asp = W / H;
      GL.disable(GL.SCISSOR_TEST);
      GL.viewport(0, 0, glc.width, glc.height);
      GL.clearColor(0, 0, 0, 0);
      GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
      VN = 0;

      // Subtle floor ring under gun
      const acc = col(gun.c);
      put(U.disc, cx, -maxY - 6, 0, 0, spanX * 0.65, [0.04, 0.05, 0.09], 0);
      put(U.ringE, cx, -maxY - 5.6, 0, yaw * 0.5, spanX * 0.72, [acc[0] * 0.65, acc[1] * 0.65, acc[2] * 0.65], 0, 1);

      putAnimatedGunParts(previewMeshCache.parts, gun, 0, 0, 0, 0, 0, 1, null, undefined, 0, grade, skinId);

      // Floating animated projectile preview right in front of the muzzle
      if (hasProjPreview && gun.projShape) {
        const pT = fgFrameTime;
        const bobY = Math.sin(pT * 3.4) * 1.4;
        const projX = maxX + 12 + ((pT * 10) % 6);
        const projY = -(gun.muzzleY ?? 0) + 1.5 + bobY;
        const spinRate = gun.projSpin ? gun.projSpin : gun.projShape === 'shuriken' || gun.projShape === 'star' || gun.projShape === 'ring' ? 5.5 : 2.2;
        putCustomProjectile(
          gun.projShape,
          gun.projColor || gun.c,
          Math.max(0.65, Math.min(2.0, gun.projScale ?? 1)) * 0.92,
          spinRate,
          gun.projParts,
          projX,
          projY,
          0,
          0,
          0,
          pT,
          Math.max(2.5, gun.w || 3),
          gun.projGrenadeId
        );
      }

      const fov = 0.55;
      const tanHalf = Math.tan(fov * 0.5);
      const R = Math.max(46, (spanX * 0.68) / (tanHalf * asp), (spanY * 0.95) / tanHalf);
      const clampedPitch = Math.max(-1.05, Math.min(1.15, pitch));
      const eye: Vec3 = [
        cx + Math.sin(yaw) * R * Math.cos(clampedPitch),
        cy + R * Math.sin(clampedPitch),
        Math.cos(yaw) * R * Math.cos(clampedPitch),
      ];
      setShaderEnv([-0.45, 1, 0.55], [1, 1, 1], [0.46, 0.6], [99999, 1000, 0, 0]);
      flush(mm(persp(fov, asp, 3, 2500), look(eye[0], eye[1], eye[2], cx, cy, 0)), eye, [0, 0, 0]);
      ctx.drawImage(glc, 0, 0, glc.width, glc.height, 0, 0, W, H);
      return true;
    } catch {
      return false;
    }
  }

  function dispose(): void {
    try {
      const ext = GL?.getExtension('WEBGL_lose_context');
      ext?.loseContext();
    } catch {
      // ignore
    }
    GL = null;
    GP = null;
    GB = null;
    state.ok = false;
  }

  return state;
}

export interface StandaloneGunPreviewer {
  render: (
    canvas: HTMLCanvasElement,
    gun: GunDef,
    yaw: number,
    pitch: number,
    grade?: WeaponGrade | null,
    time?: number,
    skinId?: WeaponSkinId | null
  ) => boolean;
  dispose: () => void;
}

export function createStandaloneGunPreviewer(): StandaloneGunPreviewer {
  const r3d = createRenderer3D(80000);
  const ok = r3d.init();
  return {
    render(
      canvas: HTMLCanvasElement,
      gun: GunDef,
      yaw: number,
      pitch: number,
      grade?: WeaponGrade | null,
      time?: number,
      skinId?: WeaponSkinId | null
    ): boolean {
      const W = canvas.width;
      const H = canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx || W <= 4 || H <= 4) return false;
      ctx.clearRect(0, 0, W, H);
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.45, 10, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      grad.addColorStop(0, '#1e2745');
      grad.addColorStop(1, '#0b0e19');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      if (ok && r3d.ok && r3d.showCustomGunPreview({ ctx, W, H, gun, yaw, pitch, grade, skinId, time })) {
        return true;
      }
      // 2D crisp fallback if WebGL context unavailable
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of gun.a) {
        for (let k = 0; k < p[1].length; k += 2) {
          minX = Math.min(minX, p[1][k]);
          maxX = Math.max(maxX, p[1][k]);
          minY = Math.min(minY, p[1][k + 1]);
          maxY = Math.max(maxY, p[1][k + 1]);
        }
      }
      if (Number.isFinite(minX)) {
        const spanX = Math.max(24, maxX - minX);
        const spanY = Math.max(12, maxY - minY);
        const sc = Math.min((W * 0.72) / spanX, (H * 0.58) / spanY);
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        drawGunDef(ctx, gun, W * 0.5 - cx * sc, H * 0.5 - cy * sc, 0, sc / (gun.z || 0.85), undefined, undefined, grade, time || 0, skinId);
      }
      return false;
    },
    dispose(): void {
      r3d.dispose();
    },
  };
}
