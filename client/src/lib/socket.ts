/// <reference types="vite/client" />
import { io, Socket } from 'socket.io-client';

const URL = (import.meta.env as any).VITE_SERVER_URL || '';

let socket: Socket | null = null;

export function connect(): Socket {
  if (!socket) {
    socket = io(URL, { transports: ['websocket', 'polling'] });
  }
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
