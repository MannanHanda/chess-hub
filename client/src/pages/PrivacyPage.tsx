import { Link } from "react-router";

export default function PrivacyPage() {
  return (
    <main className="page narrow">
      <header className="page-head"><div><h1>Privacy</h1><p>What Chess Hub keeps about you, in plain English. Last changed 25 December 2026.</p></div></header>
      <section className="panel stack">
        <h2>What we keep</h2>
        <ul className="bullets">
          <li><strong>Your name and email,</strong> from Google when you sign in. We never see your password, and we don't keep Google's access keys or your photo.</li>
          <li><strong>Your chess usernames and games.</strong> The games are already public on Chess.com and Lichess. They include your opponents' usernames.</li>
          <li><strong>Dashboards you save.</strong></li>
          <li><strong>Puzzles from your games,</strong> and how you did on them, so each can come back at the right time. Nobody else sees them.</li>
          <li><strong>Questions you ask the chat,</strong> for 90 days. The person who runs Chess Hub can read them, without your name beside them, to see what people want. So don't put anything private in one.</li>
          <li><strong>Which days you visited,</strong> for 180 days, to see whether people come back.</li>
          <li><strong>One cookie</strong> that keeps you signed in, and one for a few minutes while you sign in. There are no adverts and no tracking. Your browser also remembers your theme, whether move sounds are on, how far down a page you were, which best ratings it has celebrated, whether you have seen the tour, and when you last opened Home, so it can show what's new. None of these are sent anywhere else.</li>
        </ul>
      </section>
      <section className="panel stack">
        <h2>Who else is involved</h2>
        <ul className="bullets">
          <li><strong>Google</strong> signs you in, so it knows you use Chess Hub.</li>
          <li><strong>Microsoft Azure</strong> runs the server and stores the backups, so everything above is kept there.</li>
          <li><strong>Chess.com and Lichess</strong> are asked for the games of the usernames you type. They aren't told who you are.</li>
          <li><strong>Anthropic</strong> runs the AI in the chat. It gets your question, the stats that answer it, and any usernames in games it looks up. It doesn't get your name or email from us.</li>
          <li><strong>YouTube</strong> is sent a topic when you ask for a video, and sees you if you play one.</li>
          <li><strong>OpenFreeMap</strong> sends the map, so it sees your internet address when you open one.</li>
          <li><strong>Google Maps and Google Calendar</strong> only hear from you if you press one of their links. They open on Google's own site, with the place's details.</li>
        </ul>
        <p>We never sell or share your data with anyone else.</p>
      </section>
      <section className="panel stack">
        <h2>Your choices</h2>
        <p>On <Link className="link" to="/account">your account page</Link> you can download everything we hold, or delete it. Deleting works straight away. Daily backups are kept so a mistake or a fault doesn't lose everyone's games, and your data leaves the last of them within eight days.</p>
        <p>A suggestion about a place to play is sent without your name or email. It stays after you leave, because we can't tell it was yours.</p>
        <p>If something breaks, we keep a short note of what went wrong for 30 days. It doesn't say whose request it was.</p>
      </section>
    </main>
  );
}
