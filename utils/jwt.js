
const crypto = require("crypto");

const ALG_MAP = {
  HS256: "sha256",
  HS384: "sha384",
  HS512: "sha512",
};

const base64UrlEncode = (input) => {
  const buffer = Buffer.isBuffer(input)
    ? input
    : Buffer.from(String(input), "utf8");

  return buffer
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
};

const base64UrlDecode = (segment) => {
  if (
    typeof segment !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(segment)
  ) {
    throw new Error("Malformed token segment");
  }

  const padding = (4 - (segment.length % 4)) % 4;

  return Buffer.from(
    segment.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat(padding),
    "base64"
  );
};

const signJwt = (payload, secret, options = {}) => {
  if (!secret || typeof secret !== "string") {
    throw new Error("JWT secret is required");
  }

  const algorithm = options.algorithm || "HS256";
  const hashAlgorithm = ALG_MAP[algorithm];

  if (!hashAlgorithm) {
    throw new Error("Unsupported JWT algorithm");
  }

  const now = Math.floor(Date.now() / 1000);

  const claims = {
    ...payload,
    iat: now,
  };

  if (options.expiresInSeconds !== undefined) {
    const seconds = Number(options.expiresInSeconds);

    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new Error("Invalid JWT expiration");
    }

    claims.exp = now + seconds;
  }

  const header = base64UrlEncode(
    JSON.stringify({ alg: algorithm, typ: "JWT" })
  );

  const body = base64UrlEncode(JSON.stringify(claims));

  const signingInput = `${header}.${body}`;

  const signature = base64UrlEncode(
    crypto
      .createHmac(hashAlgorithm, secret)
      .update(signingInput)
      .digest()
  );

  return `${signingInput}.${signature}`;
};

const verifyJwt = (token, secret) => {
  if (!secret || typeof secret !== "string") {
    const error = new Error("JWT_SECRET is not configured");
    error.code = "JWT_CONFIG_ERROR";
    throw error;
  }

  if (typeof token !== "string") {
    const error = new Error("Invalid token");
    error.code = "JWT_INVALID";
    throw error;
  }

  const parts = token.split(".");

  if (parts.length !== 3) {
    const error = new Error("Malformed JWT");
    error.code = "JWT_INVALID";
    throw error;
  }

  const [headerSegment, payloadSegment, signatureSegment] = parts;

  let header;
  let payload;

  try {
    header = JSON.parse(
      base64UrlDecode(headerSegment).toString("utf8")
    );

    payload = JSON.parse(
      base64UrlDecode(payloadSegment).toString("utf8")
    );
  } catch {
    const error = new Error("Invalid JWT encoding");
    error.code = "JWT_INVALID";
    throw error;
  }

  const hashAlgorithm = ALG_MAP[header?.alg];

  if (!hashAlgorithm || header.typ !== "JWT") {
    const error = new Error("Unsupported JWT algorithm");
    error.code = "JWT_INVALID";
    throw error;
  }

  const signingInput = `${headerSegment}.${payloadSegment}`;

  const expectedSignature = base64UrlEncode(
    crypto
      .createHmac(hashAlgorithm, secret)
      .update(signingInput)
      .digest()
  );

  const actualBuffer = Buffer.from(signatureSegment, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");

  if (
    actualBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    const error = new Error("Invalid JWT signature");
    error.code = "JWT_INVALID";
    throw error;
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload)
  ) {
    const error = new Error("Invalid JWT payload");
    error.code = "JWT_INVALID";
    throw error;
  }

  const now = Math.floor(Date.now() / 1000);

  if (
    payload.nbf !== undefined &&
    (typeof payload.nbf !== "number" || now < payload.nbf)
  ) {
    const error = new Error("Token is not yet valid");
    error.code = "JWT_NOT_ACTIVE";
    throw error;
  }

  if (
    payload.exp !== undefined &&
    (typeof payload.exp !== "number" || now >= payload.exp)
  ) {
    const error = new Error("Token has expired");
    error.code = "JWT_EXPIRED";
    throw error;
  }

  return payload;
};

module.exports = {
  signJwt,
  verifyJwt,
};
