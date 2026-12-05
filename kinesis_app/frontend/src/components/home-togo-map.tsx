"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJsonObject } from "geojson";
import type {
  LatLngBounds,
  Map as LeafletMap,
  Marker as LeafletMarker,
  Path,
  Polyline,
} from "leaflet";
import type { Ville } from "@/lib/types";
import togoRegions from "@/lib/togo-regions.json";

type CityCoordinate = {
  name: string;
  latitude: number;
  longitude: number;
};

type MapPlace = CityCoordinate & {
  city?: Ville;
};

type RoadRoute = {
  coordinates: [number, number][];
};

const CITY_COORDINATES: CityCoordinate[] = [
  { name: "Dapaong", latitude: 10.8595454, longitude: 0.2043122 },
  { name: "Mango", latitude: 10.3569681, longitude: 0.4770206 },
  { name: "Niamtougou", latitude: 9.766278, longitude: 1.108409 },
  { name: "Kara", latitude: 9.5488754, longitude: 1.1977453 },
  { name: "Bassar", latitude: 9.262042, longitude: 0.779027 },
  { name: "Tchamba", latitude: 8.8294049, longitude: 1.4734642 },
  { name: "Sokodé", latitude: 8.9874176, longitude: 1.1357852 },
  { name: "Sotouboua", latitude: 8.4847995, longitude: 0.9471545 },
  { name: "Badou", latitude: 7.583278, longitude: 0.607424 },
  { name: "Atakpamé", latitude: 7.5320603, longitude: 1.1219479 },
  { name: "Kpalimé", latitude: 6.9106565, longitude: 0.6323982 },
  { name: "Notsè", latitude: 6.9480199, longitude: 1.1703016 },
  { name: "Tsévié", latitude: 6.423115, longitude: 1.2104692 },
  { name: "Aného", latitude: 6.2288772, longitude: 1.5938066 },
  { name: "Lomé", latitude: 6.130419, longitude: 1.215829 },
];

const ROUTE_CACHE = new Map<string, RoadRoute>();
const CITY_LABEL_DIRECTIONS: Record<string, "left" | "right"> = {
  Dapaong: "left",
  Mango: "right",
  Niamtougou: "left",
  Kara: "right",
  Bassar: "right",
  Tchamba: "right",
  Sokodé: "left",
  Sotouboua: "right",
  Badou: "left",
  Atakpamé: "right",
  Kpalimé: "left",
  Notsè: "right",
  Tsévié: "left",
  Aného: "right",
  Lomé: "left",
};
const CITY_LABEL_VERTICAL_OFFSETS: Record<string, number> = {
  Tsévié: -9,
  Lomé: 9,
};
const MAJOR_CITY_NAMES = new Set([
  "Dapaong",
  "Mango",
  "Kara",
  "Sokodé",
  "Sotouboua",
  "Atakpamé",
  "Kpalimé",
  "Lomé",
]);
const REGION_LABELS: Record<string, string> = {
  Savanes: "Région des Savanes",
  Kara: "Région de la Kara",
  Centrale: "Région Centrale",
  Plateaux: "Région des Plateaux",
  Maritime: "Région Maritime",
};

function getRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function parseRouteResponse(value: unknown): RoadRoute | null {
  const response = getRecord(value);
  const routes = response?.routes;
  const route = Array.isArray(routes) ? getRecord(routes[0]) : null;
  const geometry = getRecord(route?.geometry);
  const rawCoordinates = geometry?.coordinates;

  if (response?.code !== "Ok" || !Array.isArray(rawCoordinates)) {
    return null;
  }

  const coordinates: [number, number][] = [];
  for (const point of rawCoordinates) {
    if (
      !Array.isArray(point) ||
      typeof point[0] !== "number" ||
      typeof point[1] !== "number"
    ) {
      return null;
    }
    coordinates.push([point[0], point[1]]);
  }

  if (coordinates.length < 2) return null;

  return { coordinates };
}

async function getRoadRoute(
  departure: MapPlace,
  arrival: MapPlace,
  signal: AbortSignal,
): Promise<RoadRoute> {
  const key = `${departure.latitude},${departure.longitude}:${arrival.latitude},${arrival.longitude}`;
  const cached = ROUTE_CACHE.get(key);
  if (cached) return cached;

  const coordinates = `${departure.longitude},${departure.latitude};${arrival.longitude},${arrival.latitude}`;
  const response = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&alternatives=false`,
    { signal },
  );
  if (!response.ok) {
    throw new Error(`Le service d’itinéraire a répondu ${response.status}.`);
  }

  const route = parseRouteResponse(await response.json());
  if (!route) {
    throw new Error("Aucun itinéraire routier n’a été renvoyé.");
  }

  ROUTE_CACHE.set(key, route);
  return route;
}

function fitCountryToMap(
  map: LeafletMap,
  leaflet: typeof import("leaflet"),
  bounds: LatLngBounds,
) {
  map.stop();
  map.invalidateSize();
  const zoom = Math.min(
    map.getBoundsZoom(bounds, false, leaflet.point(16, 16)) + 0.1,
    map.getMaxZoom(),
  );
  map.setView(bounds.getCenter(), zoom);
}

export function normalizeMapCityName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr");
}

type HomeTogoMapProps = {
  cities: Ville[];
  from: string;
  to: string;
  onSelectCity: (cityId: string) => void;
  onReset: () => void;
};

export default function HomeTogoMap({
  cities,
  from,
  to,
  onSelectCity,
  onReset,
}: HomeTogoMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const cityMarkersRef = useRef<LeafletMarker[]>([]);
  const routeLineRef = useRef<Polyline | null>(null);
  const countryBoundsRef = useRef<LatLngBounds | null>(null);
  const onSelectCityRef = useRef(onSelectCity);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);

  useEffect(() => {
    onSelectCityRef.current = onSelectCity;
  }, [onSelectCity]);

  const places = useMemo(() => {
    const cityByName = new Map(
      cities.map((city) => [normalizeMapCityName(city.nom), city]),
    );
    return CITY_COORDINATES.map((coordinate) => ({
      ...coordinate,
      city: cityByName.get(normalizeMapCityName(coordinate.name)),
    }));
  }, [cities]);

  const departure = places.find((place) => place.city?.id_ville === from);
  const arrival = places.find((place) => place.city?.id_ville === to);

  useEffect(() => {
    let active = true;
    let map: LeafletMap | null = null;

    void import("leaflet")
      .then((leaflet) => {
        if (!active || !mapContainerRef.current) return;

        leafletRef.current = leaflet;
        map = leaflet.map(mapContainerRef.current, {
          zoomControl: false,
          scrollWheelZoom: true,
          minZoom: 6,
          maxZoom: 12,
          zoomSnap: 0.1,
          zoomDelta: 0.5,
        });
        const regions = leaflet
          .geoJSON(togoRegions as GeoJsonObject, {
            style: {
              className: "home-togo-region",
              fillOpacity: 1,
              weight: 1,
            },
            onEachFeature: (feature, layer) => {
              const name = feature.properties?.name;
              if (typeof name !== "string") return;

              const regionPath = layer as Path;
              const activateRegion = () => {
                regionPath
                  .getElement()
                  ?.classList.add("home-togo-region--hovered");
                setHoveredRegion(name);
              };
              const clearRegion = () => {
                regionPath
                  .getElement()
                  ?.classList.remove("home-togo-region--hovered");
                setHoveredRegion((current) =>
                  current === name ? null : current,
                );
              };
              regionPath.on("add", () => {
                const element = regionPath.getElement();
                if (!element) return;
                element.setAttribute("tabindex", "0");
                element.setAttribute("role", "img");
                element.setAttribute(
                  "aria-label",
                  REGION_LABELS[name] ?? `Région ${name}`,
                );
                element.addEventListener("focus", activateRegion);
                element.addEventListener("blur", clearRegion);
              });

              regionPath.on({
                mouseover: activateRegion,
                mouseout: clearRegion,
              });
            },
          })
          .addTo(map);
        const countryBounds = regions.getBounds();
        countryBoundsRef.current = countryBounds;
        map.setMaxBounds(countryBounds.pad(0.16));
        leaflet.control.zoom({ position: "topright" }).addTo(map);
        mapRef.current = map;
        setMapReady(true);
        requestAnimationFrame(() => {
          if (map) fitCountryToMap(map, leaflet, countryBounds);
        });
      })
      .catch((error: unknown) => {
        console.error("Togo map could not be loaded", error);
        if (active) setMapError("La carte n’a pas pu être chargée.");
      });

    return () => {
      active = false;
      map?.remove();
      mapRef.current = null;
      leafletRef.current = null;
      countryBoundsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const leaflet = leafletRef.current;
    if (!mapReady || !map || !leaflet) return;

    cityMarkersRef.current.forEach((marker) => marker.remove());
    cityMarkersRef.current = places.map((place) => {
      const isDeparture = place.city?.id_ville === from;
      const isArrival = place.city?.id_ville === to;
      const icon = leaflet.divIcon({
        className: [
          "home-togo-marker",
          isDeparture ? "home-togo-marker--departure" : "",
          isArrival ? "home-togo-marker--arrival" : "",
        ]
          .filter(Boolean)
          .join(" "),
        html: "<span></span>",
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      const marker = leaflet
        .marker([place.latitude, place.longitude], {
          icon,
          title: place.name,
          alt: `${place.name}, ${isDeparture ? "départ" : isArrival ? "arrivée" : "ville"} au Togo`,
          keyboard: true,
          riseOnHover: true,
        })
        .addTo(map);
      const tooltip = document.createElement("span");
      tooltip.textContent = place.name;
      const direction = CITY_LABEL_DIRECTIONS[place.name] ?? "right";
      const labelPriority = MAJOR_CITY_NAMES.has(place.name)
        ? "home-togo-city-label--major"
        : "home-togo-city-label--secondary";
      marker.bindTooltip(tooltip, {
        permanent: true,
        direction,
        offset: [
          direction === "right" ? 11 : -11,
          CITY_LABEL_VERTICAL_OFFSETS[place.name] ?? 0,
        ],
        className: `home-togo-city-label ${labelPriority}`,
      });
      const city = place.city;
      if (city) marker.on("click", () => onSelectCityRef.current(city.id_ville));
      return marker;
    });
  }, [from, mapReady, places, to]);

  useEffect(() => {
    const map = mapRef.current;
    const leaflet = leafletRef.current;
    if (!mapReady || !map || !leaflet) return;

    routeLineRef.current?.remove();
    routeLineRef.current = null;

    if (
      !departure?.city ||
      !arrival?.city ||
      from === to
    ) {
      const countryBounds = countryBoundsRef.current;
      if (countryBounds) fitCountryToMap(map, leaflet, countryBounds);
      return;
    }

    const controller = new AbortController();
    let active = true;

    const showRoute = (route: RoadRoute) => {
      if (!active) return;
      const color =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--primary")
          .trim() || "#c85a1a";
      const line = leaflet.polyline(
        route.coordinates.map(([longitude, latitude]) => [
          latitude,
          longitude,
        ]),
        {
          color,
          weight: 5,
          opacity: 0.92,
          lineCap: "round",
          lineJoin: "round",
          className: "home-osm-route",
        },
      );
      line.addTo(map);
      routeLineRef.current = line;
    };

    void getRoadRoute(departure, arrival, controller.signal)
      .then(showRoute)
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return;
        console.error("OSRM route calculation failed", error);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [arrival, departure, from, mapReady, to]);

  function resetMap() {
    onReset();
    setHoveredRegion(null);
    routeLineRef.current?.remove();
    routeLineRef.current = null;
    mapContainerRef.current
      ?.querySelectorAll(".home-togo-region--hovered")
      .forEach((region) => region.classList.remove("home-togo-region--hovered"));

    const map = mapRef.current;
    const leaflet = leafletRef.current;
    const countryBounds = countryBoundsRef.current;
    if (map && leaflet && countryBounds) {
      fitCountryToMap(map, leaflet, countryBounds);
    }
  }

  return (
    <section className="home-map-section" aria-label="Carte interactive des régions et villes du Togo">
      <div className="home-map-frame">
        <div
          className="home-map-canvas"
          ref={mapContainerRef}
          role="application"
          aria-label="Carte vectorielle du Togo avec les principales villes. Utilisez les commandes de zoom ou sélectionnez une ville."
        />
        {hoveredRegion ? (
          <p className="home-map-region-status" role="status" aria-live="polite">
            {REGION_LABELS[hoveredRegion] ?? `Région ${hoveredRegion}`}
          </p>
        ) : null}
        {!mapReady && !mapError ? (
          <p className="home-map-loading" role="status">
            Chargement de la carte…
          </p>
        ) : null}
        {mapError ? (
          <p className="home-map-message" role="alert">
            {mapError}
          </p>
        ) : null}
        {from || to ? (
          <button
            className="home-map-reset"
            type="button"
            onClick={resetMap}
            aria-label="Réinitialiser la carte et les trajets"
          >
            Réinitialiser
          </button>
        ) : null}
      </div>
      <p className="home-map-attribution">
        Limites : <a href="https://www.geoboundaries.org/">geoBoundaries</a> ·
        {" "}Données : <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>
        {" "}· Itinéraires : <a href="https://project-osrm.org/">OSRM</a>
      </p>
    </section>
  );
}
