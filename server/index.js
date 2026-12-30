const path = require("path");
const { createApp } = require("./app");
const { createStoreFromEnv } = require("./store");

const store = createStoreFromEnv();
const port = Number(process.env.PORT) || 3001;

createApp(store, { buildDir: path.join(__dirname, "..", "build") }).listen(port, () => {
  console.log(`Server: http://localhost:${port}  |  storage: ${store.name}`);
});
