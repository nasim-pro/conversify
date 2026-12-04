/** An error that carries an HTTP status code for API responses. */
export class AppError extends Error {
  readonly statusCode: number;

  /** Creates a typed application error with a safe public message. */
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}

/** Returns true when MongoDB reports a duplicate unique index violation. */
export const isDuplicateKeyError = (error: unknown): boolean => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11_000
  );
};
