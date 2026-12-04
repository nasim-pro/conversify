"use client";

import { useEffect, useRef } from "react";
import {
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import Avatar from "@/components/ui/Avatar";
import type { CallKind, User, WebRTCCall } from "@/types";

interface CallPanelProps {
  call: WebRTCCall;
  contact: User;
  defaultKind: CallKind;
  onClose?: () => void;
}

/**
 * Renders every call UI state: incoming, idle, connecting, active audio/video,
 * and errors. Media streams are bound to hidden audio/video elements.
 */
const CallPanel = ({ call, contact, defaultKind, onClose }: CallPanelProps) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const kind = call.status === "idle" ? defaultKind : call.kind;
  const isBusy = ["calling", "active", "incoming"].includes(call.status);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = call.localStream;
    }
  }, [call.localStream, kind]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = call.remoteStream;
    }
  }, [call.remoteStream, kind]);

  useEffect(() => {
    if (localAudioRef.current) {
      localAudioRef.current.srcObject = call.localStream;
    }
  }, [call.localStream, kind]);

  useEffect(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = call.remoteStream;
    }
  }, [call.remoteStream, kind]);

  if (call.status === "incoming" && call.incoming) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-6 p-6 text-center">
        <div className="relative">
          <span className="absolute inset-0 animate-ping rounded-full bg-indigo-500/30" />
          <Avatar name={call.incoming.name} size="xl" className="relative" />
        </div>
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-indigo-300">
            Incoming {call.incoming.kind} call
          </p>
          <h3 className="mt-2 text-2xl font-semibold text-white">
            {call.incoming.name}
          </h3>
          <p className="mt-1 text-sm text-slate-400">is calling you…</p>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={call.declineCall}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-900/40 transition hover:bg-rose-400"
            aria-label="Decline call"
          >
            <PhoneOff className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={() => void call.acceptCall()}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-900/40 transition hover:bg-emerald-400"
            aria-label="Accept call"
          >
            <PhoneIncoming className="h-7 w-7" />
          </button>
        </div>
      </div>
    );
  }

  if (call.status === "idle") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 p-6 text-center">
        <Avatar name={contact.name} size="xl" />
        <div>
          <h3 className="text-xl font-semibold text-white">
            Start {defaultKind === "audio" ? "an" : "a"} {defaultKind} call
          </h3>
          <p className="mt-1 max-w-xs text-sm text-slate-400">
            {contact.name} will get a call request. Make sure they have
            Conversify open in a browser tab.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void call.startCall(defaultKind)}
          className="inline-flex items-center gap-2 rounded-full bg-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-900/40 transition hover:bg-indigo-400"
        >
          {defaultKind === "video" ? (
            <Video className="h-5 w-5" />
          ) : (
            <Phone className="h-5 w-5" />
          )}
          Start {defaultKind} call
        </button>
        {call.error && (
          <p className="max-w-xs text-sm text-rose-300">{call.error}</p>
        )}
      </div>
    );
  }

  if (call.status === "error" || call.status === "ended") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-800 text-slate-300">
          <X className="h-8 w-8" />
        </div>
        <div>
          <h3 className="text-xl font-semibold text-white">
            {call.status === "ended" ? "Call ended" : "Call could not connect"}
          </h3>
          <p className="mt-1 max-w-xs text-sm text-slate-400">
            {call.error ?? "The call has finished."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose ?? call.endCall}
          className="rounded-full bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
        >
          Back to chat
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-slate-950">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={contact.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {contact.name}
            </p>
            <p className="text-xs text-slate-400">
              {call.status === "calling"
                ? `Calling ${kind}…`
                : kind === "video"
                  ? "Video call connected"
                  : "Audio call connected"}
            </p>
          </div>
        </div>
        {call.status === "calling" && (
          <span className="inline-flex items-center gap-2 rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Connecting
          </span>
        )}
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 to-slate-950 p-4">
        {kind === "video" ? (
          <>
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="h-full max-h-full w-full rounded-2xl bg-slate-900 object-cover"
            />
            {!call.remoteStream && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
                <Avatar name={contact.name} size="xl" />
                <p className="text-sm text-slate-400">
                  {call.status === "calling" ? "Ringing…" : "Waiting for video…"}
                </p>
              </div>
            )}
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="absolute bottom-4 right-4 h-28 w-20 rounded-xl border border-white/20 bg-slate-800 object-cover shadow-xl sm:h-40 sm:w-28"
            />
          </>
        ) : (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="relative">
              <span className="absolute inset-0 animate-pulse rounded-full bg-indigo-500/20" />
              <Avatar name={contact.name} size="xl" className="relative" />
            </div>
            <p className="text-sm text-slate-400">
              {call.status === "calling" ? "Ringing…" : "Audio connected"}
            </p>
          </div>
        )}

        <audio ref={localAudioRef} autoPlay muted playsInline className="hidden" />
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      </div>

      <div className="flex items-center justify-center gap-3 border-t border-white/10 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-4">
        <button
          type="button"
          onClick={call.toggleMute}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            call.muted
              ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
              : "bg-slate-800 text-slate-200 hover:bg-slate-700"
          }`}
          aria-label={call.muted ? "Unmute microphone" : "Mute microphone"}
        >
          {call.muted ? (
            <MicOff className="h-5 w-5" />
          ) : (
            <Mic className="h-5 w-5" />
          )}
        </button>

        {kind === "video" && (
          <button
            type="button"
            onClick={call.toggleCamera}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
              call.cameraOff
                ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                : "bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
            aria-label={call.cameraOff ? "Turn camera on" : "Turn camera off"}
          >
            {call.cameraOff ? (
              <VideoOff className="h-5 w-5" />
            ) : (
              <Video className="h-5 w-5" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={call.endCall}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-900/40 transition hover:bg-rose-400"
          aria-label="End call"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
      </div>

      {isBusy && call.error && (
        <p className="border-t border-white/10 bg-rose-500/10 px-4 py-2 text-center text-xs text-rose-300">
          {call.error}
        </p>
      )}
    </div>
  );
};

export default CallPanel;
