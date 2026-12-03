"use client";

import { useEffect, useState } from "react";
import { getSocket } from "../utils/socket";

/** Tracks which users currently have at least one open socket connection. */
export const usePresence = (): Set<string> => {
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

  useEffect(() => {
    const socket = getSocket();
    const update = (ids: string[]) => setOnlineUsers(new Set(ids));

    socket.on("presence_update", update);
    socket.emit("get_presence", update);

    return () => {
      socket.off("presence_update", update);
    };
  }, []);

  return onlineUsers;
};
