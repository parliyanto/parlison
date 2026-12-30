import React, { useEffect, useState } from "react";
import { deleteBlob, editorUrl, listBlobs } from "../api";
import { forgetBlob, knownBlobs } from "../localData";

const formatSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};
const changedAt = (blob) => blob.updatedAt || blob.createdAt;
const formatDate = (iso) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function MyJson() {
  const [blobs, setBlobs] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ids = knownBlobs();
        const found = await listBlobs(ids);
        const existing = new Set(found.map((b) => b.id));
        ids.filter((id) => !existing.has(id)).forEach(forgetBlob); // deleted elsewhere
        found.sort((a, b) => new Date(changedAt(b)) - new Date(changedAt(a)));
        if (!cancelled) setBlobs(found);
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const drop = (id) => {
    forgetBlob(id);
    setBlobs((current) => current.filter((b) => b.id !== id));
  };

  const copy = async (id) => {
    try {
      await navigator.clipboard.writeText(editorUrl(id));
      setCopiedId(id);
    } catch {
      window.prompt("Copy this link:", editorUrl(id));
    }
  };

  const remove = async (blob) => {
    const name = blob.title || "Untitled";
    if (!window.confirm(`Delete "${name}" permanently? Its link will stop working for everyone.`)) return;
    setError(null);
    try {
      await deleteBlob(blob.id);
    } catch (err) {
      if (err.status !== 404) {
        setError(`Could not delete "${name}": ${err.message}`);
        return;
      }
    }
    drop(blob.id);
  };

  const term = search.trim().toLowerCase();
  const shown = (blobs || []).filter((b) => `${b.title} ${b.id}`.toLowerCase().includes(term));

  return (
    <main className="my-json">
      <h1>My JSON</h1>
      <p>
        Every JSON you saved or opened in this browser. The list stays on this device, so other
        browsers and visitors do not see it.
      </p>
      {error && <p className="error-text" role="alert">{error}</p>}
      {!blobs && !error && <p>Loading...</p>}
      {blobs?.length === 0 && <p>Nothing here yet. <a href="/">Create your first JSON</a>.</p>}
      {blobs?.length > 0 && (
        <>
          <input
            type="search"
            className="text-input"
            aria-label="Search"
            placeholder="Search by title or id"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {shown.length === 0 && <p>No JSON matches your search.</p>}
          <ul>
            {shown.map((blob) => (
              <li key={blob.id} className="editor-card dark">
                <a className="my-title" href={`/${blob.id}`}>{blob.title || "Untitled"}</a>
                <span className="my-info">
                  {formatSize(blob.size)} · {blob.updatedAt ? "Changed" : "Created"} {formatDate(changedAt(blob))}
                </span>
                <span className="my-actions">
                  <button className="nav-btn" onClick={() => copy(blob.id)}>
                    {copiedId === blob.id ? "Copied" : "Copy link"}
                  </button>
                  <button className="nav-btn" title="Keeps the JSON, only hides it here" onClick={() => drop(blob.id)}>
                    Remove from list
                  </button>
                  <button className="nav-btn warning" onClick={() => remove(blob)}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
