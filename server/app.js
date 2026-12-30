const express = require("express");
const fs = require("fs");
const path = require("path");
const { createLimits } = require("./limits");
const { isBlobId } = require("./store");

const BODY_LIMIT = "1mb";
const TITLE_HEADER = "X-jsonblob-title";
const MAX_TITLE = 100;
const MAX_LIST = 100;

function createApp(store, { buildDir, limits: limitOptions } = {}) {
  const app = express();
  const limits = createLimits(limitOptions);
  app.disable("x-powered-by");
  app.set("trust proxy", true);

  const fail = (res, status, message) => res.status(status).json({ message });
  const wrap = (handler) => (req, res, next) => handler(req, res).catch(next);

  app.use("/api", (req, res, next) => {
    res.set({
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers":
        req.get("Access-Control-Request-Headers") || `Content-Type, Accept, X-jsonblob, ${TITLE_HEADER}`,
      "Access-Control-Expose-Headers": `Location, X-jsonblob, ${TITLE_HEADER}`,
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  app.get("/healthz", (req, res) => res.send("ok"));
  app.use("/api", ...limits.requests);
  app.use("/api", express.text({ type: () => true, limit: BODY_LIMIT }));

  // The text is stored as sent, so large numbers keep every digit.
  const requireJson = (req, res, next) => {
    try {
      JSON.parse(req.body);
      next();
    } catch {
      fail(res, 400, "Invalid JSON");
    }
  };

  // Titles travel percent-encoded, because headers only carry plain ASCII safely.
  const readTitle = (req, res, next) => {
    const value = req.get(TITLE_HEADER);
    if (value === undefined) return next();
    try {
      const clean = decodeURIComponent(value).replace(/[\s\p{Cc}]+/gu, " ").trim();
      req.blobTitle = [...clean].slice(0, MAX_TITLE).join("").trim();
      next();
    } catch {
      fail(res, 400, `${TITLE_HEADER} must be percent-encoded`);
    }
  };

  const sendBlob = (res, id, text, title, status = 200) => {
    if (title !== undefined) res.set(TITLE_HEADER, encodeURIComponent(title));
    res.status(status).set("X-jsonblob", id).type("application/json").send(text);
  };

  app.post("/api/jsonBlob", requireJson, readTitle, limits.dailyBytes, wrap(async (req, res) => {
    const id = await store.create(req.body, req.blobTitle);
    res.set("Location", `${req.protocol}://${req.get("host")}/api/jsonBlob/${id}`);
    sendBlob(res, id, req.body, req.blobTitle || "", 201);
  }));

  // Details of the given blobs. There is no way to list blobs without their ids.
  app.get("/api/jsonBlob", wrap(async (req, res) => {
    const ids = [...new Set(String(req.query.ids || "").toLowerCase().split(",").filter(isBlobId))];
    if (!ids.length) return fail(res, 400, "Give blob ids as ?ids=<id>,<id>");
    if (ids.length > MAX_LIST) return fail(res, 400, `At most ${MAX_LIST} ids at a time`);
    res.set("Cache-Control", "no-cache").json(await store.list(ids));
  }));

  // Custom URLs: the id comes from the X-jsonblob header, or else from the
  // first path part that looks like an id. /api/jsonBlob/<id> is the plain case.
  const findId = (req, res, next) => {
    const header = (req.get("X-jsonblob") || "").toLowerCase();
    const parts = req.path.toLowerCase().split("/");
    req.blobId = isBlobId(header) ? header : parts.find(isBlobId);
    if (!req.blobId) return fail(res, 404, "Blob does not exist");
    next();
  };
  const missing = (req, res) => fail(res, 404, `Blob with id ${req.blobId} does not exist`);

  app.route("/api/*")
    .get(findId, wrap(async (req, res) => {
      const blob = await store.read(req.blobId);
      if (!blob) return missing(req, res);
      res.set("Cache-Control", "no-cache");
      sendBlob(res, req.blobId, blob.text, blob.title);
    }))
    .put(requireJson, readTitle, findId, limits.dailyBytes, wrap(async (req, res) => {
      if (!(await store.update(req.blobId, req.body, req.blobTitle))) return missing(req, res);
      sendBlob(res, req.blobId, req.body, req.blobTitle);
    }))
    .delete(findId, wrap(async (req, res) => {
      if (!(await store.remove(req.blobId))) return missing(req, res);
      res.status(200).end();
    }))
    .all((req, res) => fail(res, 405, "Method not allowed"));

  // The web app: "/", "/api" (docs page) and "/<blobId>".
  if (buildDir && fs.existsSync(path.join(buildDir, "index.html"))) {
    app.use(express.static(buildDir));
    app.get("*", (req, res) => res.sendFile(path.join(buildDir, "index.html")));
  }

  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    fail(res, status, status >= 500 ? "Internal server error" : err.message);
  });

  return app;
}

module.exports = { createApp };
