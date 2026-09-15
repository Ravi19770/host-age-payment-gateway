module.exports = (req, res, next) => {
  if (process.env.NODE_ENV === "test") return next();

  const token = req.headers.authorization;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized"
    });
  }

  next();
};