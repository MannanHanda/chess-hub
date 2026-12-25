import {
  BackSide, Color, Mesh, MeshBasicMaterial, NeutralToneMapping, PCFShadowMap, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry, Vector2, WebGLRenderer, type Texture,
} from "three";
import { clamp } from "./motion.ts";
import { ClockView, GameView, HallView, PuzzleView, SeaView, StartView, type Area, type ColourOf, type Glance, type Script, type View } from "./views.ts";

export type { PuzzleView } from "./views.ts";
export type { GameView } from "./views.ts";
export type { Script } from "./views.ts";

/** Which scene goes behind which slide, and the slide's tone, so colours come from the same place as the page's. */
const plan = {
  hello: { tone: "violet", make: (colourOf: ColourOf, script: Script) => new GameView(colourOf, script) },
  games: { tone: "ink", make: (colourOf: ColourOf, script: Script) => new SeaView(colourOf, script) },
  patterns: { tone: "lilac", make: (colourOf: ColourOf) => new ClockView(colourOf) },
  again: { tone: "plum", make: (colourOf: ColourOf) => new PuzzleView(colourOf) },
  play: { tone: "violet", make: (colourOf: ColourOf, script: Script) => new HallView(colourOf, script) },
  start: { tone: "ink", make: (colourOf: ColourOf, script: Script) => new StartView(colourOf, script) },
} satisfies Record<string, { tone: string; make(colourOf: ColourOf, script: Script): View }>;
type Slide = keyof typeof plan;
const isSlide = (id: string): id is Slide => id in plan;

/** How long one slide takes to cover the last. The page's own words use the same time and curve, in story.css. */
const TURN_SECONDS = 0.72;
/** The curve cubic-bezier(0.7, 0, 0.2, 1), found by halving. */
function turnCurve(share: number) {
  let [low, high] = [0, 1];
  const along = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  for (let step = 0; step < 18; step++) {
    const middle = (low + high) / 2;
    if (along(middle, 0.7, 0.2) < share) low = middle; else high = middle;
  }
  return along(low, 0, 1);
}

/** A photo studio nobody sees: big soft lamps, only there to be reflected in the pieces. */
function studio(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  room.add(new Mesh(new SphereGeometry(20, 24, 16), new MeshBasicMaterial({ color: "#4b4780", side: BackSide })));
  const lamp = (colour: string, power: number, wide: number, high: number, x: number, y: number, z: number) => {
    const mesh = new Mesh(new PlaneGeometry(wide, high), new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(power) }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  lamp("#ffffff", 7, 12, 8, -5, 13, 4);
  lamp("#cfc8ff", 5, 3, 14, -14, 3, -3);
  lamp("#ffb3d6", 5, 3, 14, 13, 4, -6);
  lamp("#ffffff", 3, 16, 2, 0, 5, 15);
  const maker = new PMREMGenerator(renderer);
  const { texture } = maker.fromScene(room, 0.02);
  maker.dispose();
  return texture;
}

/** One canvas behind the whole tour. It keeps a scene for every slide, and draws two side by side while a page turns. */
export class Stage {
  private readonly host: HTMLElement;
  private readonly script: Script;
  private readonly renderer: WebGLRenderer;
  private readonly light: Texture;
  private readonly views = new Map<Slide, View>();
  private readonly areas = new Map<Slide, Area>();
  private readonly size = new Vector2(1, 1);
  private readonly glance: Glance = { x: 0, y: 0, atX: 0, atY: 0, here: false };
  private readonly watcher: ResizeObserver;
  private now: Slide | null = null;
  private before: Slide | null = null;
  private step = 1;
  private turned = 1;
  private window: HTMLElement | null = null;
  private frame = 0;
  /** A new scene to draw once out of sight. The first drawing is slow, as everything is sent to the graphics chip. */
  private rehearse: View | null = null;
  private last = 0;
  private sharp = Math.min(window.devicePixelRatio || 1, 2);
  private slow = 0;

  constructor(host: HTMLElement, script: Script, onFail: () => void) {
    this.host = host;
    this.script = script;
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setPixelRatio(this.sharp);
    this.light = studio(this.renderer);
    const canvas = this.renderer.domElement;
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); if (this.frame) onFail(); });
    host.append(canvas);
    this.watcher = new ResizeObserver(() => this.fit());
    this.watcher.observe(host);
    this.fit();
    addEventListener("pointermove", this.follow);
    this.frame = requestAnimationFrame(this.draw);
  }

  /** The place on the slide the scene should fill. Without one it has the whole screen, and if the page has hidden its place it isn't seen. */
  setWindow(element: HTMLElement | null) { this.window = element; }
  view(id: "again"): PuzzleView;
  view(id: "hello"): GameView;
  view(id: Slide): View;
  view(id: Slide): View {
    let view = this.views.get(id);
    if (!view) {
      const { tone, make } = plan[id];
      const probe = document.createElement("i");
      probe.dataset.tone = tone;
      this.host.append(probe);
      view = make((name) => { probe.style.color = `var(${name})`; return getComputedStyle(probe).color; }, this.script);
      probe.remove();
      view.scene.environment = this.light;
      view.scene.environmentIntensity = 0.42;
      this.views.set(id, view);
    }
    return view;
  }

  show(id: string, step: number) {
    if (!isSlide(id) || id === this.now) return;
    this.before = this.now;
    this.now = id;
    this.step = step;
    this.turned = this.before ? 0 : 1;
    this.view(id).enter();
    setTimeout(this.prepare, 2400);
  }
  /** Builds the other scenes one at a time while nothing much is happening, so turning the page doesn't wait. */
  private readonly prepare = () => {
    if (!this.frame) return;
    const next = (Object.keys(plan) as Slide[]).find((id) => !this.views.has(id));
    if (!next || this.turned < 1) return;
    const view = this.view(next);
    view.frame({ left: 0, top: 0, width: this.size.x, height: this.size.y }, this.size.x, this.size.y);
    void this.renderer.compileAsync(view.scene, view.camera).then(() => { this.rehearse = view; setTimeout(this.prepare, 300); });
  };

  private readonly follow = ({ clientX, clientY, pointerType }: PointerEvent) => {
    if (pointerType !== "mouse") return;
    this.glance.atX = (clientX / this.size.x) * 2 - 1;
    this.glance.atY = 1 - (clientY / this.size.y) * 2;
    this.glance.here = true;
  };
  private fit() {
    this.size.set(Math.max(1, this.host.clientWidth), Math.max(1, this.host.clientHeight));
    this.renderer.setSize(this.size.x, this.size.y, false);
  }

  private readonly draw = (time: number) => {
    this.frame = requestAnimationFrame(this.draw);
    const passed = (time - this.last) / 1000;
    const seconds = Math.min(passed, 0.05);
    this.last = time;
    this.keepUp(passed);
    if (!this.now) return;
    const ease = 1 - Math.exp(-seconds * 5);
    this.glance.x += (this.glance.atX - this.glance.x) * ease;
    this.glance.y += (this.glance.atY - this.glance.y) * ease;

    const { x: width, y: height } = this.size;
    const place = this.window?.isConnected ? this.window.getBoundingClientRect() : null;
    const hidden = place !== null && place.width === 0;
    this.areas.set(this.now, place && !hidden ? { left: place.left, top: place.top, width: place.width, height: place.height } : { left: hidden ? width * 3 : 0, top: 0, width, height });

    if (this.rehearse) { // into a single dot in the corner, which the real scene then covers
      this.renderer.setScissorTest(true);
      this.renderer.setScissor(0, 0, 1, 1);
      this.renderer.render(this.rehearse.scene, this.rehearse.camera);
      this.rehearse = null;
    }
    this.turned = Math.min(1, this.turned + seconds / TURN_SECONDS);
    const shown = this.before && this.turned < 1 ? turnCurve(this.turned) : 1;
    const edge = Math.round(width * shown);
    this.renderer.setScissorTest(shown < 1);
    if (this.before && shown < 1) {
      // The old scene keeps moving in the part that isn't covered yet.
      this.paint(this.before, seconds, this.step > 0 ? 0 : edge, width - edge);
    }
    this.paint(this.now, seconds, this.step > 0 ? width - edge : 0, edge);
  };
  private paint(id: Slide, seconds: number, left: number, across: number) {
    if (across <= 0) return;
    const { x: width, y: height } = this.size;
    const view = this.view(id);
    view.frame(this.areas.get(id) ?? { left: 0, top: 0, width, height }, width, height);
    view.camera.updateProjectionMatrix();
    view.update(seconds, this.glance);
    this.renderer.setScissor(left, 0, across, height);
    this.renderer.render(view.scene, view.camera);
  }
  /** If the machine can't keep up, draw fewer dots rather than fewer pictures. */
  private keepUp(seconds: number) {
    if (seconds > 0.25 || this.turned < 1) return; // a hidden tab, or two scenes at once
    this.slow = clamp(this.slow + (seconds > 1 / 40 ? 1 : -0.6), 0, 60);
    if (this.slow < 45 || this.sharp <= 0.75) return;
    this.slow = 0;
    this.sharp = Math.max(0.75, this.sharp - 0.35);
    this.renderer.setPixelRatio(this.sharp);
    this.fit();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.watcher.disconnect();
    removeEventListener("pointermove", this.follow);
    this.light.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // browsers allow only a few of these at once
    this.renderer.domElement.remove();
  }
}
