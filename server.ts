import nextEnv from "@next/env";
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type Server as HttpServer,
  type ServerResponse,
} from "node:http";
import { createServer as createHttpsServer } from "node:https";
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
  isHttpsEnabled,
  isProduction,
} from "./src/server/env";
import { loadHttpsCredentials } from "./src/server/https";
import { getLanIpv4Addresses } from "./src/server/network";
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

  process.on(
    "uncaughtException",
    (error: NodeJS.ErrnoException & { context?: string }) => {
      // A port clash is common and deserves a clearer message than a stack.
      if (error.code === "EADDRINUSE") {
        console.error(
          `Port ${getServerPort()} is already in use. Stop the other process or set PORT.`,
        );
        process.exit(1);
      }

      console.error("Uncaught exception:", error);
    },
  );
};

/** Prints the local and LAN URLs, similar to the Next.js dev server banner. */
const logAccessUrls = (port: number, https: boolean): void => {
  const protocol = https ? "https" : "http";

  console.log("");
  console.log("  Conversify is ready");
  console.log(`  - Local:   ${protocol}://localhost:${port}`);

  for (const address of getLanIpv4Addresses()) {
    console.log(`  - Network: ${protocol}://${address}:${port}`);
  }

  console.log("");

  if (https) {
    console.log(
      "  HTTPS is enabled with a self-signed certificate. Accept the browser warning on each device.",
    );
  } else if (dev) {
    console.log(
      "  Camera and microphone need a secure context on other devices. Run `npm run dev:https` to test calls from a phone.",
    );
  }
};

/**
 * Boots the unified server:
 * 1. prepares Next.js for both page and API route requests,
 * 2. attaches Socket.IO to the same HTTP(S) server,
 * 3. connects to MongoDB,
 * 4. starts listening and installs graceful shutdown hooks.
 */
const startServer = async (): Promise<void> => {
  // Fail fast when a required production secret is missing.
  getJwtSecret();

  const port = getServerPort();
  const hostname = getServerHost();
  const httpsEnabled = isHttpsEnabled();

  const nextApp = next({ dev, hostname, port });
  const handleNextRequest = nextApp.getRequestHandler();

  await nextApp.prepare();

  /** Sends every non-Socket.IO request to Next.js. */
  const handleRequest = (
    request: IncomingMessage,
    response: ServerResponse,
  ): void => {
    handleNextRequest(request, response).catch((error) => {
      console.error("Next.js request error:", error);
      response.statusCode = 500;
      response.end("Internal server error");
    });
  };

  const server = httpsEnabled
    ? createHttpsServer(await loadHttpsCredentials(), handleRequest)
    : createHttpServer(handleRequest);

  // Next.js hot reload uses its own websocket under /_next/. Socket.IO attaches
  // its own upgrade listener for /socket.io/, so keep their paths separate.
  const handleNextUpgrade = nextApp.getUpgradeHandler();
  server.on("upgrade", (request, socket, head) => {
    if (request.url?.startsWith("/_next/")) {
      handleNextUpgrade(request, socket, head);
    }
  });

  const io: ConversifyServer = new Server(server as unknown as HttpServer, {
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

  server.listen(port, hostname, () => {
    logAccessUrls(port, httpsEnabled);
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`Received ${signal}. Shutting down Conversify...`);

    io.close();
    server.close();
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
