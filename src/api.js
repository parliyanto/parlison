const API_PATH = "/api/jsonBlob";

export const apiUrl = (id) => `${window.location.origin}${API_PATH}/${id}`;
export const editorUrl = (id) => `${window.location.origin}/${id}`;

async function request(method, path, body) {
  const res = await fetch(path, {
    method,
    body,
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const { message } = await res.json().catch(() => ({}));
    const error = new Error(message || `HTTP ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res;
}

export const loadBlob = async (id) =>
  (await request("GET", `${API_PATH}/${encodeURIComponent(id)}`)).text();

// Creates a blob when there is no id yet, otherwise updates it. Returns the id.
export async function saveBlob(id, text) {
  if (id) {
    await request("PUT", `${API_PATH}/${id}`, text);
    return id;
  }
  const res = await request("POST", API_PATH, text);
  return res.headers.get("X-jsonblob");
}

export const deleteBlob = (id) => request("DELETE", `${API_PATH}/${id}`);
