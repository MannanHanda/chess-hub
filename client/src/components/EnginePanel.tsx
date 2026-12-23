import { useState } from "react";
import { Link } from "react-router";
import { useEngine } from "../useEngine.ts";

export function EnginePanel({ fen }: { fen: string }) {
  const [on, setOn] = useState(false);
  const { info, failed, over } = useEngine(fen, on);
  return (
    <section className="engine" aria-label="Engine">
      <label className="switch engine-switch">
        <input type="checkbox" checked={on} onChange={(event) => setOn(event.target.checked)} /> Check with engine
      </label>
      {on && failed && <p className="notice bad">The engine couldn't start in this browser.</p>}
      {on && !failed && (
        over ? <p>The game is over here.</p>
        : info ? (
          <>
            <p className="engine-line"><strong>{info.score}</strong> <span>{info.line.join(" ")}</span></p>
            <p className="quiet">Plus is better for White, minus for Black. Depth {info.depth}. <Link to="/open-source">Stockfish</Link></p>
          </>
        ) : <p className="quiet" role="status">Thinking</p>
      )}
    </section>
  );
}
