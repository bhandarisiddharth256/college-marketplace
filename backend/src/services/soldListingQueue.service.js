import dotenv from "dotenv";
import Redis from "ioredis";
import { Queue } from "bullmq";
import cleanupSoldListing from "../utils/cleanupSoldListing.js";

dotenv.config();

const QUEUE_NAME = "sold-listing-cleanup";
let cleanupQueue = null;

if (process.env.REDIS_URL) {
  const connection = new Redis(process.env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 500,
    retryStrategy: () => null,
  });
  connection.on("error", () => {});
  cleanupQueue = new Queue(QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: { age: 86400, count: 1000 },
      removeOnFail: { age: 604800 },
    },
  });
}

/** A cleanup failure never turns an already-completed sale into an API error. */
export const createSoldListingCleanupScheduler = (queue, cleanup = cleanupSoldListing) =>
  async (listingId, updateToken = "sale") => {
    if (queue) {
      try {
        const token = String(updateToken).replace(/[^a-zA-Z0-9_-]/g, "_");
        await queue.add(
          "cleanup",
          { listingId: String(listingId) },
          { jobId: `sold-cleanup-${listingId}-${token}` },
        );
        return { queued: true };
      } catch (error) {
        console.error("Sold listing cleanup enqueue failed; trying inline cleanup:", error.message);
      }
    }

    try {
      await cleanup(listingId);
    } catch (error) {
      console.error("Sold listing cleanup failed after sale completion:", error.message);
    }
    return { queued: false };
  };

export const scheduleSoldListingCleanup = createSoldListingCleanupScheduler(cleanupQueue);

export const closeSoldListingQueue = async () => cleanupQueue?.close();
