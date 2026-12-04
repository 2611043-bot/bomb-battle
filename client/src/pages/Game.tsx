import { useEffect, useRef, useCallback } from 'react';
import { useGame } from '@/contexts/GameContext';
import { TILE_WALL, TILE_BLOCK, ITEM_BOMB, ITEM_RANGE, ITEM_SPEED } from '@/types';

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

  // Update canvas size when container resizes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const stage = canvas.parentElement;
      if (!stage) return;
      const maxWidth = stage.clientWidth;
      const maxHeight = stage.clientHeight;
      const cell = gameState.cell;
      const width = gameState.cols * cell;
      const height = gameState.rows * cell;
      const scale = Math.min(maxWidth / width, maxHeight / height, 1);
      const displayWidth = Math.floor(width * scale);
      const displayHeight = Math.floor(height * scale);
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${displayWidth}px`;
      canvas.style.height = `${displayHeight}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);
    return () => ro.disconnect();
  }, [gameState.cols, gameState.rows, gameState.cell]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const gs = gameState;
    if (!canvas || !gs) return;
    const ctx = canvas.getContext('2d')!;
    const { cols, rows, cell, grid } = gs;
    ctx.clearRect(0, 0, cols * cell, rows * cell);

    // floor
    ctx.fillStyle = '#1a2828';
    ctx.fillRect(0, 0, cols * cell, rows * cell);

    // walls & blocks & items
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const tile = grid[y]?.[x];
        if (!tile) continue;
        const px = x * cell;
        const py = y * cell;
        if (tile.type === TILE_WALL) {
          ctx.fillStyle = '#2a3f3f';
          ctx.fillRect(px, py, cell, cell);
          // wall border
          ctx.strokeStyle = '#1a2828';
          ctx.lineWidth = 2;
          ctx.strokeRect(px + 1, py + 1, cell - 2, cell - 2);
        } else if (tile.type === TILE_BLOCK) {
          ctx.fillStyle = '#3d5a5a';
          ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
          // block border
          ctx.strokeStyle = '#2a3f3f';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px + 3, py + 3, cell - 6, cell - 6);
          // block pattern
          ctx.fillStyle = '#344a4a';
          ctx.fillRect(px + 6, py + 6, cell - 12, cell - 12);
        }
        // item on block
        if (tile.item && tile.type === TILE_BLOCK) {
          const cx = px + cell / 2;
          const cy = py + cell / 2;
          ctx.fillStyle = '#fbbf24';
          if (tile.item === ITEM_BOMB) {
            // bomb icon
            ctx.beginPath();
            ctx.arc(cx, cy - 2, cell * 0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 2;
            ctx.stroke();
            // fuse
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy - cell * 0.18);
            ctx.lineTo(cx, cy - cell * 0.3);
            ctx.stroke();
          } else if (tile.item === ITEM_RANGE) {
            // fire icon
            ctx.beginPath();
            ctx.moveTo(cx, cy + cell * 0.15);
            ctx.lineTo(cx - cell * 0.1, cy - cell * 0.1);
            ctx.lineTo(cx + cell * 0.1, cy - cell * 0.1);
            ctx.closePath();
            ctx.fill();
          } else if (tile.item === ITEM_SPEED) {
            // shoe/bolt icon
            ctx.beginPath();
            ctx.moveTo(cx, cy - cell * 0.15);
            ctx.lineTo(cx + cell * 0.1, cy);
            ctx.lineTo(cx - cell * 0.1, cy);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    // grid lines (subtle)
    ctx.strokeStyle = '#2a3f3f';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= cols; i++) {
      ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, rows * cell); ctx.stroke();
    }
    for (let i = 0; i <= rows; i++) {
      ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(cols * cell, i * cell); ctx.stroke();
    }

    const now = performance.now();

    // explosions
    for (const e of gs.explosions) {
      const key = `${e.x},${e.y}`;
      const times = explosionTimes.current;
      if (!times.has(key)) times.set(key, now);
      const t = times.get(key) ?? now;
      const alpha = Math.max(0, 1 - (now - t) / 220);
      ctx.fillStyle = `rgba(255, 100, 40, ${alpha})`;
      ctx.fillRect(e.x * cell + 2, e.y * cell + 2, cell - 4, cell - 4);
      ctx.strokeStyle = `rgba(255, 200, 120, ${alpha})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(e.x * cell + 2, e.y * cell + 2, cell - 4, cell - 4);
    }

    // bombs
    for (const b of gs.bombs) {
      const pulse = 1 + 0.15 * Math.sin(now / 120);
      const r = (cell * 0.34) * pulse;
      const cx = b.x * cell + cell / 2;
      const cy = b.y * cell + cell / 2;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      // bomb highlight
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // players
    for (const p of gs.players) {
      if (!p.alive) continue;
      const cx = p.x * cell + cell / 2;
      const cy = p.y * cell + cell / 2;
      const r = cell * 0.32;
      // character body
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.roundRect?.(cx - r, cy - r, r * 2, r * 2, r * 0.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // face/eyes
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.2, r * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.3, cy - r * 0.2, r * 0.14, 0, Math.PI * 2); ctx.fill();
      // pupils
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.2, r * 0.06, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + r * 0.3, cy - r * 0.2, r * 0.06, 0, Math.PI * 2); ctx.fill();

      // player name above character
      const nameFontSize = Math.max(10, Math.floor(cell * 0.3));
      ctx.font = `600 ${nameFontSize}px sans-serif`;
      ctx.textAlign = 'center';
      const nameMetrics = ctx.measureText(p.name);
      const nameWidth = nameMetrics.width;
      const namePadding = 4;
      const nameBgWidth = nameWidth + namePadding * 2;
      const nameBgHeight = nameFontSize + 2;
      const nameBgX = cx - nameBgWidth / 2;
      const nameBgY = cy - r - nameBgHeight - 4;
      // name background
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.beginPath();
      ctx.roundRect?.(nameBgX, nameBgY, nameBgWidth, nameBgHeight, 4);
      ctx.fill();
      // name text
      ctx.fillStyle = '#fff';
      ctx.fillText(p.name, cx, cy - r - 6);

      // team indicator (small dot)
      if (p.team >= 0) {
        const teamColors = ['#ef4444', '#3b82f6', '#22c55e', '#eab308'];
        ctx.fillStyle = teamColors[p.team];
        ctx.beginPath();
        ctx.arc(cx + r * 0.7, cy - r * 0.7, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // bomb stock indicator (below character)
      const barWidth = cell * 0.8;
      const barHeight = 4;
      const barX = cx - barWidth / 2;
      const barY = cy + r + 6;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(barX, barY, barWidth, barHeight);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(barX, barY, (barWidth * Math.min(p.maxBombs, 4)) / 4, barHeight);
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
        <div className="timer">{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}</div>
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