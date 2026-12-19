// Cheap gate for the optional chunk. Exact cell coverage stays lazy.
export const MIN_ZOOM = 15.8;
export function nearCzechia([lon, lat]: [number, number], zoom: number) {
  return zoom >= 11 && lon >= 12 && lon <= 19 && lat >= 48.45 && lat <= 51.15;
}
export function requested(search: string, test: boolean, dev: boolean) {
  return (test || dev) && new URLSearchParams(search).get("mapLab") === "plzen";
}
