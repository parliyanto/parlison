import { loadBlob } from "./api";
import { forgetBlob, knownBlobs } from "./localData";

const TIMEOUT_MS = 15000;
const PARALLEL_LOADS = 6;

async function loadKnownBlobs() {
  const queue = knownBlobs();
  const blobs = [];
  const worker = async () => {
    while (queue.length) {
      const id = queue.shift();
      try {
        blobs.push({ id, ...(await loadBlob(id)) });
      } catch (err) {
        if (err.status !== 404) throw err;
        forgetBlob(id); // deleted elsewhere
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_LOADS }, worker));
  return blobs;
}

// Runs SQL in SQLite inside a web worker, on a throwaway copy of the blobs.
// Resolves to { columns, values, blobCount } of the last statement with rows.
export async function runBlobSql(sql) {
  const blobs = await loadKnownBlobs();
  const worker = new Worker(`${process.env.PUBLIC_URL}/sqljs/worker.sql-wasm.js`);
  let timer;
  const failure = new Promise((_, reject) => {
    worker.onerror = (e) => reject(new Error(e.message || "The SQL engine could not start"));
    timer = setTimeout(() => reject(new Error("Query stopped: it ran too long")), TIMEOUT_MS);
  });
  let nextId = 0;
  const pending = new Map();
  worker.onmessage = ({ data }) => {
    const call = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) call.reject(new Error(data.error));
    else call.resolve(data.results);
  };
  const call = (message) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, ...message });
    });

  const work = async () => {
    await call({ action: "open" });
    await call({ action: "exec", sql: "CREATE TABLE blobs (blob_id TEXT PRIMARY KEY, title TEXT, data TEXT)" });
    for (const { id, title, text } of blobs) {
      await call({
        action: "exec",
        sql: "INSERT INTO blobs VALUES ($id, $title, $data)",
        params: { $id: id, $title: title, $data: text },
      });
    }
    const results = await call({ action: "exec", sql });
    const last = results[results.length - 1] || { columns: [], values: [] };
    return { ...last, blobCount: blobs.length };
  };

  try {
    return await Promise.race([work(), failure]);
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
