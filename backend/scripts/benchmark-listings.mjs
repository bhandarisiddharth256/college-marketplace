import { writeFile } from "node:fs/promises";

const baseUrl = process.env.BENCH_BASE_URL || "http://127.0.0.1:5000";
const durationSeconds = Number(process.env.BENCH_DURATION_SECONDS || 30);
const concurrency = Number(process.env.BENCH_CONCURRENCY || 8);
const warmupSeconds = Number(process.env.BENCH_WARMUP_SECONDS || 5);
const endpoints = [
  { name: "listing-feed-default", path: "/api/listings?page=1&limit=10" },
  { name: "listing-feed-category", path: "/api/listings?page=1&limit=10&category=books" },
  { name: "listing-detail", path: null },
];

for (const seconds of [durationSeconds, concurrency, warmupSeconds]) {
  if (!Number.isInteger(seconds) || seconds < 1) throw new Error("Benchmark settings must be positive integers");
}

const check = await fetch(`${baseUrl}/`);
if (!check.ok) throw new Error(`API health request returned ${check.status}`);
const feed = await fetch(`${baseUrl}/api/listings?page=1&limit=1`);
const feedBody = await feed.json();
const detailId = feedBody?.data?.listings?.[0]?._id;
if (!detailId) throw new Error("Could not read a listing ID for the detail benchmark");
endpoints.find(({ name }) => name === "listing-detail").path = `/api/listings/${detailId}`;

async function runCase(test, duration) {
  const latencies = [];
  let completed = 0;
  let errors = 0;
  const statusCounts = {};
  const endsAt = Date.now() + duration * 1000;
  async function worker() {
    while (Date.now() < endsAt) {
      const startedAt = performance.now();
      try {
        const response = await fetch(`${baseUrl}${test.path}`);
        statusCounts[response.status] = (statusCounts[response.status] || 0) + 1;
        if (response.ok) completed += 1;
        else errors += 1;
      } catch {
        errors += 1;
      } finally {
        latencies.push(performance.now() - startedAt);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  latencies.sort((a, b) => a - b);
  const percentile = (p) => latencies[Math.min(latencies.length - 1, Math.ceil(p * latencies.length) - 1)] ?? null;
  return {
    endpoint: test.name,
    requests: completed + errors,
    successfulResponses: completed,
    transportErrors: errors,
    statusCounts,
    errorRate: (errors / Math.max(completed + errors, 1)) * 100,
    requestsPerSecond: completed / duration,
    latencyMs: { p50: percentile(0.50), p95: percentile(0.95), p99: percentile(0.99) },
  };
}

for (const test of endpoints) {
  // Warmup is deliberately excluded from reported samples.
  await runCase(test, warmupSeconds);
}
const results = [];
for (const test of endpoints) results.push(await runCase(test, durationSeconds));

const report = {
  timestamp: new Date().toISOString(),
  baseUrl,
  durationSeconds,
  concurrency,
  warmupSeconds,
  results,
};
const outputPath = process.env.BENCH_OUTPUT || `benchmark-${Date.now()}.json`;
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
