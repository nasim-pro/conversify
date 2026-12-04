import type { NextRequest } from "next/server";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { connectToDatabase } from "@/server/db/mongoose";
import { AppError } from "@/server/errors";
import { handleRouteError, successResponse } from "@/server/http/response";
import { getUserProfile } from "@/server/services/user.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Returns the profile of the authenticated user. */
export async function GET(request: NextRequest) {
  try {
    const authenticatedUser = requireAuthenticatedUser(request);
    await connectToDatabase();

    const user = await getUserProfile(authenticatedUser.id);
    if (!user) {
      throw new AppError("User not found", 404);
    }

    return successResponse({ user });
  } catch (error) {
    return handleRouteError(error, "Could not load profile");
  }
}
