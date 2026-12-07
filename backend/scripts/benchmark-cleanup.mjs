import { writeFile } from "node:fs/promises";
import mongoose from "mongoose";
import CartItem from "../src/models/CartItem.model.js";
import Listing from "../src/models/Listing.model.js";
import User from "../src/models/User.model.js";
import WishlistItem from "../src/models/WishlistItem.model.js";
import cleanupSoldListing from "../src/utils/cleanupSoldListing.js";

const uri = process.env.MONGO_URI;
if (!uri) throw new Error("MONGO_URI is required");
const hostname = new URL(uri).hostname;
const databaseName = new URL(uri).pathname.slice(1);
if (!["localhost", "127.0.0.1", "::1"].includes(hostname) || !databaseName.endsWith("_bench")) {
  throw new Error("Cleanup benchmark requires a local database ending in _bench");
}

const rounds = Number(process.env.BENCH_CLEANUP_ROUNDS || 30);
await mongoose.connect(uri);
const [listing] = await Listing.find({ status: "available", isDeleted: false }).limit(1);
const users = await User.find().select("_id").limit(50);
if (!listing || users.length < 2) throw new Error("Seed the local benchmark database first");

async function seedReferences() {
  await Promise.all([
    CartItem.deleteMany({ listing: listing._id }),
    WishlistItem.deleteMany({ listing: listing._id }),
  ]);
  const rows = users.map(({ _id }) => ({ user: _id, listing: listing._id }));
  await Promise.all([CartItem.insertMany(rows), WishlistItem.insertMany(rows)]);
}

async function originalCleanup() {
  await Listing.findById(listing._id).select("title");
  await CartItem.find({ listing: listing._id });
  await WishlistItem.find({ listing: listing._id });
  await CartItem.deleteMany({ listing: listing._id });
  await WishlistItem.deleteMany({ listing: listing._id });
}

async function measure(fn) {
  const samples = [];
  for (let i = 0; i < rounds + 3; i += 1) {
    await seedReferences();
    const startedAt = performance.now();
    await fn();
    const elapsed = performance.now() - startedAt;
    if (i >= 3) samples.push(elapsed);
  }
  samples.sort((a, b) => a - b);
  const percentile = (p) => samples[Math.min(samples.length - 1, Math.ceil(p * samples.length) - 1)];
  return { rounds, samples: samples.length, latencyMs: { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) } };
}

const original = await measure(originalCleanup);
const optimized = await measure(() => cleanupSoldListing(listing._id));
await Promise.all([
  CartItem.deleteMany({ listing: listing._id }),
  WishlistItem.deleteMany({ listing: listing._id }),
]);
const report = {
  timestamp: new Date().toISOString(),
  database: databaseName,
  cartAndWishlistRowsPerRound: users.length,
  original,
  optimized,
};
const outputPath = process.env.BENCH_CLEANUP_OUTPUT || "scripts/cleanup-comparison.json";
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
await mongoose.disconnect();
