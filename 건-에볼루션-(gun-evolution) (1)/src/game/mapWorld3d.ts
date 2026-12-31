import { ST } from './data';
import {
  getStageStructures,
  MapMountain,
  MapStructureBox,
  MapStructureRamp,
  MAX_VIEW_DISTANCE,
  StructureMaterial,
} from './mapStructures';
import { MapTheme, WeatherMode } from './types';

export type Vec3 = [number, number, number];

export interface RealMapPalette {
  skyTop: Vec3;
  skyHorizon: Vec3;
  fog: Vec3;
  sunCol: Vec3;
  sunDir: Vec3;
  groundA: Vec3;
  groundB: Vec3;
  groundPatch: Vec3;
  outerGround: Vec3;
  road: Vec3;
  roadLine: Vec3;
  wall: Vec3;
  trim: Vec3;
  foliageA: Vec3;
  foliageB: Vec3;
  rock: Vec3;
  trunk: Vec3;
  hasStars: boolean;
  hasClouds: boolean;
  waterPool?: Vec3;
}

export interface WeatherAtmosphere {
  weather: WeatherMode;
  pal: RealMapPalette;
  ambient: number;
  litScale: number;
  fogStart: number;
  fogSpan: number;
  fogMax: number;
  farClip: number;
  sightLimit: number;
  pointLightRange: number;
  rainIntensity: number;
  isNight: boolean;
  isEvening: boolean;
  showSunDisc: boolean;
  showMoonDisc: boolean;
  skyRotationSpeed: number;
}

export const WEATHER_OPTIONS: Array<{ id: WeatherMode; label: string; icon: string; desc: string }> = [
  { id: 'clear', label: '맑음', icon: '☀️', desc: '맑은 낮 · 맵 절반 시야' },
  { id: 'rain', label: '비', icon: '🌧️', desc: '빗줄기 · 물웅덩이' },
  { id: 'evening', label: '저녁', icon: '🌇', desc: '황혼 노을 · 긴 그림자' },
  { id: 'night', label: '밤', icon: '🌙', desc: '칠흑 밤 · 손전등 시야' },
  { id: 'fog', label: '안개', icon: '🌫️', desc: '짙은 안개 · 짧은 시야' },
];

export function getWeatherSightLimit(weather: WeatherMode): number {
  switch (weather) {
    case 'fog':
      return 1020;
    case 'night':
      return 1680;
    case 'rain':
      return 1840;
    case 'evening':
      return 2220;
    case 'clear':
    default:
      return MAX_VIEW_DISTANCE * 0.94; // ~2256, strictly <= half of 4800 map
  }
}

export function getWeatherDetectScale(weather: WeatherMode): number {
  switch (weather) {
    case 'fog':
      return 0.42;
    case 'night':
      return 0.58;
    case 'rain':
      return 0.72;
    case 'evening':
      return 0.86;
    case 'clear':
    default:
      return 1.0;
  }
}

export function getWeatherEnemySightRadius(weather: WeatherMode, isPvp: boolean): number {
  const base = isPvp ? 920 : 780;
  return Math.round(base * getWeatherDetectScale(weather));
}

export function getWeatherAtmosphere(theme: MapTheme, weather: WeatherMode = 'clear'): WeatherAtmosphere {
  const base = getRealMapPalette(theme);
  const scaleV = (v: Vec3, k: number): Vec3 => [clamp01(v[0] * k), clamp01(v[1] * k), clamp01(v[2] * k)];

  if (weather === 'rain') {
    const skyTop = mix3(base.skyTop, [0.14, 0.19, 0.25], 0.72);
    const skyHorizon = mix3(base.skyHorizon, [0.34, 0.4, 0.48], 0.76);
    const fog = mix3(base.fog, [0.32, 0.38, 0.46], 0.78);
    return {
      weather,
      pal: {
        ...base,
        skyTop,
        skyHorizon,
        fog,
        sunCol: [0.68, 0.76, 0.88],
        sunDir: [-0.35, 0.72, -0.58],
        groundA: mix3(scaleV(base.groundA, 0.72), [0.18, 0.22, 0.27], 0.22),
        groundB: mix3(scaleV(base.groundB, 0.7), [0.16, 0.2, 0.25], 0.24),
        outerGround: mix3(scaleV(base.outerGround, 0.72), fog, 0.25),
        road: scaleV(base.road, 0.72),
        wall: scaleV(base.wall, 0.78),
        rock: scaleV(base.rock, 0.78),
        foliageA: scaleV(base.foliageA, 0.8),
        foliageB: scaleV(base.foliageB, 0.76),
        hasStars: false,
        hasClouds: true,
        waterPool: base.waterPool || [0.22, 0.32, 0.4],
      },
      ambient: 0.36,
      litScale: 0.38,
      fogStart: 360,
      fogSpan: 1320,
      fogMax: 1.0,
      farClip: 1960,
      sightLimit: getWeatherSightLimit(weather),
      pointLightRange: 0,
      rainIntensity: 1,
      isNight: false,
      isEvening: false,
      showSunDisc: false,
      showMoonDisc: false,
      skyRotationSpeed: 0.14,
    };
  }

  if (weather === 'evening') {
    const skyTop = mix3(base.skyTop, [0.21, 0.13, 0.34], 0.78);
    const skyHorizon = mix3(base.skyHorizon, [0.96, 0.47, 0.22], 0.8);
    const fog = mix3(base.fog, [0.76, 0.44, 0.28], 0.76);
    return {
      weather,
      pal: {
        ...base,
        skyTop,
        skyHorizon,
        fog,
        sunCol: [1.0, 0.64, 0.34],
        sunDir: [-0.74, 0.24, -0.62],
        groundA: mix3(base.groundA, [0.46, 0.29, 0.21], 0.26),
        groundB: mix3(base.groundB, [0.42, 0.25, 0.19], 0.26),
        outerGround: mix3(base.outerGround, [0.36, 0.22, 0.18], 0.35),
        rock: mix3(base.rock, [0.48, 0.33, 0.26], 0.25),
        wall: mix3(base.wall, [0.5, 0.35, 0.28], 0.22),
        hasClouds: true,
      },
      ambient: 0.4,
      litScale: 0.56,
      fogStart: 560,
      fogSpan: 1460,
      fogMax: 1.0,
      farClip: 2260,
      sightLimit: getWeatherSightLimit(weather),
      pointLightRange: 0,
      rainIntensity: 0,
      isNight: false,
      isEvening: true,
      showSunDisc: true,
      showMoonDisc: false,
      skyRotationSpeed: 0.05,
    };
  }

  if (weather === 'night') {
    const skyTop: Vec3 = [0.015, 0.024, 0.075];
    const skyHorizon: Vec3 = [0.065, 0.095, 0.185];
    const fog: Vec3 = [0.045, 0.068, 0.135];
    return {
      weather,
      pal: {
        ...base,
        skyTop,
        skyHorizon,
        fog,
        sunCol: [0.52, 0.66, 0.94],
        sunDir: [0.42, 0.52, -0.74],
        groundA: mix3(scaleV(base.groundA, 0.38), [0.07, 0.09, 0.16], 0.4),
        groundB: mix3(scaleV(base.groundB, 0.36), [0.06, 0.08, 0.14], 0.42),
        groundPatch: mix3(scaleV(base.groundPatch, 0.4), [0.08, 0.1, 0.18], 0.35),
        outerGround: [0.035, 0.048, 0.095],
        road: mix3(scaleV(base.road, 0.42), [0.07, 0.09, 0.15], 0.35),
        wall: mix3(scaleV(base.wall, 0.46), [0.1, 0.13, 0.2], 0.32),
        rock: mix3(scaleV(base.rock, 0.44), [0.09, 0.12, 0.19], 0.32),
        trunk: scaleV(base.trunk, 0.45),
        foliageA: scaleV(base.foliageA, 0.42),
        foliageB: scaleV(base.foliageB, 0.46),
        hasStars: true,
        hasClouds: false,
      },
      ambient: 0.21,
      litScale: 0.35,
      fogStart: 320,
      fogSpan: 1240,
      fogMax: 1.0,
      farClip: 1860,
      sightLimit: getWeatherSightLimit(weather),
      pointLightRange: 380,
      rainIntensity: 0,
      isNight: true,
      isEvening: false,
      showSunDisc: false,
      showMoonDisc: true,
      skyRotationSpeed: 0.02,
    };
  }

  if (weather === 'fog') {
    const mist: Vec3 = [0.73, 0.78, 0.82];
    const skyTop: Vec3 = [0.6, 0.66, 0.72];
    return {
      weather,
      pal: {
        ...base,
        skyTop,
        skyHorizon: mist,
        fog: mist,
        sunCol: [0.85, 0.88, 0.92],
        groundA: mix3(base.groundA, mist, 0.32),
        groundB: mix3(base.groundB, mist, 0.34),
        outerGround: mix3(base.outerGround, mist, 0.55),
        rock: mix3(base.rock, mist, 0.28),
        wall: mix3(base.wall, mist, 0.28),
        hasStars: false,
        hasClouds: true,
      },
      ambient: 0.55,
      litScale: 0.25,
      fogStart: 100,
      fogSpan: 880,
      fogMax: 1.0,
      farClip: 1240,
      sightLimit: getWeatherSightLimit(weather),
      pointLightRange: 0,
      rainIntensity: 0,
      isNight: false,
      isEvening: false,
      showSunDisc: false,
      showMoonDisc: false,
      skyRotationSpeed: 0.04,
    };
  }

  // Clear mode (default) — caps view distance at half map (<= 2400)
  return {
    weather: 'clear',
    pal: base,
    ambient: 0.46,
    litScale: 0.6,
    fogStart: 680,
    fogSpan: 1480,
    fogMax: 1.0,
    farClip: 2360,
    sightLimit: getWeatherSightLimit('clear'),
    pointLightRange: 0,
    rainIntensity: 0,
    isNight: false,
    isEvening: false,
    showSunDisc: true,
    showMoonDisc: false,
    skyRotationSpeed: 0.03,
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mix3(a: Vec3, b: Vec3, t: number): Vec3 {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function hash2(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const n00 = hash2(xi, yi, seed);
  const n10 = hash2(xi + 1, yi, seed);
  const n01 = hash2(xi, yi + 1, seed);
  const n11 = hash2(xi + 1, yi + 1, seed);
  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

function fbm(x: number, y: number, seed: number): number {
  return smoothNoise(x, y, seed) * 0.65 + smoothNoise(x * 2.13, y * 2.13, seed + 17) * 0.35;
}

export function getRealMapPalette(theme: MapTheme): RealMapPalette {
  switch (theme) {
    case 'wasteland':
      return {
        skyTop: [0.32, 0.44, 0.62],
        skyHorizon: [0.76, 0.64, 0.48],
        fog: [0.68, 0.58, 0.45],
        sunCol: [1.0, 0.9, 0.7],
        sunDir: [-0.55, 0.52, -0.65],
        groundA: [0.46, 0.39, 0.29],
        groundB: [0.39, 0.34, 0.24],
        groundPatch: [0.36, 0.4, 0.23],
        outerGround: [0.34, 0.29, 0.21],
        road: [0.3, 0.27, 0.23],
        roadLine: [0.72, 0.66, 0.46],
        wall: [0.48, 0.43, 0.36],
        trim: [0.62, 0.46, 0.28],
        foliageA: [0.38, 0.42, 0.21],
        foliageB: [0.46, 0.45, 0.25],
        rock: [0.45, 0.41, 0.35],
        trunk: [0.35, 0.25, 0.16],
        hasStars: false,
        hasClouds: true,
      };
    case 'city':
      return {
        skyTop: [0.28, 0.46, 0.74],
        skyHorizon: [0.68, 0.78, 0.88],
        fog: [0.62, 0.72, 0.82],
        sunCol: [1.0, 0.96, 0.88],
        sunDir: [-0.45, 0.68, -0.58],
        groundA: [0.27, 0.29, 0.32],
        groundB: [0.32, 0.34, 0.37],
        groundPatch: [0.48, 0.49, 0.47],
        outerGround: [0.22, 0.24, 0.26],
        road: [0.18, 0.19, 0.22],
        roadLine: [0.85, 0.76, 0.34],
        wall: [0.54, 0.55, 0.56],
        trim: [0.38, 0.4, 0.42],
        foliageA: [0.23, 0.44, 0.22],
        foliageB: [0.28, 0.5, 0.26],
        rock: [0.48, 0.49, 0.52],
        trunk: [0.34, 0.24, 0.16],
        hasStars: false,
        hasClouds: true,
      };
    case 'swamp':
      return {
        skyTop: [0.18, 0.28, 0.25],
        skyHorizon: [0.45, 0.54, 0.43],
        fog: [0.4, 0.49, 0.39],
        sunCol: [0.88, 0.92, 0.74],
        sunDir: [-0.4, 0.55, -0.72],
        groundA: [0.24, 0.32, 0.21],
        groundB: [0.29, 0.27, 0.18],
        groundPatch: [0.2, 0.36, 0.22],
        outerGround: [0.16, 0.22, 0.15],
        road: [0.26, 0.22, 0.16],
        roadLine: [0.34, 0.4, 0.24],
        wall: [0.32, 0.28, 0.21],
        trim: [0.3, 0.46, 0.24],
        foliageA: [0.18, 0.38, 0.17],
        foliageB: [0.26, 0.45, 0.19],
        rock: [0.34, 0.37, 0.31],
        trunk: [0.26, 0.2, 0.13],
        hasStars: false,
        hasClouds: true,
        waterPool: [0.17, 0.29, 0.22],
      };
    case 'snow':
      return {
        skyTop: [0.34, 0.54, 0.8],
        skyHorizon: [0.78, 0.87, 0.96],
        fog: [0.74, 0.83, 0.92],
        sunCol: [1.0, 0.98, 0.94],
        sunDir: [-0.42, 0.56, -0.7],
        groundA: [0.78, 0.84, 0.9],
        groundB: [0.7, 0.77, 0.85],
        groundPatch: [0.5, 0.57, 0.65],
        outerGround: [0.64, 0.72, 0.81],
        road: [0.42, 0.45, 0.5],
        roadLine: [0.88, 0.91, 0.96],
        wall: [0.54, 0.58, 0.64],
        trim: [0.85, 0.9, 0.96],
        foliageA: [0.16, 0.32, 0.23],
        foliageB: [0.86, 0.91, 0.96],
        rock: [0.46, 0.5, 0.56],
        trunk: [0.32, 0.22, 0.15],
        hasStars: false,
        hasClouds: true,
        waterPool: [0.46, 0.72, 0.88],
      };
    case 'lava':
      return {
        skyTop: [0.15, 0.08, 0.09],
        skyHorizon: [0.54, 0.22, 0.1],
        fog: [0.42, 0.17, 0.09],
        sunCol: [1.0, 0.56, 0.24],
        sunDir: [0.4, 0.45, -0.75],
        groundA: [0.19, 0.16, 0.16],
        groundB: [0.14, 0.12, 0.13],
        groundPatch: [0.27, 0.2, 0.17],
        outerGround: [0.12, 0.09, 0.09],
        road: [0.24, 0.19, 0.17],
        roadLine: [0.96, 0.42, 0.12],
        wall: [0.22, 0.18, 0.18],
        trim: [0.92, 0.36, 0.1],
        foliageA: [0.25, 0.18, 0.16],
        foliageB: [0.95, 0.42, 0.12],
        rock: [0.21, 0.18, 0.18],
        trunk: [0.16, 0.13, 0.12],
        hasStars: false,
        hasClouds: false,
        waterPool: [0.95, 0.38, 0.09],
      };
    case 'desert':
      return {
        skyTop: [0.26, 0.52, 0.82],
        skyHorizon: [0.87, 0.78, 0.58],
        fog: [0.82, 0.73, 0.54],
        sunCol: [1.0, 0.94, 0.76],
        sunDir: [-0.38, 0.72, -0.58],
        groundA: [0.72, 0.58, 0.37],
        groundB: [0.65, 0.51, 0.32],
        groundPatch: [0.57, 0.44, 0.28],
        outerGround: [0.6, 0.47, 0.3],
        road: [0.54, 0.44, 0.31],
        roadLine: [0.76, 0.65, 0.44],
        wall: [0.58, 0.47, 0.33],
        trim: [0.74, 0.61, 0.41],
        foliageA: [0.33, 0.48, 0.24],
        foliageB: [0.42, 0.55, 0.28],
        rock: [0.56, 0.44, 0.3],
        trunk: [0.42, 0.32, 0.21],
        hasStars: false,
        hasClouds: true,
      };
    case 'cyber':
      return {
        skyTop: [0.06, 0.09, 0.2],
        skyHorizon: [0.19, 0.26, 0.44],
        fog: [0.14, 0.2, 0.36],
        sunCol: [0.55, 0.82, 1.0],
        sunDir: [-0.5, 0.55, -0.66],
        groundA: [0.16, 0.19, 0.25],
        groundB: [0.13, 0.15, 0.21],
        groundPatch: [0.21, 0.24, 0.31],
        outerGround: [0.1, 0.12, 0.18],
        road: [0.12, 0.14, 0.19],
        roadLine: [0.18, 0.78, 0.92],
        wall: [0.23, 0.26, 0.34],
        trim: [0.12, 0.78, 0.94],
        foliageA: [0.14, 0.62, 0.82],
        foliageB: [0.85, 0.24, 0.56],
        rock: [0.22, 0.25, 0.32],
        trunk: [0.18, 0.2, 0.26],
        hasStars: true,
        hasClouds: false,
      };
    case 'jungle':
      return {
        skyTop: [0.28, 0.54, 0.74],
        skyHorizon: [0.68, 0.82, 0.76],
        fog: [0.58, 0.74, 0.66],
        sunCol: [1.0, 0.95, 0.82],
        sunDir: [-0.45, 0.66, -0.58],
        groundA: [0.24, 0.41, 0.19],
        groundB: [0.2, 0.35, 0.16],
        groundPatch: [0.34, 0.27, 0.18],
        outerGround: [0.16, 0.29, 0.13],
        road: [0.36, 0.28, 0.19],
        roadLine: [0.46, 0.39, 0.26],
        wall: [0.36, 0.35, 0.29],
        trim: [0.24, 0.46, 0.2],
        foliageA: [0.16, 0.42, 0.15],
        foliageB: [0.25, 0.52, 0.21],
        rock: [0.39, 0.4, 0.36],
        trunk: [0.34, 0.22, 0.13],
        hasStars: false,
        hasClouds: true,
        waterPool: [0.16, 0.45, 0.42],
      };
    case 'ocean':
      return {
        skyTop: [0.07, 0.26, 0.42],
        skyHorizon: [0.18, 0.5, 0.66],
        fog: [0.15, 0.42, 0.58],
        sunCol: [0.58, 0.88, 0.98],
        sunDir: [0.0, 0.92, -0.35],
        groundA: [0.45, 0.44, 0.36],
        groundB: [0.38, 0.4, 0.34],
        groundPatch: [0.28, 0.38, 0.39],
        outerGround: [0.24, 0.34, 0.38],
        road: [0.52, 0.49, 0.39],
        roadLine: [0.62, 0.58, 0.47],
        wall: [0.26, 0.34, 0.4],
        trim: [0.24, 0.62, 0.74],
        foliageA: [0.16, 0.52, 0.38],
        foliageB: [0.85, 0.44, 0.42],
        rock: [0.32, 0.38, 0.42],
        trunk: [0.28, 0.32, 0.35],
        hasStars: false,
        hasClouds: false,
        waterPool: [0.14, 0.42, 0.56],
      };
    case 'grave':
      return {
        skyTop: [0.12, 0.13, 0.24],
        skyHorizon: [0.34, 0.36, 0.48],
        fog: [0.29, 0.31, 0.42],
        sunCol: [0.78, 0.82, 0.94],
        sunDir: [0.45, 0.52, -0.72],
        groundA: [0.22, 0.26, 0.2],
        groundB: [0.18, 0.21, 0.17],
        groundPatch: [0.28, 0.26, 0.24],
        outerGround: [0.15, 0.17, 0.15],
        road: [0.31, 0.31, 0.33],
        roadLine: [0.44, 0.44, 0.47],
        wall: [0.33, 0.34, 0.37],
        trim: [0.2, 0.21, 0.24],
        foliageA: [0.22, 0.2, 0.18],
        foliageB: [0.28, 0.27, 0.25],
        rock: [0.4, 0.41, 0.44],
        trunk: [0.22, 0.18, 0.16],
        hasStars: true,
        hasClouds: true,
      };
    case 'crystal':
      return {
        skyTop: [0.12, 0.09, 0.22],
        skyHorizon: [0.31, 0.22, 0.44],
        fog: [0.26, 0.19, 0.38],
        sunCol: [0.88, 0.72, 1.0],
        sunDir: [-0.4, 0.62, -0.66],
        groundA: [0.22, 0.2, 0.3],
        groundB: [0.18, 0.16, 0.26],
        groundPatch: [0.29, 0.24, 0.38],
        outerGround: [0.14, 0.12, 0.21],
        road: [0.26, 0.24, 0.34],
        roadLine: [0.82, 0.48, 0.78],
        wall: [0.28, 0.25, 0.37],
        trim: [0.88, 0.45, 0.74],
        foliageA: [0.84, 0.38, 0.68],
        foliageB: [0.46, 0.72, 0.98],
        rock: [0.27, 0.25, 0.36],
        trunk: [0.23, 0.2, 0.3],
        hasStars: true,
        hasClouds: false,
      };
    case 'sky':
      return {
        skyTop: [0.24, 0.5, 0.86],
        skyHorizon: [0.76, 0.88, 0.98],
        fog: [0.72, 0.84, 0.96],
        sunCol: [1.0, 0.96, 0.86],
        sunDir: [-0.4, 0.68, -0.6],
        groundA: [0.68, 0.71, 0.76],
        groundB: [0.6, 0.64, 0.7],
        groundPatch: [0.44, 0.56, 0.38],
        outerGround: [0.72, 0.84, 0.96],
        road: [0.54, 0.57, 0.63],
        roadLine: [0.88, 0.86, 0.74],
        wall: [0.64, 0.67, 0.73],
        trim: [0.48, 0.68, 0.92],
        foliageA: [0.28, 0.54, 0.29],
        foliageB: [0.92, 0.95, 0.99],
        rock: [0.58, 0.61, 0.66],
        trunk: [0.4, 0.3, 0.2],
        hasStars: false,
        hasClouds: true,
      };
    case 'factory':
      return {
        skyTop: [0.26, 0.27, 0.31],
        skyHorizon: [0.58, 0.49, 0.41],
        fog: [0.5, 0.43, 0.37],
        sunCol: [1.0, 0.82, 0.58],
        sunDir: [-0.52, 0.58, -0.62],
        groundA: [0.28, 0.28, 0.29],
        groundB: [0.24, 0.24, 0.25],
        groundPatch: [0.35, 0.29, 0.24],
        outerGround: [0.19, 0.19, 0.2],
        road: [0.22, 0.22, 0.24],
        roadLine: [0.85, 0.62, 0.16],
        wall: [0.38, 0.37, 0.36],
        trim: [0.82, 0.46, 0.16],
        foliageA: [0.36, 0.34, 0.32],
        foliageB: [0.78, 0.44, 0.18],
        rock: [0.34, 0.34, 0.35],
        trunk: [0.29, 0.26, 0.24],
        hasStars: false,
        hasClouds: true,
      };
    case 'space':
      return {
        skyTop: [0.02, 0.03, 0.08],
        skyHorizon: [0.08, 0.13, 0.26],
        fog: [0.06, 0.1, 0.2],
        sunCol: [0.85, 0.92, 1.0],
        sunDir: [-0.6, 0.45, -0.65],
        groundA: [0.24, 0.27, 0.32],
        groundB: [0.19, 0.22, 0.27],
        groundPatch: [0.3, 0.34, 0.4],
        outerGround: [0.05, 0.07, 0.13],
        road: [0.16, 0.19, 0.24],
        roadLine: [0.36, 0.66, 0.96],
        wall: [0.32, 0.36, 0.42],
        trim: [0.38, 0.68, 0.98],
        foliageA: [0.26, 0.31, 0.39],
        foliageB: [0.36, 0.66, 0.96],
        rock: [0.32, 0.31, 0.34],
        trunk: [0.26, 0.29, 0.34],
        hasStars: true,
        hasClouds: false,
      };
    case 'void':
      return {
        skyTop: [0.05, 0.03, 0.11],
        skyHorizon: [0.21, 0.11, 0.34],
        fog: [0.17, 0.09, 0.28],
        sunCol: [0.82, 0.58, 1.0],
        sunDir: [0.4, 0.55, -0.72],
        groundA: [0.17, 0.13, 0.24],
        groundB: [0.13, 0.1, 0.2],
        groundPatch: [0.25, 0.16, 0.35],
        outerGround: [0.08, 0.05, 0.13],
        road: [0.2, 0.15, 0.28],
        roadLine: [0.68, 0.42, 0.92],
        wall: [0.23, 0.18, 0.32],
        trim: [0.72, 0.44, 0.96],
        foliageA: [0.52, 0.28, 0.78],
        foliageB: [0.82, 0.52, 0.98],
        rock: [0.21, 0.16, 0.29],
        trunk: [0.18, 0.13, 0.25],
        hasStars: true,
        hasClouds: false,
      };
  }
}

function pushTri(a: number[], p: Vec3, q: Vec3, r: Vec3, n: Vec3, c: Vec3, e = 0): void {
  a.push(
    p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], e,
    q[0], q[1], q[2], n[0], n[1], n[2], c[0], c[1], c[2], e,
    r[0], r[1], r[2], n[0], n[1], n[2], c[0], c[1], c[2], e
  );
}

function pushQuad(a: number[], p: Vec3, q: Vec3, r: Vec3, s: Vec3, n: Vec3, c: Vec3, e = 0): void {
  pushTri(a, p, q, r, n, c, e);
  pushTri(a, p, r, s, n, c, e);
}

function pushBox(a: number[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Vec3, e = 0): void {
  const cT: Vec3 = [clamp01(c[0] * 1.08), clamp01(c[1] * 1.08), clamp01(c[2] * 1.08)];
  const cB: Vec3 = [c[0] * 0.78, c[1] * 0.78, c[2] * 0.78];
  const cS: Vec3 = [c[0] * 0.91, c[1] * 0.91, c[2] * 0.91];
  pushQuad(a, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], cT, e);
  pushQuad(a, [x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [0, -1, 0], cB, e);
  pushQuad(a, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], c, e);
  pushQuad(a, [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1], cS, e);
  pushQuad(a, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], cS, e);
  pushQuad(a, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], c, e);
}

function pushCylY(
  a: number[],
  cx: number,
  y0: number,
  y1: number,
  cz: number,
  r0: number,
  r1: number,
  seg: number,
  c: Vec3,
  e = 0
): void {
  const dy = y1 - y0 || 1;
  const dr = r0 - r1;
  const nl = Math.hypot(dr, dy) || 1;
  const ny = dr / nl;
  const nr = Math.abs(dy) / nl;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const n: Vec3 = [Math.cos(am) * nr, ny, Math.sin(am) * nr];
    const p00: Vec3 = [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0];
    const p01: Vec3 = [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0];
    const p10: Vec3 = [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1];
    const p11: Vec3 = [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1];
    pushQuad(a, p00, p10, p11, p01, n, c, e);
    if (r1 > 0.2) pushTri(a, [cx, y1, cz], p10, p11, [0, 1, 0], c, e);
  }
}

function pushRockCluster(a: number[], cx: number, cz: number, scale: number, seed: number, c: Vec3, e = 0): void {
  const count = 3;
  for (let k = 0; k < count; k++) {
    const ang = hash2(k, seed, 3) * Math.PI * 2;
    const dist = k === 0 ? 0 : scale * (0.45 + hash2(k, seed, 7) * 0.45);
    const rx = cx + Math.cos(ang) * dist;
    const rz = cz + Math.sin(ang) * dist;
    const rad = scale * (k === 0 ? 1.0 : 0.58 + hash2(k, seed, 11) * 0.28);
    const h = rad * (0.65 + hash2(k, seed, 19) * 0.65);
    const tone = mix3(c, [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72], k * 0.25);
    pushCylY(a, rx, 0, h * 0.72, rz, rad, rad * 0.78, 7, tone, e);
    pushCylY(
      a,
      rx,
      h * 0.72,
      h,
      rz,
      rad * 0.78,
      rad * 0.28,
      7,
      [clamp01(tone[0] * 1.08), clamp01(tone[1] * 1.08), clamp01(tone[2] * 1.08)],
      e
    );
  }
}

/**
 * Multi-tiered craggy natural mountain / ridge / boulder mesh matching the elliptical frustum
 * taper in mapStructures.ts (`taper = 1 - 0.78 * h / m.h`, flat summit crown `0.22`) so visuals align accurately with walkable slopes.
 */
function pushMountainFormation(
  a: number[],
  m: MapMountain,
  pal: RealMapPalette,
  theme: MapTheme,
  weather: WeatherMode
): void {
  const { x: cx, z: cz, rx, rz, h, seed, kind } = m;
  const seg = kind === 'boulder' ? 9 : 14;
  const tiers = kind === 'boulder' ? 2 : 4;
  const nightScale = weather === 'night' ? 0.55 : 1.0;

  let baseCol: Vec3 =
    m.mat === 'sandstone'
      ? mix3(pal.rock, [0.74, 0.58, 0.36], 0.55)
      : m.mat === 'ice'
      ? mix3(pal.rock, [0.72, 0.88, 0.98], 0.58)
      : m.mat === 'basalt'
      ? mix3(pal.rock, [0.22, 0.19, 0.21], 0.6)
      : m.mat === 'crystal'
      ? mix3(pal.rock, pal.foliageA, 0.42)
      : m.mat === 'void'
      ? mix3(pal.rock, [0.22, 0.14, 0.34], 0.55)
      : m.mat === 'coral'
      ? mix3(pal.rock, [0.26, 0.48, 0.54], 0.48)
      : m.mat === 'marble'
      ? mix3(pal.rock, [0.8, 0.82, 0.86], 0.5)
      : pal.rock;

  if (weather === 'night') {
    baseCol = [baseCol[0] * nightScale, baseCol[1] * nightScale, clamp01(baseCol[2] * 0.72 + 0.04)];
  }

  const summitCol: Vec3 =
    theme === 'snow' || theme === 'sky'
      ? mix3(pal.trim, [0.92, 0.96, 1.0], weather === 'night' ? 0.18 : 0.75)
      : theme === 'lava'
      ? mix3([0.85, 0.32, 0.12], baseCol, 0.45)
      : theme === 'crystal' || theme === 'void'
      ? mix3(baseCol, pal.foliageB, 0.42)
      : theme === 'jungle' || theme === 'swamp'
      ? mix3(baseCol, pal.foliageA, 0.42)
      : mix3(baseCol, [baseCol[0] * 1.18, baseCol[1] * 1.18, baseCol[2] * 1.18], 0.45);

  const cragMod = (ang: number, tierRatio: number) => {
    const crag =
      1 +
      Math.sin(ang * 3 + seed * 1.37) * 0.055 +
      Math.cos(ang * 5 - seed * 2.11) * 0.036 +
      Math.sin(ang * 2 + seed * 0.73) * (kind === 'ridge' ? 0.05 : 0.025);
    return crag * (1 - 0.78 * tierRatio);
  };

  for (let t = 0; t < tiers; t++) {
    const r0Frac = t / tiers;
    const r1Frac = (t + 1) / tiers;
    const y0 = r0Frac * h;
    const y1 = r1Frac * h;
    const scale0 = 1 - 0.78 * r0Frac;
    const scale1 = 1 - 0.78 * r1Frac;

    const isLavaCrown = theme === 'lava' && t === tiers - 1;
    const isCrystalTier = (theme === 'crystal' || theme === 'void') && t === tiers - 1;
    const tierCol =
      t === 0
        ? [baseCol[0] * 0.82, baseCol[1] * 0.82, baseCol[2] * 0.82] as Vec3
        : t === tiers - 1
        ? summitCol
        : mix3(baseCol, summitCol, t / Math.max(1, tiers - 1) * 0.75);
    const em = isLavaCrown ? 0.72 : isCrystalTier ? 0.42 : 0;

    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const m0 = cragMod(a0, r0Frac) / Math.max(0.05, scale0);
      const m1 = cragMod(a1, r0Frac) / Math.max(0.05, scale0);
      const n0 = cragMod(a0, r1Frac) / Math.max(0.05, scale1);
      const n1 = cragMod(a1, r1Frac) / Math.max(0.05, scale1);

      const p00: Vec3 = [cx + Math.cos(a0) * rx * scale0 * m0, y0, cz + Math.sin(a0) * rz * scale0 * m0];
      const p01: Vec3 = [cx + Math.cos(a1) * rx * scale0 * m1, y0, cz + Math.sin(a1) * rz * scale0 * m1];
      const p10: Vec3 = [cx + Math.cos(a0) * rx * scale1 * n0, y1, cz + Math.sin(a0) * rz * scale1 * n0];
      const p11: Vec3 = [cx + Math.cos(a1) * rx * scale1 * n1, y1, cz + Math.sin(a1) * rz * scale1 * n1];

      const am = (a0 + a1) * 0.5;
      const horizN = Math.hypot(Math.cos(am) / Math.max(1, rx), Math.sin(am) / Math.max(1, rz)) || 1;
      const nrmX = (Math.cos(am) / Math.max(1, rx)) / horizN;
      const nrmZ = (Math.sin(am) / Math.max(1, rz)) / horizN;
      const slopeN = Math.hypot(0.75, (0.78 * Math.min(rx, rz)) / Math.max(20, h));
      const facetJitter = ((i + t) % 2 === 0 ? 1.03 : 0.94);
      const colFacet: Vec3 = [
        clamp01(tierCol[0] * facetJitter),
        clamp01(tierCol[1] * facetJitter),
        clamp01(tierCol[2] * facetJitter),
      ];
      const nVec: Vec3 = [nrmX / slopeN, 0.55 / slopeN, nrmZ / slopeN];
      pushQuad(a, p00, p10, p11, p01, nVec, colFacet, em);
      if (t === tiers - 1) {
        const capPeak: Vec3 = [cx, h, cz];
        pushTri(a, capPeak, p10, p11, [0, 1, 0], summitCol, em);
      }
    }
  }

  // Secondary shoulder peak inside collision footprint on large mountains/ridges
  if (kind !== 'boulder') {
    const shAng = seed * 1.91;
    const shDistX = rx * 0.24;
    const shDistZ = rz * 0.24;
    const sx = cx + Math.cos(shAng) * shDistX;
    const sz = cz + Math.sin(shAng) * shDistZ;
    const shR = Math.min(rx, rz) * 0.38;
    const shH = h * 0.65;
    const shoulderCol = mix3(baseCol, summitCol, 0.45);
    pushCylY(a, sx, 0, shH, sz, shR, shR * 0.16, 7, shoulderCol, theme === 'crystal' ? 0.25 : 0);

    // Decorative natural trees/rocks hugging the mountain foot (kept clear enough visually)
    if (theme === 'jungle' || theme === 'swamp' || theme === 'snow' || theme === 'wasteland' || theme === 'sky') {
      for (let tr = 0; tr < 3; tr++) {
        const tang = seed * 2.3 + tr * 2.09;
        const tx = cx + Math.cos(tang) * (rx + 26);
        const tz = cz + Math.sin(tang) * (rz + 26);
        const th = 72 + hash2(seed, tr, 91) * 45;
        pushTree(a, tx, tz, th, pal, seed + tr * 7, theme === 'snow', false);
      }
    }
  }
}

function pushTree(a: number[], cx: number, cz: number, height: number, pal: RealMapPalette, seed: number, pine: boolean, dead: boolean): void {
  const trunkR = Math.max(4.5, height * 0.055);
  const trunkH = pine ? height * 0.45 : height * 0.56;
  pushCylY(a, cx, 0, trunkH, cz, trunkR * 1.35, trunkR * 0.75, 7, pal.trunk, 0);

  if (dead) {
    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2 + seed;
      const bx = cx + Math.cos(ang) * trunkR * 2.8;
      const bz = cz + Math.sin(ang) * trunkR * 2.8;
      pushCylY(a, bx, trunkH * 0.78, trunkH + 22 + b * 6, bz, trunkR * 0.52, trunkR * 0.18, 5, pal.trunk, 0);
    }
    return;
  }

  if (pine) {
    for (let t = 0; t < 3; t++) {
      const y0 = trunkH * (0.62 + t * 0.42);
      const y1 = y0 + height * (0.38 - t * 0.06);
      const rad = height * (0.31 - t * 0.065);
      pushCylY(a, cx, y0, y1, cz, rad, rad * 0.14, 8, pal.foliageA, 0);
      pushCylY(a, cx, y1 - 6, y1 + 3, cz, rad * 0.55, rad * 0.08, 8, pal.foliageB, 0);
    }
  } else {
    const crownY = trunkH + height * 0.14;
    const baseR = height * 0.3;
    pushCylY(a, cx, crownY - baseR * 0.45, crownY + baseR * 0.65, cz, baseR, baseR * 0.6, 8, pal.foliageA, 0);
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * Math.PI * 2 + seed * 1.7;
      const ox = cx + Math.cos(ang) * baseR * 0.52;
      const oz = cz + Math.sin(ang) * baseR * 0.52;
      const rSub = baseR * 0.68;
      const col = k % 2 === 0 ? pal.foliageB : pal.foliageA;
      pushCylY(a, ox, crownY - rSub * 0.35, crownY + rSub * 0.72, oz, rSub, rSub * 0.45, 7, col, 0);
    }
  }
}

function pushBuilding(
  a: number[],
  cx: number,
  cz: number,
  w: number,
  d: number,
  h: number,
  pal: RealMapPalette,
  cyberGlow: boolean,
  nightMode: boolean,
  seed: number
): void {
  const baseTone = mix3(pal.wall, pal.rock, hash2(seed, 5, 1) * 0.45);
  pushBox(a, cx - w * 0.5, 0, cz - d * 0.5, cx + w * 0.5, h, cz + d * 0.5, baseTone, 0);
  pushBox(a, cx - w * 0.52, h, cz - d * 0.52, cx + w * 0.52, h + 7, cz + d * 0.52, pal.trim, cyberGlow ? 0.4 : 0);
  pushBox(a, cx - w * 0.22, h + 7, cz - d * 0.22, cx + w * 0.16, h + 18, cz + d * 0.18, [0.35, 0.37, 0.4], 0);
  const winCol: Vec3 = cyberGlow ? pal.trim : nightMode ? [0.95, 0.78, 0.42] : [0.16, 0.2, 0.26];
  const winEm = cyberGlow ? 0.72 : nightMode ? 0.78 : 0.08;
  const floors = Math.max(2, Math.floor(h / 48));
  for (let f = 1; f <= floors; f++) {
    const wy = f * 40 - 12;
    if (wy + 12 >= h) break;
    pushBox(a, cx - w * 0.38, wy, cz - d * 0.51, cx + w * 0.38, wy + 12, cz + d * 0.51, winCol, winEm);
    pushBox(a, cx - w * 0.51, wy, cz - d * 0.38, cx + w * 0.51, wy + 12, cz + d * 0.38, winCol, winEm);
  }
}

/**
 * Origin-centered sky dome (R = 2600) so it stays crisp and seamless anywhere
 * on the enlarged 4800 x 3600 map without clipping against half-map fog!
 */
export function buildSkyDomeMesh(stg: number, fpsActive: boolean, weather: WeatherMode = 'clear'): Float32Array {
  if (!fpsActive) return new Float32Array(0);
  const st = ST[stg - 1] || ST[0];
  const th = st.theme;
  const atmo = getWeatherAtmosphere(th, weather);
  const pal = atmo.pal;
  const a: number[] = [];

  const R = 2600;
  const seg = 30;
  const skyMid = mix3(pal.skyHorizon, pal.skyTop, 0.48);

  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const x0 = Math.cos(a0) * R;
    const z0 = Math.sin(a0) * R;
    const x1 = Math.cos(a1) * R;
    const z1 = Math.sin(a1) * R;
    const n: Vec3 = [-Math.cos((a0 + a1) * 0.5), 0, -Math.sin((a0 + a1) * 0.5)];
    pushQuad(a, [x0, -240, z0], [x1, -240, z1], [x1, 460, z1], [x0, 460, z0], n, pal.skyHorizon, 0.94);
    pushQuad(a, [x0, 460, z0], [x1, 460, z1], [x1, 1140, z1], [x0, 1140, z0], n, skyMid, 0.97);
    pushQuad(a, [x0, 1140, z0], [x1, 1140, z1], [x1, 1880, z1], [x0, 1880, z0], n, pal.skyTop, 0.99);
    pushTri(a, [0, 2200, 0], [x0, 1880, z0], [x1, 1880, z1], [0, -1, 0], pal.skyTop, 0.99);
  }

  // Distant 360° horizon mountain / skyline silhouettes
  const mR = 2280;
  const mSeg = 36;
  const mountainBaseCol = mix3(pal.rock, pal.skyHorizon, weather === 'fog' ? 0.85 : 0.62);
  for (let i = 0; i < mSeg; i++) {
    const a0 = (i / mSeg) * Math.PI * 2;
    const a1 = ((i + 1) / mSeg) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const hPeak =
      th === 'city' || th === 'cyber' || th === 'factory'
        ? 220 + hash2(i, stg, 41) * 240
        : th === 'ocean' || th === 'space' || th === 'void'
        ? 110 + hash2(i, stg, 42) * 140
        : 220 + hash2(i, stg, 43) * 320;
    const x0 = Math.cos(a0) * mR;
    const z0 = Math.sin(a0) * mR;
    const x1 = Math.cos(a1) * mR;
    const z1 = Math.sin(a1) * mR;
    const xm = Math.cos(am) * (mR - 45);
    const zm = Math.sin(am) * (mR - 45);
    const n: Vec3 = [-Math.cos(am), 0.15, -Math.sin(am)];
    if (th === 'city' || th === 'cyber' || th === 'factory') {
      pushQuad(a, [x0, -80, z0], [x1, -80, z1], [x1, hPeak, z1], [x0, hPeak, z0], n, mountainBaseCol, 0.72);
    } else {
      pushTri(a, [x0, -80, z0], [x1, -80, z1], [xm, hPeak, zm], n, mountainBaseCol, 0.7);
    }
  }

  // Sun / Sunset Disc or Full Moon Disc
  if (atmo.showSunDisc) {
    const dLen = Math.hypot(pal.sunDir[0], pal.sunDir[1], pal.sunDir[2]) || 1;
    const sx = -(pal.sunDir[0] / dLen) * 2050;
    const sy = Math.max(260, (pal.sunDir[1] / dLen) * 2050);
    const sz = -(pal.sunDir[2] / dLen) * 2050;
    const sunR = atmo.isEvening ? 135 : 85;
    const sunHue: Vec3 = atmo.isEvening ? [1.0, 0.56, 0.22] : [1.0, 0.96, 0.82];
    pushBox(a, sx - sunR, sy - sunR, sz - sunR, sx + sunR, sy + sunR, sz + sunR, sunHue, 1.0);
    if (atmo.isEvening) {
      // Warm evening halo ring
      const hR = sunR * 1.55;
      pushBox(a, sx - hR, sy - hR * 0.6, sz - hR, sx + hR, sy + hR * 0.6, sz + hR, [1.0, 0.42, 0.18], 0.92);
    }
  }
  if (atmo.showMoonDisc) {
    const mx = 1050;
    const my = 1120;
    const mz = -1480;
    pushBox(a, mx - 72, my - 72, mz - 72, mx + 72, my + 72, mz + 72, [0.92, 0.95, 1.0], 1.0);
  }

  // Floating clouds (or dense overcast clouds in rain / mist clouds in fog)
  if (pal.hasClouds) {
    const cloudCol =
      weather === 'rain'
        ? mix3(pal.skyHorizon, [0.22, 0.26, 0.34], 0.55)
        : weather === 'evening'
        ? mix3([1.0, 0.58, 0.34], pal.skyHorizon, 0.45)
        : mix3(pal.skyHorizon, [1, 1, 1], 0.72);
    const cloudCount = weather === 'rain' ? 20 : 14;
    for (let c = 0; c < cloudCount; c++) {
      const ang = (c / cloudCount) * Math.PI * 2 + stg * 0.4;
      const dist = 1250 + (c % 3) * 340;
      const ccx = Math.cos(ang) * dist;
      const ccz = Math.sin(ang) * dist;
      const cy = (weather === 'rain' ? 540 : 690) + (c % 4) * 95;
      const cw = (weather === 'rain' ? 210 : 150) + (c % 3) * 75;
      const cd = (weather === 'rain' ? 140 : 95) + (c % 2) * 55;
      pushBox(a, ccx - cw, cy, ccz - cd, ccx + cw, cy + 28, ccz + cd, cloudCol, 0.9);
      pushBox(a, ccx - cw * 0.6, cy + 26, ccz - cd * 0.65, ccx + cw * 0.6, cy + 48, ccz + cd * 0.65, cloudCol, 0.94);
    }
  }

  // Crisp starfield for Night & cosmic themes
  if (pal.hasStars) {
    const starCount = atmo.isNight ? 68 : 38;
    for (let s = 0; s < starCount; s++) {
      const ang = hash2(s, stg, 99) * Math.PI * 2;
      const dist = 850 + hash2(s, stg, 101) * 1450;
      const sx = Math.cos(ang) * dist;
      const sz = Math.sin(ang) * dist;
      const sy = 620 + hash2(s, stg, 105) * 960;
      const size = atmo.isNight && s % 5 === 0 ? 8 : 5;
      pushBox(a, sx - size, sy, sz - size, sx + size, sy + size * 1.5, sz + size, [0.95, 0.97, 1.0], 1.0);
    }
  }

  return new Float32Array(a);
}

export function buildRealisticMapMesh(
  stg: number,
  worldW: number,
  worldH: number,
  fpsActive: boolean,
  weather: WeatherMode = 'clear'
): Float32Array {
  const st = ST[stg - 1] || ST[0];
  const th = st.theme;
  const atmo = getWeatherAtmosphere(th, weather);
  const pal = atmo.pal;
  const a: number[] = [];
  const up: Vec3 = [0, 1, 0];

  // 1. Vast Outer Landscape Ground (-2200 .. WORLD+2200)
  pushQuad(
    a,
    [-2200, -0.45, -2200],
    [worldW + 2200, -0.45, -2200],
    [worldW + 2200, -0.45, worldH + 2200],
    [-2200, -0.45, worldH + 2200],
    up,
    pal.outerGround,
    0
  );

  // 2. Organic Multi-Tone Playable Arena Terrain (4800 x 3600 -> 120px tiles = 1200 tiles)
  const T = 120;
  const cols = Math.ceil(worldW / T);
  const rows = Math.ceil(worldH / T);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x0 = i * T;
      const z0 = j * T;
      const x1 = Math.min(worldW, x0 + T);
      const z1 = Math.min(worldH, z0 + T);
      const n1 = fbm(i * 0.24, j * 0.24, stg * 31 + 3);
      const n2 = fbm(i * 0.55 + 9.2, j * 0.55 - 4.1, stg * 57 + 11);
      let tileCol = mix3(pal.groundA, pal.groundB, n1);
      if (n2 > 0.63) {
        tileCol = mix3(tileCol, pal.groundPatch, (n2 - 0.63) * 2.1);
      }
      const jitter = (hash2(i, j, stg * 13) - 0.5) * 0.045;
      tileCol = [clamp01(tileCol[0] + jitter), clamp01(tileCol[1] + jitter), clamp01(tileCol[2] + jitter)];
      pushQuad(a, [x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], up, tileCol, 0);
    }
  }

  // 3. Realistic Roads, Trails, Flagstone Plazas & Ground Puddles (y = 0.03..0.14)
  const cx = worldW * 0.5;
  const cz = worldH * 0.5;
  const isUrban = th === 'city' || th === 'factory' || th === 'cyber' || th === 'space';
  if (isUrban) {
    const roadW = 115;
    pushQuad(a, [cx - roadW, 0.04, 0], [cx + roadW, 0.04, 0], [cx + roadW, 0.04, worldH], [cx - roadW, 0.04, worldH], up, pal.road, 0);
    pushQuad(a, [0, 0.04, cz - roadW], [worldW, 0.04, cz - roadW], [worldW, 0.04, cz + roadW], [0, 0.04, cz + roadW], up, pal.road, 0);
    const lineEm = th === 'cyber' || th === 'space' ? 0.62 : atmo.isNight ? 0.22 : 0.08;
    for (let z = 80; z < worldH - 80; z += 140) {
      if (Math.abs(z - cz) < roadW + 30) continue;
      pushQuad(a, [cx - 4.5, 0.08, z], [cx + 4.5, 0.08, z], [cx + 4.5, 0.08, z + 64], [cx - 4.5, 0.08, z + 64], up, pal.roadLine, lineEm);
    }
    for (let x = 80; x < worldW - 80; x += 140) {
      if (Math.abs(x - cx) < roadW + 30) continue;
      pushQuad(a, [x, 0.08, cz - 4.5], [x + 64, 0.08, cz - 4.5], [x + 64, 0.08, cz + 4.5], [x, 0.08, cz + 4.5], up, pal.roadLine, lineEm);
    }
    for (let k = -3; k <= 3; k++) {
      const off = k * 26;
      pushQuad(a, [cx + off - 7, 0.09, cz - roadW - 36], [cx + off + 7, 0.09, cz - roadW - 36], [cx + off + 7, 0.09, cz - roadW - 5], [cx + off - 7, 0.09, cz - roadW - 5], up, pal.roadLine, lineEm);
      pushQuad(a, [cx + off - 7, 0.09, cz + roadW + 5], [cx + off + 7, 0.09, cz + roadW + 5], [cx + off + 7, 0.09, cz + roadW + 36], [cx + off - 7, 0.09, cz + roadW + 36], up, pal.roadLine, lineEm);
    }
  } else {
    const pathPts = 32;
    for (let k = 0; k < pathPts; k++) {
      const t0 = k / pathPts;
      const t1 = (k + 1) / pathPts;
      const px0 = t0 * worldW;
      const pz0 = cz + Math.sin(t0 * Math.PI * 2 + stg) * 260;
      const px1 = t1 * worldW;
      const pz1 = cz + Math.sin(t1 * Math.PI * 2 + stg) * 260;
      const pw = 64 + Math.sin(t0 * 9) * 14;
      pushQuad(a, [px0, 0.03, pz0 - pw], [px1, 0.03, pz1 - pw], [px1, 0.03, pz1 + pw], [px0, 0.03, pz0 + pw], up, pal.road, 0);
    }
    for (let k = 0; k < 24; k++) {
      const t0 = k / 24;
      const t1 = (k + 1) / 24;
      const pz0 = t0 * worldH;
      const px0 = cx + Math.cos(t0 * Math.PI * 2 + stg * 0.7) * 220;
      const pz1 = t1 * worldH;
      const px1 = cx + Math.cos(t1 * Math.PI * 2 + stg * 0.7) * 220;
      const pw = 56;
      pushQuad(a, [px0 - pw, 0.035, pz0], [px0 + pw, 0.035, pz0], [px1 + pw, 0.035, pz1], [px1 - pw, 0.035, pz1], up, pal.road, 0);
    }
  }

  // Flat ground puddles / patches across the 4800 x 3600 field (extra puddles in rain mode)
  const puddleCount = weather === 'rain' ? 92 : 68;
  for (let p = 0; p < puddleCount; p++) {
    const px = 140 + hash2(p, stg, 201) * (worldW - 280);
    const pz = 140 + hash2(p, stg, 202) * (worldH - 280);
    const rad = 34 + hash2(p, stg, 203) * 58;
    if (pal.waterPool && (p % 3 === 0 || weather === 'rain')) {
      const emW = th === 'lava' ? 0.78 : weather === 'rain' ? 0.16 : 0.12;
      pushQuad(a, [px - rad, 0.06, pz - rad * 0.7], [px + rad * 0.85, 0.06, pz - rad], [px + rad, 0.06, pz + rad * 0.75], [px - rad * 0.8, 0.06, pz + rad * 0.9], up, pal.waterPool, emW);
    } else {
      const patchCol = p % 2 === 0 ? pal.groundPatch : pal.roadLine;
      pushQuad(a, [px - rad * 0.55, 0.05, pz - rad * 0.45], [px + rad * 0.55, 0.05, pz - rad * 0.35], [px + rad * 0.45, 0.05, pz + rad * 0.55], [px - rad * 0.5, 0.05, pz + rad * 0.45], up, patchCol, th === 'lava' ? 0.25 : 0);
    }
  }

  // 4. Realistic Segmented Perimeter Borders & Streetlights
  const wallH = fpsActive ? 54 : 18;
  const postStep = 200;
  for (let x = 0; x < worldW; x += postStep) {
    const xEnd = Math.min(worldW, x + postStep);
    pushBox(a, x, 0, -24, xEnd, wallH * 0.58, 0, pal.wall, 0);
    pushBox(a, x, 0, worldH, xEnd, wallH * 0.58, worldH + 24, pal.wall, 0);
    pushBox(a, x - 6, 0, -28, x + 14, wallH, 3, pal.rock, 0);
    pushBox(a, x - 6, 0, worldH - 3, x + 14, wallH, worldH + 28, pal.rock, 0);
    if (fpsActive) {
      const railEm = atmo.isNight ? 0.22 : 0.08;
      pushBox(a, x, wallH * 0.86, -13, xEnd, wallH * 0.93, -9, pal.trim, railEm);
      pushBox(a, x, wallH * 0.86, worldH + 9, xEnd, wallH * 0.93, worldH + 13, pal.trim, railEm);
    }
  }
  for (let z = 0; z < worldH; z += postStep) {
    const zEnd = Math.min(worldH, z + postStep);
    pushBox(a, -24, 0, z, 0, wallH * 0.58, zEnd, pal.wall, 0);
    pushBox(a, worldW, 0, z, worldW + 24, wallH * 0.58, zEnd, pal.wall, 0);
    pushBox(a, -28, 0, z - 6, 3, wallH, z + 14, pal.rock, 0);
    pushBox(a, worldW - 3, 0, z - 6, worldW + 28, wallH, z + 14, pal.rock, 0);
    if (fpsActive) {
      const railEm = atmo.isNight ? 0.22 : 0.08;
      pushBox(a, -13, wallH * 0.86, z, -9, wallH * 0.93, zEnd, pal.trim, railEm);
      pushBox(a, worldW + 9, wallH * 0.86, z, worldW + 13, wallH * 0.93, zEnd, pal.trim, railEm);
    }
  }

  if (fpsActive) {
    const lampCol: Vec3 =
      th === 'cyber'
        ? pal.trim
        : th === 'lava'
        ? [1, 0.48, 0.14]
        : atmo.isNight
        ? [1.0, 0.94, 0.72]
        : [1.0, 0.9, 0.68];
    const lampEm = atmo.isNight || atmo.isEvening ? 1.0 : 0.9;
    const lampSize = atmo.isNight ? 9 : 7;
    const polePositions: [number, number][] = [];
    for (let lx = 600; lx <= worldW - 600; lx += 600) {
      polePositions.push([lx, -14], [lx, worldH + 14]);
    }
    for (let lz = 600; lz <= worldH - 600; lz += 600) {
      polePositions.push([-14, lz], [worldW + 14, lz]);
    }
    for (const [lx, lz] of polePositions) {
      pushCylY(a, lx, wallH * 0.5, wallH + 78, lz, 3.8, 2.6, 6, [0.22, 0.24, 0.27], 0);
      pushBox(a, lx - lampSize, wallH + 74, lz - lampSize, lx + lampSize, wallH + 86, lz + lampSize, lampCol, lampEm);
    }
  }

  // 5. Realistic Outside-Perimeter Nature, Architecture & Landmarks
  const isNaturalForest = th === 'jungle' || th === 'swamp' || th === 'snow' || th === 'grave' || th === 'wasteland' || th === 'sky';
  const isCityScape = th === 'city' || th === 'factory' || th === 'cyber';
  const props: { x: number; z: number; seed: number }[] = [];

  for (let i = 0; i < 18; i++) {
    const px = -260 + (i / 17) * (worldW + 520) + (hash2(i, stg, 301) - 0.5) * 90;
    props.push({ x: px, z: -155 - hash2(i, stg, 302) * 440, seed: i * 13 + 1 });
    props.push({ x: px, z: worldH + 155 + hash2(i, stg, 303) * 440, seed: i * 17 + 2 });
  }
  for (let j = 0; j < 13; j++) {
    const pz = 90 + (j / 12) * (worldH - 180) + (hash2(j, stg, 304) - 0.5) * 90;
    props.push({ x: -165 - hash2(j, stg, 305) * 440, z: pz, seed: j * 23 + 3 });
    props.push({ x: worldW + 165 + hash2(j, stg, 306) * 440, z: pz, seed: j * 29 + 4 });
  }

  for (const pr of props) {
    const r = hash2(pr.seed, stg, 401);
    if (isCityScape) {
      if (r < 0.72) {
        const w = 110 + hash2(pr.seed, stg, 402) * 140;
        const d = 110 + hash2(pr.seed, stg, 403) * 140;
        const h = 150 + hash2(pr.seed, stg, 404) * 280;
        pushBuilding(a, pr.x, pr.z, w, d, h, pal, th === 'cyber', atmo.isNight, pr.seed);
      } else {
        pushTree(a, pr.x, pr.z, 95 + r * 55, pal, pr.seed, false, false);
      }
    } else if (isNaturalForest) {
      if (r < 0.66) {
        const h = 110 + hash2(pr.seed, stg, 405) * 95;
        pushTree(a, pr.x, pr.z, h, pal, pr.seed, th === 'snow', th === 'grave' && pr.seed % 2 === 0);
      } else {
        const sc = 36 + hash2(pr.seed, stg, 406) * 44;
        pushRockCluster(a, pr.x, pr.z, sc, pr.seed, pal.rock, 0);
      }
    } else if (th === 'desert') {
      if (r < 0.45) {
        const ch = 78 + hash2(pr.seed, stg, 407) * 45;
        pushCylY(a, pr.x, 0, ch, pr.z, 9, 8, 7, pal.foliageA, 0);
        pushCylY(a, pr.x + 18, ch * 0.45, ch * 0.82, pr.z, 6, 5.5, 6, pal.foliageA, 0);
        pushBox(a, pr.x + 6, ch * 0.45, pr.z - 5, pr.x + 19, ch * 0.56, pr.z + 5, pal.foliageA, 0);
      } else {
        const sc = 48 + hash2(pr.seed, stg, 408) * 65;
        pushRockCluster(a, pr.x, pr.z, sc, pr.seed, pal.rock, 0);
      }
    } else if (th === 'crystal' || th === 'void') {
      const ch = 120 + hash2(pr.seed, stg, 409) * 140;
      const crCol = pr.seed % 2 === 0 ? pal.foliageA : pal.foliageB;
      pushCylY(a, pr.x, 0, ch, pr.z, 28, 3, 6, crCol, 0.48);
      pushCylY(a, pr.x + 26, 0, ch * 0.62, pr.z - 14, 18, 2, 6, pal.rock, 0.2);
    } else if (th === 'lava') {
      const sc = 46 + hash2(pr.seed, stg, 410) * 68;
      pushRockCluster(a, pr.x, pr.z, sc, pr.seed, pal.rock, 0);
      if (r < 0.4) {
        pushCylY(a, pr.x, 1, sc * 0.4, pr.z, sc * 0.9, sc * 1.1, 8, pal.trim, 0.82);
      }
    } else if (th === 'ocean') {
      if (r < 0.55) {
        const kh = 90 + hash2(pr.seed, stg, 411) * 90;
        const cc = pr.seed % 2 === 0 ? pal.foliageA : pal.foliageB;
        pushCylY(a, pr.x, 0, kh, pr.z, 12, 4, 6, cc, 0.12);
        pushCylY(a, pr.x + 16, 0, kh * 0.65, pr.z + 10, 9, 3, 6, pal.foliageB, 0.12);
      } else {
        pushRockCluster(a, pr.x, pr.z, 46 + r * 42, pr.seed, pal.rock, 0);
      }
    } else {
      if (r < 0.5) {
        const sc = 42 + hash2(pr.seed, stg, 412) * 48;
        pushRockCluster(a, pr.x, pr.z, sc, pr.seed, pal.rock, 0);
      } else {
        pushCylY(a, pr.x, 0, 145, pr.z, 10, 8, 6, pal.wall, 0);
        pushBox(a, pr.x - 56, 105, pr.z - 28, pr.x + 56, 114, pr.z + 28, pal.foliageB, 0.35);
      }
    }
  }

  // 6. Walkable In-Arena Structures, Bridges, Crates, Ramps, Mountains & Boulders
  const layout = getStageStructures(stg);
  const matBody = (mat: StructureMaterial, custom?: Vec3): Vec3 => {
    let baseCol: Vec3;
    if (custom) baseCol = custom;
    else {
      switch (mat) {
        case 'concrete':
          baseCol = mix3(pal.wall, [0.48, 0.5, 0.54], 0.45);
          break;
        case 'metal':
          baseCol = mix3(pal.wall, [0.28, 0.32, 0.38], 0.55);
          break;
        case 'wood':
          baseCol = mix3(pal.trunk, [0.54, 0.37, 0.22], 0.52);
          break;
        case 'stone':
          baseCol = mix3(pal.rock, [0.42, 0.43, 0.4], 0.42);
          break;
        case 'sandstone':
          baseCol = [0.76, 0.62, 0.41];
          break;
        case 'ice':
          baseCol = [0.7, 0.89, 0.98];
          break;
        case 'basalt':
          baseCol = [0.22, 0.2, 0.23];
          break;
        case 'neon':
          baseCol = [0.14, 0.16, 0.28];
          break;
        case 'crystal':
          baseCol = mix3(pal.foliageA, pal.rock, 0.28);
          break;
        case 'marble':
          baseCol = [0.87, 0.88, 0.92];
          break;
        case 'coral':
          baseCol = mix3(pal.rock, [0.24, 0.46, 0.56], 0.45);
          break;
        case 'void':
          baseCol = [0.16, 0.11, 0.24];
          break;
      }
    }
    if (atmo.isNight) {
      return [baseCol[0] * 0.48, baseCol[1] * 0.48, baseCol[2] * 0.56];
    }
    return baseCol;
  };
  const matTrim = (mat: StructureMaterial, custom?: Vec3): Vec3 => {
    if (custom) return custom;
    switch (mat) {
      case 'wood':
        return [0.36, 0.23, 0.13];
      case 'ice':
        return [0.88, 0.96, 1.0];
      case 'sandstone':
        return [0.62, 0.48, 0.3];
      case 'marble':
        return [0.95, 0.82, 0.42];
      case 'neon':
        return pal.trim;
      default:
        return pal.trim;
    }
  };

  const pushRampWedge = (r: MapStructureRamp): void => {
    const body = matBody(r.mat, r.bodyCol);
    const trim = matTrim(r.mat, r.trimCol);
    const emBoost = atmo.isNight ? 0.22 : 0;
    const em = Math.max(r.em ?? 0, r.mat === 'neon' ? 0.65 : r.mat === 'crystal' ? 0.45 : 0.35) + emBoost;

    if (r.stairs && r.stairs > 1) {
      const steps = Math.min(11, r.stairs);
      for (let i = 0; i < steps; i++) {
        const u0 = i / steps;
        const u1 = (i + 1) / steps;
        const hStep = r.hLow + (r.hHigh - r.hLow) * u1;
        let sx0 = r.x0;
        let sx1 = r.x1;
        let sz0 = r.z0;
        let sz1 = r.z1;
        if (r.dir === '+x') {
          sx0 = r.x0 + (r.x1 - r.x0) * u0;
          sx1 = r.x0 + (r.x1 - r.x0) * u1;
        } else if (r.dir === '-x') {
          sx0 = r.x1 - (r.x1 - r.x0) * u1;
          sx1 = r.x1 - (r.x1 - r.x0) * u0;
        } else if (r.dir === '+z') {
          sz0 = r.z0 + (r.z1 - r.z0) * u0;
          sz1 = r.z0 + (r.z1 - r.z0) * u1;
        } else {
          sz0 = r.z1 - (r.z1 - r.z0) * u1;
          sz1 = r.z1 - (r.z1 - r.z0) * u0;
        }
        const shade = i % 2 === 0 ? body : mix3(body, trim, 0.28);
        pushBox(a, sx0, r.hLow, sz0, sx1, hStep, sz1, shade, em * 0.28);
        pushBox(a, sx0, Math.max(r.hLow, hStep - 2.6), sz0, sx1, hStep + 0.2, sz1, trim, Math.min(1, em * 0.9));
      }
      return;
    }

    const { x0, x1, z0, z1, hLow, hHigh, dir } = r;
    const hFL = dir === '+x' ? hLow : dir === '-x' ? hHigh : dir === '+z' ? hLow : hHigh;
    const hFR = dir === '+x' ? hHigh : dir === '-x' ? hLow : dir === '+z' ? hLow : hHigh;
    const hBL = dir === '+x' ? hLow : dir === '-x' ? hHigh : dir === '+z' ? hHigh : hLow;
    const hBR = dir === '+x' ? hHigh : dir === '-x' ? hLow : dir === '+z' ? hHigh : hLow;

    const slopeLen = Math.max(1, dir === '+x' || dir === '-x' ? x1 - x0 : z1 - z0);
    const sl = (hHigh - hLow) / slopeLen;
    let nx = 0;
    let nz = 0;
    if (dir === '+x') nx = -sl;
    else if (dir === '-x') nx = sl;
    else if (dir === '+z') nz = -sl;
    else nz = sl;
    const nl = Math.hypot(nx, 1, nz) || 1;
    const topN: Vec3 = [nx / nl, 1 / nl, nz / nl];

    pushQuad(a, [x0, hFL, z0], [x0, hBL, z1], [x1, hBR, z1], [x1, hFR, z0], topN, mix3(body, trim, 0.3), Math.min(1, em * 0.65));
    pushQuad(a, [x0, 0, z0], [x1, 0, z0], [x1, hFR, z0], [x0, hFL, z0], [0, 0, -1], body, Math.min(1, em * 0.12));
    pushQuad(a, [x1, 0, z1], [x0, 0, z1], [x0, hBL, z1], [x1, hBR, z1], [0, 0, 1], body, Math.min(1, em * 0.12));
    pushQuad(a, [x0, 0, z1], [x0, 0, z0], [x0, hFL, z0], [x0, hBL, z1], [-1, 0, 0], body, Math.min(1, em * 0.12));
    pushQuad(a, [x1, 0, z0], [x1, 0, z1], [x1, hBR, z1], [x1, hFR, z0], [1, 0, 0], body, Math.min(1, em * 0.12));

    const railCol = mix3(trim, [1, 1, 1], 0.25);
    if (dir === '+x' || dir === '-x') {
      const highX = dir === '+x' ? x1 : x0;
      const lowX = dir === '+x' ? x0 : x1;
      pushBox(a, lowX - 2.5, hLow, z0 - 2.5, lowX + 2.5, hLow + 10, z0 + 2.5, railCol, Math.min(1, em * 0.9));
      pushBox(a, lowX - 2.5, hLow, z1 - 2.5, lowX + 2.5, hLow + 10, z1 + 2.5, railCol, Math.min(1, em * 0.9));
      pushBox(a, highX - 2.5, hHigh, z0 - 2.5, highX + 2.5, hHigh + 12, z0 + 2.5, railCol, Math.min(1, em));
      pushBox(a, highX - 2.5, hHigh, z1 - 2.5, highX + 2.5, hHigh + 12, z1 + 2.5, railCol, Math.min(1, em));
    } else {
      const highZ = dir === '+z' ? z1 : z0;
      const lowZ = dir === '+z' ? z0 : z1;
      pushBox(a, x0 - 2.5, hLow, lowZ - 2.5, x0 + 2.5, hLow + 10, lowZ + 2.5, railCol, Math.min(1, em * 0.9));
      pushBox(a, x1 - 2.5, hLow, lowZ - 2.5, x1 + 2.5, hLow + 10, lowZ + 2.5, railCol, Math.min(1, em * 0.9));
      pushBox(a, x0 - 2.5, hHigh, highZ - 2.5, x0 + 2.5, hHigh + 12, highZ + 2.5, railCol, Math.min(1, em));
      pushBox(a, x1 - 2.5, hHigh, highZ - 2.5, x1 + 2.5, hHigh + 12, highZ + 2.5, railCol, Math.min(1, em));
    }
  };

  const pushStructBox = (b: MapStructureBox): void => {
    const body = matBody(b.mat, b.bodyCol);
    const trim = matTrim(b.mat, b.trimCol);
    const brightTrim = mix3(trim, [1, 1, 1], 0.25);
    const emBoost = atmo.isNight ? 0.25 : 0;
    const em = Math.min(1, Math.max(b.em ?? 0, b.mat === 'neon' ? 0.72 : b.mat === 'crystal' ? 0.5 : 0.38) + emBoost);
    pushBox(a, b.x0, b.h0, b.z0, b.x1, b.h1, b.z1, body, em * 0.22);

    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    const h = b.h1 - b.h0;
    if (b.role === 'crate') {
      pushBox(a, b.x0 - 1.2, b.h1 - 3.2, b.z0 - 1.2, b.x1 + 1.2, b.h1 + 0.5, b.z1 + 1.2, trim, Math.min(1, em * 0.85));
      pushBox(a, b.x0 - 1.0, b.h0, b.z0 - 1.0, b.x1 + 1.0, b.h0 + 3.2, b.z1 + 1.0, trim, Math.min(1, em * 0.45));
      pushBox(a, b.x0 + 4, b.h1 - 0.3, b.z0 + 4, b.x1 - 4, b.h1 + 0.6, b.z1 - 4, brightTrim, Math.min(1, em * 0.55));
    } else if (b.role === 'platform' || b.role === 'bridge') {
      const bandY0 = Math.max(b.h0, b.h1 - 5.5);
      pushBox(a, b.x0 - 2.2, bandY0, b.z0 - 2.2, b.x1 + 2.2, b.h1 + 0.4, b.z1 + 2.2, trim, em);
      pushBox(a, b.x0 - 2.2, b.h0, b.z0 - 2.2, b.x1 + 2.2, Math.min(b.h1, b.h0 + 4.5), b.z1 + 2.2, trim, em * 0.65);

      if (h >= 38) {
        const midY = (b.h0 + b.h1) * 0.5;
        pushBox(a, b.x0 - 1.6, midY - 2.2, b.z0 - 1.6, b.x1 + 1.6, midY + 2.2, b.z1 + 1.6, brightTrim, Math.min(1, em * 0.92));
      }

      pushBox(a, b.x0 + 7, b.h1 - 0.4, b.z0 + 7, b.x1 - 7, b.h1 + 0.45, b.z1 - 7, mix3(body, trim, 0.28), em * 0.38);

      if (b.rail && w >= 80 && d >= 70) {
        const pw = 8;
        const ph = b.h1 >= 70 ? 22 : 14;
        const corners: [number, number][] = [
          [b.x0 + 2, b.z0 + 2],
          [b.x1 - 2 - pw, b.z0 + 2],
          [b.x0 + 2, b.z1 - 2 - pw],
          [b.x1 - 2 - pw, b.z1 - 2 - pw],
        ];
        for (const [cx0, cz0] of corners) {
          if (b.h0 <= 2) {
            pushBox(a, cx0 - 1.8, b.h0, cz0 - 1.8, cx0 + pw + 1.8, b.h1, cz0 + pw + 1.8, mix3(body, trim, 0.4), em * 0.35);
          }
          pushBox(a, cx0, b.h1, cz0, cx0 + pw, b.h1 + ph, cz0 + pw, trim, em * 0.72);
          pushBox(a, cx0 - 1.5, b.h1 + ph, cz0 - 1.5, cx0 + pw + 1.5, b.h1 + ph + 4.5, cz0 + pw + 1.5, brightTrim, Math.min(1.0, em + 0.32));
        }
        if (b.h1 >= 72 && w >= 180) {
          const midX = (b.x0 + b.x1) * 0.5;
          pushBox(a, midX - 4, b.h1, b.z0 + 2, midX + 4, b.h1 + 16, b.z0 + 8, trim, em * 0.8);
          pushBox(a, midX - 5.5, b.h1 + 16, b.z0 + 0.5, midX + 5.5, b.h1 + 20, b.z0 + 9.5, brightTrim, 1.0);
        }
      }
    } else if (b.role === 'pillar') {
      pushBox(a, b.x0 - 2.6, b.h0, b.z0 - 2.6, b.x1 + 2.6, b.h0 + 6.5, b.z1 + 2.6, trim, em * 0.75);
      pushBox(a, b.x0 - 2.6, b.h1 - 6.5, b.z0 - 2.6, b.x1 + 2.6, b.h1, b.z1 + 2.6, trim, em * 0.75);
      if (h >= 36) {
        const my = (b.h0 + b.h1) * 0.5;
        pushBox(a, b.x0 - 2.0, my - 2.5, b.z0 - 2.0, b.x1 + 2.0, my + 2.5, b.z1 + 2.0, brightTrim, em * 0.95);
      }
    }
  };

  for (const b of layout.boxes) pushStructBox(b);
  for (const r of layout.ramps) pushRampWedge(r);
  for (const m of layout.mountains) pushMountainFormation(a, m, pal, th, weather);

  for (const pad of layout.jumpPads) {
    pushCylY(a, pad.x, pad.y, pad.y + 2.8, pad.z, pad.r + 3.5, pad.r + 1.5, 10, [0.16, 0.18, 0.22], 0.12);
    pushCylY(a, pad.x, pad.y + 2.8, pad.y + 4.4, pad.z, pad.r - 1.5, pad.r - 2.8, 10, [1.0, 0.86, 0.08], 0.95);
  }

  return new Float32Array(a);
}

