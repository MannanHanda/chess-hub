import type { ReactNode } from "react";

/** A little chessboard, our logo and our empty-state picture. */
export function TileBoard({ size = 4 }: { size?: 2 | 4 }) {
  return (
    <span className="tile-board" aria-hidden="true">
      {Array.from({ length: size * size }, (_, square) => <i key={square} data-dark={(Math.floor(square / size) + square) % 2 === 1} />)}
    </span>
  );
}

/** Grey shapes where content is about to be, so the page doesn't jump when it arrives. */
export function Bones({ heights, label = "Loading" }: { heights: number[]; label?: string }) {
  return (
    <div role="status" style={{ display: "grid", gap: "var(--space-3)" }}>
      <span className="sr">{label}</span>
      {heights.map((height, index) => <span key={index} className="bone" style={{ height }} />)}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel empty">
      <TileBoard />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

interface SegmentsProps<Value extends string> {
  label: string;
  value: Value;
  options: readonly (readonly [value: Value, name: string])[];
  onChange(value: Value): void;
}

/** A row of choices where exactly one is on. */
export function Segments<Value extends string>({ label, value, options, onChange }: SegmentsProps<Value>) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(([option, name]) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>{name}</button>
      ))}
    </div>
  );
}
