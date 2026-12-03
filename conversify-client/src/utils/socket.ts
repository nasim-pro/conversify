import { io, type Socket } from "socket.io-client";
import { API_BASE_URL, getToken } from "./api";

let socket: Socket | null = null;

/**
 * Returns a single shared Socket.IO connection authenticated with the JWT.
 * The connection is created lazily so it never runs during server rendering.
 */
export const getSocket = (): Socket => {
  if (!socket) {
    socket = io(API_BASE_URL, {
      autoConnect: false,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      auth: (cb) => cb({ token: getToken() ?? "" }),
    });
  }

  if (!socket.connected) {
    socket.auth = { token: getToken() ?? "" };
    socket.connect();
  }

  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};

export default getSocket;
