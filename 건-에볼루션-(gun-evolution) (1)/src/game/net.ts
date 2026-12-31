import { IntegratedGameNetwork } from './integratedServer';
import { generateLocalAiBotChat } from './localAiChat';
import {
  localAdminBanUser,
  localAdminDeleteCustomGun,
  localAdminDesignGun,
  localAdminGrantCustomGun,
  localAdminLockAll,
  localAdminSetCoins,
  localAdminSetRole,
  localAdminUnlockAll,
  localChangePassword,
  localClaimAdmin,
  localClaimDailyMissions,
  localDeleteAiDesignJob,
  localForgeWeapon,
  localGetAdminConfig,
  localGetAdminOverview,
  localGetAiDesignJobs,
  localGrantAiDesignJob,
  localLogin,
  localLoginGoogle,
  localLogout,
  localLookupProfile,
  localMirrorAccount,
  localRestoreSession,
  localSaveAccount,
  localSignup,
  localStartAiDesignJob,
  localSyncMirroredPassword,
  localUpdateAdminConfig,
} from './localAuth';
import type { DailyMissionState, WeaponGrade } from './progression';
import { CustomGunDef, GunPart, PeerPresence, ProjectileShape, ProjectileTrail, ProjectileTrait, PvpTeamId, PvpTeamMode, RoomPeerInfo, SaveData, WeatherMode } from './types';

export type UserRole = 'admin' | 'user';

export interface AuthResult {
  error?: string;
  id?: string;
  nick?: string;
  email?: string;
  role?: UserRole;
  canClaimAdmin?: boolean;
  save?: SaveData;
}

export interface AdminUserSummary {
  id: string;
  nick: string;
  role: UserRole;
  banned: boolean;
  banReason: string;
  coins: number;
  best: number;
  bestLv: number;
  maxStg: number;
  seenCount: number;
  friendsCount: number;
  accountXp?: number;
  rankName?: string;
  customGuns?: Array<{ cid: string; n: string; ty: string; c: string }>;
  ts: number;
  online: boolean;
  rooms: string[];
}

export interface AdminRoomSummary {
  room: string;
  peers: Array<{
    peer: string;
    userId: string | null;
    nick: string;
    st: string;
    lv: number;
    k: number;
  }>;
}

export interface AdminOverview {
  adminId: string;
  envPinned: boolean;
  onlineUsersCount: number;
  onlineGuests: number;
  totalSockets: number;
  users: AdminUserSummary[];
  rooms: AdminRoomSummary[];
  serverTime: number;
}

export interface AiDesignJob {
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

export type AdminEvent =
  | { type: 'admin_announce'; by: string; byNick: string; message: string; ts: number }
  | { type: 'admin_sync'; save: SaveData; message?: string }
  | { type: 'admin_kicked'; reason: string }
  | { type: 'admin_role'; role: UserRole; message?: string }
  | { type: 'admin_room_closed'; room: string; reason: string }
  | { type: 'admin_ai_job'; job: AiDesignJob };

export interface OpenPvpRoom {
  room: string;
  code: string;
  count: number;
  hostNick: string;
  stg: number;
  playing: boolean;
  tm?: PvpTeamMode;
  tA?: number;
  tB?: number;
  env?: WeatherMode;
}

export type PvpEvent =
  | {
      type: 'pvp_move';
      room: string;
      peer: string;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      a: number;
      pitch: number;
      g: number;
      sk: string;
      au: string;
      m: string;
      gr?: string;
      hp: number;
      mx: number;
      lv: number;
      k: number;
      invuln: number;
      alive: number;
      slot: 'gun' | 'melee' | 'grenade';
      wg?: WeaponGrade | null;
      ax?: number;
      team?: PvpTeamId;
      stealth?: number;
      nk: string;
      ts: number;
    }
  | {
      type: 'pvp_shot';
      room: string;
      peer: string;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      c: string;
      w: number;
      kind: string;
      expl: number;
      projShape?: ProjectileShape;
      projColor?: string;
      projScale?: number;
      projSpin?: number;
      projTrail?: ProjectileTrail;
      projParts?: GunPart[];
      projTraits?: ProjectileTrait[];
      grenadeId?: string;
      grenadeFx?: 'normal' | 'shockwave' | 'redwave';
    }
  | {
      type: 'pvp_melee';
      room: string;
      peer: string;
      x: number;
      y: number;
      a: number;
      range: number;
      arc: number;
      c: string;
    }
  | {
      type: 'pvp_damaged';
      room: string;
      fromPeer: string;
      fromNick: string;
      targetBot?: string;
      dmg: number;
      gunId: number;
      weaponSlot?: 'gun' | 'melee' | 'grenade';
      weaponId?: string;
      weaponName?: string;
      crit: number;
      kx: number;
      ky: number;
      expl: number;
    }
  | {
      type: 'pvp_kill';
      room: string;
      killerPeer: string;
      killerNick: string;
      victimPeer: string;
      victimNick: string;
      gunId: number;
      weaponSlot?: 'gun' | 'melee' | 'grenade';
      weaponId?: string;
      weaponName?: string;
    }
  | {
      type: 'coop_bots';
      room: string;
      bots: Array<{
        id: string;
        nk: string;
        x: number;
        y: number;
        pz: number;
        a: number;
        g: number;
        sk: string;
        au: string;
        m: string;
        hp: number;
        mx: number;
        lv: number;
        k: number;
        alive: number;
        slot: 'gun' | 'melee';
        wg?: WeaponGrade | null;
        stealth?: number;
      }>;
    }
  | {
      type: 'room_chat';
      room: string;
      id: string;
      senderId: string;
      senderNick: string;
      isAi: boolean;
      text: string;
      color: string;
      ts: number;
    };

type PeersListener = (peers: RoomPeerInfo[]) => void;
type AdminEventListener = (ev: AdminEvent) => void;
type PvpEventListener = (ev: PvpEvent) => void;

const LEGACY_TOKEN_KEY = 'gunevo_token';
const API_BASE_STORAGE_KEY = 'gunevo_api_base_url';

function isOfflineFile(): boolean {
  if (typeof window === 'undefined') return true;
  const p = window.location.protocol;
  return p === 'file:' || p === 'data:' || p === 'blob:' || !window.location.host;
}

function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === 'MY_APP_URL') return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return '';
  const withProto = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1|192\.168\.|10\.)/i.test(trimmed)
    ? `http://${trimmed}`
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (host !== 'localhost' && host !== '::1' && !host.includes('.')) return '';
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return '';
  }
}

function getBuiltInServerBaseUrl(): string {
  try {
    const envVal = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL;
    if (typeof envVal === 'string') {
      const norm = normalizeServerUrl(envVal);
      if (norm) return norm;
    }
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    const win = window as unknown as {
      __GUN_EVO_DEFAULT_API__?: string;
      __GUN_EVO_ENV_API__?: string;
    };
    if (typeof win.__GUN_EVO_DEFAULT_API__ === 'string') {
      const norm = normalizeServerUrl(win.__GUN_EVO_DEFAULT_API__);
      if (norm) return norm;
    }
    if (typeof win.__GUN_EVO_ENV_API__ === 'string') {
      const norm = normalizeServerUrl(win.__GUN_EVO_ENV_API__);
      if (norm) return norm;
    }
  }
  return '';
}

function readInitialServerParam(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('server');
    return raw ? normalizeServerUrl(raw) : '';
  } catch {
    return '';
  }
}

function isLocalToken(token: string | null): boolean {
  return Boolean(token && token.startsWith('local_'));
}

class MultiplayerClient {
  private token: string | null = (() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(LEGACY_TOKEN_KEY);
        return localStorage.getItem('gunevo_session_token') || null;
      }
    } catch {
      // ignore
    }
    return null;
  })();

  private customApiBase: string = (() => {
    const queryServer = readInitialServerParam();
    if (queryServer) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(API_BASE_STORAGE_KEY, queryServer);
        }
      } catch {
        // ignore
      }
      return queryServer;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        return normalizeServerUrl(localStorage.getItem(API_BASE_STORAGE_KEY) || '');
      }
    } catch {
      // ignore
    }
    return '';
  })();

  private backendUnavailable = false;
  private probePromise: Promise<boolean> | null = null;
  private probeChecked = false;
  private lastProbeAt = 0;
  private everOpenedSocket = false;
  private socketRetryCount = 0;

  private ws: WebSocket | null = null;
  private myPeerId = '';
  private wsConnected = false;
  private lobbyJoined = false;
  private lobbyJoinedOnSocket = false;
  private lobbyPresence: PeerPresence = {};
  private lobbyPeers: RoomPeerInfo[] = [];
  private lobbyListeners = new Set<PeersListener>();

  private activeRoom: string | null = null;
  private roomPresence: PeerPresence = {};
  private roomPeers: RoomPeerInfo[] = [];
  private roomListeners = new Set<PeersListener>();
  private roomErrorListeners = new Set<(ev: { room: string; error: string }) => void>();
  private adminListeners = new Set<AdminEventListener>();
  private pvpListeners = new Set<PvpEventListener>();
  private socketStateListeners = new Set<(ready: boolean) => void>();
  private reconnectTimer: number | null = null;
  private p2pHost: IntegratedGameNetwork | null = null;
  private p2pActive = false;

  constructor() {
    this.backendUnavailable = !this.hasBackendEndpoint();
    if (this.backendUnavailable) {
      this.activateBuiltinP2P();
    }
  }

  private ensureBuiltinP2PHost(): IntegratedGameNetwork {
    if (!this.p2pHost) {
      this.p2pHost = new IntegratedGameNetwork({
        onWelcome: (peerId) => {
          if (this.p2pActive) this.myPeerId = peerId;
        },
        onLobbyPeers: (peers) => {
          if (!this.p2pActive) return;
          this.lobbyPeers = peers;
          for (const fn of this.lobbyListeners) fn(peers);
        },
        onRoomPeers: (room, peers) => {
          if (!this.p2pActive || room !== this.activeRoom) return;
          this.roomPeers = peers;
          for (const fn of this.roomListeners) fn(peers);
        },
        onPvpEvent: (ev) => {
          if (!this.p2pActive || ev.room !== this.activeRoom) return;
          this.emitPvpEvent(ev);
        },
        onStateChange: (ready) => {
          if (this.p2pActive) this.notifySocketState(ready);
        },
      });
    }
    return this.p2pHost;
  }

  private activateBuiltinP2P(): IntegratedGameNetwork {
    this.p2pActive = true;
    const host = this.ensureBuiltinP2PHost();
    host.start();
    this.myPeerId = host.myPeerId;
    if (this.lobbyJoined) {
      host.joinLobby(this.lobbyPresence);
    }
    if (this.activeRoom) {
      const mode: 'coop' | 'pvp' = this.activeRoom.startsWith('p-') ? 'pvp' : 'coop';
      host.joinRoom(this.activeRoom, this.roomPresence, mode);
    }
    return host;
  }

  private deactivateBuiltinP2P(): void {
    if (!this.p2pActive) return;
    this.p2pActive = false;
    this.p2pHost?.stop();
  }

  isBuiltinP2pActive(): boolean {
    return this.p2pActive && !this.isRemoteSocketOpen();
  }

  getApiBaseUrl(): string {
    return this.customApiBase || getBuiltInServerBaseUrl();
  }

  hasCustomApiBase(): boolean {
    return Boolean(this.customApiBase);
  }

  hasBackendEndpoint(): boolean {
    return Boolean(this.getApiBaseUrl()) || !isOfflineFile();
  }

  isMultiplayerUnavailable(): boolean {
    return false;
  }

  isOfflineAppWithoutServer(): boolean {
    return isOfflineFile() && !this.getApiBaseUrl();
  }

  isLocalOnlyMode(): boolean {
    return !this.hasBackendEndpoint() || this.backendUnavailable || isLocalToken(this.token);
  }

  getInitialRoomInvite(): { code: string; mode: 'coop' | 'pvp' } | null {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const rawCode = (params.get('room') || '').trim().toLowerCase().replace(/^(?:p|g)-/i, '').replace(/[^a-z0-9]/g, '');
      if (!rawCode) return null;
      const mode: 'coop' | 'pvp' = params.get('mode') === 'pvp' ? 'pvp' : 'coop';
      return { code: rawCode.slice(0, 12), mode };
    } catch {
      return null;
    }
  }

  getShareInviteUrl(roomCode?: string, mode: 'coop' | 'pvp' = 'coop'): string {
    const apiBase = this.getApiBaseUrl();
    const baseWeb =
      !isOfflineFile() && typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : apiBase
        ? `${apiBase}/`
        : '';
    if (!baseWeb) return '';
    try {
      const url = new URL(baseWeb);
      if (roomCode) {
        url.searchParams.set('room', roomCode);
        url.searchParams.set('mode', mode);
      }
      if (apiBase && url.origin !== new URL(apiBase).origin) {
        url.searchParams.set('server', apiBase);
      }
      return url.toString();
    } catch {
      return '';
    }
  }

  private notifySocketState(ready: boolean): void {
    for (const fn of this.socketStateListeners) {
      fn(ready);
    }
  }

  private apiUrl(path: string): string {
    const base = this.getApiBaseUrl();
    return base ? `${base}${path}` : path;
  }

  private wsUrl(): string {
    const base = this.getApiBaseUrl();
    if (base) {
      const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
      return `${wsBase}/ws`;
    }
    if (isOfflineFile()) return '';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  setApiBaseUrl(rawUrl: string): string {
    const prevBase = this.getApiBaseUrl();
    const normalized = normalizeServerUrl(rawUrl);
    this.customApiBase = normalized;
    try {
      if (typeof localStorage !== 'undefined') {
        if (normalized) localStorage.setItem(API_BASE_STORAGE_KEY, normalized);
        else localStorage.removeItem(API_BASE_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    const nextBase = this.getApiBaseUrl();
    // Only clear remote session tokens when switching remote servers; preserve localStorage accounts
    if (nextBase !== prevBase && this.token && !isLocalToken(this.token)) {
      this.setToken(null);
    }
    this.backendUnavailable = !this.hasBackendEndpoint();
    this.probeChecked = false;
    this.lastProbeAt = 0;
    this.probePromise = null;
    this.everOpenedSocket = false;
    this.socketRetryCount = 0;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
      this.wsConnected = false;
      this.notifySocketState(false);
    }
    if (this.hasBackendEndpoint()) {
      this.deactivateBuiltinP2P();
      void this.connectSocket();
    } else {
      this.activateBuiltinP2P();
    }
    return normalized;
  }

  async testServerConnection(rawUrl: string): Promise<{ ok: boolean; normalizedUrl: string; error?: string }> {
    const normalized = normalizeServerUrl(rawUrl);
    if (rawUrl.trim() && !normalized) {
      return { ok: false, normalizedUrl: '', error: '올바른 http:// 또는 https:// 서버 주소를 입력해 주세요.' };
    }
    const targetUrl = normalized ? `${normalized}/api/health` : '/api/health';
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(targetUrl, { method: 'GET', signal: ctrl.signal });
      window.clearTimeout(timer);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        return { ok: false, normalizedUrl: normalized, error: '해당 주소에 멀티플레이 서버(server.ts)가 없어요 (HTML 응답).' };
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (!res.ok || !data?.ok) {
        return { ok: false, normalizedUrl: normalized, error: `서버 응답 오류 (HTTP ${res.status})` };
      }
      return { ok: true, normalizedUrl: normalized };
    } catch {
      return { ok: false, normalizedUrl: normalized, error: '서버에 연결할 수 없어요. 주소와 서버 실행/HTTPS 상태를 확인해 주세요.' };
    }
  }

  private async probeBackend(force = false): Promise<boolean> {
    if (!this.hasBackendEndpoint()) {
      this.backendUnavailable = true;
      this.probeChecked = true;
      this.lastProbeAt = Date.now();
      return false;
    }
    if (!force && this.probeChecked) {
      if (!this.backendUnavailable) return true;
      if (Date.now() - this.lastProbeAt < 5000) return false;
    }
    if (this.probePromise) return this.probePromise;
    this.probePromise = (async () => {
      try {
        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 6000);
        const res = await fetch(this.apiUrl('/api/health'), { method: 'GET', signal: ctrl.signal });
        window.clearTimeout(timer);
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || !ct.includes('application/json')) {
          this.backendUnavailable = true;
          this.probeChecked = true;
          this.lastProbeAt = Date.now();
          return false;
        }
        const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
        this.backendUnavailable = !(data && data.ok === true);
        this.probeChecked = true;
        this.lastProbeAt = Date.now();
        return !this.backendUnavailable;
      } catch {
        this.backendUnavailable = true;
        this.probeChecked = true;
        this.lastProbeAt = Date.now();
        return false;
      } finally {
        this.probePromise = null;
      }
    })();
    return this.probePromise;
  }

  private async fetchApiJson<T>(
    path: string,
    init?: RequestInit
  ): Promise<{ kind: 'ok'; status: number; data: T } | { kind: 'api_error'; status: number; data: Record<string, unknown> } | { kind: 'no_backend' }> {
    if (!this.hasBackendEndpoint()) {
      return { kind: 'no_backend' };
    }
    if (!this.probeChecked || (this.backendUnavailable && Date.now() - this.lastProbeAt >= 5000)) {
      const ok = await this.probeBackend(true);
      if (!ok) return { kind: 'no_backend' };
    } else if (this.backendUnavailable) {
      return { kind: 'no_backend' };
    }
    try {
      const res = await fetch(this.apiUrl(path), init);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        // Static hosts (e.g. Netlify SPA rewrite or 404 HTML page) return text/html instead of JSON
        this.backendUnavailable = true;
        this.probeChecked = true;
        this.lastProbeAt = Date.now();
        return { kind: 'no_backend' };
      }
      const parsed = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== 'object') {
        this.backendUnavailable = true;
        this.probeChecked = true;
        this.lastProbeAt = Date.now();
        return { kind: 'no_backend' };
      }
      if (!res.ok) {
        return { kind: 'api_error', status: res.status, data: parsed };
      }
      this.probeChecked = true;
      this.lastProbeAt = Date.now();
      this.backendUnavailable = false;
      return { kind: 'ok', status: res.status, data: parsed as T };
    } catch {
      this.backendUnavailable = true;
      this.probeChecked = true;
      this.lastProbeAt = Date.now();
      return { kind: 'no_backend' };
    }
  }

  async ensureMultiplayerReady(
    timeoutMs = 3500
  ): Promise<{ ok: boolean; mode?: 'server' | 'builtin_p2p'; reason?: 'no_server' | 'unreachable' | 'ws_failed'; error?: string }> {
    if (this.isRemoteSocketOpen()) {
      this.deactivateBuiltinP2P();
      return { ok: true, mode: 'server' };
    }
    if (!this.hasBackendEndpoint()) {
      this.activateBuiltinP2P();
      return { ok: true, mode: 'builtin_p2p' };
    }
    const healthy = await this.probeBackend(true);
    if (!healthy) {
      this.activateBuiltinP2P();
      return { ok: true, mode: 'builtin_p2p' };
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socketRetryCount = 0;
    this.connectSocket();
    if (this.isRemoteSocketOpen()) {
      this.deactivateBuiltinP2P();
      return { ok: true, mode: 'server' };
    }
    return await new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.socketStateListeners.delete(listener);
        if (ok && this.isRemoteSocketOpen()) {
          this.deactivateBuiltinP2P();
          resolve({ ok: true, mode: 'server' });
        } else {
          this.activateBuiltinP2P();
          resolve({ ok: true, mode: 'builtin_p2p' });
        }
      };
      const listener = (ready: boolean) => {
        if (ready && this.isRemoteSocketOpen()) done(true);
      };
      this.socketStateListeners.add(listener);
      const timer = window.setTimeout(() => done(this.isRemoteSocketOpen()), timeoutMs);
    });
  }

  private setToken(next: string | null): void {
    this.token = next;
    try {
      if (typeof localStorage !== 'undefined') {
        if (next) {
          localStorage.setItem('gunevo_session_token', next);
        } else {
          localStorage.removeItem('gunevo_session_token');
        }
      }
    } catch {
      // ignore
    }
  }

  getToken(): string | null {
    return this.token;
  }

  getMyPeerId(): string {
    return this.myPeerId;
  }

  private isRemoteSocketOpen(): boolean {
    return this.wsConnected && this.ws?.readyState === WebSocket.OPEN;
  }

  isSocketReady(): boolean {
    return this.isRemoteSocketOpen() || Boolean(this.p2pActive && this.p2pHost?.isRunning());
  }

  onAdminEvent(fn: AdminEventListener): () => void {
    this.adminListeners.add(fn);
    return () => this.adminListeners.delete(fn);
  }

  onPvpEvent(fn: PvpEventListener): () => void {
    this.pvpListeners.add(fn);
    return () => this.pvpListeners.delete(fn);
  }

  private emitAdminEvent(ev: AdminEvent): void {
    for (const fn of this.adminListeners) fn(ev);
  }

  private emitPvpEvent(ev: PvpEvent): void {
    for (const fn of this.pvpListeners) fn(ev);
  }

  connectSocket(): void {
    if (!this.hasBackendEndpoint()) {
      this.activateBuiltinP2P();
      return;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (!this.probeChecked || this.backendUnavailable) {
      const canRetryProbe = !this.probeChecked || Date.now() - this.lastProbeAt >= 5000;
      if (!canRetryProbe) {
        this.activateBuiltinP2P();
        return;
      }
      void this.probeBackend(true).then((ok) => {
        if (ok) this.connectSocket();
        else this.activateBuiltinP2P();
      });
      return;
    }

    const url = this.wsUrl();
    if (!url) {
      this.activateBuiltinP2P();
      return;
    }
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.activateBuiltinP2P();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.deactivateBuiltinP2P();
      this.everOpenedSocket = true;
      this.socketRetryCount = 0;
      this.wsConnected = true;
      this.lobbyJoinedOnSocket = false;
      this.notifySocketState(true);
      if (this.token && !isLocalToken(this.token)) {
        ws.send(JSON.stringify({ type: 'auth', token: this.token }));
      }
      if (this.lobbyJoined) {
        this.lobbyJoinedOnSocket = true;
        ws.send(JSON.stringify({ type: 'join', room: 'lobby', presence: this.lobbyPresence }));
      }
      if (this.activeRoom) {
        ws.send(JSON.stringify({ type: 'join', room: this.activeRoom, presence: this.roomPresence }));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          peer?: string;
          room?: string;
          by?: string;
          byNick?: string;
          message?: string;
          reason?: string;
          role?: UserRole;
          save?: SaveData;
          ts?: number;
          peers?: Array<{
            peer: string;
            by: string | null;
            presence: PeerPresence;
            updatedAt: number;
          }>;
        };
        if (msg.type === 'welcome' && msg.peer) {
          this.myPeerId = msg.peer;
        } else if (msg.type === 'peers' && msg.room && Array.isArray(msg.peers)) {
          const mapped: RoomPeerInfo[] = msg.peers.map((p) => ({
            peer: p.peer,
            by: p.by,
            isMe: p.peer === this.myPeerId,
            presence: p.presence || {},
            updatedAt: p.updatedAt || Date.now(),
          }));
          if (msg.room === 'lobby') {
            this.lobbyPeers = mapped;
            for (const fn of this.lobbyListeners) fn(mapped);
          } else if (msg.room === this.activeRoom) {
            this.roomPeers = mapped;
            for (const fn of this.roomListeners) fn(mapped);
          }
        } else if (msg.type === 'admin_announce' && typeof msg.message === 'string') {
          this.emitAdminEvent({
            type: 'admin_announce',
            by: msg.by || 'admin',
            byNick: msg.byNick || '관리자',
            message: msg.message,
            ts: msg.ts || Date.now(),
          });
        } else if (msg.type === 'admin_sync' && msg.save) {
          this.emitAdminEvent({
            type: 'admin_sync',
            save: msg.save,
            message: msg.message,
          });
        } else if (msg.type === 'admin_kicked') {
          this.setToken(null);
          this.emitAdminEvent({
            type: 'admin_kicked',
            reason: msg.reason || '관리자에 의해 접속이 종료되었어요.',
          });
        } else if (msg.type === 'admin_role' && (msg.role === 'admin' || msg.role === 'user')) {
          this.emitAdminEvent({
            type: 'admin_role',
            role: msg.role,
            message: msg.message,
          });
        } else if (msg.type === 'admin_room_closed' && typeof msg.room === 'string') {
          this.emitAdminEvent({
            type: 'admin_room_closed',
            room: msg.room,
            reason: msg.reason || '관리자가 방을 닫았어요.',
          });
        } else if (msg.type === 'admin_ai_job' && (msg as { job?: AiDesignJob }).job) {
          this.emitAdminEvent({
            type: 'admin_ai_job',
            job: (msg as { job: AiDesignJob }).job,
          });
        } else if (msg.type === 'join_error' && typeof msg.room === 'string') {
          const errText =
            typeof (msg as { error?: string }).error === 'string'
              ? (msg as { error?: string }).error!
              : '방에 참가할 수 없어요.';
          if (this.activeRoom === msg.room) {
            this.activeRoom = null;
            this.roomPeers = [];
            this.roomPresence = {};
          }
          for (const fn of this.roomErrorListeners) fn({ room: msg.room, error: errText });
        } else if (
          (msg.type === 'pvp_move' ||
            msg.type === 'pvp_shot' ||
            msg.type === 'pvp_melee' ||
            msg.type === 'pvp_damaged' ||
            msg.type === 'pvp_kill' ||
            msg.type === 'coop_bots' ||
            msg.type === 'room_chat') &&
          msg.room === this.activeRoom
        ) {
          this.emitPvpEvent(msg as unknown as PvpEvent);
        }
      } catch {
        // ignore invalid frames
      }
    };

    ws.onclose = () => {
      this.wsConnected = false;
      this.lobbyJoinedOnSocket = false;
      this.ws = null;
      this.notifySocketState(false);
      if (!this.hasBackendEndpoint()) {
        this.activateBuiltinP2P();
        return;
      }
      if (!this.everOpenedSocket && !this.activeRoom) {
        this.socketRetryCount++;
        if (this.socketRetryCount >= 2) {
          this.activateBuiltinP2P();
          return;
        }
      }
      const delayMs = this.socketRetryCount <= 1 ? 1800 : this.socketRetryCount === 2 ? 3200 : 5000;
      if (this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connectSocket();
        }, delayMs);
      }
    };
  }

  joinLobby(presence: PeerPresence): void {
    const prevGid = this.lobbyPresence.gid ?? null;
    const prevNk = this.lobbyPresence.nk ?? null;
    const nextGid = presence.gid ?? null;
    const nextNk = presence.nk ?? null;
    const changed = prevGid !== nextGid || prevNk !== nextNk;
    this.lobbyJoined = true;
    this.lobbyPresence = { ...this.lobbyPresence, ...presence };
    this.p2pHost?.setUserId(nextGid || null);
    this.connectSocket();
    if (this.isRemoteSocketOpen()) {
      if (!this.lobbyJoinedOnSocket) {
        this.lobbyJoinedOnSocket = true;
        this.ws!.send(JSON.stringify({ type: 'join', room: 'lobby', presence: this.lobbyPresence }));
      } else if (changed) {
        this.ws!.send(JSON.stringify({ type: 'presence', room: 'lobby', presence: { gid: nextGid, nk: nextNk } }));
      }
    } else if (this.p2pActive) {
      this.p2pHost?.joinLobby(this.lobbyPresence);
    }
  }

  updateLobbyPresence(patch: PeerPresence): void {
    Object.assign(this.lobbyPresence, patch);
    if (patch.gid !== undefined) {
      this.p2pHost?.setUserId(patch.gid || null);
    }
    if (this.isRemoteSocketOpen() && this.lobbyJoined) {
      this.ws!.send(JSON.stringify({ type: 'presence', room: 'lobby', presence: patch }));
    } else if (this.p2pActive) {
      this.p2pHost?.updateLobbyPresence(patch);
    }
  }

  getLobbyPeers(): RoomPeerInfo[] {
    return this.lobbyPeers;
  }

  onLobbyPeers(fn: PeersListener): () => void {
    this.lobbyListeners.add(fn);
    return () => this.lobbyListeners.delete(fn);
  }

  joinRoom(code: string, presence: PeerPresence, mode: 'coop' | 'pvp' = 'coop'): void {
    if (this.activeRoom && this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'leave', room: this.activeRoom }));
    } else if (this.activeRoom && this.p2pActive) {
      this.p2pHost?.leaveRoom();
    }
    this.activeRoom = `${mode === 'pvp' ? 'p-' : 'g-'}${code}`;
    this.roomPresence = { ...presence, rmode: mode };
    this.roomPeers = [];
    this.connectSocket();
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'join', room: this.activeRoom, presence: this.roomPresence }));
    } else {
      const host = this.activateBuiltinP2P();
      host.joinRoom(this.activeRoom, this.roomPresence, mode);
    }
  }

  updateRoomPresence(patch: PeerPresence): void {
    if (!this.activeRoom) return;
    Object.assign(this.roomPresence, patch);
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'presence', room: this.activeRoom, presence: patch }));
    } else if (this.p2pActive) {
      this.p2pHost?.updateRoomPresence(patch);
    }
  }

  sendPvpMove(payload: {
    botId?: string;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    a: number;
    pitch: number;
    g: number;
    sk: string;
    au: string;
    m: string;
    gr?: string;
    hp: number;
    mx: number;
    lv: number;
    k: number;
    invuln: number;
    alive: number;
    slot: 'gun' | 'melee' | 'grenade';
    wg?: WeaponGrade | null;
    ax?: number;
    team?: PvpTeamId;
    stealth?: number;
    nk: string;
  }): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('p-')) return;
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'pvp_move', room: this.activeRoom, ...payload }));
    } else if (this.p2pActive) {
      this.p2pHost?.sendPvpMove(payload);
    }
  }

  sendPvpShot(payload: {
    botId?: string;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    c: string;
    w: number;
    kind: string;
    expl: number;
    projShape?: ProjectileShape;
    projColor?: string;
    projScale?: number;
    projSpin?: number;
    projTrail?: ProjectileTrail;
    projParts?: GunPart[];
    projTraits?: ProjectileTrait[];
    grenadeId?: string;
    grenadeFx?: 'normal' | 'shockwave' | 'redwave';
  }): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('p-')) return;
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'pvp_shot', room: this.activeRoom, ...payload }));
    } else if (this.p2pActive) {
      this.p2pHost?.sendPvpShot(payload);
    }
  }

  sendPvpMelee(payload: {
    botId?: string;
    x: number;
    y: number;
    a: number;
    range: number;
    arc: number;
    c: string;
  }): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('p-')) return;
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'pvp_melee', room: this.activeRoom, ...payload }));
    } else if (this.p2pActive) {
      this.p2pHost?.sendPvpMelee(payload);
    }
  }

  sendPvpHit(payload: {
    botId?: string;
    targetPeer: string;
    dmg: number;
    gunId: number;
    weaponSlot?: 'gun' | 'melee' | 'grenade';
    weaponId?: string;
    weaponName?: string;
    crit: number;
    kx: number;
    ky: number;
    expl: number;
  }): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('p-')) return;
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'pvp_hit', room: this.activeRoom, ...payload }));
    } else if (this.p2pActive) {
      this.p2pHost?.sendPvpHit(payload);
    }
  }

  sendPvpKill(payload: {
    botId?: string;
    killerPeer: string;
    killerNick: string;
    victimPeer?: string;
    victimNick: string;
    gunId: number;
    weaponSlot?: 'gun' | 'melee' | 'grenade';
    weaponId?: string;
    weaponName?: string;
  }): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('p-')) return;
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'pvp_kill', room: this.activeRoom, ...payload }));
    } else if (this.p2pActive) {
      this.p2pHost?.sendPvpKill(payload);
    }
  }

  sendCoopBots(
    bots: Array<{
      id: string;
      nk: string;
      x: number;
      y: number;
      pz: number;
      a: number;
      g: number;
      sk: string;
      au: string;
      m: string;
      hp: number;
      mx: number;
      lv: number;
      k: number;
      alive: number;
      slot: 'gun' | 'melee';
      wg?: WeaponGrade | null;
      stealth?: number;
    }>
  ): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('g-')) return;
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'coop_bots', room: this.activeRoom, bots }));
    } else if (this.p2pActive) {
      this.p2pHost?.sendCoopBots(bots);
    }
  }

  sendRoomChat(payload: {
    senderId?: string;
    senderNick: string;
    isAi?: boolean;
    text: string;
    color?: string;
  }): void {
    if (!this.activeRoom) return;
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'room_chat', room: this.activeRoom, ...payload }));
    } else if (this.p2pActive) {
      this.p2pHost?.sendRoomChat(payload);
    }
  }

  async requestAiBotChat(payload: {
    mode: 'pvp' | 'coop';
    teamMode?: 'ffa' | 'team';
    teamASize?: number;
    teamBSize?: number;
    teamScores?: { red: number; blue: number };
    focusTarget?: string;
    weather?: WeatherMode;
    weatherLabel?: string;
    detectRangePx?: number;
    stageName: string;
    bots: Array<{
      id: string;
      nk: string;
      sk: string;
      lv: number;
      k: number;
      deaths: number;
      gunName: string;
      alive: boolean;
      hpPct: number;
      team?: 'red' | 'blue';
      traitLabel?: string;
      isPactAlly?: boolean;
      pactPartners?: string[];
      isStealth?: boolean;
      inCombat?: boolean;
      targetNick?: string;
    }>;
    player: {
      nk: string;
      lv: number;
      k: number;
      gunName: string;
      alive: boolean;
      hpPct: number;
      team?: 'red' | 'blue';
      isStealth?: boolean;
    };
    recentChat: Array<{ sender: string; isAi: boolean; text: string }>;
    eventHint: string;
    eventDetail?: string;
  }): Promise<{
    messages?: Array<{
      botId: string;
      text: string;
      action?: { type: 'ally_player' | 'unally_player' | 'gang_up' | 'clear_gang'; targetId?: string };
    }>;
    error?: string;
  }> {
    const res = await this.fetchApiJson<{
      ok: boolean;
      messages?: Array<{
        botId: string;
        text: string;
        action?: { type: 'ally_player' | 'unally_player' | 'gang_up' | 'clear_gang'; targetId?: string };
      }>;
      error?: string;
    }>('/api/ai/bot-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.kind === 'no_backend' || res.kind === 'api_error') {
      return { messages: generateLocalAiBotChat(payload) };
    }
    const msgs = res.data.messages || [];
    return { messages: msgs };
  }

  async getOpenPvpRooms(): Promise<OpenPvpRoom[]> {
    const res = await this.fetchApiJson<{ rooms?: OpenPvpRoom[] }>('/api/rooms/pvp');
    if (res.kind !== 'ok') {
      const host = this.activateBuiltinP2P();
      return host.getOpenRooms('pvp');
    }
    return Array.isArray(res.data.rooms) ? res.data.rooms : [];
  }

  async getOpenCoopRooms(): Promise<OpenPvpRoom[]> {
    const res = await this.fetchApiJson<{ rooms?: OpenPvpRoom[] }>('/api/rooms/coop');
    if (res.kind !== 'ok') {
      const host = this.activateBuiltinP2P();
      return host.getOpenRooms('coop');
    }
    return Array.isArray(res.data.rooms) ? res.data.rooms : [];
  }

  async lookupRoom(
    code: string,
    preferMode: 'coop' | 'pvp' = 'coop'
  ): Promise<{
    exists: boolean;
    mode?: 'coop' | 'pvp';
    code?: string;
    stg?: number;
    playing?: boolean;
    count?: number;
    env?: WeatherMode;
    error?: string;
  }> {
    const res = await this.fetchApiJson<{
      exists: boolean;
      mode?: 'coop' | 'pvp';
      code?: string;
      stg?: number;
      playing?: boolean;
      count?: number;
      env?: WeatherMode;
      error?: string;
    }>(`/api/rooms/lookup/${encodeURIComponent(code)}?mode=${encodeURIComponent(preferMode)}`);

    if (res.kind === 'no_backend') {
      const host = this.activateBuiltinP2P();
      return await host.lookupRoom(code, preferMode);
    }
    if (res.kind === 'api_error') {
      return {
        exists: false,
        error: typeof res.data.error === 'string' ? res.data.error : '해당 코드의 방을 찾을 수 없어요.',
      };
    }
    if (!res.data.exists) {
      return { exists: false, error: res.data.error || '해당 코드의 방을 찾을 수 없어요.' };
    }
    return res.data;
  }

  getRoomPeers(): RoomPeerInfo[] {
    return this.roomPeers;
  }

  onRoomPeers(fn: PeersListener): () => void {
    this.roomListeners.add(fn);
    return () => this.roomListeners.delete(fn);
  }

  onRoomError(fn: (ev: { room: string; error: string }) => void): () => void {
    this.roomErrorListeners.add(fn);
    return () => this.roomErrorListeners.delete(fn);
  }

  leaveRoom(): void {
    if (this.activeRoom && this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'leave', room: this.activeRoom }));
    } else if (this.activeRoom && this.p2pActive) {
      this.p2pHost?.leaveRoom();
    }
    this.activeRoom = null;
    this.roomPeers = [];
    this.roomPresence = {};
    this.updateLobbyPresence({ rc: null, rmode: undefined });
  }

  async signup(id: string, pw: string, nick: string, save: SaveData): Promise<AuthResult> {
    const res = await this.fetchApiJson<{
      token: string;
      id: string;
      nick: string;
      role?: string;
      canClaimAdmin?: boolean;
      save: SaveData;
    }>('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, pw, nick, save }),
    });

    if (res.kind === 'no_backend') {
      const localRes = localSignup(id, pw, nick, save);
      if (localRes.error || !localRes.token) return { error: localRes.error || '계정을 만들지 못했어요.' };
      this.setToken(localRes.token);
      return {
        id: localRes.id,
        nick: localRes.nick,
        role: localRes.role,
        canClaimAdmin: localRes.canClaimAdmin,
        save: localRes.save,
      };
    }

    if (res.kind === 'api_error') {
      return { error: typeof res.data.error === 'string' ? res.data.error : '계정을 만들지 못했어요.' };
    }

    this.setToken(res.data.token);
    localMirrorAccount(res.data.id, res.data.nick, res.data.save, undefined, pw);
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'auth', token: this.token }));
    } else {
      this.connectSocket();
    }
    return {
      id: res.data.id,
      nick: res.data.nick,
      role: res.data.role === 'admin' ? 'admin' : 'user',
      canClaimAdmin: Boolean(res.data.canClaimAdmin),
      save: res.data.save,
    };
  }

  async login(id: string, pw: string): Promise<AuthResult> {
    const res = await this.fetchApiJson<{
      token: string;
      id: string;
      nick: string;
      role?: string;
      canClaimAdmin?: boolean;
      save: SaveData;
    }>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, pw }),
    });

    if (res.kind === 'no_backend') {
      const localRes = localLogin(id, pw);
      if (localRes.error || !localRes.token) return { error: localRes.error || '로그인에 실패했어요.' };
      this.setToken(localRes.token);
      return {
        id: localRes.id,
        nick: localRes.nick,
        role: localRes.role,
        canClaimAdmin: localRes.canClaimAdmin,
        save: localRes.save,
      };
    }

    if (res.kind === 'api_error') {
      return { error: typeof res.data.error === 'string' ? res.data.error : '로그인에 실패했어요.' };
    }

    this.setToken(res.data.token);
    localMirrorAccount(res.data.id, res.data.nick, res.data.save, undefined, pw);
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'auth', token: this.token }));
    } else {
      this.connectSocket();
    }
    return {
      id: res.data.id,
      nick: res.data.nick,
      role: res.data.role === 'admin' ? 'admin' : 'user',
      canClaimAdmin: Boolean(res.data.canClaimAdmin),
      save: res.data.save,
    };
  }

  async loginWithGoogleToken(payload: {
    idToken: string;
    uid: string;
    email?: string;
    nick?: string;
    save?: SaveData;
    linkedAcctId?: string;
  }): Promise<AuthResult> {
    const res = await this.fetchApiJson<{
      token: string;
      id: string;
      nick: string;
      email?: string;
      role?: string;
      canClaimAdmin?: boolean;
      save: SaveData;
    }>('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken: payload.idToken,
        nick: payload.nick,
        save: payload.save,
        linkedAcctId: payload.linkedAcctId,
      }),
    });

    if (res.kind === 'no_backend') {
      const localRes = localLoginGoogle({
        uid: payload.uid,
        email: payload.email,
        nick: payload.nick,
        save: payload.save,
        linkedAcctId: payload.linkedAcctId,
      });
      if (localRes.error || !localRes.token) {
        return { error: localRes.error || 'Google 로그인 세션 생성에 실패했어요.' };
      }
      this.setToken(localRes.token);
      return {
        id: localRes.id,
        nick: localRes.nick,
        email: localRes.email,
        role: localRes.role,
        canClaimAdmin: localRes.canClaimAdmin,
        save: localRes.save,
      };
    }

    if (res.kind === 'api_error') {
      return { error: typeof res.data.error === 'string' ? res.data.error : 'Google 로그인 인증에 실패했어요.' };
    }

    this.setToken(res.data.token);
    localMirrorAccount(res.data.id, res.data.nick, res.data.save, res.data.email || payload.email);
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'auth', token: this.token }));
    } else {
      this.connectSocket();
    }
    return {
      id: res.data.id,
      nick: res.data.nick,
      email: res.data.email || payload.email,
      role: res.data.role === 'admin' ? 'admin' : 'user',
      canClaimAdmin: Boolean(res.data.canClaimAdmin),
      save: res.data.save,
    };
  }

  async restoreSession(): Promise<AuthResult | null> {
    if (!this.token) {
      // Recover if a non-logged-out local save still exists
      const recovered = localRestoreSession(null, false);
      if (recovered?.token) {
        this.setToken(recovered.token);
        return recovered;
      }
      return null;
    }
    if (isLocalToken(this.token) || !this.hasBackendEndpoint()) {
      const localRes = localRestoreSession(this.token, true);
      if (localRes?.token) this.setToken(localRes.token);
      return localRes;
    }

    const res = await this.fetchApiJson<{
      id: string;
      nick: string;
      email?: string;
      role?: string;
      canClaimAdmin?: boolean;
      save: SaveData;
    }>('/api/auth/me', {
      headers: { Authorization: `Bearer ${this.token}` },
    });

    if (res.kind === 'no_backend') {
      const localRes = localRestoreSession(this.token, true);
      if (localRes?.token) this.setToken(localRes.token);
      return localRes;
    }

    if (res.kind === 'api_error') {
      if (res.status === 403) {
        this.setToken(null);
        return null;
      }
      if (res.status === 401 || res.status === 404) {
        // Server storage may be ephemeral (e.g. Cloud Run container restart): keep permanent login locally
        const localRes = localRestoreSession(null, true);
        if (localRes?.token) {
          this.setToken(localRes.token);
          return localRes;
        }
        this.setToken(null);
      }
      return null;
    }

    localMirrorAccount(res.data.id, res.data.nick, res.data.save, res.data.email);
    if (this.isRemoteSocketOpen()) {
      this.ws!.send(JSON.stringify({ type: 'auth', token: this.token }));
    }
    return {
      id: res.data.id,
      nick: res.data.nick,
      email: res.data.email,
      role: res.data.role === 'admin' ? 'admin' : 'user',
      canClaimAdmin: Boolean(res.data.canClaimAdmin),
      save: res.data.save,
    };
  }

  async logout(): Promise<void> {
    if (this.token && isLocalToken(this.token)) {
      localLogout(this.token);
    } else if (this.token && !this.isLocalOnlyMode()) {
      try {
        await fetch(this.apiUrl('/api/auth/logout'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.token}` },
        });
      } catch {
        // ignore network error on logout
      }
    }
    this.setToken(null);
    this.leaveRoom();
    this.updateLobbyPresence({ gid: null, nk: null });
  }

  async changePassword(oldPw: string, newPw: string, acctId?: string): Promise<string> {
    if (!this.token) return '로그인이 필요해요.';
    if (isLocalToken(this.token) || this.isLocalOnlyMode()) {
      return localChangePassword(this.token, oldPw, newPw);
    }
    const res = await this.fetchApiJson<{ ok: boolean }>('/api/auth/password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ oldPw, newPw }),
    });
    if (res.kind === 'no_backend') return localChangePassword(this.token, oldPw, newPw);
    if (res.kind === 'api_error') {
      return typeof res.data.error === 'string' ? res.data.error : '비밀번호 변경 실패';
    }
    if (acctId) {
      localSyncMirroredPassword(acctId, newPw);
    }
    return '';
  }

  async refreshAccount(): Promise<AuthResult | null> {
    if (!this.token) return null;
    if (isLocalToken(this.token) || this.isLocalOnlyMode()) {
      return localRestoreSession(this.token);
    }
    const res = await this.fetchApiJson<{
      id: string;
      nick: string;
      role?: string;
      canClaimAdmin?: boolean;
      save: SaveData;
    }>('/api/auth/me', {
      headers: { Authorization: `Bearer ${this.token}` },
    });
    if (res.kind === 'no_backend') return localRestoreSession(this.token);
    if (res.kind !== 'ok') return null;
    return {
      id: res.data.id,
      nick: res.data.nick,
      role: res.data.role === 'admin' ? 'admin' : 'user',
      canClaimAdmin: Boolean(res.data.canClaimAdmin),
      save: res.data.save,
    };
  }

  async saveToServer(nick: string, save: SaveData): Promise<boolean> {
    if (!this.token) return false;
    if (save.acct) {
      localMirrorAccount(save.acct, nick, save);
    }
    if (isLocalToken(this.token) || this.isLocalOnlyMode()) {
      return localSaveAccount(this.token, nick, save);
    }
    const res = await this.fetchApiJson<{ ok: boolean }>('/api/account/save', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ nick, save }),
    });
    if (res.kind === 'no_backend') return localSaveAccount(this.token, nick, save);
    return res.kind === 'ok';
  }

  async forgeWeapon(weaponKey: string): Promise<{
    ok?: boolean;
    weaponKey?: string;
    grade?: WeaponGrade;
    cost?: number;
    coins?: number;
    gunGrades?: Record<string, WeaponGrade>;
    dailyMissions?: DailyMissionState;
    error?: string;
  }> {
    if (!this.token) {
      return { error: '로그인 후 대장간 강화를 이용할 수 있어요.' };
    }
    if (isLocalToken(this.token) || this.isLocalOnlyMode()) {
      return localForgeWeapon(this.token, weaponKey);
    }
    const res = await this.fetchApiJson<{
      ok?: boolean;
      weaponKey?: string;
      grade?: WeaponGrade;
      cost?: number;
      coins?: number;
      gunGrades?: Record<string, WeaponGrade>;
      dailyMissions?: DailyMissionState;
    }>('/api/account/forge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ weaponKey }),
    });
    if (res.kind === 'no_backend') return localForgeWeapon(this.token, weaponKey);
    if (res.kind === 'api_error') {
      return { error: typeof res.data.error === 'string' ? res.data.error : '대장간 강화에 실패했어요.' };
    }
    return res.data;
  }

  async claimDailyMissions(payload: { missionId?: string; claimAll?: boolean }): Promise<{
    ok?: boolean;
    earnedCoins?: number;
    earnedXp?: number;
    coins?: number;
    accountXp?: number;
    dailyMissions?: DailyMissionState;
    error?: string;
  }> {
    if (!this.token) {
      return { error: '로그인 후 보상을 수령할 수 있어요.' };
    }
    if (isLocalToken(this.token) || this.isLocalOnlyMode()) {
      return localClaimDailyMissions(this.token, payload);
    }
    const res = await this.fetchApiJson<{
      ok?: boolean;
      earnedCoins?: number;
      earnedXp?: number;
      coins?: number;
      accountXp?: number;
      dailyMissions?: DailyMissionState;
    }>('/api/account/missions/claim', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.kind === 'no_backend') return localClaimDailyMissions(this.token, payload);
    if (res.kind === 'api_error') {
      return { error: typeof res.data.error === 'string' ? res.data.error : '일일 미션 보상을 받지 못했어요.' };
    }
    return res.data;
  }

  async lookupProfile(id: string): Promise<{ exists: boolean; id?: string; nick?: string }> {
    if (this.isLocalOnlyMode()) {
      return localLookupProfile(id);
    }
    const res = await this.fetchApiJson<{ exists: boolean; id?: string; nick?: string }>(
      `/api/account/profile/${encodeURIComponent(id)}`
    );
    if (res.kind === 'no_backend') return localLookupProfile(id);
    if (res.kind !== 'ok') return { exists: false };
    return res.data;
  }

  // --- Admin API Helpers ---

  private async adminReq<T>(url: string, options: RequestInit = {}): Promise<{ data?: T; error?: string; noBackend?: boolean }> {
    if (!this.token) return { error: '로그인이 필요해요.' };
    if (isLocalToken(this.token) || !this.hasBackendEndpoint()) {
      return { noBackend: true };
    }
    const res = await this.fetchApiJson<T>(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
        ...(options.headers || {}),
      },
    });
    if (res.kind === 'no_backend') return { noBackend: true };
    if (res.kind === 'api_error') {
      return { error: typeof res.data.error === 'string' ? res.data.error : `요청 실패 (${res.status})` };
    }
    return { data: res.data };
  }

  async getAdminConfig(): Promise<{ adminId?: string; adminEmail?: string; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; adminId: string; adminEmail: string }>('/api/admin/config', { method: 'GET' });
    if (res.noBackend) return localGetAdminConfig(this.token);
    return res.error ? { error: res.error } : { adminId: res.data?.adminId, adminEmail: res.data?.adminEmail };
  }

  async updateAdminConfig(payload: { adminId?: string; adminEmail?: string; password?: string }): Promise<{ ok?: boolean; error?: string }> {
    const res = await this.adminReq<{ ok: boolean }>('/api/admin/config', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.noBackend) return localUpdateAdminConfig(this.token, payload);
    return res.error ? { error: res.error } : { ok: res.data?.ok };
  }

  async claimAdmin(): Promise<{ ok?: boolean; error?: string }> {
    const res = await this.adminReq<{ ok: boolean }>('/api/admin/claim', { method: 'POST', body: '{}' });
    if (res.noBackend) return localClaimAdmin(this.token);
    return res.error ? { error: res.error } : { ok: true };
  }

  async getAdminOverview(): Promise<{ data?: AdminOverview; error?: string }> {
    const res = await this.adminReq<AdminOverview>('/api/admin/overview', { method: 'GET' });
    if (res.noBackend) return localGetAdminOverview(this.token);
    return res;
  }

  async sendAdminAnnounce(message: string): Promise<{ sent?: number; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; sent: number }>('/api/admin/announce', {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
    if (res.noBackend) return { sent: 1 };
    return res.error ? { error: res.error } : { sent: res.data?.sent ?? 0 };
  }

  async adminSetCoins(id: string, payload: { delta?: number; set?: number }): Promise<{ coins?: number; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; coins: number }>(`/api/admin/users/${encodeURIComponent(id)}/coins`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.noBackend) return localAdminSetCoins(this.token, id, payload);
    return res.error ? { error: res.error } : { coins: res.data?.coins };
  }

  async adminUnlockAll(id: string): Promise<{ ok?: boolean; error?: string }> {
    const res = await this.adminReq<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/unlock-all`, {
      method: 'POST',
      body: '{}',
    });
    if (res.noBackend) return localAdminUnlockAll(this.token, id);
    return res.error ? { error: res.error } : { ok: true };
  }

  async adminLockAll(id: string): Promise<{ ok?: boolean; error?: string }> {
    const res = await this.adminReq<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/lock-all`, {
      method: 'POST',
      body: '{}',
    });
    if (res.noBackend) return localAdminLockAll(this.token, id);
    return res.error ? { error: res.error } : { ok: true };
  }

  async adminKickUser(id: string, reason?: string): Promise<{ kicked?: number; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; kicked: number }>(`/api/admin/users/${encodeURIComponent(id)}/kick`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    if (res.noBackend) return { kicked: 0 };
    return res.error ? { error: res.error } : { kicked: res.data?.kicked ?? 0 };
  }

  async adminBanUser(id: string, banned: boolean, reason?: string): Promise<{ banned?: boolean; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; banned: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/ban`, {
      method: 'POST',
      body: JSON.stringify({ banned, reason }),
    });
    if (res.noBackend) return localAdminBanUser(this.token, id, banned, reason);
    return res.error ? { error: res.error } : { banned: res.data?.banned };
  }

  async adminSetRole(id: string, role: UserRole): Promise<{ role?: UserRole; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; role: UserRole }>(`/api/admin/users/${encodeURIComponent(id)}/role`, {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    if (res.noBackend) return localAdminSetRole(this.token, id, role);
    return res.error ? { error: res.error } : { role: res.data?.role };
  }

  async adminCloseRoom(room: string): Promise<{ ok?: boolean; error?: string }> {
    const res = await this.adminReq<{ ok: boolean }>(`/api/admin/rooms/${encodeURIComponent(room)}/close`, {
      method: 'POST',
      body: '{}',
    });
    if (res.noBackend) return { ok: true };
    return res.error ? { error: res.error } : { ok: true };
  }

  async getAiDesignJobs(): Promise<{ jobs?: AiDesignJob[]; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; jobs: AiDesignJob[] }>('/api/admin/ai-jobs', {
      method: 'GET',
    });
    if (res.noBackend) return localGetAiDesignJobs(this.token);
    return res.error ? { error: res.error } : { jobs: res.data?.jobs || [] };
  }

  async startAiDesignJob(payload: {
    targetUserId?: string;
    gunName: string;
    details: string;
    projectileDetails?: string;
    projShape?: ProjectileShape;
    projTraits?: ProjectileTrait[];
    projTraitDetails?: string;
    projGrenadeId?: string;
    count?: number;
    attempt?: number;
    autoGrant?: boolean;
    autoEquip?: boolean;
  }): Promise<{ job?: AiDesignJob; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; job: AiDesignJob }>('/api/admin/ai-design-jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.noBackend) return localStartAiDesignJob(this.token, payload);
    return res.error ? { error: res.error } : { job: res.data?.job };
  }

  async grantAiDesignJob(
    jobId: string,
    payload: { targetUserId?: string; prompt?: string; autoEquip?: boolean; gunCid?: string; grantAll?: boolean }
  ): Promise<{ gun?: CustomGunDef; guns?: CustomGunDef[]; job?: AiDesignJob; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; gun: CustomGunDef; guns?: CustomGunDef[]; job: AiDesignJob }>(
      `/api/admin/ai-jobs/${encodeURIComponent(jobId)}/grant`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (res.noBackend) return localGrantAiDesignJob(this.token, jobId, payload);
    return res.error ? { error: res.error } : { gun: res.data?.gun, guns: res.data?.guns, job: res.data?.job };
  }

  async deleteAiDesignJob(jobId: string): Promise<{ jobs?: AiDesignJob[]; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; jobs: AiDesignJob[] }>(
      `/api/admin/ai-jobs/${encodeURIComponent(jobId)}/delete`,
      {
        method: 'POST',
        body: '{}',
      }
    );
    if (res.noBackend) return localDeleteAiDesignJob(this.token, jobId);
    return res.error ? { error: res.error } : { jobs: res.data?.jobs };
  }

  async adminDesignCustomGun(payload: {
    targetUserId?: string;
    gunName: string;
    details: string;
    projectileDetails?: string;
    projShape?: ProjectileShape;
    projTraits?: ProjectileTrait[];
    projTraitDetails?: string;
    projGrenadeId?: string;
    attempt?: number;
  }): Promise<{ gun?: CustomGunDef; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; gun: CustomGunDef }>('/api/admin/ai-design-gun', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.noBackend) return localAdminDesignGun(this.token, payload);
    return res.error ? { error: res.error } : { gun: res.data?.gun };
  }

  async adminGrantCustomGun(
    id: string,
    payload: { gun: CustomGunDef; prompt?: string; autoEquip?: boolean; jobId?: string }
  ): Promise<{ gun?: CustomGunDef; error?: string }> {
    const res = await this.adminReq<{ ok: boolean; gun: CustomGunDef }>(
      `/api/admin/users/${encodeURIComponent(id)}/custom-guns`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (res.noBackend) return localAdminGrantCustomGun(this.token, id, payload);
    return res.error ? { error: res.error } : { gun: res.data?.gun };
  }

  async adminDeleteCustomGun(id: string, cid: string): Promise<{ ok?: boolean; error?: string }> {
    const res = await this.adminReq<{ ok: boolean }>(
      `/api/admin/users/${encodeURIComponent(id)}/custom-guns/${encodeURIComponent(cid)}/delete`,
      {
        method: 'POST',
        body: '{}',
      }
    );
    if (res.noBackend) return localAdminDeleteCustomGun(this.token, id, cid);
    return res.error ? { error: res.error } : { ok: true };
  }
}

export const net = new MultiplayerClient();
