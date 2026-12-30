const fs = require("fs/promises");
const path = require("path");
const { randomUUID } = require("crypto");

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UNTITLED = "Untitled JSON";
const MISSING_COLUMN = "42703";
const isBlobId = (value) => ID_PATTERN.test(value);

// Every method takes ids already checked with isBlobId.
// read -> { text, title } | null, update/remove -> true if the blob existed.
// An undefined title leaves the stored one as it is; "" means untitled.
// list -> [{ id, title, size, createdAt, updatedAt }] for the ids that exist.

function createFileStore(dir) {
  const fileFor = (id) => path.join(dir, `${id}.json`);
  const titleFileFor = (id) => path.join(dir, `${id}.title.txt`);

  // Write to a temp file first so a crash never leaves a half-written blob.
  const write = async (file, text) => {
    await fs.mkdir(dir, { recursive: true });
    const tmp = path.join(dir, `${randomUUID()}.tmp`);
    await fs.writeFile(tmp, text, "utf8");
    await fs.rename(tmp, file);
  };

  const ifExists = async (action) => {
    try {
      return await action();
    } catch (err) {
      if (err.code === "ENOENT") return null;
      throw err;
    }
  };

  const writeTitle = (id, title) => write(titleFileFor(id), title);
  const readTitle = async (id) =>
    (await ifExists(() => fs.readFile(titleFileFor(id), "utf8"))) || "";

  return {
    name: `file (${dir})`,
    async create(text, title) {
      const id = randomUUID();
      if (title) await writeTitle(id, title);
      await write(fileFor(id), text);
      return id;
    },
    async read(id) {
      const text = await ifExists(() => fs.readFile(fileFor(id), "utf8"));
      return text === null ? null : { text, title: await readTitle(id) };
    },
    async update(id, text, title) {
      if (!(await ifExists(() => fs.stat(fileFor(id))))) return false;
      if (title !== undefined) await writeTitle(id, title);
      await write(fileFor(id), text);
      return true;
    },
    async list(ids) {
      const items = ids.map(async (id) => {
        const stat = await ifExists(() => fs.stat(fileFor(id)));
        if (!stat) return null;
        const changed = stat.mtime.toISOString();
        return { id, title: await readTitle(id), size: stat.size, createdAt: changed, updatedAt: changed };
      });
      return (await Promise.all(items)).filter(Boolean);
    },
    async remove(id) {
      await ifExists(() => fs.unlink(titleFileFor(id)));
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
  const toTitle = (value) => (!value || value === UNTITLED ? "" : value);

  return {
    name: "supabase",
    async create(text, title) {
      const uid = randomUUID();
      await run(
        table().insert({
          uid,
          title: title || UNTITLED,
          description: "Created via Parlison",
          ...columns(text),
        })
      );
      return uid;
    },
    async read(id) {
      const row = await run(table().select("json_string, title").eq("uid", id).maybeSingle());
      return row ? { text: row.json_string, title: toTitle(row.title) } : null;
    },
    async update(id, text, title) {
      const change = columns(text);
      if (title !== undefined) change.title = title || UNTITLED;
      const rows = await run(table().update(change).eq("uid", id).select("uid"));
      return rows.length > 0;
    },
    async list(ids) {
      const select = (names) => table().select(names).in("uid", ids);
      const basic = "uid, title, size_bytes, created_at";
      let result = await select(`${basic}, updated_at`);
      // The updated_at column is optional, see supabase.sql.
      if (result.error?.code === MISSING_COLUMN) result = await select(basic);
      const rows = await run(result);
      return rows.map((row) => ({
        id: row.uid,
        title: toTitle(row.title),
        size: row.size_bytes || 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at || null,
      }));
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
