import { ST } from './data';
import { MapTheme } from './types';

export type Vec3 = [number, number, number];

export type RampDir = '+x' | '-x' | '+z' | '-z';

export type StructureMaterial =
  | 'concrete'
  | 'metal'
  | 'wood'
  | 'stone'
  | 'sandstone'
  | 'ice'
  | 'basalt'
  | 'neon'
  | 'crystal'
  | 'marble'
  | 'coral'
  | 'void';

export interface MapStructureBox {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h0: number;
  h1: number;
  mat: StructureMaterial;
  role: 'platform' | 'bridge' | 'crate' | 'pillar' | 'wall' | 'roof';
  rail?: boolean;
  trimCol?: Vec3;
  bodyCol?: Vec3;
  em?: number;
}

export interface MapStructureRamp {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  hLow: number;
  hHigh: number;
  dir: RampDir;
  mat: StructureMaterial;
  stairs?: number;
  rail?: boolean;
  bodyCol?: Vec3;
  trimCol?: Vec3;
  em?: number;
}

export interface MapJumpPad {
  x: number;
  z: number; // world Y in engine 2D coords
  y: number; // base height
  r: number; // trigger radius
  power: number; // upward launch velocity
}

export const WORLD_W = 4800;
export const WORLD_H = 3600;
export const MAX_VIEW_DISTANCE = WORLD_W * 0.5;

export interface MapMountain {
  x: number;
  z: number;
  rx: number;
  rz: number;
  h: number;
  seed: number;
  kind: 'mountain' | 'ridge' | 'boulder';
  mat: StructureMaterial;
}

export interface StageStructureLayout {
  stg: number;
  theme: MapTheme;
  boxes: MapStructureBox[];
  ramps: MapStructureRamp[];
  jumpPads: MapJumpPad[];
  mountains: MapMountain[];
}

const layoutCache = new Map<number, StageStructureLayout>();

function mHash(a: number, b: number, c: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Ramp surface height at (x, z) if inside ramp horizontal footprint (with optional pad). */
export function sampleRampHeight(r: MapStructureRamp, x: number, z: number, pad = 0): number | null {
  if (x < r.x0 - pad || x > r.x1 + pad || z < r.z0 - pad || z > r.z1 + pad) return null;
  const w = Math.max(1, r.x1 - r.x0);
  const d = Math.max(1, r.z1 - r.z0);
  let u = 0;
  if (r.dir === '+x') u = (x - r.x0) / w;
  else if (r.dir === '-x') u = (r.x1 - x) / w;
  else if (r.dir === '+z') u = (z - r.z0) / d;
  else u = (r.z1 - z) / d;
  u = clamp(u, 0, 1);
  return r.hLow + (r.hHigh - r.hLow) * u;
}

/**
 * Walkable mountain / ridge / boulder height at (x, z) matching the 0.78 frustum taper
 * with a flat climbable summit plateau (`u <= 0.22` -> `m.h`). Returns null outside footprint.
 */
export function sampleMountainHeight(m: MapMountain, x: number, z: number, pad = 0): number | null {
  const erx = Math.max(1, m.rx + pad);
  const erz = Math.max(1, m.rz + pad);
  const u = Math.hypot((x - m.x) / erx, (z - m.z) / erz);
  if (u > 1) return null;
  if (u <= 0.22) return m.h;
  const slopeFrac = (1 - u) / 0.78;
  return m.h * clamp(slopeFrac, 0, 1);
}

function addPlatformWithRamps(
  boxes: MapStructureBox[],
  ramps: MapStructureRamp[],
  cx: number,
  cz: number,
  w: number,
  d: number,
  h: number,
  mat: StructureMaterial,
  rampDirs: RampDir[],
  opts?: { h0?: number; rail?: boolean; stairs?: number; rampLen?: number; rampW?: number; trimCol?: Vec3; bodyCol?: Vec3; em?: number }
): void {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const x0 = cx - hw;
  const x1 = cx + hw;
  const z0 = cz - hd;
  const z1 = cz + hd;
  const h0 = opts?.h0 ?? 0;
  boxes.push({
    x0,
    x1,
    z0,
    z1,
    h0,
    h1: h,
    mat,
    role: h0 > 0 ? 'bridge' : 'platform',
    rail: opts?.rail ?? true,
    trimCol: opts?.trimCol,
    bodyCol: opts?.bodyCol,
    em: opts?.em,
  });

  const rLen = opts?.rampLen ?? Math.max(58, Math.min(110, h * 1.9));
  const rW = opts?.rampW ?? Math.min(w * 0.45, d * 0.45, 58);
  const stairs = opts?.stairs ?? 0;

  for (const dir of rampDirs) {
    // dir specifies uphill travel direction onto the platform
    if (dir === '+x') {
      ramps.push({
        x0: x0 - rLen,
        x1: x0,
        z0: cz - rW * 0.5,
        z1: cz + rW * 0.5,
        hLow: 0,
        hHigh: h,
        dir: '+x',
        mat,
        stairs,
        rail: opts?.rail,
        bodyCol: opts?.bodyCol,
        trimCol: opts?.trimCol,
        em: opts?.em,
      });
    } else if (dir === '-x') {
      ramps.push({
        x0: x1,
        x1: x1 + rLen,
        z0: cz - rW * 0.5,
        z1: cz + rW * 0.5,
        hLow: 0,
        hHigh: h,
        dir: '-x',
        mat,
        stairs,
        rail: opts?.rail,
        bodyCol: opts?.bodyCol,
        trimCol: opts?.trimCol,
        em: opts?.em,
      });
    } else if (dir === '+z') {
      ramps.push({
        x0: cx - rW * 0.5,
        x1: cx + rW * 0.5,
        z0: z0 - rLen,
        z1: z0,
        hLow: 0,
        hHigh: h,
        dir: '+z',
        mat,
        stairs,
        rail: opts?.rail,
        bodyCol: opts?.bodyCol,
        trimCol: opts?.trimCol,
        em: opts?.em,
      });
    } else {
      ramps.push({
        x0: cx - rW * 0.5,
        x1: cx + rW * 0.5,
        z0: z1,
        z1: z1 + rLen,
        hLow: 0,
        hHigh: h,
        dir: '-z',
        mat,
        stairs,
        rail: opts?.rail,
        bodyCol: opts?.bodyCol,
        trimCol: opts?.trimCol,
        em: opts?.em,
      });
    }
  }
}

function buildLayoutForStage(stg: number): StageStructureLayout {
  const st = ST[Math.max(0, Math.min(ST.length - 1, stg - 1))];
  const theme = st.theme;
  const boxes: MapStructureBox[] = [];
  const ramps: MapStructureRamp[] = [];

  // All coordinates lie safely inside [60..2340] x [60..1740] and leave center spawn (1200,900) radius 145 clear!
  switch (theme) {
    case 'wasteland': {
      // Rust shipping containers + timber/scrap ramps + elevated highway overpass + concrete bunkers
      addPlatformWithRamps(boxes, ramps, 620, 520, 170, 96, 38, 'metal', ['+x', '-z'], {
        bodyCol: [0.58, 0.25, 0.18],
        trimCol: [0.76, 0.56, 0.3],
      });
      addPlatformWithRamps(boxes, ramps, 1780, 1280, 170, 96, 38, 'metal', ['-x', '+z'], {
        bodyCol: [0.22, 0.36, 0.44],
        trimCol: [0.68, 0.52, 0.28],
      });
      // Walkable crates / cargo stacks players can jump right onto
      boxes.push({ x0: 840, x1: 905, z0: 660, z1: 725, h0: 0, h1: 24, mat: 'wood', role: 'crate' });
      boxes.push({ x0: 1495, x1: 1560, z0: 1075, z1: 1140, h0: 0, h1: 24, mat: 'wood', role: 'crate' });
      // Ruined highway overpass bridge in north & south lanes (walk underneath or ramp up)
      addPlatformWithRamps(boxes, ramps, 1200, 420, 290, 90, 48, 'concrete', ['+x', '-x'], {
        h0: 36,
        rampLen: 105,
        rampW: 62,
      });
      // Support piers for overpass
      boxes.push({ x0: 1055, x1: 1085, z0: 375, z1: 465, h0: 0, h1: 36, mat: 'concrete', role: 'pillar' });
      boxes.push({ x0: 1315, x1: 1345, z0: 375, z1: 465, h0: 0, h1: 36, mat: 'concrete', role: 'pillar' });
      // Southern scrap watchtower platform + corner bunkers
      addPlatformWithRamps(boxes, ramps, 1200, 1390, 200, 108, 42, 'concrete', ['+z', '-x'], { stairs: 6 });
      addPlatformWithRamps(boxes, ramps, 540, 1260, 130, 110, 32, 'concrete', ['+x', '+z']);
      addPlatformWithRamps(boxes, ramps, 1860, 540, 130, 110, 32, 'concrete', ['-x', '-z']);
      break;
    }

    case 'city': {
      // Stepped urban rooftops, external fire-escape stairs, transit skywalk & delivery trucks
      addPlatformWithRamps(boxes, ramps, 610, 470, 210, 150, 52, 'concrete', ['+x', '-z'], {
        stairs: 8,
        bodyCol: [0.42, 0.45, 0.5],
        trimCol: [0.64, 0.68, 0.72],
      });
      // Upper AC penthouses on roof (jumpable!)
      boxes.push({ x0: 540, x1: 605, z0: 420, z1: 480, h0: 52, h1: 72, mat: 'metal', role: 'crate' });

      addPlatformWithRamps(boxes, ramps, 1790, 1330, 210, 150, 52, 'concrete', ['-x', '+z'], {
        stairs: 8,
        bodyCol: [0.38, 0.42, 0.48],
        trimCol: [0.64, 0.68, 0.72],
      });
      boxes.push({ x0: 1795, x1: 1860, z0: 1320, z1: 1380, h0: 52, h1: 72, mat: 'metal', role: 'crate' });

      // Pedestrian skywalk crossing north avenue
      addPlatformWithRamps(boxes, ramps, 1200, 470, 260, 82, 46, 'metal', ['+x', '-x'], {
        h0: 36,
        stairs: 7,
        rampLen: 100,
        rampW: 54,
      });
      boxes.push({ x0: 1070, x1: 1094, z0: 429, z1: 511, h0: 0, h1: 36, mat: 'metal', role: 'pillar' });
      boxes.push({ x0: 1306, x1: 1330, z0: 429, z1: 511, h0: 0, h1: 36, mat: 'metal', role: 'pillar' });

      // Box trucks & street concrete decks players can hop onto
      addPlatformWithRamps(boxes, ramps, 620, 1280, 175, 110, 36, 'concrete', ['+x', '+z'], { stairs: 6 });
      addPlatformWithRamps(boxes, ramps, 1780, 520, 175, 110, 36, 'concrete', ['-x', '-z'], { stairs: 6 });
      boxes.push({ x0: 1150, x1: 1250, z0: 1320, z1: 1385, h0: 0, h1: 28, mat: 'metal', role: 'crate', bodyCol: [0.72, 0.56, 0.2] });
      break;
    }

    case 'swamp': {
      // Wooden boardwalk piers, stilted fishing huts & mossy stone mounds
      addPlatformWithRamps(boxes, ramps, 660, 560, 210, 115, 28, 'wood', ['+x', '-x', '-z'], { rampLen: 68 });
      addPlatformWithRamps(boxes, ramps, 1740, 1240, 210, 115, 28, 'wood', ['+x', '-x', '+z'], { rampLen: 68 });
      addPlatformWithRamps(boxes, ramps, 1200, 410, 260, 92, 34, 'wood', ['+x', '-x', '-z'], {
        h0: 24,
        rampLen: 76,
      });
      boxes.push({ x0: 1075, x1: 1098, z0: 368, z1: 452, h0: 0, h1: 24, mat: 'wood', role: 'pillar' });
      boxes.push({ x0: 1302, x1: 1325, z0: 368, z1: 452, h0: 0, h1: 24, mat: 'wood', role: 'pillar' });
      addPlatformWithRamps(boxes, ramps, 1200, 1380, 220, 110, 30, 'wood', ['+z', '-x', '+x'], { rampLen: 72 });
      // Mossy rock ledges
      addPlatformWithRamps(boxes, ramps, 540, 1260, 140, 120, 36, 'stone', ['+x'], { rail: false });
      addPlatformWithRamps(boxes, ramps, 1860, 540, 140, 120, 36, 'stone', ['-x'], { rail: false });
      break;
    }

    case 'snow': {
      // Polar research outpost rooftops, stepped ice glacier shelves & snowcat helipad
      addPlatformWithRamps(boxes, ramps, 1200, 440, 240, 130, 44, 'metal', ['+x', '-x', '-z'], {
        stairs: 7,
        bodyCol: [0.76, 0.32, 0.22],
        trimCol: [0.88, 0.94, 0.99],
      });
      // Stepped glacier shelves on left/right flanks
      addPlatformWithRamps(boxes, ramps, 580, 900, 180, 240, 34, 'ice', ['+x', '+z', '-z'], { rail: false, rampLen: 90 });
      addPlatformWithRamps(boxes, ramps, 520, 900, 90, 140, 58, 'ice', ['+x'], { rail: false, rampLen: 72 });
      addPlatformWithRamps(boxes, ramps, 1820, 900, 180, 240, 34, 'ice', ['-x', '+z', '-z'], { rail: false, rampLen: 90 });
      addPlatformWithRamps(boxes, ramps, 1880, 900, 90, 140, 58, 'ice', ['-x'], { rail: false, rampLen: 72 });
      // Southern helipad deck
      addPlatformWithRamps(boxes, ramps, 1200, 1380, 220, 140, 30, 'metal', ['+z', '+x', '-x'], {
        stairs: 5,
        bodyCol: [0.45, 0.52, 0.6],
        trimCol: [0.95, 0.85, 0.25],
      });
      break;
    }

    case 'lava': {
      // Basalt step-mesas & industrial steel foundry catwalk bridges above lava zone
      addPlatformWithRamps(boxes, ramps, 1200, 430, 290, 94, 48, 'metal', ['+x', '-x'], {
        h0: 36,
        stairs: 7,
        bodyCol: [0.24, 0.23, 0.26],
        trimCol: [1.0, 0.45, 0.12],
        em: 0.45,
      });
      boxes.push({ x0: 1055, x1: 1085, z0: 385, z1: 475, h0: 0, h1: 36, mat: 'basalt', role: 'pillar' });
      boxes.push({ x0: 1315, x1: 1345, z0: 385, z1: 475, h0: 0, h1: 36, mat: 'basalt', role: 'pillar' });

      addPlatformWithRamps(boxes, ramps, 620, 580, 190, 140, 38, 'basalt', ['+x', '-z'], { rail: false });
      addPlatformWithRamps(boxes, ramps, 1780, 1220, 190, 140, 38, 'basalt', ['-x', '+z'], { rail: false });
      addPlatformWithRamps(boxes, ramps, 620, 1240, 170, 120, 34, 'basalt', ['+x', '+z'], { rail: false });
      addPlatformWithRamps(boxes, ramps, 1780, 560, 170, 120, 34, 'basalt', ['-x', '-z'], { rail: false });
      addPlatformWithRamps(boxes, ramps, 1200, 1380, 210, 110, 40, 'metal', ['+z', '+x', '-x'], {
        stairs: 6,
        trimCol: [1.0, 0.45, 0.12],
        em: 0.35,
      });
      break;
    }

    case 'desert': {
      // Stepped sandstone ziggurats, obelisk plinths & ancient desert arch bridge
      // Two-tier stepped pyramid in NW & SE quadrants
      addPlatformWithRamps(boxes, ramps, 600, 520, 230, 210, 32, 'sandstone', ['+x', '-x', '+z', '-z'], {
        stairs: 5,
        rail: false,
        rampLen: 70,
      });
      addPlatformWithRamps(boxes, ramps, 600, 520, 120, 110, 58, 'sandstone', ['+x', '-z'], {
        stairs: 4,
        rail: false,
        rampLen: 52,
      });

      addPlatformWithRamps(boxes, ramps, 1800, 1280, 230, 210, 32, 'sandstone', ['+x', '-x', '+z', '-z'], {
        stairs: 5,
        rail: false,
        rampLen: 70,
      });
      addPlatformWithRamps(boxes, ramps, 1800, 1280, 120, 110, 58, 'sandstone', ['-x', '+z'], {
        stairs: 4,
        rail: false,
        rampLen: 52,
      });

      // Ancient sandstone arch bridge & temple porches
      addPlatformWithRamps(boxes, ramps, 1200, 420, 260, 88, 44, 'sandstone', ['+x', '-x'], {
        h0: 32,
        stairs: 6,
      });
      boxes.push({ x0: 1070, x1: 1098, z0: 376, z1: 464, h0: 0, h1: 32, mat: 'sandstone', role: 'pillar' });
      boxes.push({ x0: 1302, x1: 1330, z0: 376, z1: 464, h0: 0, h1: 32, mat: 'sandstone', role: 'pillar' });
      addPlatformWithRamps(boxes, ramps, 1200, 1380, 190, 110, 36, 'sandstone', ['+z', '-x', '+x'], { stairs: 6 });
      break;
    }

    case 'cyber': {
      // Glowing neon synthwave sky-platforms, holographic ramps & cyber overpass
      addPlatformWithRamps(boxes, ramps, 640, 500, 210, 130, 46, 'neon', ['+x', '-z'], {
        trimCol: [0.1, 0.94, 1.0],
        em: 0.72,
      });
      addPlatformWithRamps(boxes, ramps, 1760, 1300, 210, 130, 46, 'neon', ['-x', '+z'], {
        trimCol: [1.0, 0.16, 0.76],
        em: 0.72,
      });
      addPlatformWithRamps(boxes, ramps, 640, 1300, 180, 120, 38, 'neon', ['+x', '+z'], {
        trimCol: [1.0, 0.16, 0.76],
        em: 0.65,
      });
      addPlatformWithRamps(boxes, ramps, 1760, 500, 180, 120, 38, 'neon', ['-x', '-z'], {
        trimCol: [0.1, 0.94, 1.0],
        em: 0.65,
      });
      // Elevated cyber data-bridge north & south
      addPlatformWithRamps(boxes, ramps, 1200, 400, 280, 88, 52, 'neon', ['+x', '-x'], {
        h0: 40,
        trimCol: [0.1, 0.94, 1.0],
        em: 0.8,
        rampLen: 108,
      });
      boxes.push({ x0: 1060, x1: 1086, z0: 356, z1: 444, h0: 0, h1: 40, mat: 'neon', role: 'pillar', trimCol: [0.1, 0.94, 1.0], em: 0.5 });
      boxes.push({ x0: 1314, x1: 1340, z0: 356, z1: 444, h0: 0, h1: 40, mat: 'neon', role: 'pillar', trimCol: [0.1, 0.94, 1.0], em: 0.5 });

      addPlatformWithRamps(boxes, ramps, 1200, 1400, 240, 96, 42, 'neon', ['+z', '+x', '-x'], {
        trimCol: [1.0, 0.16, 0.76],
        em: 0.72,
      });
      break;
    }

    case 'jungle': {
      // Mayan stepped stone temple, mossy ruins & canopy timber walkways
      addPlatformWithRamps(boxes, ramps, 1200, 440, 260, 180, 34, 'stone', ['+x', '-x', '+z', '-z'], {
        stairs: 5,
        rail: false,
        rampLen: 68,
        bodyCol: [0.34, 0.4, 0.31],
      });
      addPlatformWithRamps(boxes, ramps, 1200, 440, 130, 95, 62, 'stone', ['+x', '-x'], {
        stairs: 4,
        rail: false,
        rampLen: 52,
        bodyCol: [0.38, 0.44, 0.34],
      });
      // Canopy wooden rope-bridges & lookout platforms
      addPlatformWithRamps(boxes, ramps, 600, 900, 160, 200, 40, 'wood', ['+x', '+z', '-z'], { rampLen: 88 });
      addPlatformWithRamps(boxes, ramps, 1800, 900, 160, 200, 40, 'wood', ['-x', '+z', '-z'], { rampLen: 88 });
      addPlatformWithRamps(boxes, ramps, 1200, 1380, 210, 120, 36, 'stone', ['+z', '+x', '-x'], { stairs: 6, rail: false });
      break;
    }

    case 'ocean': {
      // Sunken stone aqueduct ruins, stepped shipwreck timber deck & coral terraces
      addPlatformWithRamps(boxes, ramps, 620, 560, 210, 115, 36, 'wood', ['+x', '-z'], {
        bodyCol: [0.38, 0.3, 0.24],
        stairs: 5,
      });
      addPlatformWithRamps(boxes, ramps, 1780, 1240, 210, 115, 36, 'wood', ['-x', '+z'], {
        bodyCol: [0.38, 0.3, 0.24],
        stairs: 5,
      });
      // Sunken aqueduct bridge
      addPlatformWithRamps(boxes, ramps, 1200, 420, 280, 90, 46, 'coral', ['+x', '-x'], {
        h0: 34,
        stairs: 6,
      });
      boxes.push({ x0: 1060, x1: 1088, z0: 375, z1: 465, h0: 0, h1: 34, mat: 'coral', role: 'pillar' });
      boxes.push({ x0: 1312, x1: 1340, z0: 375, z1: 465, h0: 0, h1: 34, mat: 'coral', role: 'pillar' });
      // Stepped coral shelves
      addPlatformWithRamps(boxes, ramps, 620, 1240, 160, 130, 32, 'coral', ['+x', '+z'], { rail: false });
      addPlatformWithRamps(boxes, ramps, 1780, 560, 160, 130, 32, 'coral', ['-x', '-z'], { rail: false });
      addPlatformWithRamps(boxes, ramps, 1200, 1380, 200, 110, 34, 'coral', ['+z', '+x', '-x'], { stairs: 5 });
      break;
    }

    case 'grave': {
      // Gothic stone mausoleum terrace, crypt stairs & cemetery stone bridge
      addPlatformWithRamps(boxes, ramps, 1200, 430, 240, 150, 46, 'stone', ['+x', '-x', '-z'], {
        stairs: 7,
        bodyCol: [0.3, 0.29, 0.36],
        trimCol: [0.56, 0.44, 0.85],
        em: 0.2,
      });
      addPlatformWithRamps(boxes, ramps, 600, 560, 160, 130, 36, 'stone', ['+x', '-z'], { stairs: 6 });
      addPlatformWithRamps(boxes, ramps, 1800, 1240, 160, 130, 36, 'stone', ['-x', '+z'], { stairs: 6 });
      addPlatformWithRamps(boxes, ramps, 600, 1240, 160, 130, 36, 'stone', ['+x', '+z'], { stairs: 6 });
      addPlatformWithRamps(boxes, ramps, 1800, 560, 160, 130, 36, 'stone', ['-x', '-z'], { stairs: 6 });
      // South crypt bridge
      addPlatformWithRamps(boxes, ramps, 1200, 1380, 260, 92, 42, 'stone', ['+x', '-x'], {
        h0: 30,
        stairs: 6,
      });
      boxes.push({ x0: 1070, x1: 1096, z0: 1334, z1: 1426, h0: 0, h1: 30, mat: 'stone', role: 'pillar' });
      boxes.push({ x0: 1304, x1: 1330, z0: 1334, z1: 1426, h0: 0, h1: 30, mat: 'stone', role: 'pillar' });
      break;
    }

    case 'crystal': {
      // Faceted quartz terrace decks & glowing crystal bridges
      addPlatformWithRamps(boxes, ramps, 620, 540, 190, 135, 42, 'crystal', ['+x', '-z'], {
        trimCol: [0.95, 0.48, 0.86],
        em: 0.48,
      });
      addPlatformWithRamps(boxes, ramps, 1780, 1260, 190, 135, 42, 'crystal', ['-x', '+z'], {
        trimCol: [0.55, 0.86, 1.0],
        em: 0.48,
      });
      addPlatformWithRamps(boxes, ramps, 620, 1260, 170, 120, 36, 'crystal', ['+x', '+z'], {
        trimCol: [0.55, 0.86, 1.0],
        em: 0.45,
      });
      addPlatformWithRamps(boxes, ramps, 1780, 540, 170, 120, 36, 'crystal', ['-x', '-z'], {
        trimCol: [0.95, 0.48, 0.86],
        em: 0.45,
      });
      addPlatformWithRamps(boxes, ramps, 1200, 410, 270, 92, 50, 'crystal', ['+x', '-x'], {
        h0: 38,
        trimCol: [0.95, 0.48, 0.86],
        em: 0.52,
      });
      boxes.push({ x0: 1065, x1: 1092, z0: 364, z1: 456, h0: 0, h1: 38, mat: 'crystal', role: 'pillar', em: 0.35 });
      boxes.push({ x0: 1308, x1: 1335, z0: 364, z1: 456, h0: 0, h1: 38, mat: 'crystal', role: 'pillar', em: 0.35 });
      addPlatformWithRamps(boxes, ramps, 1200, 1390, 210, 110, 38, 'crystal', ['+z', '+x', '-x'], {
        trimCol: [0.55, 0.86, 1.0],
        em: 0.48,
      });
      break;
    }

    case 'sky': {
      // Cloud-citadel marble platforms, grand arch bridges & gilded stairs
      addPlatformWithRamps(boxes, ramps, 620, 500, 210, 140, 48, 'marble', ['+x', '-z'], {
        stairs: 7,
        trimCol: [0.95, 0.82, 0.42],
      });
      addPlatformWithRamps(boxes, ramps, 1780, 1300, 210, 140, 48, 'marble', ['-x', '+z'], {
        stairs: 7,
        trimCol: [0.95, 0.82, 0.42],
      });
      addPlatformWithRamps(boxes, ramps, 1200, 410, 290, 92, 54, 'marble', ['+x', '-x'], {
        h0: 42,
        stairs: 8,
        trimCol: [0.95, 0.82, 0.42],
        rampLen: 112,
      });
      boxes.push({ x0: 1055, x1: 1085, z0: 364, z1: 456, h0: 0, h1: 42, mat: 'marble', role: 'pillar' });
      boxes.push({ x0: 1315, x1: 1345, z0: 364, z1: 456, h0: 0, h1: 42, mat: 'marble', role: 'pillar' });

      addPlatformWithRamps(boxes, ramps, 1200, 1390, 240, 115, 44, 'marble', ['+z', '+x', '-x'], {
        stairs: 7,
        trimCol: [0.95, 0.82, 0.42],
      });
      addPlatformWithRamps(boxes, ramps, 600, 1260, 160, 120, 36, 'marble', ['+x', '+z'], { stairs: 6 });
      addPlatformWithRamps(boxes, ramps, 1800, 540, 160, 120, 36, 'marble', ['-x', '-z'], { stairs: 6 });
      break;
    }

    case 'factory': {
      // Multi-tier industrial steel catwalks, hazard-trimmed assembly platforms & crate stacks
      addPlatformWithRamps(boxes, ramps, 620, 520, 220, 125, 44, 'metal', ['+x', '-z'], {
        stairs: 7,
        bodyCol: [0.32, 0.34, 0.38],
        trimCol: [0.94, 0.62, 0.14],
      });
      addPlatformWithRamps(boxes, ramps, 1780, 1280, 220, 125, 44, 'metal', ['-x', '+z'], {
        stairs: 7,
        bodyCol: [0.32, 0.34, 0.38],
        trimCol: [0.94, 0.62, 0.14],
      });
      // Overhead conveyor gantry spanning north lane
      addPlatformWithRamps(boxes, ramps, 1200, 430, 300, 92, 48, 'metal', ['+x', '-x'], {
        h0: 36,
        stairs: 7,
        trimCol: [0.94, 0.62, 0.14],
        rampLen: 105,
      });
      boxes.push({ x0: 1050, x1: 1080, z0: 384, z1: 476, h0: 0, h1: 36, mat: 'metal', role: 'pillar' });
      boxes.push({ x0: 1320, x1: 1350, z0: 384, z1: 476, h0: 0, h1: 36, mat: 'metal', role: 'pillar' });

      // South gantry & jumpable steel cargo crates
      addPlatformWithRamps(boxes, ramps, 1200, 1380, 230, 110, 40, 'metal', ['+z', '+x', '-x'], {
        stairs: 6,
        trimCol: [0.94, 0.62, 0.14],
      });
      boxes.push({ x0: 800, x1: 870, z0: 1180, z1: 1250, h0: 0, h1: 28, mat: 'wood', role: 'crate' });
      boxes.push({ x0: 1530, x1: 1600, z0: 550, z1: 620, h0: 0, h1: 28, mat: 'wood', role: 'crate' });
      break;
    }

    case 'space': {
      // Orbital steel truss gantries, docked shuttle bays & boarding ramps
      addPlatformWithRamps(boxes, ramps, 600, 520, 220, 130, 48, 'metal', ['+x', '-z'], {
        bodyCol: [0.46, 0.5, 0.58],
        trimCol: [0.35, 0.72, 1.0],
        em: 0.35,
      });
      addPlatformWithRamps(boxes, ramps, 1800, 1280, 220, 130, 48, 'metal', ['-x', '+z'], {
        bodyCol: [0.46, 0.5, 0.58],
        trimCol: [0.35, 0.72, 1.0],
        em: 0.35,
      });
      addPlatformWithRamps(boxes, ramps, 1200, 400, 300, 92, 52, 'metal', ['+x', '-x'], {
        h0: 40,
        bodyCol: [0.42, 0.46, 0.54],
        trimCol: [0.35, 0.72, 1.0],
        em: 0.42,
        rampLen: 108,
      });
      boxes.push({ x0: 1050, x1: 1078, z0: 354, z1: 446, h0: 0, h1: 40, mat: 'metal', role: 'pillar' });
      boxes.push({ x0: 1322, x1: 1350, z0: 354, z1: 446, h0: 0, h1: 40, mat: 'metal', role: 'pillar' });
      addPlatformWithRamps(boxes, ramps, 600, 1280, 175, 115, 38, 'metal', ['+x', '+z'], {
        trimCol: [0.35, 0.72, 1.0],
        em: 0.3,
      });
      addPlatformWithRamps(boxes, ramps, 1800, 520, 175, 115, 38, 'metal', ['-x', '-z'], {
        trimCol: [0.35, 0.72, 1.0],
        em: 0.3,
      });
      addPlatformWithRamps(boxes, ramps, 1200, 1400, 230, 110, 42, 'metal', ['+z', '+x', '-x'], {
        trimCol: [0.35, 0.72, 1.0],
        em: 0.38,
      });
      break;
    }

    case 'void':
    default: {
      // Obsidian rune monolith altars, fractured stairs & floating void bridges
      addPlatformWithRamps(boxes, ramps, 620, 520, 200, 130, 48, 'void', ['+x', '-z'], {
        stairs: 7,
        trimCol: [0.76, 0.38, 1.0],
        em: 0.65,
      });
      addPlatformWithRamps(boxes, ramps, 1780, 1280, 200, 130, 48, 'void', ['-x', '+z'], {
        stairs: 7,
        trimCol: [0.76, 0.38, 1.0],
        em: 0.65,
      });
      addPlatformWithRamps(boxes, ramps, 1200, 410, 280, 92, 54, 'void', ['+x', '-x'], {
        h0: 42,
        stairs: 7,
        trimCol: [0.76, 0.38, 1.0],
        em: 0.75,
        rampLen: 112,
      });
      boxes.push({ x0: 1060, x1: 1086, z0: 364, z1: 456, h0: 0, h1: 42, mat: 'void', role: 'pillar', trimCol: [0.76, 0.38, 1.0], em: 0.45 });
      boxes.push({ x0: 1314, x1: 1340, z0: 364, z1: 456, h0: 0, h1: 42, mat: 'void', role: 'pillar', trimCol: [0.76, 0.38, 1.0], em: 0.45 });

      addPlatformWithRamps(boxes, ramps, 620, 1280, 170, 120, 38, 'void', ['+x', '+z'], {
        stairs: 6,
        trimCol: [0.76, 0.38, 1.0],
        em: 0.55,
      });
      addPlatformWithRamps(boxes, ramps, 1780, 520, 170, 120, 38, 'void', ['-x', '-z'], {
        stairs: 6,
        trimCol: [0.76, 0.38, 1.0],
        em: 0.55,
      });
      addPlatformWithRamps(boxes, ramps, 1200, 1390, 220, 110, 44, 'void', ['+z', '+x', '-x'], {
        stairs: 6,
        trimCol: [0.76, 0.38, 1.0],
        em: 0.65,
      });
      break;
    }
  }

  // Elevate all structures for dramatic verticality & vivid ornate trims
  const themeAccent: Record<MapTheme, { trim: Vec3; em: number }> = {
    wasteland: { trim: [1.0, 0.72, 0.18], em: 0.45 },
    city: { trim: [0.22, 0.88, 1.0], em: 0.55 },
    swamp: { trim: [0.38, 1.0, 0.56], em: 0.48 },
    snow: { trim: [0.35, 0.9, 1.0], em: 0.55 },
    lava: { trim: [1.0, 0.42, 0.1], em: 0.72 },
    desert: { trim: [1.0, 0.82, 0.24], em: 0.48 },
    cyber: { trim: [0.1, 0.96, 1.0], em: 0.85 },
    jungle: { trim: [0.46, 0.96, 0.36], em: 0.48 },
    ocean: { trim: [0.22, 0.94, 0.88], em: 0.56 },
    grave: { trim: [0.76, 0.42, 1.0], em: 0.62 },
    crystal: { trim: [1.0, 0.48, 0.9], em: 0.72 },
    sky: { trim: [1.0, 0.86, 0.32], em: 0.6 },
    factory: { trim: [1.0, 0.68, 0.12], em: 0.55 },
    space: { trim: [0.28, 0.78, 1.0], em: 0.68 },
    void: { trim: [0.84, 0.34, 1.0], em: 0.78 },
  };
  const accent = themeAccent[theme] || { trim: [1.0, 0.82, 0.22], em: 0.55 };
  const hScale = 1.68;

  // Scale handcrafted coordinates from 2400x1800 base design across enlarged 4800x3600 arena
  const xyScale = WORLD_W / 2400;
  for (const b of boxes) {
    b.x0 = Math.round(b.x0 * xyScale);
    b.x1 = Math.round(b.x1 * xyScale);
    b.z0 = Math.round(b.z0 * xyScale);
    b.z1 = Math.round(b.z1 * xyScale);
    if (b.role === 'crate') {
      const hSpan = b.h1 - b.h0;
      const newH0 = Math.round(b.h0 * hScale);
      const newH1 = newH0 + Math.min(38, Math.round(hSpan * 1.18));
      b.h0 = newH0;
      b.h1 = newH1;
    } else {
      b.h0 = Math.round(b.h0 * hScale);
      b.h1 = Math.round(b.h1 * hScale);
    }
    if (!b.trimCol) b.trimCol = accent.trim;
    b.em = Math.max(b.em ?? 0, accent.em);
    if (b.role === 'platform' || b.role === 'bridge') {
      b.rail = true;
    }
  }
  for (const r of ramps) {
    r.x0 = Math.round(r.x0 * xyScale);
    r.x1 = Math.round(r.x1 * xyScale);
    r.z0 = Math.round(r.z0 * xyScale);
    r.z1 = Math.round(r.z1 * xyScale);
    r.hLow = Math.round(r.hLow * hScale);
    r.hHigh = Math.round(r.hHigh * hScale);
    if (r.stairs && r.stairs > 0) {
      r.stairs = Math.min(12, Math.max(6, Math.round(r.stairs * 1.35)));
    }
    if (!r.trimCol) r.trimCol = accent.trim;
    r.em = Math.max(r.em ?? 0, accent.em * 0.85);
  }

  // Place glowing yellow jump pads right next to tall platforms & bridges
  const jumpPads: MapJumpPad[] = [];
  const isClearSpot = (px: number, pz: number, padR: number): boolean => {
    if (px < 120 || px > WORLD_W - 120 || pz < 120 || pz > WORLD_H - 120) return false;
    if (Math.hypot(px - WORLD_W * 0.5, pz - WORLD_H * 0.5) < 190) return false;
    for (const bx of boxes) {
      if (bx.h0 > 20) continue;
      if (px + padR + 4 > bx.x0 && px - padR - 4 < bx.x1 && pz + padR + 4 > bx.z0 && pz - padR - 4 < bx.z1) {
        return false;
      }
    }
    for (const rm of ramps) {
      if (px + padR + 2 > rm.x0 && px - padR - 2 < rm.x1 && pz + padR + 2 > rm.z0 && pz - padR - 2 < rm.z1) {
        return false;
      }
    }
    for (const jp of jumpPads) {
      if (Math.hypot(px - jp.x, pz - jp.z) < padR + jp.r + 48) return false;
    }
    return true;
  };

  for (const b of boxes) {
    if ((b.role !== 'platform' && b.role !== 'bridge') || b.h1 < 44) continue;
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const padR = 30;
    const off = padR + 24;
    const candidates: [number, number][] = [
      [cx, b.z1 + off],
      [cx, b.z0 - off],
      [b.x1 + off, cz],
      [b.x0 - off, cz],
      [b.x0 - off * 0.72, b.z1 + off * 0.72],
      [b.x1 + off * 0.72, b.z1 + off * 0.72],
      [b.x0 - off * 0.72, b.z0 - off * 0.72],
      [b.x1 + off * 0.72, b.z0 - off * 0.72],
    ];
    let placed = 0;
    const want = b.h1 >= 80 && b.x1 - b.x0 >= 320 ? 2 : 1;
    const launchPower = Math.round(Math.min(720, Math.max(540, Math.sqrt(2 * 950 * (b.h1 + 42)))));
    for (const [px, pz] of candidates) {
      if (placed >= want) break;
      if (isClearSpot(px, pz, padR)) {
        jumpPads.push({ x: Math.round(px), z: Math.round(pz), y: 0, r: padR, power: launchPower });
        placed++;
      }
    }
  }

  // Natural Mountains, Rocky Ridges & Boulders distributed across the 4800x3600 terrain
  const mountains: MapMountain[] = [];
  const mountainMat: StructureMaterial =
    theme === 'snow'
      ? 'ice'
      : theme === 'lava'
      ? 'basalt'
      : theme === 'desert'
      ? 'sandstone'
      : theme === 'crystal'
      ? 'crystal'
      : theme === 'ocean'
      ? 'coral'
      : theme === 'void'
      ? 'void'
      : theme === 'space'
      ? 'metal'
      : 'stone';

  const spawnSafeZones: Array<[number, number, number]> = [
    [WORLD_W * 0.5, WORLD_H * 0.5, 250],
    [360, 520, 210],
    [360, WORLD_H * 0.5, 210],
    [360, WORLD_H - 520, 210],
    [WORLD_W - 360, 520, 210],
    [WORLD_W - 360, WORLD_H * 0.5, 210],
    [WORLD_W - 360, WORLD_H - 520, 210],
    [WORLD_W * 0.5, 380, 200],
    [WORLD_W * 0.5, WORLD_H - 380, 200],
  ];

  const canPlaceMountain = (mx: number, mz: number, rx: number, rz: number): boolean => {
    if (mx - rx < 115 || mx + rx > WORLD_W - 115 || mz - rz < 115 || mz + rz > WORLD_H - 115) return false;
    const maxR = Math.max(rx, rz);
    for (const [sx, sz, sr] of spawnSafeZones) {
      if (Math.hypot(mx - sx, mz - sz) < maxR + sr) return false;
    }
    const pad = 42;
    for (const bx of boxes) {
      const cx = clamp(mx, bx.x0 - pad, bx.x1 + pad);
      const cz = clamp(mz, bx.z0 - pad, bx.z1 + pad);
      const ux = (mx - cx) / rx;
      const uz = (mz - cz) / rz;
      if (ux * ux + uz * uz < 1) return false;
    }
    for (const rm of ramps) {
      const cx = clamp(mx, rm.x0 - pad, rm.x1 + pad);
      const cz = clamp(mz, rm.z0 - pad, rm.z1 + pad);
      const ux = (mx - cx) / rx;
      const uz = (mz - cz) / rz;
      if (ux * ux + uz * uz < 1) return false;
    }
    for (const jp of jumpPads) {
      const ux = (mx - jp.x) / (rx + jp.r + 36);
      const uz = (mz - jp.z) / (rz + jp.r + 36);
      if (ux * ux + uz * uz < 1) return false;
    }
    for (const om of mountains) {
      const sep = 58;
      const ux = (mx - om.x) / (rx + om.rx + sep);
      const uz = (mz - om.z) / (rz + om.rz + sep);
      if (ux * ux + uz * uz < 1) return false;
    }
    return true;
  };

  // Fixed anchor sectors spanning outer & midfield flanks so every match features rich mountain passes
  const mountainAnchors: Array<[number, number, 'mountain' | 'ridge']> = [
    [940, 560, 'mountain'],
    [3860, 560, 'mountain'],
    [940, 3040, 'mountain'],
    [3860, 3040, 'mountain'],
    [1640, 1280, 'mountain'],
    [3160, 2320, 'mountain'],
    [1640, 2320, 'mountain'],
    [3160, 1280, 'mountain'],
    [760, 1800, 'ridge'],
    [4040, 1800, 'ridge'],
    [2400, 1180, 'ridge'],
    [2400, 2420, 'ridge'],
    [1950, 520, 'ridge'],
    [2850, 3080, 'ridge'],
  ];

  for (let i = 0; i < mountainAnchors.length; i++) {
    const [ax, az, kind] = mountainAnchors[i];
    const baseRx = kind === 'mountain' ? 155 + mHash(i, stg, 11) * 75 : 115 + mHash(i, stg, 12) * 50;
    const baseRz = kind === 'mountain' ? 140 + mHash(i, stg, 13) * 65 : 85 + mHash(i, stg, 14) * 40;
    const baseH = kind === 'mountain' ? 210 + mHash(i, stg, 15) * 135 : 120 + mHash(i, stg, 16) * 60;
    for (let attempt = 0; attempt < 16; attempt++) {
      const jitterScale = attempt === 0 ? 110 : 220;
      const mx = Math.round(ax + (mHash(i, attempt, stg * 7 + 1) - 0.5) * jitterScale);
      const mz = Math.round(az + (mHash(i, attempt, stg * 7 + 2) - 0.5) * jitterScale);
      const shrink = Math.max(0.76, 1 - attempt * 0.02);
      const rx = Math.round(baseRx * shrink);
      const rz = Math.round(baseRz * shrink);
      if (canPlaceMountain(mx, mz, rx, rz)) {
        mountains.push({
          x: mx,
          z: mz,
          rx,
          rz,
          h: Math.round(baseH),
          seed: i * 97 + stg * 31 + attempt,
          kind,
          mat: mountainMat,
        });
        break;
      }
    }
  }

  // Scatter smaller craggy rock boulders/outcrops as mid-range natural cover
  for (let bIdx = 0; bIdx < 20; bIdx++) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const bx = Math.round(280 + mHash(bIdx, attempt, stg * 19 + 3) * (WORLD_W - 560));
      const bz = Math.round(260 + mHash(bIdx, attempt, stg * 19 + 4) * (WORLD_H - 520));
      const rx = Math.round(46 + mHash(bIdx, attempt, stg * 19 + 5) * 34);
      const rz = Math.round(42 + mHash(bIdx, attempt, stg * 19 + 6) * 32);
      const bh = Math.round(52 + mHash(bIdx, attempt, stg * 19 + 7) * 48);
      if (canPlaceMountain(bx, bz, rx, rz)) {
        mountains.push({
          x: bx,
          z: bz,
          rx,
          rz,
          h: bh,
          seed: 500 + bIdx * 53 + stg * 17,
          kind: 'boulder',
          mat: mountainMat,
        });
        break;
      }
    }
  }

  return { stg, theme, boxes, ramps, jumpPads, mountains };
}

export function getStageStructures(stg: number): StageStructureLayout {
  const safe = Math.max(1, Math.min(ST.length, Math.round(stg) || 1));
  let cached = layoutCache.get(safe);
  if (!cached) {
    cached = buildLayoutForStage(safe);
    layoutCache.set(safe, cached);
  }
  return cached;
}

/**
 * Highest walkable surface height below or near `curZ` at world position (x, z)
 * within entity footprint radius `r`.
 */
export function getMapFloorHeight(
  stg: number,
  x: number,
  z: number,
  curZ = 0,
  r = 10,
  stepTol = 11
): number {
  const layout = getStageStructures(stg);
  let best = 0;

  for (const b of layout.boxes) {
    if (b.h1 > curZ + stepTol) continue;
    if (x + r * 0.65 >= b.x0 && x - r * 0.65 <= b.x1 && z + r * 0.65 >= b.z0 && z - r * 0.65 <= b.z1) {
      if (b.h1 > best) best = b.h1;
    }
  }

  for (const ramp of layout.ramps) {
    const rh = sampleRampHeight(ramp, x, z, r * 0.45);
    if (rh !== null && rh <= curZ + stepTol + 6) {
      if (rh > best) best = rh;
    }
  }

  const mStepTol = Math.max(stepTol, 58);
  for (const m of layout.mountains) {
    const mh = sampleMountainHeight(m, x, z, r * 0.45);
    if (mh !== null && mh <= curZ + mStepTol) {
      if (mh > best) best = mh;
    }
  }

  return best;
}

/**
 * Horizontal circle vs walkable solid structure resolution.
 * Respects overpasses/bridges (walk under when `curZ + bodyH <= b.h0`, walk on top when `curZ >= b.h1 - stepH`).
 */
export function resolveCircleMapStructures(
  stg: number,
  x: number,
  z: number,
  curZ: number,
  r: number,
  stepH = 10,
  bodyH = 30
): { x: number; z: number; blocked: boolean } {
  const layout = getStageStructures(stg);
  let cx = x;
  let cz = z;
  let blocked = false;

  for (let pass = 0; pass < 2; pass++) {
    for (const b of layout.boxes) {
      // Clear above or below bridge
      if (curZ >= b.h1 - stepH) continue;
      if (curZ + bodyH <= b.h0 + 1) continue;

      const closestX = clamp(cx, b.x0, b.x1);
      const closestZ = clamp(cz, b.z0, b.z1);
      const dx = cx - closestX;
      const dz = cz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= r * r) continue;

      blocked = true;
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = r - dist;
        cx += (dx / dist) * push;
        cz += (dz / dist) * push;
      } else {
        // Inside AABB: push out along shallowest axis
        const dLeft = cx - b.x0;
        const dRight = b.x1 - cx;
        const dTop = cz - b.z0;
        const dBot = b.z1 - cz;
        const minD = Math.min(dLeft, dRight, dTop, dBot);
        if (minD === dLeft) cx = b.x0 - r;
        else if (minD === dRight) cx = b.x1 + r;
        else if (minD === dTop) cz = b.z0 - r;
        else cz = b.z1 + r;
      }
    }

    // Natural elliptical mountain & boulder slope resolution:
    // Entities climb smoothly up slopes to the summit without horizontal slipping;
    // only push outward if deeply embedded below a sheer slope face (mh > curZ + 58).
    for (const m of layout.mountains) {
      if (curZ >= m.h - 4) continue;
      const mh = sampleMountainHeight(m, cx, cz, r * 0.45);
      if (mh === null || mh <= curZ + 58) continue;
      const targetH = Math.max(0, Math.min(m.h, curZ + 28));
      const taper = Math.max(0.22, 1 - (0.78 * targetH) / Math.max(1, m.h));
      const erx = m.rx * taper + r * 0.45;
      const erz = m.rz * taper + r * 0.45;
      const nx = (cx - m.x) / erx;
      const nz = (cz - m.z) / erz;
      const distSq = nx * nx + nz * nz;
      if (distSq >= 1) continue;
      blocked = true;
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        cx = m.x + (nx / dist) * erx;
        cz = m.z + (nz / dist) * erz;
      } else {
        cx = m.x + erx;
      }
    }
  }

  return { x: cx, z: cz, blocked };
}

export interface StructureHit {
  t: number;
  x: number;
  z: number;
  h: number;
  nx: number;
  nz: number;
  nh: number;
}

/**
 * Exact 3D raycast against all boxes and ramp wedges of a stage.
 * Coordinates: (ox, oz, oh) = (worldX, worldZ_2dY, elevationH).
 */
export function raycastMapStructures(
  stg: number,
  ox: number,
  oz: number,
  oh: number,
  dx: number,
  dz: number,
  dh: number,
  maxDist: number
): StructureHit | null {
  const layout = getStageStructures(stg);
  let bestT = maxDist;
  let bestHit: StructureHit | null = null;

  for (const b of layout.boxes) {
    let tmin = 0;
    let tmax = bestT;
    let hnx = 0;
    let hnz = 0;
    let hnh = 0;

    const axes: [number, number, number, number, number, number, number][] = [
      [ox, dx, b.x0, b.x1, 1, 0, 0],
      [oz, dz, b.z0, b.z1, 0, 1, 0],
      [oh, dh, b.h0, b.h1, 0, 0, 1],
    ];
    let miss = false;
    for (const [o, d, minB, maxB, ax, az, ah] of axes) {
      if (Math.abs(d) < 1e-8) {
        if (o < minB || o > maxB) {
          miss = true;
          break;
        }
      } else {
        const inv = 1 / d;
        let t1 = (minB - o) * inv;
        let t2 = (maxB - o) * inv;
        let sign = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          sign = 1;
        }
        if (t1 > tmin) {
          tmin = t1;
          hnx = ax * sign;
          hnz = az * sign;
          hnh = ah * sign;
        }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) {
          miss = true;
          break;
        }
      }
    }
    if (!miss && tmin >= 0 && tmin < bestT) {
      bestT = tmin;
      bestHit = {
        t: tmin,
        x: ox + dx * tmin,
        z: oz + dz * tmin,
        h: oh + dh * tmin,
        nx: hnx,
        nz: hnz,
        nh: hnh,
      };
    }
  }

  // Approximate ramp wedge check by stepping / solving top plane intersection
  for (const r of layout.ramps) {
    // Broadphase against ramp bounding box [x0..x1, z0..z1, 0..hHigh]
    let tmin = 0;
    let tmax = bestT;
    const checks: [number, number, number, number][] = [
      [ox, dx, r.x0, r.x1],
      [oz, dz, r.z0, r.z1],
      [oh, dh, 0, r.hHigh],
    ];
    let miss = false;
    for (const [o, d, mn, mx] of checks) {
      if (Math.abs(d) < 1e-8) {
        if (o < mn || o > mx) {
          miss = true;
          break;
        }
      } else {
        const inv = 1 / d;
        let t1 = (mn - o) * inv;
        let t2 = (mx - o) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) {
          miss = true;
          break;
        }
      }
    }
    if (miss) continue;

    // Solve exact ray vs inclined plane h(x, z)
    const span = r.dir === '+x' || r.dir === '-x' ? Math.max(1, r.x1 - r.x0) : Math.max(1, r.z1 - r.z0);
    const slope = (r.hHigh - r.hLow) / span;
    let k0 = 0;
    let k1 = 0;
    let sx = 0;
    let sz = 0;
    if (r.dir === '+x') {
      k0 = r.hLow + slope * (ox - r.x0);
      k1 = slope * dx;
      sx = -slope;
    } else if (r.dir === '-x') {
      k0 = r.hLow + slope * (r.x1 - ox);
      k1 = -slope * dx;
      sx = slope;
    } else if (r.dir === '+z') {
      k0 = r.hLow + slope * (oz - r.z0);
      k1 = slope * dz;
      sz = -slope;
    } else {
      k0 = r.hLow + slope * (r.z1 - oz);
      k1 = -slope * dz;
      sz = slope;
    }
    const denom = dh - k1;
    if (Math.abs(denom) > 1e-7) {
      const tPlane = (k0 - oh) / denom;
      if (tPlane >= tmin && tPlane <= tmax && tPlane < bestT) {
        const ix = ox + dx * tPlane;
        const iz = oz + dz * tPlane;
        if (ix >= r.x0 - 0.1 && ix <= r.x1 + 0.1 && iz >= r.z0 - 0.1 && iz <= r.z1 + 0.1) {
          const nLen = Math.hypot(sx, sz, 1) || 1;
          bestT = tPlane;
          bestHit = {
            t: tPlane,
            x: ix,
            z: iz,
            h: oh + dh * tPlane,
            nx: sx / nLen,
            nz: sz / nLen,
            nh: 1 / nLen,
          };
        }
      }
    }
  }

  // Exact raycast against tapered natural mountains & boulders
  for (const m of layout.mountains) {
    // Broadphase vertical span [0..m.h]
    let tLo = 0;
    let tHi = bestT;
    if (Math.abs(dh) < 1e-8) {
      if (oh < 0 || oh > m.h) continue;
    } else {
      let ta = (0 - oh) / dh;
      let tb = (m.h - oh) / dh;
      if (ta > tb) {
        const tmp = ta;
        ta = tb;
        tb = tmp;
      }
      tLo = Math.max(0, ta);
      tHi = Math.min(bestT, tb);
      if (tLo > tHi) continue;
    }

    const invRx = 1 / Math.max(1, m.rx);
    const invRz = 1 / Math.max(1, m.rz);
    const invH = 1 / Math.max(1, m.h);
    const X0 = (ox - m.x) * invRx;
    const DX = dx * invRx;
    const Z0 = (oz - m.z) * invRz;
    const DZ = dz * invRz;
    const K0 = 1 - 0.78 * oh * invH;
    const K1 = -0.78 * dh * invH;

    const A = DX * DX + DZ * DZ - K1 * K1;
    const B = 2 * (X0 * DX + Z0 * DZ - K0 * K1);
    const C = X0 * X0 + Z0 * Z0 - K0 * K0;

    // Check entry at tLo (if ray starts inside mountain frustum / summit crown)
    const valLo = A * tLo * tLo + B * tLo + C;
    if (valLo <= 0) {
      const ix = ox + dx * tLo;
      const iz = oz + dz * tLo;
      const ih = oh + dh * tLo;
      if (ih >= m.h - 0.5) {
        bestT = tLo;
        bestHit = { t: tLo, x: ix, z: iz, h: ih, nx: 0, nz: 0, nh: 1 };
      } else {
        const nxRaw = (ix - m.x) * invRx * invRx;
        const nzRaw = (iz - m.z) * invRz * invRz;
        const nhRaw = 0.78 * invH;
        const nl = Math.hypot(nxRaw, nzRaw, nhRaw) || 1;
        bestT = tLo;
        bestHit = {
          t: tLo,
          x: ix,
          z: iz,
          h: ih,
          nx: nxRaw / nl,
          nz: nzRaw / nl,
          nh: nhRaw / nl,
        };
      }
      continue;
    }

    if (Math.abs(A) < 1e-8) {
      if (Math.abs(B) > 1e-8) {
        const tHit = -C / B;
        if (tHit >= tLo && tHit <= tHi && tHit < bestT) {
          const ix = ox + dx * tHit;
          const iz = oz + dz * tHit;
          const ih = oh + dh * tHit;
          const nxRaw = (ix - m.x) * invRx * invRx;
          const nzRaw = (iz - m.z) * invRz * invRz;
          const nhRaw = 0.78 * invH;
          const nl = Math.hypot(nxRaw, nzRaw, nhRaw) || 1;
          bestT = tHit;
          bestHit = { t: tHit, x: ix, z: iz, h: ih, nx: nxRaw / nl, nz: nzRaw / nl, nh: nhRaw / nl };
        }
      }
    } else {
      const disc = B * B - 4 * A * C;
      if (disc >= 0) {
        const s = Math.sqrt(disc);
        const t1 = (-B - s) / (2 * A);
        const t2 = (-B + s) / (2 * A);
        const cand = t1 >= tLo && t1 <= tHi ? t1 : t2 >= tLo && t2 <= tHi ? t2 : -1;
        if (cand >= 0 && cand < bestT) {
          const ix = ox + dx * cand;
          const iz = oz + dz * cand;
          const ih = oh + dh * cand;
          const nxRaw = (ix - m.x) * invRx * invRx;
          const nzRaw = (iz - m.z) * invRz * invRz;
          const nhRaw = 0.78 * invH;
          const nl = Math.hypot(nxRaw, nzRaw, nhRaw) || 1;
          bestT = cand;
          bestHit = { t: cand, x: ix, z: iz, h: ih, nx: nxRaw / nl, nz: nzRaw / nl, nh: nhRaw / nl };
        }
      }
    }
  }

  return bestHit;
}

/** Fast point-inside-structure test for moving bullets / projectiles. */
export function pointHitsMapStructures(stg: number, x: number, z: number, h: number, pad = 0): boolean {
  const layout = getStageStructures(stg);
  for (const b of layout.boxes) {
    if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad && h >= b.h0 - pad && h <= b.h1 + pad) {
      return true;
    }
  }
  for (const r of layout.ramps) {
    const rh = sampleRampHeight(r, x, z, pad);
    if (rh !== null && h >= -pad && h <= rh + pad) {
      return true;
    }
  }
  for (const m of layout.mountains) {
    if (h < -pad || h > m.h + pad) continue;
    const taper = Math.max(0.22, 1 - (0.78 * Math.max(0, h)) / Math.max(1, m.h));
    const ux = (x - m.x) / (m.rx * taper + pad);
    const uz = (z - m.z) / (m.rz * taper + pad);
    if (ux * ux + uz * uz <= 1) return true;
  }
  return false;
}

/**
 * Returns true when an entity at (x, z, curZ) is tucked underneath a staircase,
 * ramp slope, or elevated bridge/roof deck (used for PvP AI stealth).
 */
export function isEntityUnderCover(
  stg: number,
  x: number,
  z: number,
  curZ = 0,
  pad = 4
): boolean {
  const layout = getStageStructures(stg);
  for (const r of layout.ramps) {
    const rh = sampleRampHeight(r, x, z, pad);
    if (rh !== null && curZ < rh - 5 && rh >= 11) {
      return true;
    }
  }
  for (const b of layout.boxes) {
    if (b.h0 >= 20 && curZ + 3 < b.h0) {
      if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns true when an entity is in an ambush cover position: under a bridge/ramp,
 * hugged right beside a wall/crate/pillar/platform edge, or crouched near a mountain boulder flank.
 */
export function hasAmbushCover(
  stg: number,
  x: number,
  z: number,
  curZ = 0
): boolean {
  if (isEntityUnderCover(stg, x, z, curZ, 6)) return true;
  const layout = getStageStructures(stg);
  for (const b of layout.boxes) {
    if (b.h1 - b.h0 < 16) continue;
    if (curZ > b.h1 + 6) continue;
    const cx = clamp(x, b.x0, b.x1);
    const cz = clamp(z, b.z0, b.z1);
    const dist = Math.hypot(x - cx, z - cz);
    if (dist <= 38) return true;
  }
  for (const m of layout.mountains) {
    if (m.h < 22) continue;
    if (curZ > m.h * 0.72) continue;
    const ux = (x - m.x) / Math.max(1, m.rx + 34);
    const uz = (z - m.z) / Math.max(1, m.rz + 34);
    const u = Math.hypot(ux, uz);
    if (u <= 1.0 && u >= 0.45) return true;
  }
  return false;
}

/**
 * Finds a nearby cover / ambush coordinate for AI bots (under bridges or on the concealed side
 * of obstacles/boulders relative to a threat position).
 */
export function findNearestAmbushSpot(
  stg: number,
  bx: number,
  bz: number,
  enemyX?: number,
  enemyY?: number
): { x: number; z: number } | null {
  const layout = getStageStructures(stg);
  let bestScore = Infinity;
  let best: { x: number; z: number } | null = null;
  const hasEnemy = enemyX !== undefined && enemyY !== undefined;

  for (const b of layout.boxes) {
    if (b.role === 'bridge' || (b.h0 >= 22 && b.x1 - b.x0 >= 60)) {
      const cx = (b.x0 + b.x1) * 0.5;
      const cz = (b.z0 + b.z1) * 0.5;
      const d = Math.hypot(cx - bx, cz - bz);
      if (d < 900 && d < bestScore) {
        bestScore = d * 0.85;
        best = { x: cx, z: cz };
      }
      continue;
    }
    if (b.h1 - b.h0 < 18) continue;
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const hw = (b.x1 - b.x0) * 0.5 + 22;
    const hd = (b.z1 - b.z0) * 0.5 + 22;
    let sx = cx;
    let sz = cz;
    if (hasEnemy) {
      const dx = cx - enemyX!;
      const dy = cz - enemyY!;
      const l = Math.hypot(dx, dy) || 1;
      sx = cx + (dx / l) * Math.max(24, Math.min(hw, 42));
      sz = cz + (dy / l) * Math.max(24, Math.min(hd, 42));
    } else {
      const dx = bx - cx;
      const dy = bz - cz;
      const l = Math.hypot(dx, dy) || 1;
      sx = cx + (dx / l) * Math.max(24, Math.min(hw, 42));
      sz = cz + (dy / l) * Math.max(24, Math.min(hd, 42));
    }
    sx = clamp(sx, 36, WORLD_W - 36);
    sz = clamp(sz, 36, WORLD_H - 36);
    const d = Math.hypot(sx - bx, sz - bz);
    if (d < 760 && d < bestScore) {
      bestScore = d;
      best = { x: sx, z: sz };
    }
  }

  for (const m of layout.mountains) {
    if (m.h < 24) continue;
    const dirX = hasEnemy ? m.x - enemyX! : bx - m.x;
    const dirY = hasEnemy ? m.z - enemyY! : bz - m.z;
    const l = Math.hypot(dirX, dirY) || 1;
    const sx = clamp(m.x + (dirX / l) * (m.rx + 18), 36, WORLD_W - 36);
    const sz = clamp(m.z + (dirY / l) * (m.rz + 18), 36, WORLD_H - 36);
    const d = Math.hypot(sx - bx, sz - bz);
    if (d < 720 && d < bestScore) {
      bestScore = d * 1.08;
      best = { x: sx, z: sz };
    }
  }

  return best;
}

/**
 * Exact 3D line-of-sight check between two points against all stage boxes, walls,
 * bridges, stairs, and ramps.
 */
export function hasLineOfSight(
  stg: number,
  ax: number,
  az: number,
  ah: number,
  bx: number,
  bz: number,
  bh: number
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dh = bh - ah;
  const dist = Math.hypot(dx, dz, dh);
  if (dist < 8) return true;
  const hit = raycastMapStructures(stg, ax, az, ah, dx / dist, dz / dist, dh / dist, dist - 2);
  return hit === null;
}

/**
 * Returns the yellow jump pad triggered by an entity at (x, z, curZ), or null.
 */
export function findTriggeredJumpPad(
  stg: number,
  x: number,
  z: number,
  curZ = 0,
  entR = 10
): MapJumpPad | null {
  const layout = getStageStructures(stg);
  for (const pad of layout.jumpPads) {
    if (curZ > pad.y + 14 || curZ < pad.y - 6) continue;
    if (Math.hypot(x - pad.x, z - pad.z) <= pad.r + entR * 0.65) {
      return pad;
    }
  }
  return null;
}

