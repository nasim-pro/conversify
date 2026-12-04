/** Shared server-side limits used by validation and persistence. */
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_NAME_LENGTH = 80;
export const MAX_MESSAGE_LENGTH = 5000;
export const DEFAULT_HISTORY_LIMIT = 50;
export const MAX_HISTORY_LIMIT = 100;
export const BCRYPT_SALT_ROUNDS = 10;
export const MONGO_SERVER_SELECTION_TIMEOUT_MS = 10_000;
