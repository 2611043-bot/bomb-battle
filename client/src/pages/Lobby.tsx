import { useState } from 'react';
import { useGame } from '@/contexts/GameContext';

export default function Lobby() {
  const { createRoom, joinRoom, connected, error, setError } = useGame();
  const [name, setName] = useState(localStorage.getItem('bb_name') || '');
  const [roomId, setRoomId] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return alert('プレイヤー名を入力してください');
    localStorage.setItem('bb_name', name.trim());
    setError(null);
    setCreating(true);
    const res = await createRoom(name.trim());
    setCreating(false);
    if (res.ok && res.roomId) {
      window.location.hash = `#room/${res.roomId}`;
    } else {
      alert(res.reason || '部屋の作成に失敗しました');
      setError(res.reason || '部屋の作成に失敗しました');
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return alert('プレイヤー名を入力してください');
    if (!roomId.trim()) return alert('部屋番号を入力してください');
    localStorage.setItem('bb_name', name.trim());
    setError(null);
    setJoining(true);
    const res = await joinRoom(roomId.trim().toUpperCase(), name.trim(), -1);
    setJoining(false);
    if (res.ok) {
      window.location.hash = `#room/${roomId.trim().toUpperCase()}`;
    } else {
      alert(res.reason || '参加に失敗しました');
      setError(res.reason || '参加に失敗しました');
    }
  };

  return (
    <div className="lobby">
      <div className="card">
        <h1>BOMB BATTLE</h1>
        <p className="sub">ブラウザで遊べるオンライン対戦ボンバーゲーム</p>

        <div className="status">
          {connected ? <span className="ok">● サーバー接続済み</span> : <span className="bad">● サーバー接続中...</span>}
          {error && <span className="bad">{error}</span>}
        </div>

        <form className="form" onSubmit={handleCreate}>
          <label>プレイヤー名</label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例：ボンバーマン"
            disabled={creating}
          />
          <button type="submit" className="btn primary" disabled={creating}>
            {creating ? '作成中…' : '部屋を作成'}
          </button>
        </form>

        <form className="form" onSubmit={handleJoin}>
          <label>部屋番号で参加</label>
          <div className="join-row">
            <input
              value={roomId}
              onChange={(e) => setRoomId(e.target.value.toUpperCase())}
              placeholder="ABCDEF"
              maxLength={6}
              disabled={joining}
            />
            <button type="submit" className="btn" disabled={joining || !roomId.trim()}>
              {joining ? '参加中…' : '参加'}
            </button>
          </div>
        </form>

        <p className="hint">※ 部屋番号は6文字の英大文字です。作成した部屋番号を友達に伝えて一緒に遊べます。</p>
      </div>
    </div>
  );
}
