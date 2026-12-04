import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { rooms, createRoom, joinRoom, leaveRoom, setPlayer, getPlayerSummary, teamCounts, soloCount } from './rooms';
import { initGame, placeBomb, setInput, tickAll, getGameState, TICK_MS } from './game';

const PORT = Number(process.env.PORT) || 3001;
const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());

const http = createServer(app);
const io = new Server(http, {
  cors: { origin: '*' },
  transports: ['websocket', 'polling'],
});

io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);
  let currentRoom: string | null = null;
  let currentPlayer: string | null = null;

  socket.on('create-room', ({ name }: { name?: string }, cb?: (res: any) => void) => {
    console.log(`Create room request from ${socket.id}:`, name);
    const playerId = socket.id;
    const pname = (name && name.trim()) || 'プレイヤー';
    const room = createRoom(playerId, pname);
    currentRoom = room.id;
    currentPlayer = playerId;
    socket.join(room.id);
    cb?.({ ok: true, roomId: room.id, host: room.host, playerId, player: room.players.get(playerId), players: getPlayerSummary(room) });
  });

  socket.on('join-room', ({ roomId, name, team }: { roomId?: string; name?: string; team?: number }, cb?: (res: any) => void) => {
    console.log(`Join room request from ${socket.id}:`, { roomId, name, team });
    const playerId = socket.id;
    const pname = (name && name.trim()) || 'プレイヤー';
    const t = typeof team === 'number' ? team : -1;
    const res = joinRoom(roomId!, playerId, pname, t);
    if (!res.ok) {
      console.log(`Join room failed for ${socket.id}:`, res.reason);
      cb?.({ ok: false, reason: res.reason });
      return;
    }
    const room = res.room!;
    currentRoom = room.id;
    currentPlayer = playerId;
    socket.join(room.id);
    io.to(room.id).emit('room-state', {
      roomId: room.id,
      host: room.host,
      players: getPlayerSummary(room),
      gameState: room.gameState,
      teamMode: room.teamMode,
    });
    cb?.({ ok: true, roomId: room.id, host: room.host, playerId, player: room.players.get(playerId), players: getPlayerSummary(room) });
  });

  socket.on('set-name', ({ name }: { name?: string }, cb?: (res: any) => void) => {
    if (!currentRoom || !currentPlayer) return cb?.({ ok: false });
    const ok = setPlayer(currentRoom, currentPlayer, { name: (name && name.trim()) || 'プレイヤー' });
    const room = rooms.get(currentRoom)!;
    io.to(currentRoom).emit('room-state', {
      roomId: room.id,
      host: room.host,
      players: getPlayerSummary(room),
      gameState: room.gameState,
      teamMode: room.teamMode,
    });
    cb?.({ ok });
  });

  socket.on('set-team', ({ team }: { team?: number }, cb?: (res: any) => void) => {
    if (!currentRoom || !currentPlayer) return cb?.({ ok: false });
    const t = typeof team === 'number' ? team : -1;
    const ok = setPlayer(currentRoom, currentPlayer, { team: t });
    const room = rooms.get(currentRoom)!;
    io.to(currentRoom).emit('room-state', {
      roomId: room.id,
      host: room.host,
      players: getPlayerSummary(room),
      gameState: room.gameState,
      teamMode: room.teamMode,
    });
    cb?.({ ok });
  });

  socket.on('set-team-mode', ({ teamMode }: { teamMode?: boolean }, cb?: (res: any) => void) => {
    if (!currentRoom || !currentPlayer) return cb?.({ ok: false });
    const room = rooms.get(currentRoom);
    if (!room || room.host !== currentPlayer) return cb?.({ ok: false });
    room.teamMode = !!teamMode;
    io.to(currentRoom).emit('room-state', {
      roomId: room.id,
      host: room.host,
      players: getPlayerSummary(room),
      gameState: room.gameState,
      teamMode: room.teamMode,
    });
    cb?.({ ok: true });
  });

  socket.on('start-game', (cb?: (res: any) => void) => {
    if (!currentRoom || !currentPlayer) return cb?.({ ok: false, reason: '部屋に入っていません' });
    const room = rooms.get(currentRoom);
    if (!room || room.host !== currentPlayer) return cb?.({ ok: false, reason: 'ホストのみ開始できます' });
    const players = getPlayerSummary(room);
    if (players.filter((p) => p.alive).length < 2) return cb?.({ ok: false, reason: '2人以上で開始してください' });
    initGame(room);
    io.to(currentRoom).emit('game-started', getGameState(currentRoom)!);
    cb?.({ ok: true });
  });

  socket.on('place-bomb', () => {
    if (!currentRoom || !currentPlayer) return;
    if (rooms.get(currentRoom)?.gameState !== 'playing') return;
    placeBomb(currentRoom, currentPlayer);
  });

  socket.on('input', ({ key, pressed }: { key?: string; pressed?: boolean }) => {
    if (!currentRoom || !currentPlayer || !key) return;
    if (rooms.get(currentRoom)?.gameState !== 'playing') return;
    setInput(currentRoom, currentPlayer, key, !!pressed);
  });

  socket.on('disconnect', (reason) => {
    console.log(`Client disconnected: ${socket.id}, reason: ${reason}`);
    if (!currentRoom || !currentPlayer) return;
    leaveRoom(currentRoom, currentPlayer);
    const room = rooms.get(currentRoom);
    if (room) {
      io.to(currentRoom).emit('room-state', {
        roomId: room.id,
        host: room.host,
        players: getPlayerSummary(room),
        gameState: room.gameState,
        teamMode: room.teamMode,
      });
      io.to(currentRoom).emit('player-left', currentPlayer);
    } else {
      io.emit('room-closed', currentRoom);
    }
  });
});

if (process.env.NODE_ENV === 'production') {
  const clientDist = path.join(__dirname, '../../client/dist');
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

http.listen(PORT, () => {
  console.log(`BOMB BATTLE server listening on :${PORT}`);
});

setInterval(() => tickAll(io), TICK_MS);