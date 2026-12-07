import dotenv from "dotenv";
import Redis from "ioredis";
import { Worker } from "bullmq";
import connectDB from "../config/db.js";
import cleanupSoldListing from "../utils/cleanupSoldListing.js";

dotenv.config();

if (!process.env.REDIS_URL) {
  throw new Error("REDIS_URL is required to run the sold-listing cleanup worker");
}

await connectDB();
const connection = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: null,
});
connection.on("error", (error) => console.error("Cleanup worker Redis error:", error.message));

const worker = new Worker(
  "sold-listing-cleanup",
  async (job) => {
    const startedAt = Date.now();
    try {
      return await cleanupSoldListing(job.data.listingId);
    } finally {
      console.log(`Sold listing cleanup duration: ${Date.now() - startedAt} ms`);
    }
  },
  { connection, concurrency: 4 },
);

worker.on("completed", (job) => console.log(`Sold listing cleanup completed: ${job.id}`));
worker.on("failed", (job, error) => console.error(`Sold listing cleanup failed: ${job?.id}`, error));

const shutdown = async () => {
  await worker.close();
  await connection.quit();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
