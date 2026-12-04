import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/server/db/mongoose";
import { handleRouteError, successResponse } from "@/server/http/response";
import {
  authenticateUser,
  type LoginInput,
} from "@/server/services/user.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Verifies credentials and returns a JWT session. */
export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();

    const body = (await request.json().catch(() => ({}))) as LoginInput;
    const session = await authenticateUser(body);

    return successResponse({
      message: "Logged in successfully",
      user: session.user,
      token: session.token,
    });
  } catch (error) {
    return handleRouteError(error, "Could not log in");
  }
}
