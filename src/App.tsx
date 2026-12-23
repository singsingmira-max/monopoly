import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bot,
  Check,
  ChevronRight,
  CircleDollarSign,
  Crown,
  Dice5,
  Eye,
  EyeOff,
  Gift,
  LockKeyhole,
  LogOut,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Trash2,
  Users,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { supabase } from './lib/supabase';

type AdminName = 'Xypken' | 'sbahbas';
type Role = 'worker' | 'admin';
type ModalType = 'chance' | 'boost' | 'trap' | 'rollback' | 'finish' | 'safe' | null;
type CellKind = 'normal' | 'chance' | 'boost' | 'trap' | 'rollback' | 'safe' | 'finish';

type PrizeSettings = {
  firstPrize: string;
  secondPrize: string;
  thirdPrize: string;
  safeReward: string;
  lapBonus: string;
  seasonBonus: string;
};

type Player = {
  id: string;
  name: string;
  avatar: number;
  position: number;
  score: number;
};

type Session = {
  role: Role;
  name: string;
  avatar?: number;
};

const defaultPrizes: PrizeSettings = {
  firstPrize: '$150 + выбор смен',
  secondPrize: '$100 + выбор смен',
  thirdPrize: '$50 + выбор смен',
  safeReward: '+$10 на баланс',
  lapBonus: '+1% к ставке',
  seasonBonus: 'Спецбонус сезона: дополнительный выходной',
};

const avatarPositions = [
  '0% 0%',
  '50% 0%',
  '100% 0%',
  '0% 100%',
  '50% 100%',
  '100% 100%',
];

const petalData = [
  { left: 4, delay: -2, duration: 13, size: 10 },
  { left: 11, delay: -8, duration: 16, size: 7 },
  { left: 19, delay: -5, duration: 11, size: 12 },
  { left: 28, delay: -12, duration: 18, size: 8 },
  { left: 37, delay: -3, duration: 14, size: 9 },
  { left: 46, delay: -9, duration: 17, size: 6 },
  { left: 54, delay: -14, duration: 12, size: 11 },
  { left: 63, delay: -1, duration: 19, size: 8 },
  { left: 72, delay: -7, duration: 15, size: 10 },
  { left: 81, delay: -10, duration: 13, size: 7 },
  { left: 91, delay: -4, duration: 16, size: 12 },
];

const initialPlayers: Player[] = [
  { id: 'mira', name: 'Мира', avatar: 1, position: 6, score: 120 },
  { id: 'ren', name: 'Рэн', avatar: 4, position: 12, score: 92 },
  { id: 'sora', name: 'Сора', avatar: 6, position: 21, score: 78 },
];

const cellKinds: Record<number, CellKind> = {
  4: 'chance',
  7: 'trap',
  9: 'safe',
  12: 'boost',
  15: 'chance',
  18: 'rollback',
  23: 'safe',
  28: 'boost',
  31: 'trap',
  35: 'rollback',
  40: 'finish',
};

const cellLabels: Record<CellKind, string> = {
  normal: '',
  chance: 'Шанс',
  boost: 'Буст',
  trap: 'Ловушка',
  rollback: 'Откат',
  safe: 'Сейф',
  finish: 'Финиш',
};

const eventContent: Record<Exclude<NonNullable<ModalType>, 'finish' | 'safe'>, { title: string; text: string; image: string; tone: string }> = {
  chance: {
    title: 'Карта Шанса',
    text: 'Колесо удачи повернулось в твою сторону. Забирай бонус и продолжай свой забег.',
    image: '/assets/anime/image copy 2.png',
    tone: 'rose',
  },
  boost: {
    title: 'Буст активирован',
    text: 'Сияющая карта открывает короткий путь. Твой следующий бросок получает особую силу.',
    image: '/assets/anime/image copy 2.png',
    tone: 'gold',
  },
  trap: {
    title: 'Ловушка!',
    text: 'Осторожнее — этот сектор любит сюрпризы. Передохни и приготовься к следующему ходу.',
    image: '/assets/anime/image copy 3.png',
    tone: 'orange',
  },
  rollback: {
    title: 'Откат хода',
    text: 'Бомба-персонаж устроила маленький хаос. Вернись на несколько клеток и не сбивай темп.',
    image: '/assets/anime/image copy 3.png',
    tone: 'orange',
  },
};

function Avatar({ index, size = 'medium' }: { index: number; size?: 'small' | 'medium' | 'large' }) {
  return (
    <span
      className={`avatar avatar-${size}`}
      style={{
        backgroundImage: "url('/assets/anime/image copy.png')",
        backgroundPosition: avatarPositions[Math.max(0, Math.min(index - 1, 5))],
      }}
      aria-label="Аниме-аватар"
    />
  );
}

function SakuraPetals() {
  return (
    <div className="petals" aria-hidden="true">
      {petalData.map((petal, index) => (
        <span
          className="petal"
          key={index}
          style={{
            left: `${petal.left}%`,
            width: petal.size,
            height: petal.size * 0.58,
            animationDelay: `${petal.delay}s`,
            animationDuration: `${petal.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

function readLocalPlayers(): Player[] {
  const saved = window.localStorage.getItem('workopoly-players');
  if (!saved) return initialPlayers;
  try {
    return JSON.parse(saved) as Player[];
  } catch {
    return initialPlayers;
  }
}

async function loadPlayers(): Promise<Player[]> {
  const fallback = readLocalPlayers();
  if (!supabase) return fallback;

  const { data, error } = await supabase
    .from('game_players')
    .select('id, name, avatar, position, score')
    .order('created_at', { ascending: true });
  if (error || !data || data.length === 0) return fallback;

  return data.map((player) => ({
    id: player.id,
    name: player.name,
    avatar: player.avatar,
    position: player.position,
    score: player.score,
  }));
}

async function syncPlayers(players: Player[]): Promise<void> {
  if (!supabase || players.length === 0) return;
  const { error } = await supabase.from('game_players').upsert(
    players.map((player) => ({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      position: player.position,
      score: player.score,
      updated_at: new Date().toISOString(),
    })),
    { onConflict: 'id' },
  );
  if (error) console.error('game players sync failed', error);
}

async function deleteRemotePlayer(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('game_players').delete().eq('id', id);
  if (error) console.error('game player delete failed', error);
}

async function resetRemotePlayers(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('game_players').delete().neq('id', '');
  if (error) console.error('game players reset failed', error);
}

async function loadPrizes(): Promise<PrizeSettings> {
  const saved = window.localStorage.getItem('workopoly-prizes');
  let fallback = defaultPrizes;
  if (saved) {
    try {
      fallback = { ...defaultPrizes, ...JSON.parse(saved) } as PrizeSettings;
    } catch {
      fallback = defaultPrizes;
    }
  }

  if (!supabase) return fallback;
  const { data, error } = await supabase.from('game_settings').select('*').eq('id', 1).maybeSingle();
  if (error || !data) return fallback;

  return {
    firstPrize: data.first_prize,
    secondPrize: data.second_prize,
    thirdPrize: data.third_prize,
    safeReward: data.safe_reward,
    lapBonus: data.lap_bonus,
    seasonBonus: data.season_bonus,
  };
}

function normalizeAdminName(name: string): AdminName | null {
  const normalized = name.trim().toLowerCase();
  if (normalized === 'xypken') return 'Xypken';
  if (normalized === 'sbahbas') return 'sbahbas';
  return null;
}

function verifyAdmin(name: string, password: string): boolean {
  const adminName = normalizeAdminName(name);
  if (!adminName) return false;
  const storedPassword = window.localStorage.getItem(`workopoly-password-${adminName}`) ?? 'admin2026';
  return password === storedPassword;
}

function fieldToDb(settings: PrizeSettings): Record<string, string> {
  return {
    p_first_prize: settings.firstPrize,
    p_second_prize: settings.secondPrize,
    p_third_prize: settings.thirdPrize,
    p_safe_reward: settings.safeReward,
    p_lap_bonus: settings.lapBonus,
    p_season_bonus: settings.seasonBonus,
  };
}

async function savePrizes(admin: AdminName, currentPassword: string, settings: PrizeSettings, newPassword: string): Promise<void> {
  if (!verifyAdmin(admin, currentPassword)) throw new Error('Неверный текущий пароль');

  window.localStorage.setItem('workopoly-prizes', JSON.stringify(settings));
  if (newPassword) window.localStorage.setItem(`workopoly-password-${admin}`, newPassword);
  if (!supabase) return;

  const { error } = await supabase.rpc('update_game_settings', {
    p_admin_username: admin.toLowerCase(),
    p_current_password: currentPassword,
    ...fieldToDb(settings),
    p_new_password: newPassword || null,
  });
  if (error) throw new Error('Не удалось сохранить настройки');
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [adminTab, setAdminTab] = useState<'board' | 'settings'>('board');
  const [prizes, setPrizes] = useState<PrizeSettings>(defaultPrizes);
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [isLoadingPrizes, setIsLoadingPrizes] = useState(true);
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    Promise.all([loadPrizes(), loadPlayers()]).then(([loadedPrizes, loadedPlayers]) => {
      setPrizes(loadedPrizes);
      setPlayers(loadedPlayers);
      setIsLoadingPrizes(false);
    });

    const savedAdminSession = window.localStorage.getItem('workopoly-admin-session');
    if (savedAdminSession) {
      try {
        const parsed = JSON.parse(savedAdminSession) as { role?: string; name?: string };
        const adminName = parsed.role === 'admin' && parsed.name ? normalizeAdminName(parsed.name) : null;
        if (adminName) setSession({ role: 'admin', name: adminName });
      } catch {
        window.localStorage.removeItem('workopoly-admin-session');
      }
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== 'workopoly-players' || !event.newValue) return;
      try {
        setPlayers(JSON.parse(event.newValue) as Player[]);
      } catch {
        return;
      }
    };
    window.addEventListener('storage', handleStorage);

    const channel = supabase
      ?.channel('game-players-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_players' }, () => {
        loadPlayers().then((nextPlayers) => {
          setPlayers((current) => JSON.stringify(current) === JSON.stringify(nextPlayers) ? current : nextPlayers);
        });
      })
      .subscribe();

    return () => {
      window.removeEventListener('storage', handleStorage);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem('workopoly-players', JSON.stringify(players));
    void syncPlayers(players);
  }, [players]);

  const enterWorker = (name: string, avatar: number) => {
    const cleanName = name.trim();
    if (!cleanName) {
      setLoginError('Введи ник, чтобы выйти на поле.');
      return;
    }

    const existing = players.find((player) => player.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      setSession({ role: 'worker', name: existing.name, avatar: existing.avatar });
      return;
    }

    const newPlayer: Player = {
      id: `${cleanName.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '-')}-${Date.now()}`,
      name: cleanName,
      avatar,
      position: 0,
      score: 0,
    };
    setPlayers((current) => [...current, newPlayer]);
    setSession({ role: 'worker', name: cleanName, avatar });
  };

  const enterAdmin = (name: AdminName, password: string) => {
    setLoginError('');
    setAdminTab('board');
    const adminName = normalizeAdminName(name);
    if (!adminName || !verifyAdmin(adminName, password)) {
      setLoginError('Неверный пароль администратора.');
      return;
    }

    const adminSession: Session = { role: 'admin', name: adminName };
    window.localStorage.setItem('workopoly-admin-session', JSON.stringify(adminSession));
    setSession(adminSession);
  };

  const removePlayer = (id: string) => {
    setPlayers((current) => current.filter((player) => player.id !== id));
    void deleteRemotePlayer(id);
  };

  const resetSeason = () => {
    setPlayers((current) => current.map((player) => ({ ...player, position: 0, score: 0 })));
    void resetRemotePlayers();
  };

  const logout = () => {
    window.localStorage.removeItem('workopoly-admin-session');
    setSession(null);
  };

  if (isLoadingPrizes) {
    return <div className="loading-screen"><Sparkles size={24} /> Загружаем сезонные награды...</div>;
  }

  return (
    <div className="app-shell">
      <SakuraPetals />
      {!session && <LoginScreen onWorkerLogin={enterWorker} onAdminLogin={enterAdmin} error={loginError} />}
      {session?.role === 'worker' && (
        <GameScreen
          session={session}
          prizes={prizes}
          players={players}
          setPlayers={setPlayers}
          onLogout={logout}
        />
      )}
      {session?.role === 'admin' && adminTab === 'board' && (
        <GameScreen
          session={session}
          prizes={prizes}
          players={players}
          setPlayers={setPlayers}
          onLogout={logout}
          adminMode
          onOpenSettings={() => setAdminTab('settings')}
          onRemovePlayer={removePlayer}
          onResetSeason={resetSeason}
        />
      )}
      {session?.role === 'admin' && adminTab === 'settings' && (
        <AdminPanel
          admin={session.name as AdminName}
          prizes={prizes}
          setPrizes={setPrizes}
          onLogout={logout}
          onOpenBoard={() => setAdminTab('board')}
        />
      )}
    </div>
  );
}

function LoginScreen({
  onWorkerLogin,
  onAdminLogin,
  error,
}: {
  onWorkerLogin: (name: string, avatar: number) => void;
  onAdminLogin: (name: AdminName, password: string) => void;
  error: string;
}) {
  const [mode, setMode] = useState<'worker' | 'admin'>('worker');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(1);
  const [adminName, setAdminName] = useState<AdminName>('Xypken');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mode === 'worker') {
      onWorkerLogin(name, avatar);
      return;
    }
    setIsSubmitting(true);
    onAdminLogin(adminName, password);
    setIsSubmitting(false);
  };

  return (
    <main className="login-layout">
      <section className="login-hero">
        <div className="eyebrow"><Sparkles size={15} /> WORKOPOLY / SEASON 02</div>
        <h1>Твой ход.<br /><span>Твой приз.</span></h1>
        <p className="hero-copy">Рабочая монополия с характером аниме. Собирай бонусы, обходи ловушки и забери место на пьедестале.</p>
        <div className="hero-art-wrap">
          <img className="hero-art" src="/assets/anime/image.png" alt="Персонаж с золотыми кубиками" />
          <div className="hero-art-glow" />
          <div className="floating-badge"><Dice5 size={17} /><span><strong>40</strong> клеток<br />до финиша</span></div>
        </div>
      </section>

      <section className="login-card panel-glass">
        <div className="brand-lockup"><div className="brand-mark"><Star size={19} fill="currentColor" /></div><div><strong>WORKOPOLY</strong><span>anime board club</span></div></div>
        <div className="login-heading"><span className="section-kicker">ДОБРО ПОЖАЛОВАТЬ</span><h2>Войти в игру</h2><p>Выбери режим доступа и приготовься к броску.</p></div>
        <div className="mode-switch" role="tablist" aria-label="Режим входа">
          <button className={mode === 'worker' ? 'active' : ''} onClick={() => setMode('worker')} type="button"><Users size={17} /> Воркер</button>
          <button className={mode === 'admin' ? 'active' : ''} onClick={() => setMode('admin')} type="button"><ShieldCheck size={17} /> Админ</button>
        </div>
        <form onSubmit={submit} className="login-form">
          {mode === 'worker' ? (
            <>
              <label>Твой ник<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Например, Акира" maxLength={32} autoFocus /></label>
              <div className="avatar-picker"><div className="field-caption">Выбери своего персонажа</div><div className="avatar-grid">{avatarPositions.map((_, index) => <button key={index} type="button" className={avatar === index + 1 ? 'selected' : ''} onClick={() => setAvatar(index + 1)}><Avatar index={index + 1} size="medium" />{avatar === index + 1 && <span className="avatar-check"><Check size={12} /></span>}</button>)}</div></div>
              <button className="primary-button" type="submit">Выйти на поле <ChevronRight size={18} /></button>
              <p className="hint"><Zap size={14} /> Вход без пароля — только ник и аватар.</p>
            </>
          ) : (
            <>
              <label>Имя администратора<select value={adminName} onChange={(event) => setAdminName(event.target.value as AdminName)}><option>Xypken</option><option>sbahbas</option></select></label>
              <label>Пароль<div className="password-field"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Введи пароль" autoFocus /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
              <button className="primary-button" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Проверяем...' : 'Открыть админ-панель'} <LockKeyhole size={17} /></button>
              <p className="hint"><ShieldCheck size={14} /> Администраторы не отображаются на поле и в рейтинге.</p>
            </>
          )}
          {error && <div className="form-error">{error}</div>}
        </form>
        <div className="login-footer"><span>СЕЗОННЫЙ РЕЙТИНГ</span><strong>До финала осталось 12 дней</strong></div>
      </section>
    </main>
  );
}

function GameScreen({
  session,
  prizes,
  players,
  setPlayers,
  onLogout,
  adminMode = false,
  onOpenSettings,
  onRemovePlayer,
  onResetSeason,
}: {
  session: Session;
  prizes: PrizeSettings;
  players: Player[];
  setPlayers: (update: Player[] | ((current: Player[]) => Player[])) => void;
  onLogout: () => void;
  adminMode?: boolean;
  onOpenSettings?: () => void;
  onRemovePlayer?: (id: string) => void;
  onResetSeason?: () => void;
}) {
  const [isRolling, setIsRolling] = useState(false);
  const [diceValue, setDiceValue] = useState(5);
  const [modal, setModal] = useState<ModalType>(null);
  const [lastMove, setLastMove] = useState('Готов к броску');
  const [testRoll, setTestRoll] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState(players[0]?.id ?? '');
  const [rewardAmount, setRewardAmount] = useState('70');
  const [newWorkerName, setNewWorkerName] = useState('');
  const [newWorkerAvatar, setNewWorkerAvatar] = useState(1);
  const currentPlayer = players.find((player) => player.name === session.name);
  const targetPlayer = adminMode ? players.find((player) => player.id === selectedPlayerId) : currentPlayer;
  const ranking = useMemo(() => [...players].sort((a, b) => b.score - a.score), [players]);

  useEffect(() => {
    if (adminMode && !players.some((player) => player.id === selectedPlayerId)) {
      setSelectedPlayerId(players[0]?.id ?? '');
    }
  }, [adminMode, players, selectedPlayerId]);

  const finishRoll = (playerId: string, value: number, reward: number, fromTelegram: boolean) => {
    const player = players.find((item) => item.id === playerId);
    if (!player) {
      setIsRolling(false);
      setTestRoll(false);
      return;
    }

    const target = player.position + value;
    const reachedFinish = target >= 40;
    const nextPosition = reachedFinish ? 40 : target;
    const kind = cellKinds[nextPosition] ?? 'normal';
    setPlayers((current) => current.map((item) => item.id === playerId ? { ...item, position: nextPosition, score: item.score + reward } : item));
    setDiceValue(value);
    setLastMove(reachedFinish ? `${player.name} достиг финишной прямой!` : `${player.name}: ${value} шагов до клетки ${nextPosition}`);
    setTimeout(() => {
      setIsRolling(false);
      setTestRoll(false);
      setModal(reachedFinish ? 'finish' : kind === 'normal' ? null : kind);
    }, fromTelegram ? 900 : 650);
  };

  const startRoll = (playerId: string, reward: number, fromTelegram = false) => {
    if (isRolling || !players.some((player) => player.id === playerId)) return;
    setIsRolling(true);
    setTestRoll(fromTelegram);
    const value = Math.floor(Math.random() * 6) + 1;
    setDiceValue(value);
    setTimeout(() => finishRoll(playerId, value, reward, fromTelegram), 1000);
  };

  const rollDice = (fromTelegram = false) => {
    if (!targetPlayer) return;
    startRoll(targetPlayer.id, adminMode ? 0 : Math.floor(Math.random() * 16) + 4, fromTelegram);
  };

  const grantReward = (amount: number) => {
    if (!targetPlayer) return;
    setRewardAmount(String(amount));
    startRoll(targetPlayer.id, amount);
  };

  const addWorker = () => {
    const cleanName = newWorkerName.trim();
    if (!cleanName || players.some((player) => player.name.toLowerCase() === cleanName.toLowerCase())) return;
    const player: Player = {
      id: `${cleanName.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '-')}-${Date.now()}`,
      name: cleanName,
      avatar: newWorkerAvatar,
      position: 0,
      score: 0,
    };
    setPlayers((current) => [...current, player]);
    setSelectedPlayerId(player.id);
    setNewWorkerName('');
  };

  return (
    <main className="game-layout">
      <header className="topbar">
        <div className="brand-lockup"><div className="brand-mark"><Star size={17} fill="currentColor" /></div><div><strong>WORKOPOLY</strong><span>{adminMode ? 'control room / live' : 'field / season 02'}</span></div></div>
        {adminMode && <nav className="admin-tabs" aria-label="Разделы админ-панели"><button className="active" type="button"><span>🎲</span> Игровая доска и управление</button><button type="button" onClick={onOpenSettings}><Settings size={15} /> Настройка призов и бота</button></nav>}
        <div className="topbar-actions"><div className="online-pill"><span /> live board</div>{adminMode && <div className="admin-user mini"><span className="admin-avatar"><ShieldCheck size={15} /></span><strong>{session.name}</strong></div>}<button className="icon-button" onClick={onLogout} aria-label="Выйти"><LogOut size={17} /></button></div>
      </header>
      <section className="game-content">
        <div className="board-column">
          <div className="board-heading"><div><span className="section-kicker">{adminMode ? 'CONTROL ROOM / LIVE BOARD' : 'СЕЗОН 02 / ЛИЧНОЕ ПОЛЕ'}</span><h2>{adminMode ? 'Игровая доска' : 'Большой забег'}</h2></div><div className="turn-chip"><span className="turn-dot" /> {adminMode ? 'Управление: ' : 'Ход: '}<strong>{targetPlayer?.name ?? 'ожидание игрока'}</strong></div></div>
          <div className="board-frame">
            <div className="board-grid">{Array.from({ length: 40 }, (_, index) => { const number = index + 1; const kind = cellKinds[number] ?? 'normal'; return <BoardCell key={number} number={number} kind={kind} players={players.filter((player) => player.position === number)} />; })}</div>
            <div className="board-center"><div className="center-orbit orbit-one" /><div className="center-orbit orbit-two" /><div className={`dice-3d ${isRolling ? 'dice-3d-rolling' : ''}`}><span>{diceValue}</span></div><img src="/assets/anime/image.png" alt="Аниме-персонаж с золотыми кубиками" /><div className="center-die-label">GOLDEN<br /><strong>ROLL</strong></div></div>
          </div>
          <div className="board-actions"><div className="move-status"><span className="status-icon"><Zap size={16} /></span><div><strong>{lastMove}</strong><span>{targetPlayer?.position ? `Клетка ${targetPlayer.position} из 40` : 'Начальная позиция'}</span></div></div><button className={`roll-button ${isRolling ? 'rolling' : ''}`} onClick={() => rollDice()} disabled={isRolling || !targetPlayer}><Dice5 size={21} /> {isRolling ? 'Кубик летит...' : adminMode ? 'Сделать ход' : 'Бросить кубик'}<span className="roll-number">{diceValue}</span></button></div>
          {testRoll && <div className="telegram-roll-banner"><Bot size={18} /><span>Тестовый бросок из Telegram</span><strong>Кубик выпал: {diceValue}</strong></div>}
        </div>
        <aside className="game-sidebar">
          {adminMode && <AdminControls players={players} selectedPlayerId={selectedPlayerId} setSelectedPlayerId={setSelectedPlayerId} rewardAmount={rewardAmount} setRewardAmount={setRewardAmount} newWorkerName={newWorkerName} setNewWorkerName={setNewWorkerName} newWorkerAvatar={newWorkerAvatar} setNewWorkerAvatar={setNewWorkerAvatar} onAddWorker={addWorker} onGrantReward={grantReward} onRemovePlayer={() => targetPlayer && onRemovePlayer?.(targetPlayer.id)} onResetSeason={onResetSeason} />}
          <PrizeFund prizes={prizes} compact={false} />
          <section className="sidebar-card players-card"><div className="card-heading"><div><span className="section-kicker">НА ПОЛЕ</span><h3>Игроки</h3></div><span className="count-badge">{players.length}</span></div><div className="player-list">{ranking.map((player, index) => <div className={`player-row ${player.id === targetPlayer?.id ? 'current' : ''}`} key={player.id}><span className="rank">{String(index + 1).padStart(2, '0')}</span><Avatar index={player.avatar} size="small" /><div className="player-name"><strong>{player.name}</strong><span>клетка {player.position || 'старт'}</span></div><b>{player.score}</b></div>)}</div><div className="rating-note"><Trophy size={15} /> Админы наблюдают из тени</div></section>
          <section className="sidebar-card next-card"><div className="next-card-icon"><Gift size={18} /></div><div><span className="section-kicker">СЛЕДУЮЩИЙ РУБЕЖ</span><strong>Сейф на клетке 23</strong><span>{prizes.safeReward}</span></div></section>
          <button className="telegram-test" onClick={() => rollDice(true)} disabled={isRolling || !targetPlayer}><Bot size={17} /> <span>🎲 Тест броска из ТГ</span><small>показать большую анимацию</small></button>
        </aside>
      </section>
      {modal && <EventModal type={modal} prizes={prizes} onClose={() => setModal(null)} />}
    </main>
  );
}

function AdminControls({
  players,
  selectedPlayerId,
  setSelectedPlayerId,
  rewardAmount,
  setRewardAmount,
  newWorkerName,
  setNewWorkerName,
  newWorkerAvatar,
  setNewWorkerAvatar,
  onAddWorker,
  onGrantReward,
  onRemovePlayer,
  onResetSeason,
}: {
  players: Player[];
  selectedPlayerId: string;
  setSelectedPlayerId: (value: string) => void;
  rewardAmount: string;
  setRewardAmount: (value: string) => void;
  newWorkerName: string;
  setNewWorkerName: (value: string) => void;
  newWorkerAvatar: number;
  setNewWorkerAvatar: (value: number) => void;
  onAddWorker: () => void;
  onGrantReward: (amount: number) => void;
  onRemovePlayer: () => void;
  onResetSeason?: () => void;
}) {
  return <section className="sidebar-card admin-controls"><div className="card-heading"><div><span className="section-kicker">GAME MASTER</span><h3>Управление игроками</h3></div><ShieldCheck size={18} /></div><div className="control-group"><label>Активный воркер<select value={selectedPlayerId} onChange={(event) => setSelectedPlayerId(event.target.value)}>{players.length === 0 && <option value="">Нет игроков</option>}{players.map((player) => <option key={player.id} value={player.id}>{player.name} · клетка {player.position}</option>)}</select></label><label>Сумма начисления<div className="money-input-wrap"><span>$</span><input className="money-field" type="number" min="0" value={rewardAmount} onChange={(event) => setRewardAmount(event.target.value)} /></div></label><div className="quick-rewards"><button type="button" onClick={() => onGrantReward(70)}>+$70</button><button type="button" onClick={() => onGrantReward(150)}>+$150</button><button type="button" className="primary-button" onClick={() => onGrantReward(Math.max(0, Number(rewardAmount) || 0))} disabled={!selectedPlayerId}>Начислить и сделать ход <Zap size={14} /></button></div></div><div className="control-divider" /><div className="control-group add-worker-group"><div className="settings-section-title"><UserPlus size={15} /><span>Добавить воркера</span></div><input value={newWorkerName} onChange={(event) => setNewWorkerName(event.target.value)} placeholder="Имя воркера" maxLength={32} /><div className="add-worker-row"><select value={newWorkerAvatar} onChange={(event) => setNewWorkerAvatar(Number(event.target.value))}>{avatarPositions.map((_, index) => <option key={index} value={index + 1}>Аватар {index + 1}</option>)}</select><button type="button" className="secondary-button" onClick={onAddWorker}><UserPlus size={15} /> Добавить</button></div></div><div className="admin-danger-actions"><button type="button" className="danger-button" onClick={onRemovePlayer} disabled={!selectedPlayerId}><Trash2 size={15} /> Удалить воркера</button><button type="button" className="reset-button" onClick={onResetSeason}><RotateCcw size={15} /> Сбросить сезон</button></div></section>;
}

function BoardCell({ number, kind, players }: { number: number; kind: CellKind; players: Player[] }) {
  return <div className={`board-cell cell-${kind} ${players.length ? 'occupied' : ''}`}><span className="cell-number">{String(number).padStart(2, '0')}</span>{kind !== 'normal' && <span className="cell-label">{cellLabels[kind]}</span>}<div className="cell-players">{players.map((player) => <Avatar key={player.id} index={player.avatar} size="small" />)}</div></div>;
}

function PrizeFund({ prizes, compact }: { prizes: PrizeSettings; compact: boolean }) {
  return <section className={`prize-fund ${compact ? 'compact' : ''}`}><div className="prize-topline"><span className="trophy-orb"><Trophy size={16} /></span><div><span className="section-kicker">СЕЗОННЫЙ БОНУС</span><h3>🏆 Призовой фонд</h3></div><Sparkles size={17} className="prize-spark" /></div><div className="podium-row"><div className="prize-item second"><span className="place">2</span><strong>{prizes.secondPrize}</strong><small>серебро</small></div><div className="prize-item first"><span className="place"><Crown size={14} /></span><strong>{prizes.firstPrize}</strong><small>чемпион</small></div><div className="prize-item third"><span className="place">3</span><strong>{prizes.thirdPrize}</strong><small>бронза</small></div></div><div className="bonus-strip"><span><CircleDollarSign size={15} /> Сейф: <b>{prizes.safeReward}</b></span><span><RotateCcw size={14} /> Круг: <b>{prizes.lapBonus}</b></span></div><div className="season-line"><Star size={14} fill="currentColor" /> {prizes.seasonBonus}</div></section>;
}

function EventModal({ type, prizes, onClose }: { type: Exclude<ModalType, null>; prizes: PrizeSettings; onClose: () => void }) {
  if (type === 'finish') return <div className="modal-backdrop"><div className="event-modal finish-modal"><button className="modal-close" onClick={onClose} aria-label="Закрыть"><X size={19} /></button><div className="finish-rays" /><img src="/assets/anime/image copy 4.png" alt="Торжественный баннер с монетами и сундуками" /><div className="finish-copy"><span className="section-kicker">LEVEL COMPLETE / 40</span><h2>Финиш достигнут!</h2><p>Ты прошёл поле и открыл сундук сезона. Награда уже ждёт своего героя.</p><div className="finish-prizes"><span><b>01</b>{prizes.firstPrize}</span><span><b>02</b>{prizes.secondPrize}</span><span><b>03</b>{prizes.thirdPrize}</span></div><button className="primary-button" onClick={onClose}>Забрать славу <Trophy size={17} /></button></div></div></div>;
  if (type === 'safe') return <div className="modal-backdrop"><div className="event-modal safe-modal"><button className="modal-close" onClick={onClose} aria-label="Закрыть"><X size={19} /></button><img src="/assets/anime/image copy 4.png" alt="Сундук с монетами" /><div><span className="section-kicker">SAFE ZONE</span><h2>Сейф открыт</h2><p>Сезонный сундук добавляет к твоему результату:</p><strong className="big-reward">{prizes.safeReward}</strong><button className="primary-button" onClick={onClose}>Продолжить путь <ChevronRight size={17} /></button></div></div></div>;
  const content = eventContent[type];
  return <div className="modal-backdrop"><div className={`event-modal event-${content.tone}`}><button className="modal-close" onClick={onClose} aria-label="Закрыть"><X size={19} /></button><div className="event-copy"><span className="event-icon">{type === 'chance' || type === 'boost' ? <Sparkles size={21} /> : <Zap size={21} />}</span><span className="section-kicker">SPECIAL TILE</span><h2>{content.title}</h2><p>{content.text}</p><button className="primary-button" onClick={onClose}>Понятно <ChevronRight size={17} /></button></div><img src={content.image} alt={content.title} /></div></div>;
}

function AdminPanel({ admin, prizes, setPrizes, onLogout, onOpenBoard }: { admin: AdminName; prizes: PrizeSettings; setPrizes: (settings: PrizeSettings) => void; onLogout: () => void; onOpenBoard: () => void }) {
  const [form, setForm] = useState(prizes);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [botToken, setBotToken] = useState(() => window.localStorage.getItem('workopoly-bot-token') ?? '');
  const [chatId, setChatId] = useState(() => window.localStorage.getItem('workopoly-chat-id') ?? '');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [testRoll, setTestRoll] = useState(false);

  const updateField = (field: keyof PrizeSettings, value: string) => setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSaved(false);
    try {
      await savePrizes(admin, currentPassword, form, newPassword);
      setPrizes(form);
      setCurrentPassword('');
      setNewPassword('');
      setSaved(true);
    } catch {
      setError('Не удалось сохранить. Проверь текущий пароль и заполнение полей.');
    }
  };

  const saveBot = () => {
    window.localStorage.setItem('workopoly-bot-token', botToken);
    window.localStorage.setItem('workopoly-chat-id', chatId);
    setSaved(true);
  };

  return <main className="admin-layout"><header className="topbar"><div className="brand-lockup"><div className="brand-mark"><Star size={17} fill="currentColor" /></div><div><strong>WORKOPOLY</strong><span>control room / private</span></div></div><nav className="admin-tabs" aria-label="Разделы админ-панели"><button type="button" onClick={onOpenBoard}><span>🎲</span> Игровая доска и управление</button><button className="active" type="button"><Settings size={15} /> Настройка призов и бота</button></nav><div className="admin-user"><span className="admin-avatar"><ShieldCheck size={17} /></span><span><small>ADMIN ACCESS</small><strong>{admin}</strong></span><button className="icon-button" onClick={onLogout} aria-label="Выйти"><LogOut size={17} /></button></div></header><section className="admin-content"><div className="admin-heading"><div><span className="section-kicker">ПАНЕЛЬ УПРАВЛЕНИЯ / {admin.toUpperCase()}</span><h1>Настройка призов и бота</h1><p>Настрой фонд сезона — изменения сразу увидят все воркеры на поле.</p></div><div className="private-badge"><LockKeyhole size={16} /> PRIVATE / hidden on board</div></div><div className="admin-grid"><form className="settings-card panel-glass" onSubmit={submit}><div className="card-heading"><div><span className="section-kicker">PRIZE POOL EDITOR</span><h2>Призовой фонд</h2></div><Settings size={21} /></div><div className="settings-section"><div className="settings-section-title"><Crown size={17} /><span>Пьедестал финиша</span></div><div className="prize-input-grid"><PrizeInput label="1 место" value={form.firstPrize} onChange={(value) => updateField('firstPrize', value)} accent="gold" /><PrizeInput label="2 место" value={form.secondPrize} onChange={(value) => updateField('secondPrize', value)} accent="silver" /><PrizeInput label="3 место" value={form.thirdPrize} onChange={(value) => updateField('thirdPrize', value)} accent="bronze" /></div></div><div className="settings-section"><div className="settings-section-title"><Gift size={17} /><span>Специальные награды</span></div><label>Клетка «Сейф»<input value={form.safeReward} onChange={(event) => updateField('safeReward', event.target.value)} /></label><label>Полный круг<small>Бонус за прохождение 40 клеток</small><input value={form.lapBonus} onChange={(event) => updateField('lapBonus', event.target.value)} /></label><label>Бонус сезона<small>Особая награда для финального окна</small><input value={form.seasonBonus} onChange={(event) => updateField('seasonBonus', event.target.value)} /></label></div><div className="settings-section"><div className="settings-section-title"><LockKeyhole size={17} /><span>Смена пароля</span></div><label>Текущий пароль<input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Подтвердить изменения" /></label><label>Новый пароль <small>необязательно, минимум 6 символов</small><input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Оставь пустым без смены" /></label></div>{error && <div className="form-error">{error}</div>}{saved && <div className="saved-message"><Check size={16} /> Сохранено и опубликовано на поле.</div>}<button className="primary-button save-button" type="submit"><Save size={17} /> Сохранить призовой фонд</button></form><div className="admin-preview"><PrizeFund prizes={form} compact /><section className="settings-card telegram-card"><div className="card-heading"><div><span className="section-kicker">TELEGRAM BRIDGE</span><h2>Подключение бота</h2></div><Bot size={21} /></div><p>Настройка канала для тестовых бросков и крупных уведомлений на игровом экране.</p><label>Bot API Token<input value={botToken} onChange={(event) => setBotToken(event.target.value)} placeholder="123456:ABC..." /></label><label>Chat ID<input value={chatId} onChange={(event) => setChatId(event.target.value)} placeholder="-100..." /></label><button type="button" className="secondary-button" onClick={saveBot}><Save size={16} /> Сохранить подключение</button><button type="button" className={`telegram-test admin-test ${testRoll ? 'rolling' : ''}`} onClick={() => { setTestRoll(true); window.setTimeout(() => setTestRoll(false), 1400); }}><Dice5 size={18} /> 🎲 Тест броска из ТГ<small>{testRoll ? 'Кубик летит...' : 'Показать большую анимацию'}</small></button></section><section className="visibility-card"><Eye size={17} /><div><strong>Админы скрыты</strong><span>Xypken и sbahbas не попадают в список игроков, рейтинг и клетки доски.</span></div></section></div></div></section></main>;
}

function PrizeInput({ label, value, onChange, accent }: { label: string; value: string; onChange: (value: string) => void; accent: 'gold' | 'silver' | 'bronze' }) {
  return <label className={`prize-input ${accent}`}><span><i />{label}</span><input value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}

export default App;
