import { SOCKET_EVENTS } from "../../types/socket-events";
import { isUserOnline } from "./presence";
import type { ConversifyServer, ConversifySocket } from "./types";

/**
 * Registers WebRTC signaling handlers for one connected socket.
 * The server never touches media; it only relays offers, answers, ICE
 * candidates, and call lifecycle notices between the two peers.
 */
export const registerCallHandlers = (
  io: ConversifyServer,
  socket: ConversifySocket,
): void => {
  socket.on(SOCKET_EVENTS.callOffer, (payload) => {
    const recipientId = String(payload?.to ?? "");
    if (!recipientId || !payload?.offer) return;

    if (!isUserOnline(recipientId)) {
      socket.emit(SOCKET_EVENTS.callUnavailable, { to: recipientId });
      return;
    }

    socket.data.peerId = recipientId;
    io.to(recipientId).emit(SOCKET_EVENTS.callOffer, {
      from: socket.data.userId,
      fromName: socket.data.name,
      offer: payload.offer,
      callType: payload.callType === "video" ? "video" : "audio",
    });
  });

  socket.on(SOCKET_EVENTS.callAnswer, (payload) => {
    const recipientId = String(payload?.to ?? "");
    if (!recipientId || !payload?.answer) return;

    socket.data.peerId = recipientId;
    io.to(recipientId).emit(SOCKET_EVENTS.callAnswer, {
      from: socket.data.userId,
      answer: payload.answer,
    });
  });

  socket.on(SOCKET_EVENTS.callCandidate, (payload) => {
    const recipientId = String(payload?.to ?? "");
    if (!recipientId || !payload?.candidate) return;

    io.to(recipientId).emit(SOCKET_EVENTS.callCandidate, {
      from: socket.data.userId,
      candidate: payload.candidate,
    });
  });

  socket.on(SOCKET_EVENTS.callEnd, (payload) => {
    const recipientId = String(payload?.to ?? socket.data.peerId ?? "");
    if (!recipientId) return;

    socket.data.peerId = undefined;
    io.to(recipientId).emit(SOCKET_EVENTS.callEnd, {
      from: socket.data.userId,
    });
  });

  socket.on(SOCKET_EVENTS.callReject, (payload) => {
    const recipientId = String(payload?.to ?? "");
    if (!recipientId) return;

    socket.data.peerId = undefined;
    io.to(recipientId).emit(SOCKET_EVENTS.callRejected, {
      from: socket.data.userId,
    });
  });
};
