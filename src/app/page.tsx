"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessagesSquare } from "lucide-react";
import CommunicationPanel from "@/components/chat/CommunicationPanel";
import UserList from "@/components/chat/UserList";
import { usePresence } from "@/hooks/usePresence";
import { useWebRTCCall } from "@/hooks/useWebRTCCall";
import { apiFetch, ApiError } from "@/lib/api-client";
import {
  clearSession,
  getStoredUser,
  getToken,
  storeSession,
} from "@/lib/auth-session";
import { disconnectSocket, getSocket } from "@/lib/socket-client";
import type { ChatMessage, ConversationSummary, User } from "@/types";
import {
  SOCKET_EVENTS,
  type MessageDeliveredEventPayload,
  type MessageSeenEventPayload,
} from "@/types/socket-events";

/**
 * The authenticated chat workspace.
 * Guards the route, refreshes the cached profile, tracks unread conversations,
 * and composes the contact sidebar with the conversation/call panel.
 */
const HomePage = () => {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [conversations, setConversations] = useState<
    Record<string, ConversationSummary>
  >({});
  const [ready, setReady] = useState(false);
  const currentUserId = currentUser?._id;
  const onlineUsers = usePresence();
  const call = useWebRTCCall(selectedUser);

  // The socket listeners are registered once, but they need the latest
  // selection to decide whether an incoming message should count as unread.
  const selectedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    selectedUserIdRef.current = selectedUser?._id ?? null;
  }, [selectedUser?._id]);

  // When a call comes in, open the caller automatically so the accept/decline
  // panel is visible on both mobile and desktop.
  useEffect(() => {
    if (call.incoming && selectedUser?._id !== call.incoming.from) {
      selectedUserIdRef.current = call.incoming.from;
      setSelectedUser({ _id: call.incoming.from, name: call.incoming.name });
    }
  }, [call.incoming, selectedUser?._id]);

  // Load the latest-message/unread summary for every conversation.
  useEffect(() => {
    if (!currentUserId) return;

    let cancelled = false;

    apiFetch<{ conversations: ConversationSummary[] }>(
      "/api/messages/conversations",
    )
      .then((data) => {
        if (cancelled) return;

        setConversations((previous) => {
          const next = { ...previous };

          // A live message may arrive while this request is in flight, so
          // never let an older server row overwrite a newer local one.
          for (const conversation of data.conversations ?? []) {
            const existing = next[conversation.userId];
            const serverTime = new Date(conversation.lastTimestamp).getTime();
            const localTime = existing
              ? new Date(existing.lastTimestamp).getTime()
              : -Infinity;

            if (serverTime >= localTime) {
              next[conversation.userId] = conversation;
            }
          }

          return next;
        });
      })
      .catch((error) => {
        if (cancelled) return;

        if (error instanceof ApiError && error.status === 401) {
          clearSession();
          disconnectSocket();
          router.replace("/login");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUserId, router]);

  // Restore the local session, connect the socket, and verify the profile.
  useEffect(() => {
    const token = getToken();
    const storedUser = getStoredUser();

    if (!token || !storedUser) {
      disconnectSocket();
      router.replace("/login");
      return;
    }

    setCurrentUser(storedUser);
    setReady(true);

    const socket = getSocket();
    const handleConnectError = (error: Error) => {
      if (error.message === "Unauthorized") {
        clearSession();
        disconnectSocket();
        router.replace("/login");
      }
    };
    socket.on("connect_error", handleConnectError);

    apiFetch<{ user: User }>("/api/users/me")
      .then(({ user }) => {
        setCurrentUser(user);
        storeSession(token, user);
      })
      .catch((error) => {
        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 404)
        ) {
          clearSession();
          disconnectSocket();
          router.replace("/login");
        }
      });

    return () => {
      socket.off("connect_error", handleConnectError);
    };
  }, [router]);

  // Keep conversation previews and unread badges in sync with live traffic.
  useEffect(() => {
    if (!currentUserId) return;

    const socket = getSocket();

    const handleIncoming = (incoming: ChatMessage) => {
      const isOpen = selectedUserIdRef.current === incoming.senderId;

      setConversations((previous) => {
        const existing = previous[incoming.senderId];

        return {
          ...previous,
          [incoming.senderId]: {
            userId: incoming.senderId,
            lastMessage: incoming.message,
            lastTimestamp: String(incoming.timestamp),
            lastSenderId: incoming.senderId,
            lastStatus: incoming.status ?? "delivered",
            // A message in the open conversation is read immediately.
            unreadCount: isOpen ? 0 : (existing?.unreadCount ?? 0) + 1,
          },
        };
      });
    };

    const handleDelivered = ({ by }: MessageDeliveredEventPayload) => {
      setConversations((previous) => {
        const existing = previous[by];
        if (!existing || existing.lastSenderId !== currentUserId) {
          return previous;
        }

        // Never downgrade a message that has already been read.
        if (existing.lastStatus === "seen") return previous;

        return {
          ...previous,
          [by]: { ...existing, lastStatus: "delivered" },
        };
      });
    };

    const handleSeen = ({ by }: MessageSeenEventPayload) => {
      setConversations((previous) => {
        const existing = previous[by];

        // This receipt means the peer read our messages, so it only updates
        // the preview when our message is the latest one. It must never clear
        // our own unread count for messages the peer sent us.
        if (!existing || existing.lastSenderId !== currentUserId) {
          return previous;
        }

        return {
          ...previous,
          [by]: { ...existing, lastStatus: "seen" },
        };
      });
    };

    socket.on(SOCKET_EVENTS.messageReceive, handleIncoming);
    socket.on(SOCKET_EVENTS.messageDelivered, handleDelivered);
    socket.on(SOCKET_EVENTS.messageSeen, handleSeen);

    return () => {
      socket.off(SOCKET_EVENTS.messageReceive, handleIncoming);
      socket.off(SOCKET_EVENTS.messageDelivered, handleDelivered);
      socket.off(SOCKET_EVENTS.messageSeen, handleSeen);
    };
  }, [currentUserId]);

  /** Opens a contact and clears its unread badge. */
  const handleSelectUser = useCallback((user: User) => {
    selectedUserIdRef.current = user._id;
    setSelectedUser(user);
    setConversations((previous) => {
      const existing = previous[user._id];
      if (!existing || existing.unreadCount === 0) return previous;

      return {
        ...previous,
        [user._id]: { ...existing, unreadCount: 0 },
      };
    });
  }, []);

  /** Keeps the sidebar preview in sync when the user sends a message. */
  const handleOutgoingMessage = useCallback(
    (message: ChatMessage) => {
      if (!currentUserId) return;

      setConversations((previous) => {
        const existing = previous[message.receiverId];
        if (
          existing &&
          new Date(existing.lastTimestamp).getTime() >
            new Date(message.timestamp).getTime()
        ) {
          return previous;
        }

        return {
          ...previous,
          [message.receiverId]: {
            userId: message.receiverId,
            lastMessage: message.message,
            lastTimestamp: String(message.timestamp),
            lastSenderId: currentUserId,
            lastStatus: message.status ?? existing?.lastStatus ?? "sent",
            unreadCount: 0,
          },
        };
      });
    },
    [currentUserId],
  );

  /** Clears the unread badge when the open chat marks messages as read. */
  const handleMarkedSeen = useCallback((peerId: string) => {
    setConversations((previous) => {
      const existing = previous[peerId];
      if (!existing || existing.unreadCount === 0) return previous;

      return {
        ...previous,
        [peerId]: { ...existing, unreadCount: 0 },
      };
    });
  }, []);

  /** Clears the local session and disconnects the socket before redirecting. */
  const handleLogout = () => {
    disconnectSocket();
    clearSession();
    router.replace("/login");
  };

  if (!ready || !currentUser) {
    return (
      <main className="flex h-[100dvh] items-center justify-center gap-3 bg-slate-950 text-slate-300">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
        <span className="text-sm">Loading Conversify…</span>
      </main>
    );
  }

  return (
    <main className="h-[100dvh] w-full overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 md:p-4 lg:p-6">
      <div className="mx-auto flex h-full w-full max-w-7xl overflow-hidden border-white/10 bg-slate-900/60 shadow-2xl shadow-slate-950/50 backdrop-blur md:rounded-3xl md:border">
        <aside
          className={`${
            selectedUser ? "hidden md:flex" : "flex"
          } h-full w-full shrink-0 border-r border-white/10 md:w-80 lg:w-96`}
        >
          <UserList
            currentUser={currentUser}
            selectedUser={selectedUser}
            onlineUsers={onlineUsers}
            conversations={conversations}
            onSelectUser={handleSelectUser}
            onLogout={handleLogout}
          />
        </aside>

        <section
          className={`${
            selectedUser ? "flex" : "hidden md:flex"
          } h-full min-w-0 flex-1`}
        >
          {selectedUser ? (
            <CommunicationPanel
              currentUser={currentUser}
              selectedUser={selectedUser}
              onlineUsers={onlineUsers}
              call={call}
              onBack={() => setSelectedUser(null)}
              onOutgoingMessage={handleOutgoingMessage}
              onMarkedSeen={handleMarkedSeen}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-slate-900/30 p-8 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-2xl shadow-indigo-900/40">
                <MessagesSquare className="h-10 w-10" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-white">
                  Welcome to Conversify
                </h2>
                <p className="mt-1 max-w-sm text-sm text-slate-400">
                  Choose a contact from the list to start chatting, or start an
                  audio or video call.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default HomePage;
