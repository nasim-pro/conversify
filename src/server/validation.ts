const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Converts an unknown value into a trimmed string. */
export const toTrimmedString = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

/** Lowercases and trims an email address. */
export const normalizeEmail = (value: unknown): string =>
  toTrimmedString(value).toLowerCase();

/** Returns true when the value looks like a valid email address. */
export const isValidEmail = (email: string): boolean => EMAIL_PATTERN.test(email);

/** Clamps a numeric query parameter into a safe range. */
export const clampInteger = (
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;

  return Math.min(Math.max(Math.trunc(parsed), min), max);
};
