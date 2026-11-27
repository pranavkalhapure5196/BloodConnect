export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.path}` });
}

export function errorHandler(err, req, res, next) {
  if (!res.headersSent && (!err.status || err.status >= 500)) {
    console.error("API request failed", {
      name: err.name,
      code: err.code,
      status: err.status || 500
    });
  }
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({
    message: err.status && err.status < 500 ? err.message : "Something went wrong. Please try again."
  });
}
