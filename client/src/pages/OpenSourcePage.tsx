export function OpenSourcePage() {
  return (
    <main className="page">
      <header className="page-head"><div><h1>Open source</h1><p>Chess Hub is built on other people's free work.</p></div></header>
      <ul className="panel credits">
        <li><strong>Chess Hub</strong> itself is free software under the <a href="/engine/Copying.txt">GPL-3.0 licence</a>: anyone may use, change and share it on the same terms. It comes with no warranty. Its source is at{" "}
          <a href="https://github.com/MannanHanda/chess-hub">github.com/MannanHanda/chess-hub</a>.</li>
        <li>
          <strong>Stockfish 19</strong>, the chess engine, in the Stockfish.js build by Nathan Rugg. We use it unmodified under the{" "}
          <a href="/engine/Copying.txt">GPL-3.0 licence</a>. Its source is at{" "}
          <a href="https://github.com/nmrugg/stockfish.js">github.com/nmrugg/stockfish.js</a>.
        </li>
        <li><strong>chess.js</strong> (BSD-2-Clause) knows the rules, <strong>react-chessboard</strong> (MIT) draws the board, and <strong>three.js</strong> (MIT) draws the 3D scenes in the tour.</li>
        <li>Opening names come from the public-domain <a href="https://github.com/lichess-org/chess-openings">Lichess openings list</a>, and <strong>Recharts</strong> (MIT) draws the charts.</li>
        <li>Maps use data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, in the <a href="https://openmaptiles.org/">OpenMapTiles</a> format, sent by <a href="https://openfreemap.org/">OpenFreeMap</a> and drawn with <strong>MapLibre</strong> (BSD-3-Clause).</li>
        <li><strong>React</strong>, <strong>Vite</strong>, <strong>Express</strong>, <strong>Better Auth</strong> and <strong>better-sqlite3</strong> (all MIT).</li>
      </ul>
    </main>
  );
}
