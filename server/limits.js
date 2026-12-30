const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const MB = 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

const DEFAULTS = {
  readsPerMinute: 300,
  writesPerMinute: 30,
  // Shared by all visitors, so faking an IP address does not get around it.
  bytesPerDay: 100 * MB,
};

const isRead = (req) => req.method === "GET" || req.method === "HEAD";

const perVisitor = (limit, skip) =>
  rateLimit({
    windowMs: 60 * 1000,
    limit,
    skip,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    // On Render, requests arrive through Cloudflare, which sets this header.
    keyGenerator: (req) =>
      ipKeyGenerator((process.env.RENDER && req.get("CF-Connecting-IP")) || req.ip),
    message: { message: "Too many requests. Please wait a minute and try again." },
  });

function createLimits(options) {
  const { readsPerMinute, writesPerMinute, bytesPerDay } = { ...DEFAULTS, ...options };
  let resetAt = 0;
  let bytes = 0;

  return {
    requests: [
      perVisitor(readsPerMinute, (req) => !isRead(req)),
      perVisitor(writesPerMinute, isRead),
    ],
    // Runs after the body is parsed. Counts are in memory and reset on restart.
    dailyBytes(req, res, next) {
      if (Date.now() >= resetAt) {
        resetAt = Date.now() + DAY_MS;
        bytes = 0;
      }
      const size = Buffer.byteLength(req.body);
      if (bytes + size > bytesPerDay) {
        return res.status(429).json({ message: "Daily storage limit reached. Please try again tomorrow." });
      }
      bytes += size;
      next();
    },
  };
}

module.exports = { createLimits };
