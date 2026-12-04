import { NextResponse } from "next/server";
import { AppError } from "../errors";

/**
 * Builds a successful JSON response with a consistent envelope.
 * `Cache-Control: no-store` keeps authenticated data out of browser caches.
 */
export const successResponse = <T extends Record<string, unknown>>(
  body: T,
  status = 200,
): NextResponse =>
  NextResponse.json(
    { success: true, ...body },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );

/** Builds an error JSON response with a consistent envelope. */
export const errorResponse = (
  message: string,
  status = 400,
): NextResponse =>
  NextResponse.json(
    { success: false, message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );

/**
 * Converts thrown errors into API responses.
 * Known AppErrors keep their public message; anything else is logged and
 * replaced with a generic 500 message so internals never leak to clients.
 */
export const handleRouteError = (
  error: unknown,
  fallbackMessage: string,
): NextResponse => {
  if (error instanceof AppError) {
    return errorResponse(error.message, error.statusCode);
  }

  console.error(fallbackMessage, error);
  return errorResponse(fallbackMessage, 500);
};
