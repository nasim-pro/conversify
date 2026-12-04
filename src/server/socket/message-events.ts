import { connectToDatabase } from "../db/mongoose";
import { AppError } from "../errors";
import { createChatMessage } from "../services/message.service";
import { SOCKET_EVENTS } from "../../types/socket-events";
import type { ConversifyServer, ConversifySocket } from "./types";

/**
 * Registers chat-related socket handlers for one connected socket.
 * Messages are persisted before being delivered, so history and live delivery
 * never disagree.
 */
export const registerMessageHandlers = (
  io: ConversifyServer,
  socket: ConversifySocket,
): void => {
  socket.on(SOCKET_EVENTS.messageSend, async (payload, acknowledge) => {
    try {
      await connectToDatabase();

      const message = await createChatMessage({
        senderId: socket.data.userId,
        receiverId: String(payload?.receiverId ?? ""),
        message: payload?.message,
      });

      io.to(message.receiverId).emit(SOCKET_EVENTS.messageReceive, message);
      acknowledge?.({ ok: true, message });
    } catch (error) {
      const errorMessage =
        error instanceof AppError ? error.message : "Could not send message";

      if (!(error instanceof AppError)) {
        console.error("message:send error:", error);
      }

      acknowledge?.({ ok: false, error: errorMessage });
    }
  });

  socket.on(SOCKET_EVENTS.typingUpdate, (payload) => {
    const recipientId = String(payload?.to ?? "");
    if (!recipientId) return;

    socket.to(recipientId).emit(SOCKET_EVENTS.typingUpdate, {
      from: socket.data.userId,
      isTyping: Boolean(payload?.isTyping),
    });
  });
};
