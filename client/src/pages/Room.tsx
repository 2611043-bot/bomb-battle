import { useState, useEffect } from 'react';
import { useGame } from '@/contexts/GameContext';
import { TEAMS, TEAM_LABELS } from '@/lib/teams';

type RoomProps = { roomId: string };

export default function Room({ roomId }: RoomProps) {
  const {
    roomState,
    setName,
    setTeam,
    setTeamMode,
    startGame,
    leaveRoom,
    joinRoom,
    connected,
    error,
    socketId,
  } = useGame();
  const [myTeam, setMyTeam] = useState<number>(-1);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    if (error) alert(error);
  }, [error]);

  useEffect(() => {
    const name = localStorage.getItem('bb_name') || 'プレイヤー';
    let cancelled = false;
    (async () => {
      // If we're already in this room (e.g., host who just created it), don't join again
      if (roomState && socketId && roomState.players.some((p) => p.id === socketId)) {
        if (!cancelled) setJoined(true);
        return;
      }
      const res = await joinRoom(roomId, name, -1);
      if (!cancelled) setJoined(!!res.ok);
      if (!res.ok) alert(res.reason || '参加に失敗しました');
    })();
    return () => { cancelled = true; };
  }, [roomId, joinRoom, roomState, socketId]);

  if (!connected) return <div className="room"><p className="hint">サーバーに接続中…</p></div>;
  if (!joined || !roomState) return <div className="room"><p className="hint">部屋に参加中…</p></div>;

  const isHost = roomState.players.some((p) => p.id === roomState.host);

  const counts = [0, 0, 0, 0];
  let solo = 0;
  for (const p of roomState.players) {
    if (p.team >= 0 && p.team <= 3) counts[p.team] += 1;
    else solo += 1;
  }
  const total = roomState.players.length;

  return (
    <div className="room">
      <div className="room-header">
        <h2>部屋：{roomState.roomId}</h2>
        <button className="btn ghost" onClick={leaveRoom}>部屋を出る</button>
      </div>

      <div className="room-body">
        <div className="panel players">
          <h3>プレイヤー ({total}/16)</h3>
          <div className="player-list">
            {roomState.players.map((p) => (
              <div key={p.id} className={`player-row ${p.team === -1 ? 'solo' : 'team'}`}>
                <span className="badge" style={{ backgroundColor: p.color }}>{p.team >= 0 ? (TEAM_LABELS as Record<number, string>)[p.team] : '個人'}</span>
                <span className="name">{p.name}</span>
                {p.id === roomState.host && <span className="tag">ホスト</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="panel teams">
          <h3>チーム人数</h3>
          <div className="team-list">
            {[0, 1, 2, 3].map((t) => (
              <div key={t} className="team-row">
                <span className="dot" style={{ backgroundColor: pColor(t) }} />
                <span>{(TEAM_LABELS as Record<number, string>)[t]}チーム</span>
                <span className="count">{counts[t]}人</span>
              </div>
            ))}
            <div className="team-row">
              <span className="dot" style={{ backgroundColor: '#a855f7' }} />
              <span>個人戦</span>
              <span className="count">{solo}人</span>
            </div>
          </div>
          <hr />
          <label>モード</label>
          <div className="toggle">
            <button className={!roomState.teamMode ? 'active' : ''} onClick={() => setTeamMode(false)}>個人戦</button>
            <button className={roomState.teamMode ? 'active' : ''} onClick={() => setTeamMode(true)}>チーム戦</button>
          </div>
        </div>
      </div>

      <div className="panel settings">
        <h3>自分の設定</h3>
        <label>プレイヤー名</label>
        <input defaultValue="" onChange={(e) => setName(e.target.value)} placeholder="名前を変更" />
        <label>チーム</label>
        <div className="team-select">
          <button className={myTeam === -1 ? 'active' : ''} onClick={() => { setMyTeam(-1); setTeam(-1); }}>
            個人戦
          </button>
          {TEAMS.map((t) => (
            <button key={t} className={myTeam === t ? 'active' : ''} onClick={() => { setMyTeam(t); setTeam(t); }}>
              {TEAM_LABELS[t]}
            </button>
          ))}
        </div>
        {isHost && (
          <>
            <hr />
            <button className="btn primary start" onClick={startGame} disabled={total < 2}>
              ゲームを開始 ({total}/2人以上)
            </button>
          </>
        )}
        {!isHost && <p className="hint">ホストが「ゲームを開始」を押すまでお待ちください。</p>}
      </div>
    </div>
  );
}

const TEAM_COLOR_MAP: Record<number, string> = { 0: '#ef4444', 1: '#3b82f6', 2: '#22c55e', 3: '#eab308' };

function pColor(t: number) {
  return TEAM_COLOR_MAP[t];
}
