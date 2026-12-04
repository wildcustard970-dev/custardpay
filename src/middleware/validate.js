function validate(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      return res.status(400).json({
        error: 'Request validation failed.',
        details: result.error.issues.map(({ path, message }) => ({
          path: path.join('.'),
          message,
        })),
      });
    }
    req.validated = req.validated || {};
    req.validated[target] = result.data;
    return next();
  };
}

module.exports = validate;
