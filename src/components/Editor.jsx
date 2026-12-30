import React, { useCallback, useEffect, useRef, useState } from "react";
import "jsoneditor/dist/jsoneditor.css";
import JSONEditor from "jsoneditor";
import "ace-builds/src-noconflict/theme-one_dark";
import "ace-builds/src-noconflict/mode-json";
import { MAX_TITLE, apiUrl, deleteBlob, editorUrl, loadBlob, saveBlob } from "../api";
import { downloadText } from "../download";
import { forgetBlob, rememberBlob } from "../localData";
import MakeRequest from "./MakeRequest";
import Modal from "./Modal";
import SplitPane from "./SplitPane";
import TitleDialog from "./TitleDialog";

const SAMPLE = JSON.stringify(
  {
    array: [1, 2, 3],
    boolean: true,
    null: null,
    number: 123,
    object: { a: "b", c: "d" },
    string: "Hello World",
  },
  null,
  2
);

// Number of top-level entries, or null when the text is not valid JSON.
const countNodes = (text) => {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" ? Object.keys(value).length : 1;
  } catch {
    return null;
  }
};
const isValid = (text) => countNodes(text) !== null;

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      window.prompt("Copy this link:", value);
    }
  };
  return (
    <label className="field">
      {label}
      <span className="copy-row">
        <input readOnly value={value} onFocus={(e) => e.target.select()} />
        <button className="nav-btn" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
      </span>
    </label>
  );
}

export default function Editor() {
  const codeRef = useRef(null);
  const treeRef = useRef(null);
  const code = useRef(null);
  const tree = useRef(null);
  const fileRef = useRef(null);

  const [blobId, setBlobId] = useState(null);
  const [title, setTitle] = useState("");
  const titleRef = useRef(title);
  titleRef.current = title;
  const [nodes, setNodes] = useState(0);
  const valid = nodes !== null;
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(true);
  const [treeMode, setTreeMode] = useState("tree");
  const [dialog, setDialog] = useState(null); // { type, title?, message? }
  const closeDialog = useCallback(() => setDialog(null), []);

  // The code editor's text is the document; the tree follows it.
  const syncTree = useCallback((text) => {
    const count = countNodes(text);
    if (count !== null) {
      tree.current.updateText(text);
      // updateText ignores a changed key order, so reload the tree in that case.
      if (JSON.stringify(tree.current.get()) !== JSON.stringify(JSON.parse(text))) {
        tree.current.setText(text);
      }
    }
    setNodes(count);
  }, []);
  // Opens a document: undo cannot go back past this point.
  const openText = useCallback((text) => {
    code.current.setText(text);
    syncTree(text);
  }, [syncTree]);

  useEffect(() => {
    const onCodeChange = (text) => {
      syncTree(text);
      setDirty(true);
    };
    code.current = new JSONEditor(codeRef.current, { mode: "code", onChangeText: onCodeChange });
    // The Sort and Transform buttons change the text through update() without
    // calling onChangeText, so report those changes here.
    const { update } = code.current;
    code.current.update = function (json) {
      update.call(this, json);
      onCodeChange(this.getText());
    };
    code.current.aceEditor.setTheme("ace/theme/one_dark");
    code.current.aceEditor.setOptions({ fontSize: 14 });

    tree.current = new JSONEditor(treeRef.current, {
      mode: "tree",
      onChangeText: (text) => {
        code.current.updateText(text);
        setNodes(countNodes(text));
        setDirty(true);
      },
    });

    let cancelled = false;
    const id = window.location.pathname.slice(1);
    (async () => {
      let text = SAMPLE;
      if (id) {
        try {
          const blob = await loadBlob(id);
          text = blob.text;
          rememberBlob(id);
          if (!cancelled) {
            setBlobId(id);
            setTitle(blob.title);
          }
        } catch (err) {
          if (cancelled) return;
          text = "{}";
          window.history.replaceState({}, "", "/");
          setDialog({
            type: "message",
            title: err.status === 404 ? "Blob not found" : "Could not load this blob",
            message:
              err.status === 404
                ? "This link is wrong or the blob was deleted."
                : `${err.message}. Please try opening the link again.`,
          });
        }
      }
      if (cancelled) return;
      openText(text);
      setBusy(false);
    })();

    return () => {
      cancelled = true;
      code.current.destroy();
      tree.current.destroy();
    };
  }, [openText, syncTree]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const replaceText = (text) => {
    code.current.updateText(text);
    syncTree(text);
    setDirty(true);
  };

  useEffect(() => {
    document.title = title.trim()
      ? `${title.trim()} | Parlison`
      : "Parlison: create, edit, format and share JSON";
  }, [title]);

  const save = () => {
    if (busy) return;
    const text = code.current.getText();
    if (!isValid(text)) {
      setDialog({ type: "message", title: "Invalid JSON", message: "Please fix it before saving." });
      return;
    }
    if (!blobId && !title.trim()) setDialog({ type: "title" });
    else store(text, title);
  };

  const store = async (text, name) => {
    setDialog(null);
    setTitle(name);
    setBusy(true);
    try {
      const saved = await saveBlob(blobId, text, name);
      const { id } = saved;
      setBlobId(id);
      rememberBlob(id);
      // Edits typed while the request was running are still unsaved.
      const sameTitle = titleRef.current === name;
      if (sameTitle) setTitle(saved.title);
      setDirty(!sameTitle || code.current.getText() !== text);
      window.history.replaceState({}, "", `/${id}`);
      setDialog({ type: "links", title: "Your JSON is saved" });
    } catch (err) {
      setDialog({ type: "message", title: "Could not save", message: err.message });
    }
    setBusy(false);
  };

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const detach = (text) => {
    setBlobId(null);
    setTitle("");
    window.history.replaceState({}, "", "/");
    openText(text);
    setDirty(false);
  };

  // Like JSONBlob: Clear starts an empty, unsaved document. The saved blob stays.
  const clear = () => {
    if (!dirty || window.confirm("Discard unsaved changes?")) detach("{}");
  };

  const remove = async () => {
    if (!window.confirm("Delete this saved JSON permanently? Its link will stop working.")) return;
    setBusy(true);
    try {
      await deleteBlob(blobId);
      forgetBlob(blobId);
      detach("{}");
    } catch (err) {
      setDialog({ type: "message", title: "Could not delete", message: err.message });
    }
    setBusy(false);
  };

  const changeTreeMode = (mode) => {
    tree.current.setMode(mode);
    setTreeMode(mode);
  };

  const download = () =>
    downloadText(code.current.getText(), `${blobId || "blob"}.json`, "application/json");

  const upload = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) replaceText(await file.text());
  };

  const status = busy ? "Working..." : dirty ? "Unsaved changes" : blobId ? "Saved" : "Not saved";

  return (
    <>
      <div className="action-bar">
        <button className={`nav-btn ${dirty ? "active" : ""}`} onClick={save} disabled={busy}>Save</button>
        <button className="nav-btn" onClick={clear} disabled={busy}>Clear</button>
        <button className="nav-btn" onClick={() => fileRef.current.click()} disabled={busy}>Upload</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={upload} />
        <button className="nav-btn" onClick={download} disabled={busy}>Download</button>
        <button className="nav-btn" onClick={() => setDialog({ type: "request" })} disabled={!valid || busy}>Make Request</button>
        {blobId && (
          <>
            <button className="nav-btn success" onClick={() => setDialog({ type: "links", title: "Share" })}>Share</button>
            <a className="nav-btn" href={apiUrl(blobId)} target="_blank" rel="noreferrer">Raw JSON</a>
            <button className="nav-btn warning" onClick={remove} disabled={busy}>Delete</button>
          </>
        )}
        <span className={`status ${valid ? "ok" : "error-text"}`} role="status">
          {valid ? "Valid JSON" : "Invalid JSON"}
        </span>
      </div>

      <div className="title-bar">
        <input
          className="text-input"
          aria-label="Title"
          placeholder="Untitled. Click to add a title"
          maxLength={MAX_TITLE}
          value={title}
          disabled={busy && !blobId}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
        />
      </div>

      <SplitPane name="editor">
        <div className="editor-card dark">
          <div className="header-dark panel-head">
            Code
            <span className="panel-info save-state" role="status">{status}</span>
          </div>
          <div ref={codeRef} className="jsoneditor-panel" />
        </div>
        <div className="editor-card dark">
          <div className="header-light panel-head">
            Tree
            <span>
              {valid && <span className="panel-info">{nodes} {nodes === 1 ? "node" : "nodes"}</span>}
              {["tree", "view"].map((m) => (
                <button
                  key={m}
                  className={`mode-btn ${treeMode === m ? "active" : ""}`}
                  onClick={() => changeTreeMode(m)}
                >
                  {m === "tree" ? "Edit" : "View only"}
                </button>
              ))}
            </span>
          </div>
          <div ref={treeRef} className="jsoneditor-panel" />
        </div>
      </SplitPane>

      {dialog?.type === "request" && (
        <MakeRequest body={code.current.getText()} onClose={closeDialog} />
      )}
      {dialog?.type === "title" && (
        <TitleDialog
          maxLength={MAX_TITLE}
          onSave={(name) => store(code.current.getText(), name)}
          onClose={closeDialog}
        />
      )}
      {dialog?.type === "message" && (
        <Modal title={dialog.title} onClose={closeDialog}><p>{dialog.message}</p></Modal>
      )}
      {dialog?.type === "links" && (
        <Modal title={dialog.title} onClose={closeDialog}>
          <CopyRow label="Editor link" value={editorUrl(blobId)} />
          <CopyRow label="API link (raw JSON)" value={apiUrl(blobId)} />
          <p>Anyone with either link can change or delete this JSON.</p>
        </Modal>
      )}
    </>
  );
}
