import jwt, { type JwtPayload } from "jsonwebtoken";
import { getJwtExpiresIn, getJwtSecret } from "../env";

/** The claims embedded in a Conversify auth token. */
export interface AuthTokenPayload extends JwtPayload {
  sub?: string;
  name?: string;
  email?: string;
}

/** Creates a signed JWT for a user. */
export const signAuthToken = (user: {
  id: string;
  name?: string;
  email?: string;
}): string =>
  jwt.sign(
    { sub: user.id, name: user.name, email: user.email },
    getJwtSecret(),
    { expiresIn: getJwtExpiresIn() },
  );

/** Verifies a JWT and returns its payload, or null when it is invalid. */
export const verifyAuthToken = (
  token: string | null | undefined,
): AuthTokenPayload | null => {
  if (!token) return null;

  try {
    const payload = jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
    return payload.sub ? payload : null;
  } catch {
    return null;
  }
};

/**
 * Accepts both `Bearer <token>` and a raw token value.
 * Returns null for empty or malformed header values.
 */
export const extractBearerToken = (
  value: string | null | undefined,
): string | null => {
  if (!value) return null;

  const token = value.replace(/^Bearer\s+/i, "").trim();
  return token || null;
};
