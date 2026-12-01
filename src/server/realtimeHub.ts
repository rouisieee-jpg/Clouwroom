import { WebSocket } from 'ws';

export interface WsClientMeta {
  ws: WebSocket;
  userId: number;
  alias: string;
  channels: Set<string>;
}

class RealtimeHub {
  private clients = new Set<WsClientMeta>();

  addClient(meta: WsClientMeta) {
    this.clients.add(meta);
    meta.channels.add('team:global');
    meta.channels.add(`user:${meta.userId}`);
  }

  removeClient(meta: WsClientMeta) {
    this.clients.delete(meta);
  }

  subscribe(meta: WsClientMeta, channel: string) {
    if (typeof channel === 'string' && channel.length > 0 && channel.length < 120) {
      meta.channels.add(channel);
    }
  }

  unsubscribe(meta: WsClientMeta, channel: string) {
    meta.channels.delete(channel);
  }

  broadcast(channel: string, event: string, payload: unknown, excludeUserId?: number) {
    const data = JSON.stringify({ channel, event, payload, ts: Date.now() });
    for (const client of this.clients) {
      if (client.ws.readyState === WebSocket.OPEN && client.channels.has(channel)) {
        if (excludeUserId !== undefined && client.userId === excludeUserId) {
          continue;
        }
        client.ws.send(data);
      }
    }
  }

  sendToUser(userId: number, event: string, payload: unknown) {
    this.broadcast(`user:${userId}`, event, payload);
  }

  getChannelPresence(channel: string) {
    const seen = new Map<number, { userId: number; alias: string }>();
    for (const client of this.clients) {
      if (client.ws.readyState === WebSocket.OPEN && client.channels.has(channel)) {
        seen.set(client.userId, { userId: client.userId, alias: client.alias });
      }
    }
    return Array.from(seen.values());
  }
}

export const realtimeHub = new RealtimeHub();
