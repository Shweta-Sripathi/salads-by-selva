const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  // Multer file upload errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 400;
    message = 'Image size exceeds the 5MB limit.';
  }

  // Postgres unique constraint violation (23505)
  if (err.code === '23505') {
    statusCode = 409;
    message = err.details || 'A record with this unique value already exists.';
  }

  // Postgres foreign key violation (23503)
  if (err.code === '23503') {
    statusCode = 400;
    message = 'Referenced record does not exist or is still in use.';
  }

  // Postgres invalid UUID syntax (22P02)
  if (err.code === '22P02') {
    statusCode = 400;
    message = 'Invalid identifier format.';
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error(`[API Error ${statusCode}] ${req.method} ${req.originalUrl}:`, message);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

module.exports = errorHandler;
