import { extractBearerToken, verifyAuthToken } from "../auth/jwt";
import type { ConversifySocket } from "./types";

/**
 * Socket.IO middleware that validates the JWT supplied in the handshake.
 * It accepts either `auth.token` or an Authorization header and attaches the
 * verified user id/name to the socket for event handlers to use.
 */
export const authenticateSocket = (
  socket: ConversifySocket,
  next: (error?: Error) => void,
): void => {
  const authToken =
    typeof socket.handshake.auth?.token === "string"
      ? socket.handshake.auth.token
      : null;
  const headerToken = socket.handshake.headers.authorization;

  const token =
    extractBearerToken(authToken) ?? extractBearerToken(headerToken);
  const payload = verifyAuthToken(token);

  if (!payload?.sub) {
    next(new Error("Unauthorized"));
    return;
  }

  socket.data.userId = payload.sub;
  socket.data.name = payload.name ?? "Someone";
  next();
};
