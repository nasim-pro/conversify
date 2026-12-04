/** Delivery state of a chat message, from oldest to newest. */
export type MessageStatus = "sent" | "delivered" | "seen";

/** A single chat message, including optional client-side delivery flags. */
export interface ChatMessage {
  _id: string;
  senderId: string;
  receiverId: string;
  message: string;
  timestamp: string | number;
  status?: MessageStatus;
  pending?: boolean;
  failed?: boolean;
}

/** Acknowledgement returned by the Socket.IO `message:send` event. */
export interface SendMessageAck {
  ok: boolean;
  message?: ChatMessage;
  error?: string;
}

/** Acknowledgement returned by the Socket.IO `message:mark-seen` event. */
export interface MarkMessagesSeenAck {
  ok: boolean;
  updated?: number;
  error?: string;
}

/**
 * A compact summary of the latest activity with one contact.
 * Used to show previews and unread badges in the contact list.
 */
export interface ConversationSummary {
  /** Id of the other participant in the conversation. */
  userId: string;
  lastMessage: string;
  lastTimestamp: string;
  lastSenderId: string;
  lastStatus?: MessageStatus;
  unreadCount: number;
}
