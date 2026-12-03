"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Clock3,
  MessageSquare,
  RefreshCw,
  Send,
} from "lucide-react";
import { apiFetch, ApiError, clearSession } from "../utils/api";
import { disconnectSocket, getSocket } from "../utils/socket";
import type { ChatMessage, SendMessageAck, User } from "../types";

interface ChatWindowProps {
  currentUser: User;
  selectedUser: User;
}

const formatTime = (timestamp: string | number) =>
  new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

const formatDay = (timestamp: string | number) => {
  const date = new Date(timestamp);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
};

const ChatWindow = ({ currentUser, selectedUser }: ChatWindowProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setHistoryError(null);
    setMessages([]);
    setPeerTyping(false);

    apiFetch<{ messages: ChatMessage[] }>(
      `/api/message/history?currentUserId=${currentUser._id}&selectedUserId=${selectedUser._id}&limit=100`,
    )
      .then((data) => {
        if (!cancelled) setMessages(data.messages ?? []);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          clearSession();
          disconnectSocket();
          window.location.href = "/login";
          return;
        }
        setHistoryError(
          error instanceof Error ? error.message : "Could not load messages.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser._id, selectedUser._id, reloadKey]);

  useEffect(() => {
    const socket = getSocket();

    const handleReceive = (incoming: ChatMessage) => {
      if (incoming.senderId !== selectedUser._id) return;
      setMessages((previous) =>
        previous.some((item) => item._id === incoming._id)
          ? previous
          : [...previous, incoming],
      );
      setPeerTyping(false);
    };

    const handleTyping = (payload: { from?: string; isTyping?: boolean }) => {
      if (payload?.from === selectedUser._id) {
        setPeerTyping(Boolean(payload.isTyping));
      }
    };

    socket.on("receive_message", handleReceive);
    socket.on("typing", handleTyping);

    return () => {
      socket.off("receive_message", handleReceive);
      socket.off("typing", handleTyping);
      socket.emit("typing", { to: selectedUser._id, isTyping: false });
    };
  }, [selectedUser._id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, peerTyping, selectedUser._id]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`;
  }, [message]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  const sendMessage = useCallback(() => {
    const text = message.trim();
    if (!text) return;

    const socket = getSocket();
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const optimistic: ChatMessage = {
      _id: tempId,
      senderId: currentUser._id,
      receiverId: selectedUser._id,
      message: text,
      timestamp: new Date().toISOString(),
      pending: true,
    };

    setMessages((previous) => [...previous, optimistic]);
    setMessage("");
    setSendError(null);
    socket.emit("typing", { to: selectedUser._id, isTyping: false });

    if (!socket.connected) {
      setMessages((previous) =>
        previous.map((item) =>
          item._id === tempId
            ? { ...item, pending: false, failed: true }
            : item,
        ),
      );
      setSendError("You are offline. Reconnecting — please try again.");
      return;
    }

    socket.emit(
      "send_message",
      { receiverId: selectedUser._id, message: text },
      (ack: SendMessageAck) => {
        setMessages((previous) =>
          previous.map((item) => {
            if (item._id !== tempId) return item;
            if (ack.ok && ack.message) {
              return { ...ack.message, pending: false };
            }
            return { ...item, pending: false, failed: true };
          }),
        );
        if (!ack.ok) {
          setSendError(ack.error ?? "Message failed to send.");
        }
      },
    );
  }, [currentUser._id, message, selectedUser._id]);

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(event.target.value);

    const socket = getSocket();
    socket.emit("typing", { to: selectedUser._id, isTyping: true });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("typing", { to: selectedUser._id, isTyping: false });
    }, 1200);
  };

  let lastDay = "";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-5">
        {loading && (
          <div className="space-y-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className={`flex ${item % 2 === 0 ? "justify-start" : "justify-end"}`}
              >
                <div className="h-14 w-48 animate-pulse rounded-2xl bg-slate-800/80" />
              </div>
            ))}
          </div>
        )}

        {!loading && historyError && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <AlertCircle className="h-8 w-8 text-rose-400" />
            <p className="text-sm text-slate-300">{historyError}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
            >
              <RefreshCw className="h-4 w-4" />
              Try again
            </button>
          </div>
        )}

        {!loading && !historyError && messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-300">
              <MessageSquare className="h-7 w-7" />
            </div>
            <div>
              <p className="font-medium text-white">
                Say hello to {selectedUser.name}
              </p>
              <p className="mt-1 text-sm text-slate-400">
                This is the beginning of your conversation.
              </p>
            </div>
          </div>
        )}

        {!loading &&
          !historyError &&
          messages.map((item) => {
            const day = formatDay(item.timestamp);
            const showDay = day !== lastDay;
            lastDay = day;
            const mine = item.senderId === currentUser._id;

            return (
              <div key={item._id}>
                {showDay && (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-full bg-slate-800/80 px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      {day}
                    </span>
                  </div>
                )}

                <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[70%] ${
                      mine
                        ? "rounded-br-md bg-indigo-500 text-white"
                        : "rounded-bl-md bg-slate-800 text-slate-100 ring-1 ring-white/5"
                    } ${item.pending ? "opacity-70" : ""}`}
                  >
                    {!mine && (
                      <p className="mb-0.5 text-[11px] font-semibold text-indigo-300">
                        {selectedUser.name}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap break-words">{item.message}</p>
                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                        mine ? "text-indigo-100/80" : "text-slate-400"
                      }`}
                    >
                      <span>{formatTime(item.timestamp)}</span>
                      {mine && item.pending && (
                        <Clock3 className="h-3 w-3 animate-pulse" />
                      )}
                      {mine && item.failed && (
                        <AlertCircle className="h-3 w-3 text-rose-300" />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

        {peerTyping && (
          <div className="mt-3 flex justify-start">
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-slate-800 px-4 py-3 ring-1 ring-white/5">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
                  style={{ animationDelay: `${dot * 120}ms` }}
                />
              ))}
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {sendError && (
        <div className="flex items-center gap-2 border-t border-rose-500/20 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {sendError}
        </div>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          sendMessage();
        }}
        className="flex items-end gap-2 border-t border-white/10 bg-slate-900/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
      >
        <textarea
          ref={textareaRef}
          value={message}
          onChange={handleChange}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              sendMessage();
            }
          }}
          rows={1}
          placeholder={`Message ${selectedUser.name}…`}
          className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border border-white/10 bg-slate-800/80 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        <button
          type="submit"
          disabled={!message.trim()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500 text-white shadow-lg shadow-indigo-900/30 transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-500"
          aria-label="Send message"
        >
          <Send className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
};

export default ChatWindow;
