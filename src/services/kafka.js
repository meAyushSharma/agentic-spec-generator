const { Kafka } = require("kafkajs");

const TOPIC = "ui-extraction-events";
let producer = null;

async function initKafka() {
  if (producer) return producer;

  const brokers = process.env.KAFKA_BROKERS
    ? process.env.KAFKA_BROKERS.split(",")
    : ["localhost:9092"];

  const kafka = new Kafka({
    clientId: "ui-context-extractor",
    brokers
  });

  producer = kafka.producer();
  await producer.connect();
  return producer;
}

async function publishEvent(event) {
  if (!producer) {
    return;
  }

  try {
    await producer.send({
      topic: TOPIC,
      messages: [{ value: JSON.stringify(event) }]
    });
  } catch (error) {
    // Kafka failures should not crash the job.
    console.error("[kafka] publish failed", error.message || error);
  }
}

async function shutdownKafka() {
  if (!producer) return;
  await producer.disconnect();
  producer = null;
}

module.exports = {
  initKafka,
  publishEvent,
  shutdownKafka,
  TOPIC
};
