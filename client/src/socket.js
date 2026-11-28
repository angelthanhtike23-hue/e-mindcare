import { io } from 'socket.io-client';
import { getToken } from './api';

let socket = null;

export function connectSocket() {
  const token = getToken();
  if (!token) return null;
  if (socket?.connected) return socket;
  if (socket) socket.disconnect();

  const defaultUrl = import.meta.env.DEV ? 'http://localhost:5000' : undefined;

  socket = io(import.meta.env.VITE_SOCKET_URL || defaultUrl, {
    auth: { token },
    transports: ['websocket', 'polling']
  });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
