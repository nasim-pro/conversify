import mongoose from "mongoose";
import type { ChatMessage } from "../../types/message";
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
  });

  return toChatMessage(created);
};
