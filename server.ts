import express, { type NextFunction, type Request, type Response } from "express";
import process from "node:process";
import { createServer } from "node:http";
import { Server, type Socket } from "socket.io";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { allRoute } from "./all-routes.ts";
import { connectToDb } from "./db-config/db.config.ts";
import { Message } from "./message/message.schema.ts";
import User from "./user/model/user.schema.ts";
import { isAllowedOrigin, JWT_SECRET, PORT } from "./config/env.ts";
import mongoose from "mongoose";

// Socket.IO/ws can surface low-level disconnects (for example "Broken pipe"
// when a browser tab is closed abruptly). Log them instead of letting an
// unhandled rejection take down the whole server.
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error);
});

interface TokenPayload extends JwtPayload {
  sub?: string;
  name?: string;
  email?: string;
}

interface SendMessagePayload {
  receiverId?: string;
  to?: string;
  message?: string;
}

interface SignalingPayload {
  to?: string;
  offer?: unknown;
  answer?: unknown;
  candidate?: unknown;
  callType?: "audio" | "video";
}

interface AckResponse {
  ok: boolean;
  message?: unknown;
  error?: string;
}

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) callback(null, true);
      else callback(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "x-access-token"],
    credentials: true,
  },
});

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-access-token");
  res.setHeader("Access-Control-Allow-Credentials", "true");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json({ limit: "1mb" }));

app.get("/", (_req: Request, res: Response) => {
  return res.status(200).send({
    success: true,
    name: "Conversify API",
    backendStatus: "Running",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/health", (_req: Request, res: Response) => {
  return res.status(200).send({
    success: true,
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    uptime: process.uptime(),
  });
});

app.use("/api", allRoute);

app.use((_req: Request, res: Response) => {
  return res.status(404).send({ success: false, message: "Route not found" });
});

app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("Unhandled request error:", error);
  return res.status(500).send({ success: false, message: "Internal server error" });
});

// userId -> set of socket ids (supports multiple tabs/devices per user)
const onlineSockets = new Map<string, Set<string>>();

const onlineUserIds = () => Array.from(onlineSockets.keys());

const markOnline = (userId: string, socketId: string) => {
  const sockets = onlineSockets.get(userId) ?? new Set<string>();
  sockets.add(socketId);
  onlineSockets.set(userId, sockets);
};

const markOffline = (userId: string, socketId: string) => {
  const sockets = onlineSockets.get(userId);
  if (!sockets) return;
  sockets.delete(socketId);
  if (sockets.size === 0) onlineSockets.delete(userId);
};

const getUserFromToken = (token: string | undefined): TokenPayload | null => {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    return decoded.sub ? decoded : null;
  } catch {
    return null;
  }
};

io.use((socket, next) => {
  const authToken = socket.handshake.auth?.token as string | undefined;
  const headerToken = socket.handshake.headers.authorization?.replace("Bearer ", "");
  const decoded = getUserFromToken(authToken ?? headerToken);

  if (!decoded?.sub) {
    return next(new Error("Unauthorized"));
  }

  socket.data.userId = decoded.sub;
  socket.data.name = decoded.name ?? "Someone";
  next();
});

io.on("connection", (socket: Socket) => {
  const userId = socket.data.userId as string;
  const userName = socket.data.name as string;

  socket.join(userId);
  markOnline(userId, socket.id);
  io.emit("presence_update", onlineUserIds());
  console.log(`User connected: ${userId} (${socket.id})`);

  // Backwards-compatible: the client may still ask to join its own room.
  socket.on("join_room", () => {
    socket.join(userId);
  });

  socket.on(
    "send_message",
    async (data: SendMessagePayload, ack?: (response: AckResponse) => void) => {
      try {
        const receiverId = String(data?.receiverId ?? data?.to ?? "");
        const text = String(data?.message ?? "").trim();

        if (!receiverId || !text) {
          ack?.({ ok: false, error: "receiverId and message are required" });
          return;
        }

        if (receiverId === userId) {
          ack?.({ ok: false, error: "You cannot message yourself" });
          return;
        }

        if (!mongoose.isValidObjectId(receiverId)) {
          ack?.({ ok: false, error: "Invalid recipient" });
          return;
        }

        if (text.length > 5000) {
          ack?.({ ok: false, error: "Message is too long" });
          return;
        }

        const receiverExists = await User.exists({ _id: receiverId });
        if (!receiverExists) {
          ack?.({ ok: false, error: "Recipient no longer exists" });
          return;
        }

        const newMessage = await Message.create({
          senderId: userId,
          receiverId,
          message: text,
        });

        const payload = {
          _id: String(newMessage._id),
          senderId: userId,
          receiverId,
          message: text,
          timestamp: newMessage.timestamp,
        };

        io.to(receiverId).emit("receive_message", payload);
        ack?.({ ok: true, message: payload });
      } catch (error) {
        console.error("send_message error:", error);
        ack?.({ ok: false, error: "Could not send message" });
      }
    },
  );

  socket.on("get_presence", (ack?: (ids: string[]) => void) => {
    const ids = onlineUserIds();
    if (typeof ack === "function") ack(ids);
    else socket.emit("presence_update", ids);
  });

  socket.on("typing", (data: { to?: string; isTyping?: boolean }) => {
    const to = String(data?.to ?? "");
    if (!to) return;
    socket.to(to).emit("typing", {
      from: userId,
      isTyping: Boolean(data?.isTyping),
    });
  });

  socket.on("offer", (data: SignalingPayload) => {
    const to = String(data?.to ?? "");
    if (!to || !data?.offer) return;

    if (!onlineSockets.has(to)) {
      socket.emit("call_unavailable", { to });
      return;
    }

    socket.data.peerId = to;
    io.to(to).emit("offer", {
      from: userId,
      fromName: userName,
      offer: data.offer,
      callType: data.callType === "video" ? "video" : "audio",
    });
  });

  socket.on("answer", (data: SignalingPayload) => {
    const to = String(data?.to ?? "");
    if (!to || !data?.answer) return;
    socket.data.peerId = to;
    io.to(to).emit("answer", { from: userId, answer: data.answer });
  });

  socket.on("candidate", (data: SignalingPayload) => {
    const to = String(data?.to ?? "");
    if (!to || !data?.candidate) return;
    io.to(to).emit("candidate", { from: userId, candidate: data.candidate });
  });

  socket.on("end_call", (data: { to?: string }) => {
    const to = String(data?.to ?? socket.data.peerId ?? "");
    if (!to) return;
    socket.data.peerId = undefined;
    io.to(to).emit("end_call", { from: userId });
  });

  socket.on("reject_call", (data: { to?: string }) => {
    const to = String(data?.to ?? "");
    if (!to) return;
    socket.data.peerId = undefined;
    io.to(to).emit("call_rejected", { from: userId });
  });

  socket.on("disconnect", () => {
    const peerId = socket.data.peerId as string | undefined;
    if (peerId) {
      io.to(peerId).emit("end_call", { from: userId });
    }

    markOffline(userId, socket.id);
    io.emit("presence_update", onlineUserIds());
    console.log(`User disconnected: ${userId} (${socket.id})`);
  });
});

const shutdown = async () => {
  console.log("Shutting down Conversify server...");
  io.close();
  server.close();
  await mongoose.disconnect();
  process.exit(0);
};

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

try {
  await connectToDb();
  server.listen(PORT, () => {
    console.log(`Conversify server is running on http://localhost:${PORT}`);
  });
} catch (error) {
  console.error("Failed to start Conversify server:", error);
  process.exit(1);
}
