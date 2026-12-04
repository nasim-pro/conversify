"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/socket-client";
import type {
  CallKind,
  CallStatus,
  IncomingCall,
  User,
  WebRTCCall,
} from "@/types";
import {
  SOCKET_EVENTS,
  type CallAnswerEventPayload,
  type CallCandidateEventPayload,
  type CallOfferEventPayload,
} from "@/types/socket-events";

/** Public STUN servers used to discover the best network path. */
const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

/** Converts browser media errors into short, user-friendly messages. */
const describeMediaError = (error: unknown): string => {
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

/** Requests the microphone and, for video calls, the camera. */
const requestMediaStream = async (kind: CallKind): Promise<MediaStream> => {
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

/**
 * Owns the full WebRTC call lifecycle: media capture, peer connection setup,
 * signaling over Socket.IO, mute/camera toggles, and cleanup.
 */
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

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerIdRef = useRef<string | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const selectedUserRef = useRef<User | null>(selectedUser);
  const previousSelectedIdRef = useRef<string | undefined>(selectedUser?._id);
  const mountedRef = useRef(true);

  /** Updates both the rendered and synchronously readable call status. */
  const setStatus = useCallback((nextStatus: CallStatus) => {
    statusRef.current = nextStatus;
    setStatusState(nextStatus);
  }, []);

  /** Updates the selected call media kind. */
  const setKind = useCallback((nextKind: CallKind) => {
    setKindState(nextKind);
  }, []);

  /** Updates both the rendered and synchronously readable incoming call. */
  const setIncoming = useCallback((nextIncoming: IncomingCall | null) => {
    incomingRef.current = nextIncoming;
    setIncomingState(nextIncoming);
  }, []);

  /** Closes the RTCPeerConnection and clears queued ICE candidates. */
  const closePeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    pendingCandidatesRef.current = [];
    setRemoteStream(null);
  }, []);

  /** Stops every local media track and clears the local preview. */
  const stopLocalStream = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
  }, []);

  /** Resets every piece of call state without changing the displayed status. */
  const resetCall = useCallback(() => {
    closePeerConnection();
    stopLocalStream();
    peerIdRef.current = null;
    setIncoming(null);
    setMuted(false);
    setCameraOff(false);
  }, [closePeerConnection, setIncoming, stopLocalStream]);

  /** Ends the current call, tells the peer, and returns to the idle state. */
  const endCall = useCallback(() => {
    const peerId = peerIdRef.current ?? incomingRef.current?.from;
    if (peerId) {
      getSocket().emit(SOCKET_EVENTS.callEnd, { to: peerId });
    }

    resetCall();
    setStatus("idle");
  }, [resetCall, setStatus]);

  /**
   * Creates and wires an RTCPeerConnection for one peer.
   * ICE candidates are relayed as they are discovered, and track events feed
   * the remote video/audio elements.
   */
  const createPeerConnection = useCallback(
    (peerId: string) => {
      const peerConnection = new RTCPeerConnection(ICE_SERVERS);
      peerIdRef.current = peerId;

      peerConnection.onicecandidate = (event) => {
        if (event.candidate && peerIdRef.current) {
          getSocket().emit(SOCKET_EVENTS.callCandidate, {
            to: peerIdRef.current,
            candidate: event.candidate,
          });
        }
      };

      peerConnection.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) setRemoteStream(stream);
      };

      peerConnection.onconnectionstatechange = () => {
        if (peerConnection.connectionState === "connected") {
          setStatus("active");
        } else if (peerConnection.connectionState === "failed") {
          setError("The connection failed. Please try the call again.");
          setStatus("error");
        }
      };

      peerConnectionRef.current = peerConnection;
      return peerConnection;
    },
    [setStatus],
  );

  /** Captures local media, creates an offer, and calls the selected contact. */
  const startCall = useCallback(
    async (nextKind: CallKind) => {
      const target = selectedUserRef.current;
      if (!target) {
        setError("Select a contact before starting a call.");
        setStatus("error");
        return;
      }

      if (["calling", "active", "incoming"].includes(statusRef.current)) {
        return;
      }

      resetCall();
      setError(null);
      setKind(nextKind);
      setStatus("calling");

      try {
        const stream = await requestMediaStream(nextKind);
        if (!mountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        localStreamRef.current = stream;
        setLocalStream(stream);

        const peerConnection = createPeerConnection(target._id);
        stream
          .getTracks()
          .forEach((track) => peerConnection.addTrack(track, stream));

        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);

        getSocket().emit(SOCKET_EVENTS.callOffer, {
          to: target._id,
          offer,
          callType: nextKind,
        });
      } catch (callError) {
        console.error("startCall error:", callError);
        resetCall();
        setError(describeMediaError(callError));
        setStatus("error");
      }
    },
    [createPeerConnection, resetCall, setKind, setStatus],
  );

  /** Accepts an incoming call, answers the offer, and starts media. */
  const acceptCall = useCallback(async () => {
    const call = incomingRef.current;
    if (!call) return;

    setError(null);
    setKind(call.kind);
    setStatus("calling");

    try {
      const stream = await requestMediaStream(call.kind);
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      localStreamRef.current = stream;
      setLocalStream(stream);

      const peerConnection = createPeerConnection(call.from);
      stream
        .getTracks()
        .forEach((track) => peerConnection.addTrack(track, stream));

      await peerConnection.setRemoteDescription(
        new RTCSessionDescription(call.offer),
      );

      // The caller's candidates may arrive before the remote description, so
      // they are queued and applied now.
      const pendingCandidates = pendingCandidatesRef.current;
      pendingCandidatesRef.current = [];
      for (const candidate of pendingCandidates) {
        try {
          await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (candidateError) {
          console.warn("Could not add queued ICE candidate:", candidateError);
        }
      }

      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);

      getSocket().emit(SOCKET_EVENTS.callAnswer, {
        to: call.from,
        answer,
      });

      setIncoming(null);
      setStatus("active");
    } catch (callError) {
      console.error("acceptCall error:", callError);
      resetCall();
      setError(describeMediaError(callError));
      setStatus("error");
    }
  }, [createPeerConnection, resetCall, setIncoming, setKind, setStatus]);

  /** Declines an incoming call and notifies the caller. */
  const declineCall = useCallback(() => {
    const call = incomingRef.current;
    if (call) {
      getSocket().emit(SOCKET_EVENTS.callReject, { to: call.from });
    }

    resetCall();
    setStatus("idle");
  }, [resetCall, setStatus]);

  /** Enables or disables the local microphone track. */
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

  /** Enables or disables the local camera track. */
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

  /** Clears the current error and returns from the error state to idle. */
  const clearError = useCallback(() => {
    setError(null);
    if (statusRef.current === "error") setStatus("idle");
  }, [setStatus]);

  /** Handles an incoming call offer, rejecting it when already busy. */
  const handleOffer = useCallback(
    (data: CallOfferEventPayload) => {
      if (!data?.from || !data?.offer) return;

      if (statusRef.current === "calling" || statusRef.current === "active") {
        getSocket().emit(SOCKET_EVENTS.callReject, { to: data.from });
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

  /** Applies the peer's answer and drains any queued ICE candidates. */
  const handleAnswer = useCallback(
    async (data: CallAnswerEventPayload) => {
      if (!data?.answer || !peerConnectionRef.current) return;

      try {
        await peerConnectionRef.current.setRemoteDescription(
          new RTCSessionDescription(data.answer),
        );

        const pendingCandidates = pendingCandidatesRef.current;
        pendingCandidatesRef.current = [];
        for (const candidate of pendingCandidates) {
          try {
            await peerConnectionRef.current.addIceCandidate(
              new RTCIceCandidate(candidate),
            );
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

  /** Adds a remote ICE candidate, queuing it until a description exists. */
  const handleCandidate = useCallback(
    (data: CallCandidateEventPayload) => {
      if (!data?.candidate) return;

      if (peerConnectionRef.current?.remoteDescription) {
        peerConnectionRef.current
          .addIceCandidate(new RTCIceCandidate(data.candidate))
          .catch((candidateError) =>
            console.warn("Could not add ICE candidate:", candidateError),
          );
      } else {
        pendingCandidatesRef.current.push(data.candidate);
      }
    },
    [],
  );

  /** Handles the remote peer ending the call. */
  const handleRemoteEnd = useCallback(() => {
    resetCall();
    setStatus("ended");
  }, [resetCall, setStatus]);

  /** Handles the remote peer declining the call. */
  const handleRejected = useCallback(() => {
    resetCall();
    setError("The call was declined.");
    setStatus("ended");
  }, [resetCall, setStatus]);

  /** Handles the callee being offline. */
  const handleUnavailable = useCallback(() => {
    resetCall();
    setError("That contact is offline right now.");
    setStatus("error");
  }, [resetCall, setStatus]);

  // Clean up media and notify the peer if the component unmounts mid-call.
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      const peerId = peerIdRef.current;
      if (peerId) getSocket().emit(SOCKET_EVENTS.callEnd, { to: peerId });
      closePeerConnection();
      stopLocalStream();
    };
  }, [closePeerConnection, stopLocalStream]);

  // End an active call when the user switches to a different contact.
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

  // Subscribe to every signaling event for the lifetime of the hook.
  useEffect(() => {
    const socket = getSocket();

    socket.on(SOCKET_EVENTS.callOffer, handleOffer);
    socket.on(SOCKET_EVENTS.callAnswer, handleAnswer);
    socket.on(SOCKET_EVENTS.callCandidate, handleCandidate);
    socket.on(SOCKET_EVENTS.callEnd, handleRemoteEnd);
    socket.on(SOCKET_EVENTS.callRejected, handleRejected);
    socket.on(SOCKET_EVENTS.callUnavailable, handleUnavailable);

    return () => {
      socket.off(SOCKET_EVENTS.callOffer, handleOffer);
      socket.off(SOCKET_EVENTS.callAnswer, handleAnswer);
      socket.off(SOCKET_EVENTS.callCandidate, handleCandidate);
      socket.off(SOCKET_EVENTS.callEnd, handleRemoteEnd);
      socket.off(SOCKET_EVENTS.callRejected, handleRejected);
      socket.off(SOCKET_EVENTS.callUnavailable, handleUnavailable);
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
