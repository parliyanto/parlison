import React, { useEffect, useRef, useState } from "react";
import ace from "ace-builds/src-noconflict/ace";
import "ace-builds/src-noconflict/mode-sql";
import "ace-builds/src-noconflict/theme-one_dark";
import { editorUrl, saveBlob } from "../api";
import { runBlobSql } from "../blobSql";
import { downloadText } from "../download";
import { knownBlobs, rememberBlob, savedQueries, storeQueries } from "../localData";
import SplitPane from "./SplitPane";

const MAX_ROWS_SHOWN = 500;
const EXAMPLE = `SELECT
  blobs.blob_id,
  COUNT(properties.key) AS property_count,
  data
FROM blobs
LEFT JOIN json_tree(data) AS properties
  ON properties.key IS NOT NULL
 AND typeof(properties.key) = 'text'
GROUP BY blobs.blob_id
ORDER BY property_count DESC, blobs.blob_id
LIMIT 10;`;

const SNIPPETS = [
  "json_extract(data, '$.key')",
  "json_each(data)",
  "json_tree(data)",
  "json_array_length(data, '$.items')",
  "json_type(data, '$.key')",
  "json_valid(data)",
];

const csvCell = (value) => {
  const text = value === null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const toCsv = ({ columns, values }) =>
  [columns, ...values].map((row) => row.map(csvCell).join(",")).join("\r\n");
const toObjects = ({ columns, values }) =>
  values.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));

export default function SqlEditor() {
  const codeRef = useRef(null);
  const code = useRef(null);
  const [queries, setQueries] = useState(savedQueries);
  const [blobCount, setBlobCount] = useState(() => knownBlobs().length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [exported, setExported] = useState(null);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setExported(null);
    try {
      const next = await runBlobSql(code.current.getValue());
      setResult(next);
      setBlobCount(next.blobCount);
    } catch (err) {
      setResult(null);
      setError(err.message);
    }
    setBusy(false);
  };
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    const editor = ace.edit(codeRef.current, {
      mode: "ace/mode/sql",
      theme: "ace/theme/one_dark",
      fontSize: 14,
      showPrintMargin: false,
      useWorker: false,
    });
    editor.setValue(EXAMPLE, -1);
    editor.commands.addCommand({
      name: "run",
      bindKey: { win: "Ctrl-Enter", mac: "Command-Enter" },
      exec: () => runRef.current(),
    });
    code.current = editor;
    return () => editor.destroy();
  }, []);

  const updateQueries = (next) => {
    setQueries(next);
    storeQueries(next);
  };
  const saveQuery = () => {
    const name = (window.prompt("Name this query:") || "").trim();
    if (!name) return;
    updateQueries([{ name, sql: code.current.getValue() }, ...queries.filter((q) => q.name !== name)]);
  };

  const exportBlob = async () => {
    setBusy(true);
    setError(null);
    try {
      const { id } = await saveBlob(null, JSON.stringify(toObjects(result), null, 2), "SQL result");
      rememberBlob(id);
      setBlobCount(knownBlobs().length);
      setExported(id);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const hasRows = result?.values.length > 0;

  return (
    <>
      <div className="action-bar">
        <button className="nav-btn active" onClick={run} disabled={busy}>{busy ? "Working..." : "Run query"}</button>
        <button className="nav-btn" onClick={saveQuery}>Save query</button>
        <button className="nav-btn" disabled={!hasRows || busy} onClick={() => downloadText(toCsv(result), "query.csv", "text/csv")}>Export CSV</button>
        <button className="nav-btn" disabled={!hasRows || busy} onClick={exportBlob}>Save result as JSON</button>
        <span className="status">{blobCount} JSON in this browser</span>
      </div>

      <SplitPane name="sql" initial={75}>
        <div className="sql-main">
          <div className="editor-card dark sql-code">
            <div className="header-dark">SQL</div>
            <div ref={codeRef} className="jsoneditor-panel" />
          </div>
          <div className="editor-card dark sql-results">
            <div className="header-dark">Results</div>
            <div className="sql-output" role="status">
              {error && <p className="error-text">{error}</p>}
              {exported && <p>Saved: <a href={editorUrl(exported)}>{editorUrl(exported)}</a></p>}
              {!error && !result && <p>Run a query to see results.</p>}
              {result && !hasRows && <p>No rows returned.</p>}
              {hasRows && (
                <>
                  <p>
                    {result.values.length} rows
                    {result.values.length > MAX_ROWS_SHOWN && `, showing the first ${MAX_ROWS_SHOWN}`}
                  </p>
                  <table>
                    <thead><tr>{result.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
                    <tbody>
                      {result.values.slice(0, MAX_ROWS_SHOWN).map((row, i) => (
                        <tr key={i}>
                          {row.map((v, j) => (
                            <td key={j}><div>{v === null ? <em>null</em> : String(v)}</div></td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        </div>

        <aside className="editor-card dark sql-side">
          <h2>Blobs table</h2>
          <p>
            <code>blob_id</code> is the id, <code>title</code> is the title and <code>data</code> is the JSON. The table holds every
            JSON you saved or opened in this browser. Queries run on a copy, so they never change
            your saved JSON.
          </p>
          {SNIPPETS.map((s) => (
            <button key={s} className="mode-btn" onClick={() => { code.current.insert(s); code.current.focus(); }}>{s}</button>
          ))}
          <h2>Saved queries</h2>
          {queries.length === 0 && <p>No saved queries yet.</p>}
          {queries.map((q) => (
            <div className="saved-query" key={q.name}>
              <button className="mode-btn" onClick={() => code.current.setValue(q.sql, -1)}>{q.name}</button>
              <button className="mode-btn" aria-label={`Delete ${q.name}`} onClick={() => updateQueries(queries.filter((x) => x !== q))}>×</button>
            </div>
          ))}
        </aside>
      </SplitPane>
    </>
  );
}
