/// <reference types="vite/client" />
import { io, Socket } from 'socket.io-client';

const isDev = import.meta.env.DEV;
const URL = (import.meta.env as any).VITE_SERVER_URL || (isDev ? 'http://localhost:3001' : '');

let socket: Socket | null = null;

export function connect(): Socket {
  if (!socket) {
    socket = io(URL, { 
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });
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
