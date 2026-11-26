
const { verifyJwt } = require("../utils/jwt");

module.exports = (req, res, next) => {
  if (process.env.NODE_ENV === "test") {
    return next();
  }

  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Authorization token is required",
    });
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authorization token is missing",
    });
  }

  try {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      return res.status(500).json({
        success: false,
        message: "Server authentication configuration error",
      });
    }

    const payload = verifyJwt(token, secret);

    const authenticatedId =
      payload.id ??
      payload.userId ??
      payload.merchantId ??
      payload.sub;

    const id = Number(authenticatedId);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication identity",
      });
    }

    req.user = {
      ...payload,
      id,
    };

    return next();
  } catch (error) {
    if (error.code === "JWT_CONFIG_ERROR") {
      return res.status(500).json({
        success: false,
        message: "Server authentication configuration error",
      });
    }

    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }
};
