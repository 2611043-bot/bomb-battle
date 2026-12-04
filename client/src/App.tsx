import { GameProvider, useGame } from '@/contexts/GameContext';
import { useEffect, useState } from 'react';
import Lobby from '@/pages/Lobby';
import Room from '@/pages/Room';
import Game from '@/pages/Game';

function Router() {
  const [hash, setHash] = useState(() => location.hash.replace(/^#/, ''));

  useEffect(() => {
    const onHashChange = () => {
      setHash(location.hash.replace(/^#/, ''));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (hash.startsWith('room/')) {
    const roomId = hash.slice(5).toUpperCase();
    return <GameRoomView roomId={roomId} />;
  }
  return <Lobby />;
}

function GameRoomView({ roomId }: { roomId: string }) {
  const { gameState } = useGame();
  if (gameState) return <Game />;
  return <Room roomId={roomId} />;
}

export default function App() {
  return (
    <GameProvider>
      <Router />
    </GameProvider>
  );
}
