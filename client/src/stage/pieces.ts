import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, ConeGeometry, ExtrudeGeometry, LatheGeometry, Shape, SphereGeometry, SplineCurve, TubeGeometry,
  Vector2, Vector3,
} from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

/*
  A Staunton chess set made of code, first written for Mannan's 3D product page. Most pieces are turned, like on a real
  lathe: draw half an outline, then spin it. Each piece ends up as two shapes, its body and its trim, because each
  shape can only have one material. Sizes are in the units of that first set, where the king is about 3.8 tall.
*/

export type Kind = "k" | "q" | "r" | "b" | "n" | "p";
export interface Piece { body: BufferGeometry; trim: BufferGeometry }
type Part = keyof Piece;
type Point = [out: number, up: number];

/** How round things are: sides on the lathe, and how many points each curve gets compared with the finest. */
interface Detail { sides: number; bends: number }
const details = { fine: { sides: 56, bends: 1 }, plain: { sides: 16, bends: 0.36 }, far: { sides: 7, bends: 0.1 } } satisfies Record<string, Detail>;

/** Shorter than the first set, so tall pieces don't hide the squares behind them. */
const SQUASH = 0.9;
const mix = (a: number, b: number, share: number) => a + (b - a) * share;

class Workshop {
  private readonly parts: Record<Part, BufferGeometry[]> = { body: [], trim: [] };
  readonly detail: Detail;
  constructor(detail: Detail) { this.detail = detail; }

  add(part: Part, shape: BufferGeometry, x = 0, y = 0, z = 0) {
    const ready = shape.index ? shape : mergeVertices(shape);
    ready.deleteAttribute("uv");
    this.parts[part].push(ready.translate(x, y, z));
  }
  /** Each section is spun by itself, so the edge between two sections stays crisp. */
  turn(part: Part, ...sections: Vector2[][]) {
    for (const outline of sections) this.add(part, new LatheGeometry(outline, this.detail.sides));
  }
  line(points: Point[]) { return points.map(([out, up]) => new Vector2(out, up)); }
  curve(points: Point[], count = 18) {
    const smooth = new SplineCurve(this.line(points)).getPoints(Math.max(3, Math.round(count * this.detail.bends)));
    return smooth.map((point) => point.set(Math.max(point.x, 0), point.y));
  }
  ball(part: Part, size: number, x: number, y: number, z = 0) {
    const sides = Math.max(8, Math.round(this.detail.sides * 0.6));
    this.add(part, new SphereGeometry(size, sides, Math.round(sides * 0.7)), x, y, z);
  }
  /** A ring that sticks out, from radius "out" below to "above" on top. */
  collar(out: number, up: number, width: number, height: number, above = out) {
    this.turn("trim", this.curve([[out, up], [out + width, up + height * 0.2], [out + width + 0.02, up + height * 0.5], [out + width, up + height * 0.8], [above, up + height]]));
  }
  /** The base every piece shares. Gives back where the stem goes on. */
  foot(size: number, neck = 0.38): Point {
    const k = size / 0.72;
    const bell = (share: number) => size * mix(neck + 0.02, 0.82, share);
    this.turn("body",
      this.line([[0, 0], [size * 0.94, 0]]),
      this.curve([[size * 0.94, 0], [size, 0.05 * k], [size, 0.14 * k], [size * 0.93, 0.2 * k]]),
      this.line([[size * 0.93, 0.2 * k], [size * 0.82, 0.22 * k]]),
      this.curve([[bell(1), 0.22 * k], [bell(0.9), 0.34 * k], [bell(0.5), 0.5 * k], [bell(0.14), 0.6 * k], [bell(0), 0.66 * k]]));
    this.turn("trim", this.curve([
      [size * (neck + 0.02), 0.66 * k], [size * (neck + 0.12), 0.68 * k], [size * (neck + 0.14), 0.72 * k], [size * (neck + 0.12), 0.76 * k], [size * neck, 0.78 * k],
    ]));
    return [size * neck, 0.78 * k];
  }
  /** A tube along a bent line, thick or thin where we say, like modelling clay round a wire. "deep" is front to back, "wide" is side to side. */
  tube(part: Part, along: { at: Point; deep: number; wide: number }[]) {
    const wire = new CatmullRomCurve3(along.map(({ at: [x, y] }) => new Vector3(x, y, 0)));
    const rings = Math.max(8, Math.round(26 * this.detail.bends));
    const sides = Math.max(10, Math.round(this.detail.sides * 0.6));
    const spots: number[] = [];
    const faces: number[] = [];
    for (let ring = 0; ring <= rings; ring++) {
      const share = ring / rings;
      const place = share * (along.length - 1);
      const [one, two] = [along[Math.floor(place)]!, along[Math.min(along.length - 1, Math.floor(place) + 1)]!];
      const blend = place % 1;
      const round = Math.sqrt(Math.max(0, 1 - Math.max(0, (share - 0.86) / 0.14) ** 2)); // closes the far end like a fingertip
      const [deep, wide] = [mix(one.deep, two.deep, blend) * round, mix(one.wide, two.wide, blend) * round];
      const centre = wire.getPoint(share);
      const ahead = wire.getTangent(share);
      for (let side = 0; side < sides; side++) {
        const angle = (side / sides) * Math.PI * 2;
        spots.push(centre.x - ahead.y * deep * Math.cos(angle), centre.y + ahead.x * deep * Math.cos(angle), wide * Math.sin(angle));
        if (ring === rings) continue;
        const [a, b] = [ring * sides + side, ring * sides + ((side + 1) % sides)];
        faces.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    const shape = new BufferGeometry();
    shape.setIndex(faces);
    shape.setAttribute("position", new BufferAttribute(new Float32Array(spots), 3));
    shape.computeVertexNormals();
    this.add(part, shape);
  }
  finish(): Piece {
    const join = (part: Part) => mergeGeometries(this.parts[part])!.scale(1, SQUASH, 1);
    return { body: join("body"), trim: join("trim") };
  }
}

const makers: Record<Kind, (shop: Workshop) => void> = {
  k(shop) {
    const stem = shop.foot(0.72);
    shop.turn("body", shop.curve([stem, [0.21, 1.3], [0.185, 1.8], [0.21, 2.2], [0.27, 2.42]]));
    shop.collar(0.27, 2.42, 0.15, 0.15, 0.3);
    shop.collar(0.3, 2.57, 0.05, 0.09, 0.28);
    shop.turn("body",
      shop.curve([[0.28, 2.66], [0.3, 2.85], [0.37, 3.04], [0.44, 3.15]]),
      shop.line([[0.44, 3.15], [0.4, 3.19]]),
      shop.curve([[0.4, 3.19], [0.3, 3.26], [0.14, 3.31], [0, 3.33]]));
    shop.ball("trim", 0.075, 0, 3.36);
    // The cross: four arms that widen towards their ends.
    const cross = new Shape();
    const arm: Point[] = [[0.045, 0.045], [0.1, 0.2], [-0.1, 0.2], [-0.045, 0.045]];
    for (let turn = 0; turn < 4; turn++) {
      for (const [x, y] of arm) {
        const spot = new Vector2(x, y).rotateAround(new Vector2(), (turn * Math.PI) / 2);
        if (turn === 0 && x === 0.045) cross.moveTo(spot.x, spot.y); else cross.lineTo(spot.x, spot.y);
      }
    }
    shop.add("trim", new ExtrudeGeometry(cross, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: shop.detail.bends === 1 ? 3 : 1 }), 0, 3.6, -0.025);
  },
  q(shop) {
    const stem = shop.foot(0.68);
    shop.turn("body", shop.curve([stem, [0.2, 1.2], [0.175, 1.65], [0.2, 2], [0.25, 2.18]]));
    shop.collar(0.25, 2.18, 0.15, 0.15, 0.28);
    shop.collar(0.28, 2.33, 0.05, 0.09, 0.26);
    shop.turn("body",
      shop.curve([[0.26, 2.42], [0.27, 2.58], [0.33, 2.77], [0.42, 2.9]]),
      shop.line([[0.42, 2.9], [0.35, 2.92]]),
      shop.curve([[0.35, 2.92], [0.27, 3], [0.13, 3.06], [0, 3.08]]));
    for (let point = 0; point < 9; point++) {
      const angle = (point / 9) * Math.PI * 2;
      shop.ball("trim", 0.06, Math.cos(angle) * 0.4, 2.93, Math.sin(angle) * 0.4);
    }
    shop.ball("trim", 0.09, 0, 3.14);
  },
  b(shop) {
    const stem = shop.foot(0.6);
    shop.turn("body", shop.curve([stem, [0.17, 1], [0.15, 1.35], [0.18, 1.6], [0.22, 1.72]]));
    shop.collar(0.22, 1.72, 0.14, 0.15, 0.24);
    const hat = shop.curve([[0.24, 1.87], [0.3, 2], [0.31, 2.15], [0.24, 2.38], [0.1, 2.56], [0, 2.6]], 28);
    shop.turn("body", hat);
    // The cut in a bishop's hat, as a gold thread laid in a slanting line across it.
    const outAt = (height: number) => { const above = hat.findIndex(({ y }) => y >= height); const [a, b] = [hat[above - 1]!, hat[above]!]; return mix(a.x, b.x, (height - a.y) / (b.y - a.y)); };
    const thread = Array.from({ length: 15 }, (_, nth) => {
      const round = ((nth - 7) / 7) * 1.25;
      let height = 2.3;
      for (let again = 0; again < 8; again++) height = 2.12 + 1.15 * outAt(height) * Math.cos(round);
      return new Vector3(outAt(height) * Math.cos(round), height, outAt(height) * Math.sin(round));
    });
    shop.add("trim", new TubeGeometry(new CatmullRomCurve3(thread), shop.detail.bends === 1 ? 30 : 8, 0.022, shop.detail.bends === 1 ? 8 : 4));
    shop.ball("trim", 0.075, 0, 2.64);
  },
  r(shop) {
    const stem = shop.foot(0.62, 0.56);
    shop.turn("body", shop.curve([stem, [0.31, 1], [0.3, 1.3], [0.33, 1.5]]));
    shop.collar(0.33, 1.5, 0.12, 0.15, 0.36);
    shop.turn("body",
      shop.curve([[0.36, 1.65], [0.4, 1.72], [0.44, 1.8]]),
      shop.line([[0.44, 1.8], [0.44, 1.93]]), shop.line([[0.44, 1.93], [0.32, 1.93]]),
      shop.line([[0.32, 1.93], [0.32, 1.88]]), shop.line([[0.32, 1.88], [0, 1.88]]));
    const blocks = 6;
    const span = ((Math.PI * 2) / blocks) * 0.62;
    const block = new Shape();
    block.absarc(0, 0, 0.44, 0, span, false);
    block.absarc(0, 0, 0.32, span, 0, true);
    for (let nth = 0; nth < blocks; nth++) {
      const shape = new ExtrudeGeometry(block, { depth: 0.15, bevelEnabled: false, curveSegments: shop.detail.bends === 1 ? 10 : 3 });
      shop.add("body", shape.rotateX(-Math.PI / 2).rotateY((nth / blocks) * Math.PI * 2), 0, 1.93, 0);
    }
  },
  p(shop) {
    const stem = shop.foot(0.52);
    shop.turn("body", shop.curve([stem, [0.15, 0.8], [0.14, 1], [0.17, 1.15]]));
    shop.collar(0.17, 1.15, 0.12, 0.13, 0.18);
    shop.ball("body", 0.26, 0, 1.49);
  },
  /** Looks along +x. A neck, a head, a mane and two ears, pushed into each other. */
  n(shop) {
    const stem = shop.foot(0.64, 0.66);
    shop.turn("body", shop.curve([stem, [0.47, 0.72], [0.52, 0.76]]), shop.line([[0.52, 0.76], [0, 0.76]]));
    shop.tube("body", [
      { at: [0.02, 0.7], deep: 0.46, wide: 0.4 }, { at: [0.04, 1.02], deep: 0.42, wide: 0.33 }, { at: [-0.06, 1.38], deep: 0.36, wide: 0.27 },
      { at: [-0.1, 1.72], deep: 0.3, wide: 0.23 }, { at: [0, 2.04], deep: 0.24, wide: 0.19 }, { at: [0.08, 2.2], deep: 0.16, wide: 0.14 },
    ]);
    shop.tube("body", [
      { at: [-0.1, 1.98], deep: 0.2, wide: 0.16 }, { at: [0.12, 1.9], deep: 0.27, wide: 0.21 }, { at: [0.34, 1.74], deep: 0.23, wide: 0.18 },
      { at: [0.54, 1.58], deep: 0.165, wide: 0.135 }, { at: [0.7, 1.45], deep: 0.16, wide: 0.135 }, { at: [0.8, 1.37], deep: 0.12, wide: 0.11 },
    ]);
    const mane = new Shape();
    mane.moveTo(0.1, 2.36);
    mane.bezierCurveTo(-0.3, 2.42, -0.52, 2.06, -0.52, 1.7);
    mane.bezierCurveTo(-0.52, 1.34, -0.42, 1.16, -0.46, 0.84);
    mane.lineTo(-0.2, 0.84);
    mane.lineTo(-0.1, 2);
    mane.closePath();
    const fine = shop.detail.bends === 1;
    shop.add("body", new ExtrudeGeometry(mane, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.035, bevelSegments: fine ? 4 : 1, curveSegments: fine ? 16 : 5 }), 0, 0, -0.04);
    for (const side of [-1, 1]) {
      shop.add("body", new ConeGeometry(0.07, 0.26, fine ? 16 : 6).rotateZ(0.16).rotateX(side * 0.16), 0.02, 2.3, side * 0.11);
      shop.ball("trim", 0.034, 0.24, 1.93, side * 0.185);
    }
  },
};

const made = new Map<string, Piece>();
/** Each shape is made once and shared by every scene. */
export function pieceShape(kind: Kind, detail: keyof typeof details = "fine"): Piece {
  const name = `${kind} ${detail}`;
  let piece = made.get(name);
  if (!piece) {
    const shop = new Workshop(details[detail]);
    makers[kind](shop);
    made.set(name, piece = shop.finish());
  }
  return piece;
}
const joined = new Map<string, BufferGeometry>();
/** Body and trim in one, for drawing a piece many times over in one colour. */
export function wholeShape(kind: Kind, detail: keyof typeof details): BufferGeometry {
  const name = `${kind} ${detail}`;
  let shape = joined.get(name);
  if (!shape) {
    const { body, trim } = pieceShape(kind, detail);
    joined.set(name, shape = mergeGeometries([body, trim])!);
  }
  return shape;
}
export const kinds: Kind[] = ["k", "q", "r", "b", "n", "p"];
