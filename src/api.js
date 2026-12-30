const API_PATH = "/api/jsonBlob";
const TITLE_HEADER = "X-jsonblob-title";
const LIST_LIMIT = 100;

export const MAX_TITLE = 100;
export const apiUrl = (id) => `${window.location.origin}${API_PATH}/${id}`;
export const editorUrl = (id) => `${window.location.origin}/${id}`;

async function request(method, path, body, headers) {
  const res = await fetch(path, {
    method,
    body,
    headers: { "Content-Type": "application/json", ...headers },
  });
  if (!res.ok) {
    const { message } = await res.json().catch(() => ({}));
    const error = new Error(message || `HTTP ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res;
}

const titleOf = (res) => decodeURIComponent(res.headers.get(TITLE_HEADER) || "");

export async function loadBlob(id) {
  const res = await request("GET", `${API_PATH}/${encodeURIComponent(id)}`);
  return { text: await res.text(), title: titleOf(res) };
}

// Creates a blob when there is no id yet, otherwise updates it.
// Returns the id and the title as the server stored it.
export async function saveBlob(id, text, title) {
  // Half of a cut emoji would make encodeURIComponent throw.
  const headers = { [TITLE_HEADER]: encodeURIComponent(title.replace(/\p{Surrogate}/gu, "")) };
  const res = id
    ? await request("PUT", `${API_PATH}/${id}`, text, headers)
    : await request("POST", API_PATH, text, headers);
  return { id: res.headers.get("X-jsonblob"), title: titleOf(res) };
}

export const deleteBlob = (id) => request("DELETE", `${API_PATH}/${id}`);

// Details without the JSON itself. Ids that no longer exist are left out.
export async function listBlobs(ids) {
  const found = [];
  for (let i = 0; i < ids.length; i += LIST_LIMIT) {
    const part = ids.slice(i, i + LIST_LIMIT).map(encodeURIComponent).join(",");
    found.push(...(await (await request("GET", `${API_PATH}?ids=${part}`)).json()));
  }
  return found;
}
