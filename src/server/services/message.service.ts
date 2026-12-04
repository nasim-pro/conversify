import mongoose from "mongoose";
import type {
  ChatMessage,
  ConversationSummary,
  MessageStatus,
} from "../../types/message";
import {
  DEFAULT_HISTORY_LIMIT,
  MAX_HISTORY_LIMIT,
  MAX_MESSAGE_LENGTH,
} from "../constants";
import { AppError } from "../errors";
import { Message, type MessageDocument } from "../models/message.model";
import { clampInteger } from "../validation";
import { userExists } from "./user.service";

/** Input for creating a new chat message. */
export interface CreateMessageInput {
  senderId: string;
  receiverId: string;
  message: unknown;
}

/**
 * Converts a Mongoose message (document or lean object) into the API shape,
 * normalising ObjectIds and timestamps into JSON-friendly strings.
 */
export const toChatMessage = (
  message: MessageDocument | Record<string, unknown>,
): ChatMessage => {
  const source =
    typeof (message as { toObject?: unknown }).toObject === "function"
      ? (message as mongoose.HydratedDocument<MessageDocument>).toObject()
      : message;

  const raw = source as Record<string, unknown>;

  return {
    _id: String(raw._id),
    senderId: String(raw.senderId),
    receiverId: String(raw.receiverId),
    message: String(raw.message),
    timestamp: new Date(raw.timestamp as string | number | Date).toISOString(),
    // Older documents predate the status field, so treat them as sent.
    status: (raw.status as MessageStatus | undefined) ?? "sent",
  };
};

/**
 * Loads the most recent messages between the caller and one contact.
 * Results are returned oldest-to-newest so they can be rendered directly.
 */
export const getConversationHistory = async (
  currentUserId: string,
  selectedUserId: string,
  requestedLimit: unknown,
): Promise<ChatMessage[]> => {
  if (!selectedUserId) {
    throw new AppError("selectedUserId is required", 400);
  }

  if (!mongoose.isValidObjectId(selectedUserId)) {
    throw new AppError("selectedUserId is invalid", 400);
  }

  if (currentUserId === selectedUserId) {
    throw new AppError("You cannot open a conversation with yourself", 400);
  }

  const limit = clampInteger(
    requestedLimit,
    DEFAULT_HISTORY_LIMIT,
    1,
    MAX_HISTORY_LIMIT,
  );

  const messages = await Message.find({
    $or: [
      { senderId: selectedUserId, receiverId: currentUserId },
      { senderId: currentUserId, receiverId: selectedUserId },
    ],
  })
    .select("-__v")
    .sort({ timestamp: -1 })
    .limit(limit)
    .lean();

  return messages
    .reverse()
    .map((message) =>
      toChatMessage(message as unknown as Record<string, unknown>),
    );
};

/**
 * Validates and persists a chat message, then returns the public payload
 * that should be delivered over Socket.IO.
 */
export const createChatMessage = async ({
  senderId,
  receiverId,
  message,
}: CreateMessageInput): Promise<ChatMessage> => {
  const text = typeof message === "string" ? message.trim() : "";

  if (!receiverId || !text) {
    throw new AppError("receiverId and message are required", 400);
  }

  if (senderId === receiverId) {
    throw new AppError("You cannot message yourself", 400);
  }

  if (!mongoose.isValidObjectId(receiverId)) {
    throw new AppError("Invalid recipient", 400);
  }

  if (text.length > MAX_MESSAGE_LENGTH) {
    throw new AppError("Message is too long", 400);
  }

  if (!(await userExists(receiverId))) {
    throw new AppError("Recipient no longer exists", 404);
  }

  const created = await Message.create({
    senderId,
    receiverId,
    message: text,
    status: "sent",
  });

  return toChatMessage(created);
};

/**
 * Marks one stored message as delivered to the recipient.
 * Returns the updated message, or null when it no longer exists.
 */
export const markMessageAsDelivered = async (
  messageId: string,
): Promise<ChatMessage | null> => {
  const updated = await Message.findByIdAndUpdate(
    messageId,
    { $set: { status: "delivered", deliveredAt: new Date() } },
    { new: true },
  ).lean();

  return updated
    ? toChatMessage(updated as unknown as Record<string, unknown>)
    : null;
};

/**
 * Marks every not-yet-delivered message addressed to a user as delivered.
 * This runs when the user reconnects, so senders eventually see double ticks
 * even if the recipient was offline when the message was written.
 *
 * Returns the unique sender ids that need a delivery notification.
 */
export const markIncomingMessagesAsDelivered = async (
  receiverId: string,
): Promise<string[]> => {
  const pendingSenderIds = await Message.find({
    receiverId,
    status: "sent",
  }).distinct("senderId");

  if (pendingSenderIds.length === 0) return [];

  await Message.updateMany(
    { receiverId, status: "sent" },
    { $set: { status: "delivered", deliveredAt: new Date() } },
  );

  return pendingSenderIds.map(String);
};

/**
 * Marks every message from one peer to the reader as seen.
 * Returns how many documents changed so callers can avoid empty broadcasts.
 */
export const markConversationAsSeen = async (
  readerId: string,
  peerId: string,
): Promise<number> => {
  const result = await Message.updateMany(
    {
      senderId: peerId,
      receiverId: readerId,
      status: { $ne: "seen" },
    },
    { $set: { status: "seen", seenAt: new Date() } },
  );

  return result.modifiedCount;
};

/** Shape returned by the conversation-summary aggregation below. */
interface ConversationSummaryRow {
  _id: string;
  lastMessage: string;
  lastTimestamp: Date;
  lastSenderId: string;
  lastStatus?: MessageStatus;
  unreadCount: number;
}

/**
 * Builds one row per contact the user has exchanged messages with.
 * Each row contains the latest message and the number of unread incoming
 * messages, which powers previews and badges in the contact list.
 */
export const getConversationSummaries = async (
  currentUserId: string,
): Promise<ConversationSummary[]> => {
  const rows = await Message.aggregate<ConversationSummaryRow>([
    {
      $match: {
        $or: [{ senderId: currentUserId }, { receiverId: currentUserId }],
      },
    },
    {
      // Normalise both directions into one "peer" id per conversation.
      $addFields: {
        peerId: {
          $cond: [
            { $eq: ["$senderId", currentUserId] },
            "$receiverId",
            "$senderId",
          ],
        },
      },
    },
    { $sort: { timestamp: -1 } },
    {
      $group: {
        _id: "$peerId",
        lastMessage: { $first: "$message" },
        lastTimestamp: { $first: "$timestamp" },
        lastSenderId: { $first: "$senderId" },
        lastStatus: { $first: "$status" },
        unreadCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$receiverId", currentUserId] },
                  { $ne: ["$status", "seen"] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
    { $sort: { lastTimestamp: -1 } },
    { $limit: 200 },
  ]);

  return rows.map((row) => ({
    userId: String(row._id),
    lastMessage: row.lastMessage,
    lastTimestamp: new Date(row.lastTimestamp).toISOString(),
    lastSenderId: String(row.lastSenderId),
    lastStatus: row.lastStatus ?? "sent",
    unreadCount: row.unreadCount,
  }));
};
