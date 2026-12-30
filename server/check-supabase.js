// Creates, reads, updates and deletes one test blob to prove Supabase works.
const assert = require("node:assert/strict");
const { createSupabaseStore } = require("./store");

async function main() {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!url || !key) {
    throw new Error("Fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env, then save the file.");
  }
  const store = createSupabaseStore(url, key);
  const id = await store.create('{"test":1}', "Connection test");
  try {
    assert.deepEqual(await store.read(id), { text: '{"test":1}', title: "Connection test" });
    assert.equal(await store.update(id, '{"test":2}'), true);
    assert.deepEqual(await store.read(id), { text: '{"test":2}', title: "Connection test" });
    const [item] = await store.list([id]);
    assert.equal(item.title, "Connection test");
    if (!item.updatedAt) console.log("Note: run server/supabase.sql to record when a JSON was last changed.");
  } finally {
    assert.equal(await store.remove(id), true);
  }
  assert.equal(await store.read(id), null);
  console.log("OK: Supabase is connected. Create, read, update and delete all work.");
}

main().catch((err) => {
  console.error("FAILED:", err.message);
  process.exitCode = 1;
});
