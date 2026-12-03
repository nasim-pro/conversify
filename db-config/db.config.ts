import mongoose from "mongoose";
import { MONGO_URI } from "../config/env.ts";

export const connectToDb = async (): Promise<void> => {
  mongoose.set("strictQuery", true);

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected");
  });

  mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", error);
  });

  await mongoose.connect(MONGO_URI, {
    serverSelectionTimeoutMS: 10_000,
  });

  console.log(`MongoDB connected: ${mongoose.connection.name}`);
};
