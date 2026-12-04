import type { SignOptions } from "jsonwebtoken";

const DEVELOPMENT_JWT_SECRET = "conversify-dev-secret-change-me";
const DEV_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"];

/** Returns the current runtime mode, defaulting to development. */
export const getNodeEnv = (): string => process.env.NODE_ENV ?? "development";

/** Returns true when the server is running in production mode. */
export const isProduction = (): boolean => getNodeEnv() === "production";

/**
 * Returns the port for the unified Next.js + Socket.IO server.
 * Falls back to 3000, the conventional Next.js port.
 */
export const getServerPort = (): number => {
  const parsed = Number(process.env.PORT);
  if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
  return 3000;
};

/**
 * Returns the host interface to bind to.
 * Defaults to all interfaces so the app is reachable from phones on the LAN.
 */
export const getServerHost = (): string =>
  process.env.SERVER_HOST?.trim() || "0.0.0.0";

/**
 * Returns true when the unified server should serve HTTPS.
 * This is needed for camera/microphone access from another device on the LAN,
 * because browsers only expose those APIs in a secure context.
 */
export const isHttpsEnabled = (): boolean => {
  const value = process.env.HTTPS?.trim().toLowerCase();
  if (value === "true" || value === "1" || value === "yes") return true;
  if (value === "false" || value === "0" || value === "no") return false;

  // Supplying certificate paths implies HTTPS even without HTTPS=true.
  return Boolean(
    process.env.HTTPS_KEY_PATH?.trim() && process.env.HTTPS_CERT_PATH?.trim(),
  );
};

/** Returns the MongoDB connection string. */
export const getMongoUri = (): string =>
  process.env.MONGO_URI?.trim() || "mongodb://127.0.0.1:27017/conversify";

/**
 * Returns the JWT signing secret.
 * Production refuses to boot without an explicit secret instead of using the
 * development fallback, which would make tokens forgeable.
 */
export const getJwtSecret = (): string => {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;

  if (isProduction()) {
    throw new Error("JWT_SECRET must be set in production");
  }

  return DEVELOPMENT_JWT_SECRET;
};

/** Returns the configured JWT lifetime, defaulting to seven days. */
export const getJwtExpiresIn = (): SignOptions["expiresIn"] =>
  (process.env.JWT_EXPIRES_IN?.trim() || "7d") as SignOptions["expiresIn"];

/** Parses CLIENT_ORIGINS into a list of allowed browser origins. */
export const getClientOrigins = (): string[] => {
  const configured = (process.env.CLIENT_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return configured.length > 0 ? configured : DEV_ORIGINS;
};

/**
 * Allows configured origins, plus local-network origins during development so
 * the app can be opened from a phone on the same Wi-Fi network.
 */
export const isAllowedOrigin = (origin: string | undefined): boolean => {
  if (!origin) return true;

  const configuredOrigins = getClientOrigins();
  if (configuredOrigins.includes("*") || configuredOrigins.includes(origin)) {
    return true;
  }

  if (isProduction()) return false;

  try {
    const { hostname, protocol } = new URL(origin);
    if (protocol !== "http:" && protocol !== "https:") return false;

    // Accept the private IPv4 ranges phones and laptops commonly use, plus
    // mDNS names such as my-laptop.local.
    const isPrivateIpv4 =
      hostname.startsWith("192.168.") ||
      hostname.startsWith("10.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);

    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      isPrivateIpv4 ||
      hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
};
