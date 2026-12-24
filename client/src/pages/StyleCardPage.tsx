import { localDay, periodRange } from "@chess-hub/shared";
import { useState } from "react";
import { Link } from "react-router";
import { useAccounts, useStats } from "../api.ts";
import { Bones, Empty, Segments } from "../components/Bits.tsx";
import { Icon } from "../components/Icon.tsx";
import { StyleCard } from "../components/StyleCard.tsx";
import { isBusy } from "../components/SyncStatus.tsx";

const periods = [["all_time", "All time"], ["this_year", "This year"], ["last_90_days", "Last 90 days"]] as const;
type CardPeriod = (typeof periods)[number][0];

export default function StyleCardPage() {
  const [period, setPeriod] = useState<CardPeriod>("all_time");
  const today = localDay(Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
  const { data: stats, error, isPlaceholderData } = useStats(periodRange(period, today));
  const accounts = useAccounts();
  const label = period === "this_year" ? `This year, ${today.slice(0, 4)}` : periods.find(([id]) => id === period)![1];
  const choice = <Segments<CardPeriod> label="Time" value={period} onChange={setPeriod} options={periods} />;

  return (
    <main className="page">
      <header className="page-head"><div><Link className="link place-back" to="/stats"><Icon name="back" /> Your stats</Link><h1>Your style card</h1><p>How you play, as a picture to keep or share.</p></div></header>
      {accounts.data?.some(isBusy) && <p className="notice" role="status">Games are still arriving. The card will update when the import finishes.</p>}
      {error && <p className="notice bad" role="alert">{error.message}</p>}
      {!stats ? !error && <Bones heights={[480]} label="Making your card" />
        : stats.overall.games > 0 ? <StyleCard stats={stats} period={label} fileName="my-chess-style.png" stale={isPlaceholderData}>{choice}</StyleCard>
        : <>{choice}<Empty title="No games in this time">Pick a longer time, or play a few games first.</Empty></>}
    </main>
  );
}
