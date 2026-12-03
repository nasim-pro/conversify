import type { Request, Response } from "express";
import { Message } from "./message.schema.ts";
import type { AuthenticatedRequest } from "../middleware/verifyjwt.ts";

export const messageList = async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const currentUserId = String(req.query.currentUserId ?? authReq.user._id);
    const selectedUserId = String(req.query.selectedUserId ?? "");
    const requestedLimit = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 100)
      : 50;

    if (!selectedUserId) {
      return res.status(400).send({
        success: false,
        message: "selectedUserId is required",
      });
    }

    if (currentUserId !== authReq.user._id) {
      return res.status(403).send({
        success: false,
        message: "You can only read your own conversations",
      });
    }

    const messages = await Message.find({
      $or: [
        { senderId: selectedUserId, receiverId: currentUserId },
        { senderId: currentUserId, receiverId: selectedUserId },
      ],
    })
      .select("-__v")
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();

    return res.status(200).send({
      success: true,
      messages: messages.reverse(),
    });
  } catch (error) {
    console.error("Message history error:", error);
    return res.status(500).send({
      success: false,
      message: "Could not load message history",
    });
  }
};
