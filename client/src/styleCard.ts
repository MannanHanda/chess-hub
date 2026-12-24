import { SMALL_SAMPLE, styleTitle, type OpeningRow, type StatsReport } from "@chess-hub/shared";
import { percent } from "./components/Score.tsx";
import { plural, timeClassNames } from "./format.ts";

export const CARD = { width: 1080, height: 1350 }; // 4 by 5, which phones and social apps show without cropping
const font = '"Schibsted Grotesk Variable", system-ui, sans-serif';
// The card keeps its own colours, so it looks the same whichever theme it was made in.
const colour = { page: "#13142a", panel: "#1f2042", ink: "#efeefb", soft: "#a9a9d0", accent: "#a5a2fa", square: "#1a1b38", wins: ["#c98500", "#8583ee", "#d9608f", "#63648f"] }; // checked for colour blindness, in this order
const small = (games: number) => (games < SMALL_SAMPLE ? ", small sample" : "");

/** Every fact on the card, as words. The picture and its description for screen readers both use these. */
export function cardFacts(stats: StatsReport) {
  const { style, overall } = stats;
  const opening = (row: (OpeningRow & { of: number }) | null) => row && {
    name: row.name, detail: `${percent(row.score)} score over ${plural(row.games, "game")}${small(row.games)}`,
  };
  const { wins } = style;
  return {
    title: styleTitle(style),
    score: percent(overall.score ?? 0), games: `score over ${plural(overall.games, "game")}${small(overall.games)}`,
    white: opening(style.white), black: opening(style.black),
    wins: wins.games === 0 ? [] : ([["Resignation", wins.resignation], ["Checkmate", wins.checkmate], ["On time", wins.time], ["Other", wins.other]] as const)
      .map(([name, count], index) => ({ name, share: count / wins.games, paint: colour.wins[index]! })).filter(({ share }) => share > 0),
    winsNote: `How ${plural(wins.games, "win")} came${small(wins.games)}`,
    habits: [
      style.speed && `${percent(style.speed.share)} ${timeClassNames[style.speed.timeClass].toLowerCase()}, of ${plural(style.games, "game")}`,
      style.part && `${percent(style.part.share)} ${style.part.part === "midnight to 6am" ? "between midnight and 6am" : `in the ${style.part.part}`}, of ${plural(style.part.of, "live game")}`,
    ].filter((line) => line !== null),
  };
}
export type CardFacts = ReturnType<typeof cardFacts>;

export const describeCard = (facts: CardFacts, period: string) => [
  facts.title, period, `${facts.score} ${facts.games}`,
  facts.white && `Favourite with White: ${facts.white.name}, ${facts.white.detail}`, facts.black && `Favourite with Black: ${facts.black.name}, ${facts.black.detail}`,
  facts.wins.length > 0 && `${facts.winsNote}: ${facts.wins.map(({ name, share }) => `${name} ${percent(share)}`).join(", ")}`, ...facts.habits,
].filter(Boolean).join(". ");

/** Draws the card. It happens in the browser, so the picture never reaches our server. */
export async function drawCard(canvas: HTMLCanvasElement, facts: CardFacts, period: string, name: string | null): Promise<void> {
  await Promise.all([document.fonts.load(`400 30px ${font}`), document.fonts.load(`700 30px ${font}`)]);
  const pen = canvas.getContext("2d")!;
  const { width, height } = CARD;
  const edge = 72, inside = width - edge * 2;
  const write = (text: string, x: number, y: number, size: number, paint: string, weight = 400, room = width - edge - x) => {
    // Long opening names shrink to fit instead of running off the card.
    for (let fit = size; ; fit -= 2) {
      pen.font = `${weight} ${fit}px ${font}`;
      if (pen.measureText(text).width <= room || fit <= 16) break;
    }
    pen.fillStyle = paint;
    pen.fillText(text, x, y, room);
  };
  const box = (x: number, y: number, w: number, h: number, paint: string, round = 28) => { pen.fillStyle = paint; pen.beginPath(); pen.roundRect(x, y, w, h, round); pen.fill(); };

  pen.fillStyle = colour.page;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = colour.square; // a corner of a chessboard, fading into the page
  for (let row = 0; row < 4; row++) for (let column = 0; column < 4 - row; column++) if ((row + column) % 2 === 0) pen.fillRect(width - (column + 1) * 130, row * 130, 130, 130);

  for (const [x, y, paint] of [[0, 0, "#cbc7e8"], [1, 0, "#6a66b4"], [0, 1, "#6a66b4"], [1, 1, "#cbc7e8"]] as const) { pen.fillStyle = paint; pen.fillRect(edge + x * 24, 72 + y * 24, 24, 24); }
  write("Chess Hub", edge + 66, 109, 34, colour.ink, 700);
  if (name) write(name, edge, 200, 36, colour.accent, 600);

  // The title takes one line or two.
  pen.font = `750 100px ${font}`;
  const lines: string[] = [];
  for (const word of facts.title.split(" ")) {
    const longer = `${lines.at(-1) ?? ""} ${word}`.trim();
    if (lines.length > 0 && pen.measureText(longer).width <= inside) lines[lines.length - 1] = longer; else lines.push(word);
  }
  const top = lines.length === 1 ? 356 : 310;
  lines.slice(0, 2).forEach((line, index) => write(line, edge, top + index * 106, 100, colour.ink, 750));
  write(period, edge, lines.length === 1 ? 430 : 484, 32, colour.soft);

  write(facts.score, edge, 604, 92, colour.accent, 750);
  pen.font = `750 92px ${font}`;
  write(facts.games, edge + pen.measureText(facts.score).width + 24, 600, 34, colour.soft);

  const half = (inside - 24) / 2;
  ([["Favourite with White", facts.white], ["Favourite with Black", facts.black]] as const).forEach(([label, opening], index) => {
    const x = edge + index * (half + 24);
    box(x, 656, half, 190, colour.panel);
    write(label, x + 32, 710, 26, colour.soft, 400, half - 64);
    write(opening?.name ?? "Not enough named games", x + 32, 764, 38, colour.ink, 700, half - 64);
    if (opening) write(opening.detail, x + 32, 812, 26, colour.soft, 400, half - 64);
  });

  box(edge, 870, inside, 200, colour.panel);
  write(facts.winsNote, edge + 32, 924, 26, colour.soft);
  let along = edge + 32;
  const track = inside - 64;
  pen.save();
  pen.beginPath(); pen.roundRect(along, 950, track, 30, 15); pen.clip();
  for (const { share, paint } of facts.wins) { pen.fillStyle = paint; pen.fillRect(along, 950, share * track - 4, 30); along += share * track; }
  pen.restore();
  facts.wins.forEach(({ name: way, share, paint }, index) => {
    const x = edge + 32 + index * (track / 4);
    box(x, 1016, 18, 18, paint, 5);
    write(`${way} ${percent(share)}`, x + 28, 1033, 22, colour.ink, 500, track / 4 - 36);
  });

  facts.habits.forEach((line, index) => write(line, edge, 1138 + index * 52, 34, colour.ink, 500));
  write("A win scores 1 and a draw scores half. Not affiliated with Chess.com or Lichess.", edge, height - 62, 24, colour.soft);
}
