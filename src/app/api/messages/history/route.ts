import type { NextRequest } from "next/server";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { connectToDatabase } from "@/server/db/mongoose";
import { handleRouteError, successResponse } from "@/server/http/response";
import { getConversationHistory } from "@/server/services/message.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Returns the authenticated user's conversation with one contact.
 * The caller id always comes from the JWT, never from a query parameter.
 */
export async function GET(request: NextRequest) {
  try {
    const authenticatedUser = requireAuthenticatedUser(request);
    await connectToDatabase();

    const selectedUserId =
      request.nextUrl.searchParams.get("selectedUserId") ?? "";
    const requestedLimit = request.nextUrl.searchParams.get("limit");

    const messages = await getConversationHistory(
      authenticatedUser.id,
      selectedUserId,
      requestedLimit,
    );

    return successResponse({ messages });
  } catch (error) {
    return handleRouteError(error, "Could not load message history");
  }
}
