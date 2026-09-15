const logger =
require("../config/logger");

const errorHandler =
(error, req, res, next) => {

  logger.error({
    message: error.message,
    stack: error.stack,
    url: req.originalUrl,
    method: req.method
  });

  res.status(
    error.statusCode || 500
  ).json({
    success: false,

    message:
      error.message ||
      "Internal Server Error"
  });
};

module.exports =
errorHandler;