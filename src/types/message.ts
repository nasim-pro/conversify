/** A single chat message, including optional client-side delivery flags. */
export interface ChatMessage {
  _id: string;
  senderId: string;
  receiverId: string;
  message: string;
  timestamp: string | number;
  pending?: boolean;
  failed?: boolean;
}

/** Acknowledgement returned by the Socket.IO `message:send` event. */
export interface SendMessageAck {
  ok: boolean;
  message?: ChatMessage;
  error?: string;
}
