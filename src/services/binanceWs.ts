import type {
  BinanceConnectionStatus,
  BinanceOrderBookDepthLimit,
  BinanceOrderBookState,
} from '../types/binance';
import {
  BINANCE_WS_BASE,
  buildOrderBookLevels,
  computeOrderBookMetrics,
  fetchBinanceDepth,
} from './binance';

export interface BinanceStreamHandlers {
  onStatusChange: (status: BinanceConnectionStatus, detail?: string) => void;
  onMessage: (streamName: string, data: unknown) => void;
}

/**
 * Managed WebSocket client for Binance public Spot streams
 * (`wss://stream.binance.com:9443/stream?streams=...` or `/ws/...`).
 * Features exponential backoff + jitter reconnect, unmount cleanup, and event timestamp tracking.
 */
export class BinanceCombinedStreamClient {
  private streams: string[];
  private handlers: BinanceStreamHandlers;
  private socket: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private maxReconnectAttempts = 7;
  private destroyed = false;
  private lastEventTimeByStream = new Map<string, number>();

  constructor(streams: string[], handlers: BinanceStreamHandlers) {
    // Enforce Binance's safe per-connection stream cap (well below 1024 limit)
    this.streams = Array.from(new Set(streams.map((s) => s.trim().toLowerCase()).filter(Boolean))).slice(
      0,
      40
    );
    this.handlers = handlers;
  }

  public connect(): void {
    if (this.destroyed || this.streams.length === 0) return;
    this.clearReconnectTimer();
    this.closeSocketOnly();

    const url =
      this.streams.length === 1
        ? `${BINANCE_WS_BASE}/ws/${this.streams[0]}`
        : `${BINANCE_WS_BASE}/stream?streams=${this.streams.join('/')}`;

    this.handlers.onStatusChange(
      this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting'
    );

    try {
      const ws = new WebSocket(url);
      this.socket = ws;

      ws.onopen = () => {
        if (this.destroyed) {
          ws.close();
          return;
        }
        this.reconnectAttempt = 0;
        this.handlers.onStatusChange('live');
      };

      ws.onmessage = (evt) => {
        if (this.destroyed) return;
        try {
          const parsed = JSON.parse(String(evt.data)) as {
            stream?: string;
            data?: Record<string, unknown>;
          } & Record<string, unknown>;

          const streamName =
            typeof parsed.stream === 'string' ? parsed.stream : this.streams[0];
          const payload =
            parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

          // Validate & deduplicate by event timestamp where available
          const eventTime = Number(payload.E);
          if (Number.isFinite(eventTime) && eventTime > 0) {
            const prevTime = this.lastEventTimeByStream.get(streamName) ?? 0;
            // Ignore stale out-of-order frames unless stream is trade/depth update
            const evtType = String(payload.e || '');
            if (evtType === '24hrTicker' && eventTime < prevTime) {
              return;
            }
            if (eventTime > prevTime) {
              this.lastEventTimeByStream.set(streamName, eventTime);
            }
          }

          this.handlers.onMessage(streamName, payload);
        } catch {
          // Ignore malformed WS frame
        }
      };

      ws.onerror = () => {
        if (this.destroyed) return;
        this.handlers.onStatusChange('reconnecting', 'WebSocket stream interrupted');
      };

      ws.onclose = () => {
        if (this.destroyed) return;
        this.scheduleReconnect();
      };
    } catch (err) {
      this.handlers.onStatusChange(
        'fallback',
        err instanceof Error ? err.message : 'WebSocket failed to initialize'
      );
      this.scheduleReconnect();
    }
  }

  public reconnectNow(): void {
    if (this.destroyed) return;
    this.reconnectAttempt = 0;
    this.connect();
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearReconnectTimer();
    this.closeSocketOnly();
    this.handlers.onStatusChange('closed');
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocketOnly(): void {
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onerror = null;
      this.socket.onclose = null;
      try {
        this.socket.close();
      } catch {
        // Ignore close error
      }
      this.socket = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.destroyed) return;
    if (this.reconnectAttempt >= this.maxReconnectAttempts) {
      this.handlers.onStatusChange(
        'fallback',
        'WebSocket paused after repeated retries; using REST fallback.'
      );
      return;
    }

    const baseDelay = Math.min(30_000, 1000 * Math.pow(2, this.reconnectAttempt));
    const jitter = Math.floor(Math.random() * 450);
    const delayMs = baseDelay + jitter;
    this.reconnectAttempt += 1;

    this.handlers.onStatusChange(
      'reconnecting',
      `Reconnecting in ${(delayMs / 1000).toFixed(1)}s (attempt ${this.reconnectAttempt}/${this.maxReconnectAttempts})`
    );

    this.reconnectTimer = window.setTimeout(() => {
      this.connect();
    }, delayMs);
  }
}

export interface DepthDiffEvent {
  e?: string;
  E?: number;
  s?: string;
  U: number;
  u: number;
  b: Array<[string, string]>;
  a: Array<[string, string]>;
}

/**
 * Official Binance Spot Local Order Book Synchronizer:
 * 1. Buffer WS `@depth` diff events (`U`, `u`).
 * 2. Fetch REST `GET /api/v3/depth?symbol=...&limit=...` (`lastUpdateId`).
 * 3. Drop buffered events where `u <= lastUpdateId`.
 * 4. Verify initial event satisfies `U <= lastUpdateId + 1 && u >= lastUpdateId + 1`.
 * 5. Apply sequential updates where `U === prevU + 1`; if a gap occurs, mark `desynced`/`syncing` and resync.
 */
export class OrderBookSyncEngine {
  private symbol: string;
  private depthLimit: BinanceOrderBookDepthLimit;
  private onUpdate: (book: BinanceOrderBookState) => void;

  private bidMap = new Map<string, string>();
  private askMap = new Map<string, string>();
  private buffer: DepthDiffEvent[] = [];
  private snapshotLastUpdateId = 0;
  private lastAppliedU = 0;
  private initialized = false;
  private syncing = false;
  private destroyed = false;
  private abortController: AbortController | null = null;
  private resyncCooldownTimer: number | null = null;

  constructor(
    symbol: string,
    depthLimit: BinanceOrderBookDepthLimit,
    onUpdate: (book: BinanceOrderBookState) => void
  ) {
    this.symbol = symbol.toUpperCase();
    this.depthLimit = depthLimit;
    this.onUpdate = onUpdate;
  }

  public setDepthLimit(nextLimit: BinanceOrderBookDepthLimit): void {
    this.depthLimit = nextLimit;
    void this.syncFromSnapshot();
  }

  public async syncFromSnapshot(): Promise<void> {
    if (this.destroyed || this.syncing) return;
    this.syncing = true;
    this.initialized = false;
    this.lastAppliedU = 0;
    this.abortController?.abort();
    this.abortController = new AbortController();

    this.emitCurrent('syncing', 'REST snapshot', 'Synchronizing order book snapshot...');

    try {
      const fetchLimit: BinanceOrderBookDepthLimit =
        this.depthLimit < 50 ? 50 : this.depthLimit;
      const snapshot = await fetchBinanceDepth(
        this.symbol,
        fetchLimit,
        this.abortController.signal
      );
      if (this.destroyed) return;

      this.bidMap.clear();
      this.askMap.clear();
      for (const lvl of snapshot.bids) {
        this.bidMap.set(String(lvl.price), String(lvl.qty));
      }
      for (const lvl of snapshot.asks) {
        this.askMap.set(String(lvl.price), String(lvl.qty));
      }
      this.snapshotLastUpdateId = snapshot.lastUpdateId;

      // Apply buffered WS events that bridge lastUpdateId + 1
      const pending = this.buffer.filter((ev) => ev.u > this.snapshotLastUpdateId);
      this.buffer = [];

      if (pending.length === 0) {
        // Snapshot is up-to-date; next incoming diff event will verify overlap or bridge
        this.initialized = true;
        this.lastAppliedU = this.snapshotLastUpdateId;
        this.emitCurrent('synced', snapshot.origin);
      } else {
        let bridged = false;
        for (const ev of pending) {
          if (!bridged) {
            if (ev.U <= this.snapshotLastUpdateId + 1 && ev.u >= this.snapshotLastUpdateId + 1) {
              this.applyRawDiff(ev);
              this.lastAppliedU = ev.u;
              bridged = true;
            }
          } else if (ev.U === this.lastAppliedU + 1) {
            this.applyRawDiff(ev);
            this.lastAppliedU = ev.u;
          } else {
            // Gap while draining buffer; restart clean
            this.syncing = false;
            this.scheduleResync();
            return;
          }
        }
        this.initialized = true;
        this.emitCurrent('synced', bridged ? 'Live' : snapshot.origin);
      }
    } catch (err) {
      if (this.destroyed) return;
      if (err instanceof Error && err.name === 'AbortError') return;
      this.emitCurrent(
        'unavailable',
        'REST snapshot',
        err instanceof Error ? err.message : 'Failed to fetch depth snapshot'
      );
    } finally {
      this.syncing = false;
    }
  }

  public pushDiffEvent(event: DepthDiffEvent): void {
    if (this.destroyed) return;
    if (!this.initialized || this.syncing) {
      this.buffer.push(event);
      if (this.buffer.length > 250) {
        this.buffer = this.buffer.slice(-150);
      }
      return;
    }

    if (event.u <= this.lastAppliedU) {
      return;
    }

    // First post-snapshot event check OR sequential contiguous event check
    const isInitialBridge =
      this.lastAppliedU === this.snapshotLastUpdateId &&
      event.U <= this.snapshotLastUpdateId + 1 &&
      event.u >= this.snapshotLastUpdateId + 1;
    const isSequential = event.U === this.lastAppliedU + 1;

    if (!isInitialBridge && !isSequential) {
      // Sequence gap detected — never claim book is live
      this.initialized = false;
      this.emitCurrent(
        'desynced',
        'REST snapshot',
        `Sequence gap (${this.lastAppliedU} -> ${event.U}); resyncing snapshot`
      );
      this.scheduleResync();
      return;
    }

    this.applyRawDiff(event);
    this.lastAppliedU = event.u;
    this.emitCurrent('synced', 'Live');
  }

  public destroy(): void {
    this.destroyed = true;
    this.abortController?.abort();
    if (this.resyncCooldownTimer !== null) {
      window.clearTimeout(this.resyncCooldownTimer);
      this.resyncCooldownTimer = null;
    }
    this.buffer = [];
    this.bidMap.clear();
    this.askMap.clear();
  }

  private scheduleResync(): void {
    if (this.destroyed || this.resyncCooldownTimer !== null) return;
    this.resyncCooldownTimer = window.setTimeout(() => {
      this.resyncCooldownTimer = null;
      void this.syncFromSnapshot();
    }, 600);
  }

  private applyRawDiff(ev: DepthDiffEvent): void {
    for (const [price, qty] of ev.b || []) {
      const nQty = Number(qty);
      if (!Number.isFinite(nQty) || nQty <= 0) {
        this.bidMap.delete(String(Number(price)));
      } else {
        this.bidMap.set(String(Number(price)), String(nQty));
      }
    }
    for (const [price, qty] of ev.a || []) {
      const nQty = Number(qty);
      if (!Number.isFinite(nQty) || nQty <= 0) {
        this.askMap.delete(String(Number(price)));
      } else {
        this.askMap.set(String(Number(price)), String(nQty));
      }
    }
  }

  private emitCurrent(
    syncStatus: BinanceOrderBookState['syncStatus'],
    origin: BinanceOrderBookState['origin'],
    note?: string
  ): void {
    const bids = buildOrderBookLevels(Array.from(this.bidMap.entries()), 'desc').slice(
      0,
      this.depthLimit
    );
    const asks = buildOrderBookLevels(Array.from(this.askMap.entries()), 'asc').slice(
      0,
      this.depthLimit
    );
    const metrics = computeOrderBookMetrics(bids, asks);

    this.onUpdate({
      symbol: this.symbol,
      lastUpdateId: this.lastAppliedU || this.snapshotLastUpdateId,
      bids,
      asks,
      ...metrics,
      syncStatus,
      depthLimit: this.depthLimit,
      updatedAt: Date.now(),
      origin,
      note,
    });
  }
}
