import {
  CanvasTexture, Color, DirectionalLight, Fog, HemisphereLight, InstancedMesh, MathUtils, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Object3D, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, ShadowMaterial, SRGBColorSpace, Vector2, Vector3, type BufferGeometry, type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Board, finishes, shade, SQUARE, spotOn, turnOf, type BoardColours } from "./board.ts";
import { menOf } from "./men.ts";
import { clamp, ease, Motion } from "./motion.ts";
import { kinds, pieceShape, type Kind } from "./pieces.ts";

/** Everything the scenes show, handed in by the page so nothing here is made up. */
export interface Script { fens: string[]; moves: { from: string; to: string }[]; results: string }
export type ColourOf = (name: string) => string;
/** The mouse, from -1 to 1 each way, smoothed. */
export interface Glance { x: number; y: number; here: boolean }
export interface Area { left: number; top: number; width: number; height: number }

/**
 * One scene with its own camera. The stage says when it is on, and draws it.
 * The rule for all of them: only what the slide is about may move, and the big moments are the first slide and solving the puzzle.
 */
export abstract class View {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(32, 1, 0.5, 160);
  protected readonly motion = new Motion();
  protected readonly look = new Vector3();
  protected time = 0;
  protected aspect = 1;
  readonly story: Color;

  constructor(colourOf: ColourOf) {
    this.story = new Color(colourOf("--story"));
    this.scene.background = this.story;
  }
  /** The slide has just come up. */
  abstract enter(): void;
  protected abstract play(seconds: number, glance: Glance): void;
  update(seconds: number, glance: Glance) {
    this.time += seconds;
    this.motion.forward(seconds);
    this.play(seconds, glance);
  }

  /** Points the camera so the middle of the scene lands at "at" in the area (its middle, if not told), and "reach" on each side just fits across it. */
  frame(area: Area, width: number, height: number) {
    this.aspect = width / height;
    const { reach, far, at = [0.5, 0.5] } = this.fit(area);
    this.camera.fov = MathUtils.radToDeg(2 * Math.atan((reach * height) / (far * area.width)));
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, width / 2 - (area.left + area.width * at[0]), height / 2 - (area.top + area.height * at[1]), width, height);
  }
  protected abstract fit(area: Area): { reach: number; far: number; at?: [across: number, down: number] };
  /** Puts the camera on a ball around the point it looks at. */
  protected orbit(turn: number, tilt: number, far: number) {
    this.camera.position.set(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)).multiplyScalar(far).add(this.look);
    this.camera.lookAt(this.look);
  }
  /** One warm light that throws shadows, one coloured light from behind to draw the outlines, and a soft fill. */
  protected lights({ key = 3.1, rim = "#b9a8ff", rimPower = 3, fill = 0.35, span = 9, from = new Vector3(-7, 15, 7) } = {}) {
    const sun = new DirectionalLight("#fff2e2", key);
    sun.position.copy(from);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 60 });
    const back = new DirectionalLight(rim, rimPower);
    back.position.set(8, 3, -12); // low, so it catches the sides of things and not the tops
    this.scene.add(sun, sun.target, back, new HemisphereLight("#ffffff", this.story, fill));
    return sun;
  }
}

const boardColours = (colourOf: ColourOf, edge: string): BoardColours => ({
  light: colourOf("--board-light"), dark: colourOf("--board-dark"), movedLight: colourOf("--moved-on-light"), movedDark: colourOf("--moved-on-dark"),
  right: colourOf("--verdict-right"), close: colourOf("--verdict-close"), wrong: colourOf("--verdict-wrong"), edge,
});
/** A floor that can't be seen, except for the shadows on it. */
function shadowFloor(size: number, strength: number) {
  const floor = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new ShadowMaterial({ color: "#0b0a24", opacity: strength }));
  floor.receiveShadow = true;
  return floor;
}

/** Slide 1: Morphy's game plays itself, on a board that hangs in the air. */
export class GameView extends View {
  private readonly board: Board;
  private readonly script: Script;
  private at = 0;
  private next = 0;
  /** How far someone has dragged the board round. It drifts back when they let go. */
  private pulled = new Vector2();
  private held = false;

  constructor(colourOf: ColourOf, script: Script) {
    super(colourOf);
    this.script = script;
    this.board = new Board(boardColours(colourOf, "#2b2768"), finishes());
    const floor = shadowFloor(80, 0.28);
    floor.position.y = -2.6;
    this.lights({ span: 11 });
    this.scene.add(this.board.group, floor);
  }
  protected fit(): ReturnType<View["fit"]> { return { reach: 7.4, far: 27, at: [0.58, 0.44] }; }
  enter() {
    this.at = 0;
    this.next = 2.5;
    this.board.mark({});
    this.board.drop(this.script.fens[0]!, { wait: 0.25 });
    this.motion.run(2.6, (share) => { this.arrive = 1 - ease.out(share); });
  }
  private arrive = 0;
  drag(across: number, down: number) { this.held = true; this.pulled.x += across; this.pulled.y = clamp(this.pulled.y + down, -0.5, 0.45); }
  release() { this.held = false; }

  protected play(seconds: number, glance: Glance) {
    this.next -= seconds;
    if (this.next <= 0) this.turn();
    this.board.update(seconds);
    this.board.group.position.y = Math.sin(this.time * 0.8) * 0.13;
    if (!this.held) this.pulled.multiplyScalar(Math.exp(-seconds * 0.9));
    this.look.set(0, 0.4, 0);
    this.orbit(0.36 + Math.sin(this.time * 0.17) * 0.14 + glance.x * 0.18 + this.arrive * 0.9 - this.pulled.x, clamp(0.68 + glance.y * 0.1 + this.arrive * 0.25 + this.pulled.y, 0.12, 1.4), 27 + this.arrive * 9);
  }
  private turn() {
    const last = this.script.fens.length - 1;
    if (this.at === last) { // set the pieces up again
      this.at = 0;
      this.next = 2.4;
      this.board.mark({});
      this.board.place(this.script.fens[0]!, { slow: 1.7 });
      return;
    }
    this.at += 1;
    this.next = this.at === last ? 6.5 : 1.15;
    this.board.place(this.script.fens[this.at]!);
    this.board.mark({ moved: this.script.moves[this.at - 1] });
    if (this.at === last) { const king = this.board.find("k"); if (king) this.board.topple(king, 0.75); }
  }
}

/**
 * Slide 2: the wall of games as a sea of blocks. The surface is worked out like real water: each block is pulled
 * towards the height of its four neighbours, so a push in one place spreads out as a ring.
 */
export class SeaView extends View {
  private readonly blocks: InstancedMesh;
  private readonly high = new Float32Array(ACROSS * DEEP);
  private readonly speed = new Float32Array(ACROSS * DEEP);
  private readonly spare = new Object3D();
  private readonly sight = new Raycaster();
  private readonly finger = new Vector2();
  /** Where on the water the mouse was last. */
  private readonly hand = new Vector2();
  private rise = 0;
  private owed = 0;
  private nextDrop = 0;

  constructor(colourOf: ColourOf, script: Script) {
    super(colourOf);
    this.scene.fog = new Fog(this.story, 25, 48);
    this.lights({ key: 2.5, rim: "#8f8bff", rimPower: 2, fill: 0.35, span: 34, from: new Vector3(-16, 20, 6) }).shadow.normalBias = 0.06;
    this.blocks = new InstancedMesh(new RoundedBoxGeometry(0.92, 2.4, 0.92, 2, 0.1), new MeshPhysicalMaterial({ roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.2 }), ACROSS * DEEP);
    this.blocks.castShadow = this.blocks.receiveShadow = true;
    this.blocks.frustumCulled = false;
    const paints: Record<string, Color> = { w: new Color(colourOf("--chart-main")), l: new Color(colourOf("--wall-loss")), d: new Color(colourOf("--wall-draw")) };
    for (let index = 0; index < ACROSS * DEEP; index++) this.blocks.setColorAt(index, paints[script.results[index % script.results.length]!]!);
    this.scene.add(this.blocks);
  }
  // The screen is always filled, whatever its shape, so the camera is set by the window and not by an area.
  protected fit(area: Area) { return { reach: 13 * Math.max(0.62, Math.min(1.25, area.width / area.height / 1.7)), far: 34 }; }
  enter() {
    this.high.fill(0);
    this.speed.fill(0);
    this.nextDrop = 1.3;
    this.motion.run(2, (share) => { this.rise = share; });
  }
  private push(x: number, z: number, power: number, wide: number) {
    const [column, row] = [x + ACROSS / 2 - 0.5, z + DEEP / 2 - 0.5];
    const reach = Math.ceil(wide * 2);
    for (let j = Math.max(1, Math.floor(row - reach)); j <= Math.min(DEEP - 2, row + reach); j++) {
      for (let i = Math.max(1, Math.floor(column - reach)); i <= Math.min(ACROSS - 2, column + reach); i++) {
        this.speed[j * ACROSS + i]! += power * Math.exp(-((i - column) ** 2 + (j - row) ** 2) / (wide * wide));
      }
    }
  }
  private ripple() {
    const { high, speed } = this;
    for (let j = 1; j < DEEP - 1; j++) {
      for (let i = 1; i < ACROSS - 1; i++) {
        const at = j * ACROSS + i;
        const pull = high[at - 1]! + high[at + 1]! + high[at - ACROSS]! + high[at + ACROSS]! - 4 * high[at]!;
        speed[at] = (speed[at]! + pull * 0.09 - high[at]! * 0.004) * 0.985;
      }
    }
    for (let at = 0; at < high.length; at++) high[at] = clamp(high[at]! + speed[at]!, -2.4, 2.4);
  }
  protected play(seconds: number, glance: Glance) {
    this.look.set(0, 0, 0);
    this.orbit(0.2 + glance.x * 0.12 + Math.sin(this.time * 0.1) * 0.08, 0.68 + glance.y * 0.05, 34);
    this.nextDrop -= seconds;
    if (this.nextDrop <= 0) {
      this.nextDrop = 2.5 + Math.random() * 2;
      this.push((Math.random() - 0.5) * 40, (Math.random() - 0.5) * 24, 0.34, 1.7);
    }
    if (glance.here) {
      this.camera.updateMatrixWorld();
      this.camera.updateProjectionMatrix();
      this.sight.setFromCamera(this.finger.set(glance.x, glance.y), this.camera);
      const { origin, direction } = this.sight.ray;
      const far = -origin.y / direction.y;
      const [x, z] = [origin.x + direction.x * far, origin.z + direction.z * far];
      // Like a hand in a pool: it takes a movement to make a wave, and a still hand leaves the water calm.
      const moved = Math.min(1.2, Math.hypot(x - this.hand.x, z - this.hand.y));
      if (far > 0 && moved > 0.02) this.push(x, z, moved * 0.16, 1.5);
      this.hand.set(x, z);
    }
    // The water moves in even steps, so it behaves the same on fast and slow screens.
    this.owed = Math.min(this.owed + seconds * 60, 4);
    for (; this.owed >= 1; this.owed -= 1) this.ripple();
    for (let j = 0; j < DEEP; j++) {
      for (let i = 0; i < ACROSS; i++) {
        const [x, z] = [i - ACROSS / 2 + 0.5, j - DEEP / 2 + 0.5];
        const swell = Math.sin(x * 0.21 + this.time * 0.9) * 0.18 + Math.sin(z * 0.27 - this.time * 0.7 + x * 0.08) * 0.18;
        const wait = Math.hypot(x, z * 1.3) / 46;
        const up = ease.out(clamp((this.rise - wait * 0.62) / 0.38));
        this.spare.position.set(x, this.high[j * ACROSS + i]! * 1.5 + swell - 0.9 - (1 - up) * 12, z);
        this.spare.updateMatrix();
        this.blocks.setMatrixAt(j * ACROSS + i, this.spare.matrix);
      }
    }
    this.blocks.instanceMatrix.needsUpdate = true;
  }
}
const ACROSS = 74;
const DEEP = 52;

/** Copies of whole pieces, drawn in one go however many there are. */
function crowd(kind: Kind, count: number, body: Material, trim: Material, detail: "plain" | "fine" = "plain") {
  const shape = pieceShape(kind, detail);
  return [shape.body, shape.trim].map((part, index) => {
    const mesh = new InstancedMesh(part, index === 0 ? body : trim, count);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  });
}

/** Slide 3: an army of pawns, all the same, and the one that stands out. */
export class PawnsView extends View {
  private readonly army: InstancedMesh[];
  private readonly odd: Mesh[];
  private rise = 0;
  private stood: Vector3 | null = null;

  constructor(colourOf: ColourOf) {
    super(colourOf);
    this.scene.fog = new Fog(this.story, 14, 40);
    this.lights({ key: 2.3, rim: "#ffffff", rimPower: 1.2, fill: 1.5, span: 24, from: new Vector3(-12, 13, -5) });
    const { gold } = finishes();
    const pale = new MeshPhysicalMaterial({ color: "#d3cdf0", roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.25 });
    this.army = crowd("p", PAWNS * PAWN_ROWS, pale, new MeshStandardMaterial({ color: "#bdb5e6", roughness: 0.35, metalness: 0.2 }));
    const shape = pieceShape("p");
    this.odd = [new Mesh(shape.body, new MeshPhysicalMaterial({ color: colourOf("--mark"), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 })), new Mesh(shape.trim, gold)];
    for (const part of this.odd) part.castShadow = true;
    this.scene.add(...this.army, ...this.odd, shadowFloor(120, 0.2));
  }
  protected fit(area: Area) { return { reach: 6.4 * clamp(area.width / area.height / 1.8, 0.45, 1.3), far: 17 }; }
  enter() {
    this.rise = 0;
    this.motion.run(1.6, (share) => { this.rise = ease.inOut(share); }, { wait: 0.8, name: "rise" });
  }
  /** The army never moves, so it is only set out once, with a little room around the odd one. */
  private lineUp(odd: Vector3) {
    if (this.stood === odd) return;
    this.stood = odd;
    const spare = new Object3D();
    let index = 0;
    for (let row = 0; row < PAWN_ROWS; row++) {
      for (let column = 0; column < PAWNS; column++) {
        const [x, z] = [(column - PAWNS / 2 + (row % 2) / 2) * 1.75, 8 - row * 1.6];
        const [dx, dz] = [x - odd.x, z - odd.z];
        const near = Math.hypot(dx, dz);
        const own = near < 0.9;
        const room = own ? 0 : 1.1 * Math.exp(-near / 1.7);
        spare.position.set(x + (dx / (near || 1)) * room, 0, z + (dz / (near || 1)) * room);
        spare.scale.setScalar(own ? 0 : 0.94);
        spare.updateMatrix();
        for (const part of this.army) part.setMatrixAt(index, spare.matrix);
        index += 1;
      }
    }
    for (const part of this.army) part.instanceMatrix.needsUpdate = true;
  }
  protected play(_seconds: number, glance: Glance) {
    this.look.set(0, 5.1, 0);
    this.orbit(0.16 + glance.x * 0.05, 0.27 + glance.y * 0.02, 17);
    const odd = this.aspect < 1 ? ODD_TALL : ODD_WIDE;
    this.lineUp(odd);
    for (const part of this.odd) {
      part.position.set(odd.x, this.rise * (0.75 + Math.sin(this.time * 1.2) * 0.08), odd.z);
      part.rotation.y = this.time * 0.35;
      part.scale.setScalar(0.94 + this.rise * 0.34);
    }
  }
}
const PAWNS = 34;
const PAWN_ROWS = 24;
/** Where the odd one stands: between the words and the card, or in front of the card on a tall screen. */
const [ODD_WIDE, ODD_TALL] = [new Vector3(-0.6, 0, -4.4), new Vector3(0.2, 0, 1.4)];

/** Slide 4: the puzzle. The page says what is on the board, and asks which square the pointer is over. */
export class PuzzleView extends View {
  readonly board: Board;
  private readonly sight = new Raycaster();
  private readonly spot = new Vector2();
  private readonly bits: InstancedMesh;
  private readonly flying = Array.from({ length: 60 }, () => ({ way: new Vector3(), spin: new Vector3() }));
  private readonly spare = new Object3D();
  private first: string | null = null;
  private shown = false;
  private arrive = 0;
  private win = 0;
  private shake = 0;

  constructor(colourOf: ColourOf) {
    super(colourOf);
    this.board = new Board(boardColours(colourOf, "#341027"), finishes(), { labels: true });
    const floor = shadowFloor(80, 0.4);
    floor.position.y = -3;
    this.lights({ rim: "#ff9cc4", span: 11 });
    this.bits = new InstancedMesh(new RoundedBoxGeometry(0.3, 0.3, 0.3, 2, 0.05), new MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1 }), this.flying.length);
    const paints = ["--mark", "--board-light", "--board-dark", "--moved-on-light", "--verdict-right"].map((name) => new Color(colourOf(name)));
    this.flying.forEach((_, index) => this.bits.setColorAt(index, paints[index % paints.length]!));
    this.bits.visible = false;
    this.bits.frustumCulled = false;
    this.scene.add(this.board.group, floor, this.bits);
  }
  protected fit() { return { reach: 6.75, far: 27 }; }
  enter() {
    this.motion.clear(); // or a party they walked out on would carry on when they came back
    this.shown = false;
    this.win = 0;
    this.bits.visible = false;
    if (this.first) this.begin(this.first);
    this.motion.run(1.6, (share) => { this.arrive = 1 - ease.out(share); });
  }
  private begin(fen: string) { this.shown = true; this.board.set(fen); }
  /** The first position is simply there, so they can start. After that, pieces move. */
  show(fen: string) {
    this.first ??= fen;
    if (this.shown) this.board.place(fen); else this.begin(fen);
  }
  tremble() { this.motion.run(0.4, (share) => { this.shake = Math.sin(share * 26) * 0.16 * (1 - share); }); }
  /** Mate: the king falls. If they found it themselves, little squares fly up where he stood. */
  finish(found: boolean) {
    const king = this.board.find("k");
    if (!king) return;
    this.board.topple(king, 0.7);
    this.motion.run(3, (share) => { this.win = ease.inOut(share); }, { wait: 0.5, name: "win" });
    if (!found) return;
    const from = spotOn(king);
    for (const { way, spin } of this.flying) {
      way.set((Math.random() - 0.5) * 13, 7 + Math.random() * 9, (Math.random() - 0.5) * 13);
      spin.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
    }
    const LASTS = 2.4;
    this.motion.run(LASTS, (share) => {
      const time = share * LASTS;
      this.bits.visible = share < 1;
      this.flying.forEach(({ way, spin }, index) => {
        this.spare.position.copy(from).addScaledVector(way, time).setY(from.y + 1 + way.y * time - 9 * time * time);
        this.spare.rotation.set(spin.x * time, spin.y * time, spin.z * time);
        this.spare.scale.setScalar(1 - ease.in(share));
        this.spare.updateMatrix();
        this.bits.setMatrixAt(index, this.spare.matrix);
      });
      this.bits.instanceMatrix.needsUpdate = true;
    }, { wait: 1.25, name: "bits" });
  }
  protected play(seconds: number, glance: Glance) {
    this.board.update(seconds);
    this.look.set(this.shake, 0.2 - this.win * 0.5, 0);
    this.orbit(glance.x * 0.04 + this.arrive * 0.25 + this.win * 0.3, 0.98 + glance.y * 0.02 - this.arrive * 0.15 - this.win * 0.24, 27 + this.arrive * 3 + this.win * 3);
  }
  /** The line of sight through a point on the slide, from -1 to 1 each way. */
  aim(x: number, y: number) {
    this.camera.updateMatrixWorld();
    this.sight.setFromCamera(this.spot.set(x, y), this.camera);
    return this.sight;
  }
}

/** Slide 5: a hall full of games, each at a different moment of Morphy's, going past for ever. */
export class HallView extends View {
  private readonly hall = new Object3D();

  constructor(colourOf: ColourOf, script: Script) {
    super(colourOf);
    this.scene.fog = new Fog(this.story, 16, 54);
    this.lights({ key: 2.3, rim: "#cfc8ff", rimPower: 2.4, fill: 0.9, span: 42, from: new Vector3(-16, 24, 4) });
    const { pearl, ink, gold } = finishes();
    const spare = new Object3D();
    const wide = SQUARE * 8;
    const tables = Array.from({ length: TABLES * TABLE_ROWS }, (_, nth) => {
      const [column, row] = [nth % TABLES, Math.floor(nth / TABLES)];
      return { x: (column - (TABLES - 1) / 2) * AISLE, z: 14 - row * ROW, fen: script.fens[(4 + column * 7 + (row % REPEAT) * 11) % script.fens.length]! };
    });
    const put = (mesh: InstancedMesh, index: number, x: number, y: number, z: number, turn = 0, size = 1) => {
      spare.position.set(x, y, z);
      spare.rotation.set(0, turn, 0);
      spare.scale.setScalar(size);
      spare.updateMatrix();
      mesh.setMatrixAt(index, spare.matrix);
    };
    const many = (shape: BufferGeometry, material: Material, count = tables.length) => {
      const mesh = new InstancedMesh(shape, material, count);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.hall.add(mesh);
      return mesh;
    };
    const frames = many(new RoundedBoxGeometry(wide + 1, 0.6, wide + 1, 3, 0.16), new MeshPhysicalMaterial({ color: "#2b2768", roughness: 0.35, clearcoat: 1 }));
    const tops = many(new PlaneGeometry(wide, wide).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: checks(colourOf("--board-light"), colourOf("--board-dark")), roughness: 0.45 }));
    tops.castShadow = false;
    tables.forEach(({ x, z }, nth) => {
      put(frames, nth, x, -0.3, z);
      put(tops, nth, x, 0.02, z);
    });
    const men = tables.flatMap(({ x, z, fen }) => [...menOf(fen)].map(([square, letter]) => ({ letter, x: x + spotOn(square).x, z: z + spotOn(square).z })));
    for (const kind of kinds) {
      for (const [letter, body] of [[kind.toUpperCase(), pearl], [kind, ink]] as const) {
        const mine = men.filter((man) => man.letter === letter);
        for (const part of crowd(kind, mine.length, body, gold)) {
          mine.forEach((man, nth) => put(part, nth, man.x, 0.02, man.z, turnOf(letter), 0.84));
          this.hall.add(part);
        }
      }
    }
    const spots = many(new PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), shade(), men.length);
    spots.castShadow = false;
    men.forEach((man, nth) => put(spots, nth, man.x, 0.035, man.z));
    const floor = shadowFloor(260, 0.3);
    floor.position.y = -0.6;
    this.scene.add(this.hall, floor);
  }
  protected fit(area: Area) { return { reach: 12.5 * clamp(area.width / area.height / 1.8, 0.45, 1.3), far: 34 }; }
  enter() { /* it is already going past */ }
  protected play(_seconds: number, glance: Glance) {
    // After one full set of rows everything looks the same again, so it can jump back without anyone seeing.
    this.hall.position.z = (this.time * 0.5) % (ROW * REPEAT);
    this.look.set(0, 8.5, -4);
    this.orbit(0.42 + glance.x * 0.04, 0.32 + glance.y * 0.02, 34);
  }
}
const [TABLES, TABLE_ROWS, REPEAT, AISLE, ROW] = [6, 7, 3, 19, 17];

function checks(light: string, dark: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext("2d")!;
  for (let square = 0; square < 64; square++) {
    pen.fillStyle = (square + Math.floor(square / 8)) % 2 === 0 ? light : dark;
    pen.fillRect((square % 8) * 32, Math.floor(square / 8) * 32, 32, 32);
  }
  const picture = new CanvasTexture(canvas);
  picture.colorSpace = SRGBColorSpace;
  picture.anisotropy = 8;
  return picture;
}

/** Slide 6: a fresh set, seen from just behind White's king. */
export class StartView extends View {
  private readonly board: Board;
  private readonly script: Script;
  private arrive = 0;

  constructor(colourOf: ColourOf, script: Script) {
    super(colourOf);
    this.script = script;
    this.scene.fog = new Fog(this.story, 15, 34);
    this.board = new Board(boardColours(colourOf, "#1f1d4a"), finishes());
    this.lights({ key: 1.5, rim: "#8d7bff", rimPower: 6, fill: 0.25, span: 11, from: new Vector3(-9, 10, 3) });
    this.scene.add(this.board.group);
  }
  // Beside the words on a wide screen, and below them on a tall one.
  protected fit(area: Area): ReturnType<View["fit"]> {
    const wide = area.width > area.height;
    return { reach: wide ? 10.5 * clamp(area.width / area.height / 1.9, 0.7, 1.3) : 5.6, far: 19, at: wide ? [0.85, 0.62] : [0.5, 0.9] };
  }
  enter() {
    this.board.set(this.script.fens[0]!);
    this.motion.run(2.6, (share) => { this.arrive = 1 - ease.out(share); });
  }
  protected play(seconds: number, glance: Glance) {
    this.board.update(seconds);
    this.look.set(-1.2, 1.4, 1.2);
    this.orbit(0.56 + glance.x * 0.05 + this.arrive * 0.22, 0.24 + glance.y * 0.02 + this.arrive * 0.06, 19 + this.arrive * 2.5);
  }
}
