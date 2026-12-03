import { Router } from "express";
import { messageList } from "./message.controller.ts";
import { isAuthorize } from "../middleware/verifyjwt.ts";

export const messageRouter = Router();

messageRouter.get("/history", isAuthorize, messageList);
