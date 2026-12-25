import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useDashboard, useDeleteDashboard } from "../api.ts";
import { Bones, Empty } from "../components/Bits.tsx";
import { Icon } from "../components/Icon.tsx";
import { PieceView } from "../components/pieces/PieceView.tsx";
import { plural } from "../format.ts";

export default function DashboardPage() {
  const { id = "" } = useParams();
  const { data: dashboard, error } = useDashboard(id);
  const remove = useDeleteDashboard();
  const go = useNavigate();
  const [sure, setSure] = useState(false);

  if (error) return <main className="page"><title>{`${error.message} | Chess Hub`}</title><Empty title={error.message} action={<Link className="btn" to="/ask">Back to Ask</Link>} /></main>;
  if (!dashboard) return <main className="page"><Bones heights={[60, 320]} label="Building your dashboard" /></main>;
  return (
    <main className="page">
      <title>{`${dashboard.title} | Chess Hub`}</title>
      <Link to="/ask" className="back-link"><Icon name="back" /> Ask</Link>
      <header className="page-head">
        <div><h1>{dashboard.title}</h1><p>Rebuilt from your latest games each time you open it.</p></div>
        <div className="turn-foot">
          {sure && <button type="button" className="btn small bare" onClick={() => setSure(false)}>Keep it</button>}
          <button type="button" className="btn small" disabled={remove.isPending}
            onClick={() => (sure ? remove.mutate(dashboard.id, { onSuccess: () => void go("/ask", { replace: true }) }) : setSure(true))}>
            {sure ? "Yes, delete it" : "Delete"}
          </button>
        </div>
      </header>
      {remove.error && <p className="notice bad" role="alert">{remove.error.message}</p>}
      {dashboard.missing > 0 && <p className="notice">{plural(dashboard.missing, "piece")} can't be shown right now. The games behind {dashboard.missing === 1 ? "it" : "them"} may have gone, or there are none in this period yet.</p>}
      <div className="pieces">{dashboard.pieces.map((piece, index) => <PieceView key={index} piece={piece} />)}</div>
    </main>
  );
}
