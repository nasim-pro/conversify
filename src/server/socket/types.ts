import type { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ConversifySocketData,
  ServerToClientEvents,
} from "../../types/socket-events";

/** Socket.IO server type with Conversify's event maps. */
export type ConversifyServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  ConversifySocketData
>;

/** Socket.IO socket type with Conversify's event maps. */
export type ConversifySocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  ConversifySocketData
>;
