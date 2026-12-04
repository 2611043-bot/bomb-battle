import { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode } from 'react';
import { connect, disconnectSocket } from '@/lib/socket';
import type { RoomState, GameState, Winner } from '@/types';

interface GameContextType {
  socket: ReturnType<typeof connect> | null;
  socketId: string | null;
  connected: boolean;
  roomState: RoomState | null;
  gameState: GameState | null;
  joinRoom: (roomId: string, name: string, team: number) => Promise<{ ok: boolean; reason?: string }>;
  createRoom: (name: string) => Promise<{ ok: boolean; roomId?: string; playerId?: string; reason?: string }>;
  setName: (name: string) => void;
  setTeam: (team: number) => void;
  setTeamMode: (teamMode: boolean) => void;
  startGame: () => void;
  placeBomb: () => void;
  input: (key: string, pressed: boolean) => void;
  leaveRoom: () => void;
  error: string | null;
  setError: (error: string | null) => void;
}

const GameContext = createContext<GameContextType | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [socketId, setSocketId] = useState<string | null>(null);
  const socketRef = useRef<ReturnType<typeof connect> | null>(null);

  useEffect(() => {
    const sock = connect();
    socketRef.current = sock;
    sock.on('connect', () => {
      console.log('Socket connected:', sock.id);
      setConnected(true);
      setSocketId(sock.id ?? null);
      setError(null);
    });
    sock.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
      setConnected(false);
      setSocketId(null);
    });
    sock.on('connect_error', (err: any) => {
      console.error('Socket connection error:', err);
      setError(err?.message || '接続エラー');
      setConnected(false);
    });
    return () => { sock.disconnect(); socketRef.current = null; };
  }, []);

  const joinRoom = useCallback(async (roomId: string, name: string, team: number) => {
    setError(null);
    return new Promise<{ ok: boolean; reason?: string }>((resolve) => {
      const sock = socketRef.current!;
      if (!sock.connected) {
        resolve({ ok: false, reason: 'サーバーに接続されていません' });
        return;
      }
      const timeout = setTimeout(() => {
        resolve({ ok: false, reason: '接続がタイムアウトしました' });
      }, 10000);
      sock.emit('join-room', { roomId, name, team }, (res: any) => {
        clearTimeout(timeout);
        if (res?.ok) {
          setRoomState({
            roomId: res.roomId,
            host: res.host,
            players: res.players,
            gameState: 'waiting',
            teamMode: false,
          });
        }
        resolve({ ok: !!res?.ok, reason: res?.reason });
      });
    });
  }, []);

  const createRoom = useCallback(async (name: string) => {
    setError(null);
    return new Promise<{ ok: boolean; roomId?: string; playerId?: string; reason?: string }>((resolve) => {
      const sock = socketRef.current!;
      if (!sock.connected) {
        resolve({ ok: false, reason: 'サーバーに接続されていません' });
        return;
      }
      const timeout = setTimeout(() => {
        resolve({ ok: false, reason: '接続がタイムアウトしました' });
      }, 10000);
      sock.emit('create-room', { name }, (res: any) => {
        clearTimeout(timeout);
        if (res?.ok) {
          setRoomState({
            roomId: res.roomId,
            host: res.playerId,
            players: res.players,
            gameState: 'waiting',
            teamMode: false,
          });
        }
        resolve({ ok: !!res?.ok, roomId: res?.roomId, playerId: res?.playerId, reason: res?.reason });
      });
    });
  }, []);

  const setName = useCallback((name: string) => {
    socketRef.current?.emit('set-name', { name });
  }, []);

  const setTeam = useCallback((team: number) => {
    socketRef.current?.emit('set-team', { team });
  }, []);

  const setTeamMode = useCallback((teamMode: boolean) => {
    socketRef.current?.emit('set-team-mode', { teamMode });
  }, []);

  const startGame = useCallback(() => {
    socketRef.current?.emit('start-game');
  }, []);

  const placeBomb = useCallback(() => {
    socketRef.current?.emit('place-bomb');
  }, []);

  const input = useCallback((key: string, pressed: boolean) => {
    socketRef.current?.emit('input', { key, pressed });
  }, []);

  const leaveRoom = useCallback(() => {
    socketRef.current?.disconnect();
    disconnectSocket();
    setRoomState(null);
    setGameState(null);
  }, []);

  useEffect(() => {
    const sock = socketRef.current;
    if (!sock) return;
    sock.on('room-state', (state: RoomState) => setRoomState(state));
    sock.on('player-left', (id: string) => {
      setRoomState((prev) => (prev ? { ...prev, players: prev.players.filter((p) => p.id !== id) } : null));
    });
    sock.on('game-started', (state: GameState) => setGameState(state));
    sock.on('game-tick', (state: GameState) => setGameState(state));
    sock.on('game-over', (winners: Winner) => {
      setGameState((prev) => (prev ? { ...prev, winners } : null));
    });
    sock.on('room-closed', () => setRoomState(null));
    sock.on('error', (msg: string) => setError(msg));
    return () => {
      sock.off('room-state');
      sock.off('player-left');
      sock.off('game-started');
      sock.off('game-tick');
      sock.off('game-over');
      sock.off('room-closed');
      sock.off('error');
    };
  }, []);

  return (
    <GameContext.Provider
      value={{
        socket: socketRef.current,
        socketId,
        connected,
        roomState,
        gameState,
        joinRoom,
        createRoom,
        setName,
        setTeam,
        setTeamMode,
        startGame,
        placeBomb,
        input,
        leaveRoom,
        error,
        setError,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export const useGame = () => {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
};
