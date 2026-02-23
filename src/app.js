const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const { rateLimiter } = require("./middleware/rateLimiter");
const { extractRouter } = require("./routes/extract");
const { errorHandler } = require("./middleware/errorHandler");

function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "5mb" }));
  app.use(morgan("combined"));
  app.use(rateLimiter);

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/v1", extractRouter);

  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
