/** How far below its own top edge the pointer reveals the diagram viewer header. */
const HEADER_ZONE_PX = 80

/** Both values are window coordinates, as in `clientY` and `getBoundingClientRect`. */
export function isInHeaderZone(pointerY: number, viewerTop: number): boolean {
  return pointerY - viewerTop < HEADER_ZONE_PX
}
