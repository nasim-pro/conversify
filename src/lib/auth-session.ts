import type { User } from "@/types";

/** localStorage key holding the signed JWT. */
export const AUTH_TOKEN_KEY = "conversify.auth.token";
/** localStorage key holding the cached public user object. */
export const AUTH_USER_KEY = "conversify.auth.user";

/** Reads the stored JWT, returning null during server rendering. */
export const getToken = (): string | null => {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(AUTH_TOKEN_KEY);
};

/** Reads and validates the cached user from localStorage. */
export const getStoredUser = (): User | null => {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as User;
    return parsed?._id ? parsed : null;
  } catch {
    return null;
  }
};

/** Persists a successful login/registration session. */
export const storeSession = (token: string, user: User): void => {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
};

/** Removes all locally stored authentication state. */
export const clearSession = (): void => {
  if (typeof window === "undefined") return;

  window.localStorage.removeItem(AUTH_TOKEN_KEY);
  window.localStorage.removeItem(AUTH_USER_KEY);
};
