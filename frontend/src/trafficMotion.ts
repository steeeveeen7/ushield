// Shared lane progress keeps every follower behind its leader, including at wraparound.
export function wrapRoad(x: number) {
  return ((x + 22) % 44 + 44) % 44 - 22;
}

export function vehiclePosition(index: number, queue: number, head: number, opposing: number) {
  if (index === -1) return wrapRoad(head);
  if (index < queue) return wrapRoad(head - (index + 1) * 1.4);
  return wrapRoad(-opposing + (index - queue) * 5);
}
