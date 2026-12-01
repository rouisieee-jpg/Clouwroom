import React, { useEffect, useState } from 'react';
import { Award, Crown, Medal, Star, Trophy } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { BadgeItem, RankingEntry, User } from '../../types';
import { Avatar } from '../ui/Avatar';

interface RankingViewProps {
  currentUser: User;
  onOpenMemberProfile: (userId: number) => void;
}

export const RankingView: React.FC<RankingViewProps> = ({
  currentUser,
  onOpenMemberProfile,
}) => {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'historical'>('historical');
  const [scope, setScope] = useState<'active' | 'all_historical'>('active');
  const [leaderboard, setLeaderboard] = useState<RankingEntry[]>([]);
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRanking = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ leaderboard: RankingEntry[]; badges: BadgeItem[] }>(
        `/api/rankings?period=${period}&scope=${scope}`
      );
      setLeaderboard(res.leaderboard || []);
      setBadges(res.badges || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRanking();
  }, [period, scope]);

  const topThree = leaderboard.slice(0, 3);
  const myRank = leaderboard.find((e) => e.id === currentUser.id);

  return (
    <div className="space-y-6">
      {/* Hall of Fame Header */}
      <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <img
            src="/src/assets/images/playclouw_trophy_crest_1796159385005.jpg"
            alt="Emblema Salón de la Fama PLAYCLOUW"
            referrerPolicy="no-referrer"
            className="w-16 h-16 md:w-20 md:h-20 rounded-2xl object-cover border border-violet-100 dark:border-violet-800 shrink-0"
          />
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#181528] dark:text-white">
              Salón de la Fama
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              Las estrellas históricas son permanentes; los rankings semanales y mensuales nunca reinician tu total.
            </p>
          </div>
        </div>

        {myRank && (
          <div className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] px-4 py-3 flex items-center gap-4 shrink-0">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tu posición</p>
              <p className="text-xl font-extrabold font-mono-num text-violet-700 dark:text-violet-300">
                #{myRank.position}
              </p>
            </div>
            <div className="h-8 w-px bg-violet-200 dark:bg-violet-800" />
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Histórico</p>
              <p className="text-xl font-extrabold font-mono-num text-[#181528] dark:text-white">
                {myRank.totalHistoricalStars} ★
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35]">
          {[
            { id: 'weekly', label: 'Semanal' },
            { id: 'monthly', label: 'Mensual' },
            { id: 'historical', label: 'Histórico' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id as any)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-all ${
                period === p.id
                  ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35]">
          <button
            type="button"
            onClick={() => setScope('active')}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold ${
              scope === 'active'
                ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Equipo activo
          </button>
          <button
            type="button"
            onClick={() => setScope('all_historical')}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold ${
              scope === 'all_historical'
                ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Incl. archivo histórico
          </button>
        </div>
      </div>

      {/* Top 3 Podium */}
      {!loading && topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((entry, idx) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onOpenMemberProfile(entry.id)}
              className={`rounded-3xl p-5 text-left border transition-all hover:scale-[1.01] shadow-sm ${
                idx === 0
                  ? 'bg-gradient-to-br from-violet-50 via-white to-sky-50 dark:from-violet-950/70 dark:via-[#181528] dark:to-sky-950/60 border-violet-300 dark:border-violet-700'
                  : 'bg-white dark:bg-[#181528] border-violet-100 dark:border-violet-900/60'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 dark:text-violet-300">
                  {idx === 0 ? <Crown className="w-4 h-4 text-amber-500" /> : <Medal className="w-4 h-4 text-sky-500" />}
                  Lugar #{entry.position}
                </span>
                <span className="font-mono-num text-xs text-slate-500">Nivel {entry.level}</span>
              </div>

              <div className="flex items-center gap-3.5">
                <Avatar src={entry.avatarUrl} alias={entry.alias} size="lg" />
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-[#181528] dark:text-white truncate">
                    {entry.alias}
                  </p>
                  <p className="text-xs text-slate-500 truncate">@{entry.username}</p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-violet-100 dark:border-violet-900/40 flex items-center justify-between text-xs">
                <span className="font-mono-num font-bold text-base text-violet-700 dark:text-violet-300 inline-flex items-center gap-1">
                  <Star className="w-4 h-4 fill-amber-300 text-violet-600" />
                  {entry.periodStars}
                </span>
                <span className="text-slate-500 dark:text-slate-400 font-mono-num">
                  {entry.activitiesCompleted} completadas
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Full Leaderboard Table */}
      <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-violet-100 dark:border-violet-900/50 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#181528] dark:text-white">
            Tabla de posiciones ({leaderboard.length})
          </h2>
          <span className="text-xs text-slate-500">Toca un integrante para ver su perfil</span>
        </div>

        <div className="divide-y divide-violet-100 dark:divide-violet-900/40">
          {leaderboard.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onOpenMemberProfile(entry.id)}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAF9FE] dark:hover:bg-[#211D35] text-left transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-7 font-mono-num text-sm font-bold text-slate-500 dark:text-slate-400">
                  #{entry.position}
                </span>
                <Avatar src={entry.avatarUrl} alias={entry.alias} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#181528] dark:text-white truncate">
                    {entry.alias} {entry.status === 'archived' ? '(Histórico)' : ''}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ingreso {new Date(entry.joinedAt).toLocaleDateString('es-ES')} · Nivel {entry.level}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="font-mono-num text-sm font-bold text-violet-700 dark:text-violet-300">
                  {entry.periodStars} ★
                </p>
                <p className="font-mono-num text-[11px] text-slate-500">
                  {entry.activitiesCompleted} act.
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Badges & Achievements */}
      <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Trophy className="w-5 h-5 text-violet-600 dark:text-violet-300" />
          <h2 className="text-lg font-bold text-[#181528] dark:text-white">
            Medallas y Logros
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`rounded-2xl p-4 border transition-all ${
                b.unlocked
                  ? 'bg-[#F3F0FF] dark:bg-violet-950/50 border-violet-300 dark:border-violet-700'
                  : 'bg-[#FAF9FE] dark:bg-[#211D35]/60 border-violet-100 dark:border-violet-900/40 opacity-65'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Award className={`w-5 h-5 ${b.unlocked ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400'}`} />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {b.unlocked ? 'Desbloqueado' : 'Por lograr'}
                </span>
              </div>
              <p className="text-sm font-bold text-[#181528] dark:text-white">{b.name}</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{b.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
