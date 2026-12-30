const { createProxyMiddleware } = require("http-proxy-middleware");

// "/api/..." goes to the API server; "/api" itself is the docs page.
module.exports = (app) =>
  app.use(
    createProxyMiddleware((path) => path.startsWith("/api/"), {
      target: "http://localhost:3001",
    })
  );
