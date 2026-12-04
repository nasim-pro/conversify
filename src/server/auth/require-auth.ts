import type { NextRequest } from "next/server";
import type { AuthenticatedUser } from "../../types/user";
import { AppError } from "../errors";
import { extractBearerToken, verifyAuthToken } from "./jwt";

/** Reads and verifies the auth token attached to an API request. */
export const getAuthenticatedUser = (
  request: NextRequest,
): AuthenticatedUser | null => {
  const header =
    request.headers.get("authorization") ??
    request.headers.get("x-access-token");
  const payload = verifyAuthToken(extractBearerToken(header));

  if (!payload?.sub) return null;

  return {
    id: payload.sub,
    name: payload.name,
    email: payload.email,
  };
};

/**
 * Returns the authenticated user or throws a 401 AppError.
 * Route handlers should let `handleRouteError` convert it into a response.
 */
export const requireAuthenticatedUser = (
  request: NextRequest,
): AuthenticatedUser => {
  const user = getAuthenticatedUser(request);
  if (!user) {
    throw new AppError("Unauthorized", 401);
  }

  return user;
};
