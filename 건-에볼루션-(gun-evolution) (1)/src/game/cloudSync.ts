import {
  EmailAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import { isWeaponGrade, normalizeDailyMissionState, WeaponGrade } from './progression';
import type { CustomGunDef, GunPart, GunPartRole, GunPartShape, PartColorKey, SaveData } from './types';
import { sanitizeWeaponSkins } from './weaponSkins';

interface FirestorePartItem {
  k: string;
  pts: number[];
  shape: string;
  role: string;
}

const VALID_PART_COLORS = new Set<string>([
  'd', 'k', 'm', 's', 'w', 'r', 'f', 'b', 't', 'o', 'g', 'p', 'a',
]);

const VALID_SHAPES = new Set<string>(['poly', 'cyl', 'cone', 'bipod']);
const VALID_ROLES = new Set<string>(['slide', 'bolt', 'handle', 'cyl', 'hammer', 'barrel']);

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  return Math.floor(clampNum(v, min, max, fallback));
}

function sanitizeId(raw: string, fallback: string, maxLen = 64): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned || fallback;
}

function serializePartsForCloud(parts: GunPart[] | undefined): FirestorePartItem[] {
  if (!Array.isArray(parts)) return [];
  return parts.slice(0, 64).map((p) => ({
    k: typeof p[0] === 'string' && VALID_PART_COLORS.has(p[0]) ? p[0] : 'd',
    pts: Array.isArray(p[1])
      ? p[1].slice(0, 32).map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0))
      : [0, 0, 10, 4],
    shape: typeof p[2] === 'string' && VALID_SHAPES.has(p[2]) ? p[2] : 'poly',
    role: typeof p[3] === 'string' && VALID_ROLES.has(p[3]) ? p[3] : '',
  }));
}

function deserializePartsFromCloud(raw: unknown): GunPart[] {
  if (!Array.isArray(raw)) return [['d', [-10, -3, 20, 6]]];
  const out: GunPart[] = [];
  for (const item of raw.slice(0, 64)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<FirestorePartItem>;
    const key = (typeof rec.k === 'string' && VALID_PART_COLORS.has(rec.k) ? rec.k : 'd') as PartColorKey;
    const pts = Array.isArray(rec.pts)
      ? rec.pts.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      : [0, 0, 10, 4];
    const shape = (typeof rec.shape === 'string' && VALID_SHAPES.has(rec.shape) ? rec.shape : undefined) as
      | GunPartShape
      | undefined;
    const role = (typeof rec.role === 'string' && VALID_ROLES.has(rec.role) ? rec.role : undefined) as
      | GunPartRole
      | undefined;
    if (role) out.push([key, pts, shape || 'poly', role]);
    else if (shape && shape !== 'poly') out.push([key, pts, shape]);
    else out.push([key, pts]);
  }
  return out.length > 0 ? out : [['d', [-10, -3, 20, 6]]];
}

function buildSanitizedProfileFields(
  user: User,
  save: SaveData,
  nickOverride?: string
): {
  uid: string;
  nick: string;
  linkedAcctId: string;
  tut: number;
  coins: number;
  best: number;
  bestLv: number;
  maxStg: number;
  accountXp: number;
  equippedCustomGunId: string;
  eqSkin: string;
  eqAura: string;
  eqMelee: string;
  ownSkins: string[];
  ownAuras: string[];
  ownMelee: string[];
  friends: string[];
  seen: number[];
  dailyMissionsDate: string;
  dailyMissionsProgress: Record<string, number>;
  dailyMissionsClaimed: string[];
  gunGrades: Record<string, WeaponGrade>;
  weaponSkins: Record<string, string>;
  saveTs: number;
} {
  const rawNick = (nickOverride || save.nick || user.displayName || '플레이어').trim();
  const nick = (rawNick || '플레이어').slice(0, 30);

  const rawAcct = typeof save.acct === 'string' && !save.acct.startsWith('google:') ? save.acct.trim() : '';
  const linkedAcctId = rawAcct.slice(0, 32);

  const ownSkinsSet = new Set<string>(['base']);
  if (Array.isArray(save.own?.s)) {
    for (const id of save.own.s) {
      if (typeof id === 'string' && id.trim() && ownSkinsSet.size < 20) {
        ownSkinsSet.add(id.trim().slice(0, 32));
      }
    }
  }
  const ownSkins = [...ownSkinsSet];

  const ownAurasSet = new Set<string>(['none']);
  if (Array.isArray(save.own?.a)) {
    for (const id of save.own.a) {
      if (typeof id === 'string' && id.trim() && ownAurasSet.size < 20) {
        ownAurasSet.add(id.trim().slice(0, 32));
      }
    }
  }
  const ownAuras = [...ownAurasSet];

  const ownMeleeSet = new Set<string>(['m9']);
  if (Array.isArray(save.own?.m)) {
    for (const id of save.own.m) {
      if (typeof id === 'string' && id.trim() && ownMeleeSet.size < 20) {
        ownMeleeSet.add(id.trim().slice(0, 32));
      }
    }
  }
  const ownMelee = [...ownMeleeSet];

  const eqSkin =
    typeof save.eq?.s === 'string' && ownSkins.includes(save.eq.s) ? save.eq.s.slice(0, 32) : 'base';
  const eqAura =
    typeof save.eq?.a === 'string' && ownAuras.includes(save.eq.a) ? save.eq.a.slice(0, 32) : 'none';
  const eqMelee =
    typeof save.eq?.m === 'string' && ownMelee.includes(save.eq.m) ? save.eq.m.slice(0, 32) : 'm9';

  const friendsSet = new Set<string>();
  if (Array.isArray(save.friends)) {
    for (const f of save.friends) {
      if (typeof f === 'string' && f.trim() && friendsSet.size < 40) {
        friendsSet.add(f.trim().slice(0, 32));
      }
    }
  }
  const friends = [...friendsSet];

  const seenSet = new Set<number>();
  if (Array.isArray(save.seen)) {
    for (const idx of save.seen) {
      if (typeof idx === 'number' && Number.isFinite(idx) && idx >= 0 && idx < 200 && seenSet.size < 130) {
        seenSet.add(Math.floor(idx));
      }
    }
  }
  if (seenSet.size === 0) seenSet.add(0);
  const seen = [...seenSet].sort((a, b) => a - b);

  const dm = normalizeDailyMissionState(save.dailyMissions);
  const dailyMissionsProgress: Record<string, number> = {};
  let progCount = 0;
  for (const [k, v] of Object.entries(dm.progress)) {
    if (progCount >= 10) break;
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      dailyMissionsProgress[k.slice(0, 40)] = clampInt(v, 0, 99999, 0);
      progCount++;
    }
  }
  const dailyMissionsClaimed = dm.claimed.slice(0, 10).map((c) => c.slice(0, 40));

  const gunGrades: Record<string, WeaponGrade> = {};
  if (save.gunGrades && typeof save.gunGrades === 'object') {
    let gradeCount = 0;
    for (const [k, v] of Object.entries(save.gunGrades)) {
      if (gradeCount >= 160) break;
      if (k && isWeaponGrade(v)) {
        gunGrades[k.slice(0, 64)] = v;
        gradeCount++;
      }
    }
  }

  const weaponSkins = sanitizeWeaponSkins(save.weaponSkins, save.customGuns);

  return {
    uid: user.uid,
    nick,
    linkedAcctId,
    tut: save.tut ? 1 : 0,
    coins: clampInt(save.coins, 0, 999999999, 0),
    best: clampInt(save.best, 0, 9999999, 0),
    bestLv: clampInt(save.bestLv, 1, 999, 1),
    maxStg: clampInt(save.maxStg, 1, 15, 1),
    accountXp: clampInt(save.accountXp, 0, 99999999, 0),
    equippedCustomGunId: typeof save.equippedCustomGunId === 'string' ? save.equippedCustomGunId.slice(0, 64) : '',
    eqSkin,
    eqAura,
    eqMelee,
    ownSkins,
    ownAuras,
    ownMelee,
    friends,
    seen,
    dailyMissionsDate: dm.dateKey.slice(0, 16),
    dailyMissionsProgress,
    dailyMissionsClaimed,
    gunGrades,
    weaponSkins,
    saveTs: clampInt(save.ts, 0, 9999999999999, Date.now()),
  };
}

function safeStr(v: unknown, maxLen: number, fallback: string, requireNonEmpty = false): string {
  const s = typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
  if (requireNonEmpty) return s || fallback;
  return typeof v === 'string' ? v.slice(0, maxLen) : fallback;
}

function buildSanitizedCustomGunFields(userId: string, gun: CustomGunDef) {
  const cid = sanitizeId(typeof gun.cid === 'string' && gun.cid ? gun.cid : `cg_${Date.now()}`, `cg_${Date.now()}`, 64);
  const rawProjShape = typeof gun.projShape === 'string' ? gun.projShape.trim().slice(0, 20) : '';
  const rawProjGrenadeId = typeof gun.projGrenadeId === 'string' ? gun.projGrenadeId.trim().slice(0, 24) : '';
  const rawProjColor = typeof gun.projColor === 'string' ? gun.projColor.trim().slice(0, 20) : '';
  const rawProjTrail = typeof gun.projTrail === 'string' ? gun.projTrail.trim().slice(0, 12) : '';
  const rawProjDesc = typeof gun.projDesc === 'string' ? gun.projDesc.trim().slice(0, 120) : '';
  const rawProjTraitDesc = typeof gun.projTraitDesc === 'string' ? gun.projTraitDesc.trim().slice(0, 120) : '';
  const cleanProjTraits = Array.isArray(gun.projTraits)
    ? gun.projTraits
        .filter((t): t is NonNullable<CustomGunDef['projTraits']>[number] => typeof t === 'string' && t.trim().length > 0)
        .slice(0, 10)
        .map((t) => t.trim().slice(0, 20))
    : [];
  const cleanProjParts =
    Array.isArray(gun.projParts) && gun.projParts.length > 0
      ? serializePartsForCloud(gun.projParts.slice(0, 12))
      : [];

  return {
    cid,
    uid: userId,
    n: safeStr(gun.n, 60, 'Custom Gun', true),
    cat: safeStr(gun.cat, 32, '커스텀', true),
    ty: safeStr(gun.ty, 32, 'AR', true),
    desc: safeStr(gun.desc, 240, ''),
    cal: safeStr(gun.cal, 32, '5.56mm'),
    c: safeStr(gun.c, 16, '#ffd166', true),
    mech: safeStr(gun.mech, 20, 'closed', true),
    bulletKind: safeStr(gun.bulletKind, 20, 'rifle', true),
    fireMode: safeStr(gun.fireMode, 16, 'auto'),
    prompt: safeStr(gun.prompt, 240, ''),
    rpm: clampNum(gun.rpm, 1, 10000, 600),
    pen: clampNum(gun.pen, 0, 100, 1),
    hs: clampNum(gun.hs, 0.5, 20, 1.5),
    knock: clampNum(gun.knock, 0, 2000, 30),
    homing: clampNum(gun.homing, 0, 100, 0),
    hitSlow: clampNum(gun.hitSlow, 0, 1, 0),
    silenced: Boolean(gun.silenced),
    scoped: Boolean(gun.scoped),
    dual: Boolean(gun.dual),
    alternateFire: Boolean(gun.alternateFire),
    gatling: Boolean(gun.gatling),
    mag: clampInt(gun.mag ?? gun.tk, 1, 2000, 30),
    tk: clampInt(gun.tk, 0, 2000, 30),
    r: clampNum(gun.r, 0.01, 20, 0.12),
    b: clampInt(gun.b, 1, 50, 1),
    s: clampNum(gun.s, 0, 3.15, 0.04),
    f: clampNum(gun.f, 0, 50, 1),
    p: clampInt(gun.p, 0, 100, 0),
    v: clampNum(gun.v, 10, 10000, 900),
    l: clampNum(gun.l, 0.05, 30, 1),
    w: clampNum(gun.w, 0.5, 100, 3),
    x: clampNum(gun.x, 0, 1000, 0),
    d: clampNum(gun.d, 1, 100000, 25),
    z: clampNum(gun.z, 0.1, 10, 1),
    ml: clampNum(gun.ml, 1, 300, 30),
    muzzleY: clampNum(gun.muzzleY, -100, 100, 0),
    parts: serializePartsForCloud(gun.a),
    ...(rawProjShape ? { projShape: rawProjShape } : {}),
    ...(rawProjGrenadeId ? { projGrenadeId: rawProjGrenadeId } : {}),
    ...(rawProjColor ? { projColor: rawProjColor } : {}),
    ...(typeof gun.projScale === 'number' && Number.isFinite(gun.projScale)
      ? { projScale: Math.round(clampNum(gun.projScale, 0.4, 3.5, 1) * 100) / 100 }
      : {}),
    ...(typeof gun.projSpin === 'number' && Number.isFinite(gun.projSpin)
      ? { projSpin: Math.round(clampNum(gun.projSpin, -24, 24, 0) * 10) / 10 }
      : {}),
    ...(rawProjTrail ? { projTrail: rawProjTrail } : {}),
    ...(rawProjDesc ? { projDesc: rawProjDesc } : {}),
    ...(cleanProjParts.length > 0 ? { projParts: cleanProjParts } : {}),
    ...(cleanProjTraits.length > 0 ? { projTraits: cleanProjTraits } : {}),
    ...(typeof gun.projBounces === 'number' && Number.isFinite(gun.projBounces) && gun.projBounces > 0
      ? { projBounces: clampInt(gun.projBounces, 1, 10, 3) }
      : {}),
    ...(typeof gun.projSplitCount === 'number' && Number.isFinite(gun.projSplitCount) && gun.projSplitCount > 0
      ? { projSplitCount: clampInt(gun.projSplitCount, 2, 12, 4) }
      : {}),
    ...(typeof gun.projChainCount === 'number' && Number.isFinite(gun.projChainCount) && gun.projChainCount > 0
      ? { projChainCount: clampInt(gun.projChainCount, 1, 10, 3) }
      : {}),
    ...(rawProjTraitDesc ? { projTraitDesc: rawProjTraitDesc } : {}),
    createdAtMs: clampInt(gun.createdAt, 0, 9999999999999, Date.now()),
  };
}

export function isCloudAuthSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.protocol;
  return p === 'http:' || p === 'https:';
}

export function subscribeCloudAuth(
  onChange: (state: { ready: boolean; user: User | null }) => void
): () => void {
  if (!isCloudAuthSupported()) {
    onChange({ ready: true, user: null });
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    onChange({ ready: true, user });
  });
}

export async function signInWithCloudGoogle(): Promise<{ user?: User; error?: string }> {
  if (!isCloudAuthSupported()) {
    return {
      error: '로컬 파일(file://)에서는 Google 클라우드 로그인을 열 수 없어요. 웹 주소(HTTPS)에서 접속해 주세요.',
    };
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return { user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { error: '로그인 창이 닫혔어요. 다시 시도해 주세요.' };
    }
    if (code === 'auth/popup-blocked') {
      return { error: '브라우저에서 팝업이 차단되었어요. 팝업 허용 후 다시 시도해 주세요.' };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        error: `현재 도메인(${window.location.hostname})이 Firebase 승인된 도메인에 등록되지 않았어요. Firebase Console → Authentication → 설정 → 승인된 도메인에 "${window.location.hostname}"을 추가해 주세요.`,
      };
    }
    if (code === 'auth/network-request-failed') {
      return { error: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.' };
    }
    return { error: err instanceof Error ? err.message : 'Google 로그인에 실패했어요.' };
  }
}

export const CLOUD_ID_EMAIL_DOMAIN = 'gunevo.game';
const CLOUD_ID_REGEX = /^[a-z0-9_]{3,16}$/;

export function isCloudIdPasswordUser(user: User | null | undefined): boolean {
  const email = user?.email?.trim().toLowerCase() || '';
  return email.endsWith(`@${CLOUD_ID_EMAIL_DOMAIN}`);
}

export function getCloudAccountIdFromUser(user: User | null | undefined): string {
  const email = user?.email?.trim().toLowerCase() || '';
  const suffix = `@${CLOUD_ID_EMAIL_DOMAIN}`;
  if (!email.endsWith(suffix)) return '';
  const rawId = email.slice(0, -suffix.length);
  return CLOUD_ID_REGEX.test(rawId) ? rawId : '';
}

function toCloudIdEmail(rawId: string): string {
  return `${rawId.trim().toLowerCase()}@${CLOUD_ID_EMAIL_DOMAIN}`;
}

export async function signUpWithCloudIdPassword(
  rawId: string,
  pw: string
): Promise<{ user?: User; code?: string; error?: string }> {
  if (!isCloudAuthSupported()) {
    return { error: '로컬 파일(file://)에서는 클라우드 계정을 만들 수 없어요.' };
  }
  const id = rawId.trim().toLowerCase();
  if (!CLOUD_ID_REGEX.test(id)) {
    return { error: '아이디는 영문 소문자·숫자·_ 로 3~16자여야 해요.' };
  }
  if (pw.length < 6 || pw.length > 128) {
    return { error: '비밀번호는 6~128자여야 해요.' };
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, toCloudIdEmail(id), pw);
    return { user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      return { code, error: '이미 있는 아이디예요. 로그인해 주세요.' };
    }
    if (code === 'auth/weak-password') {
      return { code, error: '비밀번호는 6자 이상으로 더 길게 입력해 주세요.' };
    }
    if (code === 'auth/operation-not-allowed') {
      return { code, error: '클라우드 아이디/비밀번호 로그인이 아직 활성화되지 않았어요.' };
    }
    if (code === 'auth/network-request-failed') {
      return { code, error: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.' };
    }
    return { code, error: err instanceof Error ? err.message : '계정을 만들지 못했어요.' };
  }
}

export async function signInWithCloudIdPassword(
  rawId: string,
  pw: string
): Promise<{ user?: User; code?: string; error?: string }> {
  if (!isCloudAuthSupported()) {
    return { error: '로컬 파일(file://)에서는 클라우드 로그인을 사용할 수 없어요.' };
  }
  const id = rawId.trim().toLowerCase();
  if (!CLOUD_ID_REGEX.test(id) || !pw) {
    return { error: '아이디와 비밀번호를 정확히 입력해 주세요.' };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, toCloudIdEmail(id), pw);
    return { user: cred.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-email'
    ) {
      return { code, error: '아이디 또는 비밀번호가 맞지 않아요.' };
    }
    if (code === 'auth/too-many-requests') {
      return { code, error: '시도 횟수가 너무 많아요. 잠시 후 다시 시도해 주세요.' };
    }
    if (code === 'auth/operation-not-allowed') {
      return { code, error: '클라우드 아이디/비밀번호 로그인이 아직 활성화되지 않았어요.' };
    }
    if (code === 'auth/network-request-failed') {
      return { code, error: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.' };
    }
    return { code, error: err instanceof Error ? err.message : '로그인에 실패했어요.' };
  }
}

export async function changeCloudIdPassword(user: User, oldPw: string, newPw: string): Promise<string> {
  if (!user.email || !isCloudIdPasswordUser(user)) {
    return 'Google 로그인 계정은 앱 비밀번호를 변경할 수 없어요.';
  }
  if (newPw.length < 6 || newPw.length > 128) {
    return '새 비밀번호는 6~128자여야 해요.';
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, oldPw);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPw);
    return '';
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return '현재 비밀번호가 맞지 않아요.';
    }
    if (code === 'auth/weak-password') {
      return '새 비밀번호는 6자 이상이어야 해요.';
    }
    return '비밀번호 변경에 실패했어요.';
  }
}

export async function signOutCloudGoogle(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // ignore signOut failure
  }
}

export interface LoadedCloudSave {
  exists: boolean;
  save?: SaveData;
  linkedAcctId?: string;
}

const knownDocExistsUids = new Set<string>();
const lastSavedProfileHash = new Map<string, string>();
const lastSavedGunsHash = new Map<string, string>();
let debounceTimer: number | null = null;
let pendingSaveTask: { user: User; save: SaveData; nickOverride?: string } | null = null;
let inFlightWrite: Promise<boolean> | null = null;

function computeProfileFingerprint(fields: ReturnType<typeof buildSanitizedProfileFields>): string {
  const { saveTs: _ignored, ...rest } = fields;
  return JSON.stringify(rest);
}

function computeCustomGunsFingerprint(guns: CustomGunDef[] | undefined): string {
  if (!Array.isArray(guns) || guns.length === 0) return '[]';
  return JSON.stringify(
    guns.slice(0, 25).map((g) => ({
      cid: g.cid,
      n: g.n,
      d: g.d,
      rpm: g.rpm,
      dual: g.dual,
      alternateFire: g.alternateFire,
      projShape: g.projShape,
      projGrenadeId: g.projGrenadeId,
      projColor: g.projColor,
      projScale: g.projScale,
      projSpin: g.projSpin,
      projTrail: g.projTrail,
      projDesc: g.projDesc,
      projTraits: g.projTraits,
      projBounces: g.projBounces,
      projSplitCount: g.projSplitCount,
      projChainCount: g.projChainCount,
      projTraitDesc: g.projTraitDesc,
    }))
  );
}

export function clearCloudSyncCacheForUser(uid?: string): void {
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  pendingSaveTask = null;
  if (uid) {
    knownDocExistsUids.delete(uid);
    lastSavedProfileHash.delete(uid);
    lastSavedGunsHash.delete(uid);
  } else {
    knownDocExistsUids.clear();
    lastSavedProfileHash.clear();
    lastSavedGunsHash.clear();
  }
}

export async function loadCloudUserSave(user: User): Promise<LoadedCloudSave> {
  const userPath = `users/${user.uid}`;
  let snap;
  try {
    snap = await getDoc(doc(db, 'users', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!snap.exists()) {
    knownDocExistsUids.delete(user.uid);
    return { exists: false };
  }

  knownDocExistsUids.add(user.uid);
  const data = snap.data() as Record<string, unknown>;

  const gunsPath = `users/${user.uid}/customGuns`;
  const customGuns: CustomGunDef[] = [];
  try {
    const gunSnaps = await getDocs(query(collection(db, 'users', user.uid, 'customGuns'), limit(30)));
    for (const gDoc of gunSnaps.docs) {
      const gd = gDoc.data() as Record<string, unknown>;
      customGuns.push({
        cid: String(gd.cid || gDoc.id),
        n: String(gd.n || 'Custom Gun'),
        cat: String(gd.cat || '커스텀'),
        ty: String(gd.ty || 'AR'),
        desc: String(gd.desc || ''),
        cal: String(gd.cal || '5.56mm'),
        c: String(gd.c || '#ffd166'),
        mech: (gd.mech as CustomGunDef['mech']) || 'closed',
        bulletKind: (gd.bulletKind as CustomGunDef['bulletKind']) || 'rifle',
        fireMode: (gd.fireMode as CustomGunDef['fireMode']) || 'auto',
        prompt: String(gd.prompt || ''),
        rpm: Number(gd.rpm) || 600,
        pen: Number(gd.pen) || 1,
        hs: Number(gd.hs) || 1.5,
        knock: Number(gd.knock) || 30,
        homing: Number(gd.homing) || 0,
        hitSlow: Number(gd.hitSlow) || 0,
        silenced: Boolean(gd.silenced),
        scoped: Boolean(gd.scoped),
        dual: Boolean(gd.dual),
        alternateFire: Boolean(gd.alternateFire),
        gatling: Boolean(gd.gatling),
        mag: Number(gd.mag) || 30,
        tk: Number(gd.tk) || 30,
        r: Number(gd.r) || 0.12,
        b: Number(gd.b) || 1,
        s: Number(gd.s) || 0.04,
        f: Number(gd.f) || 1,
        p: Number(gd.p) || 0,
        v: Number(gd.v) || 900,
        l: Number(gd.l) || 1,
        w: Number(gd.w) || 3,
        x: Number(gd.x) || 0,
        d: Number(gd.d) || 25,
        z: Number(gd.z) || 1,
        ml: Number(gd.ml) || 30,
        muzzleY: Number(gd.muzzleY) || 0,
        a: deserializePartsFromCloud(gd.parts),
        ...(typeof gd.projShape === 'string' ? { projShape: gd.projShape as CustomGunDef['projShape'] } : {}),
        ...(typeof gd.projGrenadeId === 'string' ? { projGrenadeId: gd.projGrenadeId } : {}),
        ...(typeof gd.projColor === 'string' ? { projColor: gd.projColor } : {}),
        ...(typeof gd.projScale === 'number' && Number.isFinite(gd.projScale) ? { projScale: gd.projScale } : {}),
        ...(typeof gd.projSpin === 'number' && Number.isFinite(gd.projSpin) ? { projSpin: gd.projSpin } : {}),
        ...(typeof gd.projTrail === 'string' ? { projTrail: gd.projTrail as CustomGunDef['projTrail'] } : {}),
        ...(typeof gd.projDesc === 'string' ? { projDesc: gd.projDesc } : {}),
        ...(Array.isArray(gd.projParts) && gd.projParts.length > 0
          ? { projParts: deserializePartsFromCloud(gd.projParts) }
          : {}),
        ...(Array.isArray(gd.projTraits) && gd.projTraits.length > 0
          ? { projTraits: gd.projTraits.filter((t): t is string => typeof t === 'string').slice(0, 10) as CustomGunDef['projTraits'] }
          : {}),
        ...(typeof gd.projBounces === 'number' && Number.isFinite(gd.projBounces) ? { projBounces: gd.projBounces } : {}),
        ...(typeof gd.projSplitCount === 'number' && Number.isFinite(gd.projSplitCount) ? { projSplitCount: gd.projSplitCount } : {}),
        ...(typeof gd.projChainCount === 'number' && Number.isFinite(gd.projChainCount) ? { projChainCount: gd.projChainCount } : {}),
        ...(typeof gd.projTraitDesc === 'string' ? { projTraitDesc: gd.projTraitDesc } : {}),
        createdAt: Number(gd.createdAtMs) || Date.now(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, gunsPath);
  }

  const idPwAcct = getCloudAccountIdFromUser(user);
  const linkedAcctId =
    idPwAcct || (typeof data.linkedAcctId === 'string' && data.linkedAcctId.trim() ? data.linkedAcctId.trim() : '');
  const save: SaveData = {
    acct: linkedAcctId || `google:${user.uid}`,
    tut: data.tut ? 1 : 0,
    nick: typeof data.nick === 'string' && data.nick.trim() ? data.nick.trim() : user.displayName || '플레이어',
    coins: Math.max(0, Number(data.coins) || 0),
    own: {
      s: Array.isArray(data.ownSkins) ? (data.ownSkins as string[]) : ['base'],
      a: Array.isArray(data.ownAuras) ? (data.ownAuras as string[]) : ['none'],
      m: Array.isArray(data.ownMelee) ? (data.ownMelee as string[]) : ['m9'],
    },
    eq: {
      s: typeof data.eqSkin === 'string' ? data.eqSkin : 'base',
      a: typeof data.eqAura === 'string' ? data.eqAura : 'none',
      m: typeof data.eqMelee === 'string' ? data.eqMelee : 'm9',
    },
    friends: Array.isArray(data.friends) ? (data.friends as string[]) : [],
    seen: Array.isArray(data.seen) && data.seen.length > 0 ? (data.seen as number[]) : [0],
    best: Math.max(0, Number(data.best) || 0),
    bestLv: Math.max(1, Number(data.bestLv) || 1),
    maxStg: Math.max(1, Math.min(15, Number(data.maxStg) || 1)),
    customGuns,
    equippedCustomGunId:
      typeof data.equippedCustomGunId === 'string' && data.equippedCustomGunId ? data.equippedCustomGunId : null,
    accountXp: Math.max(0, Number(data.accountXp) || 0),
    dailyMissions: normalizeDailyMissionState({
      dateKey: typeof data.dailyMissionsDate === 'string' ? data.dailyMissionsDate : '',
      progress:
        data.dailyMissionsProgress && typeof data.dailyMissionsProgress === 'object'
          ? (data.dailyMissionsProgress as Record<string, number>)
          : {},
      claimed: Array.isArray(data.dailyMissionsClaimed) ? (data.dailyMissionsClaimed as string[]) : [],
    }),
    gunGrades:
      data.gunGrades && typeof data.gunGrades === 'object'
        ? (data.gunGrades as Record<string, WeaponGrade>)
        : {},
    weaponSkins: sanitizeWeaponSkins(data.weaponSkins, customGuns),
    ts: Number(data.saveTs) || Date.now(),
  };

  // Seed fingerprint cache so immediate post-load persist doesn't trigger redundant writes
  const sanitized = buildSanitizedProfileFields(user, save);
  lastSavedProfileHash.set(user.uid, computeProfileFingerprint(sanitized));
  lastSavedGunsHash.set(user.uid, computeCustomGunsFingerprint(customGuns));

  return {
    exists: true,
    save,
    linkedAcctId: linkedAcctId || undefined,
  };
}

export function subscribeCloudUserProfile(
  user: User,
  onRemoteUpdate: (save: SaveData) => void,
  getCustomGuns?: () => CustomGunDef[]
): () => void {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const customGuns = getCustomGuns ? getCustomGuns() : [];
      const idPwAcct = getCloudAccountIdFromUser(user);
      const linkedAcctId =
        idPwAcct || (typeof data.linkedAcctId === 'string' && data.linkedAcctId.trim() ? data.linkedAcctId.trim() : '');
      const save: SaveData = {
        acct: linkedAcctId || `google:${user.uid}`,
        tut: data.tut ? 1 : 0,
        nick: typeof data.nick === 'string' && data.nick.trim() ? data.nick.trim() : user.displayName || '플레이어',
        coins: Math.max(0, Number(data.coins) || 0),
        own: {
          s: Array.isArray(data.ownSkins) ? (data.ownSkins as string[]) : ['base'],
          a: Array.isArray(data.ownAuras) ? (data.ownAuras as string[]) : ['none'],
          m: Array.isArray(data.ownMelee) ? (data.ownMelee as string[]) : ['m9'],
        },
        eq: {
          s: typeof data.eqSkin === 'string' ? data.eqSkin : 'base',
          a: typeof data.eqAura === 'string' ? data.eqAura : 'none',
          m: typeof data.eqMelee === 'string' ? data.eqMelee : 'm9',
        },
        friends: Array.isArray(data.friends) ? (data.friends as string[]) : [],
        seen: Array.isArray(data.seen) && data.seen.length > 0 ? (data.seen as number[]) : [0],
        best: Math.max(0, Number(data.best) || 0),
        bestLv: Math.max(1, Number(data.bestLv) || 1),
        maxStg: Math.max(1, Math.min(15, Number(data.maxStg) || 1)),
        customGuns,
        equippedCustomGunId:
          typeof data.equippedCustomGunId === 'string' && data.equippedCustomGunId ? data.equippedCustomGunId : null,
        accountXp: Math.max(0, Number(data.accountXp) || 0),
        dailyMissions: normalizeDailyMissionState({
          dateKey: typeof data.dailyMissionsDate === 'string' ? data.dailyMissionsDate : '',
          progress:
            data.dailyMissionsProgress && typeof data.dailyMissionsProgress === 'object'
              ? (data.dailyMissionsProgress as Record<string, number>)
              : {},
          claimed: Array.isArray(data.dailyMissionsClaimed) ? (data.dailyMissionsClaimed as string[]) : [],
        }),
        gunGrades:
          data.gunGrades && typeof data.gunGrades === 'object'
            ? (data.gunGrades as Record<string, WeaponGrade>)
            : {},
        weaponSkins: sanitizeWeaponSkins(data.weaponSkins, customGuns),
        ts: Number(data.saveTs) || 0,
      };
      const sanitized = buildSanitizedProfileFields(user, save);
      const fp = computeProfileFingerprint(sanitized);
      if (lastSavedProfileHash.get(user.uid) === fp) return;
      lastSavedProfileHash.set(user.uid, fp);
      onRemoteUpdate(save);
    },
    (error) => {
      console.warn('[CloudSync] profile snapshot error:', userPath, error);
    }
  );
}

async function syncCustomGunsSubcollection(user: User, customGuns: CustomGunDef[] | undefined): Promise<void> {
  const nextGunsHash = computeCustomGunsFingerprint(customGuns);
  if (lastSavedGunsHash.get(user.uid) === nextGunsHash) return;

  const gunsColPath = `users/${user.uid}/customGuns`;
  const targetList = Array.isArray(customGuns) ? customGuns.slice(0, 25) : [];
  let existingIds = new Set<string>();
  try {
    const existingSnap = await getDocs(query(collection(db, 'users', user.uid, 'customGuns'), limit(30)));
    existingIds = new Set(existingSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, gunsColPath);
  }

  const desiredIds = new Set<string>();
  for (const gun of targetList) {
    const fields = buildSanitizedCustomGunFields(user.uid, gun);
    desiredIds.add(fields.cid);
    const gunPath = `${gunsColPath}/${fields.cid}`;
    const gunRef = doc(db, 'users', user.uid, 'customGuns', fields.cid);
    if (existingIds.has(fields.cid)) {
      const { cid: _c, uid: _u, createdAtMs: _m, ...updatable } = fields;
      try {
        await updateDoc(gunRef, {
          ...updatable,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        console.warn('[CloudSync] customGun update rejected meta:', {
          cid: fields.cid,
          keys: Object.keys(updatable),
          partsCount: Array.isArray(fields.parts) ? fields.parts.length : -1,
          projKeys: Object.keys(updatable).filter((k) => k.startsWith('proj')),
        });
        handleFirestoreError(error, OperationType.UPDATE, gunPath);
      }
    } else {
      try {
        await setDoc(gunRef, {
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        console.warn('[CloudSync] customGun create rejected meta:', {
          cid: fields.cid,
          keys: Object.keys(fields),
          partsCount: Array.isArray(fields.parts) ? fields.parts.length : -1,
          strLens: {
            n: fields.n.length,
            cat: fields.cat.length,
            ty: fields.ty.length,
            desc: fields.desc.length,
            cal: fields.cal.length,
            c: fields.c.length,
            prompt: fields.prompt.length,
          },
          projKeys: Object.keys(fields).filter((k) => k.startsWith('proj')),
        });
        handleFirestoreError(error, OperationType.CREATE, gunPath);
      }
    }
  }

  for (const oldId of existingIds) {
    if (!desiredIds.has(oldId)) {
      const delPath = `${gunsColPath}/${oldId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'customGuns', oldId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, delPath);
      }
    }
  }

  lastSavedGunsHash.set(user.uid, nextGunsHash);
}

async function executeCloudWrite(user: User, save: SaveData, nickOverride?: string): Promise<boolean> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) return false;
  const fields = buildSanitizedProfileFields(user, save, nickOverride);
  const nextProfileHash = computeProfileFingerprint(fields);
  const nextGunsHash = computeCustomGunsFingerprint(save.customGuns);

  const profileUnchanged = lastSavedProfileHash.get(user.uid) === nextProfileHash;
  const gunsUnchanged = lastSavedGunsHash.get(user.uid) === nextGunsHash;
  if (knownDocExistsUids.has(user.uid) && profileUnchanged && gunsUnchanged) {
    return true;
  }

  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let docExists = knownDocExistsUids.has(user.uid);
  if (!docExists) {
    try {
      const snap = await getDoc(userRef);
      docExists = snap.exists();
      if (docExists) knownDocExistsUids.add(user.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
  }

  if (!docExists) {
    try {
      await setDoc(userRef, {
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownDocExistsUids.add(user.uid);
      lastSavedProfileHash.set(user.uid, nextProfileHash);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  } else if (!profileUnchanged) {
    const { uid: _u, ...updatable } = fields;
    try {
      await updateDoc(userRef, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
      lastSavedProfileHash.set(user.uid, nextProfileHash);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  if (!gunsUnchanged || !docExists) {
    await syncCustomGunsSubcollection(user, save.customGuns);
  }

  return true;
}

export function scheduleCloudUserSave(
  user: User,
  save: SaveData,
  nickOverride?: string,
  immediate = false
): Promise<boolean> {
  pendingSaveTask = { user, save, nickOverride };
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (immediate) {
    return flushCloudUserSave();
  }
  return new Promise<boolean>((resolve) => {
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      void flushCloudUserSave().then(resolve);
    }, 1250);
  });
}

export async function flushCloudUserSave(): Promise<boolean> {
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (inFlightWrite) {
    try {
      await inFlightWrite;
    } catch {
      // ignore previous write error before flushing latest
    }
  }
  const task = pendingSaveTask;
  if (!task) return true;
  pendingSaveTask = null;
  const run = executeCloudWrite(task.user, task.save, task.nickOverride);
  inFlightWrite = run;
  try {
    return await run;
  } finally {
    if (inFlightWrite === run) inFlightWrite = null;
  }
}
