import mongoose from "mongoose";
import type { MessageStatus } from "../../types/message";

/** The stored shape of a chat message document. */
export interface MessageDocument {
  senderId: string;
  receiverId: string;
  message: string;
  timestamp: Date;
  /** Progresses sent → delivered → seen as the recipient's device responds. */
  status: MessageStatus;
  deliveredAt?: Date;
  seenAt?: Date;
}

const messageSchema = new mongoose.Schema<MessageDocument>({
  senderId: { type: String, required: true, index: true },
  receiverId: { type: String, required: true, index: true },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  timestamp: { type: Date, default: Date.now },
  status: {
    type: String,
    enum: ["sent", "delivered", "seen"],
    default: "sent",
    index: true,
  },
  deliveredAt: { type: Date },
  seenAt: { type: Date },
});

// Speeds up the common "latest messages between two users" query.
messageSchema.index({ senderId: 1, receiverId: 1, timestamp: -1 });
// Speeds up unread counts and marking a whole conversation as seen.
messageSchema.index({ receiverId: 1, senderId: 1, status: 1 });

/**
 * Reuses an existing compiled model during Next.js hot reloads, which avoids
 * Mongoose's "OverwriteModelError" in development.
 */
export const Message =
  mongoose.models.Message ??
  mongoose.model<MessageDocument>("Message", messageSchema);
