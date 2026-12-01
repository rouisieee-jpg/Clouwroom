import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Clock,
  Gamepad2,
  History,
  Play,
  Plus,
  Radio,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { GAME_CATALOG, GameMeta } from '../../data/gameCatalog';
import { apiFetch } from '../../lib/api';
import { GameRoom, SubView, User } from '../../types';
import { Avatar } from '../ui/Avatar';

interface GamesLibraryViewProps {
  currentUser: User;
  onOpenRoom: (roomId: number) => void;
  onOpenSubView: (sub: SubView) => void;
  preselectGameKey?: string | null;
  onClearPreselect?: () => void;
}

export const GamesLibraryView: React.FC<GamesLibraryViewProps> = ({
  currentUser,
  onOpenRoom,
  onOpenSubView,
  preselectGameKey,
  onClearPreselect,
}) => {
  const [category, setCategory] = useState<'all' | 'individual' | 'duo' | 'group' | 'rooms'>('all');
  const [search, setSearch] = useState('');
  const [rooms, setRooms] = useState<GameRoom[]>([]);
  const [members, setMembers] = useState<{ id: number; alias: string; username: string; avatarUrl: string | null }[]>([]);
  const [rulesModalGame, setRulesModalGame] = useState<GameMeta | null>(null);
  const [createModalGame, setCreateModalGame] = useState<GameMeta | null>(null);
  const [syncMode, setSyncMode] = useState<'realtime' | 'async'>('realtime');
  const [selectedInvites, setSelectedInvites] = useState<number[]>([]);
  const [deadlineHours, setDeadlineHours] = useState<number>(48);
  const [creating, setCreating] = useState(false);

  const loadRoomsAndMembers = async () => {
    try {
      const [roomsRes, membersRes] = await Promise.all([
        apiFetch<{ rooms: GameRoom[] }>('/api/games/rooms'),
        apiFetch<{ members: any[] }>('/api/members'),
      ]);
      setRooms(roomsRes.rooms || []);
      setMembers((membersRes.members || []).filter((m) => m.id !== currentUser.id));
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadRoomsAndMembers();
  }, []);

  useEffect(() => {
    if (preselectGameKey) {
      const found = GAME_CATALOG.find((g) => g.key === preselectGameKey);
      if (found) {
        setCreateModalGame(found);
        setSyncMode(found.supportsRealtime ? 'realtime' : 'async');
      }
      onClearPreselect?.();
    }
  }, [preselectGameKey]);

  const filteredGames = useMemo(() => {
    return GAME_CATALOG.filter((g) => {
      if (category !== 'all' && category !== 'rooms' && g.category !== category) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return g.title.toLowerCase().includes(q) || g.shortDesc.toLowerCase().includes(q);
      }
      return true;
    });
  }, [category, search]);

  const handleOpenCreateModal = (game: GameMeta) => {
    setCreateModalGame(game);
    setSyncMode(game.supportsRealtime ? 'realtime' : 'async');
    setSelectedInvites([]);
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createModalGame) return;
    setCreating(true);
    try {
      const deadlineAt =
        syncMode === 'async'
          ? new Date(Date.now() + deadlineHours * 60 * 60 * 1000).toISOString()
          : null;

      const res = await apiFetch<{ room: GameRoom }>('/api/games/rooms', {
        method: 'POST',
        body: JSON.stringify({
          gameKey: createModalGame.key,
          title: createModalGame.title,
          category: createModalGame.category,
          syncMode,
          invitedUserIds: selectedInvites,
          deadlineAt,
        }),
      });
      setCreateModalGame(null);
      onOpenRoom(res.room.id);
    } catch (err) {
      console.error(err);
    } finally {
      setCreating(false);
    }
  };

  const handleJoinAndOpen = async (roomId: number) => {
    try {
      await apiFetch(`/api/games/rooms/${roomId}/join`, { method: 'POST' });
      onOpenRoom(roomId);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Creative Studio Banner */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#181528] dark:text-white">
            Biblioteca de Juegos
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            29 experiencias organizadas por modalidad · Juega en tiempo real o a tu propio ritmo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenSubView({ type: 'creative' })}
          className="min-h-[44px] px-5 rounded-2xl bg-gradient-to-r from-violet-600 to-sky-500 text-white text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          <span>Abrir Estudio de Pintura</span>
        </button>
      </div>

      {/* Category Filter Tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'Todos (29)' },
            { id: 'individual', label: 'Individual (11)' },
            { id: 'duo', label: 'Dúos (8)' },
            { id: 'group', label: 'Grupales (10)' },
            { id: 'rooms', label: `Salas (${rooms.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id as any)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                category === tab.id
                  ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-violet-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {category !== 'rooms' && (
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar juego..."
              className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
        )}
      </div>

      {/* Active Rooms & History View */}
      {category === 'rooms' ? (
        <div className="space-y-4">
          {rooms.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-8 text-center">
              <Gamepad2 className="w-10 h-10 text-violet-400 mx-auto mb-3" />
              <p className="text-base font-bold text-[#181528] dark:text-white">
                Todavía no hay salas creadas
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Elige cualquier juego de la biblioteca para iniciar una sala en tiempo real o a tu propio ritmo.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rooms.map((room) => (
                <div
                  key={room.id}
                  className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {room.roomCode} · {room.syncMode === 'realtime' ? 'Tiempo real' : 'A tu ritmo'}
                      </span>
                      <span className="font-semibold text-violet-700 dark:text-violet-300">
                        {room.status === 'completed'
                          ? 'Finalizada'
                          : room.status === 'in_progress'
                            ? 'En curso'
                            : 'Esperando'}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-[#181528] dark:text-white">
                      {room.title}
                    </h3>
                    <div className="mt-3 flex items-center gap-2">
                      <div className="flex -space-x-2">
                        {room.participants.slice(0, 4).map((p) => (
                          <Avatar key={p.userId} src={p.avatarUrl} alias={p.alias} size="xs" />
                        ))}
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {room.participants.length} participante(s)
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 pt-3 border-t border-violet-100 dark:border-violet-900/50">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {room.deadlineAt
                        ? `Límite: ${new Date(room.deadlineAt).toLocaleDateString('es-ES')}`
                        : new Date(room.createdAt).toLocaleDateString('es-ES')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleJoinAndOpen(room.id)}
                      className="min-h-[40px] px-4 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition-colors"
                    >
                      {room.status === 'completed'
                        ? 'Ver resultados'
                        : room.myStatus === 'joined'
                          ? 'Continuar'
                          : 'Entrar a sala'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Game Cards Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGames.map((game) => (
            <motion.div
              key={game.key}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-violet-700 dark:text-violet-300">
                    {game.category === 'individual'
                      ? 'Individual'
                      : game.category === 'duo'
                        ? 'Dúos'
                        : 'Grupal'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="flex-1 truncate">
                    {game.supportsRealtime && game.supportsAsync
                      ? 'En vivo o a tu ritmo'
                      : game.supportsRealtime
                        ? 'Tiempo real'
                        : 'A tu propio ritmo'}
                  </span>
                  <span className="font-mono-num shrink-0">{game.estimatedMinutes} min</span>
                </div>

                <h3 className="mt-2 text-lg font-bold text-[#181528] dark:text-white">
                  {game.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {game.shortDesc}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenCreateModal(game)}
                  className="flex-1 min-h-[42px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Jugar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRulesModalGame(game)}
                  className="min-h-[42px] px-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-violet-50 dark:hover:bg-violet-950/60 inline-flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Reglas</span>
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Rules & Instructions Modal */}
      {rulesModalGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181528] p-6 shadow-2xl border border-violet-100 dark:border-violet-900">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-medium text-violet-700 dark:text-violet-300">
                  Instrucciones y reglas
                </p>
                <h3 className="text-xl font-bold text-[#181528] dark:text-white">
                  {rulesModalGame.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRulesModalGame(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-violet-50 dark:hover:bg-violet-900/40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {rulesModalGame.instructions}
            </p>

            <ul className="mt-4 space-y-2 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] p-4 text-xs text-slate-700 dark:text-slate-200">
              {rulesModalGame.rules.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono-num font-bold text-violet-600 dark:text-violet-300">
                    0{i + 1}.
                  </span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const g = rulesModalGame;
                  setRulesModalGame(null);
                  handleOpenCreateModal(g);
                }}
                className="flex-1 min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
              >
                Configurar partida
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Game Room Modal */}
      {createModalGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreateRoom}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#181528] p-6 shadow-2xl border border-violet-100 dark:border-violet-900 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-medium text-sky-700 dark:text-sky-300">
                  Nueva partida · {createModalGame.category === 'individual' ? 'Individual' : createModalGame.category === 'duo' ? 'Dúos' : 'Grupal'}
                </p>
                <h3 className="text-xl font-bold text-[#181528] dark:text-white">
                  {createModalGame.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalGame(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-violet-50 dark:hover:bg-violet-900/40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Modalidad de juego
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!createModalGame.supportsRealtime}
                    onClick={() => setSyncMode('realtime')}
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      syncMode === 'realtime'
                        ? 'border-violet-500 bg-[#F3F0FF] dark:bg-violet-950/60'
                        : 'border-violet-100 dark:border-violet-800 opacity-80'
                    } disabled:opacity-40`}
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-[#181528] dark:text-white">
                      <Radio className="w-4 h-4 text-violet-600 dark:text-violet-300" />
                      <span>Tiempo real</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Sala en directo, temporizador y resultados instantáneos.
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!createModalGame.supportsAsync}
                    onClick={() => setSyncMode('async')}
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      syncMode === 'async'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/50'
                        : 'border-violet-100 dark:border-violet-800 opacity-80'
                    } disabled:opacity-40`}
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-[#181528] dark:text-white">
                      <History className="w-4 h-4 text-sky-600 dark:text-sky-300" />
                      <span>A tu propio ritmo</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Guarda progreso, juega por turnos y sincroniza después.
                    </p>
                  </button>
                </div>
              </div>

              {syncMode === 'async' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Fecha límite para completar turnos
                  </label>
                  <select
                    value={deadlineHours}
                    onChange={(e) => setDeadlineHours(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
                  >
                    <option value={24}>24 horas</option>
                    <option value={48}>48 horas (recomendado)</option>
                    <option value={72}>3 días</option>
                    <option value={168}>1 semana</option>
                  </select>
                </div>
              )}

              {createModalGame.category !== 'individual' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    Invitar integrantes ({selectedInvites.length} seleccionados)
                  </label>
                  {members.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Cuando haya otros integrantes aprobados podrás invitarlos aquí directamente; también pueden unirse desde Salas.
                    </p>
                  ) : (
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                      {members.map((m) => {
                        const checked = selectedInvites.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setSelectedInvites((prev) =>
                                checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                              )
                            }
                            className={`w-full min-h-[46px] px-3 rounded-2xl border flex items-center justify-between text-left transition-colors ${
                              checked
                                ? 'border-violet-500 bg-[#F3F0FF] dark:bg-violet-950/60'
                                : 'border-violet-100 dark:border-violet-800/60'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Avatar src={m.avatarUrl} alias={m.alias} size="xs" />
                              <div>
                                <p className="text-xs font-semibold text-[#181528] dark:text-white">
                                  {m.alias}
                                </p>
                                <p className="text-[11px] text-slate-500">@{m.username}</p>
                              </div>
                            </div>
                            <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                              {checked ? 'Invitado' : '+ Invitar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCreateModalGame(null)}
                className="min-h-[44px] px-4 rounded-2xl border border-violet-200 dark:border-violet-800 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-[44px] px-5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>{creating ? 'Creando sala...' : 'Crear y entrar'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
