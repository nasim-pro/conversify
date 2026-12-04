"use client";

import { useEffect, useState } from "react";
import { getSocket } from "@/lib/socket-client";
import { SOCKET_EVENTS } from "@/types/socket-events";

/**
 * Tracks which users currently have at least one open socket.
 * Subscribes to server broadcasts and asks for the initial snapshot on mount.
 */
export const usePresence = (): Set<string> => {
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

  useEffect(() => {
    const socket = getSocket();

    const updatePresence = (userIds: string[]) => {
      setOnlineUsers(new Set(userIds));
    };

    socket.on(SOCKET_EVENTS.presenceUpdate, updatePresence);
    socket.emit(SOCKET_EVENTS.presenceGet, updatePresence);

    return () => {
      socket.off(SOCKET_EVENTS.presenceUpdate, updatePresence);
    };
  }, []);

  return onlineUsers;
};
