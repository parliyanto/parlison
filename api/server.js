// Vercel function for /api/*. Pages and assets are served by Vercel itself.
const { createApp } = require("../server/app");
const { createStoreFromEnv } = require("../server/store");

module.exports = createApp(createStoreFromEnv());
