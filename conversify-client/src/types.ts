export interface User {
  _id: string;
  name: string;
  email?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChatMessage {
  _id: string;
  senderId: string;
  receiverId: string;
  message: string;
  timestamp: string | number;
  pending?: boolean;
  failed?: boolean;
}

export interface SendMessageAck {
  ok: boolean;
  message?: ChatMessage;
  error?: string;
}
