const fs = require("fs/promises");
const path = require("path");
const { randomUUID } = require("crypto");

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isBlobId = (value) => ID_PATTERN.test(value);

// Every method takes ids already checked with isBlobId.
// read -> string | null, update/remove -> true if the blob existed.

function createFileStore(dir) {
  const fileFor = (id) => path.join(dir, `${id}.json`);

  // Write to a temp file first so a crash never leaves a half-written blob.
  const write = async (id, text) => {
    await fs.mkdir(dir, { recursive: true });
    const tmp = path.join(dir, `${randomUUID()}.tmp`);
    await fs.writeFile(tmp, text, "utf8");
    await fs.rename(tmp, fileFor(id));
  };

  const ifExists = async (action) => {
    try {
      return await action();
    } catch (err) {
      if (err.code === "ENOENT") return null;
      throw err;
    }
  };

  return {
    name: `file (${dir})`,
    async create(text) {
      const id = randomUUID();
      await write(id, text);
      return id;
    },
    read: (id) => ifExists(() => fs.readFile(fileFor(id), "utf8")),
    async update(id, text) {
      if (!(await ifExists(() => fs.stat(fileFor(id))))) return false;
      await write(id, text);
      return true;
    },
    async remove(id) {
      return (await ifExists(() => fs.unlink(fileFor(id)).then(() => true))) === true;
    },
  };
}

function createSupabaseStore(url, key) {
  const { createClient } = require("@supabase/supabase-js");
  const client = createClient(url, key, { auth: { persistSession: false } });
  const table = () => client.from("json_history");
  const run = async (query) => {
    const { data, error } = await query;
    if (error) throw new Error(`Supabase: ${error.message}`);
    return data;
  };
  const columns = (text) => ({
    json_string: text,
    size_bytes: Buffer.byteLength(text),
  });

  return {
    name: "supabase",
    async create(text) {
      const uid = randomUUID();
      await run(
        table().insert({
          uid,
          title: "Untitled JSON",
          description: "Created via Parlison",
          ...columns(text),
        })
      );
      return uid;
    },
    async read(id) {
      const row = await run(table().select("json_string").eq("uid", id).maybeSingle());
      return row ? row.json_string : null;
    },
    async update(id, text) {
      const rows = await run(table().update(columns(text)).eq("uid", id).select("uid"));
      return rows.length > 0;
    },
    async remove(id) {
      const rows = await run(table().delete().eq("uid", id).select("uid"));
      return rows.length > 0;
    },
  };
}

function createStoreFromEnv(env = process.env) {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = env;
  if (Boolean(url) !== Boolean(key)) {
    throw new Error("Set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither.");
  }
  if (url) return createSupabaseStore(url, key);
  if (env.VERCEL) {
    throw new Error("Files are not kept on Vercel. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  }
  return createFileStore(path.resolve(env.DATA_DIR || path.join(__dirname, "..", "data")));
}

module.exports = { isBlobId, createFileStore, createSupabaseStore, createStoreFromEnv };
