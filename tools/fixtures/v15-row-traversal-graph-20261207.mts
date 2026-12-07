import type {MapDefinition} from '../../src/data/map-definition';

/** Same direction bits, bounds and BFS discovery order as buildMovementGraph. */
export function buildRowTraversalGraph(d: Pick<MapDefinition, 'walkWidth' | 'walkHeight' | 'cellSize'>,
 valid: Uint8Array, heights: Float64Array) {
 const width = d.walkWidth, height = d.walkHeight, size = valid.length;
 const edges = new Uint8Array(size), components = new Int32Array(size);
 const cardinal = Math.hypot(1, 0) * d.cellSize * 1.15 + .035;
 const diagonal = Math.hypot(1, 1) * d.cellSize * 1.15 + .035;
 for (let y = 0, i = 0; y < height; y++) {
  const down = y + 1 < height, up = y > 0;
  for (let x = 0; x < width; x++, i++) {
   if (!valid[i]) continue;
   const z = heights[i], right = x + 1 < width, east = i + 1, south = i + width, north = i - width;
   let mask = edges[i];
   if (right && valid[east] && !(Math.abs(z - heights[east]) > cardinal)) {
    mask |= 1;
    edges[east] |= 2;
   }
   if (down && valid[south] && !(Math.abs(z - heights[south]) > cardinal)) {
    mask |= 4;
    edges[south] |= 8;
   }
   if (right && down && valid[east] && valid[south] && valid[south + 1] && !(Math.abs(z - heights[south + 1]) > diagonal)) {
    mask |= 16;
    edges[south + 1] |= 128;
   }
   if (right && up && valid[east] && valid[north] && valid[north + 1] && !(Math.abs(z - heights[north + 1]) > diagonal)) {
    mask |= 32;
    edges[north + 1] |= 64;
   }
   edges[i] = mask;
  }
 }
 const offsets = [1, -1, width, -width, width + 1, 1 - width, width - 1, -width - 1];
 const queue = new Int32Array(size);
 for (let seed = 0, component = 0; seed < size; seed++) {
  if (!valid[seed] || components[seed]) continue;
  let head = 0, tail = 1;
  queue[0] = seed;
  components[seed] = ++component;
  while (head < tail) {
   const current = queue[head++];
   for (let mask = edges[current]; mask; mask &= mask - 1) {
    const direction = 31 - Math.clz32(mask & -mask), next = current + offsets[direction];
    if (components[next]) continue;
    components[next] = component;
    queue[tail++] = next;
   }
  }
 }
 return {edges, components};
}
