import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Award,
  BarChart3,
  CalendarPlus,
  Check,
  Copy,
  Image as ImageIcon,
  KeyRound,
  MessageCircle,
  Pin,
  Plus,
  Shield,
  ShieldAlert,
  Star,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { GAME_CATALOG } from '../../data/gameCatalog';
import { apiFetch, compressImageFile } from '../../lib/api';
import { User } from '../../types';
import { Avatar } from '../ui/Avatar';

interface AdminPanelViewProps {
  currentUser: User;
  onBack: () => void;
  onOpenActivitiesChat?: (convId?: number) => void;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  currentUser,
  onBack,
  onOpenActivitiesChat,
}) => {
  const [tab, setTab] = useState<'members' | 'analytics' | 'stars' | 'activities' | 'reports'>('members');
  const [members, setMembers] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [period, setPeriod] = useState<'week' | 'month' | 'season' | 'all'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'individual' | 'duo' | 'group'>('all');
  const [starsData, setStarsData] = useState<{ ledger: any[]; corrections: any[] }>({ ledger: [], corrections: [] });
  const [activitiesList, setActivitiesList] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Forms
  const [inviteLabel, setInviteLabel] = useState('Invitación equipo');
  const [inviteMaxUses, setInviteMaxUses] = useState(10);

  const [actTitle, setActTitle] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [actCategory, setActCategory] = useState('convivencia');
  const [actMode, setActMode] = useState<'individual' | 'duo' | 'group'>('individual');
  const [actGameKey, setActGameKey] = useState('');
  const [actStatus, setActStatus] = useState<'published' | 'scheduled'>('published');
  const [actScheduledAt, setActScheduledAt] = useState('');
  const [actDeadlineAt, setActDeadlineAt] = useState('');
  const [actIsOfDay, setActIsOfDay] = useState(false);
  const [actIsEvent, setActIsEvent] = useState(false);
  const [actImageDataUrl, setActImageDataUrl] = useState<string | null>(null);
  const [actPostToChat, setActPostToChat] = useState(true);
  const [actPinInChat, setActPinInChat] = useState(true);
  const [actFeedback, setActFeedback] = useState<{ text: string; convId?: number | null } | null>(null);
  const [savingActivity, setSavingActivity] = useState(false);

  const [corrTargetUserId, setCorrTargetUserId] = useState<number | null>(null);
  const [corrEntryId, setCorrEntryId] = useState<number | null>(null);
  const [corrAction, setCorrAction] = useState<'revoke_duplicate' | 'fix_missing_sync'>('fix_missing_sync');
  const [corrReason, setCorrReason] = useState('');
  const [corrError, setCorrError] = useState<string | null>(null);
  const [recoveryNotifs, setRecoveryNotifs] = useState<any[]>([]);
  const [generatedResetInfo, setGeneratedResetInfo] = useState<{
    code: string;
    alias: string;
    email: string;
  } | null>(null);

  const [confirmDeleteUser, setConfirmDeleteUser] = useState<any>(null);
  const [deletingMember, setDeletingMember] = useState(false);
  const [memberFilter, setMemberFilter] = useState<'all' | 'inactive' | 'archived'>('all');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberFeedback, setMemberFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = async () => {
    try {
      const [mRes, iRes, sRes, aRes, rRes, pRes] = await Promise.all([
        apiFetch<{ members: any[] }>('/api/admin/members'),
        apiFetch<{ invites: any[] }>('/api/admin/invites'),
        apiFetch<{ ledger: any[]; corrections: any[] }>('/api/admin/stars'),
        apiFetch<{ activities: any[] }>('/api/admin/activities'),
        apiFetch<{ reports: any[] }>('/api/admin/reports'),
        apiFetch<{ notifications: any[]; activeRequests: any[] }>('/api/admin/password-resets'),
      ]);
      setMembers(mRes.members || []);
      setInvites(iRes.invites || []);
      setStarsData(sRes);
      setActivitiesList(aRes.activities || []);
      setReports(rRes.reports || []);
      setRecoveryNotifs(pRes.notifications || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadAnalytics = async () => {
    try {
      const res = await apiFetch(`/api/admin/analytics?period=${period}&mode=${modeFilter}`);
      setAnalytics(res);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [period, modeFilter]);

  const handleUpdateMember = async (id: number, patch: { status?: string; role?: string }) => {
    setMemberFeedback(null);
    try {
      await apiFetch(`/api/admin/members/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadAll();
      await loadAnalytics();
    } catch (err: any) {
      setMemberFeedback({ type: 'err', text: err.message || 'No se pudo actualizar la cuenta.' });
    }
  };

  const handlePermanentDelete = async (id: number) => {
    setMemberFeedback(null);
    setDeletingMember(true);
    try {
      const res = await apiFetch<{ ok: boolean; message?: string }>(`/api/admin/members/${id}`, {
        method: 'DELETE',
      });
      setConfirmDeleteUser(null);
      setMemberFeedback({
        type: 'ok',
        text: res.message || 'Cuenta eliminada permanentemente.',
      });
      await loadAll();
      await loadAnalytics();
    } catch (err: any) {
      setMemberFeedback({ type: 'err', text: err.message || 'No se pudo eliminar la cuenta.' });
    } finally {
      setDeletingMember(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/invites', {
      method: 'POST',
      body: JSON.stringify({ label: inviteLabel, maxUses: inviteMaxUses, autoApprove: true, expiresInDays: 14 }),
    });
    await loadAll();
  };

  const handleToggleInvite = async (id: number, isActive: boolean) => {
    await apiFetch(`/api/admin/invites/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
    await loadAll();
  };

  const handleCopyInvite = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleGenerateRecoveryCode = async (userId: number) => {
    const res = await apiFetch<{ code: string; alias: string; email: string }>(
      `/api/admin/password-resets/${userId}`,
      { method: 'POST' }
    );
    setGeneratedResetInfo(res);
    await loadAll();
  };

  const handleActImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 960);
      setActImageDataUrl(compressed);
    } catch {
      setActFeedback({ text: 'No se pudo procesar la imagen seleccionada.' });
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setActFeedback(null);
    setSavingActivity(true);
    try {
      const res = await apiFetch<{ activity: any; activitiesConvId?: number | null }>('/api/admin/activities', {
        method: 'POST',
        body: JSON.stringify({
          title: actTitle,
          description: actDesc,
          category: actCategory,
          mode: actMode,
          gameKey: actGameKey || null,
          status: actStatus,
          scheduledAt: actScheduledAt || null,
          deadlineAt: actDeadlineAt || null,
          isActivityOfDay: actIsOfDay,
          isEvent: actIsEvent,
          imageDataUrl: actImageDataUrl,
          postToActivitiesChat: actPostToChat,
          pinInChat: actPinInChat,
        }),
      });
      setActTitle('');
      setActDesc('');
      setActScheduledAt('');
      setActDeadlineAt('');
      setActImageDataUrl(null);
      setActFeedback({
        text:
          actStatus === 'published' && (actPostToChat || actImageDataUrl)
            ? 'Actividad guardada y enviada al chat de Actividades del Equipo.'
            : 'Actividad guardada correctamente.',
        convId: res.activitiesConvId,
      });
      await loadAll();
    } catch (err: any) {
      setActFeedback({ text: err.message || 'No se pudo guardar la actividad.' });
    } finally {
      setSavingActivity(false);
    }
  };

  const handleUpdateActivityStatus = async (id: number, status: string) => {
    await apiFetch(`/api/admin/activities/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll();
  };

  const handlePublishResults = async (id: number) => {
    await apiFetch(`/api/admin/activities/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'completed',
        resultsSummary: { publishedBy: currentUser.alias, note: 'Resultados oficiales publicados' },
      }),
    });
    await loadAll();
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setCorrError(null);
    if (!corrTargetUserId) return;
    try {
      await apiFetch('/api/admin/stars/correct', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: corrTargetUserId,
          starHistoryId: corrEntryId,
          action: corrAction,
          reason: corrReason,
        }),
      });
      setCorrTargetUserId(null);
      setCorrEntryId(null);
      setCorrReason('');
      await loadAll();
    } catch (err: any) {
      setCorrError(err.message);
    }
  };

  const handleResolveReport = async (id: number, status: string) => {
    await apiFetch(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNote: `Revisado por ${currentUser.alias}` }),
    });
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>
          <div>
            <p className="text-xs font-semibold text-violet-700 dark:text-violet-300 flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" />
              Área privada de administración
            </p>
            <h1 className="text-xl md:text-2xl font-extrabold text-[#181528] dark:text-white">
              Control del Equipo PLAYCLOUW
            </h1>
          </div>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] overflow-x-auto no-scrollbar">
        {[
          { id: 'members', label: `Integrantes e invitaciones (${members.length})` },
          { id: 'analytics', label: 'Estadísticas reales' },
          { id: 'stars', label: 'Auditoría de estrellas' },
          { id: 'activities', label: `Actividades (${activitiesList.length})` },
          { id: 'reports', label: `Reportes (${reports.filter((r) => r.status === 'open').length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. MEMBERS & INVITES */}
      {tab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-violet-100 dark:border-violet-900/50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#181528] dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-violet-600" />
                  Integrantes del equipo
                </h2>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3F0FF] dark:bg-[#211D35]">
                  {[
                    { id: 'all', label: 'Todos' },
                    { id: 'inactive', label: 'Sin uso (+14d)' },
                    { id: 'archived', label: 'Archivadas' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setMemberFilter(f.id as any)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                        memberFilter === f.id
                          ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Buscar por nombre, @usuario o correo..."
                className="w-full min-h-[38px] rounded-xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              {memberFeedback && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-medium ${
                    memberFeedback.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                  }`}
                >
                  {memberFeedback.text}
                </div>
              )}
            </div>
            <div className="divide-y divide-violet-100 dark:divide-violet-900/40">
              {(() => {
                const nowMs = Date.now();
                const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
                const q = memberSearch.trim().toLowerCase();
                const filteredMembers = members.filter((m) => {
                  if (memberFilter === 'archived' && m.status !== 'archived') return false;
                  if (memberFilter === 'inactive') {
                    const lastMs = m.lastActiveAt ? new Date(m.lastActiveAt).getTime() : 0;
                    if (nowMs - lastMs < fourteenDaysMs && m.status !== 'archived' && m.status !== 'suspended') {
                      return false;
                    }
                  }
                  if (q) {
                    const hay = `${m.alias || ''} ${m.username || ''} ${m.email || ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                  }
                  return true;
                });

                if (filteredMembers.length === 0) {
                  return (
                    <p className="p-6 text-center text-xs text-slate-500">
                      No hay cuentas que coincidan con este filtro.
                    </p>
                  );
                }

                return filteredMembers.map((m) => (
                  <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={m.avatarUrl} alias={m.alias} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#181528] dark:text-white truncate">
                          {m.alias} <span className="text-xs font-normal text-slate-500">(@{m.username})</span>
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {m.email} · {m.starsCount} ★ · Estado: <strong>{m.status}</strong> · Rol: <strong>{m.role}</strong>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Última actividad:{' '}
                          {m.lastActiveAt
                            ? new Date(m.lastActiveAt).toLocaleDateString('es-ES', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'Sin registro'}
                        </p>
                      </div>
                    </div>

                    {m.id !== currentUser.id && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {m.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateMember(m.id, { status: 'approved' })}
                            className="min-h-[34px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Aprobar
                          </button>
                        )}
                        {m.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateMember(m.id, { status: 'suspended' })}
                            className="min-h-[34px] px-2.5 rounded-xl border border-amber-300 text-amber-700 dark:text-amber-300 text-xs font-medium"
                          >
                            Suspender
                          </button>
                        )}
                        {m.status === 'suspended' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateMember(m.id, { status: 'approved' })}
                            className="min-h-[34px] px-2.5 rounded-xl bg-sky-600 text-white text-xs font-medium"
                          >
                            Reactivar
                          </button>
                        )}
                        <select
                          value={m.role}
                          onChange={(e) => handleUpdateMember(m.id, { role: e.target.value })}
                          className="min-h-[34px] px-2 rounded-xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] text-xs"
                        >
                          <option value="member">Integrante</option>
                          <option value="moderator">Moderador</option>
                          <option value="admin">Admin</option>
                        </select>
                        {m.status !== 'archived' && (
                          <button
                            type="button"
                            title="Archivar cuenta (conserva historial histórico)"
                            onClick={() => handleUpdateMember(m.id, { status: 'archived' })}
                            className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs inline-flex items-center gap-1"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            Archivar
                          </button>
                        )}
                        <button
                          type="button"
                          title="Generar código de recuperación de contraseña"
                          onClick={() => handleGenerateRecoveryCode(m.id)}
                          className="min-h-[34px] px-2.5 rounded-xl border border-violet-200 dark:border-violet-800 text-violet-700 dark:text-violet-300 text-xs font-medium inline-flex items-center gap-1"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Código
                        </button>
                        <button
                          type="button"
                          title="Eliminar cuenta permanentemente"
                          onClick={() => setConfirmDeleteUser(m)}
                          className="min-h-[34px] px-2.5 rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    )}
                  </div>
                ));
              })()}
            </div>
          </div>

          {/* Invites & Password Recovery Column */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-4 shadow-sm">
              <h2 className="text-base font-bold text-[#181528] dark:text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-500" />
                Códigos de invitación
              </h2>
              <form onSubmit={handleCreateInvite} className="space-y-2.5">
                <input
                  type="text"
                  value={inviteLabel}
                  onChange={(e) => setInviteLabel(e.target.value)}
                  placeholder="Etiqueta (ej. Nuevo ingreso)"
                  className="w-full min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={inviteMaxUses}
                    onChange={(e) => setInviteMaxUses(Number(e.target.value))}
                    className="w-24 min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs font-mono-num"
                  />
                  <button
                    type="submit"
                    className="flex-1 min-h-[40px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-4 h-4" />
                    Generar código
                  </button>
                </div>
              </form>

              <div className="space-y-2 pt-2">
                {invites.map((inv) => (
                  <div key={inv.id} className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono-num text-xs font-bold text-violet-700 dark:text-violet-300">
                        {inv.code}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {inv.label} · {inv.usesCount}/{inv.maxUses} usos
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopyInvite(inv.code)}
                        className="p-1.5 rounded-lg hover:bg-violet-100 dark:hover:bg-violet-900/40"
                      >
                        {copiedCode === inv.code ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleInvite(inv.id, !inv.isActive)}
                        className="text-[11px] font-semibold text-slate-500 px-2"
                      >
                        {inv.isActive ? 'Desactivar' : 'Activar'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-3 shadow-sm">
              <h2 className="text-base font-bold text-[#181528] dark:text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-violet-600" />
                Códigos de recuperación
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Aquí llegan los códigos solicitados por el equipo (y también a tu campana de notificaciones).
              </p>

              {generatedResetInfo && (
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 space-y-1">
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    Código para {generatedResetInfo.alias}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                      {generatedResetInfo.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyInvite(generatedResetInfo.code)}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1"
                    >
                      {copiedCode === generatedResetInfo.code ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      Copiar
                    </button>
                  </div>
                </div>
              )}

              {recoveryNotifs.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  No hay solicitudes de recuperación recientes.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {recoveryNotifs.map((n) => {
                    const match = String(n.body || '').match(/\b(\d{6})\b/);
                    const code = match ? match[1] : null;
                    return (
                      <div key={n.id} className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#181528] dark:text-white truncate">
                            {n.title}
                          </p>
                          {code && (
                            <button
                              type="button"
                              onClick={() => handleCopyInvite(code)}
                              className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-200 font-mono-num text-xs font-bold"
                            >
                              {code}
                              {copiedCode === code ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{n.body}</p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. REAL PARTICIPATION ANALYTICS (PRIVATE TO ADMIN) */}
      {tab === 'analytics' && analytics && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35]">
              {[
                { id: 'week', label: 'Semana' },
                { id: 'month', label: 'Mes' },
                { id: 'season', label: 'Temporada' },
                { id: 'all', label: 'Histórico' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id as any)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold ${
                    period === p.id ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35]">
              {[
                { id: 'all', label: 'Todas las modalidades' },
                { id: 'individual', label: 'Individual' },
                { id: 'duo', label: 'Dúos' },
                { id: 'group', label: 'Grupales' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModeFilter(m.id as any)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold ${
                    modeFilter === m.id ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4">
              <p className="text-xs text-slate-500">Completadas totales</p>
              <p className="mt-1 text-2xl font-extrabold font-mono-num">{analytics.summary.totalCompleted}</p>
            </div>
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4">
              <p className="text-xs text-slate-500">En progreso / pendientes</p>
              <p className="mt-1 text-2xl font-extrabold font-mono-num text-sky-600">{analytics.summary.totalPending}</p>
            </div>
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4">
              <p className="text-xs text-slate-500">Abandonadas</p>
              <p className="mt-1 text-2xl font-extrabold font-mono-num text-rose-600">{analytics.summary.totalAbandoned}</p>
            </div>
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4">
              <p className="text-xs text-slate-500">Sin participación aún</p>
              <p className="mt-1 text-2xl font-extrabold font-mono-num text-amber-600">{analytics.summary.zeroParticipationCount}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-2">
              <h3 className="text-sm font-bold text-[#181528] dark:text-white">Mayor participación</h3>
              {analytics.mostActive.map((m: any) => (
                <div key={m.id} className="flex justify-between text-xs">
                  <span>{m.alias}</span>
                  <span className="font-mono-num font-bold">{m.completed} comp.</span>
                </div>
              ))}
            </div>
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-2">
              <h3 className="text-sm font-bold text-[#181528] dark:text-white">Menor participación (privado)</h3>
              {analytics.leastActive.length === 0 ? (
                <p className="text-xs text-slate-500">Sin registros en este filtro.</p>
              ) : (
                analytics.leastActive.map((m: any) => (
                  <div key={m.id} className="flex justify-between text-xs">
                    <span>{m.alias}</span>
                    <span className="font-mono-num font-bold">{m.completed} comp.</span>
                  </div>
                ))
              )}
            </div>
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-2">
              <h3 className="text-sm font-bold text-[#181528] dark:text-white">Sin participación (privado)</h3>
              {analytics.zeroParticipation.length === 0 ? (
                <p className="text-xs text-slate-500">Todos han participado en el periodo.</p>
              ) : (
                analytics.zeroParticipation.map((m: any) => (
                  <div key={m.id} className="flex justify-between text-xs">
                    <span>{m.alias}</span>
                    <span className="text-slate-400">0 act.</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 overflow-x-auto shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-violet-100 dark:border-violet-900/50 text-slate-500">
                <tr>
                  <th className="py-3 px-4">Integrante</th>
                  <th className="py-3 px-3">Comp.</th>
                  <th className="py-3 px-3">Victorias</th>
                  <th className="py-3 px-3">Pend.</th>
                  <th className="py-3 px-3">Aband.</th>
                  <th className="py-3 px-3">Ind.</th>
                  <th className="py-3 px-3">Dúos</th>
                  <th className="py-3 px-3">Grup.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100 dark:divide-violet-900/40 font-mono-num">
                {analytics.members.map((m: any) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4 font-sans font-semibold">{m.alias}</td>
                    <td className="py-3 px-3">{m.completed}</td>
                    <td className="py-3 px-3">{m.wins}</td>
                    <td className="py-3 px-3">{m.pending}</td>
                    <td className="py-3 px-3">{m.abandoned}</td>
                    <td className="py-3 px-3">{m.individualCount}</td>
                    <td className="py-3 px-3">{m.duoCount}</td>
                    <td className="py-3 px-3">{m.groupCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. AUDITABLE STAR ADMINISTRATION */}
      {tab === 'stars' && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#181528] dark:text-white">
                Libro mayor de estrellas (automático)
              </h2>
              <p className="text-xs text-slate-500">
                Todas las estrellas provienen de finalizaciones verificadas. Cualquier corrección técnica requiere motivo obligatorio registrado.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCorrAction('fix_missing_sync');
                setCorrEntryId(null);
                setCorrTargetUserId(members[0]?.id || null);
              }}
              className="min-h-[40px] px-4 rounded-2xl border border-violet-200 dark:border-violet-800 text-xs font-semibold shrink-0"
            >
              Registrar corrección de sincronización
            </button>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 overflow-hidden shadow-sm">
            <div className="divide-y divide-violet-100 dark:divide-violet-900/40">
              {starsData.ledger.map((l) => (
                <div key={l.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-[#181528] dark:text-white">
                      {l.userAlias} · {l.activityName} {l.isRevoked ? '(Revocada)' : ''}
                    </p>
                    <p className="text-slate-500 font-mono-num">
                      {l.referenceUid} · {new Date(l.awardedAt).toLocaleString('es-ES')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num font-bold text-violet-700 dark:text-violet-300">
                      +{l.starsDelta} ★
                    </span>
                    {!l.isRevoked && (
                      <button
                        type="button"
                        onClick={() => {
                          setCorrAction('revoke_duplicate');
                          setCorrTargetUserId(l.userId);
                          setCorrEntryId(l.id);
                        }}
                        className="text-rose-600 hover:underline font-medium"
                      >
                        Corregir / Revocar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {starsData.corrections.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-2">
              <h3 className="text-sm font-bold text-[#181528] dark:text-white">
                Bitácora de correcciones administrativas
              </h3>
              {starsData.corrections.map((c) => (
                <p key={c.id} className="text-xs text-slate-600 dark:text-slate-300">
                  <strong>{c.targetAlias}</strong> ({c.delta > 0 ? `+${c.delta}` : c.delta} ★): {c.reason} ·{' '}
                  {new Date(c.createdAt).toLocaleDateString('es-ES')}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. ACTIVITIES & SCHEDULING */}
      {tab === 'activities' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateActivity}
            className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-3 shadow-sm"
          >
            <h2 className="text-base font-bold text-[#181528] dark:text-white flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-violet-600" />
              Crear / programar actividad
            </h2>
            <input
              type="text"
              required
              value={actTitle}
              onChange={(e) => setActTitle(e.target.value)}
              placeholder="Título de la actividad o evento"
              className="w-full min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
            <textarea
              required
              value={actDesc}
              onChange={(e) => setActDesc(e.target.value)}
              placeholder="Descripción y reglas..."
              rows={2}
              className="w-full rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] p-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={actCategory}
                onChange={(e) => setActCategory(e.target.value)}
                className="min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs"
              >
                {['musica', 'trivia', 'convivencia', 'creatividad', 'misterios', 'competencias', 'duos', 'grupales'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={actMode}
                onChange={(e) => setActMode(e.target.value as any)}
                className="min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs"
              >
                <option value="individual">Individual</option>
                <option value="duo">Dúos</option>
                <option value="group">Grupal</option>
              </select>
            </div>
            <select
              value={actGameKey}
              onChange={(e) => setActGameKey(e.target.value)}
              className="w-full min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs"
            >
              <option value="">Actividad libre (sin juego específico)</option>
              {GAME_CATALOG.map((g) => (
                <option key={g.key} value={g.key}>{g.title}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={actStatus}
                onChange={(e) => setActStatus(e.target.value as any)}
                className="min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs"
              >
                <option value="published">Publicar ahora</option>
                <option value="scheduled">Programar fecha</option>
              </select>
              <input
                type="datetime-local"
                value={actScheduledAt}
                onChange={(e) => setActScheduledAt(e.target.value)}
                className="min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Fecha límite (opcional)</label>
              <input
                type="datetime-local"
                value={actDeadlineAt}
                onChange={(e) => setActDeadlineAt(e.target.value)}
                className="w-full min-h-[40px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs"
              />
            </div>
            <div className="space-y-2 pt-1">
              <label className="cursor-pointer w-full min-h-[42px] px-3.5 rounded-2xl border border-dashed border-violet-300 dark:border-violet-700 bg-[#FAF9FE] dark:bg-[#120F20] flex items-center justify-center gap-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-[#211D35]">
                <ImageIcon className="w-4 h-4" />
                <span>{actImageDataUrl ? 'Cambiar imagen de la actividad' : 'Adjuntar imagen para el chat (opcional)'}</span>
                <input type="file" accept="image/*" onChange={handleActImagePick} className="hidden" />
              </label>
              {actImageDataUrl && (
                <div className="relative rounded-2xl overflow-hidden border border-violet-200 dark:border-violet-800">
                  <img src={actImageDataUrl} alt="Vista previa" className="max-h-40 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setActImageDataUrl(null)}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center"
                    aria-label="Quitar imagen"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={actIsOfDay} onChange={(e) => setActIsOfDay(e.target.checked)} className="accent-violet-600" />
                Actividad del día
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={actIsEvent} onChange={(e) => setActIsEvent(e.target.checked)} className="accent-violet-600" />
                Marcar como evento
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-violet-700 dark:text-violet-300">
                <input type="checkbox" checked={actPostToChat} onChange={(e) => setActPostToChat(e.target.checked)} className="accent-violet-600" />
                Publicar en chat de Actividades
              </label>
              {actPostToChat && (
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={actPinInChat} onChange={(e) => setActPinInChat(e.target.checked)} className="accent-violet-600" />
                  <Pin className="w-3 h-3 text-violet-600" />
                  Fijar mensaje
                </label>
              )}
            </div>

            {actFeedback && (
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-200 space-y-2">
                <p className="font-semibold">{actFeedback.text}</p>
                {onOpenActivitiesChat && (
                  <button
                    type="button"
                    onClick={() => onOpenActivitiesChat(actFeedback.convId || undefined)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Abrir chat de Actividades
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={savingActivity}
              className="w-full min-h-[42px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {savingActivity ? 'Guardando...' : 'Guardar actividad'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {activitiesList.map((a) => (
              <div key={a.id} className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">
                    {a.category} · {a.mode} · Estado: <strong>{a.status}</strong>
                  </p>
                  <p className="text-sm font-bold text-[#181528] dark:text-white">{a.title}</p>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  {a.status !== 'published' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateActivityStatus(a.id, 'published')}
                      className="min-h-[34px] px-3 rounded-xl bg-violet-600 text-white text-xs font-semibold"
                    >
                      Publicar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handlePublishResults(a.id)}
                    className="min-h-[34px] px-3 rounded-xl border border-sky-300 text-sky-700 dark:text-sky-300 text-xs font-semibold"
                  >
                    Publicar resultados
                  </button>
                  {a.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateActivityStatus(a.id, 'cancelled')}
                      className="min-h-[34px] px-3 rounded-xl text-rose-600 text-xs font-medium"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. REPORTS MODERATION */}
      {tab === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-8 text-center text-sm text-slate-500">
              No hay reportes pendientes en el equipo.
            </div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">
                    De {r.reporterAlias} hacia <strong>{r.reportedAlias}</strong> · Estado: {r.status}
                  </p>
                  <p className="text-sm font-bold text-[#181528] dark:text-white">{r.reason}</p>
                  {r.details && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{r.details}</p>}
                </div>
                {r.status !== 'resolved' && (
                  <button
                    type="button"
                    onClick={() => handleResolveReport(r.id, 'resolved')}
                    className="min-h-[38px] px-4 rounded-xl bg-violet-600 text-white text-xs font-semibold shrink-0"
                  >
                    Marcar resuelto
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Star Correction Modal */}
      {corrTargetUserId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitCorrection}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181528] p-6 shadow-2xl border border-violet-100 dark:border-violet-900 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#181528] dark:text-white">
                Corrección auditada de estrella
              </h3>
              <button type="button" onClick={() => setCorrTargetUserId(null)} className="p-1.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            {corrError && <p className="text-xs text-rose-600">{corrError}</p>}
            {corrAction === 'fix_missing_sync' && (
              <select
                value={corrTargetUserId}
                onChange={(e) => setCorrTargetUserId(Number(e.target.value))}
                className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-sm"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.alias} (@{m.username})</option>
                ))}
              </select>
            )}
            <textarea
              required
              minLength={8}
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
              placeholder="Justificación obligatoria (mínimo 8 caracteres)..."
              rows={3}
              className="w-full rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] p-3 text-sm"
            />
            <button type="submit" className="w-full min-h-[42px] rounded-2xl bg-violet-600 text-white text-sm font-semibold">
              Registrar corrección
            </button>
          </form>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#181528] p-6 shadow-2xl border border-rose-200 dark:border-rose-900 space-y-4">
            <h3 className="text-lg font-bold text-[#181528] dark:text-white">
              Eliminar cuenta permanentemente
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Se eliminará por completo la cuenta de <strong>{confirmDeleteUser.alias}</strong> (<strong>@{confirmDeleteUser.username}</strong> · {confirmDeleteUser.email}), liberando ese correo. Las estrellas y estadísticas del resto del equipo permanecerán intactas. Esta acción es irreversible.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deletingMember}
                onClick={() => setConfirmDeleteUser(null)}
                className="flex-1 min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 text-xs font-semibold disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingMember}
                onClick={() => handlePermanentDelete(confirmDeleteUser.id)}
                className="flex-1 min-h-[42px] rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {deletingMember ? 'Eliminando...' : 'Confirmar eliminación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
