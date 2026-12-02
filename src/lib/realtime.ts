import { useEffect, useState } from 'react';
import { getApiBaseUrl, getFirebaseTokenInMemory, getNativeSessionToken } from './api';

type Listener = (msg: { channel: string; event: string; payload: any }) => void;

class RealtimeClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private subscribedChannels = new Set<string>();
  private reconnectTimer: number | null = null;
  private isConnecting = false;
  private statusListeners = new Set<(connected: boolean) => void>();
  public connected = false;

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (this.isConnecting) return;
    this.isConnecting = true;

    const apiBase = getApiBaseUrl();
    const wsOrigin = apiBase
      ? apiBase.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:')
      : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;

    const params = new URLSearchParams();
    const token = getFirebaseTokenInMemory();
    const session = getNativeSessionToken();
    if (token) params.set('token', token);
    if (session) params.set('session', session);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const ws = new WebSocket(`${wsOrigin}/ws${qs}`);
    this.ws = ws;

    ws.onopen = () => {
      this.isConnecting = false;
      this.connected = true;
      this.notifyStatus(true);
      for (const ch of this.subscribedChannels) {
        ws.send(JSON.stringify({ action: 'subscribe', channel: ch }));
      }
    };

    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        for (const listener of this.listeners) {
          listener(parsed);
        }
      } catch {
        // ignore invalid frames
      }
    };

    ws.onclose = () => {
      this.isConnecting = false;
      this.connected = false;
      this.notifyStatus(false);
      this.ws = null;
      if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
    };

    ws.onerror = () => {
      this.isConnecting = false;
    };
  }

  disconnect() {
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.notifyStatus(false);
  }

  subscribe(channel: string) {
    this.subscribedChannels.add(channel);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: 'subscribe', channel }));
    }
  }

  unsubscribe(channel: string) {
    this.subscribedChannels.delete(channel);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: 'unsubscribe', channel }));
    }
  }

  send(action: string, channel: string, payload: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action, channel, payload }));
    }
  }

  onMessage(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onStatus(listener: (connected: boolean) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.connected);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private notifyStatus(connected: boolean) {
    for (const s of this.statusListeners) s(connected);
  }
}

export const realtimeClient = new RealtimeClient();

export function useRealtimeStatus() {
  const [connected, setConnected] = useState(realtimeClient.connected);
  useEffect(() => realtimeClient.onStatus(setConnected), []);
  return connected;
}
