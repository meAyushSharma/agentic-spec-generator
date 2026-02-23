// TODO: Enable MongoDB integration when ready.
// const { MongoClient } = require("mongodb");

// let client;

// async function connectToMongo() {
//   if (client) return client;
//   const uri = process.env.MONGO_URI;
//   if (!uri) throw new Error("MONGO_URI not set");
//   client = new MongoClient(uri);
//   await client.connect();
//   return client;
// }

// async function saveJobMetadata(jobId, metadata) {
//   const db = (await connectToMongo()).db("ui_extractor");
//   return db.collection("jobs").updateOne(
//     { jobId },
//     { $set: { jobId, metadata } },
//     { upsert: true }
//   );
// }

// async function saveArtifactReference(jobId, paths) {
//   const db = (await connectToMongo()).db("ui_extractor");
//   return db.collection("jobs").updateOne(
//     { jobId },
//     { $set: { jobId, paths } },
//     { upsert: true }
//   );
// }

// module.exports = { connectToMongo, saveJobMetadata, saveArtifactReference };
