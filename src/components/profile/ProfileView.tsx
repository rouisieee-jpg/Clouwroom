import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Music,
  Settings,
  Shield,
  Star,
  Trophy,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { BadgeItem, StarHistoryEntry, SubView, User } from '../../types';
import { Avatar } from '../ui/Avatar';

interface ProfileViewProps {
  currentUser: User;
  targetUserId?: number;
  onBack?: () => void;
  onOpenSubView: (sub: SubView) => void;
}

interface ProfileData {
  profile: {
    id: number;
    username: string;
    alias: string;
    avatarUrl: string | null;
    bio: string | null;
    role: string;
    starsCount: number;
    level: number;
    xp: number;
    joinedAt: string;
    privacyShowActivity: boolean;
  };
  stats: {
    completedCount: number;
    winsCount: number;
    participationsCount: number;
    recommendationsCount: number;
  };
  badges: BadgeItem[];
  starHistory: StarHistoryEntry[];
  activityHistory: {
    roomId: number;
    title: string;
    gameKey: string;
    category: string;
    status: string;
    score: number;
    isWinner: boolean;
    completedAt: string | null;
  }[];
  recommendations: { id: number; title: string; artist: string; externalUrl: string }[];
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  targetUserId,
  onBack,
  onOpenSubView,
}) => {
  const uid = targetUserId || currentUser.id;
  const isMe = uid === currentUser.id;
  const [data, setData] = useState<ProfileData | null>(null);
  const [tab, setTab] = useState<'stars' | 'activities' | 'music'>('stars');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<ProfileData>(`/api/members/${uid}/profile`)
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [uid]);

  if (loading || !data) {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#181528] p-8 border border-violet-100 dark:border-violet-900 animate-pulse">
        <div className="h-24 bg-violet-100 dark:bg-[#211D35] rounded-2xl mb-4" />
        <div className="h-48 bg-violet-50 dark:bg-[#211D35] rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver</span>
        </button>
      )}

      {/* Profile Identity Card */}
      <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <Avatar src={data.profile.avatarUrl} alias={data.profile.alias} size="xl" />
            <div>
              <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                @{data.profile.username} · Nivel {data.profile.level}
                {data.profile.role === 'admin' ? ' · Administración' : ''}
              </p>
              <h1 className="mt-0.5 text-2xl font-extrabold text-[#181528] dark:text-white">
                {data.profile.alias}
              </h1>
              {data.profile.bio && (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-xl">
                  {data.profile.bio}
                </p>
              )}
              <p className="mt-1.5 text-xs text-slate-400">
                En PLAYCLOUW desde {new Date(data.profile.joinedAt).toLocaleDateString('es-ES')}
              </p>
            </div>
          </div>

          {isMe && (
            <div className="flex flex-wrap items-center gap-2.5">
              {currentUser.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => onOpenSubView({ type: 'admin' })}
                  className="min-h-[42px] px-4 rounded-2xl bg-gradient-to-r from-violet-600 to-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Shield className="w-4 h-4" />
                  <span>Panel de administración</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenSubView({ type: 'settings' })}
                className="min-h-[42px] px-4 rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#211D35] text-xs font-semibold text-[#181528] dark:text-white inline-flex items-center gap-1.5"
              >
                <Settings className="w-4 h-4 text-violet-600 dark:text-violet-300" />
                <span>Editar perfil y ajustes</span>
              </button>
            </div>
          )}
        </div>

        {/* Stats Strip */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Estrellas totales</p>
            <p className="mt-1 text-2xl font-extrabold font-mono-num text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
              <Star className="w-5 h-5 fill-amber-300" />
              {data.profile.starsCount}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Completadas</p>
            <p className="mt-1 text-2xl font-extrabold font-mono-num text-[#181528] dark:text-white">
              {data.stats.completedCount}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Victorias</p>
            <p className="mt-1 text-2xl font-extrabold font-mono-num text-sky-700 dark:text-sky-300">
              {data.stats.winsCount}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Participaciones</p>
            <p className="mt-1 text-2xl font-extrabold font-mono-num text-[#181528] dark:text-white">
              {data.stats.participationsCount}
            </p>
          </div>
        </div>
      </div>

      {/* Earned Badges */}
      <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Award className="w-4 h-4 text-violet-600 dark:text-violet-300" />
          <h2 className="text-base font-bold text-[#181528] dark:text-white">
            Medallas conseguidas ({data.badges.length})
          </h2>
        </div>
        {data.badges.length === 0 ? (
          <p className="text-xs text-slate-500">Completa tu primera actividad para desbloquear tu primera medalla.</p>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {data.badges.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] px-3.5 py-2.5 flex items-center gap-2.5"
              >
                <Trophy className="w-4 h-4 text-violet-600 dark:text-violet-300" />
                <div>
                  <p className="text-xs font-bold text-[#181528] dark:text-white">{b.name}</p>
                  <p className="text-[11px] text-slate-500">{b.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Auditable History Tabs */}
      <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 overflow-hidden shadow-sm">
        <div className="p-3 border-b border-violet-100 dark:border-violet-900/50 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'stars', label: `Historial de estrellas (${data.starHistory.length})` },
            { id: 'activities', label: `Historial de actividades (${data.activityHistory.length})` },
            { id: 'music', label: `Recomendaciones musicales (${data.recommendations.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#F3F0FF] dark:bg-[#211D35] text-violet-700 dark:text-violet-200'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="divide-y divide-violet-100 dark:divide-violet-900/40">
          {tab === 'stars' &&
            (data.starHistory.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Aún no hay estrellas registradas. Completa un juego o actividad válida para ganar la primera.
              </p>
            ) : (
              data.starHistory.map((s) => (
                <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#181528] dark:text-white truncate">
                      {s.activityName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {s.activityType} · {new Date(s.awardedAt).toLocaleString('es-ES')} · ID{' '}
                      <span className="font-mono-num">{s.referenceUid}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-sky-500" />
                    <span className="font-mono-num font-bold text-sm text-violet-700 dark:text-violet-300">
                      +{s.starsDelta} ★
                    </span>
                  </div>
                </div>
              ))
            ))}

          {tab === 'activities' &&
            (data.activityHistory.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Sin historial de actividades visible.
              </p>
            ) : (
              data.activityHistory.map((a) => (
                <div key={a.roomId} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-[#181528] dark:text-white">{a.title}</p>
                    <p className="text-xs text-slate-500">
                      {a.category} · Estado: {a.status} {a.isWinner ? '· Victoria' : ''}
                    </p>
                  </div>
                  <span className="font-mono-num text-sm font-semibold text-violet-700 dark:text-violet-300">
                    {a.score} pts
                  </span>
                </div>
              ))
            ))}

          {tab === 'music' &&
            (data.recommendations.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Todavía no ha recomendado canciones.
              </p>
            ) : (
              data.recommendations.map((r) => (
                <a
                  key={r.id}
                  href={r.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAF9FE] dark:hover:bg-[#211D35]"
                >
                  <div className="flex items-center gap-3">
                    <Music className="w-4 h-4 text-sky-500" />
                    <div>
                      <p className="text-sm font-bold text-[#181528] dark:text-white">{r.title}</p>
                      <p className="text-xs text-slate-500">{r.artist}</p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">Abrir</span>
                </a>
              ))
            ))}
        </div>
      </div>
    </div>
  );
};
