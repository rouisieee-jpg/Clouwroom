import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Calendar,
  ChevronRight,
  Clock,
  Disc3,
  ExternalLink,
  Gamepad2,
  MessageCircle,
  Palette,
  Play,
  Star,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { Activity, AppTab, GameRoom, MusicItem, StarHistoryEntry, SubView, User } from '../../types';
import { GAME_CATALOG } from '../../data/gameCatalog';

interface HomeViewProps {
  user: User;
  onNavigateTab: (tab: AppTab) => void;
  onOpenSubView: (sub: SubView) => void;
  onQuickPlayGame: (gameKey: string, syncMode?: 'realtime' | 'async', activityId?: number) => void;
  onStarEarned: (activityName: string, newStars?: number, unlocked?: any[]) => void;
}

interface DashboardData {
  activityOfDay: Activity | null;
  pendingActivities: Activity[];
  upcomingEvents: Activity[];
  pendingRooms: (GameRoom & { myStatus: string; myScore: number; isMyTurn: boolean })[];
  popularGameKeys: { gameKey: string; playCount: number }[];
  songOfDay: MusicItem | null;
  unreadNotifications: number;
  activeMembersCount: number;
  recentStars: StarHistoryEntry[];
}

export const HomeView: React.FC<HomeViewProps> = ({
  user,
  onNavigateTab,
  onOpenSubView,
  onQuickPlayGame,
  onStarEarned,
}) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [completingActId, setCompletingActId] = useState<number | null>(null);

  const loadDashboard = async () => {
    try {
      const res = await apiFetch<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  const xpInLevel = user.xp % 300;
  const levelProgress = Math.round((xpInLevel / 300) * 100);

  const popularGames = (data?.popularGameKeys?.length
    ? data.popularGameKeys
        .map((p) => GAME_CATALOG.find((g) => g.key === p.gameKey))
        .filter(Boolean)
    : GAME_CATALOG.slice(0, 4)) as typeof GAME_CATALOG;

  const handleCompleteActivity = async (act: Activity) => {
    if (act.gameKey) {
      onQuickPlayGame(act.gameKey, act.playType === 'async' ? 'async' : 'realtime', act.id);
      return;
    }
    setCompletingActId(act.id);
    try {
      const res = await apiFetch<{ starResult: any }>(`/api/activities/${act.id}/complete`, {
        method: 'POST',
      });
      if (res.starResult?.awarded) {
        onStarEarned(act.title, res.starResult.newStars, res.starResult.newlyUnlocked);
      }
      await loadDashboard();
    } catch (err) {
      console.error(err);
    } finally {
      setCompletingActId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-32 rounded-3xl bg-violet-100/70 dark:bg-[#211D35]" />
        <div className="h-64 rounded-3xl bg-violet-100/50 dark:bg-[#211D35]" />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Greeting & Level Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-7 shadow-sm"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {greeting} · {data?.activeMembersCount || 1} integrantes activos en el equipo
            </p>
            <h1 className="mt-1 text-2xl md:text-3xl font-extrabold text-[#181528] dark:text-white">
              Hola, {user.alias}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Cada actividad completada suma una estrella permanente a tu historial.
            </p>
          </div>

          <div className="flex items-center gap-4 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] px-4 py-3.5 min-w-[240px]">
            <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#181528] flex items-center justify-center shadow-sm shrink-0">
              <Star className="w-6 h-6 text-violet-600 dark:text-violet-300 fill-amber-300" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-violet-900 dark:text-violet-100">
                  Nivel <span className="font-mono-num">{user.level}</span>
                </span>
                <span className="text-xs font-mono-num font-bold text-sky-700 dark:text-sky-300">
                  {user.starsCount} estrellas
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-white/80 dark:bg-[#120F20] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-300"
                  style={{ width: `${Math.max(8, levelProgress)}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                {xpInLevel} / 300 XP para nivel {user.level + 1}
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Focal Anchor: Activity of the Day + Song of the Day */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {data?.activityOfDay && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 }}
            className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 overflow-hidden shadow-sm flex flex-col md:flex-row items-stretch"
          >
            <div className="md:w-2/5 bg-[#F3F0FF] dark:bg-[#211D35] relative min-h-[190px]">
              <img
                src="/src/assets/images/playclouw_hero_banner_1796159382857.jpg"
                alt="Actividad del día PLAYCLOUW"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 p-5 md:p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                  Actividad del día · {data.activityOfDay.mode === 'individual' ? 'Individual' : data.activityOfDay.mode === 'duo' ? 'Dúos' : 'Grupal'}
                </p>
                <h2 className="mt-1.5 text-xl md:text-2xl font-bold text-[#181528] dark:text-white">
                  {data.activityOfDay.title}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {data.activityOfDay.description}
                </p>
                {data.activityOfDay.rules && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Regla: {data.activityOfDay.rules}
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={completingActId === data.activityOfDay.id}
                  onClick={() => handleCompleteActivity(data.activityOfDay!)}
                  className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.98] inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {data.activityOfDay.gameKey ? 'Jugar actividad' : 'Completar actividad'}
                  </span>
                </button>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Otorga +1 estrella al finalizar
                </span>
              </div>
            </div>
          </motion.section>
        )}

        {/* Song of the Day */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 shadow-sm flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                Canción del día
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('music')}
                className="text-xs font-medium text-violet-700 dark:text-violet-300 hover:underline min-h-[32px]"
              >
                Ver música
              </button>
            </div>

            {data?.songOfDay ? (
              <div className="flex items-center gap-4">
                <img
                  src={data.songOfDay.coverUrl || '/src/assets/images/playclouw_music_cover_1796159383049.jpg'}
                  alt={data.songOfDay.title}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-2xl object-cover border border-violet-100 dark:border-violet-800 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-[#181528] dark:text-white truncate">
                    {data.songOfDay.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 truncate">
                    {data.songOfDay.artist}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {data.songOfDay.provider} · {data.songOfDay.moodTag}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 text-sm text-slate-500">
                <Disc3 className="w-8 h-8 text-violet-400" />
                <span>Explora las recomendaciones musicales del equipo.</span>
              </div>
            )}

            {data?.songOfDay?.note && (
              <p className="mt-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {data.songOfDay.note}
              </p>
            )}
          </div>

          {data?.songOfDay?.externalUrl && (
            <a
              href={data.songOfDay.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 w-full min-h-[44px] rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-900 dark:text-sky-100 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <span>Escuchar en {data.songOfDay.provider}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </motion.section>
      </div>

      {/* Quick Access Row */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-[#181528] dark:text-white">
            Acceso rápido
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => onNavigateTab('games')}
            className="min-h-[88px] rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4 text-left hover:border-violet-300 dark:hover:border-violet-700 transition-all active:scale-[0.99] shadow-sm flex flex-col justify-between"
          >
            <Gamepad2 className="w-5 h-5 text-violet-600 dark:text-violet-300" />
            <div>
              <p className="text-sm font-bold text-[#181528] dark:text-white">Biblioteca</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">29 juegos listos</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenSubView({ type: 'creative' })}
            className="min-h-[88px] rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4 text-left hover:border-sky-300 dark:hover:border-sky-700 transition-all active:scale-[0.99] shadow-sm flex flex-col justify-between"
          >
            <Palette className="w-5 h-5 text-sky-600 dark:text-sky-300" />
            <div>
              <p className="text-sm font-bold text-[#181528] dark:text-white">Estudio creativo</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Lienzo y galería</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenSubView({ type: 'chat', preferActivities: true })}
            className="min-h-[88px] rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4 text-left hover:border-violet-300 dark:hover:border-violet-700 transition-all active:scale-[0.99] shadow-sm flex flex-col justify-between"
          >
            <MessageCircle className="w-5 h-5 text-violet-600 dark:text-violet-300" />
            <div>
              <p className="text-sm font-bold text-[#181528] dark:text-white">Chat y actividades</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Actividades, fotos y chat</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('ranking')}
            className="min-h-[88px] rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4 text-left hover:border-sky-300 dark:hover:border-sky-700 transition-all active:scale-[0.99] shadow-sm flex flex-col justify-between"
          >
            <Users className="w-5 h-5 text-sky-600 dark:text-sky-300" />
            <div>
              <p className="text-sm font-bold text-[#181528] dark:text-white">Salón de la Fama</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Posiciones y logros</p>
            </div>
          </button>
        </div>
      </section>

      {/* Pending Turns / Activities & Upcoming Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Turns & Rooms */}
        <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-[#181528] dark:text-white">
              Actividades y turnos pendientes
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenSubView({ type: 'chat', preferActivities: true })}
                className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline"
              >
                Chat de actividades
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('games')}
                className="text-xs font-medium text-violet-700 dark:text-violet-300 hover:underline"
              >
                Ver todas
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {data?.pendingRooms && data.pendingRooms.length > 0 ? (
              data.pendingRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => onOpenSubView({ type: 'game_room', roomId: room.id })}
                  className="w-full min-h-[60px] rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] hover:bg-[#F3F0FF] dark:hover:bg-violet-950/60 px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#181528] dark:text-white truncate">
                      {room.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {room.syncMode === 'async' ? 'A tu propio ritmo' : 'Tiempo real'} ·{' '}
                      {room.isMyTurn ? 'Tu turno pendiente' : `Código ${room.roomCode}`}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))
            ) : (
              data?.pendingActivities.slice(0, 3).map((act) => (
                <div
                  key={act.id}
                  className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#181528] dark:text-white truncate">
                      {act.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {act.category} · {act.mode === 'individual' ? 'Individual' : act.mode === 'duo' ? 'Dúo' : 'Grupal'}
                    </p>
                  </div>
                  {act.completedByMe ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-300 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      Completada
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleCompleteActivity(act)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold shrink-0"
                    >
                      Participar
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Upcoming Events */}
        <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#181528] dark:text-white">
              Próximos eventos del equipo
            </h2>
            <Calendar className="w-4 h-4 text-sky-500" />
          </div>

          <div className="space-y-3">
            {data?.upcomingEvents && data.upcomingEvents.length > 0 ? (
              data.upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#181528] dark:text-white truncate">
                      {ev.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {ev.scheduledAt
                          ? new Date(ev.scheduledAt).toLocaleDateString('es-ES', {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Próximamente'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCompleteActivity(ev)}
                    className="min-h-[38px] px-3.5 rounded-xl border border-violet-200 dark:border-violet-700 text-xs font-semibold text-violet-700 dark:text-violet-200 hover:bg-violet-50 dark:hover:bg-violet-900/40 shrink-0"
                  >
                    Abrir
                  </button>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                No hay eventos programados por el momento.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Popular Games Strip */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-[#181528] dark:text-white">
            Juegos destacados y populares
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('games')}
            className="text-xs font-semibold text-violet-700 dark:text-violet-300 hover:underline"
          >
            Explorar los 29 juegos
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {popularGames.slice(0, 4).map((game) => (
            <div
              key={game.key}
              className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <p className="text-xs font-medium text-sky-700 dark:text-sky-300">
                  {game.category === 'individual' ? 'Individual' : game.category === 'duo' ? 'Dúos' : 'Grupal'} · {game.estimatedMinutes} min
                </p>
                <h3 className="mt-1.5 text-base font-bold text-[#181528] dark:text-white">
                  {game.title}
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {game.shortDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onQuickPlayGame(game.key, game.supportsRealtime ? 'realtime' : 'async')}
                className="mt-4 w-full min-h-[40px] rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] hover:bg-violet-600 hover:text-white dark:hover:bg-violet-600 text-violet-900 dark:text-violet-100 text-xs font-semibold transition-colors"
              >
                Iniciar partida
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
