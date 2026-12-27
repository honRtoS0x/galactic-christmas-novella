import { CO_PRESENCE_ROOM, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config/giftConfig';
import type { MorphStateId } from '../webgl/ParticleSystem';

export interface PartnerCursorPayload {
  senderId: string;
  x: number;
  y: number;
  z: number;
  active: boolean;
}

export interface PartnerMorphPayload {
  senderId: string;
  state: MorphStateId;
}

export interface CoPresenceCallbacks {
  onPeerCountChange?: (peerCount: number) => void;
  onPartnerCursor?: (cursor: PartnerCursorPayload) => void;
  onPartnerMorph?: (state: MorphStateId) => void;
}

const CURSOR_THROTTLE_MS = 66; // ~15 Hz
const HEARTBEAT_INTERVAL_MS = 25_000;
const PEER_STALE_MS = 9_000;
const RECONNECT_DELAY_MS = 5_000;

/**
 * Lightweight optional real-time Co-Presence over Supabase Realtime Broadcast
 * (pure WebSocket, zero extra bundle dependency).
 *
 * When SUPABASE_URL or SUPABASE_ANON_KEY is blank, this module skips silently
 * with zero network calls and zero console errors.
 */
export class CoPresence {
  private readonly callbacks: CoPresenceCallbacks;
  private readonly clientId: string;
  private readonly topic: string;
  private readonly enabled: boolean;

  private ws: WebSocket | null = null;
  private heartbeatTimer: number | null = null;
  private pruneTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private disposed = false;
  private joined = false;
  private refCounter = 1;
  private lastCursorSentAt = 0;
  private readonly peers = new Map<string, number>();

  constructor(callbacks: CoPresenceCallbacks = {}) {
    this.callbacks = callbacks;
    this.clientId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `peer-${Math.random().toString(36).slice(2, 10)}`;
    this.topic = `realtime:${CO_PRESENCE_ROOM}`;
    this.enabled = SUPABASE_URL.trim().length > 0 && SUPABASE_ANON_KEY.trim().length > 0;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  connect(): void {
    if (!this.enabled || this.disposed || this.ws) return;

    try {
      const base = SUPABASE_URL.trim().replace(/\/+$/, '').replace(/^http/i, 'ws');
      const url = `${base}/realtime/v1/websocket?apikey=${encodeURIComponent(
        SUPABASE_ANON_KEY.trim(),
      )}&vsn=1.0.0`;

      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', this.handleOpen);
      ws.addEventListener('message', this.handleMessage);
      ws.addEventListener('close', this.handleClose);
      ws.addEventListener('error', this.handleError);
    } catch {
      this.scheduleReconnect();
    }
  }

  /** Broadcasts local 3D cursor position at most ~15 Hz. */
  broadcastCursor(x: number, y: number, z: number, active: boolean): void {
    if (!this.enabled || !this.joined || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (active && now - this.lastCursorSentAt < CURSOR_THROTTLE_MS) return;
    this.lastCursorSentAt = now;

    this.sendFrame('broadcast', {
      type: 'broadcast',
      event: 'cursor',
      payload: {
        senderId: this.clientId,
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        z: Math.round(z * 100) / 100,
        active,
      } satisfies PartnerCursorPayload,
    });
  }

  /** Optionally syncs morph state changes across both viewers. */
  broadcastMorph(state: MorphStateId): void {
    if (!this.enabled || !this.joined || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendFrame('broadcast', {
      type: 'broadcast',
      event: 'morph',
      payload: {
        senderId: this.clientId,
        state,
      } satisfies PartnerMorphPayload,
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTimers();

    if (this.ws) {
      this.sendFrame('broadcast', {
        type: 'broadcast',
        event: 'leave',
        payload: { senderId: this.clientId },
      });
      this.ws.removeEventListener('open', this.handleOpen);
      this.ws.removeEventListener('message', this.handleMessage);
      this.ws.removeEventListener('close', this.handleClose);
      this.ws.removeEventListener('error', this.handleError);
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }

    this.joined = false;
    this.peers.clear();
  }

  private readonly handleOpen = (): void => {
    if (this.disposed) return;
    this.sendFrame('phx_join', {
      config: {
        broadcast: { ack: false, self: false },
      },
    });
    this.joined = true;

    // Announce presence so partner immediately sees the 2-viewer pill
    this.sendFrame('broadcast', {
      type: 'broadcast',
      event: 'ping',
      payload: { senderId: this.clientId },
    });

    this.heartbeatTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      this.ws.send(
        JSON.stringify({
          topic: 'phoenix',
          event: 'heartbeat',
          payload: {},
          ref: String(this.refCounter++),
        }),
      );
      this.sendFrame('broadcast', {
        type: 'broadcast',
        event: 'ping',
        payload: { senderId: this.clientId },
      });
    }, HEARTBEAT_INTERVAL_MS);

    this.pruneTimer = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, lastSeen] of this.peers) {
        if (now - lastSeen > PEER_STALE_MS) {
          this.peers.delete(id);
          changed = true;
        }
      }
      if (changed) {
        this.callbacks.onPeerCountChange?.(this.peers.size + 1);
        if (this.peers.size === 0) {
          this.callbacks.onPartnerCursor?.({
            senderId: '',
            x: 0,
            y: 0,
            z: 0,
            active: false,
          });
        }
      }
    }, 3_000);
  };

  private readonly handleMessage = (event: MessageEvent): void => {
    if (this.disposed || typeof event.data !== 'string') return;
    try {
      const msg = JSON.parse(event.data) as {
        event?: string;
        payload?: { event?: string; payload?: Record<string, unknown> };
      };
      if (msg.event !== 'broadcast' || !msg.payload) return;

      const subEvent = msg.payload.event;
      const body = msg.payload.payload;
      if (!body || typeof body.senderId !== 'string' || body.senderId === this.clientId) return;

      const senderId = body.senderId;

      if (subEvent === 'leave') {
        if (this.peers.delete(senderId)) {
          this.callbacks.onPeerCountChange?.(this.peers.size + 1);
          if (this.peers.size === 0) {
            this.callbacks.onPartnerCursor?.({ senderId, x: 0, y: 0, z: 0, active: false });
          }
        }
        return;
      }

      const prevCount = this.peers.size;
      this.peers.set(senderId, Date.now());
      if (this.peers.size !== prevCount) {
        this.callbacks.onPeerCountChange?.(this.peers.size + 1);
      }

      if (subEvent === 'cursor') {
        const x = Number(body.x);
        const y = Number(body.y);
        const z = Number(body.z);
        const active = Boolean(body.active);
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
          this.callbacks.onPartnerCursor?.({ senderId, x, y, z, active });
        }
      } else if (subEvent === 'morph') {
        const state = Number(body.state);
        if (Number.isInteger(state) && state >= 0 && state <= 4) {
          this.callbacks.onPartnerMorph?.(state as MorphStateId);
        }
      }
    } catch {
      // Silently ignore malformed broadcast messages
    }
  };

  private readonly handleClose = (): void => {
    this.joined = false;
    this.ws = null;
    this.clearTimers();
    if (!this.disposed) this.scheduleReconnect();
  };

  private readonly handleError = (): void => {
    // Silent fallback — never disrupt the 3D experience
  };

  private sendFrame(event: string, payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(
        JSON.stringify({
          topic: this.topic,
          event,
          payload,
          ref: String(this.refCounter++),
        }),
      );
    } catch {
      // Ignore transient send errors
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, RECONNECT_DELAY_MS);
  }

  private clearTimers(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
