import mongoose from 'mongoose';

// Used when MONGODB_URI is not set: the MongoDB started by compose.yaml.
export const DEFAULT_MONGODB_URI = 'mongodb://127.0.0.1:27017/readinglist';

// Give up quickly instead of waiting 30 s (Mongoose's default) when
// MongoDB is not running, so the error message appears right away.
const SERVER_SELECTION_TIMEOUT_MS = 5000;

export const MONGODB_URI = process.env.MONGODB_URI || DEFAULT_MONGODB_URI;

/**
 * Connects to MongoDB. Used by server.js and seed.js.
 * Resolves when connected; rejects if the database cannot be reached.
 */
export async function connectToDatabase() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS });
}

/**
 * The connection string may contain a user name and password (for example
 * MongoDB Atlas). Hide them before writing the address to the log.
 */
export const describeDatabase = (uri = MONGODB_URI) => uri.replace(/\/\/[^@/]+@/, '//***@');
