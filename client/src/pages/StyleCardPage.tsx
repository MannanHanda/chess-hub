import { localDay, periodRange, SMALL_SAMPLE } from "@chess-hub/shared";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAccounts, useStats } from "../api.ts";
import { Bones, Empty, Segments } from "../components/Bits.tsx";
import { Icon } from "../components/Icon.tsx";
import { isBusy } from "../components/SyncStatus.tsx";
import { sourceNames } from "../format.ts";
import { CARD, cardFacts, describeCard, drawCard } from "../styleCard.ts";

const periods = [["all_time", "All time"], ["this_year", "This year"], ["last_90_days", "Last 90 days"]] as const;
type CardPeriod = (typeof periods)[number][0];
const fileName = "my-chess-style.png";

export default function StyleCardPage() {
  const [period, setPeriod] = useState<CardPeriod>("all_time");
  const [named, setNamed] = useState(false); // off until the player turns it on: a picture can travel a long way
  const [problem, setProblem] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const today = localDay(Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
  const { data: stats, error, isPlaceholderData } = useStats(periodRange(period, today));
  const accounts = useAccounts();

  const facts = stats && stats.overall.games > 0 ? cardFacts(stats) : null;
  const label = period === "this_year" ? `This year, ${today.slice(0, 4)}` : periods.find(([id]) => id === period)![1];
  const names = accounts.data?.map((account) => `${account.username} on ${sourceNames[account.source]}`).join(", ") ?? "";
  const drawing = facts && JSON.stringify([facts, label, named ? names : null]);
  useEffect(() => {
    if (!drawing || !canvas.current) return;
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
    <main className="page">
      <header className="page-head"><div><Link className="link place-back" to="/stats"><Icon name="back" /> Your stats</Link><h1>Your style card</h1><p>How you play, as a picture to keep or share.</p></div></header>
      {accounts.data?.some(isBusy) && <p className="notice" role="status">Games are still arriving. The card will update when the import finishes.</p>}
      {(error ?? problem) && <p className="notice bad" role="alert">{error?.message ?? problem}</p>}
      <div className="style-card">
        <div className="style-card-picture" data-stale={isPlaceholderData}>
          {!stats && !error && <Bones heights={[480]} label="Making your card" />}
          {stats && !facts && <Empty title="No games in this time">Pick a longer time, or play a few games first.</Empty>}
          {facts && <canvas ref={canvas} {...CARD} role="img" aria-label={describeCard(facts, label)} />}
        </div>
        <section className="panel" aria-label="Card options">
          <h2>Options</h2>
          <Segments<CardPeriod> label="Time" value={period} onChange={setPeriod} options={periods} />
          <label className="switch"><input type="checkbox" checked={named} onChange={(event) => setNamed(event.target.checked)} /> Show my usernames</label>
          <p className="quiet">Off by default, so the card doesn't say who you are.</p>
          {facts && <p className="style-card-buttons">
            <button type="button" className="btn primary" disabled={isPlaceholderData} onClick={() => void download()}>Download picture</button>
            {canShare && <button type="button" className="btn" disabled={isPlaceholderData} onClick={() => void share()}>Share</button>}
          </p>}
          <p className="quiet">Made in your browser. We never receive the picture. The big words appear after {SMALL_SAMPLE} games, and name a speed or time of day only if it's at least half of your games.</p>
        </section>
      </div>
    </main>
  );
}
