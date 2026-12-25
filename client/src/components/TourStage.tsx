import { Chess, type Square } from "chess.js";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Script, Stage } from "../stage/stage.ts";
import type { PuzzleBoardProps } from "./PuzzleBoard.tsx";
import { TypeMove } from "./TypeMove.tsx";

/** "flat" means this browser gets the ordinary pictures. Otherwise the 3D scenes, or null while they are fetched. */
type Depth = { flat: true } | { flat: false; stage: Stage | null };
const DepthContext = createContext<Depth>({ flat: true });
export const useDepth = () => useContext(DepthContext);

/** 3D needs a graphics chip to be worth it, and people who asked for less motion shouldn't get a moving world. */
function canDrawDepth() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    const pen = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    pen?.getExtension("WEBGL_lose_context")?.loseContext();
    return pen !== null;
  } catch { return false; }
}

/** Decides between flat and 3D, and lends the 3D stage to the slides. The code for it is only fetched here. */
export function TourDepth({ script, children }: { script: Script; children: (depth: { ready: boolean; backdrop: ((id: string, step: number) => ReactNode) | undefined }) => ReactNode }) {
  const [flat, setFlat] = useState(() => !canDrawDepth());
  const [stage, setStage] = useState<Stage | null>(null);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (flat) return;
    let here = true;
    let made: Stage | null = null;
    const giveUp = () => { if (here) setFlat(true); };
    import("../stage/stage.ts").then(({ Stage }) => {
      if (!here) return;
      made = new Stage(host.current!, script, giveUp);
      setStage(made);
    }).catch(giveUp);
    return () => { here = false; made?.dispose(); setStage(null); };
  }, [flat, script]);
  const depth = useMemo<Depth>(() => (flat ? { flat } : { flat, stage }), [flat, stage]);
  const backdrop = flat ? undefined : (id: string, step: number) => <><div ref={host} className="story-depth" aria-hidden="true" /><Cue stage={stage} id={id} step={step} /></>;
  return <DepthContext value={depth}>{children({ ready: !flat && stage !== null, backdrop })}</DepthContext>;
}
/** Tells the stage which slide is up. */
function Cue({ stage, id, step }: { stage: Stage | null; id: string; step: number }) {
  useEffect(() => stage?.show(id, step), [stage, id, step]);
  return null;
}

/** The place on a slide where its 3D scene should sit. */
function useWindow() {
  const depth = useDepth();
  const stage = depth.flat ? null : depth.stage;
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    stage?.setWindow(place.current);
    return () => stage?.setWindow(null);
  }, [stage]);
  return { stage, place };
}

/** Room for a scene that is only there to be looked at. Without 3D there is nothing to leave room for. */
export function SceneWindow({ shape }: { shape: "wide" }) {
  const { place } = useWindow();
  return useDepth().flat ? null : <div ref={place} className="stage-window" data-shape={shape} aria-hidden="true" />;
}

/** The famous game, playing itself. Drag it with the mouse to look round it. */
export function GameWindow({ label }: { label: string }) {
  const { stage, place } = useWindow();
  const last = useRef<{ x: number; y: number } | null>(null);
  const move = ({ clientX: x, clientY: y }: PointerEvent) => {
    if (!last.current) return;
    stage?.view("hello").drag((x - last.current.x) * 0.008, (y - last.current.y) * 0.005);
    last.current = { x, y };
  };
  const release = () => { last.current = null; stage?.view("hello").release(); };
  return (
    <div
      ref={place} className="stage-window" data-drag role="img" aria-label={label}
      onPointerDown={(event) => { if (event.pointerType !== "mouse") return; event.currentTarget.setPointerCapture(event.pointerId); last.current = { x: event.clientX, y: event.clientY }; }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release}
    />
  );
}

/** How far the pointer must go before a press becomes a drag, as on the flat boards. */
const DRAG_FROM = 6;

/** The same puzzle as PuzzleBoard, told the same things, on the 3D board. Press or drag a piece, or type the move. */
export function PuzzleWindow({ puzzle, review, verdict, found, onTry, onAgain }: Omit<PuzzleBoardProps, "fresh" | "hinted"> & { found: boolean }) {
  const { stage, place } = useWindow();
  const [chosen, setChosen] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const press = useRef<{ square: string; x: number; y: number; again: boolean; dragging: boolean } | null>(null);
  const chess = useMemo(() => new Chess(puzzle.fen), [puzzle]);
  const targets = useMemo(() => (chosen ? chess.moves({ square: chosen as Square, verbose: true }) : []), [chess, chosen]);
  const slip = !review && verdict && verdict.kind !== "right" ? verdict.move : null;
  const fen = review ? review.fen : slip ? slip.after : puzzle.fen;
  const mated = review?.san.endsWith("#") ?? false;

  useEffect(() => stage?.view("again").show(fen), [stage, fen]);
  useEffect(() => { if (mated) stage?.view("again").finish(found); }, [stage, mated, found]);
  useEffect(() => { if (slip) stage?.view("again").tremble(); }, [stage, slip]);
  useEffect(() => {
    stage?.view("again").board.mark({
      chosen: review ? null : chosen,
      targets: review ? [] : targets.map(({ to, captured }) => ({ square: to, takes: captured !== undefined })),
      moved: review ? review.lastMove : slip ? undefined : puzzle.lastMove,
      verdict: verdict && { square: verdict.move.to, kind: verdict.kind },
    });
  }, [stage, puzzle, review, chosen, targets, slip, verdict]);
  // A chosen piece stands a little higher until it moves or is let go.
  useEffect(() => {
    if (!stage || !chosen) return;
    const { board } = stage.view("again");
    const man = board.manOn(chosen);
    board.carry(chosen, null, 0.45);
    return () => { if (board.manOn(chosen) === man) board.carry(chosen, null, 0); };
  }, [stage, chosen]);

  const isMine = (square: string) => chess.get(square as Square)?.color === puzzle.colour[0];
  const sight = ({ clientX, clientY }: PointerEvent) => stage?.view("again").aim((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2);
  /** While a piece is chosen, its targets win over whatever of ours stands in front of them. */
  const squareAt = (event: PointerEvent) => {
    const line = sight(event);
    if (!stage || !line) return null;
    const { board } = stage.view("again");
    const onBoard = board.under(line, () => false);
    if (onBoard && targets.some(({ to }) => to === onBoard)) return onBoard;
    return board.under(line, (letter) => (letter === letter.toUpperCase()) === (puzzle.colour === "white")) ?? onBoard;
  };
  const attempt = (from: string, to: string) => {
    const legal = chess.moves({ square: from as Square, verbose: true }).find((move) => move.to === to);
    if (!legal) return false;
    setChosen(null);
    onTry(legal);
    return true;
  };

  const down = (event: PointerEvent) => {
    if (review || event.button !== 0 || !event.isPrimary) return;
    if (verdict) { onAgain(); return; }
    const square = squareAt(event);
    if (!square) { setChosen(null); return; }
    event.currentTarget.setPointerCapture(event.pointerId);
    press.current = { square, x: event.clientX, y: event.clientY, again: square === chosen, dragging: false };
    if (isMine(square)) setChosen(square);
  };
  const move = (event: PointerEvent) => {
    const held = press.current;
    if (!held) { if (event.pointerType === "mouse" && !review) { const square = squareAt(event); setOver(square !== null && (isMine(square) || targets.some(({ to }) => to === square))); } return; }
    if (!isMine(held.square) || !stage) return;
    if (!held.dragging && Math.hypot(event.clientX - held.x, event.clientY - held.y) < DRAG_FROM) return;
    held.dragging = true;
    const { board } = stage.view("again");
    const line = sight(event);
    const spot = line && board.spotUnder(line, 0.6);
    if (spot) board.carry(held.square, spot, 0.6);
  };
  const up = (event: PointerEvent) => {
    const held = press.current;
    press.current = null;
    if (!held || !stage) return;
    if (held.dragging) {
      const line = sight(event);
      const to = line && stage.view("again").board.under(line, () => false);
      if (!to || !attempt(held.square, to)) stage.view("again").board.carry(held.square, null, 0.45);
      return;
    }
    if (isMine(held.square)) { if (held.again) setChosen(null); return; }
    if (!chosen || !attempt(chosen, held.square)) setChosen(null);
  };
  return (
    <>
      <div
        ref={place} className="stage-window" data-live={!review} data-over={over && !review} role="img" aria-label="The puzzle, on a board"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; setChosen(null); }}
      />
      {/* For the keyboard and screen readers. It comes into view when it is reached with Tab. */}
      {!review && <div className="type-instead"><TypeMove fen={puzzle.fen} onTry={onTry} /></div>}
    </>
  );
}
