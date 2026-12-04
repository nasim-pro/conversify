import { getToken } from "./auth-session";

/** An API failure that carries the HTTP status code. */
export class ApiError extends Error {
  readonly status: number;

  /** Creates an API error from a server message and status code. */
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * Calls the same-origin Next.js API and parses its JSON response.
 * Automatically attaches the stored JWT and converts non-2xx responses into
 * ApiError instances so callers can handle 401s consistently.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(path, {
    ...init,
    headers,
    cache: "no-store",
  });

  const data = (await response.json().catch(() => ({}))) as {
    message?: string;
  };

  if (!response.ok) {
    throw new ApiError(
      data.message || "Something went wrong",
      response.status,
    );
  }

  return data as T;
}
