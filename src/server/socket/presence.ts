/**
 * Tracks which users currently have at least one open socket.
 * One user can have many sockets (multiple tabs, phone and laptop), so each id
 * maps to a set of socket ids.
 */
const onlineSockets = new Map<string, Set<string>>();

/** Adds a socket to a user's online set. */
export const markUserOnline = (userId: string, socketId: string): void => {
  const sockets = onlineSockets.get(userId) ?? new Set<string>();
  sockets.add(socketId);
  onlineSockets.set(userId, sockets);
};

/** Removes a socket from a user's set and deletes the user when none remain. */
export const markUserOffline = (userId: string, socketId: string): void => {
  const sockets = onlineSockets.get(userId);
  if (!sockets) return;

  sockets.delete(socketId);
  if (sockets.size === 0) onlineSockets.delete(userId);
};

/** Returns true when the user has at least one open socket. */
export const isUserOnline = (userId: string): boolean =>
  onlineSockets.has(userId);

/** Returns the ids of every currently connected user. */
export const getOnlineUserIds = (): string[] => Array.from(onlineSockets.keys());
