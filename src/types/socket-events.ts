import type { CallKind } from "./call";
import type {
  ChatMessage,
  MarkMessagesSeenAck,
  SendMessageAck,
} from "./message";

/**
 * Canonical Socket.IO event names shared by the browser and the server.
 * Using constants keeps both sides in sync and avoids stringly-typed bugs.
 */
export const SOCKET_EVENTS = {
  presenceGet: "presence:get",
  presenceUpdate: "presence:update",
  messageSend: "message:send",
  messageReceive: "message:receive",
  messageDelivered: "message:delivered",
  messageMarkSeen: "message:mark-seen",
  messageSeen: "message:seen",
  typingUpdate: "typing:update",
  callOffer: "call:offer",
  callAnswer: "call:answer",
  callCandidate: "call:candidate",
  callEnd: "call:end",
  callReject: "call:reject",
  callRejected: "call:rejected",
  callUnavailable: "call:unavailable",
} as const;

/** Payload for sending a chat message. */
export interface SendMessagePayload {
  receiverId: string;
  message: string;
}

/** Payload for marking every message in one conversation as seen. */
export interface MarkMessagesSeenPayload {
  peerId: string;
}

/** Notice that the peer received messages from the current user. */
export interface MessageDeliveredEventPayload {
  /** Id of the user whose device received the messages. */
  by: string;
}

/** Notice that the peer has read messages from the current user. */
export interface MessageSeenEventPayload {
  /** Id of the user who read the messages. */
  by: string;
}

/** Payload for starting or stopping a typing indicator. */
export interface TypingUpdatePayload {
  to: string;
  isTyping: boolean;
}

/** Typing indicator forwarded to the recipient. */
export interface TypingEventPayload {
  from: string;
  isTyping: boolean;
}

/** Payload for initiating a WebRTC call. */
export interface CallOfferPayload {
  to: string;
  offer: RTCSessionDescriptionInit;
  callType: CallKind;
}

/** Offer forwarded to the recipient of a call. */
export interface CallOfferEventPayload {
  from: string;
  fromName: string;
  offer: RTCSessionDescriptionInit;
  callType: CallKind;
}

/** Payload for answering a WebRTC call. */
export interface CallAnswerPayload {
  to: string;
  answer: RTCSessionDescriptionInit;
}

/** Answer forwarded back to the caller. */
export interface CallAnswerEventPayload {
  from: string;
  answer: RTCSessionDescriptionInit;
}

/** Payload for forwarding an ICE candidate. */
export interface CallCandidatePayload {
  to: string;
  candidate: RTCIceCandidateInit;
}

/** ICE candidate forwarded to the peer. */
export interface CallCandidateEventPayload {
  from: string;
  candidate: RTCIceCandidateInit;
}

/** Payload for ending an active call. */
export interface CallEndPayload {
  to?: string;
}

/** Notice that the remote peer ended the call. */
export interface CallEndEventPayload {
  from: string;
}

/** Notice that the remote peer declined the call. */
export interface CallRejectedEventPayload {
  from: string;
}

/** Notice that the callee is not online. */
export interface CallUnavailablePayload {
  to: string;
}

/** Events the browser sends to the server. */
export interface ClientToServerEvents {
  [SOCKET_EVENTS.presenceGet]: (ack?: (userIds: string[]) => void) => void;
  [SOCKET_EVENTS.messageSend]: (
    payload: SendMessagePayload,
    ack?: (response: SendMessageAck) => void,
  ) => void;
  [SOCKET_EVENTS.messageMarkSeen]: (
    payload: MarkMessagesSeenPayload,
    ack?: (response: MarkMessagesSeenAck) => void,
  ) => void;
  [SOCKET_EVENTS.typingUpdate]: (payload: TypingUpdatePayload) => void;
  [SOCKET_EVENTS.callOffer]: (payload: CallOfferPayload) => void;
  [SOCKET_EVENTS.callAnswer]: (payload: CallAnswerPayload) => void;
  [SOCKET_EVENTS.callCandidate]: (payload: CallCandidatePayload) => void;
  [SOCKET_EVENTS.callEnd]: (payload: CallEndPayload) => void;
  [SOCKET_EVENTS.callReject]: (payload: CallEndPayload) => void;
}

/** Events the server sends to the browser. */
export interface ServerToClientEvents {
  [SOCKET_EVENTS.presenceUpdate]: (userIds: string[]) => void;
  [SOCKET_EVENTS.messageReceive]: (message: ChatMessage) => void;
  [SOCKET_EVENTS.messageDelivered]: (
    payload: MessageDeliveredEventPayload,
  ) => void;
  [SOCKET_EVENTS.messageSeen]: (payload: MessageSeenEventPayload) => void;
  [SOCKET_EVENTS.typingUpdate]: (payload: TypingEventPayload) => void;
  [SOCKET_EVENTS.callOffer]: (payload: CallOfferEventPayload) => void;
  [SOCKET_EVENTS.callAnswer]: (payload: CallAnswerEventPayload) => void;
  [SOCKET_EVENTS.callCandidate]: (payload: CallCandidateEventPayload) => void;
  [SOCKET_EVENTS.callEnd]: (payload: CallEndEventPayload) => void;
  [SOCKET_EVENTS.callRejected]: (payload: CallRejectedEventPayload) => void;
  [SOCKET_EVENTS.callUnavailable]: (payload: CallUnavailablePayload) => void;
}

/** Per-socket data populated by the authentication middleware. */
export interface ConversifySocketData {
  userId: string;
  name: string;
  peerId?: string;
}
