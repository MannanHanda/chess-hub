import {
  CanvasTexture, Color, CylinderGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Plane, PlaneGeometry,
  Quaternion, SRGBColorSpace, Texture, TorusGeometry, Vector3, type Material, type Raycaster,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { isDark } from "../squares.ts";
import { changeBetween, clearWay, menOf, type Men } from "./men.ts";
import { ease, Motion } from "./motion.ts";
import { pieceShape, type Kind } from "./pieces.ts";

/** The side of one square. The world is measured in the units of the chess set, made a little smaller. */
export const SQUARE = 1.5;
const PIECE = 0.84;
const TILE_TOP = 0.12;
/** The most squares a queen can reach, so there is always a mark to spare. */
const MOST_MARKS = 27;

export interface BoardColours { light: string; dark: string; movedLight: string; movedDark: string; right: string; close: string; wrong: string; edge: string }
/** What to point out. The same things as the flat puzzle board shows. */
export interface Marks {
  chosen?: string | null;
  targets?: { square: string; takes: boolean }[];
  moved?: { from: string; to: string } | undefined;
  verdict?: { square: string; kind: "right" | "close" | "wrong" } | null;
}

export const finishes = () => ({
  /** Mother-of-pearl: the colour shifts a little as it turns. */
  pearl: new MeshPhysicalMaterial({ color: "#efeafc", roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.14, iridescence: 0.55, iridescenceIOR: 1.35 }),
  ink: new MeshPhysicalMaterial({ color: "#1c1a40", roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }),
  gold: new MeshStandardMaterial({ color: "#eebc62", roughness: 0.28, metalness: 1, envMapIntensity: 2, emissive: "#6b430f", emissiveIntensity: 0.55 }),
});
export type Finishes = ReturnType<typeof finishes>;

export const spotOn = (square: string) => new Vector3((square.charCodeAt(0) - 97 - 3.5) * SQUARE, TILE_TOP, (4.5 - Number(square[1])) * SQUARE);
const squareNames = Array.from({ length: 64 }, (_, index) => "abcdefgh"[index % 8]! + (Math.floor(index / 8) + 1));

/** The letters and numbers round the edge, drawn once as a picture and laid on the frame. */
function edgeWords(colour: string) {
  const canvas = document.createElement("canvas");
  const size = canvas.width = canvas.height = 1024;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = colour;
  pen.font = "600 23px 'Schibsted Grotesk Variable', sans-serif";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  const step = size / (8 + 2 * EDGE);
  for (let nth = 0; nth < 8; nth++) {
    const along = (EDGE + nth + 0.5) * step;
    pen.fillText("abcdefgh"[nth]!, along, size - (EDGE * step) / 2);
    pen.fillText(String(8 - nth), (EDGE * step) / 2, along);
  }
  const picture = new CanvasTexture(canvas);
  picture.colorSpace = SRGBColorSpace;
  picture.anisotropy = 8;
  return picture;
}
/** A soft dark spot. One lies under every piece, so it looks as if it stands on the board and doesn't float. */
export function shade() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext("2d")!;
  const spot = pen.createRadialGradient(64, 64, 14, 64, 64, 64);
  spot.addColorStop(0, "#000000cc");
  spot.addColorStop(0.55, "#00000055");
  spot.addColorStop(1, "#00000000");
  pen.fillStyle = spot;
  pen.fillRect(0, 0, 128, 128);
  return new MeshBasicMaterial({ map: new CanvasTexture(canvas) as Texture, color: "#0d0b2b", transparent: true, depthWrite: false });
}
/** Most pieces turn a little. Knights look across the board, so their outline shows from the front and from behind. */
export const turnOf = (letter: string) => (letter === "N" ? 0.55 : letter === "n" ? -0.7 : letter.toLowerCase() === "b" ? -0.8 : 0.1);

/** The frame's width, in squares. */
const EDGE = 0.42;

interface Man { letter: string; body: Group; /** How it stands when nothing is happening to it. */ upright: Quaternion }
interface Tile { colour: Color; goal: Color; up: number; goalUp: number }

export class Board {
  readonly group = new Group();
  readonly motion = new Motion();
  private readonly colours: BoardColours;
  private readonly finish: Finishes;
  private readonly standing = new Map<string, Man>();
  private readonly tiles: InstancedMesh;
  private readonly looks = new Map<string, Tile>();
  private readonly dots: Mesh[];
  private readonly rings: Mesh[];
  private readonly spots = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade(), 32);
  private readonly spare = new Object3D();

  constructor(colours: BoardColours, finish: Finishes, { labels = false } = {}) {
    this.colours = colours;
    this.finish = finish;
    const wide = SQUARE * (8 + 2 * EDGE);
    const frame = new Mesh(new RoundedBoxGeometry(wide, 0.6, wide, 5, 0.16), new MeshPhysicalMaterial({ color: colours.edge, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 }));
    frame.position.y = -0.3;
    const inlay = new Mesh(new RoundedBoxGeometry(SQUARE * 8.1, 0.1, SQUARE * 8.1, 3, 0.04), finish.gold);
    inlay.position.y = -0.03;
    this.tiles = new InstancedMesh(new RoundedBoxGeometry(SQUARE * 0.975, 0.24, SQUARE * 0.975, 3, 0.045), new MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2 }), 64);
    frame.receiveShadow = inlay.receiveShadow = this.tiles.receiveShadow = true;
    frame.castShadow = true;
    this.spots.frustumCulled = false;
    this.group.add(frame, inlay, this.tiles, this.spots);
    if (labels) {
      const words = new Mesh(new PlaneGeometry(wide, wide).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: edgeWords(colours.light), transparent: true, depthWrite: false }));
      words.position.y = 0.004;
      this.group.add(words);
    }
    for (const square of squareNames) {
      const colour = new Color(isDark(square) ? colours.dark : colours.light);
      this.looks.set(square, { colour: colour.clone(), goal: colour, up: 0, goalUp: 0 });
    }
    const signs = new MeshBasicMaterial({ color: "#15152c", transparent: true, opacity: 0.5, depthWrite: false });
    const many = (shape: CylinderGeometry | TorusGeometry) => Array.from({ length: MOST_MARKS }, () => {
      const mark = new Mesh(shape, signs);
      mark.visible = false;
      this.group.add(mark);
      return mark;
    });
    this.dots = many(new CylinderGeometry(SQUARE * 0.16, SQUARE * 0.16, 0.03, 28));
    this.rings = many(new TorusGeometry(SQUARE * 0.41, 0.045, 10, 44).rotateX(Math.PI / 2) as TorusGeometry);
    this.paint(1);
  }

  /** Where each piece stands now. */
  get men(): Men { return new Map([...this.standing].map(([square, { letter }]) => [square, letter])); }
  manOn(square: string) { return this.standing.get(square)?.body; }
  find(letter: string) { return [...this.standing].find(([, man]) => man.letter === letter)?.[0]; }

  private make(letter: string): Man {
    const { body, trim } = pieceShape(letter.toLowerCase() as Kind);
    const white = letter === letter.toUpperCase();
    const man = new Group();
    const add = (shape: typeof body, material: Material) => {
      const mesh = new Mesh(shape, material);
      mesh.castShadow = mesh.receiveShadow = true;
      man.add(mesh);
    };
    add(body, white ? this.finish.pearl : this.finish.ink);
    add(trim, this.finish.gold);
    man.scale.setScalar(PIECE);
    const upright = new Quaternion().setFromAxisAngle(up, turnOf(letter));
    man.quaternion.copy(upright);
    this.group.add(man);
    return { letter, body: man, upright };
  }

  /** Puts a position on the board at once, with nothing moving. */
  set(fen: string) {
    this.motion.clear();
    this.group.remove(...[...this.standing.values()].map(({ body }) => body));
    this.standing.clear();
    for (const [square, letter] of menOf(fen)) {
      const man = this.make(letter);
      man.body.position.copy(spotOn(square));
      this.standing.set(square, man);
    }
  }
  /** Every piece falls into place, the nearest rows first. */
  drop(fen: string, { from = 11, wait = 0 } = {}) {
    this.set(fen);
    for (const [square, { body }] of this.standing) {
      this.fall(square, body, from, wait + Math.random() * 0.18 + (square.charCodeAt(0) - 97) * 0.05 + Math.abs(Number(square[1]) - 1) * 0.07);
    }
  }
  private fall(square: string, body: Group, from: number, wait: number) {
    const home = spotOn(square);
    body.position.copy(home).setY(home.y + from);
    body.visible = false;
    this.motion.run(0.85, (share) => { body.visible = true; body.position.y = home.y + from * (1 - ease.land(share)); }, { wait, name: body.uuid });
  }

  /** Plays whatever leads from the position on the board to this one. */
  place(fen: string, { slow = 1 } = {}) {
    const { moved, gone, added } = changeBetween(this.men, menOf(fen));
    const lifted = moved.map(({ from, to }) => ({ from, to, man: this.standing.get(from)! }));
    const taken = gone.map((square) => ({ square, man: this.standing.get(square)! }));
    for (const { from } of lifted) this.standing.delete(from);
    for (const { square } of taken) this.standing.delete(square);
    for (const { to, man } of lifted) {
      this.standing.set(to, man);
      const [start, end] = [man.body.position.clone(), spotOn(to)];
      const flat = Math.hypot(end.x - start.x, end.z - start.z);
      const jumps = man.letter.toLowerCase() === "n" || lifted.length > 1;
      const high = (jumps ? 2.6 : 0.5) + (taken.length > 0 ? 0.5 : 0);
      const turned = man.body.quaternion.clone();
      this.motion.run(slow * Math.min(0.85, 0.38 + flat * 0.035), (share) => {
        const along = ease.inOut(share);
        man.body.position.lerpVectors(start, end, along).y += Math.sin(Math.PI * along) * high;
        man.body.quaternion.slerpQuaternions(turned, man.upright, along);
      }, { name: man.body.uuid });
      const hit = taken.find(({ square }) => square === to);
      if (hit) this.knock(hit.man, new Vector3().subVectors(end, start).setY(0).normalize(), slow * 0.26);
    }
    for (const { square, man } of taken) if (!lifted.some(({ to }) => to === square)) this.knock(man, new Vector3(Math.random() - 0.5, 0, 1).normalize(), 0);
    // Anything else that was picked up or knocked over goes back to how it stood.
    for (const [square, man] of this.standing) {
      if (lifted.some(({ to }) => to === square) || this.motion.busy(man.body.uuid)) continue;
      const [start, end, turned] = [man.body.position.clone(), spotOn(square), man.body.quaternion.clone()];
      if (start.distanceTo(end) < 0.01 && turned.angleTo(man.upright) < 0.01) continue;
      this.motion.run(0.5, (share) => {
        man.body.position.lerpVectors(start, end, ease.inOut(share));
        man.body.quaternion.slerpQuaternions(turned, man.upright, ease.inOut(share));
      }, { name: man.body.uuid });
    }
    for (const { square, letter } of added) {
      const man = this.make(letter);
      this.standing.set(square, man);
      this.fall(square, man.body, 9, Math.random() * 0.3);
    }
  }

  /** A taken piece is thrown off the board, spinning, the way it was hit. */
  private knock({ body }: Man, way: Vector3, wait: number) {
    const start = body.position.clone();
    const turned = body.quaternion.clone();
    const spin = new Vector3(way.z, 0.3, -way.x).normalize();
    const extra = new Quaternion();
    const LASTS = 1.15;
    this.motion.run(LASTS, (share) => {
      const time = share * LASTS;
      body.position.copy(start).addScaledVector(way, 8.5 * time).setY(start.y + 9 * time - 13 * time * time);
      body.quaternion.copy(turned).premultiply(extra.setFromAxisAngle(spin, time * 7));
      body.scale.setScalar(PIECE * (1 - ease.in(Math.max(0, share - 0.45) / 0.55)));
    }, { wait, name: body.uuid, done: () => this.group.remove(body) });
  }

  /** The king tips over the edge of his own base, towards wherever there is room to lie down. */
  topple(square: string, wait = 0) {
    const man = this.manOn(square);
    if (!man) return;
    const start = spotOn(square);
    const turned = man.quaternion.clone();
    const [across, down] = clearWay(this.men, square);
    const way = new Vector3(across, 0, down).normalize();
    const axis = new Vector3(way.z, 0, -way.x);
    const rim = way.clone().multiplyScalar(0.7 * PIECE);
    const lean = new Quaternion();
    this.motion.run(1.25, (share) => {
      const angle = 1.6 * ease.land(share ** 1.25);
      lean.setFromAxisAngle(axis, angle);
      man.quaternion.copy(turned).premultiply(lean);
      man.position.copy(start).add(rim).sub(rim.clone().applyQuaternion(lean));
    }, { wait, name: man.uuid });
  }

  /** Holds a piece up, or carries it under the pointer. */
  carry(square: string, to: Vector3 | null, high: number) {
    const man = this.manOn(square);
    if (!man) return;
    const start = man.position.clone();
    const end = (to ? to.clone() : spotOn(square)).setY(TILE_TOP + high);
    if (to) { this.motion.stop(man.uuid); man.position.lerp(end, 0.55); return; }
    this.motion.run(0.2, (share) => man.position.lerpVectors(start, end, ease.out(share)), { name: man.uuid });
  }

  mark({ chosen, targets = [], moved, verdict }: Marks) {
    for (const [square, tile] of this.looks) {
      const dark = isDark(square);
      const lit = square === chosen || square === moved?.from || square === moved?.to;
      tile.goal.set(verdict?.square === square ? this.colours[verdict.kind] : lit ? (dark ? this.colours.movedDark : this.colours.movedLight) : dark ? this.colours.dark : this.colours.light);
      tile.goalUp = square === chosen ? 0.1 : 0;
    }
    for (const list of [this.dots, this.rings]) for (const mark of list) mark.visible = false;
    targets.forEach(({ square, takes }, nth) => {
      const mark = (takes ? this.rings : this.dots)[nth];
      if (!mark) return;
      mark.position.copy(spotOn(square)).y += 0.03;
      mark.visible = true;
    });
  }

  /** The square a line of sight meets: a piece first, if it is one we ask about, then the board itself. */
  under(sight: Raycaster, mine: (letter: string) => boolean): string | null {
    let best: { square: string; far: number } | null = null;
    for (const [square, { letter, body }] of this.standing) {
      if (!mine(letter)) continue;
      const foot = this.group.localToWorld(body.position.clone());
      const head = foot.clone().setY(foot.y + heights[letter.toLowerCase() as Kind] * PIECE);
      if (sight.ray.distanceSqToSegment(foot, head) > (0.5 * PIECE) ** 2) continue;
      const far = foot.distanceTo(sight.ray.origin);
      if (!best || far < best.far) best = { square, far };
    }
    if (best) return best.square;
    const spot = this.spotUnder(sight, TILE_TOP);
    if (!spot) return null;
    const [file, rank] = [Math.floor(spot.x / SQUARE + 4), Math.floor(4 - spot.z / SQUARE)];
    return file >= 0 && file < 8 && rank >= 0 && rank < 8 ? "abcdefgh"[file]! + (rank + 1) : null;
  }
  spotUnder(sight: Raycaster, high: number): Vector3 | null {
    const spot = sight.ray.intersectPlane(new Plane(up, -(this.group.position.y + high)), new Vector3());
    return spot && this.group.worldToLocal(spot);
  }

  update(seconds: number) {
    this.motion.forward(seconds);
    this.paint(1 - Math.exp(-seconds * 12));
    let nth = 0;
    for (const { letter, body } of this.standing.values()) {
      const high = Math.max(0, body.position.y - TILE_TOP);
      this.spare.position.set(body.position.x, TILE_TOP + 0.012, body.position.z);
      this.spare.scale.setScalar(high > 6 || nth >= 32 ? 0 : (letter.toLowerCase() === "p" ? 1.5 : 1.85) / (1 + high * 0.5)); // the higher it is, the smaller its spot
      this.spare.updateMatrix();
      this.spots.setMatrixAt(nth, this.spare.matrix);
      nth += 1;
    }
    this.spare.scale.setScalar(1);
    this.spots.count = nth;
    this.spots.instanceMatrix.needsUpdate = true;
  }
  /** Moves every tile part of the way to how it should look. */
  private paint(share: number) {
    let index = 0;
    for (const [square, tile] of this.looks) {
      tile.colour.lerp(tile.goal, share);
      tile.up += (tile.goalUp - tile.up) * share;
      this.spare.position.copy(spotOn(square)).setY(TILE_TOP - 0.12 + tile.up);
      this.spare.updateMatrix();
      this.tiles.setMatrixAt(index, this.spare.matrix);
      this.tiles.setColorAt(index, tile.colour);
      index += 1;
    }
    this.tiles.instanceMatrix.needsUpdate = true;
    this.tiles.instanceColor!.needsUpdate = true;
  }
}
const up = new Vector3(0, 1, 0);
const heights: Record<Kind, number> = { k: 3.2, q: 2.8, b: 2.3, n: 2.1, r: 1.8, p: 1.5 };
