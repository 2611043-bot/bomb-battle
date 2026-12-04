export type Team = -1 | 0 | 1 | 2 | 3;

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
  players: PlayerView[];
  bombs: BombView[];
  explosions: ExplosionView[];
  timeLeft: number;
  winners: Winner | null;
}

export interface RoomState {
  roomId: string;
  host: string;
  players: PlayerView[];
  gameState: 'waiting' | 'playing' | 'finished';
  teamMode: boolean;
}
