import { successResponse } from "@/server/http/response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Returns basic information about the Conversify API surface. */
export async function GET() {
  return successResponse({
    name: "Conversify API",
    version: "2.0.0",
    status: "Running",
    timestamp: new Date().toISOString(),
    endpoints: {
      health: "GET /api/health",
      register: "POST /api/users",
      login: "POST /api/users/login",
      users: "GET /api/users",
      profile: "GET /api/users/me",
      conversations: "GET /api/messages/conversations",
      history: "GET /api/messages/history",
    },
  });
}
