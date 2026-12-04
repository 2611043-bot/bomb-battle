import { Server } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import { COLS, ROWS, TILE_EMPTY, TILE_WALL, TILE_BLOCK, TILE_ITEM, createMap, spawnPoints, Tile } from './map';
import { rooms, Room, Player } from './rooms';

export interface Bomb {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  range: number;
  fuse: number;
}

export interface Winner {
  ids: string[];
  teams: number[] | null;
}

export interface GameRoom {
  roomId: string;
  grid: Tile[][];
  players: Map<string, Player>;
  bombs: Map<string, Bomb>;
  timeLeft: number;
  winners: Winner | null;
  startedAt: number;
  explosions: { x: number; y: number }[];
}

const FUSE_MS = 2400;
export const TICK_MS = 30;
const MATCH_TIME_MS = 180000;

const games = new Map<string, GameRoom>();
const endedRooms = new Set<string>();

export function initGame(room: Room): void {
  const grid = createMap(Date.now());
  const players = new Map<string, Player>();
  const spawns = spawnPoints();
  let si = 0;
  for (const [id, p] of room.players) {
    if (!p.alive) continue;
    const [y, x] = spawns[si % spawns.length] ?? [1, 1];
    si += 1;
    p.x = x;
    p.y = y;
    p.alive = true;
    p.maxBombs = 1;
    p.bombRange = 2;
    p.speed = 0.13;
    p.vx = 0;
    p.vy = 0;
    players.set(id, p);
  }
  games.set(room.id, {
    roomId: room.id,
    grid,
    players,
    bombs: new Map(),
    timeLeft: MATCH_TIME_MS,
    winners: null,
    startedAt: Date.now(),
    explosions: [],
  });
  room.gameState = 'playing';
}

export function placeBomb(roomId: string, playerId: string): void {
  const g = games.get(roomId);
  if (!g) return;
  const p = g.players.get(playerId);
  if (!p || !p.alive) return;
  const owned = Array.from(g.bombs.values()).filter((b) => b.ownerId === playerId);
  if (owned.length >= p.maxBombs) return;
  const tile = g.grid[p.y]?.[p.x];
  if (!tile || tile.type === TILE_WALL || tile.type === TILE_BLOCK || tile.type === TILE_ITEM) return;
  const occupied = Array.from(g.bombs.values()).some((b) => b.x === p.x && b.y === p.y);
  if (occupied) return;
  g.bombs.set(uuidv4(), { id: uuidv4(), ownerId: playerId, x: p.x, y: p.y, range: p.bombRange, fuse: FUSE_MS });
}

const keyState = new Map<string, Set<string>>();

export function setInput(roomId: string, playerId: string, key: string, pressed: boolean): void {
  const p = games.get(roomId)?.players.get(playerId);
  if (!p) return;
  let keys = keyState.get(playerId);
  if (!keys) { keys = new Set(); keyState.set(playerId, keys); }
  if (pressed) keys.add(key); else keys.delete(key);
  p.vx = 0;
  p.vy = 0;
  for (const k of keys) {
    if (k === 'ArrowUp' || k === 'KeyW') p.vy -= 1;
    else if (k === 'ArrowDown' || k === 'KeyS') p.vy += 1;
    else if (k === 'ArrowLeft' || k === 'KeyA') p.vx -= 1;
    else if (k === 'ArrowRight' || k === 'KeyD') p.vx += 1;
  }
  if (p.vx !== 0 && p.vy !== 0) {
    const inv = 1 / Math.sqrt(2);
    p.vx *= inv;
    p.vy *= inv;
  }
}

function tileBlocked(tile: Tile | undefined): boolean {
  if (!tile) return true;
  return tile.type === TILE_WALL || tile.type === TILE_BLOCK || tile.type === TILE_ITEM;
}

function bombAt(g: GameRoom, x: number, y: number): Bomb | undefined {
  return Array.from(g.bombs.values()).find((b) => b.x === x && b.y === y);
}

function explosionTiles(g: GameRoom, bomb: Bomb): { x: number; y: number }[] {
  const tiles: { x: number; y: number }[] = [{ x: bomb.x, y: bomb.y }];
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (const [dx, dy] of dirs) {
    for (let step = 1; step <= bomb.range; step++) {
      const x = bomb.x + dx * step;
      const y = bomb.y + dy * step;
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) break;
      const tile = g.grid[y][x];
      tiles.push({ x, y });
      if (tileBlocked(tile)) break;
      if (bombAt(g, x, y)) break;
    }
  }
  return tiles;
}

function tickGame(g: GameRoom): void {
  if (g.winners) return;
  g.explosions = [];

  // 1. move players
  for (const p of g.players.values()) {
    if (!p.alive) continue;
    const step = p.speed > 0 ? p.speed : 0.08;
    let nx = p.x + p.vx * step;
    let ny = p.y + p.vy * step;
    nx = Math.min(Math.max(nx, 0.2), COLS - 1.2);
    ny = Math.min(Math.max(ny, 0.2), ROWS - 1.2);
    const tx = Math.round(nx);
    const ty = Math.round(ny);
    const cx = Math.round(p.x);
    const cy = Math.round(p.y);
    if (tileBlocked(g.grid[cy]?.[tx]) || bombAt(g, tx, cy)) nx = p.x;
    if (tileBlocked(g.grid[ty]?.[cx]) || bombAt(g, cx, ty)) ny = p.y;
    p.x = nx;
    p.y = ny;

    const tile = g.grid[Math.round(p.y)]?.[Math.round(p.x)];
    if (tile && tile.type === TILE_ITEM && tile.item) {
      if (tile.item === 'bomb') p.maxBombs += 1;
      else if (tile.item === 'range') p.bombRange += 1;
      else if (tile.item === 'speed') p.speed += 0.03;
      tile.type = TILE_EMPTY;
      tile.item = null;
    }
  }

  // 2. bomb fuses + chain explosions
  const explodedTiles = new Set<string>();
  const queue: string[] = [];
  for (const [id, bomb] of g.bombs) {
    bomb.fuse -= TICK_MS;
    if (bomb.fuse <= 0) queue.push(id);
  }
  while (queue.length) {
    const id = queue.shift()!;
    const bomb = g.bombs.get(id);
    if (!bomb) continue;
    g.bombs.delete(id);
    for (const t of explosionTiles(g, bomb)) {
      const key = `${t.x},${t.y}`;
      if (explodedTiles.has(key)) continue;
      explodedTiles.add(key);
      const tile = g.grid[t.y]?.[t.x];
      if (tileBlocked(tile)) {
        if (tile && tile.type === TILE_BLOCK) {
          tile.type = TILE_EMPTY;
          tile.item = null;
        }
        continue;
      }
      const chain = bombAt(g, t.x, t.y);
      if (chain && chain.id !== bomb.id) queue.push(chain.id);
    }
  }
  g.explosions = Array.from(explodedTiles).map((key) => {
    const [x, y] = key.split(',').map(Number);
    return { x, y };
  });

  // 3. kill players
  for (const p of g.players.values()) {
    if (!p.alive) continue;
    const key = `${Math.round(p.x)},${Math.round(p.y)}`;
    if (explodedTiles.has(key)) p.alive = false;
  }

  // 4. time
  g.timeLeft -= TICK_MS;

  // 5. win check
  const alive = Array.from(g.players.values()).filter((p) => p.alive);
  const aliveTeams = new Set(alive.map((p) => p.team));
  if (alive.length <= 1) {
    g.winners = { ids: alive.map((p) => p.id), teams: alive.length === 1 ? [alive[0].team] : null };
  } else if (g.timeLeft <= 0) {
    g.timeLeft = 0;
    if (aliveTeams.size <= 1) {
      g.winners = { ids: alive.map((p) => p.id), teams: aliveTeams.size === 1 ? [...aliveTeams] : null };
    } else {
      const counts = new Map<number, number>();
      for (const p of alive) counts.set(p.team, (counts.get(p.team) ?? 0) + 1);
      let max = 0;
      for (const v of counts.values()) if (v > max) max = v;
      const winTeams = [...counts.entries()].filter(([, v]) => v === max).map(([t]) => t);
      g.winners = {
        ids: alive.filter((p) => winTeams.includes(p.team)).map((p) => p.id),
        teams: winTeams,
      };
    }
  }
}

export function getGameState(roomId: string): any {
  const g = games.get(roomId);
  if (!g) return null;
  return {
    roomId,
    cols: COLS,
    rows: ROWS,
    cell: 40,
    grid: g.grid,
    players: Array.from(g.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      alive: p.alive,
      x: p.x,
      y: p.y,
      maxBombs: p.maxBombs,
      bombRange: p.bombRange,
    })),
    bombs: Array.from(g.bombs.values()).map((b) => ({
      id: b.id,
      ownerId: b.ownerId,
      x: b.x,
      y: b.y,
      range: b.range,
    })),
    explosions: g.explosions,
    timeLeft: Math.max(0, g.timeLeft),
    winners: g.winners,
  };
}

export function tickAll(io: Server): void {
  for (const [roomId, g] of games) {
    tickGame(g);
    io.to(roomId).emit('game-tick', getGameState(roomId));
    if (g.winners && !endedRooms.has(roomId)) {
      endedRooms.add(roomId);
      io.to(roomId).emit('game-over', g.winners);
      const room = rooms.get(roomId);
      if (room) room.gameState = 'finished';
    }
  }
}
