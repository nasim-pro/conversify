import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.ts";

export interface AuthUser {
  _id: string;
  name?: string;
  email?: string;
}

export type AuthenticatedRequest = Request & { user: AuthUser };

interface TokenPayload extends JwtPayload {
  sub?: string;
  name?: string;
  email?: string;
}

export const isAuthorize = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    let token = req.headers["x-access-token"] || req.headers["authorization"];
    if (Array.isArray(token)) token = token[0];

    if (!token) {
      return res.status(401).json({ success: false, message: "No token provided" });
    }

    if (token.startsWith("Bearer ")) {
      token = token.slice(7);
    }

    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    if (!decoded.sub) {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    (req as AuthenticatedRequest).user = {
      _id: decoded.sub,
      name: decoded.name,
      email: decoded.email,
    };

    next();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unauthorized";
    return res.status(401).json({ success: false, message: "Unauthorized", error: message });
  }
};
