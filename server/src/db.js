import mongoose from 'mongoose';

// Connects to MongoDB Atlas once at server start.
// Every model (Test, Attempt) uses this shared connection automatically.
export async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI is missing. Add it to server/.env');
  }

  // Only allow filtering on fields that exist in our schemas
  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    // Always use the "skillcheck" database, whatever the URL says.
    // Without this, a URL with no database name silently uses "test".
    dbName: 'skillcheck',
    // Give up after 10 seconds instead of hanging forever
    // (usually means a wrong password or IP not allowed in Atlas)
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`MongoDB connected: database "${mongoose.connection.name}"`);
}