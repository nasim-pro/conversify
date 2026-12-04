import { isDatabaseConnected } from "@/server/db/mongoose";
import { successResponse } from "@/server/http/response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports process uptime and the current MongoDB connection state. */
export async function GET() {
  return successResponse({
    status: "ok",
    database: isDatabaseConnected() ? "connected" : "disconnected",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
}
