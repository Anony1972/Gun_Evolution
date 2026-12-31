import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { designCustomGunsWithAi, sanitizeCustomGun, sanitizeProjParts, sanitizeProjTraits } from './aiGunDesigner.ts';
import { generateAiBotChat } from './aiChat.ts';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { AU, SK } from './src/game/data.ts';
import {
  type DailyMissionState,
  getDailyMissionsForDate,
  getForgeUpgradeCost,
  getKstDateKey,
  getRankForXp,
  isWeaponGrade,
  nextWeaponGrade,
  normalizeDailyMissionState,
  type WeaponGrade,
} from './src/game/progression.ts';
import { MELEE_WEAPONS } from './src/game/melee.ts';
import { VALID_GRENADE_IDS } from './src/game/grenades.ts';
import type { CustomGunDef, ProjectileShape, ProjectileTrail, ProjectileTrait } from './src/game/types.ts';
import { mergeWeaponSkins, sanitizeWeaponSkins } from './src/game/weaponSkins.ts';

interface AccountSave {
  acct: string | null;
  tut: number;
  nick: string;
  coins: number;
  own: { s: string[]; a: string[]; m?: string[]; g?: string[] };
  eq: { s: string; a: string; m?: string; g?: string };
  friends: string[];
  seen: number[];
  best: number;
  bestLv: number;
  maxStg: number;
  customGuns?: CustomGunDef[];
  equippedCustomGunId?: string | null;
  accountXp?: number;
  dailyMissions?: DailyMissionState;
  gunGrades?: Record<string, WeaponGrade>;
  weaponSkins?: Record<string, string>;
  ts: number;
}

type UserRole = 'admin' | 'user';

interface StoredAccount {
  id: string;
  email?: string;
  salt: string;
  hash: string;
  nick: string;
  role: UserRole;
  banned?: boolean;
  banReason?: string;
  ts: number;
  save: AccountSave;
}

interface SessionRecord {
  userId: string;
  expiresAt: number;
}

interface RoomPeer {
  peer: string;
  userId: string | null;
  ws: WebSocket;
  presence: Record<string, unknown>;
  updatedAt: number;
}

interface ConnectedClient {
  peer: string;
  userId: string | null;
  ws: WebSocket;
  connectedAt: number;
}

interface AiDesignJob {
  jobId: string;
  adminId: string;
  targetUserId: string;
  targetNick: string;
  gunName: string;
  details: string;
  projectileDetails?: string;
  projShape?: ProjectileShape;
  projTraits?: ProjectileTrait[];
  projTraitDetails?: string;
  projGrenadeId?: string;
  count?: number;
  attempt: number;
  autoGrant: boolean;
  autoEquip: boolean;
  status: 'queued' | 'running' | 'completed' | 'failed';
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  gun?: CustomGunDef;
  guns?: CustomGunDef[];
  granted?: boolean;
  grantedCids?: string[];
  grantedAt?: number;
  error?: string;
}

const AI_BOT_NAMES: Record<string, string> = {
  'ai-1': '🤖 AI 알파',
  'ai-2': '🤖 AI 브라보',
  'ai-3': '🤖 AI 찰리',
  'ai-4': '🤖 AI 델타',
  'ai-5': '🤖 AI 에코',
  'ai-6': '🤖 AI 폭스',
};

function isAiBotId(v: unknown): v is string {
  return typeof v === 'string' && /^ai-[1-6]$/.test(v);
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'accounts.json');
const SESS_PATH = path.resolve(DATA_DIR, 'sessions.json');
const AI_JOBS_PATH = path.resolve(DATA_DIR, 'ai-jobs.json');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 365 * 10;
const ADMIN_CONFIG_PATH = path.resolve(DATA_DIR, 'admin-config.json');
interface AdminConfig {
  adminId: string;
  adminEmail: string;
}
let adminConfig: AdminConfig = { adminId: 'applepie_com', adminEmail: '2418a16@sc.gyo6.net' };

function loadAdminConfig(): void {
  try {
    if (fs.existsSync(ADMIN_CONFIG_PATH)) {
      const raw = fs.readFileSync(ADMIN_CONFIG_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.adminId === 'string') {
        adminConfig.adminId = parsed.adminId.trim().toLowerCase();
      }
      if (parsed && typeof parsed.adminEmail === 'string') {
        adminConfig.adminEmail = parsed.adminEmail.trim().toLowerCase();
      }
    }
  } catch {
    // ignore
  }
}
function saveAdminConfig(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ADMIN_CONFIG_PATH, JSON.stringify(adminConfig, null, 2), 'utf8');
  } catch {
    // ignore
  }
}
loadAdminConfig();

const ADMIN_ONLY_ID = 'applepie_com';

function loadFirebaseWebApiKey(): string {
  const fromEnv = (process.env.FIREBASE_WEB_API_KEY || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: unknown };
      if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        return parsed.apiKey.trim();
      }
    }
  } catch {
    // ignore
  }
  return '';
}
const FIREBASE_WEB_API_KEY = loadFirebaseWebApiKey();

function isValidAccountId(id: string): boolean {
  return /^[a-z0-9_]{3,16}$/.test(id) || /^google:[a-z0-9_-]{3,64}$/.test(id);
}

if (
  !STORE_PATH.startsWith(DATA_DIR + path.sep) ||
  !SESS_PATH.startsWith(DATA_DIR + path.sep) ||
  !AI_JOBS_PATH.startsWith(DATA_DIR + path.sep)
) {
  throw new Error('Invalid store path');
}

const accounts = new Map<string, StoredAccount>();
const sessions = new Map<string, SessionRecord>();
const rooms = new Map<string, Map<string, RoomPeer>>();
const connectedClients = new Map<string, ConnectedClient>();
let aiJobs: AiDesignJob[] = [];
let aiWorkerActive = false;

function getEffectiveRole(acc: StoredAccount): UserRole {
  const id = acc.id.toLowerCase();
  const email = (acc.email || '').toLowerCase();
  if (id === adminConfig.adminId || id === ADMIN_ONLY_ID || (adminConfig.adminEmail && email === adminConfig.adminEmail)) {
    return 'admin';
  }
  return acc.role || 'user';
}

function loadAccounts(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, Partial<StoredAccount>>;
      for (const [id, acc] of Object.entries(parsed)) {
        if (acc && typeof acc.id === 'string' && typeof acc.hash === 'string' && typeof acc.salt === 'string' && acc.save) {
          const loadedAcc: StoredAccount = {
            id: acc.id,
            email: typeof acc.email === 'string' && acc.email.trim() ? acc.email.trim().toLowerCase() : undefined,
            salt: acc.salt,
            hash: acc.hash,
            nick: typeof acc.nick === 'string' ? acc.nick : acc.id,
            role: acc.id === ADMIN_ONLY_ID ? 'admin' : 'user',
            banned: Boolean(acc.banned),
            banReason: typeof acc.banReason === 'string' ? acc.banReason : undefined,
            ts: typeof acc.ts === 'number' ? acc.ts : Date.now(),
            save: acc.save,
          };
          loadedAcc.role = getEffectiveRole(loadedAcc);
          accounts.set(id, loadedAcc);
        }
      }
    }
  } catch (err) {
    console.error('Failed to load accounts store:', err);
  }
}

function loadSessions(): void {
  try {
    if (fs.existsSync(SESS_PATH)) {
      const raw = fs.readFileSync(SESS_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, SessionRecord>;
      const now = Date.now();
      for (const [token, rec] of Object.entries(parsed)) {
        if (rec && typeof rec.userId === 'string' && typeof rec.expiresAt === 'number' && rec.expiresAt > now) {
          sessions.set(token, rec);
        }
      }
    }
  } catch (err) {
    console.error('Failed to load sessions store:', err);
  }
}

function persistSessions(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const now = Date.now();
    const obj: Record<string, SessionRecord> = {};
    for (const [k, v] of sessions.entries()) {
      if (v.expiresAt > now) obj[k] = v;
    }
    const tmpPath = path.resolve(DATA_DIR, 'sessions.tmp.json');
    fs.writeFileSync(tmpPath, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmpPath, SESS_PATH);
  } catch (err) {
    console.error('Failed to persist sessions store:', err);
  }
}

let writePending = false;
let writeInFlight = false;
function persistAccounts(): void {
  if (writeInFlight) {
    writePending = true;
    return;
  }
  writeInFlight = true;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const obj: Record<string, StoredAccount> = {};
    for (const [k, v] of accounts.entries()) {
      obj[k] = v;
    }
    const tmpPath = path.resolve(DATA_DIR, 'accounts.tmp.json');
    fs.writeFileSync(tmpPath, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist accounts store:', err);
  } finally {
    writeInFlight = false;
    if (writePending) {
      writePending = false;
      persistAccounts();
    }
  }
}

function loadAiJobs(): void {
  try {
    if (!fs.existsSync(AI_JOBS_PATH)) return;
    const raw = fs.readFileSync(AI_JOBS_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    const loaded: AiDesignJob[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const j = item as Partial<AiDesignJob>;
      if (typeof j.jobId !== 'string' || typeof j.adminId !== 'string') continue;
      const status =
        j.status === 'queued' || j.status === 'running' || j.status === 'completed' || j.status === 'failed'
          ? j.status === 'running'
            ? 'queued'
            : j.status
          : 'failed';
      const sanitizedGun = j.gun ? sanitizeCustomGun(j.gun) || undefined : undefined;
      const sanitizedGuns = Array.isArray(j.guns)
        ? j.guns.map((g) => sanitizeCustomGun(g)).filter((g): g is CustomGunDef => Boolean(g))
        : sanitizedGun
        ? [sanitizedGun]
        : [];
      const primaryGun = sanitizedGuns[0] || sanitizedGun;
      const validProjTraits = sanitizeProjTraits(j.projTraits);
      const grantedCids = Array.isArray(j.grantedCids)
        ? j.grantedCids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : undefined;
      loaded.push({
        jobId: j.jobId,
        adminId: j.adminId,
        targetUserId: typeof j.targetUserId === 'string' ? j.targetUserId : '',
        targetNick: typeof j.targetNick === 'string' ? j.targetNick : '',
        gunName: typeof j.gunName === 'string' ? j.gunName : '',
        details: typeof j.details === 'string' ? j.details : '',
        projectileDetails: typeof j.projectileDetails === 'string' ? j.projectileDetails : undefined,
        projShape: typeof j.projShape === 'string' ? (j.projShape as ProjectileShape) : undefined,
        projTraits: validProjTraits.length > 0 ? validProjTraits : undefined,
        projTraitDetails: typeof j.projTraitDetails === 'string' ? j.projTraitDetails : undefined,
        projGrenadeId: typeof j.projGrenadeId === 'string' && VALID_GRENADE_IDS.has(j.projGrenadeId) ? j.projGrenadeId : undefined,
        count: typeof j.count === 'number' && Number.isFinite(j.count) ? Math.max(1, Math.min(5, Math.round(j.count))) : undefined,
        attempt: typeof j.attempt === 'number' && Number.isFinite(j.attempt) ? j.attempt : 1,
        autoGrant: Boolean(j.autoGrant),
        autoEquip: j.autoEquip !== false,
        status: status === 'completed' && !primaryGun ? 'failed' : status,
        createdAt: typeof j.createdAt === 'number' ? j.createdAt : Date.now(),
        updatedAt: typeof j.updatedAt === 'number' ? j.updatedAt : Date.now(),
        completedAt: typeof j.completedAt === 'number' ? j.completedAt : undefined,
        gun: primaryGun,
        guns: sanitizedGuns.length > 0 ? sanitizedGuns : undefined,
        granted: Boolean(j.granted),
        grantedCids: grantedCids && grantedCids.length > 0 ? grantedCids : undefined,
        grantedAt: typeof j.grantedAt === 'number' ? j.grantedAt : undefined,
        error: typeof j.error === 'string' ? j.error : undefined,
      });
      if (loaded.length >= 40) break;
    }
    aiJobs = loaded;
  } catch (err) {
    console.error('Failed to load AI jobs store:', err);
  }
}

let aiJobsWritePending = false;
let aiJobsWriteInFlight = false;
function persistAiJobs(): void {
  if (aiJobsWriteInFlight) {
    aiJobsWritePending = true;
    return;
  }
  aiJobsWriteInFlight = true;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const trimmed = aiJobs.slice(0, 40);
    aiJobs = trimmed;
    const tmpPath = path.resolve(DATA_DIR, 'ai-jobs.tmp.json');
    fs.writeFileSync(tmpPath, JSON.stringify(trimmed), 'utf8');
    fs.renameSync(tmpPath, AI_JOBS_PATH);
  } catch (err) {
    console.error('Failed to persist AI jobs store:', err);
  } finally {
    aiJobsWriteInFlight = false;
    if (aiJobsWritePending) {
      aiJobsWritePending = false;
      persistAiJobs();
    }
  }
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function verifyPassword(password: string, saltHex: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, saltHex), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId, expiresAt: Date.now() + SESSION_TTL_MS });
  persistSessions();
  return token;
}

function revokeUserSessions(userId: string): void {
  let changed = false;
  for (const [tok, sess] of sessions.entries()) {
    if (sess.userId === userId) {
      sessions.delete(tok);
      changed = true;
    }
  }
  if (changed) persistSessions();
}

function getSessionUser(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const sess = sessions.get(token);
  if (!sess) return null;
  const now = Date.now();
  if (sess.expiresAt < now) {
    sessions.delete(token);
    persistSessions();
    return null;
  }
  // Sliding expiration so active logins stay permanent unless user explicitly logs out
  if (sess.expiresAt - now < SESSION_TTL_MS - 1000 * 60 * 60 * 24) {
    sess.expiresAt = now + SESSION_TTL_MS;
    persistSessions();
  }
  return sess.userId;
}

function requireAdmin(req: express.Request, res: express.Response): StoredAccount | null {
  const userId = getSessionUser(req);
  if (!userId) {
    res.status(401).json({ error: '로그인이 필요해요.' });
    return null;
  }
  const acc = accounts.get(userId);
  if (!acc || acc.banned) {
    res.status(403).json({ error: '접근 권한이 없어요.' });
    return null;
  }
  if (getEffectiveRole(acc) !== 'admin') {
    res.status(403).json({ error: '관리자 권한이 필요해요.' });
    return null;
  }
  return acc;
}

const VALID_MELEE_IDS = MELEE_WEAPONS.map((m) => m.id);
const VALID_MELEE_SET = new Set(VALID_MELEE_IDS);
const ALL_SKIN_IDS = SK.map((s) => s.id);
const ALL_AURA_IDS = AU.map((a) => a.id);

const VALID_STD_GRADE_KEY = /^g:(?:[1-9]|[1-9]\d|1[0-2]\d|13[0-2])$/;

function sanitizeGunGrades(raw: unknown, ownedCustomGuns: CustomGunDef[]): Record<string, WeaponGrade> {
  const out: Record<string, WeaponGrade> = {};
  if (!raw || typeof raw !== 'object') return out;
  const ownedCids = new Set(ownedCustomGuns.map((c) => c.cid));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isWeaponGrade(v)) continue;
    if (VALID_STD_GRADE_KEY.test(k) || ownedCids.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeSave(
  raw: unknown,
  acctId: string,
  fallbackNick: string,
  preservedCustomGuns: CustomGunDef[] = [],
  existingAccountSave?: AccountSave
): AccountSave {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<AccountSave>;
  const ownRaw = d.own && typeof d.own === 'object' ? d.own : { s: ['base'], a: ['none'], m: ['m9'] };
  const sList = Array.isArray(ownRaw.s) ? ownRaw.s.filter((x): x is string => typeof x === 'string').slice(0, 32) : ['base'];
  const aList = Array.isArray(ownRaw.a) ? ownRaw.a.filter((x): x is string => typeof x === 'string').slice(0, 32) : ['none'];
  const mList = Array.isArray(ownRaw.m)
    ? ownRaw.m.filter((x): x is string => typeof x === 'string' && VALID_MELEE_SET.has(x)).slice(0, 16)
    : ['m9'];
  const gList = Array.isArray(ownRaw.g)
    ? ownRaw.g.filter((x): x is string => typeof x === 'string' && VALID_GRENADE_IDS.has(x)).slice(0, 16)
    : ['rgn'];
  if (!sList.includes('base')) sList.unshift('base');
  if (!aList.includes('none')) aList.unshift('none');
  if (!mList.includes('m9')) mList.unshift('m9');
  if (!gList.includes('rgn')) gList.unshift('rgn');

  const eqRaw = d.eq && typeof d.eq === 'object' ? d.eq : { s: 'base', a: 'none', m: 'm9', g: 'rgn' };
  const eqS = typeof eqRaw.s === 'string' && sList.includes(eqRaw.s) ? eqRaw.s : 'base';
  const eqA = typeof eqRaw.a === 'string' && aList.includes(eqRaw.a) ? eqRaw.a : 'none';
  const eqM = typeof eqRaw.m === 'string' && mList.includes(eqRaw.m) ? eqRaw.m : 'm9';
  const eqG = typeof eqRaw.g === 'string' && gList.includes(eqRaw.g) ? eqRaw.g : 'rgn';

  const seenSet = new Set<number>([0]);
  if (Array.isArray(d.seen)) {
    for (const v of d.seen) {
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 132) {
        seenSet.add(v);
      }
    }
  }

  const friends = Array.isArray(d.friends)
    ? d.friends.filter((f): f is string => typeof f === 'string' && /^[a-z0-9_]{3,16}$/.test(f) && f !== acctId).slice(0, 100)
    : [];

  const cleanCustomGuns = preservedCustomGuns
    .map((cg) => sanitizeCustomGun(cg))
    .filter((cg): cg is CustomGunDef => Boolean(cg))
    .slice(0, 20);
  let eqCgId =
    typeof d.equippedCustomGunId === 'string' && cleanCustomGuns.some((cg) => cg.cid === d.equippedCustomGunId)
      ? d.equippedCustomGunId
      : null;
  // Prevent a delayed client save from wiping a freshly granted admin gun before admin_sync applies
  if (
    !eqCgId &&
    existingAccountSave?.equippedCustomGunId &&
    cleanCustomGuns.some((cg) => cg.cid === existingAccountSave.equippedCustomGunId) &&
    typeof d.ts === 'number' &&
    d.ts < (existingAccountSave.ts || 0)
  ) {
    eqCgId = existingAccountSave.equippedCustomGunId;
  }

  const clientXp =
    typeof d.accountXp === 'number' && Number.isFinite(d.accountXp) ? Math.max(0, Math.floor(d.accountXp)) : 0;
  const existingXp =
    existingAccountSave && typeof existingAccountSave.accountXp === 'number' && Number.isFinite(existingAccountSave.accountXp)
      ? Math.max(0, Math.floor(existingAccountSave.accountXp))
      : 0;
  const safeAccountXp = existingAccountSave
    ? Math.max(existingXp, Math.min(existingXp + 600, clientXp))
    : Math.min(20000, clientXp);

  const today = getKstDateKey();
  const defs = getDailyMissionsForDate(today);
  const incomingMissions = normalizeDailyMissionState(d.dailyMissions);
  const existingMissions = existingAccountSave ? normalizeDailyMissionState(existingAccountSave.dailyMissions) : null;
  let safeMissions: DailyMissionState;
  if (existingMissions && existingMissions.dateKey === today) {
    const mergedProgress: Record<string, number> = {};
    for (const def of defs) {
      const sVal = existingMissions.progress[def.id] || 0;
      const cVal = incomingMissions.progress[def.id] || 0;
      const clamped = Math.max(sVal, Math.min(def.target * 2, cVal));
      if (clamped > 0) mergedProgress[def.id] = clamped;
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

  // Forge upgrades are server-authoritative for existing accounts; seed only on brand-new/recovery signup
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
    nick: typeof d.nick === 'string' ? d.nick.trim().slice(0, 20) : fallbackNick,
    coins: typeof d.coins === 'number' && Number.isFinite(d.coins) ? Math.max(0, Math.floor(d.coins)) : 0,
    own: { s: [...new Set(sList)], a: [...new Set(aList)], m: [...new Set(mList)], g: [...new Set(gList)] },
    eq: { s: eqS, a: eqA, m: eqM, g: eqG },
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

function broadcastRoom(roomName: string): void {
  const room = rooms.get(roomName);
  if (!room) return;
  const now = Date.now();
  const list = [...room.values()].map((p) => ({
    peer: p.peer,
    by: p.userId,
    presence: p.presence,
    updatedAt: p.updatedAt,
  }));
  const payload = JSON.stringify({ type: 'peers', room: roomName, peers: list, ts: now });
  for (const p of room.values()) {
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

function sendToUserSockets(userId: string, payloadObj: Record<string, unknown>): number {
  const payload = JSON.stringify(payloadObj);
  let count = 0;
  for (const client of connectedClients.values()) {
    if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
      count++;
    }
  }
  return count;
}

function sendToAllAdmins(payloadObj: Record<string, unknown>): void {
  const payload = JSON.stringify(payloadObj);
  for (const client of connectedClients.values()) {
    if (!client.userId || client.ws.readyState !== WebSocket.OPEN) continue;
    const acc = accounts.get(client.userId);
    if (acc && !acc.banned && getEffectiveRole(acc) === 'admin') {
      client.ws.send(payload);
    }
  }
}

function grantCustomGunToAccount(
  targetId: string,
  rawGun: unknown,
  opts: { adminId: string; adminNick: string; prompt?: string; autoEquip?: boolean }
): { gun?: CustomGunDef; customGuns?: CustomGunDef[]; error?: string; status?: number } {
  const acc = accounts.get(targetId);
  if (!acc) {
    return { error: '대상 플레이어 계정을 찾을 수 없어요.', status: 404 };
  }
  const freshCid = `cg_${crypto.randomBytes(6).toString('hex')}`;
  const gun = sanitizeCustomGun(rawGun, {
    cid: freshCid,
    createdBy: opts.adminId,
    createdAt: Date.now(),
    prompt: opts.prompt,
  });
  if (!gun) {
    return { error: '유효한 총기 설계 데이터가 아니에요.', status: 400 };
  }
  const list = Array.isArray(acc.save.customGuns) ? [...acc.save.customGuns] : [];
  if (list.length >= 20) {
    return { error: '한 플레이어는 전용 AI 총기를 최대 20정까지 보유할 수 있어요.', status: 400 };
  }
  list.push(gun);
  acc.save.customGuns = list;
  if (opts.autoEquip !== false) {
    acc.save.equippedCustomGunId = gun.cid;
  }
  acc.save.ts = Date.now();
  acc.ts = acc.save.ts;
  persistAccounts();

  sendToUserSockets(targetId, {
    type: 'admin_sync',
    save: acc.save,
    message: `🎁 관리자(${opts.adminNick})가 전용 AI 총기 "${gun.n}"을(를) 지급했어요!`,
  });

  return { gun, customGuns: acc.save.customGuns };
}

async function pumpAiDesignQueue(): Promise<void> {
  if (aiWorkerActive) return;
  aiWorkerActive = true;
  try {
    while (true) {
      const nextJob = [...aiJobs].reverse().find((j) => j.status === 'queued' || j.status === 'running');
      if (!nextJob) break;

      nextJob.status = 'running';
      nextJob.updatedAt = Date.now();
      persistAiJobs();
      sendToAllAdmins({ type: 'admin_ai_job', job: nextJob });

      try {
        const guns = await designCustomGunsWithAi({
          gunName: nextJob.gunName,
          details: nextJob.details || nextJob.gunName,
          projectileDetails: nextJob.projectileDetails,
          projShape: nextJob.projShape,
          projTraits: nextJob.projTraits,
          projTraitDetails: nextJob.projTraitDetails,
          projGrenadeId: nextJob.projGrenadeId,
          targetNick: nextJob.targetNick || nextJob.targetUserId || undefined,
          attempt: nextJob.attempt,
          count: nextJob.count,
        });
        const primaryGun = guns[0];
        nextJob.status = 'completed';
        nextJob.gun = primaryGun;
        nextJob.guns = guns;
        nextJob.completedAt = Date.now();
        nextJob.updatedAt = Date.now();
        nextJob.error = undefined;

        if (nextJob.autoGrant && nextJob.targetUserId && primaryGun) {
          const adminAcc = accounts.get(nextJob.adminId);
          const promptText = `${nextJob.gunName ? `[${nextJob.gunName}] ` : ''}${nextJob.details}`.slice(0, 240);
          const grantRes = grantCustomGunToAccount(nextJob.targetUserId, primaryGun, {
            adminId: nextJob.adminId,
            adminNick: adminAcc?.nick || nextJob.adminId,
            prompt: promptText,
            autoEquip: nextJob.autoEquip,
          });
          if (grantRes.gun) {
            nextJob.granted = true;
            nextJob.grantedAt = Date.now();
            nextJob.grantedCids = [primaryGun.cid];
          } else if (grantRes.error) {
            nextJob.error = `설계 완료 (자동 지급 실패: ${grantRes.error})`;
          }
        }
      } catch (err) {
        nextJob.status = 'failed';
        nextJob.updatedAt = Date.now();
        nextJob.error = err instanceof Error ? err.message : 'AI 총기 설계 중 오류가 발생했어요.';
      }

      persistAiJobs();
      sendToAllAdmins({ type: 'admin_ai_job', job: nextJob });
    }
  } finally {
    aiWorkerActive = false;
  }
}

function kickUserSockets(userId: string, reason: string): number {
  const payload = JSON.stringify({ type: 'admin_kicked', reason });
  let count = 0;
  for (const client of connectedClients.values()) {
    if (client.userId === userId) {
      count++;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(payload);
      }
      setTimeout(() => {
        try {
          client.ws.close(4001, 'kicked');
        } catch {
          // ignore
        }
      }, 60);
    }
  }
  return count;
}

async function startServer(): Promise<void> {
  loadAccounts();
  loadSessions();
  loadAiJobs();
  void pumpAiDesignQueue();

  const app = express();
  app.use((req, res, next) => {
    const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const isHttpOrigin = /^https?:\/\/[a-zA-Z0-9._:-]+$/.test(rawOrigin);
    const isPublicMultiplayerRoute =
      req.path === '/api/health' ||
      req.path.startsWith('/api/rooms/') ||
      req.path === '/api/ai/bot-chat' ||
      req.path === '/api/export-html' ||
      req.path === '/GunEvolution.html';

    if (isHttpOrigin) {
      res.setHeader('Access-Control-Allow-Origin', rawOrigin);
    } else if (rawOrigin === 'null') {
      res.setHeader('Access-Control-Allow-Origin', isPublicMultiplayerRoute ? '*' : 'null');
    } else if (isPublicMultiplayerRoute) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  let singleHtmlPromise: Promise<string> | null = null;
  const getLatestSrcMtime = (dir: string): number => {
    let latest = 0;
    if (!fs.existsSync(dir)) return latest;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        latest = Math.max(latest, getLatestSrcMtime(full));
      } else {
        latest = Math.max(latest, fs.statSync(full).mtimeMs);
      }
    }
    return latest;
  };

  const ensureSingleHtml = async (): Promise<string> => {
    const outPath = path.resolve(process.cwd(), 'dist-single/GunEvolution.html');
    if (fs.existsSync(outPath)) {
      if (process.env.NODE_ENV === 'production') return outPath;
      const outMtime = fs.statSync(outPath).mtimeMs;
      const srcMtime = getLatestSrcMtime(path.resolve(process.cwd(), 'src'));
      if (outMtime >= srcMtime) return outPath;
    }
    if (!singleHtmlPromise) {
      singleHtmlPromise = (async () => {
        const [{ build: viteBuild }, { buildSingleHtml }] = await Promise.all([
          import('vite'),
          import('./scripts/build-single-html.mjs'),
        ]);
        await viteBuild({ logLevel: 'silent' });
        return await buildSingleHtml(process.cwd());
      })().finally(() => {
        singleHtmlPromise = null;
      });
    }
    return singleHtmlPromise;
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ws: true });
  });

  const parseWeatherEnv = (v: unknown): 'clear' | 'rain' | 'evening' | 'night' | 'fog' | undefined =>
    v === 'clear' || v === 'rain' || v === 'evening' || v === 'night' || v === 'fog' ? v : undefined;

  const summarizeRoomsByPrefix = (prefix: 'p-' | 'g-') => {
    const list: Array<{
      room: string;
      code: string;
      count: number;
      hostNick: string;
      stg: number;
      playing: boolean;
      tm?: 'ffa' | 'team';
      tA?: number;
      tB?: number;
      env?: 'clear' | 'rain' | 'evening' | 'night' | 'fog';
    }> = [];
    for (const [roomName, roomMap] of rooms.entries()) {
      if (!roomName.startsWith(prefix) || roomMap.size === 0) continue;
      let hostNick = '플레이어';
      let stg = 1;
      let playing = false;
      let tm: 'ffa' | 'team' | undefined;
      let tA: number | undefined;
      let tB: number | undefined;
      let env: 'clear' | 'rain' | 'evening' | 'night' | 'fog' | undefined;
      for (const p of roomMap.values()) {
        const pr = p.presence || {};
        if (pr.h) {
          hostNick = typeof pr.nk === 'string' && pr.nk ? pr.nk : p.userId || '방장';
          if (typeof pr.stg === 'number' && Number.isFinite(pr.stg)) {
            stg = Math.max(1, Math.min(15, Math.floor(pr.stg)));
          }
          if (pr.tm === 'team' || pr.tm === 'ffa') tm = pr.tm;
          if (typeof pr.tA === 'number' && Number.isFinite(pr.tA)) tA = Math.max(1, Math.min(10, Math.floor(pr.tA)));
          if (typeof pr.tB === 'number' && Number.isFinite(pr.tB)) tB = Math.max(1, Math.min(10, Math.floor(pr.tB)));
          env = parseWeatherEnv(pr.env) ?? env;
        }
        if (pr.st === 'play') playing = true;
      }
      if (hostNick === '플레이어') {
        const first = roomMap.values().next().value as RoomPeer | undefined;
        if (first && typeof first.presence?.nk === 'string' && first.presence.nk) {
          hostNick = first.presence.nk;
        }
      }
      list.push({
        room: roomName,
        code: roomName.slice(2),
        count: roomMap.size,
        hostNick,
        stg,
        playing,
        ...(tm ? { tm } : {}),
        ...(tA !== undefined ? { tA } : {}),
        ...(tB !== undefined ? { tB } : {}),
        ...(env ? { env } : {}),
      });
    }
    return list;
  };

  app.get('/api/rooms/pvp', (_req, res) => {
    res.json({ rooms: summarizeRoomsByPrefix('p-') });
  });

  app.get('/api/rooms/coop', (_req, res) => {
    res.json({ rooms: summarizeRoomsByPrefix('g-') });
  });

  app.get('/api/rooms/lookup/:code', (req, res) => {
    const raw = (req.params.code || '').trim().toLowerCase().replace(/^(?:p|g)-/i, '').replace(/[^a-z0-9]/g, '');
    if (!raw) {
      res.status(400).json({ exists: false, error: '방 코드를 입력해 주세요.' });
      return;
    }
    const prefer = req.query.mode === 'pvp' ? 'pvp' : 'coop';
    const order: Array<'pvp' | 'coop'> = prefer === 'pvp' ? ['pvp', 'coop'] : ['coop', 'pvp'];
    for (const mode of order) {
      const roomName = `${mode === 'pvp' ? 'p-' : 'g-'}${raw}`;
      const roomMap = rooms.get(roomName);
      if (!roomMap || roomMap.size === 0) continue;
      let stg = 1;
      let playing = false;
      let env: 'clear' | 'rain' | 'evening' | 'night' | 'fog' | undefined;
      for (const p of roomMap.values()) {
        const pr = p.presence || {};
        if (pr.h && typeof pr.stg === 'number' && Number.isFinite(pr.stg)) {
          stg = Math.max(1, Math.min(15, Math.floor(pr.stg)));
        }
        if (pr.h) env = parseWeatherEnv(pr.env) ?? env;
        if (pr.st === 'play') playing = true;
      }
      res.json({
        exists: true,
        mode,
        code: raw,
        room: roomName,
        count: roomMap.size,
        stg,
        playing,
        ...(env ? { env } : {}),
      });
      return;
    }
    res.status(404).json({ exists: false, error: '해당 코드의 방을 찾을 수 없어요. 코드를 다시 확인해 주세요.' });
  });

  app.get(['/api/export-html', '/GunEvolution.html'], async (req, res) => {
    try {
      const outPath = await ensureSingleHtml();
      let html = fs.readFileSync(outPath, 'utf8');

      const forwardedProto =
        typeof req.headers['x-forwarded-proto'] === 'string'
          ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
          : '';
      const proto =
        forwardedProto === 'https' || forwardedProto === 'http'
          ? forwardedProto
          : req.protocol === 'https'
          ? 'https'
          : 'http';
      const forwardedHost =
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host'].split(',')[0].trim()
          : '';
      const reqHost = forwardedHost || (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
      const validHost = /^[a-zA-Z0-9._:-]+$/.test(reqHost) ? reqHost : '';
      const isLocalBind = /^(?:0\.0\.0\.0|127\.0\.0\.1|localhost)(?::\d+)?$/i.test(validHost);

      let envAppUrl = '';
      const rawAppUrl = typeof process.env.APP_URL === 'string' ? process.env.APP_URL.trim().replace(/\/+$/, '') : '';
      if (rawAppUrl && rawAppUrl !== 'MY_APP_URL') {
        try {
          const parsedUrl = new URL(rawAppUrl);
          if (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') {
            envAppUrl = parsedUrl.toString().replace(/\/+$/, '');
          }
        } catch {
          // ignore invalid APP_URL
        }
      }

      const publicOrigin = validHost && (!isLocalBind || !envAppUrl) ? `${proto}://${validHost}` : envAppUrl;
      if (publicOrigin) {
        const safeJson = JSON.stringify(publicOrigin).replace(/</g, '\\u003c');
        html = html.replace(
          '</head>',
          `  <script>window.__GUN_EVO_DEFAULT_API__=${safeJson};</script>\n  </head>`
        );
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="GunEvolution.html"');
      res.send(html);
    } catch (err) {
      console.error('Failed to build single HTML:', err);
      res.status(500).json({ error: '단일 HTML 파일 생성에 실패했어요.' });
    }
  });

  app.post('/api/auth/signup', (req, res) => {
    const rawId = typeof req.body?.id === 'string' ? req.body.id.trim().toLowerCase() : '';
    const pw = typeof req.body?.pw === 'string' ? req.body.pw : '';
    const nickRaw = typeof req.body?.nick === 'string' ? req.body.nick.trim().slice(0, 20) : '';

    if (!/^[a-z0-9_]{3,16}$/.test(rawId)) {
      res.status(400).json({ error: '아이디는 영문 소문자·숫자·_ 로 3~16자여야 해요.' });
      return;
    }
    if (pw.length < 6 || pw.length > 128) {
      res.status(400).json({ error: '비밀번호는 6~128자여야 해요.' });
      return;
    }
    if (accounts.has(rawId)) {
      res.status(409).json({ error: '이미 있는 아이디예요.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(pw, salt);
    const nick = nickRaw || rawId;
    const rawCustomGuns = Array.isArray(req.body?.save?.customGuns)
      ? (req.body.save.customGuns as unknown[])
          .map((cg) => sanitizeCustomGun(cg))
          .filter((cg): cg is CustomGunDef => Boolean(cg))
          .slice(0, 20)
      : [];
    const save = sanitizeSave(req.body?.save, rawId, nick, rawCustomGuns);
    const grantAdmin = rawId === ADMIN_ONLY_ID;

    const acc: StoredAccount = {
      id: rawId,
      salt,
      hash,
      nick,
      role: grantAdmin ? 'admin' : 'user',
      ts: Date.now(),
      save,
    };
    accounts.set(rawId, acc);
    persistAccounts();

    const token = createSession(rawId);
    res.status(201).json({
      token,
      id: rawId,
      nick: acc.nick,
      role: getEffectiveRole(acc),
      canClaimAdmin: false,
      save: acc.save,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const rawId = typeof req.body?.id === 'string' ? req.body.id.trim().toLowerCase() : '';
    const pw = typeof req.body?.pw === 'string' ? req.body.pw : '';
    if (!rawId || !pw) {
      res.status(400).json({ error: '아이디와 비밀번호를 입력해 주세요.' });
      return;
    }
    const acc = accounts.get(rawId);
    if (!acc || !verifyPassword(pw, acc.salt, acc.hash)) {
      res.status(401).json({ error: '아이디 또는 비밀번호가 맞지 않아요.' });
      return;
    }
    if (acc.banned) {
      res.status(403).json({
        error: acc.banReason ? `차단된 계정이에요 (${acc.banReason})` : '관리자에 의해 차단된 계정이에요.',
      });
      return;
    }
    const effectiveRole = getEffectiveRole(acc);
    if (acc.role !== effectiveRole) {
      acc.role = effectiveRole;
      persistAccounts();
    }
    const token = createSession(rawId);
    res.json({
      token,
      id: acc.id,
      nick: acc.nick,
      role: effectiveRole,
      canClaimAdmin: false,
      save: acc.save,
    });
  });

  app.post('/api/auth/google', async (req, res) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || idToken.length > 8192) {
      res.status(400).json({ error: '유효한 Google 인증 토큰이 필요해요.' });
      return;
    }
    if (!FIREBASE_WEB_API_KEY) {
      res.status(503).json({ error: 'Firebase 인증 설정을 찾을 수 없어요.' });
      return;
    }

    let uid = '';
    let verifiedEmail = '';
    let emailVerified = false;
    let displayName = '';
    try {
      const verifyRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!verifyRes.ok) {
        res.status(401).json({ error: 'Google 로그인 토큰 검증에 실패했어요. 다시 로그인해 주세요.' });
        return;
      }
      const verifyJson = (await verifyRes.json()) as {
        users?: Array<{
          localId?: unknown;
          email?: unknown;
          emailVerified?: unknown;
          displayName?: unknown;
        }>;
      };
      const first = Array.isArray(verifyJson?.users) ? verifyJson.users[0] : undefined;
      if (!first || typeof first.localId !== 'string' || !first.localId.trim()) {
        res.status(401).json({ error: '유효하지 않은 Google 계정 정보예요.' });
        return;
      }
      uid = first.localId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 48);
      if (uid.length < 3) {
        res.status(401).json({ error: '유효하지 않은 Google 사용자 식별자예요.' });
        return;
      }
      emailVerified = Boolean(first.emailVerified);
      if (typeof first.email === 'string' && first.email.trim()) {
        verifiedEmail = first.email.trim().toLowerCase();
      }
      if (typeof first.displayName === 'string' && first.displayName.trim()) {
        displayName = first.displayName.trim().slice(0, 20);
      }
    } catch {
      res.status(502).json({ error: 'Google 인증 서버와 통신하지 못했어요. 잠시 후 다시 시도해 주세요.' });
      return;
    }

    const googleId = `google:${uid}`;
    const isIdPwFirebase = Boolean(verifiedEmail && /^[a-z0-9_]{3,16}@gunevo\.game$/.test(verifiedEmail));
    const trustedEmail = !isIdPwFirebase && emailVerified && verifiedEmail ? verifiedEmail : undefined;
    const requestedLinked = typeof req.body?.linkedAcctId === 'string' ? req.body.linkedAcctId.trim().toLowerCase() : '';
    let acc = accounts.get(googleId);
    if (!isIdPwFirebase && !acc && requestedLinked && isValidAccountId(requestedLinked)) {
      const candidate = accounts.get(requestedLinked);
      if (candidate && trustedEmail && candidate.email && candidate.email.toLowerCase() === trustedEmail) {
        acc = candidate;
      }
    }

    const nickRaw = typeof req.body?.nick === 'string' ? req.body.nick.trim().slice(0, 20) : '';
    if (acc) {
      if (acc.banned) {
        res.status(403).json({
          error: acc.banReason ? `차단된 계정이에요 (${acc.banReason})` : '관리자에 의해 차단된 계정이에요.',
        });
        return;
      }
      if (trustedEmail && acc.email !== trustedEmail) {
        acc.email = trustedEmail;
      }
      if (nickRaw && (!acc.nick || acc.nick === acc.id || acc.nick === '플레이어')) {
        acc.nick = nickRaw;
        acc.save.nick = nickRaw;
      }
    } else {
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPassword(crypto.randomBytes(32).toString('hex'), salt);
      const nick = nickRaw || displayName || '플레이어';
      const rawCustomGuns = Array.isArray(req.body?.save?.customGuns)
        ? (req.body.save.customGuns as unknown[])
            .map((cg) => sanitizeCustomGun(cg))
            .filter((cg): cg is CustomGunDef => Boolean(cg))
            .slice(0, 20)
        : [];
      const save = sanitizeSave(req.body?.save, googleId, nick, rawCustomGuns);
      acc = {
        id: googleId,
        email: trustedEmail,
        salt,
        hash,
        nick,
        role: 'user',
        ts: Date.now(),
        save,
      };
      accounts.set(googleId, acc);
    }

    const effectiveRole: UserRole = isIdPwFirebase
      ? acc.role === 'admin'
        ? 'admin'
        : 'user'
      : getEffectiveRole(acc);
    acc.role = effectiveRole;
    persistAccounts();

    const token = createSession(acc.id);
    res.json({
      token,
      id: acc.id,
      nick: acc.nick,
      email: acc.email,
      role: effectiveRole,
      canClaimAdmin: false,
      save: acc.save,
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const userId = getSessionUser(req);
    if (!userId) {
      res.status(401).json({ error: '인증이 필요해요.' });
      return;
    }
    const acc = accounts.get(userId);
    if (!acc) {
      res.status(404).json({ error: '계정을 찾을 수 없어요.' });
      return;
    }
    if (acc.banned) {
      revokeUserSessions(acc.id);
      res.status(403).json({ error: '차단된 계정이에요.' });
      return;
    }
    res.json({
      id: acc.id,
      nick: acc.nick,
      email: acc.email,
      role: getEffectiveRole(acc),
      canClaimAdmin: false,
      save: acc.save,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      sessions.delete(auth.slice(7).trim());
      persistSessions();
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/password', (req, res) => {
    const userId = getSessionUser(req);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요해요.' });
      return;
    }
    const acc = accounts.get(userId);
    if (!acc || acc.banned) {
      res.status(404).json({ error: '계정을 찾을 수 없어요.' });
      return;
    }
    if (acc.id.startsWith('google:')) {
      res.status(400).json({ error: 'Google 로그인 계정은 앱 비밀번호를 변경할 수 없어요.' });
      return;
    }
    const oldPw = typeof req.body?.oldPw === 'string' ? req.body.oldPw : '';
    const newPw = typeof req.body?.newPw === 'string' ? req.body.newPw : '';
    if (newPw.length < 6 || newPw.length > 128) {
      res.status(400).json({ error: '새 비밀번호는 6~128자여야 해요.' });
      return;
    }
    if (!verifyPassword(oldPw, acc.salt, acc.hash)) {
      res.status(403).json({ error: '현재 비밀번호가 맞지 않아요.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    acc.salt = salt;
    acc.hash = hashPassword(newPw, salt);
    acc.ts = Date.now();
    persistAccounts();
    res.json({ ok: true });
  });

  app.put('/api/account/save', (req, res) => {
    const userId = getSessionUser(req);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요해요.' });
      return;
    }
    const acc = accounts.get(userId);
    if (!acc || acc.banned) {
      res.status(403).json({ error: '저장할 수 없는 계정이에요.' });
      return;
    }
    const cleanSave = sanitizeSave(req.body?.save, userId, acc.nick, acc.save.customGuns || [], acc.save);
    const nick = typeof req.body?.nick === 'string' && req.body.nick.trim()
      ? req.body.nick.trim().slice(0, 20)
      : cleanSave.nick || acc.nick;
    acc.nick = nick;
    cleanSave.nick = nick;
    acc.save = cleanSave;
    acc.ts = cleanSave.ts;
    persistAccounts();
    res.json({ ok: true, ts: acc.ts });
  });

  app.post('/api/account/forge', (req, res) => {
    const userId = getSessionUser(req);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요해요.' });
      return;
    }
    const acc = accounts.get(userId);
    if (!acc || acc.banned) {
      res.status(403).json({ error: '사용할 수 없는 계정이에요.' });
      return;
    }
    const weaponKey = typeof req.body?.weaponKey === 'string' ? req.body.weaponKey.trim() : '';
    const ownedCids = new Set((acc.save.customGuns || []).map((cg) => cg.cid));
    if (!VALID_STD_GRADE_KEY.test(weaponKey) && !ownedCids.has(weaponKey)) {
      res.status(400).json({ error: '유효하지 않거나 보유하지 않은 무기예요.' });
      return;
    }

    const grades = sanitizeGunGrades(acc.save.gunGrades, acc.save.customGuns || []);
    const curGrade = grades[weaponKey] || null;
    const nextGrade = nextWeaponGrade(curGrade);
    if (!nextGrade) {
      res.status(400).json({ error: '이미 최고 등급(FG) 무기예요.' });
      return;
    }
    const cost = getForgeUpgradeCost(weaponKey, nextGrade);
    const coins = acc.save.coins || 0;
    if (coins < cost) {
      res.status(400).json({ error: `코인이 부족해요 (필요: ${cost.toLocaleString()} 코인).` });
      return;
    }

    acc.save.coins = coins - cost;
    grades[weaponKey] = nextGrade;
    acc.save.gunGrades = grades;

    // Advance forge daily mission if active today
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
    persistAccounts();

    res.json({
      ok: true,
      weaponKey,
      grade: nextGrade,
      cost,
      coins: acc.save.coins,
      gunGrades: acc.save.gunGrades,
      dailyMissions: acc.save.dailyMissions,
    });
  });

  app.post('/api/account/missions/claim', (req, res) => {
    const userId = getSessionUser(req);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요해요.' });
      return;
    }
    const acc = accounts.get(userId);
    if (!acc || acc.banned) {
      res.status(403).json({ error: '사용할 수 없는 계정이에요.' });
      return;
    }
    const missions = normalizeDailyMissionState(acc.save.dailyMissions);
    const defs = getDailyMissionsForDate(missions.dateKey);
    const claimAll = Boolean(req.body?.claimAll);
    const missionId = typeof req.body?.missionId === 'string' ? req.body.missionId.trim() : '';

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
      res.status(400).json({ error: '수령 가능한 일일 미션 보상이 없어요.' });
      return;
    }

    acc.save.coins = (acc.save.coins || 0) + earnedCoins;
    acc.save.accountXp = (acc.save.accountXp || 0) + earnedXp;
    acc.save.dailyMissions = missions;
    acc.save.ts = Date.now();
    acc.ts = acc.save.ts;
    persistAccounts();

    res.json({
      ok: true,
      earnedCoins,
      earnedXp,
      coins: acc.save.coins,
      accountXp: acc.save.accountXp,
      dailyMissions: acc.save.dailyMissions,
    });
  });

  app.get('/api/account/profile/:id', (req, res) => {
    const targetId = (req.params.id || '').trim().toLowerCase();
    if (!isValidAccountId(targetId)) {
      res.status(400).json({ error: '올바르지 않은 아이디예요.' });
      return;
    }
    const acc = accounts.get(targetId);
    if (!acc) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({ exists: true, id: acc.id, nick: acc.nick });
  });

  // --- Admin Endpoints (Server-Enforced Auth + Role) ---

  app.get('/api/admin/config', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    res.json({ ok: true, adminId: adminConfig.adminId, adminEmail: adminConfig.adminEmail });
  });

  app.post('/api/admin/config', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const newId = typeof req.body?.adminId === 'string' ? req.body.adminId.trim().toLowerCase() : '';
    const hasEmailField = typeof req.body?.adminEmail === 'string';
    const newEmail = hasEmailField ? req.body.adminEmail.trim().toLowerCase() : '';
    const newPassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (newId && /^[a-z0-9_]{3,16}$/.test(newId)) {
      adminConfig.adminId = newId;
    }
    if (hasEmailField) {
      adminConfig.adminEmail = newEmail;
    }
    if (newPassword && newPassword.length >= 6 && newPassword.length <= 128) {
      const adminAcc = accounts.get(adminConfig.adminId) || accounts.get(admin.id);
      if (adminAcc && !adminAcc.id.startsWith('google:')) {
        const salt = crypto.randomBytes(16).toString('hex');
        adminAcc.salt = salt;
        adminAcc.hash = hashPassword(newPassword, salt);
        persistAccounts();
      }
    }
    saveAdminConfig();
    res.json({ ok: true });
  });

  app.post('/api/admin/claim', (req, res) => {
    const userId = getSessionUser(req);
    if (!userId) {
      res.status(401).json({ error: '로그인이 필요해요.' });
      return;
    }
    if (userId !== ADMIN_ONLY_ID) {
      res.status(403).json({ error: 'applepie_com 계정만 관리자가 될 수 있어요.' });
      return;
    }
    const acc = accounts.get(userId);
    if (!acc || acc.banned) {
      res.status(404).json({ error: '계정을 찾을 수 없어요.' });
      return;
    }
    acc.role = 'admin';
    persistAccounts();
    res.json({ ok: true, role: 'admin' });
  });

  app.get('/api/admin/overview', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;

    const onlineUserIds = new Set<string>();
    let onlineGuests = 0;
    for (const c of connectedClients.values()) {
      if (c.userId) onlineUserIds.add(c.userId);
      else onlineGuests++;
    }

    const userRooms = new Map<string, string[]>();
    const activeRooms: Array<{
      room: string;
      peers: Array<{ peer: string; userId: string | null; nick: string; st: string; lv: number; k: number }>;
    }> = [];

    for (const [roomName, roomMap] of rooms.entries()) {
      const peerList: Array<{ peer: string; userId: string | null; nick: string; st: string; lv: number; k: number }> = [];
      for (const p of roomMap.values()) {
        const uid = p.userId || (typeof p.presence?.gid === 'string' ? p.presence.gid : null);
        if (uid && roomName !== 'lobby') {
          const arr = userRooms.get(uid) || [];
          if (!arr.includes(roomName)) arr.push(roomName);
          userRooms.set(uid, arr);
        }
        peerList.push({
          peer: p.peer,
          userId: uid,
          nick: typeof p.presence?.nk === 'string' && p.presence.nk ? p.presence.nk : uid || '게스트',
          st: typeof p.presence?.st === 'string' ? p.presence.st : 'lobby',
          lv: typeof p.presence?.lv === 'number' ? p.presence.lv : 1,
          k: typeof p.presence?.k === 'number' ? p.presence.k : 0,
        });
      }
      if (roomName !== 'lobby') {
        activeRooms.push({ room: roomName, peers: peerList });
      }
    }

    const users = [...accounts.values()]
      .map((acc) => ({
        id: acc.id,
        nick: acc.nick,
        role: getEffectiveRole(acc),
        banned: Boolean(acc.banned),
        banReason: acc.banReason || '',
        coins: acc.save.coins || 0,
        best: acc.save.best || 0,
        bestLv: acc.save.bestLv || 1,
        maxStg: acc.save.maxStg || 1,
        seenCount: Array.isArray(acc.save.seen) ? acc.save.seen.length : 1,
        friendsCount: Array.isArray(acc.save.friends) ? acc.save.friends.length : 0,
        accountXp: acc.save.accountXp || 0,
        rankName: getRankForXp(acc.save.accountXp || 0).rank.name,
        customGuns: (acc.save.customGuns || []).map((cg) => ({
          cid: cg.cid,
          n: cg.n,
          ty: cg.ty,
          c: cg.c,
        })),
        ts: acc.ts,
        online: onlineUserIds.has(acc.id),
        rooms: userRooms.get(acc.id) || [],
      }))
      .sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return b.ts - a.ts;
      });

    res.json({
      adminId: admin.id,
      envPinned: true,
      onlineUsersCount: onlineUserIds.size,
      onlineGuests,
      totalSockets: connectedClients.size,
      users,
      rooms: activeRooms,
      serverTime: Date.now(),
    });
  });

  app.post('/api/admin/announce', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 160) : '';
    if (!message) {
      res.status(400).json({ error: '공지 내용을 입력해 주세요.' });
      return;
    }
    const payload = JSON.stringify({
      type: 'admin_announce',
      by: admin.id,
      byNick: admin.nick,
      message,
      ts: Date.now(),
    });
    let sent = 0;
    for (const c of connectedClients.values()) {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(payload);
        sent++;
      }
    }
    res.json({ ok: true, sent });
  });

  app.post('/api/admin/users/:id/coins', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = (req.params.id || '').trim().toLowerCase();
    const acc = accounts.get(targetId);
    if (!acc) {
      res.status(404).json({ error: '대상 계정을 찾을 수 없어요.' });
      return;
    }
    const hasSet = typeof req.body?.set === 'number' && Number.isFinite(req.body.set);
    const hasDelta = typeof req.body?.delta === 'number' && Number.isFinite(req.body.delta);
    if (!hasSet && !hasDelta) {
      res.status(400).json({ error: '코인 수량을 입력해 주세요.' });
      return;
    }
    const prev = acc.save.coins || 0;
    const next = hasSet
      ? Math.max(0, Math.min(99_999_999, Math.floor(req.body.set)))
      : Math.max(0, Math.min(99_999_999, prev + Math.trunc(req.body.delta)));
    acc.save.coins = next;
    acc.save.ts = Date.now();
    acc.ts = acc.save.ts;
    persistAccounts();

    const diff = next - prev;
    const msg =
      diff > 0
        ? `관리자(${admin.nick})가 ${diff.toLocaleString()} 코인을 지급했어요!`
        : diff < 0
        ? `관리자(${admin.nick})가 코인을 ${next.toLocaleString()}으로 조정했어요.`
        : `관리자(${admin.nick})가 코인을 동기화했어요.`;
    sendToUserSockets(targetId, { type: 'admin_sync', save: acc.save, message: msg });
    res.json({ ok: true, coins: next });
  });

  app.post('/api/admin/users/:id/unlock-all', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = (req.params.id || '').trim().toLowerCase();
    const acc = accounts.get(targetId);
    if (!acc) {
      res.status(404).json({ error: '대상 계정을 찾을 수 없어요.' });
      return;
    }
    acc.save.own = {
      s: [...ALL_SKIN_IDS],
      a: [...ALL_AURA_IDS],
      m: [...VALID_MELEE_IDS],
    };
    acc.save.seen = Array.from({ length: 132 }, (_, idx) => idx);
    acc.save.maxStg = 15;
    acc.save.ts = Date.now();
    acc.ts = acc.save.ts;
    persistAccounts();

    sendToUserSockets(targetId, {
      type: 'admin_sync',
      save: acc.save,
      message: `관리자(${admin.nick})가 모든 스킨·오라·근접무기·도감을 해금했어요!`,
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/users/:id/lock-all', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = (req.params.id || '').trim().toLowerCase();
    const acc = accounts.get(targetId);
    if (!acc) {
      res.status(404).json({ error: '대상 계정을 찾을 수 없어요.' });
      return;
    }
    acc.save.own = {
      s: ['base'],
      a: ['none'],
      m: ['m9'],
    };
    acc.save.eq = {
      s: 'base',
      a: 'none',
      m: 'm9',
    };
    acc.save.seen = [0];
    acc.save.maxStg = 1;
    acc.save.ts = Date.now();
    acc.ts = acc.save.ts;
    persistAccounts();

    sendToUserSockets(targetId, {
      type: 'admin_sync',
      save: acc.save,
      message: `관리자(${admin.nick})가 전체 해금을 취소(초기화)했어요.`,
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/ai-jobs', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    res.json({ ok: true, jobs: aiJobs });
  });

  app.post('/api/admin/ai-design-jobs', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim().toLowerCase() : '';
    const targetAcc = targetId ? accounts.get(targetId) : undefined;
    if (targetId && !targetAcc) {
      res.status(404).json({ error: '대상 플레이어 계정을 찾을 수 없어요.' });
      return;
    }
    const gunName = typeof req.body?.gunName === 'string' ? req.body.gunName.trim().slice(0, 60) : '';
    const details = typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 600) : '';
    const projectileDetails =
      typeof req.body?.projectileDetails === 'string' ? req.body.projectileDetails.trim().slice(0, 240) : '';
    const projShape =
      typeof req.body?.projShape === 'string' ? (req.body.projShape.trim().slice(0, 20) as ProjectileShape) : undefined;
    const projTraits = sanitizeProjTraits(req.body?.projTraits);
    const projTraitDetails =
      typeof req.body?.projTraitDetails === 'string' ? req.body.projTraitDetails.trim().slice(0, 240) : '';
    const rawGrenadeId = typeof req.body?.projGrenadeId === 'string' ? req.body.projGrenadeId.trim() : '';
    const projGrenadeId = rawGrenadeId && VALID_GRENADE_IDS.has(rawGrenadeId) ? rawGrenadeId : undefined;
    const rawCount = typeof req.body?.count === 'number' && Number.isFinite(req.body.count) ? Math.round(req.body.count) : 1;
    const count = Math.max(1, Math.min(5, rawCount));
    const attempt = typeof req.body?.attempt === 'number' && Number.isFinite(req.body.attempt) ? req.body.attempt : 1;
    const autoGrant = Boolean(req.body?.autoGrant);
    const autoEquip = req.body?.autoEquip !== false;

    if (!gunName && !details && !projectileDetails && !projTraitDetails && projTraits.length === 0 && !projGrenadeId) {
      res.status(400).json({ error: '원하는 총기 이름이나 세부 특징을 입력해 주세요.' });
      return;
    }

    const pendingCount = aiJobs.filter((j) => j.status === 'queued' || j.status === 'running').length;
    if (pendingCount >= 10) {
      res.status(429).json({ error: '현재 대기 중인 백그라운드 설계 작업이 너무 많아요. 잠시 후 다시 시도해 주세요.' });
      return;
    }

    const now = Date.now();
    const job: AiDesignJob = {
      jobId: `aj_${crypto.randomBytes(6).toString('hex')}`,
      adminId: admin.id,
      targetUserId: targetAcc ? targetAcc.id : '',
      targetNick: targetAcc ? targetAcc.nick || targetAcc.id : '',
      gunName,
      details: details || gunName || projectileDetails || projTraitDetails,
      projectileDetails: projectileDetails || undefined,
      projShape: projShape || undefined,
      projTraits: projTraits.length > 0 ? projTraits : undefined,
      projTraitDetails: projTraitDetails || undefined,
      projGrenadeId,
      count,
      attempt: Math.max(1, Math.min(99, Math.floor(attempt))),
      autoGrant,
      autoEquip,
      status: 'queued',
      createdAt: now,
      updatedAt: now,
    };

    aiJobs.unshift(job);
    persistAiJobs();
    sendToAllAdmins({ type: 'admin_ai_job', job });
    void pumpAiDesignQueue();
    res.json({ ok: true, job });
  });

  app.post('/api/admin/ai-jobs/:jobId/grant', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const jobId = (req.params.jobId || '').trim();
    const job = aiJobs.find((j) => j.jobId === jobId);
    const jobGuns = job?.guns && job.guns.length > 0 ? job.guns : job?.gun ? [job.gun] : [];
    if (!job || jobGuns.length === 0) {
      res.status(404).json({ error: '완료된 AI 설계 작업을 찾을 수 없어요.' });
      return;
    }
    const targetId =
      typeof req.body?.targetUserId === 'string' && req.body.targetUserId.trim()
        ? req.body.targetUserId.trim().toLowerCase()
        : job.targetUserId;
    if (!targetId) {
      res.status(400).json({ error: '지급할 대상 플레이어를 선택해 주세요.' });
      return;
    }
    const promptText =
      typeof req.body?.prompt === 'string' && req.body.prompt.trim()
        ? req.body.prompt.trim().slice(0, 240)
        : `${job.gunName ? `[${job.gunName}] ` : ''}${job.details}`.slice(0, 240);
    const autoEquip = req.body?.autoEquip !== undefined ? Boolean(req.body.autoEquip) : job.autoEquip;
    const grantAll = Boolean(req.body?.grantAll);
    const reqGunCid = typeof req.body?.gunCid === 'string' ? req.body.gunCid.trim() : '';

    const grantedSet = new Set<string>(job.grantedCids || []);
    const toGrant = grantAll
      ? jobGuns.filter((g) => !grantedSet.has(g.cid))
      : [jobGuns.find((g) => reqGunCid && g.cid === reqGunCid) || jobGuns[0]];

    if (toGrant.length === 0) {
      res.status(400).json({ error: '이미 모든 시안을 지급했어요.' });
      return;
    }

    const newlyGranted: CustomGunDef[] = [];
    let latestCustomGuns: CustomGunDef[] | undefined;
    let firstErr: { error: string; status?: number } | null = null;
    for (let i = 0; i < toGrant.length; i++) {
      const candidate = toGrant[i];
      const grantRes = grantCustomGunToAccount(targetId, candidate, {
        adminId: admin.id,
        adminNick: admin.nick,
        prompt: promptText,
        autoEquip: autoEquip && i === toGrant.length - 1,
      });
      if (grantRes.error || !grantRes.gun) {
        if (!firstErr) firstErr = { error: grantRes.error || '지급에 실패했어요.', status: grantRes.status };
        break;
      }
      grantedSet.add(candidate.cid);
      newlyGranted.push(grantRes.gun);
      latestCustomGuns = grantRes.customGuns;
    }

    if (newlyGranted.length === 0) {
      res.status(firstErr?.status || 400).json({ error: firstErr?.error || '지급에 실패했어요.' });
      return;
    }

    job.granted = true;
    job.grantedCids = [...grantedSet];
    job.grantedAt = Date.now();
    job.targetUserId = targetId;
    job.targetNick = accounts.get(targetId)?.nick || targetId;
    job.updatedAt = Date.now();
    job.error = firstErr ? `일부 시안 지급 실패: ${firstErr.error}` : undefined;
    persistAiJobs();
    sendToAllAdmins({ type: 'admin_ai_job', job });
    res.json({
      ok: true,
      gun: newlyGranted[0],
      guns: newlyGranted,
      customGuns: latestCustomGuns,
      job,
    });
  });

  app.post('/api/admin/ai-jobs/:jobId/delete', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const jobId = (req.params.jobId || '').trim();
    const prevLen = aiJobs.length;
    aiJobs = aiJobs.filter((j) => j.jobId !== jobId);
    if (aiJobs.length === prevLen) {
      res.status(404).json({ error: '해당 작업 기록을 찾을 수 없어요.' });
      return;
    }
    persistAiJobs();
    res.json({ ok: true, jobs: aiJobs });
  });

  app.post('/api/admin/ai-design-gun', async (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim().toLowerCase() : '';
    const targetAcc = targetId ? accounts.get(targetId) : undefined;
    if (targetId && !targetAcc) {
      res.status(404).json({ error: '대상 플레이어 계정을 찾을 수 없어요.' });
      return;
    }
    const gunName = typeof req.body?.gunName === 'string' ? req.body.gunName.trim().slice(0, 60) : '';
    const details = typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 600) : '';
    const projectileDetails =
      typeof req.body?.projectileDetails === 'string' ? req.body.projectileDetails.trim().slice(0, 240) : '';
    const projShape =
      typeof req.body?.projShape === 'string' ? (req.body.projShape.trim().slice(0, 20) as ProjectileShape) : undefined;
    const projTraits = sanitizeProjTraits(req.body?.projTraits);
    const projTraitDetails =
      typeof req.body?.projTraitDetails === 'string' ? req.body.projTraitDetails.trim().slice(0, 240) : '';
    const rawGrenadeId = typeof req.body?.projGrenadeId === 'string' ? req.body.projGrenadeId.trim() : '';
    const projGrenadeId = rawGrenadeId && VALID_GRENADE_IDS.has(rawGrenadeId) ? rawGrenadeId : undefined;
    const rawCount = typeof req.body?.count === 'number' && Number.isFinite(req.body.count) ? Math.round(req.body.count) : 1;
    const count = Math.max(1, Math.min(5, rawCount));
    const attempt = typeof req.body?.attempt === 'number' && Number.isFinite(req.body.attempt) ? req.body.attempt : 1;

    if (!gunName && !details && !projectileDetails && !projTraitDetails && projTraits.length === 0 && !projGrenadeId) {
      res.status(400).json({ error: '원하는 총기 이름이나 세부 특징을 입력해 주세요.' });
      return;
    }

    try {
      const guns = await designCustomGunsWithAi({
        gunName,
        details: details || gunName || projectileDetails || projTraitDetails,
        projectileDetails: projectileDetails || undefined,
        projShape: projShape || undefined,
        projTraits: projTraits.length > 0 ? projTraits : undefined,
        projTraitDetails: projTraitDetails || undefined,
        projGrenadeId,
        targetNick: targetAcc?.nick || targetAcc?.id,
        attempt,
        count,
      });
      res.json({ ok: true, gun: guns[0], guns });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI 총기 설계 중 오류가 발생했어요.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/users/:id/custom-guns', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = (req.params.id || '').trim().toLowerCase();
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 240) : undefined;
    const grantRes = grantCustomGunToAccount(targetId, req.body?.gun, {
      adminId: admin.id,
      adminNick: admin.nick,
      prompt,
      autoEquip: req.body?.autoEquip !== false,
    });
    if (grantRes.error || !grantRes.gun) {
      res.status(grantRes.status || 400).json({ error: grantRes.error || '유효한 총기 설계 데이터가 아니에요.' });
      return;
    }
    const jobId = typeof req.body?.jobId === 'string' ? req.body.jobId.trim() : '';
    const sourceGunCid = typeof req.body?.gun?.cid === 'string' ? req.body.gun.cid.trim() : '';
    if (jobId) {
      const job = aiJobs.find((j) => j.jobId === jobId);
      if (job) {
        job.granted = true;
        if (sourceGunCid) {
          const set = new Set<string>(job.grantedCids || []);
          set.add(sourceGunCid);
          job.grantedCids = [...set];
        }
        job.grantedAt = Date.now();
        job.updatedAt = Date.now();
        job.error = undefined;
        persistAiJobs();
        sendToAllAdmins({ type: 'admin_ai_job', job });
      }
    }
    res.json({
      ok: true,
      gun: grantRes.gun,
      customGuns: grantRes.customGuns,
    });
  });

  app.post('/api/admin/users/:id/custom-guns/:cid/delete', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = (req.params.id || '').trim().toLowerCase();
    const cid = (req.params.cid || '').trim();
    const acc = accounts.get(targetId);
    if (!acc) {
      res.status(404).json({ error: '대상 계정을 찾을 수 없어요.' });
      return;
    }
    const prev = Array.isArray(acc.save.customGuns) ? acc.save.customGuns : [];
    const next = prev.filter((g) => g.cid !== cid);
    if (next.length === prev.length) {
      res.status(404).json({ error: '해당 전용 총기를 찾을 수 없어요.' });
      return;
    }
    acc.save.customGuns = next;
    if (acc.save.equippedCustomGunId === cid) {
      acc.save.equippedCustomGunId = null;
    }
    acc.save.ts = Date.now();
    acc.ts = acc.save.ts;
    persistAccounts();

    sendToUserSockets(targetId, {
      type: 'admin_sync',
      save: acc.save,
      message: `관리자(${admin.nick})가 전용 AI 총기를 회수했어요.`,
    });
    res.json({ ok: true, customGuns: next });
  });

  app.post('/api/admin/users/:id/kick', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = (req.params.id || '').trim().toLowerCase();
    if (targetId === admin.id) {
      res.status(400).json({ error: '본인은 강제 퇴장시킬 수 없어요.' });
      return;
    }
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim().slice(0, 120)
      : '관리자에 의해 접속이 종료되었어요.';
    const kicked = kickUserSockets(targetId, reason);
    res.json({ ok: true, kicked });
  });

  app.post('/api/admin/users/:id/ban', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = (req.params.id || '').trim().toLowerCase();
    if (targetId === admin.id) {
      res.status(400).json({ error: '본인 계정은 차단할 수 없어요.' });
      return;
    }
    const acc = accounts.get(targetId);
    if (!acc) {
      res.status(404).json({ error: '대상 계정을 찾을 수 없어요.' });
      return;
    }
    const banned = Boolean(req.body?.banned);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 120) : '';
    acc.banned = banned;
    acc.banReason = banned ? reason || '관리자 조치' : undefined;
    acc.ts = Date.now();
    persistAccounts();

    if (banned) {
      revokeUserSessions(targetId);
      kickUserSockets(targetId, `계정이 차단되었어요 (${acc.banReason})`);
    }
    res.json({ ok: true, banned: acc.banned });
  });

  app.post('/api/admin/users/:id/role', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = (req.params.id || '').trim().toLowerCase();
    if (targetId === ADMIN_ONLY_ID) {
      res.status(400).json({ error: 'applepie_com 계정의 관리자 권한은 변경할 수 없어요.' });
      return;
    }
    const nextRole: UserRole = req.body?.role === 'admin' ? 'admin' : 'user';
    if (nextRole === 'admin') {
      res.status(403).json({ error: 'applepie_com 계정만 관리자가 될 수 있어요.' });
      return;
    }
    const acc = accounts.get(targetId);
    if (!acc) {
      res.status(404).json({ error: '대상 계정을 찾을 수 없어요.' });
      return;
    }
    acc.role = 'user';
    acc.ts = Date.now();
    persistAccounts();

    const effective = getEffectiveRole(acc);
    sendToUserSockets(targetId, {
      type: 'admin_role',
      role: effective,
      message: '관리자 권한이 해제되었어요.',
    });
    res.json({ ok: true, role: effective });
  });

  app.post('/api/admin/rooms/:room/close', (req, res) => {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const roomName = (req.params.room || '').trim();
    if (!roomName || roomName === 'lobby') {
      res.status(400).json({ error: '닫을 수 없는 방이에요.' });
      return;
    }
    const room = rooms.get(roomName);
    if (!room) {
      res.status(404).json({ error: '이미 종료된 방이에요.' });
      return;
    }
    const payload = JSON.stringify({
      type: 'admin_room_closed',
      room: roomName,
      reason: `관리자(${admin.nick})가 멀티플레이 방을 종료했어요.`,
    });
    for (const p of room.values()) {
      if (p.ws.readyState === WebSocket.OPEN) {
        p.ws.send(payload);
      }
    }
    rooms.delete(roomName);
    res.json({ ok: true });
  });

  app.post('/api/ai/bot-chat', async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const mode: 'pvp' | 'coop' = body.mode === 'pvp' ? 'pvp' : 'coop';
      const teamMode: 'ffa' | 'team' | undefined =
        mode === 'pvp' ? (body.teamMode === 'team' ? 'team' : 'ffa') : undefined;
      const teamASize =
        typeof body.teamASize === 'number' && Number.isFinite(body.teamASize)
          ? Math.max(1, Math.min(10, Math.floor(body.teamASize)))
          : undefined;
      const teamBSize =
        typeof body.teamBSize === 'number' && Number.isFinite(body.teamBSize)
          ? Math.max(1, Math.min(10, Math.floor(body.teamBSize)))
          : undefined;
      const rawScores = body.teamScores && typeof body.teamScores === 'object' ? (body.teamScores as Record<string, unknown>) : null;
      const teamScores =
        rawScores && mode === 'pvp'
          ? {
              red: typeof rawScores.red === 'number' && Number.isFinite(rawScores.red) ? Math.max(0, Math.floor(rawScores.red)) : 0,
              blue: typeof rawScores.blue === 'number' && Number.isFinite(rawScores.blue) ? Math.max(0, Math.floor(rawScores.blue)) : 0,
            }
          : undefined;
      const stageName = typeof body.stageName === 'string' ? body.stageName.trim().slice(0, 32) : '황무지';
      const eventHint = typeof body.eventHint === 'string' ? body.eventHint.trim().slice(0, 40) : 'ambient_banter';
      const eventDetail = typeof body.eventDetail === 'string' ? body.eventDetail.trim().slice(0, 120) : undefined;
      const rawBots = Array.isArray(body.bots) ? body.bots : [];
      const bots = rawBots
        .slice(0, 6)
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .map((b) => ({
          id: isAiBotId(b.id) ? b.id : 'ai-1',
          nk: typeof b.nk === 'string' ? b.nk.trim().slice(0, 24) : AI_BOT_NAMES[isAiBotId(b.id) ? b.id : 'ai-1'] || '🤖 AI',
          sk: typeof b.sk === 'string' ? b.sk.trim().slice(0, 20) : 'robot',
          lv: typeof b.lv === 'number' && Number.isFinite(b.lv) ? Math.max(1, Math.min(120, Math.round(b.lv))) : 1,
          k: typeof b.k === 'number' && Number.isFinite(b.k) ? Math.max(0, Math.round(b.k)) : 0,
          deaths: typeof b.deaths === 'number' && Number.isFinite(b.deaths) ? Math.max(0, Math.round(b.deaths)) : 0,
          gunName: typeof b.gunName === 'string' ? b.gunName.trim().slice(0, 32) : 'M1911',
          alive: b.alive !== false,
          hpPct: typeof b.hpPct === 'number' && Number.isFinite(b.hpPct) ? Math.max(0, Math.min(100, Math.round(b.hpPct))) : 100,
          team: b.team === 'red' || b.team === 'blue' ? (b.team as 'red' | 'blue') : undefined,
        }));
      if (bots.length === 0) {
        res.json({ ok: true, messages: [] });
        return;
      }
      const rawPlayer = (body.player && typeof body.player === 'object' ? body.player : {}) as Record<string, unknown>;
      const player = {
        nk: typeof rawPlayer.nk === 'string' && rawPlayer.nk.trim() ? rawPlayer.nk.trim().slice(0, 24) : '플레이어',
        lv: typeof rawPlayer.lv === 'number' && Number.isFinite(rawPlayer.lv) ? Math.max(1, Math.min(120, Math.round(rawPlayer.lv))) : 1,
        k: typeof rawPlayer.k === 'number' && Number.isFinite(rawPlayer.k) ? Math.max(0, Math.round(rawPlayer.k)) : 0,
        gunName: typeof rawPlayer.gunName === 'string' ? rawPlayer.gunName.trim().slice(0, 32) : 'M1911',
        alive: rawPlayer.alive !== false,
        hpPct: typeof rawPlayer.hpPct === 'number' && Number.isFinite(rawPlayer.hpPct) ? Math.max(0, Math.min(100, Math.round(rawPlayer.hpPct))) : 100,
        team: rawPlayer.team === 'red' || rawPlayer.team === 'blue' ? (rawPlayer.team as 'red' | 'blue') : undefined,
      };
      const rawRecent = Array.isArray(body.recentChat) ? body.recentChat : [];
      const recentChat = rawRecent
        .slice(-10)
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => ({
          sender: typeof c.sender === 'string' ? c.sender.trim().slice(0, 24) : '유저',
          isAi: Boolean(c.isAi),
          text: typeof c.text === 'string' ? c.text.trim().slice(0, 80) : '',
        }))
        .filter((c) => c.text.length > 0);

      const messages = await generateAiBotChat({
        mode,
        teamMode,
        teamASize,
        teamBSize,
        teamScores,
        stageName,
        bots,
        player,
        recentChat,
        eventHint,
        eventDetail,
      });
      res.json({ ok: true, messages });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI 채팅 생성 중 오류가 발생했어요.';
      const status = /GEMINI_API_KEY|권한|403/i.test(msg) ? 403 : /한도|429/i.test(msg) ? 429 : 500;
      res.status(status).json({ error: msg });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== '/ws') return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    const peerId = crypto.randomBytes(6).toString('hex');
    const joinedRooms = new Map<string, RoomPeer>();
    let authedUserId: string | null = null;
    const clientRec: ConnectedClient = {
      peer: peerId,
      userId: null,
      ws,
      connectedAt: Date.now(),
    };
    connectedClients.set(peerId, clientRec);

    ws.send(JSON.stringify({ type: 'welcome', peer: peerId }));

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString()) as {
          type?: string;
          room?: string;
          token?: string;
          presence?: Record<string, unknown>;
          targetPeer?: string;
          dmg?: number;
          gunId?: number;
          crit?: number;
          kx?: number;
          ky?: number;
          expl?: number;
          x?: number;
          y?: number;
          z?: number;
          vx?: number;
          vy?: number;
          vz?: number;
          a?: number;
          pitch?: number;
          g?: number;
          sk?: string;
          au?: string;
          m?: string;
          hp?: number;
          mx?: number;
          lv?: number;
          k?: number;
          invuln?: number;
          slot?: string;
          c?: string;
          w?: number;
          kind?: string;
          range?: number;
          arc?: number;
          killerPeer?: string;
          killerNick?: string;
          victimNick?: string;
          nk?: string;
          alive?: number;
          botId?: string;
          victimPeer?: string;
          bots?: unknown[];
          wg?: unknown;
          ax?: unknown;
          weaponSlot?: string;
          weaponId?: string;
          weaponName?: string;
          senderId?: string;
          senderNick?: string;
          isAi?: boolean;
          text?: string;
          color?: string;
          projShape?: string;
          projColor?: string;
          projScale?: number;
          projSpin?: number;
          projTrail?: string;
          projParts?: unknown[];
          projTraits?: unknown[];
          grenadeId?: string;
          grenadeFx?: string;
          team?: string;
          stealth?: number | boolean;
        };
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const sess = sessions.get(msg.token);
          if (sess && sess.expiresAt >= Date.now()) {
            const acc = accounts.get(sess.userId);
            if (acc && acc.banned) {
              ws.send(JSON.stringify({ type: 'admin_kicked', reason: '차단된 계정이에요.' }));
              setTimeout(() => ws.close(4003, 'banned'), 60);
              return;
            }
            authedUserId = sess.userId;
            clientRec.userId = authedUserId;
            for (const entry of joinedRooms.values()) {
              entry.userId = authedUserId;
            }
          }
          return;
        }

        const roomName = typeof msg.room === 'string' && /^[a-z0-9_-]{1,32}$/i.test(msg.room) ? msg.room : '';
        if (!roomName) return;

        if (msg.type === 'join') {
          const isMatchRoom = roomName.startsWith('g-') || roomName.startsWith('p-');
          const presenceObj: Record<string, unknown> =
            msg.presence && typeof msg.presence === 'object' ? { ...msg.presence } : {};
          const wantsHost = Boolean(presenceObj.h);
          let room = rooms.get(roomName);
          if (isMatchRoom && !room && !wantsHost) {
            ws.send(
              JSON.stringify({
                type: 'join_error',
                room: roomName,
                error: '존재하지 않거나 이미 종료된 방이에요.',
              })
            );
            return;
          }
          if (!room) {
            room = new Map();
            rooms.set(roomName, room);
          } else if (isMatchRoom && wantsHost) {
            const hasOtherHost = [...room.values()].some((p) => p.peer !== peerId && Boolean(p.presence?.h));
            if (hasOtherHost) presenceObj.h = 0;
          } else if (isMatchRoom && room.size === 0 && !wantsHost) {
            presenceObj.h = 1;
          }
          const entry: RoomPeer = {
            peer: peerId,
            userId: authedUserId,
            ws,
            presence: presenceObj,
            updatedAt: Date.now(),
          };
          room.set(peerId, entry);
          joinedRooms.set(roomName, entry);
          broadcastRoom(roomName);
          return;
        }

        if (msg.type === 'presence') {
          const room = rooms.get(roomName);
          const entry = room?.get(peerId);
          if (entry && msg.presence && typeof msg.presence === 'object') {
            const patch = { ...(msg.presence as Record<string, unknown>) };
            if (roomName.startsWith('p-')) {
              const isHost = Boolean(entry.presence?.h);
              if (!isHost) {
                delete patch.tm;
                delete patch.tA;
                delete patch.tB;
                delete patch.tmap;
              } else {
                if (patch.tm !== undefined) patch.tm = patch.tm === 'team' ? 'team' : 'ffa';
                if (patch.tA !== undefined) {
                  patch.tA = typeof patch.tA === 'number' && Number.isFinite(patch.tA) ? Math.max(1, Math.min(10, Math.floor(patch.tA))) : 2;
                }
                if (patch.tB !== undefined) {
                  patch.tB = typeof patch.tB === 'number' && Number.isFinite(patch.tB) ? Math.max(1, Math.min(10, Math.floor(patch.tB))) : 2;
                }
                if (patch.tmap !== undefined) {
                  const cleanMap: Record<string, 'red' | 'blue'> = {};
                  if (patch.tmap && typeof patch.tmap === 'object') {
                    let count = 0;
                    for (const [k, v] of Object.entries(patch.tmap as Record<string, unknown>)) {
                      if (count >= 20) break;
                      if (k && k.length <= 64 && (v === 'red' || v === 'blue')) {
                        cleanMap[k] = v;
                        count++;
                      }
                    }
                  }
                  patch.tmap = cleanMap;
                }
              }
              if (patch.team !== undefined) {
                if (patch.team === 'red' || patch.team === 'blue') entry.presence.team = patch.team;
                else delete patch.team;
              }
            }
            Object.assign(entry.presence, patch);
            if (authedUserId) entry.userId = authedUserId;
            entry.updatedAt = Date.now();
            broadcastRoom(roomName);
          }
          return;
        }

        if (msg.type === 'room_chat') {
          const room = rooms.get(roomName);
          const sender = room?.get(peerId);
          const text = typeof msg.text === 'string' ? msg.text.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) : '';
          if (!room || !sender || !text) return;
          const isAiBot = Boolean(msg.isAi && sender.presence?.h && isAiBotId(msg.senderId));
          const senderId = isAiBot ? (msg.senderId as string) : peerId;
          const senderNick = isAiBot
            ? (typeof msg.senderNick === 'string' && msg.senderNick.trim()
                ? msg.senderNick.trim().slice(0, 24)
                : AI_BOT_NAMES[senderId] || '🤖 AI')
            : typeof sender.presence?.nk === 'string' && sender.presence.nk.trim()
            ? sender.presence.nk.trim().slice(0, 24)
            : typeof msg.senderNick === 'string' && msg.senderNick.trim()
            ? msg.senderNick.trim().slice(0, 24)
            : sender.userId || '플레이어';
          const color = typeof msg.color === 'string' ? msg.color.slice(0, 20) : isAiBot ? '#7dd3fc' : '#ffd166';
          const frame = JSON.stringify({
            type: 'room_chat',
            room: roomName,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            senderId,
            senderNick,
            isAi: isAiBot,
            text,
            color,
            ts: Date.now(),
          });
          for (const p of room.values()) {
            if (p.peer !== peerId && p.ws.readyState === WebSocket.OPEN) {
              p.ws.send(frame);
            }
          }
          return;
        }

        // Fast-path low-latency delta relay for Co-op AI teammates from host
        if (roomName.startsWith('g-') && msg.type === 'coop_bots') {
          const room = rooms.get(roomName);
          const sender = room?.get(peerId);
          if (!room || !sender || !sender.presence?.h || !Array.isArray(msg.bots)) return;
          const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
          const bots = msg.bots
            .slice(0, 6)
            .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
            .map((b) => {
              const bid = isAiBotId(b.id) ? b.id : 'ai-1';
              return {
                id: bid,
                nk: typeof b.nk === 'string' && b.nk.trim() ? b.nk.trim().slice(0, 20) : AI_BOT_NAMES[bid] || '🤖 AI 동료',
                x: Math.max(0, Math.min(1, num(b.x, 0.5))),
                y: Math.max(0, Math.min(1, num(b.y, 0.5))),
                pz: Math.max(0, Math.min(600, num(b.pz, 0))),
                a: num(b.a, 0),
                g: Math.max(0, Math.min(131, Math.floor(num(b.g, 0)))),
                sk: typeof b.sk === 'string' ? b.sk.slice(0, 24) : 'robot',
                au: typeof b.au === 'string' ? b.au.slice(0, 24) : 'volt',
                m: typeof b.m === 'string' ? b.m.slice(0, 24) : 'katana',
                hp: Math.max(0, Math.min(10000, Math.round(num(b.hp, 100)))),
                mx: Math.max(1, Math.min(10000, Math.round(num(b.mx, 100)))),
                lv: Math.max(1, Math.min(120, Math.floor(num(b.lv, 1)))),
                k: Math.max(0, Math.floor(num(b.k, 0))),
                alive: b.alive === 0 ? 0 : 1,
                slot: b.slot === 'melee' ? 'melee' : 'gun',
                wg: isWeaponGrade(b.wg) ? b.wg : null,
                ...(b.stealth ? { stealth: 1 } : {}),
              };
            });
          const frame = JSON.stringify({ type: 'coop_bots', room: roomName, bots });
          for (const p of room.values()) {
            if (p.peer !== peerId && p.ws.readyState === WebSocket.OPEN) {
              p.ws.send(frame);
            }
          }
          return;
        }

        // Fast-path low-latency delta relay for PvP rooms (no full-room rebuild)
        if (roomName.startsWith('p-')) {
          const room = rooms.get(roomName);
          const sender = room?.get(peerId);
          if (!room || !sender) return;
          const validBotId =
            sender.presence?.h && isAiBotId(msg.botId) ? msg.botId : null;
          const actorPeer = validBotId || peerId;

          if (msg.type === 'pvp_move') {
            const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
            const x = Math.max(0, Math.min(1, num(msg.x, 0.5)));
            const y = Math.max(0, Math.min(1, num(msg.y, 0.5)));
            const z = Math.max(0, Math.min(600, num(msg.z, 0)));
            const vx = Math.max(-2000, Math.min(2000, num(msg.vx, 0)));
            const vy = Math.max(-2000, Math.min(2000, num(msg.vy, 0)));
            const a = num(msg.a, 0);
            const pitch = Math.max(-1.25, Math.min(1.25, num(msg.pitch, 0)));
            const gTier = Math.max(0, Math.min(255, Math.floor(num(msg.g, 0))));
            const hp = Math.max(0, Math.min(10000, Math.round(num(msg.hp, 100))));
            const mx = Math.max(1, Math.min(10000, Math.round(num(msg.mx, 100))));
            const lv = Math.max(1, Math.min(120, Math.floor(num(msg.lv, 1))));
            const k = Math.max(0, Math.floor(num(msg.k, 0)));
            const invuln = msg.invuln ? 1 : 0;
            const alive = msg.alive === 0 ? 0 : 1;
            const sk = typeof msg.sk === 'string' ? msg.sk.slice(0, 24) : 'base';
            const au = typeof msg.au === 'string' ? msg.au.slice(0, 24) : 'none';
            const m = typeof msg.m === 'string' ? msg.m.slice(0, 24) : 'm9';
            const slot = msg.slot === 'melee' ? 'melee' : msg.slot === 'grenade' ? 'grenade' : 'gun';
            const wg = isWeaponGrade(msg.wg) ? msg.wg : null;
            const ax = Math.max(0, Math.min(10_000_000, Math.floor(num(msg.ax, 0))));
            const team: 'red' | 'blue' | undefined =
              msg.team === 'red' || msg.team === 'blue' ? msg.team : undefined;
            const nk =
              typeof msg.nk === 'string' && msg.nk.trim()
                ? msg.nk.trim().slice(0, 20)
                : !validBotId && typeof sender.presence.nk === 'string'
                ? sender.presence.nk
                : '플레이어';

            if (!validBotId) {
              Object.assign(sender.presence, {
                st: 'play',
                rmode: 'pvp',
                x,
                y,
                pz: z,
                vx,
                vy,
                a,
                pitch,
                g: gTier,
                sk,
                au,
                m,
                hp,
                mx,
                lv,
                k,
                invuln,
                d: alive ? 0 : 1,
                wg,
                ax,
                ...(team ? { team } : {}),
                nk,
              });
              sender.updatedAt = Date.now();
            }

            const frame = JSON.stringify({
              type: 'pvp_move',
              room: roomName,
              peer: actorPeer,
              x,
              y,
              z,
              vx,
              vy,
              a,
              pitch,
              g: gTier,
              sk,
              au,
              m,
              hp,
              mx,
              lv,
              k,
              invuln,
              alive,
              slot,
              wg,
              ax,
              ...(team ? { team } : {}),
              ...(msg.stealth ? { stealth: 1 } : {}),
              nk,
              ts: Date.now(),
            });
            for (const p of room.values()) {
              if (p.peer !== peerId && p.ws.readyState === WebSocket.OPEN) {
                p.ws.send(frame);
              }
            }
            return;
          }

          if (msg.type === 'pvp_shot') {
            const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
            const rawProjShape = typeof msg.projShape === 'string' ? msg.projShape.slice(0, 20) : undefined;
            const rawProjColor = typeof msg.projColor === 'string' ? msg.projColor.slice(0, 20) : undefined;
            const rawProjTrail = typeof msg.projTrail === 'string' ? (msg.projTrail.slice(0, 12) as ProjectileTrail) : undefined;
            const rawProjParts = Array.isArray(msg.projParts) && msg.projParts.length > 0
              ? sanitizeProjParts(msg.projParts.slice(0, 12))
              : undefined;
            const rawProjTraits = sanitizeProjTraits(msg.projTraits);
            const frame = JSON.stringify({
              type: 'pvp_shot',
              room: roomName,
              peer: actorPeer,
              x: num(msg.x, 0),
              y: num(msg.y, 0),
              z: num(msg.z, 12),
              vx: Math.max(-4000, Math.min(4000, num(msg.vx, 0))),
              vy: Math.max(-4000, Math.min(4000, num(msg.vy, 0))),
              vz: Math.max(-4000, Math.min(4000, num(msg.vz, 0))),
              c: typeof msg.c === 'string' ? msg.c.slice(0, 20) : '#ffd166',
              w: Math.max(1, Math.min(18, num(msg.w, 3))),
              kind: typeof msg.kind === 'string' ? msg.kind.slice(0, 16) : 'bullet',
              expl: Math.max(0, Math.min(240, num(msg.expl, 0))),
              ...(rawProjShape ? { projShape: rawProjShape } : {}),
              ...(rawProjColor ? { projColor: rawProjColor } : {}),
              ...(typeof msg.projScale === 'number' && Number.isFinite(msg.projScale)
                ? { projScale: Math.max(0.4, Math.min(3.5, msg.projScale)) }
                : {}),
              ...(typeof msg.projSpin === 'number' && Number.isFinite(msg.projSpin)
                ? { projSpin: Math.max(-24, Math.min(24, msg.projSpin)) }
                : {}),
              ...(rawProjTrail ? { projTrail: rawProjTrail } : {}),
              ...(rawProjParts && rawProjParts.length > 0 ? { projParts: rawProjParts } : {}),
              ...(rawProjTraits.length > 0 ? { projTraits: rawProjTraits } : {}),
              ...(typeof msg.grenadeId === 'string' && VALID_GRENADE_IDS.has(msg.grenadeId.trim())
                ? { grenadeId: msg.grenadeId.trim() }
                : {}),
              ...(msg.grenadeFx === 'normal' || msg.grenadeFx === 'shockwave' || msg.grenadeFx === 'redwave'
                ? { grenadeFx: msg.grenadeFx }
                : {}),
            });
            for (const p of room.values()) {
              if (p.peer !== peerId && p.ws.readyState === WebSocket.OPEN) {
                p.ws.send(frame);
              }
            }
            return;
          }

          if (msg.type === 'pvp_melee') {
            const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
            const frame = JSON.stringify({
              type: 'pvp_melee',
              room: roomName,
              peer: actorPeer,
              x: num(msg.x, 0),
              y: num(msg.y, 0),
              a: num(msg.a, 0),
              range: Math.max(20, Math.min(200, num(msg.range, 60))),
              arc: Math.max(0.3, Math.min(4.5, num(msg.arc, 1.5))),
              c: typeof msg.c === 'string' ? msg.c.slice(0, 20) : '#ffd166',
            });
            for (const p of room.values()) {
              if (p.peer !== peerId && p.ws.readyState === WebSocket.OPEN) {
                p.ws.send(frame);
              }
            }
            return;
          }

          if (msg.type === 'pvp_hit' && typeof msg.targetPeer === 'string') {
            const isTargetBot = isAiBotId(msg.targetPeer);
            const hostEntry = [...room.values()].find((p) => p.presence?.h) || null;
            const target = isTargetBot ? hostEntry : room.get(msg.targetPeer);
            if (!target || (!isTargetBot && target.peer === peerId) || target.ws.readyState !== WebSocket.OPEN) return;
            // Server-authoritative friendly-fire check in PvP team mode
            if (hostEntry?.presence?.tm === 'team') {
              const tmap = (hostEntry.presence.tmap && typeof hostEntry.presence.tmap === 'object'
                ? (hostEntry.presence.tmap as Record<string, unknown>)
                : {});
              const getAuthoritativeTeam = (id: string): 'red' | 'blue' | null => {
                const mapped = tmap[id];
                if (mapped === 'red' || mapped === 'blue') return mapped;
                const pRec = room.get(id);
                const pt = pRec?.presence?.team;
                if (pt === 'red' || pt === 'blue') return pt;
                return null;
              };
              const atkTeam = getAuthoritativeTeam(actorPeer);
              const tgtTeam = getAuthoritativeTeam(msg.targetPeer);
              if (atkTeam && tgtTeam && atkTeam === tgtTeam) return;
            }
            const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
            const gunId = Math.max(0, Math.min(255, Math.floor(num(msg.gunId, 0))));
            const weaponSlot =
              msg.weaponSlot === 'melee' ? 'melee' : msg.weaponSlot === 'grenade' ? 'grenade' : 'gun';
            const weaponId = typeof msg.weaponId === 'string' ? msg.weaponId.trim().slice(0, 32) : undefined;
            const weaponName = typeof msg.weaponName === 'string' ? msg.weaponName.trim().slice(0, 28) : undefined;
            const maxDmg = msg.expl || (weaponSlot === 'gun' && gunId >= 132) ? 150000 : 140;
            const dmg = Math.max(1, Math.min(maxDmg, Math.round(num(msg.dmg, 10))));
            const fromNick =
              validBotId
                ? AI_BOT_NAMES[validBotId] || '🤖 AI'
                : typeof sender.presence.nk === 'string' && sender.presence.nk
                ? sender.presence.nk
                : sender.userId || '플레이어';
            target.ws.send(
              JSON.stringify({
                type: 'pvp_damaged',
                room: roomName,
                fromPeer: actorPeer,
                fromNick,
                targetBot: isTargetBot ? msg.targetPeer : undefined,
                dmg,
                gunId,
                weaponSlot,
                weaponId,
                weaponName,
                crit: msg.crit ? 1 : 0,
                kx: Math.max(-900, Math.min(900, num(msg.kx, 0))),
                ky: Math.max(-900, Math.min(900, num(msg.ky, 0))),
                expl: msg.expl ? 1 : 0,
              })
            );
            return;
          }

          if (msg.type === 'pvp_kill') {
            const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
            const isKillerBot = isAiBotId(msg.killerPeer);
            const killerPeer =
              typeof msg.killerPeer === 'string' && (room.has(msg.killerPeer) || isKillerBot)
                ? msg.killerPeer
                : '';
            const victimPeer =
              validBotId ||
              (sender.presence?.h && isAiBotId(msg.victimPeer)
                ? msg.victimPeer
                : peerId);
            const victimNick =
              typeof msg.victimNick === 'string' && msg.victimNick.trim()
                ? msg.victimNick.trim().slice(0, 20)
                : typeof sender.presence.nk === 'string'
                ? sender.presence.nk
                : '플레이어';
            const killerEntry = killerPeer && !isKillerBot ? room.get(killerPeer) : null;
            const killerNick =
              killerEntry && typeof killerEntry.presence.nk === 'string'
                ? killerEntry.presence.nk
                : typeof msg.killerNick === 'string'
                ? msg.killerNick.trim().slice(0, 20)
                : '플레이어';
            const weaponSlot =
              msg.weaponSlot === 'melee' ? 'melee' : msg.weaponSlot === 'grenade' ? 'grenade' : 'gun';
            const weaponId = typeof msg.weaponId === 'string' ? msg.weaponId.trim().slice(0, 32) : undefined;
            const weaponName = typeof msg.weaponName === 'string' ? msg.weaponName.trim().slice(0, 28) : undefined;
            const frame = JSON.stringify({
              type: 'pvp_kill',
              room: roomName,
              killerPeer,
              killerNick,
              victimPeer,
              victimNick,
              gunId: Math.max(0, Math.min(255, Math.floor(num(msg.gunId, 0)))),
              weaponSlot,
              weaponId,
              weaponName,
            });
            for (const p of room.values()) {
              if (p.ws.readyState === WebSocket.OPEN) {
                p.ws.send(frame);
              }
            }
            return;
          }
        }

        if (msg.type === 'leave') {
          const room = rooms.get(roomName);
          if (room) {
            room.delete(peerId);
            joinedRooms.delete(roomName);
            if (room.size === 0) {
              rooms.delete(roomName);
            } else {
              if (roomName !== 'lobby' && ![...room.values()].some((p) => Boolean(p.presence?.h))) {
                const nextHost = room.values().next().value as RoomPeer | undefined;
                if (nextHost) nextHost.presence.h = 1;
              }
              broadcastRoom(roomName);
            }
          }
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      connectedClients.delete(peerId);
      for (const roomName of joinedRooms.keys()) {
        const room = rooms.get(roomName);
        if (room) {
          room.delete(peerId);
          if (room.size === 0) {
            rooms.delete(roomName);
          } else {
            if (roomName !== 'lobby' && ![...room.values()].some((p) => Boolean(p.presence?.h))) {
              const nextHost = room.values().next().value as RoomPeer | undefined;
              if (nextHost) nextHost.presence.h = 1;
            }
            broadcastRoom(roomName);
          }
        }
      }
      joinedRooms.clear();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server },
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndex = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
      } else {
        res.status(503).send('Application bundle is not built yet.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Gun Evolution server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
