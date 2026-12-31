export interface CsvTierDef {
  tier: number; // 1..16
  code: string; // e.g. 'T1'..'T16'
  rank: string; // e.g. 'F'..'Ω'
  name: string;
  color: string; // Crisp border color
  bg: string; // Subtle tinted background
  glow: string; // Outer accent glow
  minScore: number; // Inclusive threshold based on CSV 132-firearm distribution
}

/**
 * 16 distinct performance tiers derived from the CSV firearm master metrics
 * (DPS, Armor Penetration, Base Damage, Headshot Multiplier, Magazine Capacity,
 * Reload Time, and Explosive/Launcher splash potential).
 * Cutoffs are calibrated across all 132 CSV firearms so each tier holds 8–9 weapons.
 */
export const CSV_TIERS: CsvTierDef[] = [
  { tier: 1, code: 'T1', rank: 'F', name: '초급 I', color: '#6b7280', bg: 'rgba(107,114,128,0.16)', glow: 'rgba(107,114,128,0.35)', minScore: 0 },
  { tier: 2, code: 'T2', rank: 'E-', name: '초급 II', color: '#94a3b8', bg: 'rgba(148,163,184,0.16)', glow: 'rgba(148,163,184,0.35)', minScore: 152 },
  { tier: 3, code: 'T3', rank: 'E', name: '입문 I', color: '#b45309', bg: 'rgba(180,83,9,0.18)', glow: 'rgba(180,83,9,0.4)', minScore: 181 },
  { tier: 4, code: 'T4', rank: 'D-', name: '입문 II', color: '#d97706', bg: 'rgba(217,119,6,0.18)', glow: 'rgba(217,119,6,0.42)', minScore: 196 },
  { tier: 5, code: 'T5', rank: 'D', name: '일반 I', color: '#84cc16', bg: 'rgba(132,204,22,0.16)', glow: 'rgba(132,204,22,0.42)', minScore: 209 },
  { tier: 6, code: 'T6', rank: 'C-', name: '일반 II', color: '#22c55e', bg: 'rgba(34,197,94,0.16)', glow: 'rgba(34,197,94,0.42)', minScore: 224 },
  { tier: 7, code: 'T7', rank: 'C', name: '우수 I', color: '#10b981', bg: 'rgba(16,185,129,0.16)', glow: 'rgba(16,185,129,0.42)', minScore: 261 },
  { tier: 8, code: 'T8', rank: 'B-', name: '우수 II', color: '#14b8a6', bg: 'rgba(20,184,166,0.16)', glow: 'rgba(20,184,166,0.42)', minScore: 293 },
  { tier: 9, code: 'T9', rank: 'B', name: '정예 I', color: '#06b6d4', bg: 'rgba(6,182,212,0.16)', glow: 'rgba(6,182,212,0.45)', minScore: 310 },
  { tier: 10, code: 'T10', rank: 'B+', name: '정예 II', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)', glow: 'rgba(56,189,248,0.46)', minScore: 326.5 },
  { tier: 11, code: 'T11', rank: 'A-', name: '특수 I', color: '#3b82f6', bg: 'rgba(59,130,246,0.17)', glow: 'rgba(59,130,246,0.48)', minScore: 341 },
  { tier: 12, code: 'T12', rank: 'A', name: '특수 II', color: '#6366f1', bg: 'rgba(99,102,241,0.18)', glow: 'rgba(99,102,241,0.5)', minScore: 356 },
  { tier: 13, code: 'T13', rank: 'A+', name: '최상 I', color: '#a855f7', bg: 'rgba(168,85,247,0.18)', glow: 'rgba(168,85,247,0.52)', minScore: 387 },
  { tier: 14, code: 'T14', rank: 'S', name: '전술 S', color: '#ec4899', bg: 'rgba(236,72,153,0.18)', glow: 'rgba(236,72,153,0.52)', minScore: 425 },
  { tier: 15, code: 'T15', rank: 'SS', name: '전설 SS', color: '#f43f5e', bg: 'rgba(244,63,94,0.2)', glow: 'rgba(244,63,94,0.56)', minScore: 503 },
  { tier: 16, code: 'T16', rank: 'Ω', name: '신화 Ω', color: '#facc15', bg: 'rgba(250,204,21,0.2)', glow: 'rgba(250,204,21,0.62)', minScore: 600 },
];

export interface CsvTierInput {
  id: number;
  d: number;
  rpm: number;
  pen: number;
  hs: number;
  dps?: number;
  mag?: number;
  magChamber?: number;
  reloadEmpty?: number;
  reloadTac?: number;
  x?: number;
  csvTier?: number;
}

export function computeCsvPerfScore(g: CsvTierInput): number {
  const dmg = Math.max(0, Number(g.d) || 0);
  const rpm = Math.max(1, Number(g.rpm) || 60);
  const pen = Math.max(0, Math.min(1, Number(g.pen) || 0));
  const hs = Math.max(1, Number(g.hs) || 1);
  const dps = g.dps != null && g.dps > 0 ? g.dps : (dmg * rpm) / 60;
  const hsDmg = dmg * hs;
  const maxMag = Math.max(1, (g.mag ?? 10) + (g.magChamber ?? 0));
  const reloadEmpty = Math.max(0.5, g.reloadEmpty ?? g.reloadTac ?? 2.4);

  const effDps = dps * (0.45 + 0.55 * pen);
  const alpha = dmg * (0.65 + 0.35 * pen) + hsDmg * 0.18;
  const splashBonus =
    g.id === 132
      ? 260
      : g.id === 130 || g.id === 131
      ? 180
      : g.id === 128
      ? 95
      : g.x && g.x > 0
      ? Math.min(260, g.x * 2.1)
      : 0;
  const sustain = (Math.log2(maxMag + 1) * 14) / Math.pow(reloadEmpty, 0.25);

  return effDps * 0.65 + alpha * 1.15 + sustain * 1.2 + splashBonus;
}

export function getCsvTierByNumber(tier: number): CsvTierDef {
  const idx = Math.max(0, Math.min(CSV_TIERS.length - 1, Math.floor(tier) - 1));
  return CSV_TIERS[idx];
}

export function getCsvTierFromScore(score: number): CsvTierDef {
  let found = CSV_TIERS[0];
  for (let i = CSV_TIERS.length - 1; i >= 0; i--) {
    if (score >= CSV_TIERS[i].minScore) {
      found = CSV_TIERS[i];
      break;
    }
  }
  return found;
}

export function getGunCsvTier(g: CsvTierInput | null | undefined): CsvTierDef {
  if (!g) return CSV_TIERS[0];
  if (typeof g.csvTier === 'number' && g.csvTier >= 1 && g.csvTier <= 16) {
    return getCsvTierByNumber(g.csvTier);
  }
  return getCsvTierFromScore(computeCsvPerfScore(g));
}
