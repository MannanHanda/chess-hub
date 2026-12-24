import { useOwnerReport } from "../api.ts";
import { Bones, Empty } from "../components/Bits.tsx";
import { formatAgo, plural } from "../format.ts";

export default function OwnerPage() {
  const report = useOwnerReport();
  if (report.error) return <main className="page"><Empty title="This page is for the owner" /></main>;
  if (!report.data) return <main className="page"><Bones heights={[40, 100, 240]} /></main>;
  const { people, withAccount, activeThisWeek, secondWeek, questions, errors, lastBackup, copiedAway } = report.data;
  const facts = [
    ["People", people, "signed in at least once"],
    ["Linked an account", withAccount, `of ${people}`],
    ["Here this week", activeThisWeek, "in the last seven days"],
    ["Came back in week two", secondWeek.cameBack, `of ${secondWeek.joined} who joined two weeks ago or more`],
  ] as const;
  return (
    <main className="page">
      <header className="page-head"><div><h1>How it's going</h1><p>Only you can see this page.</p></div></header>
      <dl className="piece-tiles panel">{facts.map(([label, value, detail]) => <div key={label}><dt>{label}</dt><dd>{value}</dd><dd className="quiet">{detail}</dd></div>)}</dl>
      <section className="panel stack">
        <h2>What people ask</h2>
        {questions.length === 0 ? <p className="quiet">No questions yet.</p> : (
          <ul className="log">{questions.map((row) => <li key={`${row.at}${row.question}`}><span>{row.question}</span><span className="quiet">{row.outcome}, {formatAgo(row.at)}</span></li>)}</ul>
        )}
      </section>
      <section className="panel stack">
        <h2>What broke</h2>
        {errors.length === 0 ? <p className="quiet">Nothing in the last 30 days.</p> : (
          <ul className="log">{errors.map((row) => <li key={row.place + row.message}><span><strong>{row.place}</strong> {row.message}</span><span className="quiet">{plural(row.times, "time")}, last {formatAgo(row.last)}</span></li>)}</ul>
        )}
        <p className="quiet">{lastBackup ? `Last backup ${formatAgo(lastBackup)}, ${copiedAway ? "with a copy away from this server" : "only on this server so far"}.` : "No automatic backups yet. Set BACKUP_FOLDER to switch them on."}</p>
      </section>
    </main>
  );
}
