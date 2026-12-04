export type Team = -1 | 0 | 1 | 2 | 3;

export const TILE_EMPTY = 0;
export const TILE_WALL = 1;
export const TILE_BLOCK = 2;
export const TILE_ITEM = 3;

export const ITEM_BOMB = 'bomb';
export const ITEM_RANGE = 'range';
export const ITEM_SPEED = 'speed';

export interface PlayerView {
  id: string;
  name: string;
  team: Team;
  alive: boolean;
  x: number;
  y: number;
  maxBombs: number;
  bombRange: number;
  color: string;
}

export interface BombView {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  range: number;
}

export interface ExplosionView {
  x: number;
  y: number;
}

export interface Winner {
  ids: string[];
  teams: number[] | null;
}

export interface GameState {
  roomId: string;
  cols: number;
  rows: number;
  cell: number;
  grid: Tile[][];
  players: PlayerView[];
  bombs: BombView[];
  explosions: ExplosionView[];
  timeLeft: number;
  winners: Winner | null;
}

export interface Tile {
  type: number;
  item: string | null;
}

export interface RoomState {
  roomId: string;
  host: string;
  players: PlayerView[];
  gameState: 'waiting' | 'playing' | 'finished';
  teamMode: boolean;
}
