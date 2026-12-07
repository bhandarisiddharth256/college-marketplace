# Local listing benchmark

These scripts are for a disposable local MongoDB database only. The seeder drops
the selected database and refuses URIs that are not local or whose database name
does not end in `_bench`.

```powershell
$env:MONGO_URI = 'mongodb://127.0.0.1:27017/college_marketplace_bench'
node scripts/seed-benchmark.mjs

$env:JWT_SECRET = 'benchmark-only-secret'
$env:RAZORPAY_KEY_ID = 'benchmark-key'
$env:RAZORPAY_KEY_SECRET = 'benchmark-secret'
node src/server.js *> scripts/server.log
```

In a second shell from `backend`, run the fixed profile used for the checked-in
reports:

```powershell
$env:BENCH_DURATION_SECONDS = '5'
$env:BENCH_CONCURRENCY = '4'
$env:BENCH_WARMUP_SECONDS = '1'
node scripts/benchmark-listings.mjs
```

The baseline and after-index reports use 10,000 seeded listings, the same API
process, database contents, 5-second measurement windows, 4 concurrent clients,
and 1-second warmups. Redis was not configured for either report. `baseline.json`
uses the existing single-field indexes; `after-index-no-redis.json` uses the new
compound indexes. The harness reports HTTP latency percentiles, successful
throughput, HTTP status counts, and transport errors. MongoDB `explain()` output
was collected separately and is summarized in the task report.

To compare the old five-query cleanup sequence with the new parallel two-delete
helper against 50 cart and 50 wishlist references, run:

```powershell
$env:MONGO_URI = 'mongodb://127.0.0.1:27017/college_marketplace_bench'
$env:BENCH_CLEANUP_ROUNDS = '30'
node scripts/benchmark-cleanup.mjs
```
