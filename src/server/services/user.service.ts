import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import type { AuthSession, User as PublicUser } from "../../types/user";
import { signAuthToken } from "../auth/jwt";
import {
  BCRYPT_SALT_ROUNDS,
  MAX_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "../constants";
import { AppError, isDuplicateKeyError } from "../errors";
import { User, type UserDocument } from "../models/user.model";
import {
  isValidEmail,
  normalizeEmail,
  toTrimmedString,
} from "../validation";

/** Raw request body accepted by the registration endpoint. */
export interface RegistrationInput {
  name?: unknown;
  email?: unknown;
  password?: unknown;
}

/** Raw request body accepted by the login endpoint. */
export interface LoginInput {
  email?: unknown;
  password?: unknown;
}

/**
 * Converts a Mongoose user (document or lean object) into the public API shape,
 * stripping the password hash and Mongoose version field.
 */
export const toPublicUser = (
  user: UserDocument | Record<string, unknown>,
): PublicUser => {
  const source =
    typeof (user as { toObject?: unknown }).toObject === "function"
      ? (user as mongoose.HydratedDocument<UserDocument>).toObject()
      : user;

  const result = { ...(source as Record<string, unknown>) };
  delete result.password;
  delete result.__v;

  return { ...result, _id: String(result._id) } as PublicUser;
};

/**
 * Creates a new account, hashes the password, and returns a ready-to-use JWT.
 * Throws AppError with a 4xx status for any validation or uniqueness failure.
 */
export const registerUser = async (
  input: RegistrationInput | null | undefined,
): Promise<AuthSession> => {
  const name = toTrimmedString(input?.name);
  const email = normalizeEmail(input?.email);
  const password = typeof input?.password === "string" ? input.password : "";

  if (!name || !email || !password) {
    throw new AppError("Name, email and password are required", 400);
  }

  if (name.length > MAX_NAME_LENGTH) {
    throw new AppError(
      `Name must be ${MAX_NAME_LENGTH} characters or fewer`,
      400,
    );
  }

  if (!isValidEmail(email)) {
    throw new AppError("Please enter a valid email", 400);
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new AppError(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
      400,
    );
  }

  const existingUser = await User.exists({ email });
  if (existingUser) {
    throw new AppError("An account with that email already exists", 409);
  }

  try {
    const user = await User.create({
      name,
      email,
      password: await bcrypt.hash(password, BCRYPT_SALT_ROUNDS),
    });

    return {
      user: toPublicUser(user),
      token: signAuthToken({
        id: String(user._id),
        name: user.name,
        email: user.email,
      }),
    };
  } catch (error) {
    // Handles the race where two registrations pass the exists() check.
    if (isDuplicateKeyError(error)) {
      throw new AppError("An account with that email already exists", 409);
    }
    throw error;
  }
};

/** Verifies an email/password pair and returns a fresh JWT session. */
export const authenticateUser = async (
  input: LoginInput | null | undefined,
): Promise<AuthSession> => {
  const email = normalizeEmail(input?.email);
  const password = typeof input?.password === "string" ? input.password : "";

  if (!email || !password) {
    throw new AppError("Email and password are required", 400);
  }

  const user = await User.findOne({ email }).select("+password");
  if (!user) {
    throw new AppError("Email or password is incorrect", 401);
  }

  const passwordMatches = await bcrypt.compare(password, user.password);
  if (!passwordMatches) {
    throw new AppError("Email or password is incorrect", 401);
  }

  return {
    user: toPublicUser(user),
    token: signAuthToken({
      id: String(user._id),
      name: user.name,
      email: user.email,
    }),
  };
};

/**
 * Returns every user except the caller, sorted by name.
 * Excluding the caller on the server keeps the client from having to filter.
 */
export const listUsers = async (excludeUserId: string): Promise<PublicUser[]> => {
  const users = await User.find({ _id: { $ne: excludeUserId } })
    .select("-password -__v")
    .sort({ name: 1 })
    .lean();

  return users.map((user) =>
    toPublicUser(user as unknown as Record<string, unknown>),
  );
};

/** Returns a single user profile, or null when the id is missing/invalid. */
export const getUserProfile = async (
  userId: string,
): Promise<PublicUser | null> => {
  if (!mongoose.isValidObjectId(userId)) return null;

  const user = await User.findById(userId).select("-password -__v").lean();
  if (!user) return null;

  return toPublicUser(user as unknown as Record<string, unknown>);
};

/** Returns true when a valid user id exists in the database. */
export const userExists = async (userId: string): Promise<boolean> => {
  if (!mongoose.isValidObjectId(userId)) return false;
  return Boolean(await User.exists({ _id: userId }));
};
