import React, { useState } from "react";
import Modal from "./Modal";

export default function TitleDialog({ maxLength, onSave, onClose }) {
  const [title, setTitle] = useState("");
  return (
    <Modal title="Save JSON" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(title);
        }}
      >
        <label className="field">
          Title (optional)
          <input
            autoFocus
            maxLength={maxLength}
            placeholder="For example: Store products"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button type="submit" className="nav-btn active">Save</button>
          <button type="button" className="nav-btn" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
