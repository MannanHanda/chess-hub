import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";
import { isDark } from "../../theme.ts";


const light = { ground: "#f3f1fb", green: "#dfeadf", water: "#c3d3f2", street: "#ffffff", road: "#ffffff", bigRoad: "#d6d0f0", edge: "#dcd8ee", text: "#4d4b78", halo: "#f3f1fb" };
const dark = { ground: "#191a35", green: "#1c2c37", water: "#23365f", street: "#282a50", road: "#32345f", bigRoad: "#474982", edge: "#282a50", text: "#b9b8de", halo: "#191a35" };

const oneOf = (...classes: string[]): ExpressionSpecification => ["in", ["coalesce", ["get", "class"], ""], ["literal", classes]];
const aboveGround: ExpressionSpecification = ["!=", ["coalesce", ["get", "brunnel"], ""], "tunnel"];
const wider = (from: number, to: number): ExpressionSpecification => ["interpolate", ["exponential", 1.6], ["zoom"], 10, from, 17, to];

/**
 * Our own map, drawn from OpenFreeMap's free tiles. The idea and the layer list come from
 * the base map in glasgow-casefiles, in this app's colours and without the 3D city.
 */
export function mapStyle(): StyleSpecification {
  const colour = isDark() ? dark : light;
  const from = (layer: string) => ({ source: "openmaptiles", "source-layer": layer });
  const round = { "line-cap": "round", "line-join": "round" } as const;
  const words = { "text-color": colour.text, "text-halo-color": colour.halo, "text-halo-width": 1.4 };
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: { openmaptiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
    layers: [
      { id: "ground", type: "background", paint: { "background-color": colour.ground } },
      { id: "green", type: "fill", ...from("landcover"), filter: oneOf("grass", "wood"), paint: { "fill-color": colour.green } },
      { id: "parks", type: "fill", ...from("landuse"), filter: oneOf("pitch", "cemetery", "playground"), paint: { "fill-color": colour.green } },
      { id: "water", type: "fill", ...from("water"), paint: { "fill-color": colour.water } },
      { id: "rivers", type: "line", ...from("waterway"), filter: oneOf("river", "canal"), paint: { "line-color": colour.water, "line-width": wider(1, 7) } },
      { id: "streets", type: "line", ...from("transportation"), minzoom: 12.5, filter: ["all", oneOf("minor"), aboveGround], layout: round, paint: { "line-color": colour.street, "line-width": wider(0.4, 9) } },
      { id: "road-edges", type: "line", ...from("transportation"), filter: ["all", oneOf("motorway", "trunk", "primary", "secondary", "tertiary"), aboveGround], layout: round, paint: { "line-color": colour.edge, "line-width": wider(1.4, 14) } },
      { id: "roads", type: "line", ...from("transportation"), filter: ["all", oneOf("secondary", "tertiary"), aboveGround], layout: round, paint: { "line-color": colour.road, "line-width": wider(0.7, 11) } },
      { id: "big-roads", type: "line", ...from("transportation"), filter: ["all", oneOf("motorway", "trunk", "primary"), aboveGround], layout: round, paint: { "line-color": colour.bigRoad, "line-width": wider(1.2, 13) } },
      { id: "street-names", type: "symbol", ...from("transportation_name"), minzoom: 13.5, layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12 }, paint: words },
      { id: "river-names", type: "symbol", ...from("waterway"), minzoom: 11, filter: oneOf("river", "canal"), layout: { "symbol-placement": "line", "symbol-spacing": 500, "text-field": ["get", "name"], "text-font": ["Noto Sans Italic"], "text-size": 13 }, paint: words },
      { id: "areas", type: "symbol", ...from("place"), minzoom: 9, filter: oneOf("suburb", "town", "village"), layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": ["interpolate", ["linear"], ["zoom"], 10, 11, 15, 16], "symbol-sort-key": ["get", "rank"] }, paint: words },
      { id: "city", type: "symbol", ...from("place"), maxzoom: 11.5, filter: oneOf("city"), layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 18 }, paint: words },
    ],
  };
}
