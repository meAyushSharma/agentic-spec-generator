function errorHandler(error, _req, res, _next) {
  console.error("[error]", error);

  if (res.headersSent) {
    return;
  }

  const status = error.status || 500;
  res.status(status).json({
    error: error.message || "Internal server error"
  });
}

module.exports = { errorHandler };
