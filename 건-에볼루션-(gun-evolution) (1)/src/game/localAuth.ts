import { AU, SK } from './data';
import { VALID_GRENADE_IDS, getLauncherGrenadeSpec } from './grenades';
import { MELEE_WEAPONS } from './melee';
import type { AdminOverview, AiDesignJob, AuthResult, UserRole } from './net';
import {
  DailyMissionState,
  getDailyMissionsForDate,
  getForgeUpgradeCost,
  getRankForXp,
  isWeaponGrade,
  nextWeaponGrade,
  normalizeDailyMissionState,
  WeaponGrade,
} from './progression';
import type { CustomGunDef, GunPart, SaveData } from './types';
import { mergeWeaponSkins, sanitizeWeaponSkins } from './weaponSkins';

interface LocalStoredAccount {
  id: string;
  email?: string;
  salt: string;
  hash: string;
  nick: string;
  role: UserRole;
  banned?: boolean;
  banReason?: string;
  ts: number;
  save: SaveData;
}

function isValidLocalAccountId(id: string): boolean {
  return /^[a-z0-9_]{3,16}$/.test(id) || /^google:[a-z0-9_-]{3,64}$/.test(id);
}

interface LocalSessionRecord {
  userId: string;
  expiresAt: number;
}

const LOCAL_ACCOUNTS_KEY = 'gunevo_local_accounts_v1';
const LOCAL_SESSIONS_KEY = 'gunevo_local_sessions_v1';
const LOCAL_AI_JOBS_KEY = 'gunevo_local_ai_jobs_v1';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 365 * 10;
const VALID_STD_GRADE_KEY = /^g:(\d{1,3})$/;
const ADMIN_ONLY_ID = 'applepie_com';
const ADMIN_CONFIG_KEY = 'gunevo_admin_config_v1';
interface LocalAdminConfig {
  adminId: string;
  adminEmail: string;
}
function getLocalAdminConfig(): LocalAdminConfig {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(ADMIN_CONFIG_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        adminId: typeof parsed.adminId === 'string' ? parsed.adminId.trim().toLowerCase() : 'applepie_com',
        adminEmail: typeof parsed.adminEmail === 'string' ? parsed.adminEmail.trim().toLowerCase() : '2418a16@sc.gyo6.net',
      };
    }
  } catch {
    // ignore
  }
  return { adminId: 'applepie_com', adminEmail: '2418a16@sc.gyo6.net' };
}

function getEffectiveLocalRole(id: string, email?: string): UserRole {
  const cfg = getLocalAdminConfig();
  const lowerId = id.trim().toLowerCase();
  const lowerEmail = (email || '').trim().toLowerCase();
  if (lowerId === cfg.adminId || (cfg.adminEmail && lowerEmail === cfg.adminEmail)) {
    return 'admin';
  }
  return 'user';
}

export function localGetAdminConfig(token: string | null): { adminId?: string; adminEmail?: string; error?: string } {
  const { acc, error } = requireLocalAdmin(token);
  if (!acc || error) return { error: error || '권한이 없어요.' };
  const cfg = getLocalAdminConfig();
  return { adminId: cfg.adminId, adminEmail: cfg.adminEmail };
}

export function localUpdateAdminConfig(
  token: string | null,
  payload: { adminId?: string; adminEmail?: string; password?: string }
): { ok?: boolean; error?: string } {
  const { acc, accounts, error } = requireLocalAdmin(token);
  if (!acc || error) return { error: error || '권한이 없어요.' };
  const cfg = getLocalAdminConfig();
  if (payload.adminId && /^[a-z0-9_]{3,16}$/.test(payload.adminId.trim().toLowerCase())) {
    cfg.adminId = payload.adminId.trim().toLowerCase();
  }
  if (payload.adminEmail !== undefined) {
    cfg.adminEmail = payload.adminEmail.trim().toLowerCase();
  }
  try {
    localStorage.setItem(ADMIN_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }

  if (payload.password && payload.password.length >= 4) {
    const targetAcc = accounts[cfg.adminId] || accounts[acc.id];
    if (targetAcc) {
      const salt = Math.random().toString(36).slice(2);
      targetAcc.hash = hashPassword(payload.password, salt);
      targetAcc.salt = salt;
      saveAccounts(accounts);
    }
  }
  return { ok: true };
}

const ALL_SKIN_IDS = new Set(SK.map((s) => s.id));
const ALL_AURA_IDS = new Set(AU.map((a) => a.id));
const VALID_MELEE_IDS = new Set(MELEE_WEAPONS.map((m) => m.id));

// Pure-JS SHA-256 so password hashing works in http://, https://, and file:// without WebCrypto restrictions
function sha256Hex(input: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(++i);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
  bytes.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const rotr = (v: number, n: number) => (v >>> n) | (v << (32 - n));

  const w = new Int32Array(64);
  for (let i = 0; i < bytes.length; i += 64) {
    for (let t = 0; t < 16; t++) {
      const o = i + t * 4;
      w[t] = (bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3];
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }
    H[0] = (H[0] + a) | 0;
    H[1] = (H[1] + b) | 0;
    H[2] = (H[2] + c) | 0;
    H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0;
    H[5] = (H[5] + f) | 0;
    H[6] = (H[6] + g) | 0;
    H[7] = (H[7] + h) | 0;
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

function randomHex(byteLen: number): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(byteLen);
      crypto.getRandomValues(buf);
      return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // ignore
  }
  let out = '';
  for (let i = 0; i < byteLen; i++) {
    out += Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, '0');
  }
  return out;
}

function hashPassword(pw: string, salt: string): string {
  return sha256Hex(`${salt}:${pw}:gunevo_local_v1`);
}

function loadAccounts(): Record<string, LocalStoredAccount> {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalStoredAccount>;
    if (!parsed || typeof parsed !== 'object') return {};
    for (const [id, acc] of Object.entries(parsed)) {
      if (acc && typeof acc === 'object') {
        acc.role = getEffectiveLocalRole(acc.id || id, acc.email);
      }
    }
    return parsed;
  } catch {
    return {};
  }
}

function saveAccounts(accounts: Record<string, LocalStoredAccount>): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore quota error
  }
}

function loadSessions(): Record<string, LocalSessionRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalSessionRecord>;
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const cleaned: Record<string, LocalSessionRecord> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.userId === 'string' && typeof v.expiresAt === 'number' && v.expiresAt > now) {
        cleaned[k] = v;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function saveSessions(sessions: Record<string, LocalSessionRecord>): void {
  try {
    localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // ignore
  }
}

function loadAiJobs(): AiDesignJob[] {
  try {
    const raw = localStorage.getItem(LOCAL_AI_JOBS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AiDesignJob[]) : [];
  } catch {
    return [];
  }
}

function saveAiJobs(jobs: AiDesignJob[]): void {
  try {
    localStorage.setItem(LOCAL_AI_JOBS_KEY, JSON.stringify(jobs.slice(0, 60)));
  } catch {
    // ignore
  }
}

function createLocalSession(userId: string): string {
  const token = `local_${randomHex(20)}`;
  const sessions = loadSessions();
  sessions[token] = { userId, expiresAt: Date.now() + SESSION_TTL_MS };
  saveSessions(sessions);
  return token;
}

function getLocalSessionUser(token: string | null): string | null {
  if (!token) return null;
  const sessions = loadSessions();
  const rec = sessions[token];
  if (!rec) return null;
  const now = Date.now();
  if (rec.expiresAt <= now) {
    delete sessions[token];
    saveSessions(sessions);
    return null;
  }
  if (rec.expiresAt - now < SESSION_TTL_MS - 1000 * 60 * 60 * 24) {
    rec.expiresAt = now + SESSION_TTL_MS;
    saveSessions(sessions);
  }
  return rec.userId;
}

function sanitizeGunGrades(raw: unknown, customGuns: CustomGunDef[]): Record<string, WeaponGrade> {
  const out: Record<string, WeaponGrade> = {};
  if (!raw || typeof raw !== 'object') return out;
  const validCids = new Set(customGuns.map((cg) => cg.cid));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isWeaponGrade(v)) continue;
    if (VALID_STD_GRADE_KEY.test(k) || validCids.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeLocalSave(
  raw: Partial<SaveData> | undefined,
  acctId: string,
  fallbackNick: string,
  preservedCustomGuns: CustomGunDef[] = [],
  existingAccountSave?: SaveData
): SaveData {
  const d = raw || {};
  const sList = Array.isArray(d.own?.s) ? d.own.s.filter((id) => ALL_SKIN_IDS.has(id)) : ['base'];
  if (!sList.includes('base')) sList.unshift('base');
  const aList = Array.isArray(d.own?.a) ? d.own.a.filter((id) => ALL_AURA_IDS.has(id)) : ['none'];
  if (!aList.includes('none')) aList.unshift('none');
  const mList = Array.isArray(d.own?.m) ? d.own.m.filter((id) => VALID_MELEE_IDS.has(id)) : ['m9'];
  if (!mList.includes('m9')) mList.unshift('m9');

  const eqS = typeof d.eq?.s === 'string' && sList.includes(d.eq.s) ? d.eq.s : 'base';
  const eqA = typeof d.eq?.a === 'string' && aList.includes(d.eq.a) ? d.eq.a : 'none';
  const eqM = typeof d.eq?.m === 'string' && mList.includes(d.eq.m) ? d.eq.m : 'm9';

  const seenSet = new Set<number>([0]);
  if (Array.isArray(d.seen)) {
    for (const v of d.seen) {
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 132) seenSet.add(v);
    }
  }
  const friends = Array.isArray(d.friends)
    ? [...new Set(d.friends.map((x) => (typeof x === 'string' ? x.trim().toLowerCase() : '')).filter(Boolean))].slice(0, 40)
    : [];

  const cleanCustomGuns = preservedCustomGuns.slice(0, 20);
  const eqCgId =
    typeof d.equippedCustomGunId === 'string' && cleanCustomGuns.some((cg) => cg.cid === d.equippedCustomGunId)
      ? d.equippedCustomGunId
      : null;

  const incomingXp =
    typeof d.accountXp === 'number' && Number.isFinite(d.accountXp) ? Math.max(0, Math.floor(d.accountXp)) : 0;
  const existingXp =
    existingAccountSave && typeof existingAccountSave.accountXp === 'number'
      ? Math.max(0, Math.floor(existingAccountSave.accountXp))
      : 0;
  const safeAccountXp = Math.max(existingXp, incomingXp);

  const incomingMissions = normalizeDailyMissionState(d.dailyMissions);
  const existingMissions = existingAccountSave ? normalizeDailyMissionState(existingAccountSave.dailyMissions) : null;
  const today = incomingMissions.dateKey;
  let safeMissions: DailyMissionState;
  if (existingMissions && existingMissions.dateKey === today) {
    const mergedProgress: Record<string, number> = { ...existingMissions.progress };
    for (const [mid, val] of Object.entries(incomingMissions.progress)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        mergedProgress[mid] = Math.max(mergedProgress[mid] || 0, Math.floor(val));
      }
    }
    safeMissions = {
      dateKey: today,
      progress: mergedProgress,
      claimed: [...existingMissions.claimed],
    };
  } else {
    safeMissions = {
      dateKey: today,
      progress: incomingMissions.progress,
      claimed: existingAccountSave ? [] : incomingMissions.claimed,
    };
  }

  const safeGunGrades = existingAccountSave
    ? sanitizeGunGrades(existingAccountSave.gunGrades, cleanCustomGuns)
    : sanitizeGunGrades(d.gunGrades, cleanCustomGuns);

  const incomingWeaponSkins = sanitizeWeaponSkins(d.weaponSkins, cleanCustomGuns);
  const safeWeaponSkins = existingAccountSave
    ? mergeWeaponSkins(sanitizeWeaponSkins(existingAccountSave.weaponSkins, cleanCustomGuns), incomingWeaponSkins, true)
    : incomingWeaponSkins;

  return {
    acct: acctId,
    tut: d.tut ? 1 : 0,
    nick: typeof d.nick === 'string' && d.nick.trim() ? d.nick.trim().slice(0, 20) : fallbackNick,
    coins: typeof d.coins === 'number' && Number.isFinite(d.coins) ? Math.max(0, Math.floor(d.coins)) : 0,
    own: { s: [...new Set(sList)], a: [...new Set(aList)], m: [...new Set(mList)] },
    eq: { s: eqS, a: eqA, m: eqM },
    friends,
    seen: [...seenSet],
    best: typeof d.best === 'number' && Number.isFinite(d.best) ? Math.max(0, Math.floor(d.best)) : 0,
    bestLv: typeof d.bestLv === 'number' && Number.isFinite(d.bestLv) ? Math.max(1, Math.min(120, Math.floor(d.bestLv))) : 1,
    maxStg: typeof d.maxStg === 'number' && Number.isFinite(d.maxStg) ? Math.max(1, Math.min(15, Math.floor(d.maxStg))) : 1,
    customGuns: cleanCustomGuns,
    equippedCustomGunId: eqCgId,
    accountXp: safeAccountXp,
    dailyMissions: safeMissions,
    gunGrades: safeGunGrades,
    weaponSkins: safeWeaponSkins,
    ts: Date.now(),
  };
}

export function localSignup(
  rawIdInput: string,
  pw: string,
  nickInput: string,
  rawSave: SaveData
): AuthResult & { token?: string } {
  const id = (rawIdInput || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{3,16}$/.test(id)) {
    return { error: '아이디는 영문 소문자·숫자·_ 로 3~16자여야 해요.' };
  }
  if (pw.length < 6 || pw.length > 128) {
    return { error: '비밀번호는 6~128자여야 해요.' };
  }

  const accounts = loadAccounts();
  if (accounts[id]) {
    return { error: '이미 있는 아이디예요.' };
  }

  const salt = randomHex(16);
  const hash = hashPassword(pw, salt);
  const nick = (nickInput || '').trim().slice(0, 20) || id;
  const customGuns = Array.isArray(rawSave?.customGuns) ? rawSave.customGuns.slice(0, 20) : [];
  const save = sanitizeLocalSave(rawSave, id, nick, customGuns);
  const role = getEffectiveLocalRole(id);

  const acc: LocalStoredAccount = {
    id,
    salt,
    hash,
    nick,
    role,
    ts: Date.now(),
    save,
  };
  accounts[id] = acc;
  saveAccounts(accounts);

  const token = createLocalSession(id);
  return {
    token,
    id: acc.id,
    nick: acc.nick,
    role,
    canClaimAdmin: false,
    save: acc.save,
  };
}

export function localLogin(rawIdInput: string, pw: string): AuthResult & { token?: string } {
  const id = (rawIdInput || '').trim().toLowerCase();
  if (!id || !pw) {
    return { error: '아이디와 비밀번호를 입력해 주세요.' };
  }
  const accounts = loadAccounts();
  const acc = accounts[id];
  if (!acc || hashPassword(pw, acc.salt) !== acc.hash) {
    return { error: '아이디 또는 비밀번호가 맞지 않아요.' };
  }
  if (acc.banned) {
    return {
      error: acc.banReason ? `차단된 계정이에요 (${acc.banReason})` : '관리자에 의해 차단된 계정이에요.',
    };
  }
  const role = getEffectiveLocalRole(acc.id, acc.email);
  const token = createLocalSession(id);
  return {
    token,
    id: acc.id,
    nick: acc.nick,
    email: acc.email,
    role,
    canClaimAdmin: false,
    save: acc.save,
  };
}

export function localLoginGoogle(payload: {
  uid: string;
  email?: string;
  nick?: string;
  save?: SaveData;
  linkedAcctId?: string;
}): AuthResult & { token?: string } {
  const cleanUid = (payload.uid || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 48);
  if (cleanUid.length < 3) {
    return { error: '유효하지 않은 Google 계정 정보예요.' };
  }
  const googleId = `google:${cleanUid}`;
  const cleanEmail = payload.email ? payload.email.trim().toLowerCase() : undefined;
  const accounts = loadAccounts();
  const linked = payload.linkedAcctId ? payload.linkedAcctId.trim().toLowerCase() : '';
  let targetId = googleId;
  let acc = accounts[googleId];
  if (!acc && linked && isValidLocalAccountId(linked)) {
    const candidate = accounts[linked];
    if (candidate && cleanEmail && candidate.email && candidate.email.toLowerCase() === cleanEmail) {
      targetId = linked;
      acc = candidate;
    }
  }
  const nick = (payload.nick || acc?.nick || '플레이어').trim().slice(0, 20) || '플레이어';
  if (acc) {
    if (acc.banned) {
      return {
        error: acc.banReason ? `차단된 계정이에요 (${acc.banReason})` : '관리자에 의해 차단된 계정이에요.',
      };
    }
    if (cleanEmail) acc.email = cleanEmail;
    if (payload.save) {
      const customGuns = Array.isArray(payload.save.customGuns)
        ? payload.save.customGuns.slice(0, 20)
        : acc.save?.customGuns || [];
      acc.save = sanitizeLocalSave(payload.save, targetId, nick, customGuns, acc.save);
    }
    acc.nick = nick;
    acc.role = getEffectiveLocalRole(targetId, acc.email);
    acc.ts = Date.now();
    accounts[targetId] = acc;
  } else {
    const salt = randomHex(16);
    const rawSave = payload.save || ({} as SaveData);
    const customGuns = Array.isArray(rawSave.customGuns) ? rawSave.customGuns.slice(0, 20) : [];
    const cleanSave = sanitizeLocalSave(rawSave, targetId, nick, customGuns);
    const role = getEffectiveLocalRole(targetId, cleanEmail);
    acc = {
      id: targetId,
      email: cleanEmail,
      salt,
      hash: hashPassword(randomHex(24), salt),
      nick,
      role,
      ts: cleanSave.ts,
      save: cleanSave,
    };
    accounts[targetId] = acc;
  }
  saveAccounts(accounts);
  const token = createLocalSession(targetId);
  return {
    token,
    id: acc.id,
    nick: acc.nick,
    email: acc.email,
    role: getEffectiveLocalRole(acc.id, acc.email),
    canClaimAdmin: false,
    save: acc.save,
  };
}

function requestPersistentBrowserStorage(): void {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      void navigator.storage.persist().catch(() => {});
    }
  } catch {
    // ignore
  }
}

export function localSyncMirroredPassword(idInput: string, newPw: string): void {
  const id = (idInput || '').trim().toLowerCase();
  if (!isValidLocalAccountId(id) || id.startsWith('google:')) return;
  if (!newPw || newPw.length < 6 || newPw.length > 128) return;
  const accounts = loadAccounts();
  const existing = accounts[id];
  if (!existing) return;
  const salt = randomHex(16);
  existing.salt = salt;
  existing.hash = hashPassword(newPw, salt);
  existing.ts = Date.now();
  accounts[id] = existing;
  saveAccounts(accounts);
}

export function localMirrorAccount(
  idInput: string,
  nickInput: string,
  rawSave: SaveData,
  emailInput?: string,
  plainPasswordForHash?: string
): void {
  const id = (idInput || '').trim().toLowerCase();
  if (!isValidLocalAccountId(id)) return;
  requestPersistentBrowserStorage();
  const accounts = loadAccounts();
  const existing = accounts[id];
  const email = emailInput ? emailInput.trim().toLowerCase() : existing?.email;
  const nick = (nickInput || existing?.nick || id).trim().slice(0, 20) || id;
  const customGuns = Array.isArray(rawSave?.customGuns)
    ? rawSave.customGuns.slice(0, 20)
    : existing?.save?.customGuns || [];
  const cleanSave = sanitizeLocalSave(rawSave, id, nick, customGuns, existing?.save);
  const role = getEffectiveLocalRole(id, email);
  const validPw =
    typeof plainPasswordForHash === 'string' &&
    plainPasswordForHash.length >= 6 &&
    plainPasswordForHash.length <= 128 &&
    !id.startsWith('google:');
  if (existing) {
    existing.nick = nick;
    if (email) existing.email = email;
    if (validPw) {
      const salt = randomHex(16);
      existing.salt = salt;
      existing.hash = hashPassword(plainPasswordForHash, salt);
    }
    existing.role = role;
    existing.save = cleanSave;
    existing.ts = cleanSave.ts;
    accounts[id] = existing;
  } else {
    const salt = randomHex(16);
    accounts[id] = {
      id,
      email,
      salt,
      hash: hashPassword(validPw ? plainPasswordForHash : randomHex(24), salt),
      nick,
      role,
      ts: cleanSave.ts,
      save: cleanSave,
    };
  }
  saveAccounts(accounts);
}

export function localRestoreSession(token: string | null, allowCreateFromSave = false): (AuthResult & { token?: string }) | null {
  const accounts = loadAccounts();
  const userId = getLocalSessionUser(token);
  if (userId) {
    const acc = accounts[userId];
    if (acc && !acc.banned) {
      return {
        token: token || undefined,
        id: acc.id,
        nick: acc.nick,
        email: acc.email,
        role: getEffectiveLocalRole(acc.id, acc.email),
        canClaimAdmin: false,
        save: acc.save,
      };
    }
  }

  // Fallback recovery from gunevo_save if local account exists or server restarted ephemerally
  try {
    const rawSaveStr = localStorage.getItem('gunevo_save');
    if (rawSaveStr) {
      const parsed = JSON.parse(rawSaveStr) as SaveData;
      const acctId = parsed.acct?.trim().toLowerCase();
      if (acctId && isValidLocalAccountId(acctId)) {
        const existing = accounts[acctId];
        if (existing && !existing.banned) {
          const newToken = createLocalSession(acctId);
          return {
            token: newToken,
            id: existing.id,
            nick: existing.nick,
            email: existing.email,
            role: getEffectiveLocalRole(existing.id, existing.email),
            canClaimAdmin: false,
            save: existing.save,
          };
        }
        if (allowCreateFromSave && !existing) {
          localMirrorAccount(acctId, parsed.nick || acctId, parsed);
          const refreshed = loadAccounts()[acctId];
          if (refreshed && !refreshed.banned) {
            const newToken = createLocalSession(acctId);
            return {
              token: newToken,
              id: refreshed.id,
              nick: refreshed.nick,
              email: refreshed.email,
              role: getEffectiveLocalRole(refreshed.id, refreshed.email),
              canClaimAdmin: false,
              save: refreshed.save,
            };
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function localLogout(token: string | null): void {
  if (!token) return;
  const sessions = loadSessions();
  if (sessions[token]) {
    delete sessions[token];
    saveSessions(sessions);
  }
}

export function localChangePassword(token: string | null, oldPw: string, newPw: string): string {
  const userId = getLocalSessionUser(token);
  if (!userId) return '로그인이 필요해요.';
  if (newPw.length < 6 || newPw.length > 128) return '새 비밀번호는 6~128자여야 해요.';
  const accounts = loadAccounts();
  const acc = accounts[userId];
  if (!acc || acc.banned) return '계정을 찾을 수 없어요.';
  if (hashPassword(oldPw, acc.salt) !== acc.hash) return '현재 비밀번호가 맞지 않아요.';
  const salt = randomHex(16);
  acc.salt = salt;
  acc.hash = hashPassword(newPw, salt);
  acc.ts = Date.now();
  saveAccounts(accounts);
  return '';
}

export function localSaveAccount(token: string | null, nickInput: string, rawSave: SaveData): boolean {
  const userId = getLocalSessionUser(token);
  if (!userId) return false;
  const accounts = loadAccounts();
  const acc = accounts[userId];
  if (!acc || acc.banned) return false;
  const cleanSave = sanitizeLocalSave(rawSave, userId, acc.nick, acc.save.customGuns || [], acc.save);
  const nick = nickInput.trim() ? nickInput.trim().slice(0, 20) : cleanSave.nick || acc.nick;
  acc.nick = nick;
  cleanSave.nick = nick;
  acc.save = cleanSave;
  acc.ts = cleanSave.ts;
  saveAccounts(accounts);
  return true;
}

export function localForgeWeapon(
  token: string | null,
  weaponKeyRaw: string
): {
  ok?: boolean;
  weaponKey?: string;
  grade?: WeaponGrade;
  cost?: number;
  coins?: number;
  gunGrades?: Record<string, WeaponGrade>;
  dailyMissions?: DailyMissionState;
  error?: string;
} {
  const userId = getLocalSessionUser(token);
  if (!userId) return { error: '로그인이 필요해요.' };
  const accounts = loadAccounts();
  const acc = accounts[userId];
  if (!acc || acc.banned) return { error: '사용할 수 없는 계정이에요.' };

  const weaponKey = weaponKeyRaw.trim();
  const ownedCids = new Set((acc.save.customGuns || []).map((cg) => cg.cid));
  if (!VALID_STD_GRADE_KEY.test(weaponKey) && !ownedCids.has(weaponKey)) {
    return { error: '유효하지 않거나 보유하지 않은 무기예요.' };
  }

  const grades = sanitizeGunGrades(acc.save.gunGrades, acc.save.customGuns || []);
  const curGrade = grades[weaponKey] || null;
  const nextGrade = nextWeaponGrade(curGrade);
  if (!nextGrade) return { error: '이미 최고 등급(FG) 무기예요.' };

  const cost = getForgeUpgradeCost(weaponKey, nextGrade);
  const coins = acc.save.coins || 0;
  if (coins < cost) {
    return { error: `코인이 부족해요 (필요: ${cost.toLocaleString()} 코인).` };
  }

  acc.save.coins = coins - cost;
  grades[weaponKey] = nextGrade;
  acc.save.gunGrades = grades;

  const missions = normalizeDailyMissionState(acc.save.dailyMissions);
  const defs = getDailyMissionsForDate(missions.dateKey);
  for (const def of defs) {
    if (def.type === 'forge_upgrade') {
      missions.progress[def.id] = Math.min(def.target * 2, (missions.progress[def.id] || 0) + 1);
    }
  }
  acc.save.dailyMissions = missions;
  acc.save.ts = Date.now();
  acc.ts = acc.save.ts;
  saveAccounts(accounts);

  return {
    ok: true,
    weaponKey,
    grade: nextGrade,
    cost,
    coins: acc.save.coins,
    gunGrades: acc.save.gunGrades,
    dailyMissions: acc.save.dailyMissions,
  };
}

export function localClaimDailyMissions(
  token: string | null,
  payload: { missionId?: string; claimAll?: boolean }
): {
  ok?: boolean;
  earnedCoins?: number;
  earnedXp?: number;
  coins?: number;
  accountXp?: number;
  dailyMissions?: DailyMissionState;
  error?: string;
} {
  const userId = getLocalSessionUser(token);
  if (!userId) return { error: '로그인이 필요해요.' };
  const accounts = loadAccounts();
  const acc = accounts[userId];
  if (!acc || acc.banned) return { error: '사용할 수 없는 계정이에요.' };

  const missions = normalizeDailyMissionState(acc.save.dailyMissions);
  const defs = getDailyMissionsForDate(missions.dateKey);
  const claimAll = Boolean(payload.claimAll);
  const missionId = (payload.missionId || '').trim();

  let earnedCoins = 0;
  let earnedXp = 0;
  for (const def of defs) {
    if (!claimAll && def.id !== missionId) continue;
    if (missions.claimed.includes(def.id)) continue;
    const prog = missions.progress[def.id] || 0;
    if (prog < def.target) continue;
    missions.claimed.push(def.id);
    earnedCoins += def.rewardCoins;
    earnedXp += def.rewardXp;
  }

  if (earnedCoins === 0 && earnedXp === 0) {
    return { error: '수령 가능한 일일 미션 보상이 없어요.' };
  }

  acc.save.coins = (acc.save.coins || 0) + earnedCoins;
  acc.save.accountXp = (acc.save.accountXp || 0) + earnedXp;
  acc.save.dailyMissions = missions;
  acc.save.ts = Date.now();
  acc.ts = acc.save.ts;
  saveAccounts(accounts);

  return {
    ok: true,
    earnedCoins,
    earnedXp,
    coins: acc.save.coins,
    accountXp: acc.save.accountXp,
    dailyMissions: acc.save.dailyMissions,
  };
}

export function localLookupProfile(idInput: string): { exists: boolean; id?: string; nick?: string } {
  const id = idInput.trim().toLowerCase();
  const accounts = loadAccounts();
  const acc = accounts[id];
  if (!acc) return { exists: false };
  return { exists: true, id: acc.id, nick: acc.nick };
}

function requireLocalAdmin(
  token: string | null
): { acc?: LocalStoredAccount; accounts: Record<string, LocalStoredAccount>; error?: string } {
  const userId = getLocalSessionUser(token);
  const accounts = loadAccounts();
  if (!userId) return { accounts, error: '로그인이 필요해요.' };
  const acc = accounts[userId];
  if (!acc || acc.banned) return { accounts, error: '계정을 찾을 수 없어요.' };
  if (getEffectiveLocalRole(acc.id, acc.email) !== 'admin') return { accounts, error: '관리자 권한이 필요해요.' };
  return { acc, accounts };
}

export function localClaimAdmin(token: string | null): { ok?: boolean; error?: string } {
  const userId = getLocalSessionUser(token);
  if (!userId) return { error: '로그인이 필요해요.' };
  if (userId !== ADMIN_ONLY_ID) return { error: 'applepie_com 계정만 관리자가 될 수 있어요.' };
  const accounts = loadAccounts();
  const acc = accounts[userId];
  if (!acc || acc.banned) return { error: '계정을 찾을 수 없어요.' };
  acc.role = 'admin';
  saveAccounts(accounts);
  return { ok: true };
}

export function localGetAdminOverview(token: string | null): { data?: AdminOverview; error?: string } {
  const { acc, accounts, error } = requireLocalAdmin(token);
  if (!acc || error) return { error };
  const users = Object.values(accounts)
    .map((u) => ({
      id: u.id,
      nick: u.nick,
      role: getEffectiveLocalRole(u.id, u.email),
      banned: Boolean(u.banned),
      banReason: u.banReason || '',
      coins: u.save.coins || 0,
      best: u.save.best || 0,
      bestLv: u.save.bestLv || 1,
      maxStg: u.save.maxStg || 1,
      seenCount: Array.isArray(u.save.seen) ? u.save.seen.length : 1,
      friendsCount: Array.isArray(u.save.friends) ? u.save.friends.length : 0,
      accountXp: u.save.accountXp || 0,
      rankName: getRankForXp(u.save.accountXp || 0).rank.name,
      customGuns: (u.save.customGuns || []).map((cg) => ({ cid: cg.cid, n: cg.n, ty: cg.ty, c: cg.c })),
      ts: u.ts,
      online: u.id === acc.id,
      rooms: [],
    }))
    .sort((a, b) => b.ts - a.ts);

  return {
    data: {
      adminId: acc.id,
      envPinned: true,
      onlineUsersCount: 1,
      onlineGuests: 0,
      totalSockets: 1,
      users,
      rooms: [],
      serverTime: Date.now(),
    },
  };
}

export function localAdminSetCoins(
  token: string | null,
  targetIdInput: string,
  payload: { delta?: number; set?: number }
): { coins?: number; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const target = accounts[targetIdInput.trim().toLowerCase()];
  if (!target) return { error: '대상 계정을 찾을 수 없어요.' };
  const prev = target.save.coins || 0;
  const next =
    typeof payload.set === 'number' && Number.isFinite(payload.set)
      ? Math.max(0, Math.min(99_999_999, Math.floor(payload.set)))
      : typeof payload.delta === 'number' && Number.isFinite(payload.delta)
      ? Math.max(0, Math.min(99_999_999, prev + Math.trunc(payload.delta)))
      : prev;
  target.save.coins = next;
  target.save.ts = Date.now();
  target.ts = target.save.ts;
  saveAccounts(accounts);
  return { coins: next };
}

export function localAdminUnlockAll(token: string | null, targetIdInput: string): { ok?: boolean; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const target = accounts[targetIdInput.trim().toLowerCase()];
  if (!target) return { error: '대상 계정을 찾을 수 없어요.' };
  target.save.own = { s: [...ALL_SKIN_IDS], a: [...ALL_AURA_IDS], m: [...VALID_MELEE_IDS] };
  target.save.seen = Array.from({ length: 132 }, (_, i) => i);
  target.save.maxStg = 15;
  target.save.ts = Date.now();
  target.ts = target.save.ts;
  saveAccounts(accounts);
  return { ok: true };
}

export function localAdminLockAll(token: string | null, targetIdInput: string): { ok?: boolean; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const target = accounts[targetIdInput.trim().toLowerCase()];
  if (!target) return { error: '대상 계정을 찾을 수 없어요.' };
  target.save.own = { s: ['base'], a: ['none'], m: ['m9'] };
  target.save.eq = { s: 'base', a: 'none', m: 'm9' };
  target.save.seen = [0];
  target.save.maxStg = 1;
  target.save.ts = Date.now();
  target.ts = target.save.ts;
  saveAccounts(accounts);
  return { ok: true };
}

export function localAdminBanUser(
  token: string | null,
  targetIdInput: string,
  banned: boolean,
  reason?: string
): { banned?: boolean; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const id = targetIdInput.trim().toLowerCase();
  if (id === admin.id) return { error: '자기 자신은 차단할 수 없어요.' };
  const target = accounts[id];
  if (!target) return { error: '대상 계정을 찾을 수 없어요.' };
  target.banned = banned;
  target.banReason = banned ? (reason || '').trim().slice(0, 80) : '';
  saveAccounts(accounts);
  return { banned: target.banned };
}

export function localAdminSetRole(
  token: string | null,
  targetIdInput: string,
  role: UserRole
): { role?: UserRole; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const targetId = targetIdInput.trim().toLowerCase();
  if (targetId === ADMIN_ONLY_ID) {
    return { error: 'applepie_com 계정의 관리자 권한은 변경할 수 없어요.' };
  }
  if (role === 'admin') {
    return { error: 'applepie_com 계정만 관리자가 될 수 있어요.' };
  }
  const target = accounts[targetId];
  if (!target) return { error: '대상 계정을 찾을 수 없어요.' };
  target.role = 'user';
  saveAccounts(accounts);
  return { role: 'user' };
}

function extractLocalNum(text: string, patterns: RegExp[], lo: number, hi: number): number | undefined {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const val = Number(m[1]);
      if (Number.isFinite(val)) return Math.max(lo, Math.min(hi, val));
    }
  }
  return undefined;
}

function buildLocalCustomGun(input: {
  gunName: string;
  details: string;
  projectileDetails?: string;
  projShape?: string;
  projTraits?: string[];
  projTraitDetails?: string;
  projGrenadeId?: string;
  targetNick?: string;
  attempt?: number;
}): CustomGunDef {
  const raw = `${input.gunName} ${input.details} ${input.projectileDetails || ''} ${input.projTraitDetails || ''}`.trim();
  const text = raw.toLowerCase();
  const v = Math.max(0, (input.attempt || 1) - 1) % 4;
  const dual = /듀얼|쌍수|양손|쌍권총|dual|akimbo/.test(text);
  const alternateFire = dual && /번갈아|교대|alternate/.test(text);
  const gatling = /개틀링|미니건|회전|gatling|minigun/.test(text);
  const silenced = /소음기|무소음|사일런|silenc|suppress/.test(text) && !/소음기\s*(?:없|빼|제외)/.test(text);
  const scoped = /스코프|저격|배율|scope|sniper/.test(text) && !/스코프\s*(?:없|빼|제외)/.test(text);
  const shotgun = /샷건|산탄|더블배럴|shotgun/.test(text);
  const smg = /기관단총|smg|mp5|mp7|벡터|vector|우지|uzi/.test(text);
  const pistol = /권총|피스톨|리볼버|pistol|revolver|deagle|글록/.test(text);
  const sniper = (scoped || /스나이퍼|저격|레일건|sniper|railgun/.test(text)) && !gatling && !shotgun && !smg;
  const launcher = /런처|로켓|바주카|미사일|유탄|rocket|launcher/.test(text);
  const laser = /레이저|플라즈마|에너지|네온|전기|laser|plasma|energy/.test(text);
  const frost = /얼음|빙결|아이스|서리|둔화|frost|ice|cryo/.test(text);
  const fire = /화염|불꽃|인페르노|플레임|용암|fire|flame/.test(text);
  const hexMatch = raw.match(/#([0-9a-fA-F]{6})\b/);
  const colorHex = hexMatch
    ? `#${hexMatch[1].toLowerCase()}`
    : frost
    ? '#38bdf8'
    : laser
    ? '#a855f7'
    : launcher || fire
    ? '#f97316'
    : /초록|그린|에메랄드|독|green|toxic/.test(text)
    ? '#22c55e'
    : /분홍|핑크|pink/.test(text)
    ? '#ec4899'
    : /황금|금색|골드|gold/.test(text)
    ? '#ffd166'
    : /하양|화이트|백색|white/.test(text)
    ? '#f8fafc'
    : /블랙|다크|어둠|그림자|black|dark/.test(text)
    ? '#94a3b8'
    : '#ef4444';

  const bodyKey = /하양|화이트|white/.test(text)
    ? 'p'
    : /은색|실버|크롬|silver/.test(text)
    ? 's'
    : /황금|골드|gold/.test(text)
    ? 'g'
    : /나무|우드|wood/.test(text)
    ? 'd'
    : 'k';

  const b = (x: number, y: number, w: number, h: number): number[] => [x, y, x + w, y, x + w, y + h, x, y + h];
  const pl = (...q: number[]): number[] => q;
  const brlLen = sniper ? 32 + v * 2 : pistol ? 10 + v * 2 : launcher ? 22 + v * 2 : 16 + v * 2;
  const isSword = /검|칼|카타나|블레이드|sword|katana|blade/.test(text);
  const isBow = /활|석궁|보우|크로스보우|bow|crossbow/.test(text);
  const isRevolver = /리볼버|매그넘|revolver|magnum/.test(text);
  const isCannon = /캐논|대포|cannon/.test(text);
  let parts: GunPart[];
  if (isSword) {
    parts = [
      ['g', pl(-14, -3, -10, -5, -8, 0, -10, 5, -14, 3)],
      ['f', b(-10, -2.2, 12, 4.4)],
      ['g', pl(2, -10, 5, -10, 5, 10, 2, 10)],
      ['s', pl(5, -3.6, 36, -3.2, 46, 0, 36, 3.2, 5, 3.6)],
      ['a', pl(6, -1.2, 34, -0.8, 41, 0, 34, 0.8, 6, 1.2)],
      ['w', pl(0, -1.5, 4, -1.5, 4, 1.5, 0, 1.5)],
    ];
  } else if (isBow) {
    parts = [
      [bodyKey, b(-14, -2.5, 34, 4.5)],
      ['f', pl(-2, 2, 4, 2, 2, 12, -4, 12)],
      ['a', pl(16, -2.5, 22, -2.5, 28, -14, 24, -14)],
      ['a', pl(16, 2, 22, 2, 28, 13.5, 24, 13.5)],
      ['w', pl(-8, -0.8, 26, -0.8, 26, 0.8, -8, 0.8)],
      ['s', pl(26, -2.5, 33, 0, 26, 2.5)],
    ];
  } else if (isCannon || launcher) {
    parts = [
      ['f', pl(-16, 1, -8, -3, -4, -3, -8, 11, -14, 11)],
      [bodyKey, b(-6, -6.5, 26, 13), 'cyl'],
      ['g', b(0, -7.2, 3, 14.4), 'cyl'],
      ['g', b(14, -7.2, 3, 14.4), 'cyl'],
      ['a', b(20, -7.8, 14, 15.6), 'cyl'],
      ['k', pl(34, -7.5, 42, -10.5, 42, 10.5, 34, 7.5), 'cone'],
      ['w', b(6, -3, 6, 6)],
    ];
  } else if (gatling) {
    parts = [
      ['k', pl(-16, -4, -6, -4, -6, 6, -16, 6)],
      [bodyKey, b(-6, -6.5, 24, 13), 'cyl'],
      ['a', b(2, -11.5, 10, 5.5), 'poly', 'handle'],
      ['g', b(2, 6, 12, 11), 'cyl'],
      ['m', b(18, -3.2, 34, 3.6), 'cyl', 'barrel'],
      ['k', b(34, -4.5, 2.5, 9)],
    ];
  } else if (sniper) {
    parts = [
      ['k', pl(-24, -4, -18, -4, -18, 9, -24, 9)],
      [bodyKey, pl(-18, -3, -4, -4, -4, 3, -12, 7, -18, 7)],
      [bodyKey, b(-4, -5.2, 26, 7.5)],
      ['k', pl(-1, 2.3, 4.5, 2.3, 2.5, 12.5, -2.5, 12.5)],
      ['a', b(6, 2.3, 7, 6.2)],
      ['m', b(22, -3.8, brlLen, 2.6), 'cyl', 'barrel'],
      ['k', b(22 + brlLen, -4.8, 6, 4.6)],
      ['k', b(28, 0.5, 4, 2.4)],
      ['k', pl(30, 2.2, 32.5, 2.2, 35, 11.5, 32.5, 11.5), 'bipod'],
    ];
  } else if (shotgun) {
    parts = [
      ['f', pl(-22, -1, -8, -4, -8, 3, -18, 8, -22, 8)],
      [bodyKey, b(-8, -5.5, 22, 8.5)],
      ['f', b(14, -0.5, 14, 5.2), 'cyl'],
      ['m', b(14, -4.8, 28, 3.8), 'cyl', 'barrel'],
      ['d', b(14, -1.0, 24, 3.0), 'cyl'],
      ['a', b(0, -3.2, 8, 2.2)],
    ];
  } else if (isRevolver) {
    parts = [
      ['f', pl(-6, 1.5, 2, 1.5, -1, 13, -8, 12)],
      [bodyKey, b(0, -4.5, 14, 8)],
      ['g', b(3, -3.8, 8, 7.2), 'cyl', 'cyl'],
      ['m', b(14, -4.4, 18, 3.4), 'cyl', 'barrel'],
      ['k', b(14, -1.0, 14, 2.2), 'cyl'],
      ['s', pl(-2, -6, 1, -6, 0, -3, -3, -3), 'poly', 'hammer'],
    ];
  } else if (pistol) {
    parts = [
      ['k', pl(0, 1.5, 6.5, 1.5, 5, 12.5, -1.5, 12.5)],
      [bodyKey, b(-1, -1.5, 18, 4)],
      ['a', b(-0.5, -5.2, 18.5, 3.8), 'poly', 'slide'],
      ['m', b(17, -4.4, silenced ? 10 : brlLen - 4, 2.8), 'cyl', 'barrel'],
      ['w', b(15.5, -6.2, 1.8, 1.2)],
    ];
  } else if (smg) {
    parts = [
      ['k', pl(-14, -3, -4, -3, -4, 0, -14, 0)],
      [bodyKey, b(-4, -5.2, 22, 8)],
      ['k', pl(0, 2.8, 5, 2.8, 3.5, 12, -1, 12)],
      ['a', pl(8, 2.8, 12, 2.8, 14, 15, 10, 15)],
      ['m', b(18, -3.5, 10, 3.0), 'cyl', 'barrel'],
      ['w', b(6, -6.8, 6, 1.6)],
    ];
  } else {
    parts = [
      ['k', pl(-18 - v, -3, -5, -4, -5, 3.5, -18 - v, 5.5)],
      [bodyKey, b(-5, -5.0, 25, 7.6)],
      ['k', pl(0, 2.6, 5, 2.6, 3.2, 11.8, -1.5, 11.8)],
      ['a', pl(8, 2.6, 13, 2.6, 15.5, 12.8, 10.5, 12.8)],
      ['m', b(20, -3.5, silenced ? brlLen + 4 : brlLen, 3.0), 'cyl', 'barrel'],
      ['w', b(4, -6.6, 8, 1.8)],
    ];
  }
  if (scoped && !isSword && !isBow) parts.push(['k', b(2, -10.5, 15, 4.0), 'cyl'], ['w', b(15.5, -10.2, 2, 3.4)]);
  if (silenced && !isSword && !isBow && !isCannon && !launcher) parts.push(['k', b(20 + brlLen - 2, -4.4, 12, 4.6), 'cyl']);
  const finalParts = dual ? [...parts, ...parts] : parts;

  const expDmg = extractLocalNum(text, [/(?:피해량|데미지|공격력|딜|damage|dmg)\s*[:=]?\s*(\d{1,4})/, /(\d{1,4})\s*(?:피해량|데미지|공격력)/], 1, 2000);
  const expRpm = extractLocalNum(text, [/(\d{2,4})\s*rpm/, /rpm\s*[:=]?\s*(\d{2,4})/, /(?:연사력|연사속도)\s*[:=]?\s*(\d{2,4})/], 20, 6000);
  const expMag = extractLocalNum(text, [/(?:탄창|장탄|장탄수|탄수)\s*[:=]?\s*(\d{1,3})\s*발?/, /(\d{1,3})\s*발\s*탄창/], 1, 999);
  const expPel = extractLocalNum(text, [/(?:산탄|펠릿|동시)\s*[:=]?\s*(\d{1,2})\s*발?/], 2, 32);
  const expPierce = extractLocalNum(text, [/(\d{1,2})\s*(?:명|마리|회)?\s*관통/, /관통\s*[:=]?\s*(\d{1,2})/], 1, 30);
  const expBlast = extractLocalNum(text, [/(?:폭발\s*반경|폭발\s*범위|반경)\s*[:=]?\s*(\d{2,3})/], 15, 360);
  const expSpeed = extractLocalNum(text, [/(?:탄속|총알\s*속도)\s*[:=]?\s*(\d{3,4})/], 320, 2500);
  const expHs = extractLocalNum(text, [/(?:치명|치명타|헤드|크리)\s*(?:배율)?\s*[:=×x]?\s*(\d+(?:\.\d+)?)\s*배?/], 1.0, 6.0);

  const d = expDmg ?? (launcher ? 160 : sniper ? 140 : shotgun ? 34 : gatling ? 24 : smg ? 26 : pistol ? 38 : 44);
  const r = expRpm ? Math.max(0.01, Math.min(3.0, 60 / expRpm)) : launcher ? 0.85 : sniper ? 0.65 : gatling ? 0.048 : shotgun ? 0.45 : smg ? 0.07 : 0.11;
  const pellets = expPel ?? (shotgun ? 7 : dual ? 2 : 1);
  const tk = expMag ?? (gatling ? 120 : launcher ? 6 : sniper ? 8 : smg ? 36 : dual ? 32 : 30);
  const ml = silenced ? 42 : sniper ? 48 : pistol ? 28 : 36;
  const fireMode: 'semi' | 'burst' | 'auto' = /3점사|점사|버스트|burst/.test(text)
    ? 'burst'
    : /단발|세미|semi/.test(text)
    ? 'semi'
    : /연사|풀오토|자동|auto/.test(text)
    ? 'auto'
    : launcher || sniper || pistol || shotgun
    ? 'semi'
    : 'auto';

  return {
    cid: `cg_${randomHex(6)}`,
    cat: gatling ? '중화기' : launcher ? '폭발 화기' : sniper ? '저격소총' : shotgun ? '산탄총' : smg ? '기관단총' : pistol ? '권총' : '특수 소총',
    n: (input.gunName || '로컬 커스텀 건').trim().slice(0, 40),
    ty: dual ? '듀얼 커스텀 화기' : gatling ? '회전식 개틀링' : '전술 커스텀 화기',
    desc: (input.details || '로컬 공방에서 제작된 커스텀 총기입니다.').trim().slice(0, 140),
    cal: laser ? 'Plasma Cell' : launcher ? '40mm HE' : sniper ? '.338 Lapua' : '5.56mm Custom',
    rpm: Math.round(60 / r),
    pen: sniper ? 9 : 5,
    hs: expHs ?? (sniper ? 2.6 : 1.9),
    mech: gatling ? 'open' : launcher ? 'rocket' : sniper ? 'bolt' : 'closed',
    bulletKind: launcher ? 'rocket' : sniper ? 'sniper' : laser ? 'tracer' : 'rifle',
    knock: launcher ? 280 : shotgun ? 200 : 85,
    homing: /유도|호밍|추적|homing/.test(text) && !/유도\s*(?:없|빼)/.test(text) ? 5.5 : 0,
    hitSlow: frost ? 0.45 : 0,
    silenced,
    scoped,
    dual,
    alternateFire,
    gatling,
    fireMode,
    mag: tk,
    tk,
    r,
    b: pellets,
    s: /무반동|무오차|100% 명중/.test(text) ? 0 : shotgun ? 0.22 : sniper ? 0.01 : 0.045,
    f: pellets > 1 ? 0.08 : 0.12,
    p: expPierce ?? (sniper ? 5 : launcher ? 1 : 2),
    v: expSpeed ?? (sniper ? 1450 : launcher ? 620 : 980),
    l: sniper ? 1.8 : 1.25,
    w: launcher ? 7 : sniper ? 4.2 : 3.2,
    x: expBlast ?? (launcher || /폭발|유탄|고폭/.test(text) ? 95 : 0),
    d,
    c: colorHex,
    a: finalParts,
    z: 0.9,
    ml,
    ...(() => {
      const validG =
        input.projShape === 'grenade' && input.projGrenadeId && VALID_GRENADE_IDS.has(input.projGrenadeId)
          ? getLauncherGrenadeSpec(input.projGrenadeId)
          : null;
      return validG
        ? {
            bulletKind: 'grenade' as const,
            d: expDmg ?? validG.dmg,
            x: expBlast ?? validG.blast,
            knock: validG.knock,
            ...(validG.hitSlow > 0 ? { hitSlow: validG.hitSlow } : {}),
            projColor: validG.color,
            projTrail: validG.trail,
            projGrenadeId: validG.id,
            projDesc: `${validG.n} (총기용 약화 피해 ${validG.dmg})`,
          }
        : {};
    })(),
    ...(input.projShape && input.projShape !== 'auto'
      ? { projShape: input.projShape as CustomGunDef['projShape'] }
      : {}),
    ...(input.projectileDetails ? { projDesc: input.projectileDetails.slice(0, 120) } : {}),
    ...(Array.isArray(input.projTraits) && input.projTraits.length > 0
      ? { projTraits: input.projTraits.slice(0, 10) as CustomGunDef['projTraits'] }
      : {}),
    ...(input.projTraitDetails ? { projTraitDesc: input.projTraitDetails.slice(0, 120) } : {}),
    createdBy: input.targetNick || '로컬 공방',
    createdAt: Date.now(),
    prompt: `${input.gunName ? `[${input.gunName}] ` : ''}${input.details}${input.projectileDetails ? ` | 발사체: ${input.projectileDetails}` : ''}${input.projTraitDetails ? ` | 특성: ${input.projTraitDetails}` : ''}`.slice(0, 240),
  };
}

export function localAdminDesignGun(
  token: string | null,
  payload: {
    targetUserId?: string;
    gunName: string;
    details: string;
    projectileDetails?: string;
    projShape?: string;
    projTraits?: string[];
    projTraitDetails?: string;
    projGrenadeId?: string;
    attempt?: number;
  }
): { gun?: CustomGunDef; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const target = payload.targetUserId ? accounts[payload.targetUserId.trim().toLowerCase()] : undefined;
  const gun = buildLocalCustomGun({
    gunName: payload.gunName,
    details: payload.details,
    projectileDetails: payload.projectileDetails,
    projShape: payload.projShape,
    projTraits: payload.projTraits,
    projTraitDetails: payload.projTraitDetails,
    projGrenadeId: payload.projGrenadeId,
    targetNick: target?.nick || admin.nick,
    attempt: payload.attempt,
  });
  return { gun };
}

export function localGetAiDesignJobs(token: string | null): { jobs?: AiDesignJob[]; error?: string } {
  const { acc, error } = requireLocalAdmin(token);
  if (!acc || error) return { error };
  return { jobs: loadAiJobs() };
}

export function localStartAiDesignJob(
  token: string | null,
  payload: {
    targetUserId?: string;
    gunName: string;
    details: string;
    projectileDetails?: string;
    projShape?: string;
    projTraits?: string[];
    projTraitDetails?: string;
    projGrenadeId?: string;
    count?: number;
    attempt?: number;
    autoGrant?: boolean;
    autoEquip?: boolean;
  }
): { job?: AiDesignJob; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const targetId = (payload.targetUserId || admin.id).trim().toLowerCase();
  const target = accounts[targetId];
  const rawCount = typeof payload.count === 'number' && Number.isFinite(payload.count) ? Math.round(payload.count) : 1;
  const count = Math.max(1, Math.min(5, rawCount));
  const baseAttempt = payload.attempt || 1;
  const roman = ['I', 'II', 'III', 'IV', 'V'];
  const guns: CustomGunDef[] = [];
  for (let i = 0; i < count; i++) {
    const vName =
      count > 1 && payload.gunName.trim()
        ? `${payload.gunName.trim()} Mk.${roman[i] || i + 1}`
        : payload.gunName;
    guns.push(
      buildLocalCustomGun({
        gunName: vName,
        details: payload.details,
        projectileDetails: payload.projectileDetails,
        projShape: payload.projShape,
        projTraits: payload.projTraits,
        projTraitDetails: payload.projTraitDetails,
        projGrenadeId: payload.projGrenadeId,
        targetNick: target?.nick || admin.nick,
        attempt: baseAttempt + i,
      })
    );
  }
  const gun = guns[0];

  const job: AiDesignJob = {
    jobId: `job_${randomHex(6)}`,
    adminId: admin.id,
    targetUserId: targetId,
    targetNick: target?.nick || targetId,
    gunName: payload.gunName,
    details: payload.details,
    projectileDetails: payload.projectileDetails,
    projShape: payload.projShape as AiDesignJob['projShape'],
    projTraits: payload.projTraits as AiDesignJob['projTraits'],
    projTraitDetails: payload.projTraitDetails,
    projGrenadeId: payload.projGrenadeId,
    count,
    attempt: baseAttempt,
    autoGrant: Boolean(payload.autoGrant),
    autoEquip: payload.autoEquip !== false,
    status: 'completed',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    completedAt: Date.now(),
    gun,
    guns,
    granted: false,
  };

  if (job.autoGrant && target && gun) {
    const list = Array.isArray(target.save.customGuns) ? [...target.save.customGuns] : [];
    if (list.length < 20) {
      list.push(gun);
      target.save.customGuns = list;
      if (job.autoEquip) target.save.equippedCustomGunId = gun.cid;
      target.save.ts = Date.now();
      target.ts = target.save.ts;
      saveAccounts(accounts);
      job.granted = true;
      job.grantedCids = [gun.cid];
      job.grantedAt = Date.now();
    }
  }

  const jobs = [job, ...loadAiJobs()];
  saveAiJobs(jobs);
  return { job };
}

export function localGrantAiDesignJob(
  token: string | null,
  jobId: string,
  payload: { targetUserId?: string; prompt?: string; autoEquip?: boolean; gunCid?: string; grantAll?: boolean }
): { gun?: CustomGunDef; guns?: CustomGunDef[]; job?: AiDesignJob; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const jobs = loadAiJobs();
  const job = jobs.find((j) => j.jobId === jobId);
  const jobGuns = job?.guns && job.guns.length > 0 ? job.guns : job?.gun ? [job.gun] : [];
  if (!job || jobGuns.length === 0) return { error: '완료된 설계 작업을 찾을 수 없어요.' };
  const targetId = (payload.targetUserId || job.targetUserId || admin.id).trim().toLowerCase();
  const target = accounts[targetId];
  if (!target) return { error: '대상 계정을 찾을 수 없어요.' };
  const list = Array.isArray(target.save.customGuns) ? [...target.save.customGuns] : [];
  const grantedSet = new Set<string>(job.grantedCids || []);
  const toGrant = payload.grantAll
    ? jobGuns.filter((g) => !grantedSet.has(g.cid))
    : [jobGuns.find((g) => payload.gunCid && g.cid === payload.gunCid) || jobGuns[0]];
  if (toGrant.length === 0) return { error: '이미 모든 시안을 지급했어요.' };
  if (list.length >= 20) return { error: '전용 AI 총기는 최대 20정까지 보유할 수 있어요.' };

  const newlyGranted: CustomGunDef[] = [];
  for (let i = 0; i < toGrant.length; i++) {
    if (list.length >= 20) break;
    const src = toGrant[i];
    const grantedGun: CustomGunDef = { ...src, cid: `cg_${randomHex(6)}`, createdAt: Date.now() };
    list.push(grantedGun);
    grantedSet.add(src.cid);
    newlyGranted.push(grantedGun);
    if (payload.autoEquip !== false) target.save.equippedCustomGunId = grantedGun.cid;
  }
  target.save.customGuns = list;
  target.save.ts = Date.now();
  target.ts = target.save.ts;
  saveAccounts(accounts);

  job.granted = true;
  job.grantedCids = [...grantedSet];
  job.grantedAt = Date.now();
  job.updatedAt = Date.now();
  saveAiJobs(jobs);
  return { gun: newlyGranted[0], guns: newlyGranted, job };
}

export function localDeleteAiDesignJob(
  token: string | null,
  jobId: string
): { jobs?: AiDesignJob[]; error?: string } {
  const { acc, error } = requireLocalAdmin(token);
  if (!acc || error) return { error };
  const next = loadAiJobs().filter((j) => j.jobId !== jobId);
  saveAiJobs(next);
  return { jobs: next };
}

export function localAdminGrantCustomGun(
  token: string | null,
  targetIdInput: string,
  payload: { gun: CustomGunDef; prompt?: string; autoEquip?: boolean }
): { gun?: CustomGunDef; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const target = accounts[targetIdInput.trim().toLowerCase()];
  if (!target) return { error: '대상 계정을 찾을 수 없어요.' };
  const list = Array.isArray(target.save.customGuns) ? [...target.save.customGuns] : [];
  if (list.length >= 20) return { error: '전용 AI 총기는 최대 20정까지 보유할 수 있어요.' };
  const grantedGun: CustomGunDef = {
    ...payload.gun,
    cid: `cg_${randomHex(6)}`,
    createdBy: admin.id,
    createdAt: Date.now(),
    prompt: payload.prompt ?? payload.gun.prompt,
  };
  list.push(grantedGun);
  target.save.customGuns = list;
  if (payload.autoEquip !== false) target.save.equippedCustomGunId = grantedGun.cid;
  target.save.ts = Date.now();
  target.ts = target.save.ts;
  saveAccounts(accounts);
  return { gun: grantedGun };
}

export function localAdminDeleteCustomGun(
  token: string | null,
  targetIdInput: string,
  cid: string
): { ok?: boolean; error?: string } {
  const { acc: admin, accounts, error } = requireLocalAdmin(token);
  if (!admin || error) return { error };
  const target = accounts[targetIdInput.trim().toLowerCase()];
  if (!target) return { error: '대상 계정을 찾을 수 없어요.' };
  target.save.customGuns = (target.save.customGuns || []).filter((cg) => cg.cid !== cid);
  if (target.save.equippedCustomGunId === cid) {
    target.save.equippedCustomGunId = target.save.customGuns[0]?.cid || null;
  }
  target.save.ts = Date.now();
  target.ts = target.save.ts;
  saveAccounts(accounts);
  return { ok: true };
}
