import { useEffect, useRef, useCallback } from 'react';
import { useGame } from '@/contexts/GameContext';

const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Space'];

export default function Game() {
  const { roomState, gameState, placeBomb, input, leaveRoom } = useGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const explosionTimes = useRef<Map<string, number>>(new Map());

  if (!gameState) {
    return (
      <div className="game">
        <div className="game-header">
          <div>部屋：{roomState?.roomId}</div>
          <div>ゲーム開始を待っています…</div>
          <button className="btn ghost" onClick={leaveRoom}>やめる</button>
        </div>
      </div>
    );
  }

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const gs = gameState;
    if (!canvas || !gs) return;
    const ctx = canvas.getContext('2d')!;
    const { cols, rows, cell } = gs;
    ctx.clearRect(0, 0, cols * cell, rows * cell);

    // floor
    ctx.fillStyle = '#2d3a3b';
    ctx.fillRect(0, 0, cols * cell, rows * cell);
    // grid lines
    ctx.strokeStyle = '#3e5051';
    ctx.lineWidth = 1;
    for (let i = 0; i <= cols; i++) {
      ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, rows * cell); ctx.stroke();
    }
    for (let i = 0; i <= rows; i++) {
      ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(cols * cell, i * cell); ctx.stroke();
    }

    const now = performance.now();

    // walls & blocks & items
    // grid not sent from server; reconstruct visual only for blocks is not possible client-side.
    // We draw bombs, players, explosions only; server is authoritative.

    // explosions
    for (const e of gs.explosions) {
      const key = `${e.x},${e.y}`;
      const times = explosionTimes.current;
      if (!times.has(key)) times.set(key, now);
      const t = times.get(key) ?? now;
      const alpha = Math.max(0, 1 - (now - t) / 220);
      ctx.fillStyle = `rgba(255, 80, 40, ${alpha})`;
      ctx.fillRect(e.x * cell + 2, e.y * cell + 2, cell - 4, cell - 4);
      ctx.strokeStyle = `rgba(255, 200, 120, ${alpha})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(e.x * cell + 2, e.y * cell + 2, cell - 4, cell - 4);
    }

    // bombs
    for (const b of gs.bombs) {
      const pulse = 1 + 0.15 * Math.sin(now / 120);
      const r = (cell * 0.34) * pulse;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(eCenter(b.x), eCenter(b.y), r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // players
    for (const p of gs.players) {
      if (!p.alive) continue;
      const cx = eCenter(p.x);
      const cy = eCenter(p.y);
      const r = cell * 0.28;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.roundRect?.(cx - r, cy - r, r * 2, r * 2, r * 0.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // face/eyes (original character touch)
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.2, r * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.3, cy - r * 0.2, r * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = p.team >= 0 ? '#ffffff' : '#ffffff';
      ctx.font = `${Math.max(10, cell * 0.4)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(p.name, cx, cy + r * 0.95);

      // bomb stock indicator
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(cx - cell * 0.35, cy + r * 1.15, cell * 0.7, cell * 0.12);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(cx - cell * 0.35, cy + r * 1.15, (cell * 0.7 * p.maxBombs) / 4, cell * 0.12);
    }

    animRef.current = requestAnimationFrame(draw);
  }, [gameState]);

  useEffect(() => {
    if (gameState) {
      draw();
    }
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [gameState, draw]);

  const keydown = (e: KeyboardEvent) => {
    if (!KEYS.includes(e.key)) return;
    e.preventDefault();
    input(e.key, true);
    if (e.key === ' ' || e.key === 'Space') placeBomb();
  };
  const keyup = (e: KeyboardEvent) => {
    if (!KEYS.includes(e.key)) return;
    e.preventDefault();
    input(e.key, false);
  };

  useEffect(() => {
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
    };
  }, [input, placeBomb]);

  const btn = (key: string) => ({
    onTouchStart: (e: React.TouchEvent) => { e.preventDefault(); input(key, true); if (key === ' ') placeBomb(); },
    onTouchEnd: (e: React.TouchEvent) => { e.preventDefault(); input(key, false); },
    onMouseDown: (e: React.MouseEvent) => { e.preventDefault(); input(key, true); if (key === ' ') placeBomb(); },
    onMouseUp: (e: React.MouseEvent) => { e.preventDefault(); input(key, false); },
  });

  const winnerText = () => {
    if (!gameState?.winners) return '';
    const { ids, teams } = gameState.winners;
    if (teams && teams.length === 1) return `勝利：${label(teams[0])} チーム`;
    if (ids.length === 1) {
      const p = gameState.players.find((x) => x.id === ids[0]);
      return `勝利：${p ? p.name : 'プレイヤー'}`;
    }
    return '引き分け';
  };
  const label = (t: number) => ({ 0: '赤', 1: '青', 2: '緑', 3: '黄' }[t] ?? '?');

  const mins = Math.floor((gameState?.timeLeft ?? 0) / 60000);
  const secs = Math.floor(((gameState?.timeLeft ?? 0) % 60000) / 1000);

  return (
    <div className="game">
      <div className="game-header">
        <div>部屋：{roomState?.roomId}</div>
        <div className="timer">{String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}</div>
        <button className="btn ghost" onClick={leaveRoom}>やめる</button>
      </div>

      <div className="stage">
        <canvas ref={canvasRef} className="canvas" />
      </div>

      {gameState?.winners && (
        <div className="overlay">
          <div className="result">
            <h2>試合終了</h2>
            <p className="winner">{winnerText()}</p>
            <button className="btn primary" onClick={leaveRoom}>ロビーにもどる</button>
          </div>
        </div>
      )}

      <div className="d-pad">
        <div className="pad-row">
          <div className="pad-cell" />
          <button className="btn dir" {...btn('ArrowUp')}><span className="arrow">▲</span></button>
          <div className="pad-cell" />
        </div>
        <div className="pad-row">
          <button className="btn dir" {...btn('ArrowLeft')}><span className="arrow">◀</span></button>
          <button className="btn bomb" {...btn(' ')}>爆弾</button>
          <button className="btn dir" {...btn('ArrowRight')}><span className="arrow">▶</span></button>
        </div>
        <div className="pad-row">
          <div className="pad-cell" />
          <button className="btn dir" {...btn('ArrowDown')}><span className="arrow">▼</span></button>
          <div className="pad-cell" />
        </div>
      </div>
    </div>
  );
}

function eCenter(n: number) {
  return n * 40 + 20;
}
