import test from "node:test";
import assert from "node:assert/strict";
import { createListingCache } from "../src/services/listingCache.service.js";
import { createSoldListingCleanupScheduler } from "../src/services/soldListingQueue.service.js";

class MemoryRedis {
  values = new Map();

  async eval(script, keyCount, versionKey, ...args) {
    if (script.includes("local value =")) {
      const version = this.values.get(versionKey) ?? "0";
      const value = this.values.get(`${args[0]}${version}:${args[1]}`) ?? null;
      return [version, value];
    }
    const [expectedVersion, prefix, suffix, rawValue] = args;
    const version = this.values.get(versionKey) ?? "0";
    if (version !== expectedVersion) return 0;
    this.values.set(`${prefix}${version}:${suffix}`, rawValue);
    return "OK";
  }

  async incr(key) {
    const next = Number(this.values.get(key) ?? 0) + 1;
    this.values.set(key, String(next));
    return next;
  }
}

test("listing cache reads misses, caches values, and invalidates old generations", async () => {
  const cache = createListingCache(new MemoryRedis(), 45);

  const first = await cache.read("feed", "{\"page\":1}");
  assert.deepEqual(first, { version: "0", value: null });
  assert.equal(await cache.write("feed", "{\"page\":1}", first.version, { totalItems: 4 }), true);
  assert.deepEqual(await cache.read("feed", "{\"page\":1}"), {
    version: "0",
    value: { totalItems: 4 },
  });

  await cache.invalidate();
  assert.deepEqual(await cache.read("feed", "{\"page\":1}"), {
    version: "1",
    value: null,
  });
  assert.equal(await cache.write("feed", "{\"page\":1}", "0", { totalItems: 99 }), false);
  assert.deepEqual(cache.getMetrics(), { hits: 1, misses: 2, errors: 0, hitRatio: 1 / 3 });
});

test("cache errors degrade to misses and do not escape into the API", async () => {
  const cache = createListingCache({
    eval: async () => { throw new Error("redis unavailable"); },
    incr: async () => { throw new Error("redis unavailable"); },
  });
  assert.equal(await cache.read("detail", "listing-id"), null);
  assert.equal(await cache.invalidate(), false);
  assert.equal(cache.getMetrics().errors, 2);
});

test("cleanup scheduler deduplicates jobs and falls back without failing a sale", async () => {
  const jobs = [];
  let cleanupCalls = 0;
  const queue = { add: async (...args) => { jobs.push(args); } };
  const scheduler = createSoldListingCleanupScheduler(queue, async () => { cleanupCalls += 1; });

  assert.deepEqual(await scheduler("listing-1", 123), { queued: true });
  assert.deepEqual(await scheduler("listing-1", 123), { queued: true });
  assert.equal(jobs[0][2].jobId, "sold-cleanup-listing-1-123");
  assert.equal(cleanupCalls, 0);

  const failedQueue = { add: async () => { throw new Error("redis down"); } };
  const fallback = createSoldListingCleanupScheduler(failedQueue, async () => { throw new Error("mongo down"); });
  assert.deepEqual(await fallback("listing-2", 456), { queued: false });
});
