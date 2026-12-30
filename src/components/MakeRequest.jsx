import React, { useState } from "react";
import Modal from "./Modal";

const METHODS = ["POST", "PUT", "PATCH", "DELETE", "GET"];

export default function MakeRequest({ body, onClose }) {
  const [url, setUrl] = useState("");
  const [headers, setHeaders] = useState([
    { name: "Content-Type", value: "application/json" },
    { name: "Accept", value: "application/json" },
  ]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const editHeader = (index, change) =>
    setHeaders(headers.map((h, i) => (i === index ? { ...h, ...change } : h)));

  const send = async (method) => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(url, {
        method,
        headers: headers.filter((h) => h.name.trim()).map((h) => [h.name.trim(), h.value]),
        body: method === "GET" ? undefined : body,
      });
      setResult({
        status: `${res.status} ${res.statusText}`,
        headers: [...res.headers].map(([k, v]) => `${k}: ${v}`).join("\n"),
        body: await res.text(),
      });
    } catch (err) {
      setResult({ error: err.message });
    }
    setBusy(false);
  };

  return (
    <Modal title="Make a request using your JSON" onClose={onClose}>
      <label className="field">
        URL
        <input
          type="url"
          autoFocus
          value={url}
          placeholder="https://example.com/api"
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>

      <div className="field">Headers</div>
      {headers.map((h, i) => (
        <div className="header-row" key={i}>
          <input aria-label="Header name" value={h.name} onChange={(e) => editHeader(i, { name: e.target.value })} />
          <input aria-label="Header value" value={h.value} onChange={(e) => editHeader(i, { value: e.target.value })} />
          <button className="nav-btn" aria-label="Remove header" onClick={() => setHeaders(headers.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button className="nav-btn" onClick={() => setHeaders([...headers, { name: "", value: "" }])}>
        Add header
      </button>

      <div className="modal-actions">
        {METHODS.map((m) => (
          <button key={m} className="nav-btn info" disabled={!url || busy} onClick={() => send(m)}>{m}</button>
        ))}
      </div>

      {result?.error && (
        <p className="error-text">
          Request failed: {result.error}. The URL may be wrong, or that server does not allow
          cross-origin (CORS) requests from this page.
        </p>
      )}
      {result?.status && (
        <>
          <p>Status: <code>{result.status}</code></p>
          <pre>{result.headers}</pre>
          <pre>{result.body || "(empty body)"}</pre>
        </>
      )}
    </Modal>
  );
}
