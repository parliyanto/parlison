const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { createApp } = require("./app");
const { createFileStore } = require("./store");

const MISSING = "00000000-0000-4000-8000-000000000000";
let dir, server, base;

test.before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "parlison-"));
  server = createApp(createFileStore(dir), { limits: { writesPerMinute: 1000 } }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}`;
});
test.after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(dir, { recursive: true, force: true });
});

const send = (method, url, body, headers = {}) =>
  fetch(url.startsWith("http") ? url : base + url, {
    method,
    body,
    headers: { "Content-Type": "application/json", ...headers },
  });

test("create, read, update, delete", async () => {
  const created = await send("POST", "/api/jsonBlob", '{"a":1}');
  assert.equal(created.status, 201);
  assert.equal(await created.text(), '{"a":1}');
  const url = created.headers.get("location");
  assert.ok(url.startsWith(`${base}/api/jsonBlob/`));

  const read = await fetch(url);
  assert.equal(read.status, 200);
  assert.match(read.headers.get("content-type"), /application\/json/);
  assert.equal(await read.text(), '{"a":1}');

  assert.equal((await send("PUT", url, "[2]")).status, 200);
  assert.deepEqual(await (await fetch(url)).json(), [2]);

  assert.equal((await send("DELETE", url)).status, 200);
  assert.equal((await fetch(url)).status, 404);
  assert.equal((await send("PUT", url, "{}")).status, 404);
  assert.equal((await send("DELETE", url)).status, 404);
});

test("custom URLs: id in path or X-jsonblob header", async () => {
  const id = (await send("POST", "/api/jsonBlob", '{"n":1}')).headers.get("x-jsonblob");
  assert.deepEqual(await (await fetch(`${base}/api/company/${id}/staff`)).json(), { n: 1 });
  const viaHeader = await send("GET", "/api/company/staff", undefined, { "X-jsonblob": id });
  assert.deepEqual(await viaHeader.json(), { n: 1 });
  assert.equal((await fetch(`${base}/api/company/staff`)).status, 404);
});

test("titles are kept, changed and listed", async () => {
  const titled = (title) => ({ "X-jsonblob-title": encodeURIComponent(title) });
  const created = await send("POST", "/api/jsonBlob", "{}", titled("  Produk\n toko 😀 "));
  const id = created.headers.get("x-jsonblob");
  const url = `/api/jsonBlob/${id}`;
  const title = async () => decodeURIComponent((await fetch(base + url)).headers.get("x-jsonblob-title"));
  assert.equal(await title(), "Produk toko 😀");
  await send("PUT", url, "[1]");
  assert.equal(await title(), "Produk toko 😀");
  await send("PUT", url, "[1]", titled("é".repeat(150)));
  assert.equal(await title(), "é".repeat(100));

  const other = (await send("POST", "/api/jsonBlob", "{}")).headers.get("x-jsonblob");
  const list = await (await fetch(`${base}/api/jsonBlob?ids=${id},${MISSING},${other},x`)).json();
  assert.deepEqual(list.map((b) => [b.id, b.title, b.size]), [[id, "é".repeat(100), 3], [other, "", 2]]);
  await send("PUT", url, "[1]", titled(""));
  assert.equal(await title(), "");

  assert.equal((await send("POST", "/api/jsonBlob", "{}", { "X-jsonblob-title": "%E0%A4%A" })).status, 400);
  assert.equal((await fetch(`${base}/api/jsonBlob`)).status, 400);
  const many = Array.from({ length: 101 }, (_, i) => MISSING.slice(0, -3) + String(i).padStart(3, "0"));
  assert.equal((await fetch(`${base}/api/jsonBlob?ids=${many}`)).status, 400);
});

test("rejects bad input", async () => {
  assert.equal((await send("POST", "/api/jsonBlob", "{bad")).status, 400);
  assert.equal((await send("POST", "/api/jsonBlob")).status, 400);
  assert.equal((await fetch(`${base}/api/jsonBlob/${MISSING}`)).status, 404);
  assert.equal((await fetch(`${base}/api/jsonBlob/..%2F..%2Fpackage`)).status, 404);
  assert.equal((await send("POST", "/api/jsonBlob", `"${"x".repeat(6e6)}"`)).status, 413);
});

test("keeps falsy values, unicode and big numbers intact", async () => {
  for (const text of ["null", "0", '""', '{"id":12345678901234567890,"s":"é😀"}']) {
    const { headers } = await send("POST", "/api/jsonBlob", text);
    assert.equal(await (await fetch(headers.get("location"))).text(), text);
  }
});

test("limits writes per visitor and bytes per day", async () => {
  const start = async (limits) => {
    const s = createApp(createFileStore(dir), { limits }).listen(0);
    await new Promise((resolve) => s.once("listening", resolve));
    const post = async (body) =>
      (await send("POST", `http://localhost:${s.address().port}/api/jsonBlob`, body)).status;
    return { post, stop: () => (s.closeAllConnections(), s.close()) };
  };
  const perMinute = await start({ writesPerMinute: 2 });
  assert.deepEqual([await perMinute.post("1"), await perMinute.post("1"), await perMinute.post("1")], [201, 201, 429]);
  perMinute.stop();
  const perDay = await start({ bytesPerDay: 5 });
  assert.deepEqual([await perDay.post("1234"), await perDay.post("12"), await perDay.post("1")], [201, 429, 201]);
  perDay.stop();
});

test("allows cross-origin requests", async () => {
  const res = await send("OPTIONS", "/api/jsonBlob");
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
});
