"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock3,
  MessageSquare,
  RefreshCw,
  Send,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { clearSession } from "@/lib/auth-session";
import { disconnectSocket, getSocket } from "@/lib/socket-client";
import type {
  ChatMessage,
  MessageStatus,
  SendMessageAck,
  User,
} from "@/types";
import {
  SOCKET_EVENTS,
  type MessageDeliveredEventPayload,
  type MessageSeenEventPayload,
  type TypingEventPayload,
} from "@/types/socket-events";

interface ChatWindowProps {
  currentUser: User;
  selectedUser: User;
  /** Updates the contact-list preview when a message is sent. */
  onOutgoingMessage?: (message: ChatMessage) => void;
  /** Clears the unread badge once this conversation is read. */
  onMarkedSeen?: (peerId: string) => void;
}

/**
 * Renders WhatsApp-style delivery ticks:
 * one check for sent, two for delivered, and two blue checks for seen.
 */
const DeliveryTicks = ({ status }: { status?: MessageStatus }) => {
  if (status === "seen") {
    return (
      <span title="Seen" aria-label="Seen">
        <CheckCheck className="h-3.5 w-3.5 text-sky-200" />
      </span>
    );
  }

  if (status === "delivered") {
    return (
      <span title="Delivered" aria-label="Delivered">
        <CheckCheck className="h-3.5 w-3.5 text-indigo-100/80" />
      </span>
    );
  }

  return (
    <span title="Sent" aria-label="Sent">
      <Check className="h-3.5 w-3.5 text-indigo-100/70" />
    </span>
  );
};

/** Formats a message timestamp as a local 12/24-hour clock time. */
const formatTime = (timestamp: string | number): string =>
  new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

/** Formats a date as "Today", "Yesterday", or a short calendar date. */
const formatDay = (timestamp: string | number): string => {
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

/**
 * The conversation view: loads history, renders messages and typing state,
 * sends messages optimistically, and reconciles them with the server ack.
 */
const ChatWindow = ({
  currentUser,
  selectedUser,
  onOutgoingMessage,
  onMarkedSeen,
}: ChatWindowProps) => {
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

  /**
   * Tells the server that the open conversation has been read. The server then
   * emits a `message:seen` receipt to the other participant.
   */
  const markConversationSeen = useCallback(() => {
    const socket = getSocket();
    socket.emit(SOCKET_EVENTS.messageMarkSeen, {
      peerId: selectedUser._id,
    });
    onMarkedSeen?.(selectedUser._id);
  }, [selectedUser._id, onMarkedSeen]);

  // Load history whenever the selected contact changes or the user retries.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setHistoryError(null);
    setMessages([]);
    setPeerTyping(false);

    apiFetch<{ messages: ChatMessage[] }>(
      `/api/messages/history?selectedUserId=${selectedUser._id}&limit=100`,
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

  // Opening a conversation (or reloading its history) marks it as read.
  useEffect(() => {
    if (loading || historyError) return;
    markConversationSeen();
  }, [loading, historyError, markConversationSeen]);

  // Listen for live messages, receipts, and typing updates for this chat.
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
      markConversationSeen();
    };

    const handleDelivered = ({ by }: MessageDeliveredEventPayload) => {
      if (by !== selectedUser._id) return;

      setMessages((previous) =>
        previous.map((item) =>
          item.senderId === currentUser._id &&
          item.receiverId === by &&
          item.status !== "seen"
            ? { ...item, status: "delivered" }
            : item,
        ),
      );
    };

    const handleSeen = ({ by }: MessageSeenEventPayload) => {
      if (by !== selectedUser._id) return;

      setMessages((previous) =>
        previous.map((item) =>
          item.senderId === currentUser._id && item.receiverId === by
            ? { ...item, status: "seen" }
            : item,
        ),
      );
    };

    const handleTyping = (payload: TypingEventPayload) => {
      if (payload?.from === selectedUser._id) {
        setPeerTyping(Boolean(payload.isTyping));
      }
    };

    socket.on(SOCKET_EVENTS.messageReceive, handleReceive);
    socket.on(SOCKET_EVENTS.messageDelivered, handleDelivered);
    socket.on(SOCKET_EVENTS.messageSeen, handleSeen);
    socket.on(SOCKET_EVENTS.typingUpdate, handleTyping);

    return () => {
      socket.off(SOCKET_EVENTS.messageReceive, handleReceive);
      socket.off(SOCKET_EVENTS.messageDelivered, handleDelivered);
      socket.off(SOCKET_EVENTS.messageSeen, handleSeen);
      socket.off(SOCKET_EVENTS.typingUpdate, handleTyping);
      socket.emit(SOCKET_EVENTS.typingUpdate, {
        to: selectedUser._id,
        isTyping: false,
      });
    };
  }, [
    currentUser._id,
    selectedUser._id,
    markConversationSeen,
  ]);

  // Keep the newest message visible after sends and incoming messages.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, peerTyping, selectedUser._id]);

  // Grow the composer with its content up to a comfortable maximum height.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`;
  }, [message]);

  // Clear the typing debounce timer when the component unmounts.
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  /**
   * Sends the composer text optimistically.
   * The temporary message is replaced by the server copy on ack, or marked as
   * failed when the socket is offline or the server rejects it.
   */
  const sendMessage = useCallback(() => {
    const text = message.trim();
    if (!text) return;

    const socket = getSocket();
    const temporaryId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const optimisticMessage: ChatMessage = {
      _id: temporaryId,
      senderId: currentUser._id,
      receiverId: selectedUser._id,
      message: text,
      timestamp: new Date().toISOString(),
      pending: true,
    };

    setMessages((previous) => [...previous, optimisticMessage]);
    onOutgoingMessage?.(optimisticMessage);
    setMessage("");
    setSendError(null);
    socket.emit(SOCKET_EVENTS.typingUpdate, {
      to: selectedUser._id,
      isTyping: false,
    });

    if (!socket.connected) {
      setMessages((previous) =>
        previous.map((item) =>
          item._id === temporaryId
            ? { ...item, pending: false, failed: true }
            : item,
        ),
      );
      setSendError("You are offline. Reconnecting — please try again.");
      return;
    }

    socket.emit(
      SOCKET_EVENTS.messageSend,
      { receiverId: selectedUser._id, message: text },
      (ack: SendMessageAck) => {
        setMessages((previous) =>
          previous.map((item) => {
            if (item._id !== temporaryId) return item;

            if (ack.ok && ack.message) {
              return { ...ack.message, pending: false };
            }

            return { ...item, pending: false, failed: true };
          }),
        );

        if (ack.ok && ack.message) {
          onOutgoingMessage?.({ ...ack.message, pending: false });
        }

        if (!ack.ok) {
          setSendError(ack.error ?? "Message failed to send.");
        }
      },
    );
  }, [
    currentUser._id,
    message,
    onOutgoingMessage,
    selectedUser._id,
  ]);

  /** Updates the composer text and broadcasts a debounced typing indicator. */
  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(event.target.value);

    const socket = getSocket();
    socket.emit(SOCKET_EVENTS.typingUpdate, {
      to: selectedUser._id,
      isTyping: true,
    });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit(SOCKET_EVENTS.typingUpdate, {
        to: selectedUser._id,
        isTyping: false,
      });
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

                <div
                  className={`flex ${mine ? "justify-end" : "justify-start"}`}
                >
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
                    <p className="whitespace-pre-wrap break-words">
                      {item.message}
                    </p>
                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                        mine ? "text-indigo-100/80" : "text-slate-400"
                      }`}
                    >
                      <span>{formatTime(item.timestamp)}</span>
                      {mine && item.pending && (
                        <Clock3 className="h-3 w-3 animate-pulse" />
                      )}
                      {mine && !item.pending && item.failed && (
                        <AlertCircle className="h-3 w-3 text-rose-300" />
                      )}
                      {mine && !item.pending && !item.failed && (
                        <DeliveryTicks status={item.status} />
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
