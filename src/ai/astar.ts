// A* sederhana di grid untuk pathfinding musuh.
export interface Point {
  x: number;
  y: number;
}

export function findPath(
  width: number,
  height: number,
  walkable: (x: number, y: number) => boolean,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  maxNodes = 600,
): Point[] | null {
  if (sx === tx && sy === ty) return [];
  if (tx < 0 || ty < 0 || tx >= width || ty >= height) return null;
  if (!walkable(tx, ty)) return null;
  const key = (x: number, y: number) => y * width + x;
  const gScore = new Map<number, number>();
  const fScore = new Map<number, number>();
  const came = new Map<number, number>();
  const open: number[] = [key(sx, sy)];
  const inOpen = new Set<number>(open);
  const closed = new Set<number>();
  const h = (x: number, y: number) => Math.abs(x - tx) + Math.abs(y - ty);
  gScore.set(key(sx, sy), 0);
  fScore.set(key(sx, sy), h(sx, sy));
  let expanded = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  while (open.length > 0 && expanded < maxNodes) {
    let bestIdx = 0;
    let bestF = Infinity;
    for (let i = 0; i < open.length; i++) {
      const f = fScore.get(open[i]!) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }
    const current = open.splice(bestIdx, 1)[0]!;
    inOpen.delete(current);
    const cx = current % width;
    const cy = Math.floor(current / width);
    if (cx === tx && cy === ty) {
      const path: Point[] = [];
      let cur: number | undefined = current;
      while (cur !== undefined) {
        path.push({ x: cur % width, y: Math.floor(cur / width) });
        cur = came.get(cur);
      }
      path.reverse();
      return path.slice(1);
    }
    closed.add(current);
    expanded++;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      const isTarget = nx === tx && ny === ty;
      if (!walkable(nx, ny) && !isTarget) continue;
      const tentative = (gScore.get(current) ?? Infinity) + 1;
      if (tentative < (gScore.get(nk) ?? Infinity)) {
        came.set(nk, current);
        gScore.set(nk, tentative);
        fScore.set(nk, tentative + h(nx, ny));
        if (!inOpen.has(nk)) {
          open.push(nk);
          inOpen.add(nk);
        }
      }
    }
  }
  return null;
}
