import { SOCKET_EVENTS } from "../../types/socket-events";
import { authenticateSocket } from "./authenticate-socket";
import { registerCallHandlers } from "./call-events";
import {
  notifyPendingDeliveries,
  registerMessageHandlers,
} from "./message-events";
import {
  getOnlineUserIds,
  markUserOffline,
  markUserOnline,
} from "./presence";
import type { ConversifyServer } from "./types";

/**
 * Wires all Socket.IO behaviour: authentication, presence broadcasts,
 * messaging, typing indicators, and WebRTC signaling.
 */
export const registerSocketServer = (io: ConversifyServer): void => {
  io.use(authenticateSocket);

  io.on("connection", (socket) => {
    const userId = socket.data.userId;

    // Every user gets a personal room named after their id. Messages and call
    // signals are delivered to that room so all of the user's devices receive
    // them, while the sender's own socket is excluded where appropriate.
    socket.join(userId);
    markUserOnline(userId, socket.id);
    io.emit(SOCKET_EVENTS.presenceUpdate, getOnlineUserIds());

    console.log(`User connected: ${userId} (${socket.id})`);

    socket.on(SOCKET_EVENTS.presenceGet, (acknowledge) => {
      const onlineUserIds = getOnlineUserIds();
      if (typeof acknowledge === "function") {
        acknowledge(onlineUserIds);
      } else {
        socket.emit(SOCKET_EVENTS.presenceUpdate, onlineUserIds);
      }
    });

    registerMessageHandlers(io, socket);
    registerCallHandlers(io, socket);

    // Upgrade messages that were queued while this user was offline.
    void notifyPendingDeliveries(io, userId);

    socket.on("disconnect", () => {
      const peerId = socket.data.peerId;
      if (peerId) {
        io.to(peerId).emit(SOCKET_EVENTS.callEnd, { from: userId });
      }

      markUserOffline(userId, socket.id);
      io.emit(SOCKET_EVENTS.presenceUpdate, getOnlineUserIds());

      console.log(`User disconnected: ${userId} (${socket.id})`);
    });
  });
};
