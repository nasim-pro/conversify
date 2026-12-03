"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "../types";
import { getSocket } from "../utils/socket";

export type CallKind = "audio" | "video";
export type CallStatus =
  | "idle"
  | "calling"
  | "incoming"
  | "active"
  | "ended"
  | "error";

export interface IncomingCall {
  from: string;
  name: string;
  kind: CallKind;
  offer: RTCSessionDescriptionInit;
}

interface OfferEvent {
  from?: string;
  fromName?: string;
  offer?: RTCSessionDescriptionInit;
  callType?: CallKind;
}

interface AnswerEvent {
  answer?: RTCSessionDescriptionInit;
}

interface CandidateEvent {
  candidate?: RTCIceCandidateInit;
}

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

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

const mediaErrorMessage = (error: unknown): string => {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return "Camera/microphone permission was denied. Please allow access and try again.";
    }
    if (error.name === "NotFoundError") {
      return "No camera or microphone was found on this device.";
    }
    if (error.name === "NotReadableError") {
      return "Your camera or microphone is already in use by another app.";
    }
  }
  return error instanceof Error ? error.message : "Could not start the call.";
};

const getMedia = async (kind: CallKind) => {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("This browser does not support audio/video calls.");
  }

  return navigator.mediaDevices.getUserMedia({
    audio: true,
    video:
      kind === "video"
        ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }
        : false,
  });
};

export const useWebRTCCall = (selectedUser: User | null): WebRTCCall => {
  const [status, setStatusState] = useState<CallStatus>("idle");
  const statusRef = useRef<CallStatus>("idle");
  const [kind, setKindState] = useState<CallKind>("audio");
  const [incoming, setIncomingState] = useState<IncomingCall | null>(null);
  const incomingRef = useRef<IncomingCall | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerIdRef = useRef<string | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const selectedUserRef = useRef<User | null>(selectedUser);
  const previousSelectedIdRef = useRef<string | undefined>(selectedUser?._id);
  const mountedRef = useRef(true);

  const setStatus = useCallback((next: CallStatus) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  const setKind = useCallback((next: CallKind) => {
    setKindState(next);
  }, []);

  const setIncoming = useCallback((next: IncomingCall | null) => {
    incomingRef.current = next;
    setIncomingState(next);
  }, []);

  const closePeer = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingCandidatesRef.current = [];
    setRemoteStream(null);
  }, []);

  const stopLocalStream = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
  }, []);

  const resetCall = useCallback(() => {
    closePeer();
    stopLocalStream();
    peerIdRef.current = null;
    setIncoming(null);
    setMuted(false);
    setCameraOff(false);
  }, [closePeer, setIncoming, stopLocalStream]);

  const endCall = useCallback(() => {
    const peerId = peerIdRef.current ?? incomingRef.current?.from;
    if (peerId) {
      getSocket().emit("end_call", { to: peerId });
    }
    resetCall();
    setStatus("idle");
  }, [resetCall, setStatus]);

  const createPeerConnection = useCallback(
    (peerId: string) => {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerIdRef.current = peerId;

      pc.onicecandidate = (event) => {
        if (event.candidate && peerIdRef.current) {
          getSocket().emit("candidate", {
            to: peerIdRef.current,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) setRemoteStream(stream);
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          setStatus("active");
        } else if (pc.connectionState === "failed") {
          setError("The connection failed. Please try the call again.");
          setStatus("error");
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [setStatus],
  );

  const startCall = useCallback(
    async (nextKind: CallKind) => {
      const target = selectedUserRef.current;
      if (!target) {
        setError("Select a contact before starting a call.");
        setStatus("error");
        return;
      }

      if (["calling", "active", "incoming"].includes(statusRef.current)) return;

      resetCall();
      setError(null);
      setKind(nextKind);
      setStatus("calling");

      try {
        const stream = await getMedia(nextKind);
        if (!mountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        localStreamRef.current = stream;
        setLocalStream(stream);

        const pc = createPeerConnection(target._id);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        getSocket().emit("offer", {
          to: target._id,
          offer,
          callType: nextKind,
        });
      } catch (callError) {
        console.error("startCall error:", callError);
        resetCall();
        setError(mediaErrorMessage(callError));
        setStatus("error");
      }
    },
    [createPeerConnection, resetCall, setKind, setStatus],
  );

  const acceptCall = useCallback(async () => {
    const call = incomingRef.current;
    if (!call) return;

    setError(null);
    setKind(call.kind);
    setStatus("calling");

    try {
      const stream = await getMedia(call.kind);
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(call.from);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(call.offer));

      const pending = pendingCandidatesRef.current;
      pendingCandidatesRef.current = [];
      for (const candidate of pending) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (candidateError) {
          console.warn("Could not add queued ICE candidate:", candidateError);
        }
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      getSocket().emit("answer", { to: call.from, answer });

      setIncoming(null);
      setStatus("active");
    } catch (callError) {
      console.error("acceptCall error:", callError);
      resetCall();
      setError(mediaErrorMessage(callError));
      setStatus("error");
    }
  }, [createPeerConnection, resetCall, setIncoming, setKind, setStatus]);

  const declineCall = useCallback(() => {
    const call = incomingRef.current;
    if (call) {
      getSocket().emit("reject_call", { to: call.from });
    }
    resetCall();
    setStatus("idle");
  }, [resetCall, setStatus]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    setMuted((previous) => {
      const next = !previous;
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    setCameraOff((previous) => {
      const next = !previous;
      stream.getVideoTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    if (statusRef.current === "error") setStatus("idle");
  }, [setStatus]);

  const handleOffer = useCallback(
    (data: OfferEvent) => {
      if (!data?.from || !data?.offer) return;

      if (statusRef.current === "calling" || statusRef.current === "active") {
        getSocket().emit("reject_call", { to: data.from });
        return;
      }

      resetCall();
      const nextKind: CallKind = data.callType === "video" ? "video" : "audio";
      setKind(nextKind);
      peerIdRef.current = data.from;
      setIncoming({
        from: data.from,
        name: data.fromName || "Someone",
        kind: nextKind,
        offer: data.offer,
      });
      setStatus("incoming");
    },
    [resetCall, setIncoming, setKind, setStatus],
  );

  const handleAnswer = useCallback(
    async (data: AnswerEvent) => {
      if (!data?.answer || !pcRef.current) return;
      try {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription(data.answer),
        );

        const pending = pendingCandidatesRef.current;
        pendingCandidatesRef.current = [];
        for (const candidate of pending) {
          try {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (candidateError) {
            console.warn("Could not add queued ICE candidate:", candidateError);
          }
        }
        setStatus("active");
      } catch (answerError) {
        console.error("handleAnswer error:", answerError);
        setError("Could not establish the call.");
        setStatus("error");
      }
    },
    [setStatus],
  );

  const handleCandidate = useCallback((data: CandidateEvent) => {
    if (!data?.candidate) return;
    if (pcRef.current?.remoteDescription) {
      pcRef.current
        .addIceCandidate(new RTCIceCandidate(data.candidate))
        .catch((candidateError) =>
          console.warn("Could not add ICE candidate:", candidateError),
        );
    } else {
      pendingCandidatesRef.current.push(data.candidate);
    }
  }, []);

  const handleRemoteEnd = useCallback(() => {
    resetCall();
    setStatus("ended");
  }, [resetCall, setStatus]);

  const handleRejected = useCallback(() => {
    resetCall();
    setError("The call was declined.");
    setStatus("ended");
  }, [resetCall, setStatus]);

  const handleUnavailable = useCallback(() => {
    resetCall();
    setError("That contact is offline right now.");
    setStatus("error");
  }, [resetCall, setStatus]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const peerId = peerIdRef.current;
      if (peerId) getSocket().emit("end_call", { to: peerId });
      closePeer();
      stopLocalStream();
    };
  }, [closePeer, stopLocalStream]);

  useEffect(() => {
    selectedUserRef.current = selectedUser;

    if (previousSelectedIdRef.current !== selectedUser?._id) {
      previousSelectedIdRef.current = selectedUser?._id;
      const isIncomingPeer = selectedUser?._id === peerIdRef.current;
      if (!isIncomingPeer && !["idle", "ended"].includes(statusRef.current)) {
        endCall();
      }
    }
  }, [selectedUser, endCall]);

  useEffect(() => {
    const socket = getSocket();
    socket.on("offer", handleOffer);
    socket.on("answer", handleAnswer);
    socket.on("candidate", handleCandidate);
    socket.on("end_call", handleRemoteEnd);
    socket.on("call_rejected", handleRejected);
    socket.on("call_unavailable", handleUnavailable);

    return () => {
      socket.off("offer", handleOffer);
      socket.off("answer", handleAnswer);
      socket.off("candidate", handleCandidate);
      socket.off("end_call", handleRemoteEnd);
      socket.off("call_rejected", handleRejected);
      socket.off("call_unavailable", handleUnavailable);
    };
  }, [
    handleAnswer,
    handleCandidate,
    handleOffer,
    handleRejected,
    handleRemoteEnd,
    handleUnavailable,
  ]);

  return {
    status,
    kind,
    incoming,
    localStream,
    remoteStream,
    error,
    muted,
    cameraOff,
    startCall,
    acceptCall,
    declineCall,
    endCall,
    toggleMute,
    toggleCamera,
    clearError,
  };
};
