export interface SpriteEntry {
  canvas: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  dataUrl: string;
}

interface CropRect {
  rx: number;
  ry: number;
  rw: number;
  rh: number;
}

const SHEET_URLS = {
  weaponsA: '/src/assets/images/weapons_arsenal_a_1795258642273.jpg',
  weaponsB: '/src/assets/images/weapons_arsenal_b_1795258642351.jpg',
  monstersA: '/src/assets/images/monsters_horde_a_1795258641538.jpg',
  monstersB: '/src/assets/images/monsters_horde_b_1795258643339.jpg',
  skins: '/src/assets/images/characters_skins_1795258642522.jpg',
};

const gridRect = (col: number, row: number, cols: number, rows: number, pad = 0.014): CropRect => ({
  rx: col / cols + pad,
  ry: row / rows + pad,
  rw: 1 / cols - pad * 2,
  rh: 1 / rows - pad * 2,
});

const WEAPON_A_MAP: Record<number, CropRect> = {
  0: { rx: 0.01, ry: 0.01, rw: 0.22, rh: 0.23 },
  1: { rx: 0.24, ry: 0.01, rw: 0.23, rh: 0.23 },
  2: { rx: 0.48, ry: 0.01, rw: 0.2, rh: 0.23 },
  3: { rx: 0.68, ry: 0.01, rw: 0.31, rh: 0.23 },
  4: { rx: 0.01, ry: 0.25, rw: 0.31, rh: 0.23 },
  5: { rx: 0.33, ry: 0.25, rw: 0.33, rh: 0.23 },
  6: { rx: 0.67, ry: 0.25, rw: 0.32, rh: 0.23 },
  8: { rx: 0.01, ry: 0.49, rw: 0.32, rh: 0.24 },
  9: { rx: 0.34, ry: 0.49, rw: 0.32, rh: 0.24 },
  7: { rx: 0.67, ry: 0.49, rw: 0.32, rh: 0.24 },
  10: { rx: 0.34, ry: 0.74, rw: 0.32, rh: 0.25 },
  11: { rx: 0.67, ry: 0.74, rw: 0.32, rh: 0.25 },
};

const WEAPON_B_MAP: Record<number, CropRect> = {
  12: gridRect(0, 0, 3, 3, 0.018),
  13: gridRect(1, 0, 3, 3, 0.018),
  14: gridRect(2, 0, 3, 3, 0.018),
  15: gridRect(0, 1, 3, 3, 0.018),
  16: gridRect(1, 1, 3, 3, 0.018),
  17: gridRect(2, 1, 3, 3, 0.018),
  18: gridRect(0, 2, 3, 3, 0.018),
  19: gridRect(1, 2, 3, 3, 0.018),
  20: gridRect(2, 2, 3, 3, 0.018),
};

const SKIN_MAP: Record<string, CropRect> = {
  base: gridRect(0, 0, 3, 3, 0.016),
  red: gridRect(1, 0, 3, 3, 0.016),
  blue: gridRect(2, 0, 3, 3, 0.016),
  cat: gridRect(0, 1, 3, 3, 0.016),
  ninja: gridRect(1, 1, 3, 3, 0.016),
  robot: gridRect(2, 1, 3, 3, 0.016),
  astro: gridRect(0, 2, 3, 3, 0.016),
  skull: gridRect(1, 2, 3, 3, 0.016),
  gold: gridRect(2, 2, 3, 3, 0.016),
};

function extractSprite(img: HTMLImageElement, rect: CropRect): SpriteEntry | null {
  const sx = Math.max(0, Math.floor(rect.rx * img.naturalWidth));
  const sy = Math.max(0, Math.floor(rect.ry * img.naturalHeight));
  const sw = Math.min(img.naturalWidth - sx, Math.floor(rect.rw * img.naturalWidth));
  const sh = Math.min(img.naturalHeight - sy, Math.floor(rect.rh * img.naturalHeight));
  if (sw < 8 || sh < 8) return null;

  const tmp = document.createElement('canvas');
  tmp.width = sw;
  tmp.height = sh;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!tctx) return null;
  tctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  const imgData = tctx.getImageData(0, 0, sw, sh);
  const d = imgData.data;
  const total = sw * sh;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const isBg = (idx: number): boolean => {
    const o = idx * 4;
    const r = d[o];
    const g = d[o + 1];
    const b = d[o + 2];
    const max = r > g ? (r > b ? r : b) : g > b ? g : b;
    const min = r < g ? (r < b ? r : b) : g < b ? g : b;
    return max > 218 && min > 205 && max - min < 32;
  };

  const pushIfBg = (x: number, y: number) => {
    const idx = y * sw + x;
    if (!visited[idx] && isBg(idx)) {
      visited[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < sw; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, sh - 1);
  }
  for (let y = 1; y < sh - 1; y++) {
    pushIfBg(0, y);
    pushIfBg(sw - 1, y);
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    d[idx * 4 + 3] = 0;
    const x = idx % sw;
    const y = (idx / sw) | 0;
    if (x > 0) pushIfBg(x - 1, y);
    if (x + 1 < sw) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y + 1 < sh) pushIfBg(x, y + 1);
  }

  // Soften 1px anti-aliased fringe and compute tight opaque bounds
  let minX = sw;
  let minY = sh;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = y * sw + x;
      const o = idx * 4;
      if (d[o + 3] === 0) continue;

      const lum = (d[o] + d[o + 1] + d[o + 2]) / 3;
      if (lum > 195) {
        let touchesBg = false;
        if (x > 0 && d[(idx - 1) * 4 + 3] === 0) touchesBg = true;
        else if (x + 1 < sw && d[(idx + 1) * 4 + 3] === 0) touchesBg = true;
        else if (y > 0 && d[(idx - sw) * 4 + 3] === 0) touchesBg = true;
        else if (y + 1 < sh && d[(idx + sw) * 4 + 3] === 0) touchesBg = true;
        if (touchesBg) {
          d[o + 3] = Math.max(0, Math.round((255 - lum) * 3.5));
        }
      }

      if (d[o + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  tctx.putImageData(imgData, 0, 0);

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const octx = out.getContext('2d');
  if (!octx) return null;
  octx.drawImage(tmp, minX, minY, cw, ch, 0, 0, cw, ch);

  const flash = document.createElement('canvas');
  flash.width = cw;
  flash.height = ch;
  const fctx = flash.getContext('2d');
  if (fctx) {
    fctx.drawImage(out, 0, 0);
    fctx.globalCompositeOperation = 'source-in';
    fctx.fillStyle = '#ffffff';
    fctx.fillRect(0, 0, cw, ch);
  }

  let dataUrl = '';
  try {
    dataUrl = out.toDataURL('image/png');
  } catch {
    dataUrl = '';
  }

  return { canvas: out, flash, dataUrl };
}

class SpriteBank {
  private weapons = new Map<number, SpriteEntry>();
  private monsters = new Map<string, SpriteEntry>();
  private skins = new Map<string, SpriteEntry>();
  private loaded = false;
  private loading = false;
  private listeners = new Set<() => void>();

  onLoad(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  init(): void {
    if (this.loaded || this.loading || typeof Image === 'undefined') return;
    this.loading = true;

    const loadImg = (url: string): Promise<HTMLImageElement | null> =>
      new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });

    Promise.all([
      loadImg(SHEET_URLS.weaponsA),
      loadImg(SHEET_URLS.weaponsB),
      loadImg(SHEET_URLS.monstersA),
      loadImg(SHEET_URLS.monstersB),
      loadImg(SHEET_URLS.skins),
    ]).then(([wA, wB, mA, mB, sk]) => {
      if (wA) {
        for (const [kStr, rect] of Object.entries(WEAPON_A_MAP)) {
          const sp = extractSprite(wA, rect);
          if (sp) this.weapons.set(Number(kStr), sp);
        }
      }
      if (wB) {
        for (const [kStr, rect] of Object.entries(WEAPON_B_MAP)) {
          const sp = extractSprite(wB, rect);
          if (sp) this.weapons.set(Number(kStr), sp);
        }
      }
      if (mA) {
        for (let stg = 1; stg <= 3; stg++) {
          for (let col = 0; col < 4; col++) {
            const sp = extractSprite(mA, gridRect(col, stg - 1, 4, 3, 0.016));
            if (sp) this.monsters.set(`s${stg}_${col}`, sp);
          }
        }
      }
      if (mB) {
        for (let col = 0; col < 4; col++) {
          const sp4 = extractSprite(mB, gridRect(col, 0, 4, 3, 0.012));
          if (sp4) this.monsters.set(`s4_${col}`, sp4);
          const sp5 = extractSprite(mB, gridRect(col, 1, 4, 3, 0.012));
          if (sp5) this.monsters.set(`s5_${col}`, sp5);
          const boss = extractSprite(mB, gridRect(col, 2, 4, 3, 0.012));
          if (boss) this.monsters.set(`boss_${col}`, boss);
        }
      }
      if (sk) {
        for (const [id, rect] of Object.entries(SKIN_MAP)) {
          const sp = extractSprite(sk, rect);
          if (sp) this.skins.set(id, sp);
        }
      }
      this.loaded = true;
      this.loading = false;
      for (const fn of this.listeners) fn();
    });
  }

  getWeapon(tk: number): SpriteEntry | null {
    return this.weapons.get(tk) || null;
  }

  getMonster(key: string): SpriteEntry | null {
    return this.monsters.get(key) || null;
  }

  getSkin(id: string): SpriteEntry | null {
    return this.skins.get(id) || null;
  }
}

export const sprites = new SpriteBank();
