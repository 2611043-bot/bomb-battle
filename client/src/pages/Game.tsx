import { useEffect, useRef, useCallback, useState } from 'react';
import { useGame } from '@/contexts/GameContext';
import { TILE_WALL, TILE_BLOCK } from '@/types';

const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Space'];

type Direction = 'up' | 'down' | 'left' | 'right';

export default function Game() {
  const { roomState, gameState, placeBomb, input, leaveRoom, socketId } = useGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const explosionTimes = useRef<Map<string, number>>(new Map());
  const [localDirection, setLocalDirection] = useState<Direction>('down');
  const [walkFrame, setWalkFrame] = useState(0);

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

  // Walking animation
  useEffect(() => {
    const interval = setInterval(() => {
      setWalkFrame((f) => (f + 1) % 4);
    }, 150);
    return () => clearInterval(interval);
  }, []);

  // Track local player movement direction
  const keydown = (e: KeyboardEvent) => {
    if (!KEYS.includes(e.key)) return;
    e.preventDefault();
    input(e.key, true);
    if (e.key === 'ArrowUp') setLocalDirection('up');
    else if (e.key === 'ArrowDown') setLocalDirection('down');
    else if (e.key === 'ArrowLeft') setLocalDirection('left');
    else if (e.key === 'ArrowRight') setLocalDirection('right');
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

  const btn = (key: string, dir?: Direction) => ({
    onTouchStart: (e: React.TouchEvent) => { e.preventDefault(); input(key, true); if (key === ' ') placeBomb(); if (dir) setLocalDirection(dir); },
    onTouchEnd: (e: React.TouchEvent) => { e.preventDefault(); input(key, false); },
    onMouseDown: (e: React.MouseEvent) => { e.preventDefault(); input(key, true); if (key === ' ') placeBomb(); if (dir) setLocalDirection(dir); },
    onMouseUp: (e: React.MouseEvent) => { e.preventDefault(); input(key, false); },
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const gs = gameState;
    if (!canvas || !gs) return;
    const ctx = canvas.getContext('2d')!;
    const { cols, rows, cell, grid } = gs;
    ctx.clearRect(0, 0, cols * cell, rows * cell);

    // Floor with subtle pattern
    ctx.fillStyle = '#1e2d2d';
    ctx.fillRect(0, 0, cols * cell, rows * cell);
    ctx.fillStyle = '#223535';
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    // Walls & blocks & items
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const tile = grid[y]?.[x];
        if (!tile) continue;
        const px = x * cell;
        const py = y * cell;
        if (tile.type === TILE_WALL) {
          drawWall(ctx, px, py, cell);
        } else if (tile.type === TILE_BLOCK) {
          drawBlock(ctx, px, py, cell);
          if (tile.item) {
            drawItem(ctx, px + cell / 2, py + cell / 2, cell, tile.item);
          }
        }
      }
    }

    // Grid lines
    ctx.strokeStyle = '#2a3f3f';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= cols; i++) {
      ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, rows * cell); ctx.stroke();
    }
    for (let i = 0; i <= rows; i++) {
      ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(cols * cell, i * cell); ctx.stroke();
    }

    const now = performance.now();

    // Explosions
    for (const e of gs.explosions) {
      drawExplosion(ctx, e.x * cell + cell / 2, e.y * cell + cell / 2, cell, now, explosionTimes.current);
    }

    // Bombs
    for (const b of gs.bombs) {
      drawBomb(ctx, b.x * cell + cell / 2, b.y * cell + cell / 2, cell, now);
    }

    // Players
    for (const p of gs.players) {
      if (!p.alive) continue;
      const cx = p.x * cell + cell / 2;
      const cy = p.y * cell + cell / 2;
      const isLocal = p.id === socketId;
      const dir = isLocal ? localDirection : 'down';
      drawPlayer(ctx, cx, cy, cell, p, dir, walkFrame);
    }

    animRef.current = requestAnimationFrame(draw);
  }, [gameState, localDirection, walkFrame, socketId]);

  useEffect(() => {
    if (gameState) {
      draw();
    }
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [gameState, draw]);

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
          <button className="btn dir" {...btn('ArrowUp', 'up')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M18 15l-6-6-6 6"/>
            </svg>
          </button>
          <div className="pad-cell" />
        </div>
        <div className="pad-row">
          <button className="btn dir" {...btn('ArrowLeft', 'left')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M15 18l-6-6 6-6"/>
            </svg>
          </button>
          <button className="btn bomb" {...btn(' ')}>爆弾</button>
          <button className="btn dir" {...btn('ArrowRight', 'right')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M9 6l6 6-6 6"/>
            </svg>
          </button>
        </div>
        <div className="pad-row">
          <div className="pad-cell" />
          <button className="btn dir" {...btn('ArrowDown', 'down')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M6 9l6 6 6-6"/>
            </svg>
          </button>
          <div className="pad-cell" />
        </div>
      </div>
    </div>
  );
}

// Drawing helper functions
function drawWall(ctx: CanvasRenderingContext2D, x: number, y: number, cell: number) {
  ctx.fillStyle = '#3a4f4f';
  ctx.fillRect(x, y, cell, cell);
  
  ctx.fillStyle = '#4a5f5f';
  ctx.fillRect(x, y, cell, 4);
  ctx.fillRect(x, y, 4, cell);
  
  ctx.fillStyle = '#2a3a3a';
  ctx.fillRect(x, y + cell - 4, cell, 4);
  ctx.fillRect(x + cell - 4, y, 4, cell);
  
  ctx.strokeStyle = '#2a3a3a';
  ctx.lineWidth = 1;
  for (let i = 0; i < cell; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x, y + i);
    ctx.lineTo(x + cell, y + i);
    ctx.stroke();
  }
  for (let i = 0; i < cell; i += 16) {
    const offset = (i / 16) % 2 === 0 ? 8 : 0;
    ctx.beginPath();
    ctx.moveTo(x + offset, y + i);
    ctx.lineTo(x + offset, y + i + 8);
    ctx.stroke();
  }
}

function drawBlock(ctx: CanvasRenderingContext2D, x: number, y: number, cell: number) {
  const padding = 2;
  const innerX = x + padding;
  const innerY = y + padding;
  const innerSize = cell - padding * 2;
  
  ctx.fillStyle = '#8b6914';
  ctx.fillRect(innerX, innerY, innerSize, innerSize);
  
  ctx.strokeStyle = '#6b4a10';
  ctx.lineWidth = 1;
  for (let i = 4; i < innerSize; i += 8) {
    ctx.beginPath();
    ctx.moveTo(innerX, innerY + i);
    ctx.lineTo(innerX + innerSize, innerY + i);
    ctx.stroke();
  }
  for (let i = 4; i < innerSize; i += 12) {
    const offset = (i / 12) % 2 === 0 ? 6 : 0;
    ctx.beginPath();
    ctx.moveTo(innerX + offset, innerY + i);
    ctx.lineTo(innerX + offset, innerY + i + 6);
    ctx.stroke();
  }
  
  ctx.fillStyle = '#4a4a4a';
  ctx.fillRect(innerX, innerY + 4, innerSize, 2);
  ctx.fillRect(innerX, innerY + innerSize - 6, innerSize, 2);
  ctx.fillRect(innerX + 4, innerY, 2, innerSize);
  ctx.fillRect(innerX + innerSize - 6, innerY, 2, innerSize);
  
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(innerX + 1, innerY + 1, innerSize - 2, 1);
  ctx.fillRect(innerX + 1, innerY + 1, 1, innerSize - 2);
  
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(innerX + innerSize - 1, innerY + 1, 1, innerSize - 2);
  ctx.fillRect(innerX + 1, innerY + innerSize - 1, innerSize - 2, 1);
}

function drawItem(ctx: CanvasRenderingContext2D, cx: number, cy: number, cell: number, item: string) {
  const size = cell * 0.25;
  ctx.save();
  ctx.translate(cx, cy);
  
  if (item === 'bomb') {
    ctx.fillStyle = '#2a2a2a';
    ctx.beginPath();
    ctx.arc(0, -2, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -size - 2);
    ctx.quadraticCurveTo(size * 0.5, -size * 1.5, size * 0.8, -size * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(size * 0.8, -size * 0.5, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'range') {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, size);
    ctx.lineTo(-size * 0.7, -size * 0.3);
    ctx.lineTo(size * 0.7, -size * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(0, size * 0.3);
    ctx.lineTo(-size * 0.4, -size * 0.1);
    ctx.lineTo(size * 0.4, -size * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (item === 'speed') {
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.moveTo(-size * 0.8, size * 0.2);
    ctx.lineTo(0, -size);
    ctx.lineTo(size * 0.8, size * 0.2);
    ctx.lineTo(0, size * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.moveTo(-size * 0.4, size * 0.1);
    ctx.lineTo(0, -size * 0.6);
    ctx.lineTo(size * 0.4, size * 0.1);
    ctx.lineTo(0, size * 0.3);
    ctx.closePath();
    ctx.fill();
  }
  
  ctx.restore();
}

function drawBomb(ctx: CanvasRenderingContext2D, cx: number, cy: number, cell: number, now: number) {
  const pulse = 1 + 0.2 * Math.sin(now / 100);
  const baseRadius = cell * 0.28;
  const r = baseRadius * pulse;
  const blink = Math.sin(now / 50) > 0;
  
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.8, r * 0.6, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = blink ? '#3a3a3a' : '#1a1a1a';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = blink ? '#5a5a5a' : '#3a3a3a';
  ctx.beginPath();
  ctx.arc(cx - r * 0.3, cy - r * 0.3, r * 0.35, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = '#2a2a2a';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.7, r * 0.25, 0, Math.PI * 2);
  ctx.fill();
  
  const fuseLength = r * 0.6;
  ctx.strokeStyle = blink ? '#fbbf24' : '#ffaa00';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.7);
  ctx.quadraticCurveTo(cx + fuseLength * 0.5, cy - r * 1.2, cx + fuseLength, cy - r * 1.4);
  ctx.stroke();
  
  if (blink) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx + fuseLength, cy - r * 1.4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawExplosion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cell: number,
  now: number,
  times: Map<string, number>
) {
  const key = `${cx},${cy}`;
  if (!times.has(key)) times.set(key, now);
  const t = times.get(key) ?? now;
  const elapsed = now - t;
  const duration = 300;
  const progress = Math.min(1, elapsed / duration);
  const alpha = 1 - progress;
  
  if (alpha <= 0) {
    times.delete(key);
    return;
  }
  
  const flameLength = cell * 0.45 * (0.5 + progress * 0.5);
  const centerSize = cell * 0.5 * (1 - progress * 0.3);
  
  const centerGradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, centerSize);
  centerGradient.addColorStop(0, `rgba(255, 255, 100, ${alpha})`);
  centerGradient.addColorStop(0.3, `rgba(255, 180, 40, ${alpha})`);
  centerGradient.addColorStop(0.7, `rgba(255, 80, 20, ${alpha * 0.7})`);
  centerGradient.addColorStop(1, `rgba(200, 40, 10, 0)`);
  ctx.fillStyle = centerGradient;
  ctx.beginPath();
  ctx.arc(cx, cy, centerSize, 0, Math.PI * 2);
  ctx.fill();
  
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];
  
  for (const dir of directions) {
    for (let i = 1; i <= 1; i++) {
      const fx = cx + dir.dx * cell * i;
      const fy = cy + dir.dy * cell * i;
      
      const flameGradient = ctx.createRadialGradient(fx, fy, 0, fx, fy, flameLength);
      flameGradient.addColorStop(0, `rgba(255, 255, 150, ${alpha})`);
      flameGradient.addColorStop(0.3, `rgba(255, 180, 40, ${alpha})`);
      flameGradient.addColorStop(0.7, `rgba(255, 80, 20, ${alpha * 0.7})`);
      flameGradient.addColorStop(1, `rgba(200, 40, 10, 0)`);
      
      ctx.fillStyle = flameGradient;
      
      ctx.save();
      ctx.translate(fx, fy);
      if (dir.dy !== 0) {
        ctx.beginPath();
        ctx.ellipse(0, 0, flameLength * 0.5, flameLength, 0, 0, Math.PI * 2);
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, flameLength, flameLength * 0.5, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }
  }
  
  ctx.fillStyle = `rgba(255, 200, 50, ${alpha})`;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + elapsed * 0.005;
    const dist = centerSize * 0.5 + progress * flameLength * 0.5;
    const px = cx + Math.cos(angle) * dist;
    const py = cy + Math.sin(angle) * dist;
    const size = 2 + Math.random() * 3 * (1 - progress);
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cell: number,
  player: any,
  direction: Direction,
  walkFrame: number
) {
  const baseR = cell * 0.35;
  const bodyColor = player.color;
  const isWalking = walkFrame % 2 === 1;
  const legOffset = isWalking ? 2 : 0;
  const armOffset = isWalking ? 1 : 0;
  
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + baseR * 0.9, baseR * 0.7, baseR * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  
  const bodyWidth = baseR * 1.6;
  const bodyHeight = baseR * 1.2;
  const bodyY = cy - baseR * 0.1;
  
  const bodyGradient = ctx.createLinearGradient(
    cx - bodyWidth / 2, bodyY,
    cx + bodyWidth / 2, bodyY + bodyHeight
  );
  bodyGradient.addColorStop(0, lightenColor(bodyColor, 0.2));
  bodyGradient.addColorStop(1, darkenColor(bodyColor, 0.2));
  ctx.fillStyle = bodyGradient;
  
  ctx.beginPath();
  ctx.roundRect?.(
    cx - bodyWidth / 2, bodyY,
    bodyWidth, bodyHeight,
    baseR * 0.3
  );
  ctx.fill();
  
  ctx.strokeStyle = darkenColor(bodyColor, 0.4);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(cx - bodyWidth / 2 + 2, bodyY + bodyHeight * 0.55, bodyWidth - 4, 3);
  
  const headRadius = baseR * 0.7;
  const headY = cy - baseR * 1.1;
  
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.arc(cx, headY + 2, headRadius * 0.9, 0, Math.PI * 2);
  ctx.fill();
  
  const headGradient = ctx.createRadialGradient(
    cx - headRadius * 0.3, headY - headRadius * 0.3, 0,
    cx, headY, headRadius
  );
  headGradient.addColorStop(0, '#ffe0b2');
  headGradient.addColorStop(1, '#ffcc80');
  ctx.fillStyle = headGradient;
  ctx.beginPath();
  ctx.arc(cx, headY, headRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e0a060';
  ctx.lineWidth = 1;
  ctx.stroke();
  
  const eyeOffsetX = direction === 'left' ? -headRadius * 0.25 : direction === 'right' ? headRadius * 0.25 : 0;
  const eyeOffsetY = direction === 'up' ? -headRadius * 0.15 : direction === 'down' ? headRadius * 0.15 : 0;
  const eyeSpacing = headRadius * 0.5;
  
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx - eyeSpacing + eyeOffsetX, headY - headRadius * 0.1 + eyeOffsetY, headRadius * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + eyeSpacing + eyeOffsetX, headY - headRadius * 0.1 + eyeOffsetY, headRadius * 0.18, 0, Math.PI * 2);
  ctx.fill();
  
  ctx.fillStyle = '#1a1a1a';
  const pupilOffset = headRadius * 0.08;
  ctx.beginPath();
  ctx.arc(
    cx - eyeSpacing + eyeOffsetX + pupilOffset * (direction === 'left' ? -1 : direction === 'right' ? 1 : 0),
    headY - headRadius * 0.1 + eyeOffsetY + pupilOffset * (direction === 'up' ? -1 : direction === 'down' ? 1 : 0),
    headRadius * 0.08, 0, Math.PI * 2
  );
  ctx.fill();
  ctx.beginPath();
  ctx.arc(
    cx + eyeSpacing + eyeOffsetX + pupilOffset * (direction === 'left' ? -1 : direction === 'right' ? 1 : 0),
    headY - headRadius * 0.1 + eyeOffsetY + pupilOffset * (direction === 'up' ? -1 : direction === 'down' ? 1 : 0),
    headRadius * 0.08, 0, Math.PI * 2
  );
  ctx.fill();
  
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(
    cx - eyeSpacing + eyeOffsetX - headRadius * 0.05,
    headY - headRadius * 0.15 + eyeOffsetY,
    headRadius * 0.04, 0, Math.PI * 2
  );
  ctx.fill();
  ctx.beginPath();
  ctx.arc(
    cx + eyeSpacing + eyeOffsetX - headRadius * 0.05,
    headY - headRadius * 0.15 + eyeOffsetY,
    headRadius * 0.04, 0, Math.PI * 2
  );
  ctx.fill();
  
  const armLength = baseR * 0.9;
  const armWidth = baseR * 0.35;
  const shoulderY = bodyY + bodyHeight * 0.2;
  
  ctx.fillStyle = bodyColor;
  
  const leftArmX = cx - bodyWidth / 2;
  const leftArmY = shoulderY + (direction === 'left' ? -armOffset * 3 : 0);
  ctx.beginPath();
  ctx.roundRect?.(
    leftArmX - armWidth, leftArmY,
    armWidth, armLength,
    armWidth / 2
  );
  ctx.fill();
  
  const rightArmX = cx + bodyWidth / 2;
  const rightArmY = shoulderY + (direction === 'right' ? -armOffset * 3 : 0);
  ctx.beginPath();
  ctx.roundRect?.(
    rightArmX, rightArmY,
    armWidth, armLength,
    armWidth / 2
  );
  ctx.fill();
  
  ctx.fillStyle = '#ffe0b2';
  ctx.beginPath();
  ctx.arc(leftArmX - armWidth / 2, leftArmY + armLength, headRadius * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(rightArmX + armWidth / 2, rightArmY + armLength, headRadius * 0.25, 0, Math.PI * 2);
  ctx.fill();
  
  const legWidth = baseR * 0.4;
  const legLength = baseR * 0.7;
  const legY = bodyY + bodyHeight;
  const legSpread = isWalking ? legOffset * 2 : 0;
  
  ctx.fillStyle = '#3a3a3a';
  
  ctx.beginPath();
  ctx.roundRect?.(
    cx - bodyWidth / 4 - legWidth / 2 + (direction === 'left' ? -legSpread : legSpread),
    legY,
    legWidth, legLength,
    legWidth / 2
  );
  ctx.fill();
  
  ctx.beginPath();
  ctx.roundRect?.(
    cx + bodyWidth / 4 - legWidth / 2 + (direction === 'right' ? -legSpread : legSpread),
    legY,
    legWidth, legLength,
    legWidth / 2
  );
  ctx.fill();
  
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.ellipse(
    cx - bodyWidth / 4 + (direction === 'left' ? -legSpread : legSpread),
    legY + legLength, legWidth * 0.7, legWidth * 0.35, 0, 0, Math.PI * 2
  );
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(
    cx + bodyWidth / 4 + (direction === 'right' ? -legSpread : legSpread),
    legY + legLength, legWidth * 0.7, legWidth * 0.35, 0, 0, Math.PI * 2
  );
  ctx.fill();
  
  if (player.team >= 0) {
    const teamColors = ['#ef4444', '#3b82f6', '#22c55e', '#eab308'];
    ctx.fillStyle = teamColors[player.team];
    ctx.beginPath();
    ctx.arc(cx + headRadius * 0.8, headY - headRadius * 0.8, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  
  const nameFontSize = Math.max(9, Math.floor(cell * 0.22));
  ctx.font = `500 ${nameFontSize}px sans-serif`;
  ctx.textAlign = 'center';
  const nameMetrics = ctx.measureText(player.name);
  const nameWidth = nameMetrics.width;
  const namePadding = 6;
  const nameBgWidth = nameWidth + namePadding * 2;
  const nameBgHeight = nameFontSize + 4;
  const nameBgX = cx - nameBgWidth / 2;
  const nameBgY = headY - headRadius - nameBgHeight - 6;
  
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.beginPath();
  ctx.roundRect?.(nameBgX, nameBgY, nameBgWidth, nameBgHeight, 6);
  ctx.fill();
  
  ctx.fillStyle = '#fff';
  ctx.fillText(player.name, cx, nameBgY + nameFontSize + 2);
  
  const barWidth = bodyWidth * 0.9;
  const barHeight = 3;
  const barX = cx - barWidth / 2;
  const barY = legY + legLength + 6;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(barX, barY, barWidth, barHeight);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(barX, barY, (barWidth * Math.min(player.maxBombs, 5)) / 5, barHeight);
}

function lightenColor(color: string, amount: number): string {
  const hex = color.replace('#', '');
  const r = Math.min(255, parseInt(hex.substr(0, 2), 16) + Math.round(255 * amount));
  const g = Math.min(255, parseInt(hex.substr(2, 2), 16) + Math.round(255 * amount));
  const b = Math.min(255, parseInt(hex.substr(4, 2), 16) + Math.round(255 * amount));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function darkenColor(color: string, amount: number): string {
  const hex = color.replace('#', '');
  const r = Math.max(0, parseInt(hex.substr(0, 2), 16) - Math.round(255 * amount));
  const g = Math.max(0, parseInt(hex.substr(2, 2), 16) - Math.round(255 * amount));
  const b = Math.max(0, parseInt(hex.substr(4, 2), 16) - Math.round(255 * amount));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}