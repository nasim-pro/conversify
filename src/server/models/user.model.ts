import mongoose from "mongoose";

/** The stored shape of a user document. */
export interface UserDocument {
  name: string;
  email: string;
  password: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new mongoose.Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: { type: String, required: true, select: false },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_document, result: Record<string, unknown>) => {
        delete result.password;
        delete result.__v;
        return result;
      },
    },
  },
);

/**
 * Reuses an existing compiled model during Next.js hot reloads, which avoids
 * Mongoose's "OverwriteModelError" in development.
 */
export const User =
  mongoose.models.User ??
  mongoose.model<UserDocument>("User", userSchema);
