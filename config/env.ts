// Centralised environment configuration with safe development defaults.
// Override these with real environment variables in production.
import "dotenv/config";

const parseOrigins = (value: string | undefined, fallback: string[]) => {
  const configured = (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return configured.length > 0 ? configured : fallback;
};

export const PORT = Number(process.env.PORT) || 2025;
export const MONGO_URI =
  process.env.MONGO_URI ?? "mongodb://127.0.0.1:27017/conversify";
export const JWT_SECRET =
  process.env.JWT_SECRET ?? "conversify-dev-secret-change-me";
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? "7d";

export const CLIENT_ORIGINS = parseOrigins(process.env.CLIENT_ORIGINS, [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

/**
 * Allow configured origins, plus any local-network origin during development
 * so the app can be opened from a phone on the same Wi-Fi network.
 */
export const isAllowedOrigin = (origin: string | undefined): boolean => {
  if (!origin) return true;
  if (CLIENT_ORIGINS.includes("*") || CLIENT_ORIGINS.includes(origin)) return true;

  if (process.env.NODE_ENV === "production") return false;

  try {
    const { hostname, protocol } = new URL(origin);
    if (protocol !== "http:" && protocol !== "https:") return false;
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname.startsWith("192.168.") ||
      hostname.startsWith("10.") ||
      hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
};
