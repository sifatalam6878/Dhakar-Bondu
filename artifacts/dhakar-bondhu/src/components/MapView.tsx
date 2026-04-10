import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

delete (L.Icon.Default.prototype as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

export interface MapLocation {
  lat: number;
  lon: number;
  name: string;
}

interface MapViewProps {
  location?: MapLocation | null;
  height?: string;
}

const DHAKA_CENTER: [number, number] = [23.8103, 90.4125];

export function MapView({ location, height = "220px" }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const center = location ? ([location.lat, location.lon] as [number, number]) : DHAKA_CENTER;
    const zoom = location ? 15 : 13;

    mapRef.current = L.map(containerRef.current, { center, zoom, zoomControl: true });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OSM</a>',
      maxZoom: 19,
    }).addTo(mapRef.current);

    if (location) {
      markerRef.current = L.marker([location.lat, location.lon])
        .addTo(mapRef.current)
        .bindPopup(location.name)
        .openPopup();
    }

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;

    if (location) {
      const latlng: [number, number] = [location.lat, location.lon];

      if (markerRef.current) {
        markerRef.current.setLatLng(latlng).setPopupContent(location.name).openPopup();
      } else {
        markerRef.current = L.marker(latlng)
          .addTo(mapRef.current)
          .bindPopup(location.name)
          .openPopup();
      }

      mapRef.current.flyTo(latlng, 15, { animate: true, duration: 1.2 });
    } else {
      markerRef.current?.remove();
      markerRef.current = null;
      mapRef.current.flyTo(DHAKA_CENTER, 13, { animate: true, duration: 1.0 });
    }
  }, [location]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: "100%", borderRadius: "12px", overflow: "hidden" }}
      className="border border-primary/20 shadow-sm"
    />
  );
}
