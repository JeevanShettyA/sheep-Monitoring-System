import { WebSocket } from 'ws';
import { FastifyInstance } from 'fastify';

interface ClientConnection {
  ws: WebSocket;
  farmId?: string;
  isAlive: boolean;
}

class WebSocketHub {
  private clients: Set<ClientConnection> = new Set();
  private pingInterval: NodeJS.Timeout | null = null;

  public init(fastify: FastifyInstance) {
    // Regular ping/pong to drop dead connections
    this.pingInterval = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.clients.delete(client);
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          this.clients.delete(client);
        }
      }
    }, 30000);
  }

  public registerClient(ws: WebSocket, farmId?: string) {
    const client: ClientConnection = {
      ws,
      farmId,
      isAlive: true,
    };
    this.clients.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'subscribe_farm' && msg.farmId) {
          client.farmId = msg.farmId;
          ws.send(JSON.stringify({ type: 'subscribed', farmId: msg.farmId }));
        }
      } catch (err) {
        // ignore malformed client messages
      }
    });

    ws.on('close', () => {
      this.clients.delete(client);
    });

    ws.on('error', () => {
      this.clients.delete(client);
    });

    // Send initial welcome
    ws.send(JSON.stringify({
      type: 'connection_established',
      timestamp: new Date().toISOString(),
      connectedClientsCount: this.clients.size,
    }));
  }

  public broadcast(event: string, payload: any, targetFarmId?: string) {
    const message = JSON.stringify({
      event,
      timestamp: new Date().toISOString(),
      data: payload,
    });

    for (const client of this.clients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        if (!targetFarmId || !client.farmId || client.farmId === targetFarmId) {
          try {
            client.ws.send(message);
          } catch (err) {
            console.error('[WebSocket] Failed to send message to client:', err);
          }
        }
      }
    }
  }

  public close() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
    }
    for (const client of this.clients) {
      client.ws.close();
    }
    this.clients.clear();
  }
}

export const wsHub = new WebSocketHub();

