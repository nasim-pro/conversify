"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCheck,
  ChevronRight,
  LogOut,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import Avatar from "@/components/ui/Avatar";
import { apiFetch, ApiError } from "@/lib/api-client";
import { clearSession } from "@/lib/auth-session";
import { disconnectSocket } from "@/lib/socket-client";
import type { ConversationSummary, MessageStatus, User } from "@/types";

interface UserListProps {
  currentUser: User;
  selectedUser: User | null;
  onlineUsers: Set<string>;
  /** Latest message and unread count keyed by the other participant's id. */
  conversations: Record<string, ConversationSummary>;
  onSelectUser: (user: User) => void;
  onLogout: () => void;
}

/** Formats a contact-list timestamp as a time, "Yesterday", or a short date. */
const formatPreviewTime = (timestamp: string): string => {
  const date = new Date(timestamp);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";

  return date.toLocaleDateString([], { month: "short", day: "numeric" });
};

/** Renders the compact tick shown next to the user's latest sent message. */
const PreviewStatus = ({ status }: { status?: MessageStatus }) => {
  if (status === "seen") {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-300" />;
  }

  if (status === "delivered") {
    return <CheckCheck className="h-3.5 w-3.5 text-indigo-300" />;
  }

  return <Check className="h-3.5 w-3.5 text-indigo-300" />;
};

/**
 * The contacts sidebar: current-user card, search, loading/error/empty states,
 * presence dots, and contact selection.
 */
const UserList = ({
  currentUser,
  selectedUser,
  onlineUsers,
  conversations,
  onSelectUser,
  onLogout,
}: UserListProps) => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const router = useRouter();

  // Load the contact list once per user and on manual retry.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    apiFetch<{ data: User[] }>("/api/users")
      .then((data) => {
        if (cancelled) return;

        // The API already excludes the caller; the filter is a defensive guard.
        setUsers(
          (data.data ?? []).filter((user) => user._id !== currentUser._id),
        );
      })
      .catch((requestError) => {
        if (cancelled) return;

        if (requestError instanceof ApiError && requestError.status === 401) {
          clearSession();
          disconnectSocket();
          router.replace("/login");
          return;
        }

        setError(
          requestError instanceof Error
            ? requestError.message
            : "Failed to load contacts.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser._id, reloadKey, router]);

  // Filter contacts by name or email as the user types.
  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;

    return users.filter(
      (user) =>
        user.name.toLowerCase().includes(term) ||
        (user.email ?? "").toLowerCase().includes(term),
    );
  }, [search, users]);

  // Most recent conversations first, then contacts with no history by name.
  const sortedUsers = useMemo(() => {
    return [...filteredUsers].sort((left, right) => {
      const leftTime = conversations[left._id]?.lastTimestamp;
      const rightTime = conversations[right._id]?.lastTimestamp;

      if (leftTime && rightTime) {
        return (
          new Date(rightTime).getTime() - new Date(leftTime).getTime()
        );
      }

      if (leftTime) return -1;
      if (rightTime) return 1;

      return left.name.localeCompare(right.name);
    });
  }, [filteredUsers, conversations]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-slate-900/70">
      <header className="border-b border-white/10 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-900/30">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-white">
                Conversify
              </p>
              <p className="truncate text-xs text-slate-400">
                Real-time chat &amp; calls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Log out"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/5 bg-slate-800/60 p-2.5">
          <Avatar name={currentUser.name} size="sm" online />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">
              {currentUser.name}
            </p>
            <p className="truncate text-xs text-slate-400">
              {currentUser.email ?? "Signed in"}
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
            You
          </span>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search contacts…"
            className="w-full rounded-xl border border-white/10 bg-slate-800/70 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </header>

      <div className="flex items-center justify-between px-4 pb-1 pt-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Contacts
        </p>
        <span className="text-[11px] font-medium text-slate-500">
          {filteredUsers.length}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {loading && (
          <div className="space-y-2 p-2">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-xl p-2.5"
              >
                <div className="h-11 w-11 animate-pulse rounded-full bg-slate-800" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-800" />
                  <div className="h-2.5 w-40 animate-pulse rounded bg-slate-800/70" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <p className="text-sm text-rose-300">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
          </div>
        )}

        {!loading && !error && filteredUsers.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-slate-400">
              <Users className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-300">
              {search ? "No matching contacts" : "No other users yet"}
            </p>
            <p className="max-w-[220px] text-xs text-slate-500">
              {search
                ? "Try a different name or email."
                : "Invite a friend to register and start chatting."}
            </p>
          </div>
        )}

        {!loading &&
          !error &&
          sortedUsers.map((user) => {
            const isActive = selectedUser?._id === user._id;
            const isOnline = onlineUsers.has(user._id);
            const summary = conversations[user._id];
            const unreadCount = summary?.unreadCount ?? 0;
            const hasUnread = unreadCount > 0;
            const isMine = summary?.lastSenderId === currentUser._id;

            return (
              <button
                key={user._id}
                type="button"
                onClick={() => onSelectUser(user)}
                className={`mb-1 flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition ${
                  isActive
                    ? "bg-indigo-500/15 ring-1 ring-indigo-400/30"
                    : hasUnread
                      ? "bg-slate-800/60 hover:bg-slate-800"
                      : "hover:bg-slate-800/70"
                }`}
              >
                <Avatar name={user.name} online={isOnline} />
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-sm ${
                      hasUnread
                        ? "font-semibold text-white"
                        : isActive
                          ? "font-medium text-white"
                          : "font-medium text-slate-200"
                    }`}
                  >
                    {user.name}
                  </p>
                  <p
                    className={`flex items-center gap-1 truncate text-xs ${
                      hasUnread ? "text-slate-300" : "text-slate-500"
                    }`}
                    title={summary?.lastMessage}
                  >
                    {summary ? (
                      <>
                        {isMine && <PreviewStatus status={summary.lastStatus} />}
                        <span className="truncate">
                          {isMine ? "You: " : ""}
                          {summary.lastMessage}
                        </span>
                      </>
                    ) : isOnline ? (
                      <span className="text-emerald-400">Online</span>
                    ) : (
                      <span className="truncate">
                        {user.email ?? "Offline"}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  {summary && (
                    <span
                      className={`text-[10px] ${
                        hasUnread ? "text-indigo-300" : "text-slate-500"
                      }`}
                    >
                      {formatPreviewTime(summary.lastTimestamp)}
                    </span>
                  )}

                  {hasUnread ? (
                    <span
                      className="flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-500 px-1.5 text-[10px] font-semibold text-white shadow"
                      aria-label={`${unreadCount} unread messages`}
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  ) : !summary ? (
                    <ChevronRight
                      className={`h-4 w-4 ${
                        isActive ? "text-indigo-300" : "text-slate-600"
                      }`}
                    />
                  ) : null}
                </div>
              </button>
            );
          })}
      </div>
    </div>
  );
};

export default UserList;
