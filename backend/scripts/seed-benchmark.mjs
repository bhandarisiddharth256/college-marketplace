import { MongoClient, ObjectId } from "mongodb";

const uri = process.env.MONGO_URI;
if (!uri) throw new Error("MONGO_URI is required");

const client = new MongoClient(uri);
await client.connect();
const db = client.db();
const hostname = new URL(uri).hostname;
if (
  !["localhost", "127.0.0.1", "::1"].includes(hostname) ||
  !db.databaseName.toLowerCase().endsWith("_bench")
) {
  await client.close();
  throw new Error(`Refusing to seed non-local benchmark database: ${db.databaseName}`);
}

const listingCount = Number(process.env.BENCH_LISTINGS || 10000);
const ownerCount = Number(process.env.BENCH_OWNERS || 50);
if (!Number.isInteger(listingCount) || listingCount < 100 || listingCount > 100000) {
  throw new Error("BENCH_LISTINGS must be an integer between 100 and 100000");
}

await db.dropDatabase();
const users = Array.from({ length: ownerCount }, (_, index) => ({
  _id: new ObjectId(),
  name: `Benchmark Seller ${index}`,
  email: `seller${index}@college.test`,
  password: "benchmark-only",
  college: "Benchmark College",
  role: "student",
  createdAt: new Date(),
  updatedAt: new Date(),
}));
await db.collection("users").insertMany(users);

const categories = ["books", "electronics", "furniture", "others"];
const now = Date.now();
const listings = Array.from({ length: listingCount }, (_, index) => {
  const createdAt = new Date(now - index * 60_000);
  return {
    _id: new ObjectId(),
    title: `Benchmark listing ${index}`,
    description: "Seeded listing for local performance measurement.",
    price: 100 + (index % 100) * 25,
    category: categories[index % categories.length],
    condition: "used",
    images: [`https://example.test/listing-${index}.jpg`],
    status: index % 20 === 0 ? "sold" : "available",
    isDeleted: index % 100 === 0,
    owner: users[index % users.length]._id,
    createdAt,
    updatedAt: createdAt,
  };
});
for (let start = 0; start < listings.length; start += 1000) {
  await db.collection("listings").insertMany(listings.slice(start, start + 1000));
}

await client.close();
console.log(JSON.stringify({ database: db.databaseName, listings: listingCount, owners: ownerCount, detailId: listings[0]._id }));
