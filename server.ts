import nextEnv from "@next/env";
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import {
  connectToDatabase,
  disconnectFromDatabase,
} from "./src/server/db/mongoose";
import {
  getJwtSecret,
  getServerHost,
  getServerPort,
  isAllowedOrigin,
  isProduction,
} from "./src/server/env";
import { registerSocketServer } from "./src/server/socket/register-socket-server";
import type { ConversifyServer } from "./src/server/socket/types";

// Next.js normally loads .env files itself. A custom server starts before that,
// so load the same files here before reading any environment values.
const dev = !isProduction();
nextEnv.loadEnvConfig(process.cwd(), dev);

/** Logs background rejections instead of letting them crash the process. */
const registerProcessErrorHandlers = (): void => {
  process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
  });

  process.on("uncaughtException", (error) => {
    console.error("Uncaught exception:", error);
  });
};

/**
 * Boots the unified server:
 * 1. prepares Next.js for both page and API route requests,
 * 2. attaches Socket.IO to the same HTTP server,
 * 3. connects to MongoDB,
 * 4. starts listening and installs graceful shutdown hooks.
 */
const startServer = async (): Promise<void> => {
  // Fail fast when a required production secret is missing.
  getJwtSecret();

  const port = getServerPort();
  const hostname = getServerHost();

  const nextApp = next({ dev, hostname, port });
  const handleNextRequest = nextApp.getRequestHandler();

  await nextApp.prepare();

  const httpServer = createServer((request, response) => {
    handleNextRequest(request, response).catch((error) => {
      console.error("Next.js request error:", error);
      response.statusCode = 500;
      response.end("Internal server error");
    });
  });

  const io: ConversifyServer = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) {
          callback(null, true);
        } else {
          callback(new Error("Not allowed by CORS"));
        }
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  registerSocketServer(io);
  await connectToDatabase();

  httpServer.listen(port, hostname, () => {
    console.log(`Conversify is running on http://localhost:${port}`);
    console.log(`Socket.IO is listening on the same origin`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}. Shutting down Conversify...`);

    io.close();
    httpServer.close();
    await disconnectFromDatabase();

    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
};

registerProcessErrorHandlers();

startServer().catch((error) => {
  console.error("Failed to start Conversify:", error);
  process.exit(1);
});
