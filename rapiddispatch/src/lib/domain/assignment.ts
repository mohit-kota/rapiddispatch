import type { Ambulance, Location, Priority } from "./types";

export function distanceKm(a: Location, b: Location): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(b.latitude - a.latitude);
  const longitudeDelta = radians(b.longitude - a.longitude);
  const h =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function rankAvailableAmbulances(
  ambulances: Ambulance[],
  pickup: Location,
  priority: Priority,
): Ambulance[] {
  return ambulances
    .filter((ambulance) => ambulance.status === "available")
    .sort((a, b) => {
      if (priority === "critical" && a.type !== b.type)
        return a.type === "ALS" ? -1 : 1;
      return (
        distanceKm(a, pickup) - distanceKm(b, pickup) ||
        a.id.localeCompare(b.id)
      );
    });
}

// Demo estimate at an assumed 25 km/h; this is not a road-routing prediction.
export function estimateEtaMinutes(distance: number): number {
  return Math.max(1, Math.ceil((distance / 25) * 60));
}
