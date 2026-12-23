import type { Video } from "@chess-hub/shared";

/**
 * Thirty lessons, weighted towards the openings Mannan plays. Each link was checked against
 * YouTube on 23 December 2026. To add one, copy its id from the address after "v=".
 */
const picked: Record<string, [id: string, title: string, channel: string][]> = {
  "Sicilian Defense": [
    ["impkeLfyyVM", "Sicilian Defense (introduction, ideas & variations)", "Hanging Pawns"],
    ["cz6n-GobNXA", "Chess Openings: Learn to Play the Sicilian Defense!", "The Chess Giant"],
  ],
  "Queen's Pawn Game: London System": [
    ["S_OYdWbJMKM", "Introduction to the London System", "Hanging Pawns"],
    ["IPXBGvEqWXA", "The London System: Essential Theory, TRAPS to Win Fast", "Remote Chess Academy"],
  ],
  "Benoni Defense": [["N8mNUgzFD0s", "Chess Openings- Benoni Defense", "thechesswebsite"]],
  "Réti Opening": [["F8OUM7d7rLM", "Chess Openings- Reti Opening", "thechesswebsite"]],
  "Scandinavian Defense": [
    ["A2J2OW99lGU", "BEGINNER GUIDE TO THE SCANDINAVIAN DEFENSE", "Volclus"],
    ["4Rrt0Lm176I", "Chess Openings: Scandinavian Defense", "thechesswebsite"],
  ],
  "French Defense": [
    ["pP8aBZXfJrc", "Chess Openings: Learn to Play the French Defense!", "The Chess Giant"],
    ["NPe5wmxfGUA", "Master the French Defense in 10 Minutes", "Chess Gaja"],
    ["YlF0SCgWSQY", "Fireworks in the French! Aggressive Wing Gambit Part 1", "Miodrag Perunovic"],
  ],
  "Owen Defense": [
    ["2xRYNckGDig", "SHOCK your opponents with 1...b6", "Remote Chess Academy"],
    ["twOCQNjeT3M", "1...b6 Chess Opening Against 1.e4 & 1.d4", "Remote Chess Academy"],
    ["GVUgJQB9R64", "Tricks and traps: the Owen's Defense", "ChessMaster Max"],
  ],
  "Nimzowitsch Defense": [
    ["F-3jXIRNd6Y", "Understand the Nimzowitsch Defense (Chess Opening Guide)", "ChessGeek"],
    ["lAniuIChYuA", "I Love This Opening! | Nimzowitsch Defense", "Eric Rosen"],
  ],
  "Caro-Kann Defense": [
    ["HvER2idtW6M", "Learn the Caro-Kann in 15 Minutes", "Remote Chess Academy"],
    ["DCRj6cMJAOQ", "The Caro-Kann Defense | Chess Opening Tutorial", "GM Huschenbeth"],
    ["qP_jVuPc3QU", "Play the Caro-Kann! | Chess Openings Explained", "Saint Louis Chess Club"],
  ],
  "Ruy Lopez": [
    ["IQrtrPvU3bQ", "Chess Openings: Ruy Lopez | Ideas, Theory, and Attacking Plans", "Remote Chess Academy"],
    ["KfwzuZUtYws", "Basics of Ruy Lopez (Spanish) Part 1", "ChessBase India"],
  ],
  "English Defense": [["FMzg3vVH-Ts", "The English Defense: Lecture by GM Ben Finegold", "GMBenjaminFinegold"]],
  "Pirc Defense": [
    ["2R0Ws5yvFJs", "PIRC Defense: Introduction, Middlegame Plans, Typical Tactics", "michechess"],
    ["nBYZ_H6u_9c", "Pirc Defense: Beginner-Friendly Opening That Wins", "Remote Chess Academy"],
  ],
  "Italian Game": [
    ["MhNs8GLo894", "Learn the Italian Game in 20 Minutes", "Remote Chess Academy"],
    ["GrBfdkfpcig", "Italian Game - Opening Theory and Basic Concepts Explained", "thenewboston Games"],
  ],
  "Vienna Game": [
    ["T64JJ5850sk", "The Vienna Game Full Guide", "ChessGeek"],
    ["x7NhxHm5qoI", "Win With 1.e4, Aggressive Chess Opening | Vienna Gambit", "Remote Chess Academy"],
  ],
  "Englund Gambit": [["5FO2cIlD9Rs", "Traps in the Englund Gambit (1.d4 e5?!)", "mjshark"]],
  "King's Indian Defense": [["ZtGLHip7yk4", "Chess Openings: Kings Indian Defense", "thechesswebsite"]],
};

export const pickedVideos: Video[] = Object.entries(picked).flatMap(([openingName, videos]) =>
  videos.map(([youtubeId, title, channel]) => ({ youtubeId, title, channel, openingName, source: "picked" as const })));
