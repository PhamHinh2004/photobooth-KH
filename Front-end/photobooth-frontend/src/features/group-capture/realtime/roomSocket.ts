import { io, Socket } from 'socket.io-client';
import { API_SOCKET_ORIGIN } from '@/shared/api/apiConfig';

export function connectRoomSocket(token: string, roomId: string): Socket {
  const socket = io(`${API_SOCKET_ORIGIN}/rooms`, { auth: { token } });
  
  socket.on('connect', () => {
    socket.emit('room:join', roomId);
  });
  
  return socket;
}

export function syncServerClock(socket: Socket): Promise<number> {
  return new Promise((resolve) => {
    let settled = false;
    let timeout: number | undefined;
    let requestSync = () => {};
    const finish = (offset = 0) => {
      if (settled) return;
      settled = true;
      if (timeout !== undefined) window.clearTimeout(timeout);
      socket.off('connect', requestSync);
      resolve(offset);
    };
    requestSync = () => {
      const startedAt = Date.now();
      const startedMonotonic = performance.now();
      socket.emit('room:time_sync', (response: { serverTime?: number }) => {
        const elapsed = performance.now() - startedMonotonic;
        if (typeof response?.serverTime !== 'number') {
          finish();
          return;
        }

        const estimatedClientTimeAtResponse = startedAt + elapsed / 2;
        finish(response.serverTime - estimatedClientTimeAtResponse);
      });
    };
    timeout = window.setTimeout(() => finish(), 3000);

    if (socket.connected) {
      requestSync();
    } else {
      socket.once('connect', requestSync);
    }
  });
}
