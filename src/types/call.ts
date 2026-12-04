/** The two media modes supported by the calling UI. */
export type CallKind = "audio" | "video";

/** Every state a WebRTC call can be in. */
export type CallStatus =
  | "idle"
  | "calling"
  | "incoming"
  | "active"
  | "ended"
  | "error";

/** An incoming call waiting for the user to accept or decline it. */
export interface IncomingCall {
  from: string;
  name: string;
  kind: CallKind;
  offer: RTCSessionDescriptionInit;
}

/** The state and controls exposed by the `useWebRTCCall` hook. */
export interface WebRTCCall {
  status: CallStatus;
  kind: CallKind;
  incoming: IncomingCall | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  error: string | null;
  muted: boolean;
  cameraOff: boolean;
  startCall: (kind: CallKind) => Promise<void>;
  acceptCall: () => Promise<void>;
  declineCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
  clearError: () => void;
}
