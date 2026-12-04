import type { NextRequest } from "next/server";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { connectToDatabase } from "@/server/db/mongoose";
import { handleRouteError, successResponse } from "@/server/http/response";
import { getConversationSummaries } from "@/server/services/message.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Returns one preview row per contact: latest message, its direction/status,
 * and the unread count. The client uses this to render contact-list badges and
 * message previews without loading every conversation.
 */
export async function GET(request: NextRequest) {
  try {
    const authenticatedUser = requireAuthenticatedUser(request);
    await connectToDatabase();

    const conversations = await getConversationSummaries(authenticatedUser.id);

    return successResponse({ conversations });
  } catch (error) {
    return handleRouteError(error, "Could not load conversations");
  }
}
