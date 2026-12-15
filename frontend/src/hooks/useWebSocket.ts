import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

export function useWebSocket(farmId?: string) {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [lastMessage, setLastMessage] = useState<any>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const lastOverviewInvalidateRef = useRef<number>(0);
  const queryClient = useQueryClient();

  useEffect(() => {
    let reconnectTimeout: ReturnType<typeof setTimeout>;
    let isDisposed = false;

    function connect() {
      if (isDisposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      const queryParam = farmId ? `?farmId=${farmId}` : '';
      const wsUrl = `${protocol}//${host}/ws${queryParam}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          setLastMessage(msg);

          if (msg.event === 'telemetry.updated' && msg.data) {
            const p = msg.data;

            // Instant 0ms in-place update for multi-sheep live monitoring cache
            queryClient.setQueriesData({ queryKey: ['live-monitoring'] }, (old: any) => {
              if (!Array.isArray(old)) return old;
              const idx = old.findIndex((s: any) => s.sheepId === p.sheepId || s.tagNumber === p.tagNumber);
              if (idx === -1) {
                // New auto-provisioned sheep: trigger a background fetch once
                queryClient.invalidateQueries({ queryKey: ['live-monitoring'] });
                return old;
              }
              const next = [...old];
              next[idx] = {
                ...next[idx],
                connectivityStatus: 'ONLINE',
                lastCommunicationTime: p.timestamp,
                currentActivity: p.activity ?? next[idx].currentActivity,
                movementIntensity: p.movementIntensity ?? next[idx].movementIntensity,
                lastTemperature: p.temperatureCelsius ?? next[idx].lastTemperature,
                batteryPercentage: p.batteryPercentage ?? next[idx].batteryPercentage,
                wifiRssi: p.wifiRssi ?? next[idx].wifiRssi,
                accelMagnitude: p.accelMagnitude ?? next[idx].accelMagnitude,
                motionState: p.motionState ?? next[idx].motionState,
                isFallDetected: p.isFallDetected ?? false,
                isCollarLostOrOnTable: p.isCollarLostOrOnTable ?? false,
              };
              return next;
            });

            // Throttle overview invalidation to at most once every 5s
            const now = Date.now();
            if (now - lastOverviewInvalidateRef.current > 5000) {
              lastOverviewInvalidateRef.current = now;
              queryClient.invalidateQueries({ queryKey: ['overview'] });
            }
          } else if (msg.event === 'alert.new' || msg.event === 'alert.created' || msg.event === 'alert.updated') {
            queryClient.invalidateQueries({ queryKey: ['alerts'] });
            queryClient.invalidateQueries({ queryKey: ['overview'] });
            queryClient.invalidateQueries({ queryKey: ['live-monitoring'] });
          } else if (msg.event === 'device.status_changed' || msg.event === 'device.status.updated') {
            queryClient.invalidateQueries({ queryKey: ['live-monitoring'] });
          }
        } catch {}
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (!isDisposed) {
          reconnectTimeout = setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      isDisposed = true;
      clearTimeout(reconnectTimeout);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [farmId, queryClient]);

  return { isConnected, lastMessage };
}
