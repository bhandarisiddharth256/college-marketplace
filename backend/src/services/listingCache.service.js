import dotenv from "dotenv";
import Redis from "ioredis";

dotenv.config();

const VERSION_KEY = "college-marketplace:listings:version";
const CACHE_PREFIX = "college-marketplace:listings:";
const TTL_SECONDS = 45;

const readScript = `
local version = redis.call('GET', KEYS[1]) or '0'
local value = redis.call('GET', ARGV[1] .. version .. ':' .. ARGV[2])
return {version, value or false}
`;

const writeScript = `
local version = redis.call('GET', KEYS[1]) or '0'
if version ~= ARGV[1] then return 0 end
return redis.call('SET', ARGV[2] .. version .. ':' .. ARGV[3], ARGV[4], 'EX', ARGV[5])
`;

export const createListingCache = (client, ttlSeconds = TTL_SECONDS) => {
  const metrics = { hits: 0, misses: 0, errors: 0 };

  return {
    async read(kind, key) {
      if (!client) return null;
      try {
        const [version, rawValue] = await client.eval(
          readScript,
          1,
          VERSION_KEY,
          `${CACHE_PREFIX}${kind}:`,
          key,
        );
        if (!rawValue) {
          metrics.misses += 1;
          return { version, value: null };
        }
        metrics.hits += 1;
        return { version, value: JSON.parse(rawValue) };
      } catch {
        metrics.errors += 1;
        return null;
      }
    },

    async write(kind, key, version, value) {
      if (!client || version === null || version === undefined) return false;
      try {
        const result = await client.eval(
          writeScript,
          1,
          VERSION_KEY,
          String(version),
          `${CACHE_PREFIX}${kind}:`,
          key,
          JSON.stringify(value),
          String(ttlSeconds),
        );
        return result === "OK";
      } catch {
        metrics.errors += 1;
        return false;
      }
    },

    async invalidate() {
      if (!client) return false;
      try {
        await client.incr(VERSION_KEY);
        return true;
      } catch {
        metrics.errors += 1;
        return false;
      }
    },

    getMetrics() {
      const lookups = metrics.hits + metrics.misses;
      return { ...metrics, hitRatio: lookups ? metrics.hits / lookups : 0 };
    },
  };
};

let redisClient = null;
if (process.env.REDIS_URL) {
  redisClient = new Redis(process.env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 500,
    retryStrategy: () => null,
  });
  // Connection failures degrade to direct database reads; they are not API errors.
  redisClient.on("error", () => {});
}

const listingCache = createListingCache(redisClient);
export const readListingCache = listingCache.read;
export const writeListingCache = listingCache.write;
export const invalidateListingCaches = listingCache.invalidate;
export const getListingCacheMetrics = listingCache.getMetrics;
