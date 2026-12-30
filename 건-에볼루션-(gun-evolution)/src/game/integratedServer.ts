import type { OpenPvpRoom, PvpEvent } from './net';
import type { WeaponGrade } from './progression';
import type { PeerPresence, RoomPeerInfo, WeatherMode } from './types';

function validEnv(v: unknown): WeatherMode | undefined {
  return v === 'clear' || v === 'rain' || v === 'evening' || v === 'night' || v === 'fog' ? v : undefined;
}

// Verified public WebTorrent signaling trackers for zero-config cross-computer P2P WebRTC handshakes
const P2P_TRACKERS = [
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.webtorrent.dev',
] as const;

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const LOBBY_TOPIC = 'gunevo-lobby-v1';
const BROADCAST_CHANNEL_NAME = 'gunevo-p2p-v1';
const ROOM_AD_TTL_MS = 18_000;
const PEER_TTL_MS = 16_000;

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

function randomAsciiHex(byteLen: number): string {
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

// Pure-JS SHA-256 -> first 20 pure-ASCII hex chars for valid 20-byte WebTorrent info_hash in all origins (http/https/file)
function topicToInfoHash20(topic: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < topic.length; i++) {
    let code = topic.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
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
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0'))
    .join('')
    .slice(0, 20);
}

function clampNum(v: unknown, min: number, max: number, fb: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;
}

function cleanNick(v: unknown, fb = '플레이어'): string {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, 20) : fb;
}

function isValidGrade(v: unknown): v is WeaponGrade {
  return v === '1G' || v === '2G' || v === '3G' || v === 'FG';
}

interface SwarmConnEntry {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  remotePeerId: string;
  makingOffer: boolean;
}

class P2PSwarm {
  readonly topic: string;
  readonly infoHash: string;
  readonly myPeerId: string;
  private onPacket: (fromPeer: string, payload: Record<string, unknown>) => void;
  private onPeerOpened: (remotePeerId: string) => void;
  private onPeerClosed: (remotePeerId: string) => void;

  private trackers: WebSocket[] = [];
  private conns = new Map<string, SwarmConnEntry>();
  private offerPool = new Map<string, RTCPeerConnection>();
  private announceTimer: number | null = null;
  private closed = false;

  constructor(
    topic: string,
    myPeerId: string,
    handlers: {
      onPacket: (fromPeer: string, payload: Record<string, unknown>) => void;
      onPeerOpened?: (remotePeerId: string) => void;
      onPeerClosed?: (remotePeerId: string) => void;
    }
  ) {
    this.topic = topic;
    this.infoHash = topicToInfoHash20(topic);
    this.myPeerId = myPeerId;
    this.onPacket = handlers.onPacket;
    this.onPeerOpened = handlers.onPeerOpened || (() => {});
    this.onPeerClosed = handlers.onPeerClosed || (() => {});
    this.start();
  }

  private start(): void {
    if (typeof WebSocket === 'undefined' || typeof RTCPeerConnection === 'undefined') return;
    for (const url of P2P_TRACKERS) {
      this.connectTracker(url);
    }
    this.announceTimer = window.setInterval(() => {
      if (this.closed) return;
      void this.announceAll();
    }, 12_000);
  }

  private connectTracker(url: string): void {
    if (this.closed) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      return;
    }
    this.trackers.push(ws);

    ws.onopen = () => {
      if (this.closed) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        return;
      }
      void this.sendAnnounce(ws);
    };

    ws.onmessage = (ev) => {
      if (this.closed) return;
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        if (msg.info_hash !== this.infoHash) return;
        const fromPeer = typeof msg.peer_id === 'string' ? msg.peer_id : '';
        if (!fromPeer || fromPeer === this.myPeerId) return;

        if (msg.offer && typeof msg.offer === 'object' && typeof msg.offer_id === 'string') {
          void this.handleIncomingOffer(ws, fromPeer, msg.offer_id, msg.offer as RTCSessionDescriptionInit);
        } else if (msg.answer && typeof msg.answer === 'object' && typeof msg.offer_id === 'string') {
          void this.handleIncomingAnswer(fromPeer, msg.offer_id, msg.answer as RTCSessionDescriptionInit);
        }
      } catch {
        // ignore invalid signaling messages
      }
    };

    ws.onclose = () => {
      this.trackers = this.trackers.filter((w) => w !== ws);
      if (!this.closed) {
        window.setTimeout(() => {
          if (!this.closed) this.connectTracker(url);
        }, 6_000);
      }
    };
  }

  private async announceAll(): Promise<void> {
    for (const ws of [...this.trackers]) {
      if (ws.readyState === WebSocket.OPEN) {
        await this.sendAnnounce(ws);
      }
    }
  }

  private waitIceComplete(pc: RTCPeerConnection, timeoutMs = 1800): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        pc.removeEventListener('icecandidate', onCand);
        resolve();
      };
      const onState = () => {
        if (pc.iceGatheringState === 'complete') done();
      };
      const onCand = (ev: RTCPeerConnectionIceEvent) => {
        if (!ev.candidate) done();
      };
      pc.addEventListener('icegatheringstatechange', onState);
      pc.addEventListener('icecandidate', onCand);
      const timer = window.setTimeout(done, timeoutMs);
    });
  }

  private wireDataChannel(remotePeerId: string, dc: RTCDataChannel, pc: RTCPeerConnection): void {
    const existing = this.conns.get(remotePeerId);
    if (existing && existing.pc !== pc) {
      try {
        existing.dc?.close();
        existing.pc.close();
      } catch {
        // ignore
      }
    }
    const entry: SwarmConnEntry = { pc, dc, remotePeerId, makingOffer: false };
    this.conns.set(remotePeerId, entry);

    dc.onopen = () => {
      if (this.closed) return;
      this.onPeerOpened(remotePeerId);
    };

    dc.onmessage = (ev) => {
      if (this.closed) return;
      try {
        const payload = JSON.parse(String(ev.data)) as Record<string, unknown>;
        if (payload && typeof payload === 'object') {
          this.onPacket(remotePeerId, payload);
        }
      } catch {
        // ignore
      }
    };

    const cleanup = () => {
      const cur = this.conns.get(remotePeerId);
      if (cur && cur.pc === pc) {
        this.conns.delete(remotePeerId);
        this.onPeerClosed(remotePeerId);
      }
    };

    dc.onclose = cleanup;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        cleanup();
      }
    };
  }

  private async sendAnnounce(ws: WebSocket): Promise<void> {
    if (this.closed || ws.readyState !== WebSocket.OPEN) return;
    try {
      // Keep max 2 pending offers when fewer than 6 peers connected
      const offers: Array<{ offer_id: string; offer: { type: 'offer'; sdp: string } }> = [];
      if (this.conns.size < 8 && this.offerPool.size < 3) {
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        const dc = pc.createDataChannel('gunevo', { ordered: false, maxRetransmits: 2 });
        const offerId = `o${randomAsciiHex(9)}`;
        this.offerPool.set(offerId, pc);

        dc.onopen = () => {
          // Remote ID will be learned on answer or first packet
        };
        pc.ondatachannel = (ev) => {
          const rid = (pc as unknown as { __remotePeer?: string }).__remotePeer;
          if (rid) this.wireDataChannel(rid, ev.channel, pc);
        };
        // Also attach early message handler until remote ID is linked
        (pc as unknown as { __dc?: RTCDataChannel }).__dc = dc;

        const desc = await pc.createOffer();
        await pc.setLocalDescription(desc);
        await this.waitIceComplete(pc, 1200);
        const sdp = pc.localDescription?.sdp || desc.sdp || '';
        offers.push({ offer_id: offerId, offer: { type: 'offer', sdp } });

        // Clean up unused offer after 25s
        window.setTimeout(() => {
          const pending = this.offerPool.get(offerId);
          if (pending === pc) {
            this.offerPool.delete(offerId);
            try {
              pc.close();
            } catch {
              // ignore
            }
          }
        }, 25_000);
      }

      if (this.closed || ws.readyState !== WebSocket.OPEN) return;
      ws.send(
        JSON.stringify({
          action: 'announce',
          info_hash: this.infoHash,
          peer_id: this.myPeerId,
          numwant: 8,
          uploaded: 0,
          downloaded: 0,
          left: 1,
          ...(offers.length > 0 ? { offers } : {}),
        })
      );
    } catch {
      // ignore announce error
    }
  }

  private async handleIncomingOffer(
    ws: WebSocket,
    fromPeer: string,
    offerId: string,
    offer: RTCSessionDescriptionInit
  ): Promise<void> {
    if (this.closed || this.conns.has(fromPeer)) return;
    try {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pc.ondatachannel = (ev) => {
        this.wireDataChannel(fromPeer, ev.channel, pc);
      };
      await pc.setRemoteDescription(offer);
      const ans = await pc.createAnswer();
      await pc.setLocalDescription(ans);
      await this.waitIceComplete(pc, 1200);
      const sdp = pc.localDescription?.sdp || ans.sdp || '';
      if (this.closed || ws.readyState !== WebSocket.OPEN) {
        pc.close();
        return;
      }
      ws.send(
        JSON.stringify({
          action: 'announce',
          info_hash: this.infoHash,
          peer_id: this.myPeerId,
          to_peer_id: fromPeer,
          offer_id: offerId,
          answer: { type: 'answer', sdp },
        })
      );
    } catch {
      // ignore
    }
  }

  private async handleIncomingAnswer(
    fromPeer: string,
    offerId: string,
    answer: RTCSessionDescriptionInit
  ): Promise<void> {
    const pc = this.offerPool.get(offerId);
    if (!pc || this.closed) return;
    this.offerPool.delete(offerId);
    if (this.conns.has(fromPeer)) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      return;
    }
    try {
      (pc as unknown as { __remotePeer?: string }).__remotePeer = fromPeer;
      const dc = (pc as unknown as { __dc?: RTCDataChannel }).__dc;
      if (dc) {
        this.wireDataChannel(fromPeer, dc, pc);
      }
      await pc.setRemoteDescription(answer);
    } catch {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
  }

  broadcast(payload: Record<string, unknown>): void {
    if (this.closed) return;
    const raw = JSON.stringify(payload);
    for (const entry of this.conns.values()) {
      if (entry.dc && entry.dc.readyState === 'open') {
        try {
          entry.dc.send(raw);
        } catch {
          // ignore
        }
      }
    }
  }

  sendTo(targetPeerId: string, payload: Record<string, unknown>): boolean {
    if (this.closed) return false;
    const entry = this.conns.get(targetPeerId);
    if (entry?.dc && entry.dc.readyState === 'open') {
      try {
        entry.dc.send(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  destroy(): void {
    this.closed = true;
    if (this.announceTimer !== null) {
      window.clearInterval(this.announceTimer);
      this.announceTimer = null;
    }
    for (const ws of this.trackers) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    this.trackers = [];
    for (const pc of this.offerPool.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    this.offerPool.clear();
    for (const entry of this.conns.values()) {
      try {
        entry.dc?.close();
        entry.pc.close();
      } catch {
        // ignore
      }
    }
    this.conns.clear();
  }
}

interface RoomAdRecord extends OpenPvpRoom {
  mode: 'coop' | 'pvp';
  hostPeer: string;
  updatedAt: number;
}

interface P2PRoomMember {
  peer: string;
  by: string | null;
  presence: PeerPresence;
  updatedAt: number;
}

export interface IntegratedServerCallbacks {
  onWelcome: (peerId: string) => void;
  onLobbyPeers: (peers: RoomPeerInfo[]) => void;
  onRoomPeers: (room: string, peers: RoomPeerInfo[]) => void;
  onPvpEvent: (ev: PvpEvent) => void;
  onStateChange?: (ready: boolean) => void;
}

/**
 * Minecraft-style built-in integrated game server:
 * Works zero-config across tabs (BroadcastChannel) and across computers/apps/web (WebRTC P2P mesh via WebTorrent WSS signaling).
 */
export class IntegratedGameNetwork {
  readonly myPeerId = `GE${randomAsciiHex(9)}`; // 20 ASCII chars
  private callbacks: IntegratedServerCallbacks;
  private started = false;
  private bc: BroadcastChannel | null = null;
  private lobbySwarm: P2PSwarm | null = null;
  private roomSwarm: P2PSwarm | null = null;
  private heartbeatTimer: number | null = null;

  private myUserId: string | null = null;
  private lobbyJoined = false;
  private lobbyPresence: PeerPresence = {};
  private lobbyPeerMap = new Map<string, P2PRoomMember>();
  private openRoomsMap = new Map<string, RoomAdRecord>();

  private activeRoom: string | null = null;
  private activeMode: 'coop' | 'pvp' = 'coop';
  private roomPresence: PeerPresence = {};
  private roomPeerMap = new Map<string, P2PRoomMember>();
  private lastLobbySig = '';
  private lastRoomSig = '';

  constructor(callbacks: IntegratedServerCallbacks) {
    this.callbacks = callbacks;
  }

  isRunning(): boolean {
    return this.started;
  }

  setUserId(userId: string | null): void {
    this.myUserId = userId;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.callbacks.onWelcome(this.myPeerId);

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        this.bc.onmessage = (ev) => {
          const data = ev.data as Record<string, unknown> | null;
          if (!data || typeof data !== 'object') return;
          const fromPeer = typeof data._from === 'string' ? data._from : '';
          if (!fromPeer || fromPeer === this.myPeerId) return;
          this.handleIncomingPacket(fromPeer, data);
        };
      } catch {
        this.bc = null;
      }
    }

    this.lobbySwarm = new P2PSwarm(LOBBY_TOPIC, this.myPeerId, {
      onPacket: (fromPeer, payload) => this.handleIncomingPacket(fromPeer, payload),
      onPeerOpened: () => {
        if (this.lobbyJoined) this.broadcastLobbyBeat();
      },
    });

    this.heartbeatTimer = window.setInterval(() => {
      if (!this.started) return;
      this.pruneStale();
      if (this.lobbyJoined) this.broadcastLobbyBeat();
      if (this.activeRoom) this.broadcastRoomPresence();
    }, 2_600);

    this.callbacks.onStateChange?.(true);
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    this.leaveRoom();
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.lobbySwarm?.destroy();
    this.lobbySwarm = null;
    try {
      this.bc?.close();
    } catch {
      // ignore
    }
    this.bc = null;
    this.lobbyPeerMap.clear();
    this.openRoomsMap.clear();
    this.callbacks.onStateChange?.(false);
  }

  private emitChannel(payload: Record<string, unknown>, targetSwarm?: P2PSwarm | null): void {
    const stamped = { ...payload, _from: this.myPeerId };
    if (this.bc) {
      try {
        this.bc.postMessage(stamped);
      } catch {
        // ignore
      }
    }
    (targetSwarm || this.lobbySwarm)?.broadcast(stamped);
  }

  private sendRoomPacket(payload: Record<string, unknown>, targetPeerId?: string): void {
    const stamped = { ...payload, _from: this.myPeerId };
    if (this.bc) {
      try {
        this.bc.postMessage(stamped);
      } catch {
        // ignore
      }
    }
    if (targetPeerId && this.roomSwarm?.sendTo(targetPeerId, stamped)) {
      return;
    }
    this.roomSwarm?.broadcast(stamped);
  }

  joinLobby(presence: PeerPresence): void {
    this.start();
    this.lobbyJoined = true;
    this.lobbyPresence = { ...this.lobbyPresence, ...presence };
    this.lobbyPeerMap.set(this.myPeerId, {
      peer: this.myPeerId,
      by: this.myUserId,
      presence: { ...this.lobbyPresence },
      updatedAt: Date.now(),
    });
    this.emitLobbyPeers();
    this.broadcastLobbyBeat();
  }

  updateLobbyPresence(patch: PeerPresence): void {
    Object.assign(this.lobbyPresence, patch);
    if (!this.started) return;
    this.lobbyPeerMap.set(this.myPeerId, {
      peer: this.myPeerId,
      by: this.myUserId,
      presence: { ...this.lobbyPresence },
      updatedAt: Date.now(),
    });
    this.emitLobbyPeers();
    this.broadcastLobbyBeat();
  }

  private broadcastLobbyBeat(): void {
    if (!this.started) return;
    this.emitChannel(
      {
        t: 'lobby_presence',
        by: this.myUserId,
        presence: this.lobbyPresence,
      },
      this.lobbySwarm
    );
    if (this.activeRoom && this.isMyPeerHost()) {
      const code = this.activeRoom.slice(2);
      const stg =
        typeof this.roomPresence.stg === 'number' && Number.isFinite(this.roomPresence.stg)
          ? Math.max(1, Math.min(15, Math.floor(this.roomPresence.stg)))
          : 1;
      const ad: RoomAdRecord = {
        room: this.activeRoom,
        code,
        mode: this.activeMode,
        count: Math.max(1, this.roomPeerMap.size),
        hostNick: cleanNick(this.roomPresence.nk, this.myUserId || '방장'),
        hostPeer: this.myPeerId,
        stg,
        playing: this.roomPresence.st === 'play',
        ...(this.roomPresence.tm === 'team' || this.roomPresence.tm === 'ffa' ? { tm: this.roomPresence.tm } : {}),
        ...(typeof this.roomPresence.tA === 'number' ? { tA: Math.max(1, Math.min(10, Math.floor(this.roomPresence.tA))) } : {}),
        ...(typeof this.roomPresence.tB === 'number' ? { tB: Math.max(1, Math.min(10, Math.floor(this.roomPresence.tB))) } : {}),
        ...(validEnv(this.roomPresence.env) ? { env: validEnv(this.roomPresence.env) } : {}),
        updatedAt: Date.now(),
      };
      this.openRoomsMap.set(this.activeRoom, ad);
      this.emitChannel({ t: 'room_ad', ad }, this.lobbySwarm);
    }
  }

  joinRoom(roomName: string, presence: PeerPresence, mode: 'coop' | 'pvp'): void {
    this.start();
    if (this.activeRoom && this.activeRoom !== roomName) {
      this.leaveRoom();
    }
    this.activeRoom = roomName;
    this.activeMode = mode;
    this.roomPresence = { ...presence, rmode: mode };
    this.roomPeerMap.clear();
    this.lastRoomSig = '';
    this.roomPeerMap.set(this.myPeerId, {
      peer: this.myPeerId,
      by: this.myUserId,
      presence: { ...this.roomPresence },
      updatedAt: Date.now(),
    });

    this.roomSwarm?.destroy();
    this.roomSwarm = new P2PSwarm(`gunevo-room-${roomName}`, this.myPeerId, {
      onPacket: (fromPeer, payload) => this.handleIncomingPacket(fromPeer, payload),
      onPeerOpened: () => this.broadcastRoomPresence(),
      onPeerClosed: (remotePeer) => {
        if (this.roomPeerMap.delete(remotePeer)) {
          this.ensureRoomHost();
          this.emitRoomPeers();
        }
      },
    });

    this.ensureRoomHost();
    this.emitRoomPeers();
    this.broadcastRoomPresence();
    this.broadcastLobbyBeat();
  }

  updateRoomPresence(patch: PeerPresence): void {
    if (!this.activeRoom) return;
    Object.assign(this.roomPresence, patch);
    this.roomPeerMap.set(this.myPeerId, {
      peer: this.myPeerId,
      by: this.myUserId,
      presence: { ...this.roomPresence },
      updatedAt: Date.now(),
    });
    this.emitRoomPeers();
    this.broadcastRoomPresence();
    if (this.isMyPeerHost()) {
      this.broadcastLobbyBeat();
    }
  }

  leaveRoom(): void {
    if (!this.activeRoom) return;
    const oldRoom = this.activeRoom;
    this.sendRoomPacket({ t: 'room_leave', room: oldRoom });
    if (this.isMyPeerHost()) {
      this.openRoomsMap.delete(oldRoom);
      this.emitChannel({ t: 'room_ad_close', room: oldRoom }, this.lobbySwarm);
    }
    this.roomSwarm?.destroy();
    this.roomSwarm = null;
    this.activeRoom = null;
    this.roomPeerMap.clear();
    this.roomPresence = {};
    this.lastRoomSig = '';
    this.updateLobbyPresence({ rc: null, rmode: undefined });
  }

  private broadcastRoomPresence(): void {
    if (!this.activeRoom) return;
    this.sendRoomPacket({
      t: 'room_presence',
      room: this.activeRoom,
      by: this.myUserId,
      presence: this.roomPresence,
    });
  }

  getOpenRooms(mode: 'coop' | 'pvp'): OpenPvpRoom[] {
    this.pruneStale();
    const prefix = mode === 'pvp' ? 'p-' : 'g-';
    const out: OpenPvpRoom[] = [];
    for (const ad of this.openRoomsMap.values()) {
      if (!ad.room.startsWith(prefix)) continue;
      out.push({
        room: ad.room,
        code: ad.code,
        count: ad.count,
        hostNick: ad.hostNick,
        stg: ad.stg,
        playing: ad.playing,
        ...(ad.tm ? { tm: ad.tm } : {}),
        ...(ad.tA !== undefined ? { tA: ad.tA } : {}),
        ...(ad.tB !== undefined ? { tB: ad.tB } : {}),
        ...(ad.env ? { env: ad.env } : {}),
      });
    }
    return out;
  }

  async lookupRoom(
    rawCode: string,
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
    this.start();
    const code = rawCode.trim().toLowerCase().replace(/^(?:p|g)-/i, '').replace(/[^a-z0-9]/g, '');
    if (!code) {
      return { exists: false, error: '방 코드를 입력해 주세요.' };
    }
    this.pruneStale();

    const order: Array<'coop' | 'pvp'> = preferMode === 'pvp' ? ['pvp', 'coop'] : ['coop', 'pvp'];
    const checkCached = () => {
      for (const m of order) {
        const rm = `${m === 'pvp' ? 'p-' : 'g-'}${code}`;
        const ad = this.openRoomsMap.get(rm);
        if (ad) {
          return {
            exists: true,
            mode: m,
            code,
            stg: ad.stg,
            playing: ad.playing,
            count: ad.count,
            ...(ad.env ? { env: ad.env } : {}),
          };
        }
      }
      return null;
    };

    const immediate = checkCached();
    if (immediate) return immediate;

    // Directly probe the room swarms in parallel for 1.5s so cross-computer room codes work even before lobby sync
    const probes: P2PSwarm[] = [];
    const foundPromise = new Promise<{
      exists: boolean;
      mode?: 'coop' | 'pvp';
      code?: string;
      stg?: number;
      playing?: boolean;
      count?: number;
      env?: WeatherMode;
    } | null>((resolve) => {
      let resolved = false;
      const done = (val: {
        exists: boolean;
        mode?: 'coop' | 'pvp';
        code?: string;
        stg?: number;
        playing?: boolean;
        count?: number;
        env?: WeatherMode;
      } | null) => {
        if (resolved) return;
        resolved = true;
        resolve(val);
      };

      for (const m of order) {
        const rmName = `${m === 'pvp' ? 'p-' : 'g-'}${code}`;
        const probeSwarm = new P2PSwarm(`gunevo-room-${rmName}`, this.myPeerId, {
          onPacket: (_from, payload) => {
            if (payload.t === 'room_presence' && payload.room === rmName) {
              const pr = (payload.presence && typeof payload.presence === 'object'
                ? payload.presence
                : {}) as PeerPresence;
              const env = validEnv(pr.env);
              done({
                exists: true,
                mode: m,
                code,
                stg: typeof pr.stg === 'number' ? Math.max(1, Math.min(15, Math.floor(pr.stg))) : 1,
                playing: pr.st === 'play',
                count: 1,
                ...(env ? { env } : {}),
              });
            }
          },
          onPeerOpened: (rid) => {
            probeSwarm.sendTo(rid, { t: 'room_probe', room: rmName, _from: this.myPeerId });
          },
        });
        probes.push(probeSwarm);
      }
      window.setTimeout(() => done(checkCached()), 1600);
    });

    const found = await foundPromise;
    for (const p of probes) p.destroy();
    if (found?.exists) return found;

    return {
      exists: false,
      error: '해당 코드의 방을 찾지 못했어요. 방장이 방에 들어가 있는지 확인한 뒤 다시 시도해 주세요.',
    };
  }

  sendPvpMove(payload: Record<string, unknown>): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('p-')) return;
    const actorPeer = isAiBotId(payload.botId) ? payload.botId : this.myPeerId;
    this.sendRoomPacket({
      t: 'pvp_move',
      room: this.activeRoom,
      actorPeer,
      payload,
    });
  }

  sendPvpShot(payload: Record<string, unknown>): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('p-')) return;
    const actorPeer = isAiBotId(payload.botId) ? payload.botId : this.myPeerId;
    this.sendRoomPacket({
      t: 'pvp_shot',
      room: this.activeRoom,
      actorPeer,
      payload,
    });
  }

  sendPvpMelee(payload: Record<string, unknown>): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('p-')) return;
    const actorPeer = isAiBotId(payload.botId) ? payload.botId : this.myPeerId;
    this.sendRoomPacket({
      t: 'pvp_melee',
      room: this.activeRoom,
      actorPeer,
      payload,
    });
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
    const actorPeer = isAiBotId(payload.botId) ? payload.botId : this.myPeerId;
    const fromNick = isAiBotId(actorPeer)
      ? AI_BOT_NAMES[actorPeer] || '🤖 AI'
      : cleanNick(this.roomPresence.nk, this.myUserId || '플레이어');
    const isTargetBot = isAiBotId(payload.targetPeer);
    const hostPeer = this.getHostPeerId();
    const destPeer = isTargetBot ? hostPeer : payload.targetPeer;
    if (!destPeer) return;

    const gunId = Math.max(0, Math.min(255, Math.floor(payload.gunId || 0)));
    const weaponSlot: 'gun' | 'melee' | 'grenade' =
      payload.weaponSlot === 'melee' ? 'melee' : payload.weaponSlot === 'grenade' ? 'grenade' : 'gun';
    const weaponId = typeof payload.weaponId === 'string' ? payload.weaponId.trim().slice(0, 32) : undefined;
    const weaponName = typeof payload.weaponName === 'string' ? payload.weaponName.trim().slice(0, 28) : undefined;
    const dmgFrame = {
      t: 'pvp_damaged',
      room: this.activeRoom,
      fromPeer: actorPeer,
      fromNick,
      targetBot: isTargetBot ? payload.targetPeer : undefined,
      dmg: Math.max(1, Math.min(payload.expl || (weaponSlot === 'gun' && gunId >= 132) ? 150000 : 450, Math.round(payload.dmg || 10))),
      gunId,
      weaponSlot,
      weaponId,
      weaponName,
      crit: payload.crit ? 1 : 0,
      kx: Math.max(-900, Math.min(900, payload.kx || 0)),
      ky: Math.max(-900, Math.min(900, payload.ky || 0)),
      expl: payload.expl ? 1 : 0,
    };

    if (destPeer === this.myPeerId) {
      this.callbacks.onPvpEvent({
        type: 'pvp_damaged',
        room: this.activeRoom,
        fromPeer: dmgFrame.fromPeer,
        fromNick: dmgFrame.fromNick,
        targetBot: dmgFrame.targetBot,
        dmg: dmgFrame.dmg,
        gunId: dmgFrame.gunId,
        weaponSlot: dmgFrame.weaponSlot,
        weaponId: dmgFrame.weaponId,
        weaponName: dmgFrame.weaponName,
        crit: dmgFrame.crit,
        kx: dmgFrame.kx,
        ky: dmgFrame.ky,
        expl: dmgFrame.expl,
      });
      return;
    }

    this.sendRoomPacket(dmgFrame, destPeer);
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
    const actorBot = isAiBotId(payload.botId) ? payload.botId : null;
    const victimPeer =
      actorBot ||
      (this.isMyPeerHost() && isAiBotId(payload.victimPeer)
        ? payload.victimPeer
        : this.myPeerId);
    const frame: PvpEvent = {
      type: 'pvp_kill',
      room: this.activeRoom,
      killerPeer: payload.killerPeer || '',
      killerNick: cleanNick(payload.killerNick),
      victimPeer,
      victimNick: cleanNick(payload.victimNick),
      gunId: Math.max(0, Math.min(255, Math.floor(payload.gunId || 0))),
      weaponSlot: payload.weaponSlot === 'melee' ? 'melee' : payload.weaponSlot === 'grenade' ? 'grenade' : 'gun',
      weaponId: typeof payload.weaponId === 'string' ? payload.weaponId.trim().slice(0, 32) : undefined,
      weaponName: typeof payload.weaponName === 'string' ? payload.weaponName.trim().slice(0, 28) : undefined,
    };
    this.sendRoomPacket({ t: 'pvp_kill', frame });
    this.callbacks.onPvpEvent(frame);
  }

  sendCoopBots(bots: unknown[]): void {
    if (!this.activeRoom || !this.activeRoom.startsWith('g-')) return;
    this.sendRoomPacket({
      t: 'coop_bots',
      room: this.activeRoom,
      bots: bots.slice(0, 6),
    });
  }

  sendRoomChat(payload: {
    senderId?: string;
    senderNick: string;
    isAi?: boolean;
    text: string;
    color?: string;
  }): void {
    if (!this.activeRoom) return;
    const text = typeof payload.text === 'string' ? payload.text.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) : '';
    if (!text) return;
    const isAi = Boolean(payload.isAi && this.isMyPeerHost() && isAiBotId(payload.senderId));
    const senderId = isAi ? (payload.senderId as string) : this.myPeerId;
    const senderNick = isAi
      ? cleanNick(payload.senderNick, AI_BOT_NAMES[senderId] || '🤖 AI')
      : cleanNick(payload.senderNick || this.roomPresence.nk, '플레이어');
    const color = typeof payload.color === 'string' ? payload.color.slice(0, 20) : isAi ? '#7dd3fc' : '#ffd166';
    this.sendRoomPacket({
      t: 'room_chat',
      room: this.activeRoom,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderId,
      senderNick,
      isAi,
      text,
      color,
      ts: Date.now(),
    });
  }

  private getHostPeerId(): string | null {
    for (const p of this.roomPeerMap.values()) {
      if (p.presence?.h) return p.peer;
    }
    const sorted = [...this.roomPeerMap.keys()].sort();
    return sorted[0] || null;
  }

  private isMyPeerHost(): boolean {
    if (this.roomPresence.h) return true;
    return this.getHostPeerId() === this.myPeerId;
  }

  private ensureRoomHost(): void {
    if (this.roomPeerMap.size === 0) return;
    const anyHost = [...this.roomPeerMap.values()].some((p) => Boolean(p.presence?.h));
    if (!anyHost) {
      const winner = [...this.roomPeerMap.keys()].sort()[0];
      if (winner === this.myPeerId) {
        this.roomPresence.h = 1;
        const me = this.roomPeerMap.get(this.myPeerId);
        if (me) me.presence.h = 1;
      }
    }
  }

  private pruneStale(): void {
    const now = Date.now();
    let lobbyChanged = false;
    for (const [pid, rec] of this.lobbyPeerMap.entries()) {
      if (pid === this.myPeerId) continue;
      if (now - rec.updatedAt > PEER_TTL_MS) {
        this.lobbyPeerMap.delete(pid);
        lobbyChanged = true;
      }
    }
    if (lobbyChanged) this.emitLobbyPeers();

    for (const [rm, ad] of this.openRoomsMap.entries()) {
      if (rm === this.activeRoom && this.isMyPeerHost()) continue;
      if (now - ad.updatedAt > ROOM_AD_TTL_MS) {
        this.openRoomsMap.delete(rm);
      }
    }

    if (this.activeRoom) {
      let roomChanged = false;
      for (const [pid, rec] of this.roomPeerMap.entries()) {
        if (pid === this.myPeerId) continue;
        if (now - rec.updatedAt > PEER_TTL_MS) {
          this.roomPeerMap.delete(pid);
          roomChanged = true;
        }
      }
      if (roomChanged) {
        this.ensureRoomHost();
        this.emitRoomPeers();
      }
    }
  }

  private emitLobbyPeers(): void {
    const list: RoomPeerInfo[] = [...this.lobbyPeerMap.values()].map((p) => ({
      peer: p.peer,
      by: p.by,
      isMe: p.peer === this.myPeerId,
      presence: p.presence,
      updatedAt: p.updatedAt,
    }));
    const sig = list
      .map((p) => `${p.peer}:${p.presence.gid || ''}:${p.presence.nk || ''}:${p.presence.rc || ''}`)
      .sort()
      .join('|');
    if (sig === this.lastLobbySig) return;
    this.lastLobbySig = sig;
    this.callbacks.onLobbyPeers(list);
  }

  private emitRoomPeers(): void {
    if (!this.activeRoom) return;
    const list: RoomPeerInfo[] = [...this.roomPeerMap.values()].map((p) => ({
      peer: p.peer,
      by: p.by,
      isMe: p.peer === this.myPeerId,
      presence: p.presence,
      updatedAt: p.updatedAt,
    }));
    const sig = list
      .map((p) => `${p.peer}:${JSON.stringify(p.presence)}`)
      .sort()
      .join('|');
    if (sig === this.lastRoomSig) return;
    this.lastRoomSig = sig;
    this.callbacks.onRoomPeers(this.activeRoom, list);
  }

  private handleIncomingPacket(fromPeer: string, msg: Record<string, unknown>): void {
    const kind = typeof msg.t === 'string' ? msg.t : '';
    if (!kind) return;

    if (kind === 'lobby_presence') {
      const pr = msg.presence && typeof msg.presence === 'object' ? ({ ...(msg.presence as PeerPresence) } as PeerPresence) : {};
      this.lobbyPeerMap.set(fromPeer, {
        peer: fromPeer,
        by: typeof msg.by === 'string' ? msg.by : null,
        presence: pr,
        updatedAt: Date.now(),
      });
      this.emitLobbyPeers();
      return;
    }

    if (kind === 'room_ad' && msg.ad && typeof msg.ad === 'object') {
      const rawAd = msg.ad as Partial<RoomAdRecord>;
      if (typeof rawAd.room === 'string' && typeof rawAd.code === 'string') {
        const mode: 'coop' | 'pvp' = rawAd.room.startsWith('p-') ? 'pvp' : 'coop';
        this.openRoomsMap.set(rawAd.room, {
          room: rawAd.room,
          code: rawAd.code,
          mode,
          count: clampNum(rawAd.count, 1, 16, 1),
          hostNick: cleanNick(rawAd.hostNick, '방장'),
          hostPeer: fromPeer,
          stg: clampNum(rawAd.stg, 1, 15, 1),
          playing: Boolean(rawAd.playing),
          ...(rawAd.tm === 'team' || rawAd.tm === 'ffa' ? { tm: rawAd.tm } : {}),
          ...(typeof rawAd.tA === 'number' ? { tA: Math.max(1, Math.min(10, Math.floor(rawAd.tA))) } : {}),
          ...(typeof rawAd.tB === 'number' ? { tB: Math.max(1, Math.min(10, Math.floor(rawAd.tB))) } : {}),
          updatedAt: Date.now(),
        });
      }
      return;
    }

    if (kind === 'room_ad_close' && typeof msg.room === 'string') {
      this.openRoomsMap.delete(msg.room);
      return;
    }

    if (kind === 'room_probe' && typeof msg.room === 'string' && msg.room === this.activeRoom) {
      this.broadcastRoomPresence();
      return;
    }

    const room = this.activeRoom;
    if (!room) return;
    if (msg.room !== room && kind !== 'pvp_kill') return;

    if (kind === 'room_presence' && msg.room === room) {
      const pr = msg.presence && typeof msg.presence === 'object' ? ({ ...(msg.presence as PeerPresence) } as PeerPresence) : {};
      // Resolve host tie-breaker cleanly
      if (pr.h && this.roomPresence.h && fromPeer < this.myPeerId) {
        this.roomPresence.h = 0;
        const me = this.roomPeerMap.get(this.myPeerId);
        if (me) me.presence.h = 0;
      }
      this.roomPeerMap.set(fromPeer, {
        peer: fromPeer,
        by: typeof msg.by === 'string' ? msg.by : null,
        presence: pr,
        updatedAt: Date.now(),
      });
      this.ensureRoomHost();
      this.emitRoomPeers();
      return;
    }

    if (kind === 'room_leave' && msg.room === room) {
      if (this.roomPeerMap.delete(fromPeer)) {
        this.ensureRoomHost();
        this.emitRoomPeers();
      }
      return;
    }

    if (kind === 'pvp_move' && msg.room === room) {
      const p = (msg.payload && typeof msg.payload === 'object' ? msg.payload : {}) as Record<string, unknown>;
      const actorPeer = isAiBotId(msg.actorPeer) ? msg.actorPeer : fromPeer;
      this.callbacks.onPvpEvent({
        type: 'pvp_move',
        room,
        peer: actorPeer,
        x: clampNum(p.x, -5000, 5000, 0),
        y: clampNum(p.y, -5000, 5000, 0),
        z: clampNum(p.z, 0, 800, 0),
        vx: clampNum(p.vx, -2000, 2000, 0),
        vy: clampNum(p.vy, -2000, 2000, 0),
        a: clampNum(p.a, -100, 100, 0),
        pitch: clampNum(p.pitch, -1.25, 1.25, 0),
        g: Math.floor(clampNum(p.g, 0, 255, 0)),
        sk: typeof p.sk === 'string' ? p.sk.slice(0, 24) : 'base',
        au: typeof p.au === 'string' ? p.au.slice(0, 24) : 'none',
        m: typeof p.m === 'string' ? p.m.slice(0, 24) : 'm9',
        hp: Math.round(clampNum(p.hp, 0, 10000, 100)),
        mx: Math.round(clampNum(p.mx, 1, 10000, 100)),
        lv: Math.floor(clampNum(p.lv, 1, 120, 1)),
        k: Math.floor(clampNum(p.k, 0, 999999, 0)),
        invuln: p.invuln ? 1 : 0,
        alive: p.alive === 0 ? 0 : 1,
        slot: p.slot === 'melee' ? 'melee' : p.slot === 'grenade' ? 'grenade' : 'gun',
        wg: isValidGrade(p.wg) ? p.wg : null,
        ax: Math.floor(clampNum(p.ax, 0, 10_000_000, 0)),
        ...(p.team === 'red' || p.team === 'blue' ? { team: p.team } : {}),
        ...(p.stealth ? { stealth: 1 } : {}),
        nk: cleanNick(p.nk),
        ts: Date.now(),
      });
      return;
    }

    if (kind === 'pvp_shot' && msg.room === room) {
      const p = (msg.payload && typeof msg.payload === 'object' ? msg.payload : {}) as Record<string, unknown>;
      const actorPeer = isAiBotId(msg.actorPeer) ? msg.actorPeer : fromPeer;
      this.callbacks.onPvpEvent({
        type: 'pvp_shot',
        room,
        peer: actorPeer,
        x: clampNum(p.x, -5000, 5000, 0),
        y: clampNum(p.y, -5000, 5000, 0),
        z: clampNum(p.z, 0, 800, 12),
        vx: clampNum(p.vx, -4000, 4000, 0),
        vy: clampNum(p.vy, -4000, 4000, 0),
        vz: clampNum(p.vz, -4000, 4000, 0),
        c: typeof p.c === 'string' ? p.c.slice(0, 20) : '#ffd166',
        w: clampNum(p.w, 1, 18, 3),
        kind: typeof p.kind === 'string' ? p.kind.slice(0, 16) : 'bullet',
        expl: clampNum(p.expl, 0, 240, 0),
        ...(typeof p.projShape === 'string' ? { projShape: p.projShape.slice(0, 20) as any } : {}),
        ...(typeof p.projColor === 'string' ? { projColor: p.projColor.slice(0, 20) } : {}),
        ...(typeof p.projScale === 'number' && Number.isFinite(p.projScale)
          ? { projScale: clampNum(p.projScale, 0.4, 3.5, 1) }
          : {}),
        ...(typeof p.projSpin === 'number' && Number.isFinite(p.projSpin)
          ? { projSpin: clampNum(p.projSpin, -24, 24, 0) }
          : {}),
        ...(typeof p.projTrail === 'string' ? { projTrail: p.projTrail.slice(0, 12) as any } : {}),
        ...(Array.isArray(p.projParts) && p.projParts.length > 0 ? { projParts: p.projParts.slice(0, 12) as any } : {}),
        ...(Array.isArray(p.projTraits) && p.projTraits.length > 0 ? { projTraits: p.projTraits.slice(0, 10) as any } : {}),
        ...(typeof p.grenadeId === 'string' && p.grenadeId.trim().length > 0 ? { grenadeId: p.grenadeId.trim().slice(0, 24) } : {}),
        ...(p.grenadeFx === 'normal' || p.grenadeFx === 'shockwave' || p.grenadeFx === 'redwave'
          ? { grenadeFx: p.grenadeFx }
          : {}),
      });
      return;
    }

    if (kind === 'pvp_melee' && msg.room === room) {
      const p = (msg.payload && typeof msg.payload === 'object' ? msg.payload : {}) as Record<string, unknown>;
      const actorPeer = isAiBotId(msg.actorPeer) ? msg.actorPeer : fromPeer;
      this.callbacks.onPvpEvent({
        type: 'pvp_melee',
        room,
        peer: actorPeer,
        x: clampNum(p.x, -5000, 5000, 0),
        y: clampNum(p.y, -5000, 5000, 0),
        a: clampNum(p.a, -100, 100, 0),
        range: clampNum(p.range, 20, 200, 60),
        arc: clampNum(p.arc, 0.3, 4.5, 1.5),
        c: typeof p.c === 'string' ? p.c.slice(0, 20) : '#ffd166',
      });
      return;
    }

    if (kind === 'pvp_damaged' && msg.room === room) {
      const targetBot = typeof msg.targetBot === 'string' ? msg.targetBot : undefined;
      if (targetBot && !this.isMyPeerHost()) return;
      const hostPeer = this.getHostPeerId();
      const hostRec = hostPeer ? this.roomPeerMap.get(hostPeer) : undefined;
      if (hostRec?.presence?.tm === 'team') {
        const tmap = hostRec.presence.tmap || {};
        const fromId = typeof msg.fromPeer === 'string' ? msg.fromPeer : fromPeer;
        const tgtId = targetBot || this.myPeerId;
        const getTeam = (id: string): 'red' | 'blue' | null => {
          const m = tmap[id];
          if (m === 'red' || m === 'blue') return m;
          const pr = this.roomPeerMap.get(id)?.presence?.team;
          return pr === 'red' || pr === 'blue' ? pr : null;
        };
        const at = getTeam(fromId);
        const tt = getTeam(tgtId);
        if (at && tt && at === tt) return;
      }
      const gunId = Math.floor(clampNum(msg.gunId, 0, 255, 0));
      const weaponSlot: 'gun' | 'melee' | 'grenade' =
        msg.weaponSlot === 'melee' ? 'melee' : msg.weaponSlot === 'grenade' ? 'grenade' : 'gun';
      this.callbacks.onPvpEvent({
        type: 'pvp_damaged',
        room,
        fromPeer: typeof msg.fromPeer === 'string' ? msg.fromPeer : fromPeer,
        fromNick: cleanNick(msg.fromNick),
        targetBot,
        dmg: Math.round(clampNum(msg.dmg, 1, msg.expl || (weaponSlot === 'gun' && gunId >= 132) ? 150000 : 450, 10)),
        gunId,
        weaponSlot,
        weaponId: typeof msg.weaponId === 'string' ? msg.weaponId.slice(0, 32) : undefined,
        weaponName: typeof msg.weaponName === 'string' ? msg.weaponName.slice(0, 28) : undefined,
        crit: msg.crit ? 1 : 0,
        kx: clampNum(msg.kx, -900, 900, 0),
        ky: clampNum(msg.ky, -900, 900, 0),
        expl: msg.expl ? 1 : 0,
      });
      return;
    }

    if (kind === 'pvp_kill' && msg.frame && typeof msg.frame === 'object') {
      const f = msg.frame as Partial<Extract<PvpEvent, { type: 'pvp_kill' }>>;
      if (f.room !== room) return;
      this.callbacks.onPvpEvent({
        type: 'pvp_kill',
        room,
        killerPeer: typeof f.killerPeer === 'string' ? f.killerPeer : '',
        killerNick: cleanNick(f.killerNick),
        victimPeer: typeof f.victimPeer === 'string' ? f.victimPeer : fromPeer,
        victimNick: cleanNick(f.victimNick),
        gunId: Math.floor(clampNum(f.gunId, 0, 255, 0)),
        weaponSlot: f.weaponSlot === 'melee' ? 'melee' : f.weaponSlot === 'grenade' ? 'grenade' : 'gun',
        weaponId: typeof f.weaponId === 'string' ? f.weaponId.slice(0, 32) : undefined,
        weaponName: typeof f.weaponName === 'string' ? f.weaponName.slice(0, 28) : undefined,
      });
      return;
    }

    if (kind === 'room_chat' && msg.room === room) {
      const text = typeof msg.text === 'string' ? msg.text.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) : '';
      if (!text) return;
      const isAi = Boolean(msg.isAi && isAiBotId(msg.senderId));
      const senderId = isAi ? (msg.senderId as string) : fromPeer;
      this.callbacks.onPvpEvent({
        type: 'room_chat',
        room,
        id: typeof msg.id === 'string' ? msg.id : `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId,
        senderNick: cleanNick(msg.senderNick, isAi ? AI_BOT_NAMES[senderId] || '🤖 AI' : '플레이어'),
        isAi,
        text,
        color: typeof msg.color === 'string' ? msg.color.slice(0, 20) : isAi ? '#7dd3fc' : '#ffd166',
        ts: typeof msg.ts === 'number' && Number.isFinite(msg.ts) ? msg.ts : Date.now(),
      });
      return;
    }

    if (kind === 'coop_bots' && msg.room === room && Array.isArray(msg.bots)) {
      const bots = msg.bots.slice(0, 6).map((b: unknown, idx: number) => {
        const bo = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
        return {
          id: typeof bo.id === 'string' ? bo.id.slice(0, 24) : `bot_${idx}`,
          nk: cleanNick(bo.nk, 'AI 동료'),
          x: clampNum(bo.x, -5000, 5000, 0),
          y: clampNum(bo.y, -5000, 5000, 0),
          pz: clampNum(bo.pz, 0, 800, 0),
          a: clampNum(bo.a, -100, 100, 0),
          g: Math.floor(clampNum(bo.g, 0, 139, 0)),
          sk: typeof bo.sk === 'string' ? bo.sk.slice(0, 24) : 'base',
          au: typeof bo.au === 'string' ? bo.au.slice(0, 24) : 'none',
          m: typeof bo.m === 'string' ? bo.m.slice(0, 24) : 'm9',
          hp: Math.round(clampNum(bo.hp, 0, 10000, 100)),
          mx: Math.round(clampNum(bo.mx, 1, 10000, 100)),
          lv: Math.floor(clampNum(bo.lv, 1, 120, 1)),
          k: Math.floor(clampNum(bo.k, 0, 999999, 0)),
          alive: bo.alive === 0 ? 0 : 1,
          slot: (bo.slot === 'melee' ? 'melee' : 'gun') as 'gun' | 'melee',
          wg: isValidGrade(bo.wg) ? bo.wg : null,
          ...(bo.stealth ? { stealth: 1 } : {}),
        };
      });
      this.callbacks.onPvpEvent({
        type: 'coop_bots',
        room,
        bots,
      });
    }
  }
}
