import type { Request, Response } from "express";
import User, { IUser } from "../model/user.schema.ts";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { JWT_EXPIRES_IN, JWT_SECRET } from "../../config/env.ts";
import type { AuthenticatedRequest } from "../../middleware/verifyjwt.ts";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicUser = (user: IUser) => {
  const json = user.toJSON() as Record<string, unknown>;
  delete json.password;
  return json;
};

const signToken = (user: IUser) =>
  jwt.sign(
    { sub: String(user._id), name: user.name, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN as SignOptions["expiresIn"] },
  );

export const create = async (req: Request, res: Response) => {
  try {
    const name = String(req.body?.name ?? "").trim();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");

    if (!name || !email || !password) {
      return res.status(400).send({
        success: false,
        message: "Name, email and password are required",
      });
    }

    if (!EMAIL_PATTERN.test(email)) {
      return res.status(400).send({ success: false, message: "Please enter a valid email" });
    }

    if (password.length < 6) {
      return res.status(400).send({
        success: false,
        message: "Password must be at least 6 characters long",
      });
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).send({
        success: false,
        message: "An account with that email already exists",
      });
    }

    const user = await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 10),
    });

    return res.status(201).send({
      success: true,
      message: "User created successfully",
      user: publicUser(user),
    });
  } catch (error) {
    console.error("Create user error:", error);
    return res.status(500).send({
      success: false,
      message: "An error occurred while creating the user",
    });
  }
};

export const userList = async (_req: Request, res: Response) => {
  try {
    const users = await User.find()
      .select("-password -__v")
      .sort({ name: 1 })
      .lean();
    return res.status(200).send({
      success: true,
      message: "Users list",
      data: users,
    });
  } catch (error) {
    console.error("User list error:", error);
    return res.status(500).send({ success: false, message: "Could not load users" });
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");

    if (!email || !password) {
      return res.status(400).send({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return res.status(401).send({ success: false, message: "Email or password is incorrect" });
    }

    const isMatch: boolean = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).send({ success: false, message: "Email or password is incorrect" });
    }

    const token = signToken(user);
    return res.status(200).send({
      success: true,
      message: "Logged in successfully",
      user: publicUser(user),
      token,
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).send({ success: false, message: "Could not log in" });
  }
};

export const me = async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const user = await User.findById(authReq.user._id).select("-password").lean();

    if (!user) {
      return res.status(404).send({ success: false, message: "User not found" });
    }

    return res.status(200).send({ success: true, user });
  } catch (error) {
    console.error("Me error:", error);
    return res.status(500).send({ success: false, message: "Could not load profile" });
  }
};
