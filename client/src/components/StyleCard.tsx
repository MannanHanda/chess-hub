import { SMALL_SAMPLE, type StatsReport } from "@chess-hub/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAccounts } from "../api.ts";
import { sourceNames } from "../format.ts";
import { CARD, cardFacts, describeCard, drawCard } from "../styleCard.ts";

interface Props { stats: StatsReport; period: string; fileName: string; stale?: boolean; children?: ReactNode }

/** The picture, and the buttons to keep or share it. */
export function StyleCard({ stats, period, fileName, stale = false, children }: Props) {
  const [named, setNamed] = useState(false); // off until the player turns it on: a picture can travel a long way
  const [problem, setProblem] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const accounts = useAccounts();
  const facts = cardFacts(stats);
  const names = accounts.data?.map((account) => `${account.username} on ${sourceNames[account.source]}`).join(", ") ?? "";
  const drawing = JSON.stringify([facts, period, named ? names : null]);
  useEffect(() => {
    if (!canvas.current) return;
    const [theFacts, thePeriod, theName] = JSON.parse(drawing);
    drawCard(canvas.current, theFacts, thePeriod, theName).then(() => setProblem(""), () => setProblem("This browser couldn't draw the card."));
  }, [drawing]);

  const picture = () => new Promise<File>((resolve, reject) => canvas.current!.toBlob((blob) =>
    (blob ? resolve(new File([blob], fileName, { type: "image/png" })) : reject(new Error("no picture"))), "image/png"));
  const download = async () => {
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(await picture()), download: fileName });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };
  const share = async () => {
    try { await navigator.share({ files: [await picture()] }); } catch (reason) { if ((reason as Error).name !== "AbortError") setProblem("Sharing didn't work. Download the picture instead."); }
  };
  const canShare = typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([], fileName, { type: "image/png" })] });

  return (
    <div className="style-card">
      <div className="style-card-picture" data-stale={stale}>
        <canvas ref={canvas} {...CARD} role="img" aria-label={describeCard(facts, period)} />
      </div>
      <section className="panel" aria-label="Card options">
        <h2>Options</h2>
        {children}
        <label className="switch"><input type="checkbox" checked={named} onChange={(event) => setNamed(event.target.checked)} /> Show my usernames</label>
        <p className="quiet">Off by default, so the card doesn't say who you are.</p>
        <p className="style-card-buttons">
          <button type="button" className="btn primary" disabled={stale} onClick={() => void download()}>Download picture</button>
          {canShare && <button type="button" className="btn" disabled={stale} onClick={() => void share()}>Share</button>}
        </p>
        {problem && <p className="notice bad" role="alert">{problem}</p>}
        <p className="quiet">Made in your browser. We never receive the picture. The big words appear after {SMALL_SAMPLE} games, and name a speed or time of day only if it's at least half of your games.</p>
      </section>
    </div>
  );
}
