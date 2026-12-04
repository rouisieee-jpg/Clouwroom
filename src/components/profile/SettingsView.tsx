import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  HelpCircle,
  Link2,
  Lock,
  LogOut,
  Moon,
  ShieldAlert,
  Smartphone,
  Sun,
  Trash2,
  UserX,
} from 'lucide-react';
import { apiFetch, compressImageFile } from '../../lib/api';
import { NotificationPrefs, User } from '../../types';
import { Avatar } from '../ui/Avatar';
import { PWAInstallButton } from '../ui/PWAInstallButton';

interface SettingsViewProps {
  currentUser: User;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
  onBack: () => void;
}

const NOTIF_LABELS: { key: keyof NotificationPrefs; label: string }[] = [
  { key: 'new_activity', label: 'Nueva actividad publicada' },
  { key: 'game_invite', label: 'Invitación a un juego' },
  { key: 'pending_turn', label: 'Turno pendiente en juegos a tu ritmo' },
  { key: 'new_message', label: 'Nuevo mensaje de chat' },
  { key: 'results_published', label: 'Resultados publicados' },
  { key: 'new_achievement', label: 'Nuevo logro o medalla' },
  { key: 'star_earned', label: 'Estrella obtenida' },
  { key: 'rank_change', label: 'Cambio de posición en el ranking' },
  { key: 'upcoming_event', label: 'Próximo evento del equipo' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  onUserUpdated,
  onLogout,
  onAccountDeleted,
  onBack,
}) => {
  const [username, setUsername] = useState(currentUser.username);
  const [alias, setAlias] = useState(currentUser.alias);
  const [bio, setBio] = useState(currentUser.bio || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(currentUser.avatarUrl);
  const [theme, setTheme] = useState<'light' | 'dark'>(currentUser.themePreference || 'light');
  const [privacyShowActivity, setPrivacyShowActivity] = useState(currentUser.privacyShowActivity);
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    new_activity: true,
    game_invite: true,
    pending_turn: true,
    new_message: true,
    results_published: true,
    new_achievement: true,
    star_earned: true,
    rank_change: true,
    upcoming_event: true,
    ...(currentUser.notificationPrefs || {}),
  });
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordConfirmed, setPasswordConfirmed] = useState(false);
  const [blocks, setBlocks] = useState<any[]>([]);
  const [myReports, setMyReports] = useState<any[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileConfirmed, setProfileConfirmed] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [activeSessionsCount, setActiveSessionsCount] = useState<number>(1);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [generatingPairing, setGeneratingPairing] = useState(false);
  const [copiedPairing, setCopiedPairing] = useState(false);

  const loadSafety = async () => {
    try {
      const [bRes, rRes, sRes] = await Promise.all([
        apiFetch<{ blocks: any[] }>('/api/safety/blocks'),
        apiFetch<{ reports: any[] }>('/api/safety/reports/mine'),
        apiFetch<{ activeCount: number }>('/api/auth/sessions'),
      ]);
      setBlocks(bRes.blocks || []);
      setMyReports(rRes.reports || []);
      if (typeof sRes.activeCount === 'number') {
        setActiveSessionsCount(sRes.activeCount);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadSafety();
  }, []);

  const handleGeneratePairingCode = async () => {
    setErrorMsg(null);
    setGeneratingPairing(true);
    try {
      const res = await apiFetch<{ code: string }>('/api/auth/device-link/create', {
        method: 'POST',
      });
      setPairingCode(res.code);
      setCopiedPairing(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'No se pudo generar el código.');
    } finally {
      setGeneratingPairing(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file, 400);
    setAvatarUrl(compressed);
    setProfileConfirmed(false);
  };

  const handleConfirmProfileUpdate = async () => {
    setProfileError(null);
    setProfileConfirmed(false);
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({
          username,
          alias,
          bio,
          avatarUrl,
        }),
      });
      setUsername(res.user.username);
      setAlias(res.user.alias);
      setAvatarUrl(res.user.avatarUrl);
      onUserUpdated(res.user);
      setProfileConfirmed(true);
      setSavedMsg('Foto de perfil, nombre de usuario y alias actualizados.');
    } catch (err: any) {
      setProfileError(err.message || 'No se pudo actualizar el perfil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePasswordOnly = async () => {
    setErrorMsg(null);
    setSavedMsg(null);
    setPasswordConfirmed(false);
    if (newPassword.length < 6) {
      setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await apiFetch<{ user: User; passwordUpdated?: boolean }>('/api/auth/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({ newPassword }),
      });
      setNewPassword('');
      onUserUpdated(res.user);
      setPasswordConfirmed(true);
      setSavedMsg('¡Contraseña actualizada! Ya puedes iniciar sesión con tu correo o @usuario y esta contraseña.');
    } catch (err: any) {
      setErrorMsg(err.message || 'No se pudo actualizar la contraseña.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveSettings = async (overrideTheme?: 'light' | 'dark') => {
    setSavedMsg(null);
    setErrorMsg(null);
    setProfileError(null);
    if (newPassword.length > 0 && newPassword.length < 6) {
      setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    const chosenTheme = overrideTheme || theme;
    try {
      const res = await apiFetch<{ user: User; passwordUpdated?: boolean }>('/api/auth/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({
          username,
          alias,
          bio,
          avatarUrl,
          themePreference: chosenTheme,
          privacyShowActivity,
          notificationPrefs: prefs,
          ...(newPassword.length >= 6 ? { newPassword } : {}),
        }),
      });
      if (res.passwordUpdated) {
        setPasswordConfirmed(true);
      }
      setNewPassword('');
      setUsername(res.user.username);
      setAlias(res.user.alias);
      onUserUpdated(res.user);
      setProfileConfirmed(true);
      setSavedMsg(
        res.passwordUpdated
          ? 'Configuración y nueva contraseña guardadas correctamente.'
          : 'Configuración guardada correctamente.'
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Error guardando ajustes.');
    }
  };

  const handleUnblock = async (blockedId: number) => {
    await apiFetch(`/api/safety/block/${blockedId}`, { method: 'DELETE' });
    await loadSafety();
  };

  const handleDeleteAccount = async () => {
    setDeleteError(null);
    if (deleteConfirmInput.trim().toUpperCase() !== 'ELIMINAR') {
      setDeleteError('Escribe exactamente ELIMINAR para confirmar.');
      return;
    }
    setDeletingAccount(true);
    try {
      await apiFetch<{ ok: boolean }>('/api/auth/account/me', {
        method: 'DELETE',
        body: JSON.stringify({ confirmText: deleteConfirmInput.trim().toUpperCase() }),
      });
      onAccountDeleted();
    } catch (err: any) {
      setDeleteError(err.message || 'No se pudo eliminar la cuenta.');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver al perfil</span>
        </button>
        <PWAInstallButton compact />
      </div>

      <h1 className="text-2xl font-extrabold text-[#181528] dark:text-white">
        Ajustes de PLAYCLOUW
      </h1>

      {savedMsg && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* 1. Cuenta */}
      <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#181528] dark:text-white">Cuenta y perfil</h2>
          {profileConfirmed && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>Actualizado</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <Avatar src={avatarUrl} alias={alias} size="lg" />
          <label className="cursor-pointer min-h-[40px] px-4 rounded-2xl border border-violet-200 dark:border-violet-800 text-xs font-semibold inline-flex items-center gap-2 hover:bg-violet-50 dark:hover:bg-[#211D35]">
            <Camera className="w-4 h-4 text-violet-600" />
            <span>Cambiar foto</span>
            <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
          </label>
          {avatarUrl && (
            <button
              type="button"
              onClick={() => {
                setAvatarUrl(null);
                setProfileConfirmed(false);
              }}
              className="min-h-[40px] px-3 rounded-2xl text-xs font-medium text-slate-500 hover:text-rose-600"
            >
              Quitar foto
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Nombre de usuario (@)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''));
                setProfileConfirmed(false);
              }}
              placeholder="tu_usuario"
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Alias visible</label>
            <input
              type="text"
              value={alias}
              onChange={(e) => {
                setAlias(e.target.value);
                setProfileConfirmed(false);
              }}
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Correo</label>
          <input
            type="text"
            disabled
            value={currentUser.email}
            className="w-full min-h-[42px] rounded-2xl border border-violet-100 dark:border-violet-900 bg-slate-50 dark:bg-[#120F20]/50 px-3.5 text-sm text-slate-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Biografía corta</label>
          <textarea
            value={bio}
            onChange={(e) => {
              setBio(e.target.value);
              setProfileConfirmed(false);
            }}
            rows={2}
            placeholder="Cuéntale al equipo tus juegos o música favorita..."
            className="w-full rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] p-3 text-sm"
          />
        </div>

        {profileError && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
            {profileError}
          </div>
        )}

        <button
          type="button"
          disabled={savingProfile}
          onClick={handleConfirmProfileUpdate}
          className={`w-full min-h-[44px] rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-60 ${
            profileConfirmed
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-violet-600 hover:bg-violet-700 text-white'
          }`}
        >
          {profileConfirmed ? (
            <>
              <CheckCircle2 className="w-5 h-5" />
              <span>¡Perfil confirmado y actualizado!</span>
            </>
          ) : (
            <>
              <Check className="w-5 h-5" />
              <span>{savingProfile ? 'Actualizando perfil...' : 'Confirmar y actualizar perfil'}</span>
            </>
          )}
        </button>
      </section>

      {/* 2. Apariencia (Tema Claro / Oscuro) */}
      <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 space-y-3 shadow-sm">
        <h2 className="text-base font-bold text-[#181528] dark:text-white">Apariencia</h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setTheme('light');
              handleSaveSettings('light');
            }}
            className={`min-h-[54px] rounded-2xl border flex items-center justify-center gap-2 text-sm font-semibold ${
              theme === 'light'
                ? 'border-violet-500 bg-[#F3F0FF] text-violet-900'
                : 'border-violet-100 dark:border-violet-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sun className="w-4 h-4 text-amber-500" />
            <span>Tema Claro</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTheme('dark');
              handleSaveSettings('dark');
            }}
            className={`min-h-[54px] rounded-2xl border flex items-center justify-center gap-2 text-sm font-semibold ${
              theme === 'dark'
                ? 'border-violet-500 bg-violet-950/70 text-white'
                : 'border-violet-100 dark:border-violet-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Moon className="w-4 h-4 text-sky-400" />
            <span>Tema Oscuro</span>
          </button>
        </div>
      </section>

      {/* 3. Notificaciones */}
      <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 space-y-3 shadow-sm">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-violet-600 dark:text-violet-300" />
          <h2 className="text-base font-bold text-[#181528] dark:text-white">Notificaciones</h2>
        </div>
        <div className="divide-y divide-violet-100 dark:divide-violet-900/40">
          {NOTIF_LABELS.map((item) => (
            <label key={item.key} className="py-2.5 flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-sm text-slate-700 dark:text-slate-200">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(prefs[item.key])}
                onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                className="w-5 h-5 accent-violet-600 rounded"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 4. Privacidad y Seguridad */}
      <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-sky-500" />
          <h2 className="text-base font-bold text-[#181528] dark:text-white">Privacidad y Seguridad</h2>
        </div>
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="text-sm text-slate-700 dark:text-slate-200">
            Mostrar mi historial de partidas recientes a otros integrantes
          </span>
          <input
            type="checkbox"
            checked={privacyShowActivity}
            onChange={(e) => setPrivacyShowActivity(e.target.checked)}
            className="w-5 h-5 accent-violet-600"
          />
        </label>
        {currentUser.hasPassword === false && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            Iniciaste sesión con Google y tu cuenta aún no tiene contraseña para entrar desde el APK. Crea una aquí abajo o usa el código rápido de vinculación para mantener <strong>Web y APK abiertas al mismo tiempo</strong>.
          </div>
        )}
        <div className="space-y-2.5">
          <label className="block text-xs font-medium text-slate-500">
            Crear o cambiar contraseña (mínimo 6 caracteres)
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showNewPassword ? 'text' : 'password'}
                minLength={6}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setPasswordConfirmed(false);
                }}
                placeholder="Escribe tu nueva contraseña"
                className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] pl-3.5 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                aria-label="Mostrar u ocultar contraseña"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-violet-600 p-1"
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              disabled={savingPassword || !newPassword}
              onClick={handleSavePasswordOnly}
              className={`min-h-[42px] px-4 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-all disabled:opacity-50 ${
                passwordConfirmed
                  ? 'bg-emerald-600 text-white'
                  : 'bg-sky-600 hover:bg-sky-700 text-white'
              }`}
            >
              {passwordConfirmed ? <CheckCircle2 className="w-4 h-4" /> : <Check className="w-4 h-4" />}
              <span>{savingPassword ? 'Guardando...' : passwordConfirmed ? 'Guardada' : 'Guardar clave'}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleSaveSettings()}
          className="w-full min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
        >
          <Check className="w-4 h-4" />
          <span>Guardar cambios de configuración</span>
        </button>

        {/* Simultaneous Web + APK Session Pairing */}
        <div className="pt-4 border-t border-violet-100 dark:border-violet-900/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-violet-600 dark:text-violet-300" />
              <h3 className="text-sm font-bold text-[#181528] dark:text-white">
                Sesión simultánea Web y APK
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              {activeSessionsCount} {activeSessionsCount === 1 ? 'sesión activa' : 'sesiones activas'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Puedes usar la página web y el APK con tu misma cuenta al mismo tiempo sin que una cierre la otra. Para abrir el APK al instante sin cambiar tu clave, genera un código temporal aquí y ponlo en <strong>Entrar → Vincular con código</strong>.
          </p>

          {pairingCode && (
            <div className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] border border-violet-200 dark:border-violet-700 p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-300">
                  Código para <strong>{currentUser.email}</strong> (expira en 10 min):
                </p>
                <p className="text-xl font-extrabold font-mono-num tracking-widest text-violet-700 dark:text-violet-200">
                  {pairingCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(pairingCode);
                  setCopiedPairing(true);
                  setTimeout(() => setCopiedPairing(false), 2000);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#181528] border border-violet-200 dark:border-violet-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {copiedPairing ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPairing ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={generatingPairing}
            onClick={handleGeneratePairingCode}
            className="w-full min-h-[42px] rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-900 dark:text-sky-100 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Link2 className="w-4 h-4 text-sky-600 dark:text-sky-300" />
            <span>{generatingPairing ? 'Generando...' : pairingCode ? 'Generar otro código para APK' : 'Generar código rápido para APK'}</span>
          </button>
        </div>
      </section>

      {/* 5. Usuarios bloqueados y Reportes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <UserX className="w-4 h-4 text-rose-500" />
            <h2 className="text-sm font-bold text-[#181528] dark:text-white">Usuarios bloqueados</h2>
          </div>
          {blocks.length === 0 ? (
            <p className="text-xs text-slate-500">No has bloqueado a ningún integrante.</p>
          ) : (
            blocks.map((b) => (
              <div key={b.block.id} className="flex items-center justify-between text-xs">
                <span className="font-semibold">{b.alias}</span>
                <button
                  type="button"
                  onClick={() => handleUnblock(b.block.blockedId)}
                  className="text-violet-600 font-semibold"
                >
                  Desbloquear
                </button>
              </div>
            ))
          )}
        </section>

        <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-bold text-[#181528] dark:text-white">Mis reportes</h2>
          </div>
          {myReports.length === 0 ? (
            <p className="text-xs text-slate-500">No tienes reportes enviados.</p>
          ) : (
            myReports.map((r) => (
              <div key={r.report.id} className="text-xs space-y-0.5">
                <p className="font-semibold">{r.reportedAlias} · {r.report.reason}</p>
                <p className="text-slate-500">Estado: {r.report.status}</p>
              </div>
            ))
          )}
        </section>
      </div>

      {/* 6. Ayuda, Info y Cerrar sesión */}
      <section className="rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-5 md:p-6 space-y-4 shadow-sm">
        <div className="flex items-start gap-3">
          <HelpCircle className="w-5 h-5 text-violet-600 dark:text-violet-300 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold text-[#181528] dark:text-white">
              Ayuda e información de PLAYCLOUW
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              PLAYCLOUW es la comunidad privada de nuestro equipo. Las estrellas se otorgan automáticamente al completar actividades válidas (1 estrella por actividad completada) y se conservan de forma permanente en tu historial.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[44px] rounded-2xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-sm font-semibold inline-flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Cerrar sesión</span>
        </button>
      </section>

      {/* 7. Eliminar cuenta */}
      <section className="rounded-3xl bg-white dark:bg-[#181528] border border-rose-200 dark:border-rose-900/60 p-5 md:p-6 space-y-3 shadow-sm">
        <div className="flex items-start gap-3">
          <Trash2 className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold text-rose-700 dark:text-rose-300">
              Eliminar mi cuenta
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Borra tu perfil actual y regresa al inicio de sesión para crear una cuenta nueva desde cero cuando quieras, incluso usando el mismo Gmail.
            </p>
          </div>
        </div>

        {!showDeleteConfirm ? (
          <button
            type="button"
            onClick={() => {
              setShowDeleteConfirm(true);
              setDeleteConfirmInput('');
              setDeleteError(null);
            }}
            className="w-full min-h-[44px] rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950 text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>Eliminar cuenta y empezar de nuevo</span>
          </button>
        ) : (
          <div className="rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 space-y-3">
            <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
              Esta acción eliminará tu cuenta actual (<strong>@{currentUser.username}</strong>) y liberará tu correo para volver a registrarte. Escribe <strong>ELIMINAR</strong> para confirmar:
            </p>
            <input
              type="text"
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder="Escribe ELIMINAR"
              className="w-full min-h-[42px] rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#120F20] px-3.5 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            {deleteError && (
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{deleteError}</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181528] text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={handleDeleteAccount}
                className="flex-1 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {deletingAccount ? 'Eliminando...' : 'Sí, eliminar mi cuenta'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
