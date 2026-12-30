// Things remembered in this browser only.
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked; the app still works without it.
  }
};

const BLOBS = "parlison.blobs";
const QUERIES = "parlison.queries";

export const knownBlobs = () => read(BLOBS, []);
export const forgetBlob = (id) => write(BLOBS, knownBlobs().filter((b) => b !== id));
export const rememberBlob = (id) => write(BLOBS, [id, ...knownBlobs().filter((b) => b !== id)]);

export const savedQueries = () => read(QUERIES, []);
export const storeQueries = (queries) => write(QUERIES, queries);

export const savedSplit = (name, fallback) => {
  const value = read(`parlison.split.${name}`, fallback);
  return typeof value === "number" ? value : fallback;
};
export const storeSplit = (name, percent) => write(`parlison.split.${name}`, percent);
