import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAccounts, useChatInfo, useDashboards, useSaveDashboard } from "../api.ts";
import { ask, clearChat, useTurns, type Turn } from "../chatStore.ts";
import { Empty } from "../components/Bits.tsx";
import { Icon } from "../components/Icon.tsx";
import { PieceView } from "../components/pieces/PieceView.tsx";
import { formatAgo, plural } from "../format.ts";

export default function AskPage() {
  const turns = useTurns();
  const info = useChatInfo();
  const accounts = useAccounts();
  const queries = useQueryClient();
  const [text, setText] = useState("");
  const latest = useRef<HTMLElement>(null);
  const busy = turns.some((turn) => turn.status !== null);
  const off = info.data?.enabled === false;

  // Bring a new question to the top, so its answer has the whole screen to arrive in.
  const count = useRef(turns.length);
  useEffect(() => {
    if (turns.length > count.current) latest.current?.scrollIntoView({ block: "start" });
    count.current = turns.length;
  }, [turns.length]);

  const send = (question: string) => {
    const trimmed = question.trim();
    if (trimmed.length < 2 || busy || off) return;
    setText("");
    void ask(trimmed, () => void queries.invalidateQueries({ queryKey: ["chat"] }));
  };

  if (accounts.data?.length === 0) {
    return <main className="page"><Empty title="Nothing to ask about yet" action={<Link className="btn primary" to="/">Link an account</Link>}>Link Chess.com or Lichess, then ask anything about your games.</Empty></main>;
  }

  return (
    <main className="page ask" data-started={turns.length > 0}>
      <header className="page-head">
        <div><h1>{turns.length > 0 ? "Ask" : "What do you want to know?"}</h1>{turns.length === 0 && <p>Ask about your games in plain English. You'll get something to look at and click.</p>}</div>
        {turns.length > 0 && <button type="button" className="btn small bare" disabled={busy} onClick={clearChat}>Start again</button>}
      </header>

      {turns.map((turn, index) => <TurnView key={turn.id} turn={turn} ref={index === turns.length - 1 ? latest : undefined} />)}

      <div className="ask-bar">
        {off && <p className="notice">The chat needs an AI key. Add ANTHROPIC_API_KEY to .env and restart. Everything else works without it.</p>}
        <form onSubmit={(event) => { event.preventDefault(); send(text); }}>
          <label className="sr" htmlFor="question">Your question</label>
          <input id="question" value={text} onChange={(event) => setText(event.target.value)} maxLength={500} autoComplete="off" disabled={off}
            placeholder={turns.length > 0 ? "Ask a follow-up" : "How am I doing with the Caro-Kann?"} />
          <button type="submit" className="btn primary" disabled={busy || off || text.trim().length < 2}>{busy ? "Answering" : "Ask"}</button>
        </form>
        {turns.length === 0 && info.data && info.data.suggestions.length > 0 && (
          <div className="suggestions" role="group" aria-label="Questions from your own games">
            {info.data.suggestions.map((question) => <button key={question} type="button" className="btn" disabled={off} onClick={() => send(question)}>{question}</button>)}
          </div>
        )}
        <p className="quiet">Questions and the stats that answer them go to Claude, an AI made by Anthropic. Every number is worked out by Chess Hub.{info.data?.enabled && ` ${plural(info.data.remaining, "question")} left today.`}</p>
      </div>

      {turns.length === 0 && <Kept />}
    </main>
  );
}

function TurnView({ turn, ref }: { turn: Turn; ref?: React.Ref<HTMLElement> }) {
  const save = useSaveDashboard();
  const go = useNavigate();
  return (
    <section className="turn" ref={ref}>
      <h2>{turn.question}</h2>
      <div aria-live="polite">
        {turn.sentence && <p className="answer">{turn.sentence}</p>}
        {turn.status && <p className="thinking"><span className="thinking-tiles" aria-hidden="true"><i /><i /><i /><i /></span> {turn.status}</p>}
        {turn.error && <p className="notice bad" role="alert">{turn.error}</p>}
      </div>
      {turn.pieces.length > 0 && <div className="pieces">{turn.pieces.map((piece, index) => <PieceView key={index} piece={piece} />)}</div>}
      {turn.status === null && turn.pieces.length > 0 && (
        <div className="turn-foot">
          <button type="button" className="btn small" disabled={save.isPending}
            onClick={() => save.mutate({ title: turn.question.slice(0, 120), recipes: turn.pieces.map((piece) => piece.recipe) }, { onSuccess: ({ id }) => void go(`/dashboards/${id}`) })}>
            <Icon name="pin" /> Open as dashboard
          </button>
          {save.error && <span className="down" role="alert">{save.error.message}</span>}
        </div>
      )}
    </section>
  );
}

function Kept() {
  const { data } = useDashboards();
  if (!data?.length) return null;
  return (
    <section className="panel flush">
      <div className="panel-head"><h2>Your dashboards</h2></div>
      <ul className="kept">{data.map((row) => <li key={row.id}><Link to={`/dashboards/${row.id}`}><strong>{row.title}</strong><span className="quiet">{plural(row.pieces, "piece")}, kept {formatAgo(row.createdAt)}</span></Link></li>)}</ul>
    </section>
  );
}
