"use client";

import { useEffect, useState } from "react";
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
import type { User } from "@/types";

/**
 * The authenticated chat workspace.
 * Guards the route, refreshes the cached profile, and composes the contact
 * sidebar with the conversation/call panel.
 */
const HomePage = () => {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const onlineUsers = usePresence();
  const call = useWebRTCCall(selectedUser);

  // When a call comes in, open the caller automatically so the accept/decline
  // panel is visible on both mobile and desktop.
  useEffect(() => {
    if (call.incoming && selectedUser?._id !== call.incoming.from) {
      setSelectedUser({ _id: call.incoming.from, name: call.incoming.name });
    }
  }, [call.incoming, selectedUser?._id]);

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
            onSelectUser={setSelectedUser}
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
