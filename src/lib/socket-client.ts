import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@/types/socket-events";
import { getToken } from "./auth-session";

/** The shared typed Socket.IO client instance. */
type ConversifyClientSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;

let socket: ConversifyClientSocket | null = null;

/**
 * Returns one shared, authenticated Socket.IO connection to the current origin.
 * The connection is created lazily so it never runs during server rendering,
 * and the auth callback refreshes the JWT for every reconnect attempt.
 */
export const getSocket = (): ConversifyClientSocket => {
  if (!socket) {
    socket = io({
      autoConnect: false,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      auth: (callback) => callback({ token: getToken() ?? "" }),
    });
  }

  if (!socket.connected) {
    socket.auth = { token: getToken() ?? "" };
    socket.connect();
  }

  return socket;
};

/** Removes listeners and closes the shared Socket.IO connection. */
export const disconnectSocket = (): void => {
  if (!socket) return;

  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
};
