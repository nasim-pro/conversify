import type { NextRequest } from "next/server";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { connectToDatabase } from "@/server/db/mongoose";
import { handleRouteError, successResponse } from "@/server/http/response";
import {
  listUsers,
  registerUser,
  type RegistrationInput,
} from "@/server/services/user.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Registers a new account and returns a signed-in session. */
export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();

    const body = (await request.json().catch(() => ({}))) as RegistrationInput;
    const session = await registerUser(body);

    return successResponse(
      {
        message: "User created successfully",
        user: session.user,
        token: session.token,
      },
      201,
    );
  } catch (error) {
    return handleRouteError(error, "An error occurred while creating the user");
  }
}

/** Lists all contacts except the authenticated caller. */
export async function GET(request: NextRequest) {
  try {
    const authenticatedUser = requireAuthenticatedUser(request);
    await connectToDatabase();

    const users = await listUsers(authenticatedUser.id);

    return successResponse({
      message: "Users list",
      data: users,
    });
  } catch (error) {
    return handleRouteError(error, "Could not load users");
  }
}
