import mongoose from "mongoose";
import { MONGO_SERVER_SELECTION_TIMEOUT_MS } from "../constants";
import { getMongoUri, isProduction } from "../env";

interface MongooseCache {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  listenersRegistered: boolean;
}

/**
 * Next.js hot reloads route modules and a custom server may import this module
 * through several paths. Keeping the cache on globalThis prevents a new Mongo
 * connection (and its listeners) from being created on every reload.
 */
const globalForMongoose = globalThis as typeof globalThis & {
  conversifyMongoose?: MongooseCache;
};

const cache: MongooseCache =
  globalForMongoose.conversifyMongoose ??
  (globalForMongoose.conversifyMongoose = {
    connection: null,
    promise: null,
    listenersRegistered: false,
  });

/** Registers connection lifecycle logging exactly once per process. */
const registerConnectionListeners = (): void => {
  if (cache.listenersRegistered) return;
  cache.listenersRegistered = true;

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected");
  });

  mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", error);
  });
};

/**
 * Returns a shared Mongoose connection, opening one on first use.
 * Concurrent callers share the same in-flight connection promise.
 */
export const connectToDatabase = async (): Promise<typeof mongoose> => {
  registerConnectionListeners();

  if (cache.connection) return cache.connection;

  if (!cache.promise) {
    mongoose.set("strictQuery", true);
    cache.promise = mongoose.connect(getMongoUri(), {
      serverSelectionTimeoutMS: MONGO_SERVER_SELECTION_TIMEOUT_MS,
      autoIndex: !isProduction(),
    });
  }

  try {
    cache.connection = await cache.promise;
    return cache.connection;
  } catch (error) {
    // Allow the next request to retry after a failed initial connection.
    cache.promise = null;
    throw error;
  }
};

/** Returns true when Mongoose currently has an active connection. */
export const isDatabaseConnected = (): boolean =>
  mongoose.connection.readyState === 1;

/** Closes the shared connection during graceful shutdown. */
export const disconnectFromDatabase = async (): Promise<void> => {
  cache.connection = null;
  cache.promise = null;
  await mongoose.disconnect();
};
