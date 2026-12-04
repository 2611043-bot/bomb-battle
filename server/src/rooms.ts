import { v4 as uuidv4 } from 'uuid';

export const TEAM_NONE = -1;
export const TEAMS = [0, 1, 2, 3];
export const TEAM_LABELS = { 0: '赤', 1: '青', 2: '緑', 3: '黄' };
export const TEAM_COLORS = { 0: '#ef4444', 1: '#3b82f6', 2: '#22c55e', 3: '#eab308' };

export interface Player {
  id: string;
  name: string;
  team: number;
  alive: boolean;
  ready: boolean;
  x: number;
  y: number;
  maxBombs: number;
  bombRange: number;
  speed: number;
  color: string;
  vx: number;
  vy: number;
}

export interface Room {
  id: string;
  host: string;
  players: Map<string, Player>;
  gameState: 'waiting' | 'playing' | 'finished';
  teamMode: boolean;
  createdAt: number;
}

export const rooms = new Map<string, Room>();

function newPlayer(id: string, name: string, team: number): Player {
  return {
    id,
    name,
    team,
    alive: true,
    ready: false,
    x: 1,
    y: 1,
    maxBombs: 1,
    bombRange: 2,
    speed: 0,
    color: team >= 0 ? TEAM_COLORS[team as keyof typeof TEAM_COLORS] : '#a855f7',
    vx: 0,
    vy: 0,
  };
}

export function createRoom(hostId: string, hostName: string): Room {
  const id = uuidv4().slice(0, 6).toUpperCase();
  const room: Room = {
    id,
    host: hostId,
    players: new Map([[hostId, newPlayer(hostId, hostName, TEAM_NONE)]]),
    gameState: 'waiting',
    teamMode: false,
    createdAt: Date.now(),
  };
  rooms.set(id, room);
  return room;
}

export function getRoom(roomId: string): Room | undefined {
  return rooms.get(roomId);
}

export function joinRoom(roomId: string, playerId: string, name: string, team: number): { ok: boolean; room?: Room; reason?: string } {
  const room = rooms.get(roomId);
  if (!room) return { ok: false, reason: '部屋が見つかりません' };
  if (room.gameState !== 'waiting') return { ok: false, reason: 'ゲーム中です' };
  if (room.players.size >= 16) return { ok: false, reason: '部屋が満員です' };
  room.players.set(playerId, newPlayer(playerId, name, team));
  return { ok: true, room };
}

export function leaveRoom(roomId: string, playerId: string): void {
  const room = rooms.get(roomId);
  if (!room) return;
  room.players.delete(playerId);
  if (room.players.size === 0) {
    rooms.delete(roomId);
    return;
  }
  if (room.host === playerId) {
    const next = room.players.keys().next().value;
    room.host = next ?? '';
  }
}

export function setPlayer(roomId: string, playerId: string, patch: Partial<Player>): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;
  const p = room.players.get(playerId);
  if (!p) return false;
  Object.assign(p, patch);
  return true;
}

export function getPlayerSummary(room: Room): Player[] {
  return Array.from(room.players.values());
}

export function teamCounts(room: Room): Record<number, number> {
  const counts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  for (const p of room.players.values()) {
    if (p.team >= 0 && p.team <= 3) counts[p.team] += 1;
  }
  return counts;
}

export function soloCount(room: Room): number {
  let n = 0;
  for (const p of room.players.values()) if (p.team === TEAM_NONE) n += 1;
  return n;
}
