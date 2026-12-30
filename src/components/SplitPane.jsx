import React, { useRef, useState } from "react";
import { savedSplit, storeSplit } from "../localData";

const MIN = 20;
const MAX = 80;
const clamp = (percent) => Math.min(MAX, Math.max(MIN, percent));

// Two children side by side with a divider that can be dragged, moved with the
// arrow keys, or double-clicked to reset. The width is remembered per name.
export default function SplitPane({ name, initial = 50, className, children }) {
  const ref = useRef(null);
  const [percent, setPercent] = useState(() => clamp(savedSplit(name, initial)));
  const [dragging, setDragging] = useState(false);
  const [first, second] = React.Children.toArray(children);

  const change = (value) => {
    setPercent(clamp(value));
    storeSplit(name, clamp(value));
  };

  const onPointerMove = (e) => {
    if (!dragging) return;
    const box = ref.current.getBoundingClientRect();
    const style = getComputedStyle(ref.current);
    const left = parseFloat(style.paddingLeft);
    const width = box.width - left - parseFloat(style.paddingRight);
    change(((e.clientX - box.left - left) / width) * 100);
  };

  const onKeyDown = (e) => {
    const step = { ArrowLeft: -2, ArrowRight: 2 }[e.key];
    if (!step) return;
    e.preventDefault();
    change(percent + step);
  };

  return (
    <div ref={ref} className={`split ${className || ""}`} style={{ "--split": `${percent}%` }}>
      {first}
      <div
        className={`splitter ${dragging ? "dragging" : ""}`}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize columns"
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={Math.round(percent)}
        tabIndex={0}
        title="Drag to resize, double-click to reset"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }}
        onPointerMove={onPointerMove}
        onLostPointerCapture={() => setDragging(false)}
        onDoubleClick={() => change(initial)}
        onKeyDown={onKeyDown}
      />
      {second}
    </div>
  );
}
