import type { Place } from "@chess-hub/shared";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

type Pin = Pick<Place, "id" | "name" | "lat" | "lng" | "status">;
interface Props {
  places: Pin[];
  selected?: number | null;
  onSelect?(id: number): void;
  /** When given, a click on the map moves the pin. Used by the editing page. */
  onPick?(lat: number, lng: number): void;
  label?: string;
}
const GLASGOW: L.LatLngTuple = [55.8642, -4.2518];

/** Plain Leaflet. React owns the box, Leaflet owns everything inside it. */
export default function PlaceMap({ places, selected = null, onSelect, onPick, label = "Map of places to play chess" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pins = useRef(new Map<number, L.Marker>());
  // The newest handlers, so changing one doesn't rebuild the map.
  const handlers = useRef({ onSelect, onPick });
  useEffect(() => { handlers.current = { onSelect, onPick }; });

  useEffect(() => {
    const made = L.map(box.current!, { scrollWheelZoom: false }).setView(GLASGOW, 12);
    // The credit is a condition of using OpenStreetMap. It goes at the top because the bottom of a tall map can be off the screen.
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(made);
    made.attributionControl.setPosition("topright").setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    made.on("click", ({ latlng }) => handlers.current.onPick?.(Number(latlng.lat.toFixed(5)), Number(latlng.lng.toFixed(5))));
    const resized = new ResizeObserver(() => made.invalidateSize());
    resized.observe(box.current!);
    map.current = made;
    return () => { resized.disconnect(); made.remove(); map.current = null; };
  }, []);

  // Text, so the pins are only rebuilt when something about them really changed.
  const shown = JSON.stringify(places.map(({ id, name, lat, lng, status }) => ({ id, name, lat, lng, status })));
  useEffect(() => {
    const onto = map.current!;
    const list = JSON.parse(shown) as Pin[];
    for (const place of list) {
      const pin = L.marker([place.lat, place.lng], {
        title: place.name, alt: place.name, riseOnHover: true, keyboard: true,
        icon: L.divIcon({ className: `map-pin${place.status === "draft" ? " draft" : ""}`, iconSize: [28, 28], iconAnchor: [14, 28] }),
      }).addTo(onto);
      pin.on("click", () => handlers.current.onSelect?.(place.id));
      pins.current.set(place.id, pin);
    }
    if (list.length > 0) onto.fitBounds(L.latLngBounds(list.map((place) => [place.lat, place.lng])), { padding: [36, 36], maxZoom: 15, animate: false });
    const made = pins.current;
    return () => { for (const pin of made.values()) pin.remove(); made.clear(); };
  }, [shown]);

  useEffect(() => {
    for (const [id, pin] of pins.current) {
      pin.getElement()?.toggleAttribute("data-selected", id === selected);
      pin.setZIndexOffset(id === selected ? 1000 : 0);
      if (id === selected && !map.current!.getBounds().pad(-0.1).contains(pin.getLatLng())) map.current!.panTo(pin.getLatLng());
    }
  }, [selected, shown]);

  return <div ref={box} className="place-map" role="region" aria-label={label} data-picking={Boolean(onPick)} />;
}
