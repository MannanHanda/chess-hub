import {
  CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Fog, Group, HemisphereLight, InstancedMesh, MathUtils, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Path, PerspectiveCamera, PlaneGeometry, Raycaster, RingGeometry, Scene, ShadowMaterial, Shape, SphereGeometry, SRGBColorSpace,
  TorusGeometry, Vector2, Vector3, type BufferGeometry, type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Board, ink, pearl, shade, SQUARE, spotOn, turnOf, type BoardColours } from "./board.ts";
import { journeys, type Journey } from "./men.ts";
import { clamp, ease, Motion } from "./motion.ts";
import { wholeShape, type Kind } from "./pieces.ts";

/** Everything the scenes show, handed in by the page so nothing here is made up. */
export interface Script { fens: string[]; moves: { from: string; to: string }[]; results: string }
export type ColourOf = (name: string) => string;
/** The mouse, from -1 to 1 each way: smoothed for the camera, and exactly where it is for anything that must follow it. */
export interface Glance { x: number; y: number; atX: number; atY: number; here: boolean }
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

/** A soft pool of light on the ground, so a board stands out from a background of its own colour. */
function pool(colour: string, size: number, strength: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext("2d")!;
  const light = pen.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let step = 0; step <= 8; step++) light.addColorStop(step / 8, `rgb(255 255 255 / ${strength * (0.5 + 0.5 * Math.cos((step / 8) * Math.PI))})`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, 256, 256);
  const mesh = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: colour, transparent: true, depthWrite: false }));
  mesh.renderOrder = -1;
  return mesh;
}

/** Slide 1: Morphy's game plays itself. */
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
    // The last move is only a hint here, so it is violet and not the amber the real boards use.
    this.board = new Board({ ...boardColours(colourOf, "#2b2768"), light: "#e4dff8", dark: "#6359bd", movedLight: "#b3a8f6", movedDark: "#968af0" });
    const floor = shadowFloor(80, 0.28);
    floor.position.y = -1.6;
    const light = pool("#8d86ff", 46, 0.6);
    light.position.y = -1.7;
    this.lights({ key: 3.5, span: 11 });
    this.scene.add(light, floor, this.board.group);
  }
  protected fit(): ReturnType<View["fit"]> { return this.aspect < 1 ? { reach: 6.6, far: 30, at: [0.5, 0.42] } : { reach: 6.9, far: 30, at: [0.51, 0.43] }; }
  enter() {
    this.at = 0;
    this.next = 2;
    this.board.mark({});
    this.board.set(this.script.fens[0]!);
    this.motion.run(2.6, (share) => { this.arrive = 1 - ease.out(share); });
  }
  private arrive = 0;
  drag(across: number, down: number) { this.held = true; this.pulled.x += across; this.pulled.y = clamp(this.pulled.y + down, -0.5, 0.45); }
  release() { this.held = false; }

  protected play(seconds: number, glance: Glance) {
    this.next -= seconds;
    if (this.next <= 0) this.turn();
    this.board.update(seconds);
    if (!this.held) this.pulled.multiplyScalar(Math.exp(-seconds * 0.9));
    this.look.set(0, 0.4, 0);
    // Almost still, because it is hard to follow a game on a board that keeps moving.
    this.orbit(0.24 + Math.sin(this.time * 0.17) * 0.04 + glance.x * 0.07 + this.arrive * 0.3 - this.pulled.x, clamp(0.76 + glance.y * 0.04 + this.arrive * 0.1 + this.pulled.y, 0.12, 1.4), 30 + this.arrive * 3);
  }
  private turn() {
    const last = this.script.fens.length - 1;
    if (this.at === last) { // set the pieces up again
      this.at = 0;
      this.next = 2.4;
      this.board.mark({});
      this.board.reset(this.script.fens[0]!);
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
  /** Where on the water the hand is, and how far it is pressing in. It keeps up with the mouse, so the water does too. */
  private readonly hand = new Vector2();
  private press = 0;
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
        this.speed[j * ACROSS + i]! += power * PACE * Math.exp(-((i - column) ** 2 + (j - row) ** 2) / (wide * wide));
      }
    }
  }
  private ripple() {
    const { high, speed } = this;
    for (let j = 1; j < DEEP - 1; j++) {
      for (let i = 1; i < ACROSS - 1; i++) {
        const at = j * ACROSS + i;
        const pull = high[at - 1]! + high[at + 1]! + high[at - ACROSS]! + high[at + ACROSS]! - 4 * high[at]!;
        speed[at] = (speed[at]! + (pull * 0.09 - high[at]! * 0.004) * PACE ** 2) * 0.985 ** PACE;
      }
    }
    for (let at = 0; at < high.length; at++) high[at] = clamp(high[at]! + speed[at]!, -1.3, 1.3);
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
      this.sight.setFromCamera(this.finger.set(glance.atX, glance.atY), this.camera);
      const { origin, direction } = this.sight.ray;
      const far = -origin.y / direction.y;
      if (far > 0) {
        const [toX, toZ] = [origin.x + direction.x * far, origin.z + direction.z * far];
        const share = this.press === 0 ? 1 : 1 - Math.exp(-seconds * 22);
        const [stepX, stepZ] = [(toX - this.hand.x) * share, (toZ - this.hand.y) * share];
        // A quick flick is drawn as many small pushes along the way, so it leaves an even wake and never one big splash.
        const long = this.press === 0 ? 0 : Math.hypot(stepX, stepZ);
        const pushes = Math.min(12, Math.ceil(long / 0.7));
        for (let nth = 1; nth <= pushes; nth++) this.push(this.hand.x + (stepX * nth) / pushes, this.hand.y + (stepZ * nth) / pushes, Math.min(0.7, long / pushes) * 0.1, 1.5);
        this.hand.set(this.hand.x + stepX, this.hand.y + stepZ);
        this.press += (1 - this.press) * (1 - Math.exp(-seconds * 6));
      }
    }
    // The water moves in even steps, so it behaves the same on fast and slow screens.
    this.owed = Math.min(this.owed + seconds * 60, 4);
    for (; this.owed >= 1; this.owed -= 1) this.ripple();
    for (let j = 0; j < DEEP; j++) {
      for (let i = 0; i < ACROSS; i++) {
        const [x, z] = [i - ACROSS / 2 + 0.5, j - DEEP / 2 + 0.5];
        const swell = Math.sin(x * 0.21 + this.time * 0.9 * PACE) * 0.18 + Math.sin(z * 0.27 - this.time * 0.7 * PACE + x * 0.08) * 0.18;
        const wait = Math.hypot(x, z * 1.3) / 46;
        const up = ease.out(clamp((this.rise - wait * 0.62) / 0.38));
        const under = this.press * 0.95 * Math.exp(-((x - this.hand.x) ** 2 + (z - this.hand.y) ** 2) / 7);
        this.spare.position.set(x, this.high[j * ACROSS + i]! * 1.5 + under + swell - 0.9 - (1 - up) * 12, z);
        this.spare.updateMatrix();
        this.blocks.setMatrixAt(j * ACROSS + i, this.spare.matrix);
      }
    }
    this.blocks.instanceMatrix.needsUpdate = true;
  }
}
const ACROSS = 74;
const DEEP = 52;
/** How fast the water runs. At 1 a ring crosses 18 blocks a second. Changing it leaves the height of the waves alone. */
const PACE = 0.75;

/**
 * Slide 3: a chess clock, and the works that drive it. The card compares games short of time with the rest, so each dial stands above
 * its own number: on the left the time runs out, on the right there is plenty.
 */
export class ClockView extends View {
  private readonly clock = new Group();
  private readonly dials: Dial[];
  private readonly works = { wide: new Works(WIDE_WORKS), tall: new Works(TALL_WORKS) };
  private since = 0;

  constructor(colourOf: ColourOf) {
    super(colourOf);
    this.lights({ key: 2.6, rim: "#ffffff", rimPower: 1.6, fill: 1.1, span: 24, from: new Vector3(-9, 12, 16) });
    const solid = (shape: BufferGeometry, material: Material, x: number, y: number, z = 0) => {
      const mesh = new Mesh(shape, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.clock.add(mesh);
      return mesh;
    };
    solid(new RoundedBoxGeometry(9.6, 4.9, 2.6, 10, 1.1), new MeshPhysicalMaterial({ color: "#2a2666", roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }), 0, 0);
    this.dials = [
      new Dial(colourOf("--chart-main"), colourOf("--verdict-wrong")),
      new Dial(colourOf("--chart-neutral"), colourOf("--verdict-wrong")),
    ];
    this.dials.forEach(({ group }, side) => {
      group.position.set(side === 0 ? -2.26 : 2.26, 0, 1.31);
      this.clock.add(group);
    });
    // The side that is thinking has its button up. The other pressed theirs when they moved.
    const button = new RoundedBoxGeometry(2.1, 0.8, 1.1, 8, 0.32);
    solid(button, new MeshPhysicalMaterial({ color: colourOf("--chart-main"), roughness: 0.3, clearcoat: 1 }), -2.26, 2.62);
    solid(button, new MeshPhysicalMaterial({ color: colourOf("--chart-neutral"), roughness: 0.3, clearcoat: 1 }), 2.26, 2.34);
    this.scene.add(this.clock, this.works.wide.group, this.works.tall.group);
  }
  protected fit() { return { reach: 5.05, far: 30 }; }
  enter() {
    this.since = 0;
    this.dials[1]!.show(0.62);
  }
  protected play(seconds: number, glance: Glance) {
    // The time runs out, stays out long enough to read the card, and is wound up again.
    this.since = (this.since + seconds) % 12;
    this.dials[0]!.show(0.62 - 0.55 * (ease.inOut(clamp((this.since - 0.8) / 3.4)) - ease.inOut(clamp((this.since - 10.4) / 1.6))));
    const wide = this.aspect >= 1;
    this.works.wide.group.visible = wide;
    this.works.tall.group.visible = !wide;
    this.works[wide ? "wide" : "tall"].turn(this.time * 0.14);
    this.look.set(0, 0.5, 0); // so its foot is hidden, and it seems to stand behind the card
    this.orbit(-0.12 + glance.x * 0.1, 0.16 + glance.y * 0.04, 30);
  }
}
/** One wheel: how many teeth, what colour, and at which angle it sits against the wheel before it (or one it names). The first says where it stands. */
interface Wheel { teeth: number; colour: string; at: [x: number, y: number] | { angle: number; on: number } }
const [VIOLET, ROSE, PEARL, NIGHT] = ["#5a54c9", "#e0709f", "#f6f3ff", "#2a2666"];
const WIDE_WORKS: Wheel[] = [
  // Low enough that its teeth stay clear of "Skip the tour".
  { teeth: 23, colour: VIOLET, at: [8.9, -1.7] },
  { teeth: 15, colour: ROSE, at: { angle: 145, on: 0 } },
  { teeth: 18, colour: NIGHT, at: { angle: -76, on: 0 } },
  { teeth: 13, colour: ROSE, at: { angle: 190, on: 2 } },
  { teeth: 16, colour: PEARL, at: { angle: 172, on: 3 } },
  { teeth: 22, colour: VIOLET, at: { angle: 207, on: 4 } },
  { teeth: 12, colour: NIGHT, at: { angle: 172, on: 5 } },
];
const TALL_WORKS: Wheel[] = [
  { teeth: 20, colour: VIOLET, at: [5.4, -17.5] },
  { teeth: 12, colour: ROSE, at: { angle: 172, on: 0 } },
  { teeth: 17, colour: PEARL, at: { angle: 188, on: 1 } },
];
/** The size of a tooth. Wheels only fit together if theirs are the same. */
const TOOTH = 0.52;
const TURN = Math.PI * 2;

function wheelShape(teeth: number) {
  const round = (teeth * TOOTH) / 2;
  const [tip, foot, pitch] = [round + TOOTH * 0.8, round - TOOTH, TURN / teeth];
  const shape = new Shape();
  for (let tooth = 0; tooth < teeth; tooth++) {
    for (const [far, side] of [[foot, -0.29], [tip, -0.15], [tip, 0.15], [foot, 0.29]] as const) {
      const angle = (tooth + side) * pitch;
      if (tooth === 0 && side === -0.29) shape.moveTo(Math.cos(angle) * far, Math.sin(angle) * far);
      else shape.lineTo(Math.cos(angle) * far, Math.sin(angle) * far);
    }
  }
  const [hub, rim, spokes] = [round * 0.34, foot - 0.62, teeth > 20 ? 6 : 5];
  if (rim - hub > 0.8) {
    for (let nth = 0; nth < spokes; nth++) {
      const [from, to] = [((nth + 0.13) / spokes) * TURN, ((nth + 0.87) / spokes) * TURN];
      const gap = new Path();
      gap.absarc(0, 0, rim, from, to, false);
      gap.absarc(0, 0, hub, to, from, true);
      gap.closePath();
      shape.holes.push(gap);
    }
  }
  return new ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 3, curveSegments: 20 });
}

/** A train of wheels, each driven by another. The first is turned, and the rest follow from their teeth. */
class Works {
  readonly group = new Group();
  private readonly wheels: { mesh: Mesh; teeth: number; by: number; angle: number }[] = [];

  constructor(plan: Wheel[]) {
    for (const { teeth, colour, at } of plan) {
      const mesh = new Mesh(wheelShape(teeth), new MeshPhysicalMaterial({ color: colour, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.14 }));
      mesh.castShadow = mesh.receiveShadow = true;
      const pin = new Mesh(new SphereGeometry(0.46, 28, 18).scale(1, 1, 0.55), new MeshPhysicalMaterial({ color: colour === PEARL ? VIOLET : PEARL, roughness: 0.3, clearcoat: 1 }));
      pin.position.z = 0.78;
      mesh.add(pin);
      if (Array.isArray(at)) {
        mesh.position.set(...at, 0);
        this.wheels.push({ mesh, teeth, by: -1, angle: 0 });
      } else {
        const driver = this.wheels[at.on]!;
        const angle = MathUtils.degToRad(at.angle);
        const apart = ((teeth + driver.teeth) * TOOTH) / 2;
        mesh.position.copy(driver.mesh.position).add(new Vector3(Math.cos(angle) * apart, Math.sin(angle) * apart, 0));
        this.wheels.push({ mesh, teeth, by: at.on, angle });
      }
      this.group.add(mesh);
    }
    this.group.position.z = -5;
  }
  turn(first: number) {
    for (const { mesh, teeth, by, angle } of this.wheels) {
      const driver = this.wheels[by];
      // Where the two meet, a tooth of one must face a gap of the other.
      mesh.rotation.z = driver ? angle + Math.PI - Math.PI / teeth + ((angle - driver.mesh.rotation.z) * driver.teeth) / teeth : first;
    }
  }
}

/** One face of the clock. The coloured ring is the time that is left, and the hand carries it to nothing at twelve. */
class Dial {
  readonly group = new Group();
  private readonly hand = new Group();
  private readonly flag = new Group();
  private readonly left: RingGeometry;

  constructor(colour: string, red: string) {
    const flat = (shape: BufferGeometry, material: Material, z: number) => {
      const mesh = new Mesh(shape, material);
      mesh.position.z = z;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    const inks = new MeshStandardMaterial({ color: "#1c1a40", roughness: 0.4 });
    flat(new CircleGeometry(SIZE, 72), new MeshStandardMaterial({ color: "#f1f2ff", roughness: 0.6, emissive: "#ffffff", emissiveIntensity: 0.16 }), 0);
    flat(new TorusGeometry(SIZE + 0.03, 0.09, 18, 96), new MeshPhysicalMaterial({ color: "#cfc8f4", roughness: 0.22, clearcoat: 1 }), 0.04).castShadow = true;
    this.left = new RingGeometry(SIZE * 0.58, SIZE * 0.9, SLICES, 1, Math.PI / 2, Math.PI * 2);
    flat(this.left, new MeshBasicMaterial({ color: colour }), 0.012);
    for (let hour = 0; hour < 12; hour++) {
      const tick = flat(new RoundedBoxGeometry(0.05, hour % 3 === 0 ? 0.3 : 0.17, 0.02, 1, 0.01), inks, 0.03);
      const angle = (hour / 12) * Math.PI * 2;
      tick.position.set(Math.sin(angle) * SIZE * 0.79, Math.cos(angle) * SIZE * 0.79, 0.03);
      tick.rotation.z = -angle;
    }
    this.hand.position.z = 0.18;
    const needle = new Mesh(new RoundedBoxGeometry(0.1, SIZE * 1.12, 0.06, 2, 0.03), inks);
    needle.position.y = SIZE * 0.38;
    needle.castShadow = true;
    this.hand.add(needle);
    this.group.add(this.hand);
    flat(new CylinderGeometry(0.19, 0.19, 0.2, 32).rotateX(Math.PI / 2), inks, 0.16);
    // The little flag hangs beside twelve. The hand lifts it in the last minutes, and lets it fall when time is up.
    this.flag.position.set(-0.06, SIZE * 0.9, 0.12);
    const cloth = new Mesh(new RoundedBoxGeometry(0.11, 0.52, 0.03, 1, 0.01), new MeshBasicMaterial({ color: red }));
    cloth.position.y = -0.26;
    this.flag.add(cloth);
    this.group.add(this.flag);
  }
  /** "left" is the share of the time that is left. */
  show(left: number) {
    this.left.setDrawRange(0, Math.round(left * SLICES) * 6);
    this.hand.rotation.z = left * Math.PI * 2;
    this.flag.rotation.z = -1.1 * clamp(1 - left / 0.14);
  }
}
const SIZE = 1.84;
const SLICES = 360;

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
    // Berry and cream, so it isn't the first slide's board again.
    this.board = new Board({ ...boardColours(colourOf, "#2a0b1c"), light: "#f7e7de", dark: "#7d3f60", wrong: "#ff4f6d" }, { labels: true });
    const floor = shadowFloor(80, 0.4);
    floor.position.y = -1.6;
    const light = pool("#b85a86", 46, 0.34);
    light.position.y = -1.7;
    this.lights({ key: 3.4, rim: "#ff9cc4", span: 11 });
    this.bits = new InstancedMesh(new RoundedBoxGeometry(0.3, 0.3, 0.3, 2, 0.05), new MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1 }), this.flying.length);
    const paints = ["--mark", "--board-light", "--board-dark", "--moved-on-light", "--verdict-right"].map((name) => new Color(colourOf(name)));
    this.flying.forEach((_, index) => this.bits.setColorAt(index, paints[index % paints.length]!));
    this.bits.visible = false;
    this.bits.frustumCulled = false;
    this.scene.add(light, floor, this.board.group, this.bits);
  }
  protected fit() { return { reach: 6.85, far: 27 }; }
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

/** One of the games in the hall: which position it has reached, how far the last move has got, and when the next one comes. */
interface Table { at: number; from: number; share: number; wait: number }

/**
 * Slide 5: a hall full of people's games. The camera travels over the boards, comes down to one of them, stays for a few moves and
 * climbs again. Each game is Morphy's, at its own moment.
 */
export class HallView extends View {
  private readonly hall = new Object3D();
  private readonly men: Journey[];
  private readonly moments: number;
  /** Nearest row first. When a row has gone past, a new one joins at the far end. */
  private tables: Table[];
  private readonly spare = new Object3D();
  private readonly near = new Map<string, InstancedMesh>();
  private readonly far = new Map<string, InstancedMesh>();
  private readonly spots: InstancedMesh;
  /** Which copy of its letter each piece is: the third white pawn, and so on. */
  private readonly nth: number[];
  private gone = 0;
  /** How far the rows have come, how much of this visit is over, and how close the camera is (0 to 1). */
  private past = 0;
  private visit = 0;
  private close = 0;
  private guest = { column: 6, row: 2 };
  private side = 1;

  constructor(colourOf: ColourOf, script: Script) {
    super(colourOf);
    this.scene.fog = new Fog(this.story, 62, 168);
    this.lights({ key: 2.3, rim: "#cfc8ff", rimPower: 2.4, fill: 0.9, span: 48, from: new Vector3(-16, 24, 4) });
    this.moments = script.fens.length;
    this.men = journeys(script.fens);
    this.tables = Array.from({ length: IN_ROW * ROWS }, () => this.sitDown());
    const counts = new Map<string, number>();
    this.nth = this.men.map(({ letter }) => { const count = counts.get(letter) ?? 0; counts.set(letter, count + 1); return count; });

    const wide = SQUARE * 8;
    const many = (shape: BufferGeometry, material: Material, count: number, shadows: boolean) => {
      const mesh = new InstancedMesh(shape, material, count);
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.hall.add(mesh);
      return mesh;
    };
    const frames = many(new RoundedBoxGeometry(wide + 1, 0.6, wide + 1, 2, 0.16), new MeshPhysicalMaterial({ color: "#2b2768", roughness: 0.35, clearcoat: 1 }), this.tables.length, true);
    const tops = many(new PlaneGeometry(wide, wide).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: checks(colourOf("--board-light"), colourOf("--board-dark")), roughness: 0.45 }), this.tables.length, false);
    this.tables.forEach((_, table) => {
      const { x, z } = this.place(table);
      this.put(frames, table, x, -0.3, z);
      this.put(tops, table, x, 0.02, z);
    });
    const [white, black] = [pearl(), ink()];
    for (const [letter, count] of counts) {
      const kind = letter.toLowerCase() as Kind;
      const material = letter === kind ? black : white;
      this.near.set(letter, many(wholeShape(kind, "plain"), material, count * IN_ROW * NEAR_ROWS, true));
      this.far.set(letter, many(wholeShape(kind, "far"), material, count * IN_ROW * (ROWS - NEAR_ROWS), false));
    }
    this.spots = many(new PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), shade(), this.men.length * this.tables.length, false);
    const floor = shadowFloor(400, 0.3);
    floor.position.y = -0.6;
    this.scene.add(this.hall, floor);
    this.setOut();
  }
  private sitDown(): Table {
    const at = Math.floor(Math.random() * (this.moments - 1));
    return { at, from: at, share: 1, wait: Math.random() * 6 };
  }
  /** Every other board is turned round. Counting the rows that have gone keeps each one as it was when it moves up. */
  private place(table: number) {
    const [column, row] = [table % IN_ROW, Math.floor(table / IN_ROW)];
    return { x: (column - (IN_ROW - 1) / 2 - 1.5) * BESIDE, z: 30 - row * ROW, side: (column + row + this.gone) % 2 === 0 ? 1 : -1 };
  }
  private put(mesh: InstancedMesh, index: number, x: number, y: number, z: number, turn = 0, size = 1) {
    this.spare.position.set(x, y, z);
    this.spare.rotation.set(0, turn, 0);
    this.spare.scale.setScalar(size);
    this.spare.updateMatrix();
    mesh.setMatrixAt(index, this.spare.matrix);
  }
  /** Puts every piece of one game where it is right now. */
  private setTable(table: number) {
    const { at, from, share } = this.tables[table]!;
    const { x, z, side } = this.place(table);
    const near = table < IN_ROW * NEAR_ROWS;
    const [first, count] = near ? [0, IN_ROW * NEAR_ROWS] : [IN_ROW * NEAR_ROWS, IN_ROW * (ROWS - NEAR_ROWS)];
    const along = ease.inOut(share);
    this.men.forEach(({ letter, squares }, man) => {
      const [was, is] = [squares[from] ?? null, squares[at] ?? null];
      let size = is ? 1 : 0;
      const spot = spotOn(is ?? was ?? "a1");
      let high = 0;
      if (was !== is && share < 1) {
        if (!was || !is) size = is ? along : 1 - along;
        else if (at === 0) { size = Math.abs(1 - 2 * along); if (along < 0.5) spot.copy(spotOn(was)); } // setting up again
        else { spot.lerpVectors(spotOn(was), spot, along); high = Math.sin(Math.PI * along) * 1.2; }
      }
      const [atX, atZ] = [x + spot.x * side, z + spot.z * side];
      this.put((near ? this.near : this.far).get(letter)!, this.nth[man]! * count + table - first, atX, 0.02 + high, atZ, turnOf(letter) + (side < 0 ? Math.PI : 0), 0.84 * size);
      this.put(this.spots, man * this.tables.length + table, atX, 0.035, atZ, 0, size / (1 + high * 0.5));
    });
  }
  private setOut() {
    this.tables.forEach((_, table) => this.setTable(table));
    this.send();
  }
  private send() { for (const mesh of [...this.near.values(), ...this.far.values(), this.spots]) mesh.instanceMatrix.needsUpdate = true; }
  enter() { /* the hall was busy before you walked in */ }
  protected play(seconds: number, glance: Glance) {
    const visited = this.tables[this.guest.row * IN_ROW + this.guest.column];
    if (visited && this.close > 0.5) visited.wait = Math.min(visited.wait, 1.4); // they play on while you watch
    let moved = false;
    this.tables.forEach((table, nth) => {
      table.wait -= seconds;
      if (table.wait <= 0) {
        table.from = table.at;
        table.at = (table.at + 1) % this.moments;
        table.share = 0;
        table.wait = 1.6 + Math.random() * 5;
      }
      if (table.share === 1) return;
      table.share = clamp(table.share + seconds / 0.9);
      this.setTable(nth);
      moved = true;
    });
    if (moved) this.send();
    this.visit += seconds / VISIT;
    if (this.visit >= 1) {
      this.visit -= 1;
      this.side = -this.side;
      this.guest = { column: this.side > 0 ? 8 : 7, row: this.rowNear(-14) };
    }
    this.close = ease.inOut(clamp((this.visit - 0.18) / 0.3)) - ease.inOut(clamp((this.visit - 0.74) / 0.26));
    // The rows glide past, slower when we are close. Each time one has gone, everyone moves up a row, so it never ends and nobody sees the join.
    this.past += seconds * MathUtils.lerp(3, 0.5, this.close);
    if (this.past >= ROW) {
      this.past -= ROW;
      this.gone += 1;
      this.guest.row -= 1;
      this.tables = [...this.tables.slice(IN_ROW), ...Array.from({ length: IN_ROW }, () => this.sitDown())];
      this.setOut();
    }
    this.hall.position.z = this.past;
    const guest = this.place(this.guest.row * IN_ROW + this.guest.column);
    this.look.set(0, 3, -6).lerp(this.goal.set(guest.x, 0.6, guest.z + this.past), this.close);
    this.orbit(0.42 + this.close * this.side * 0.3 + Math.sin(this.time * 0.08) * 0.08 + glance.x * 0.04, 0.46 + this.close * 0.16 + glance.y * 0.02, MathUtils.lerp(60, 31, this.close));
  }
  private readonly goal = new Vector3();
  /** The row that is nearest to this place at the moment. */
  private rowNear(z: number) { return Math.round((30 + this.past - z) / ROW); }
  // Up close, the board we visit sits low on the screen, below the words.
  protected fit(area: Area): ReturnType<View["fit"]> { return { reach: 27 * clamp(area.width / area.height / 1.8, 0.42, 1.3), far: 60, at: [0.5, 0.5 + this.close * 0.2] }; }
}
const [IN_ROW, ROWS, NEAR_ROWS, BESIDE, ROW] = [14, 10, 3, 14.6, 19];
/** Seconds from one board to the next. */
const VISIT = 19;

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
    this.board = new Board(boardColours(colourOf, "#1f1d4a"), { gilded: true });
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
