/**
 * Zod validation middleware for body, query, and params.
 * Strips unknown/unsafe fields and returns clean 400 error details.
 */
const validate = (schema, source = 'body') => (req, res, next) => {
  const parsed = schema.safeParse(req[source]);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return res.status(400).json({
      success: false,
      message: details[0]?.message || 'Validation failed',
      errors: details,
    });
  }
  req[source] = parsed.data;
  return next();
};

module.exports = { validate };
