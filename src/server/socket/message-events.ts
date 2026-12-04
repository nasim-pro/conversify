import mongoose from "mongoose";
import { connectToDatabase } from "../db/mongoose";
import { AppError } from "../errors";
import {
  createChatMessage,
  markConversationAsSeen,
  markIncomingMessagesAsDelivered,
  markMessageAsDelivered,
} from "../services/message.service";
import { SOCKET_EVENTS } from "../../types/socket-events";
import { isUserOnline } from "./presence";
import type { ConversifyServer, ConversifySocket } from "./types";

/**
 * Delivers delivery receipts for messages that reached a user while they were
 * offline. Called after a socket connects; senders then upgrade their single
 * ticks to double ticks.
 */
export const notifyPendingDeliveries = async (
  io: ConversifyServer,
  userId: string,
): Promise<void> => {
  try {
    await connectToDatabase();

    const senderIds = await markIncomingMessagesAsDelivered(userId);
    for (const senderId of senderIds) {
      io.to(senderId).emit(SOCKET_EVENTS.messageDelivered, { by: userId });
    }
  } catch (error) {
    console.error("Could not mark pending messages as delivered:", error);
  }
};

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

      let message = await createChatMessage({
        senderId: socket.data.userId,
        receiverId: String(payload?.receiverId ?? ""),
        message: payload?.message,
      });

      // If the recipient is online, the message is considered delivered as
      // soon as it is handed to their room. Offline messages stay "sent" and
      // are upgraded when that user reconnects.
      if (isUserOnline(message.receiverId)) {
        message =
          (await markMessageAsDelivered(message._id)) ?? message;

        io.to(message.senderId).emit(SOCKET_EVENTS.messageDelivered, {
          by: message.receiverId,
        });
      }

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

  socket.on(SOCKET_EVENTS.messageMarkSeen, async (payload, acknowledge) => {
    const peerId = String(payload?.peerId ?? "");

    if (!peerId || !mongoose.isValidObjectId(peerId)) {
      acknowledge?.({ ok: false, error: "Invalid conversation" });
      return;
    }

    if (peerId === socket.data.userId) {
      acknowledge?.({ ok: false, error: "Invalid conversation" });
      return;
    }

    try {
      await connectToDatabase();

      const updated = await markConversationAsSeen(socket.data.userId, peerId);

      // Only notify the peer when something actually changed, so repeated
      // "seen" calls from an open chat do not spam the sender.
      if (updated > 0) {
        io.to(peerId).emit(SOCKET_EVENTS.messageSeen, {
          by: socket.data.userId,
        });
      }

      acknowledge?.({ ok: true, updated });
    } catch (error) {
      console.error("message:mark-seen error:", error);
      acknowledge?.({ ok: false, error: "Could not update message status" });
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
