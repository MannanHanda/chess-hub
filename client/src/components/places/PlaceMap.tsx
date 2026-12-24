import { googleMapsUrl, type Place } from "@chess-hub/shared";
import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { mapStyle } from "./mapStyle.ts";

// MapLibre looks for its worker beside its own file, and Vite moves that file. So we say where it is.
maplibre.setWorkerUrl(workerUrl);

type Pin = Pick<Place, "id" | "name" | "lat" | "lng" | "status"> & { address?: string };
interface Props {
  places: Pin[];
  selected?: number | null;
  onSelect?(id: number): void;
  /** When given, a click on the map moves the pin. Used by the editing page. */
  onPick?(lat: number, lng: number): void;
  label?: string;
}
const GLASGOW: [number, number] = [-4.2518, 55.8642]; // MapLibre puts longitude first

/** The small box over a clicked pin. MapLibre places it, so it is plain HTML. Text is set as text, never as HTML. */
function pinBox({ name, address }: Pin) {
  const box = document.createElement("div");
  const title = Object.assign(document.createElement("strong"), { textContent: name });
  const where = Object.assign(document.createElement("span"), { textContent: address });
  const link = Object.assign(document.createElement("a"), { className: "link", href: googleMapsUrl(address!), target: "_blank", rel: "noreferrer", textContent: "Open in Google Maps" });
  box.append(title, where, link);
  return box;
}

/** React owns the box, MapLibre owns everything inside it. */
export default function PlaceMap({ places, selected = null, onSelect, onPick, label = "Map of places to play chess" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibre.Map | null>(null);
  const pins = useRef(new Map<number, maplibre.Marker>());
  const [broken, setBroken] = useState(false);
  // The newest handlers, so changing one doesn't rebuild the map.
  const handlers = useRef({ onSelect, onPick });
  useEffect(() => { handlers.current = { onSelect, onPick }; });

  useEffect(() => {
    let made: maplibre.Map;
    try {
      made = new maplibre.Map({
        container: box.current!, style: mapStyle(), center: GLASGOW, zoom: 11, maxZoom: 18, attributionControl: false,
        cooperativeGestures: true, // one finger or a plain wheel scrolls the page, not the map
        dragRotate: false, pitchWithRotate: false,
      });
    } catch { return setBroken(true); } // no WebGL: the list beside the map still has everything
    made.touchZoomRotate.disableRotation();
    made.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-left");
    // The credit is a condition of using the map. At the top, because the bottom of a tall map can be off the screen.
    made.addControl(new maplibre.AttributionControl({ compact: false }), "top-right");
    made.on("click", ({ lngLat }) => handlers.current.onPick?.(Number(lngLat.lat.toFixed(5)), Number(lngLat.lng.toFixed(5))));
    const repaint = () => made.setStyle(mapStyle());
    const theme = new MutationObserver(repaint);
    theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    const computer = matchMedia("(prefers-color-scheme: dark)");
    computer.addEventListener("change", repaint);
    map.current = made;
    return () => { theme.disconnect(); computer.removeEventListener("change", repaint); made.remove(); map.current = null; };
  }, []);

  // Text, so the pins are only rebuilt when something about them really changed.
  const shown = JSON.stringify(places.map(({ id, name, lat, lng, status, address }) => ({ id, name, lat, lng, status, address })));
  useEffect(() => {
    const onto = map.current;
    if (!onto) return;
    const list = JSON.parse(shown) as Pin[];
    const popup = new maplibre.Popup({ offset: 34, maxWidth: "16rem", className: "map-box" });
    const around = new maplibre.LngLatBounds();
    for (const place of list) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `map-pin${place.status === "draft" ? " draft" : ""}`;
      button.title = place.name;
      button.addEventListener("click", (event) => { event.stopPropagation();
        handlers.current.onSelect?.(place.id);
        if (place.address) popup.setLngLat([place.lng, place.lat]).setDOMContent(pinBox(place)).addTo(onto);
      });
      const pin = new maplibre.Marker({ element: button, anchor: "bottom" }).setLngLat([place.lng, place.lat]).addTo(onto);
      button.setAttribute("aria-label", place.name); // after MapLibre has added its own
      pins.current.set(place.id, pin);
      around.extend([place.lng, place.lat]);
    }
    if (list.length > 0) onto.fitBounds(around, { padding: 44, maxZoom: 14.5, animate: false });
    const made = pins.current;
    return () => { popup.remove(); for (const pin of made.values()) pin.remove(); made.clear(); };
  }, [shown]);

  useEffect(() => {
    for (const [id, pin] of pins.current) {
      pin.getElement().toggleAttribute("data-selected", id === selected);
      if (id === selected && !map.current!.getBounds().contains(pin.getLngLat())) map.current!.panTo(pin.getLngLat());
    }
  }, [selected, shown]);

  return (
    <div className="place-map" role="region" aria-label={label} data-picking={Boolean(onPick)}>
      <div ref={box} className="place-map-box" />
      {broken && <p className="place-map-off">This browser can't draw the map. Every place is still in the list.</p>}
    </div>
  );
}
