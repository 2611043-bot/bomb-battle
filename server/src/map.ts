export const COLS = 15;
export const ROWS = 15;
export const CELL = 40;

export const TILE_EMPTY = 0;
export const TILE_WALL = 1;
export const TILE_BLOCK = 2;
export const TILE_ITEM = 3;

export const ITEM_BOMB = 'bomb';
export const ITEM_RANGE = 'range';
export const ITEM_SPEED = 'speed';

export type Tile = { type: number; item: string | null };

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s >>> 0) / 4294967296;
  };
}

export function createMap(seed: number): Tile[][] {
  const r = lcg(seed);
  const grid: Tile[][] = Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => ({ type: TILE_EMPTY, item: null }))
  );
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1) {
        grid[y][x].type = TILE_WALL;
      }
    }
  }
  for (let y = 2; y < ROWS - 1; y += 2) {
    for (let x = 2; x < COLS - 1; x += 2) {
      grid[y][x].type = TILE_WALL;
    }
  }
  const spawns = spawnPoints();
  const spawnZones = new Set<string>();
  for (const [y, x] of spawns) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        spawnZones.add(`${y + dy},${x + dx}`);
      }
    }
  }
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (grid[y][x].type !== TILE_EMPTY) continue;
      if (spawnZones.has(`${y},${x}`)) continue;
      if (r() < 0.45) {
        grid[y][x].type = TILE_BLOCK;
        if (r() < 0.3) {
          const pick = r();
          grid[y][x].item = pick < 0.4 ? ITEM_BOMB : pick < 0.75 ? ITEM_RANGE : ITEM_SPEED;
        }
      }
    }
  }
  return grid;
}

export function spawnPoints(): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const side = i % 4;
    const k = Math.floor(i / 4);
    if (side === 0) pts.push([1, 1 + k * 4]);
    else if (side === 1) pts.push([1 + k * 4, COLS - 2]);
    else if (side === 2) pts.push([ROWS - 2, COLS - 2 - k * 4]);
    else pts.push([ROWS - 2 - k * 4, 1]);
  }
  return pts;
}

export function cellCenter(n: number): number {
  return n * CELL + CELL / 2;
}
