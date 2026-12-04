import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { signInWithPopup } from 'firebase/auth';
import {
  AlertTriangle,
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Clock,
  ArrowRight,
  Server,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../../lib/firebase';
import {
  apiFetch,
  compressImageFile,
  getApiBaseUrl,
  isNativeApp,
  setCustomApiBaseUrl,
  setFirebaseTokenInMemory,
} from '../../lib/api';
import { User } from '../../types';
import { Avatar } from '../ui/Avatar';
import { PWAInstallButton } from '../ui/PWAInstallButton';

interface AuthScreenProps {
  pendingUser: User | null;
  initialNotice?: string | null;
  onAuthenticated: (user: User) => void;
  onLogout: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  pendingUser,
  initialNotice,
  onAuthenticated,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [alias, setAlias] = useState('');
  const [email, setEmail] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(initialNotice || null);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getApiBaseUrl());
  const [serverCheckStatus, setServerCheckStatus] = useState<string | null>(null);
  const [serverUnreachable, setServerUnreachable] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [linkEmail, setLinkEmail] = useState('');
  const [linkCode, setLinkCode] = useState('');

  useEffect(() => {
    if (initialNotice) {
      setInfoMsg(initialNotice);
    }
  }, [initialNotice]);

  useEffect(() => {
    if (!isNativeApp()) return;
    let cancelled = false;
    (async () => {
      try {
        const health = await apiFetch<{ ok?: boolean }>('/api/health');
        if (!cancelled && health?.ok) {
          setServerUnreachable(false);
          setServerCheckStatus(null);
        } else if (!cancelled) {
          setServerUnreachable(true);
          setShowServerConfig(true);
          setServerCheckStatus(
            'El servidor configurado no respondió correctamente. Pega la URL pública de tu app desplegada (Deploy / Cloud Run) y pulsa "Guardar y probar".'
          );
        }
      } catch {
        if (!cancelled) {
          setServerUnreachable(true);
          setShowServerConfig(true);
          setServerCheckStatus(
            'No hay conexión con el servidor en esta URL (página no publicada o sin desplegar). Pega la URL pública de tu app desplegada (Deploy / Cloud Run) y pulsa "Guardar y probar".'
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 400);
      setAvatarUrl(compressed);
    } catch {
      setError('No se pudo procesar la fotografía seleccionada.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      onAuthenticated(res.user);
    } catch (err: any) {
      const msg = err.message || 'No se pudo iniciar sesión.';
      setError(msg);
      if (isNativeApp() && /404|servidor|conectar|URL/i.test(msg)) {
        setServerUnreachable(true);
        setShowServerConfig(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeviceLinkLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/device-link/exchange', {
        method: 'POST',
        body: JSON.stringify({
          email: linkEmail.trim(),
          code: linkCode.trim(),
        }),
      });
      onAuthenticated(res.user);
    } catch (err: any) {
      const msg = err.message || 'No se pudo vincular el dispositivo.';
      setError(msg);
      if (isNativeApp() && /404|servidor|conectar|URL/i.test(msg)) {
        setServerUnreachable(true);
        setShowServerConfig(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username,
          alias,
          email,
          password,
          avatarUrl,
          inviteCode: inviteCode.trim() || undefined,
        }),
      });
      onAuthenticated(res.user);
    } catch (err: any) {
      const msg = err.message || 'No se pudo completar el registro.';
      setError(msg);
      if (isNativeApp() && /404|servidor|conectar|URL/i.test(msg)) {
        setServerUnreachable(true);
        setShowServerConfig(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    if (isNativeApp()) {
      setError('En la app Android inicia sesión con tu correo/usuario y contraseña.');
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const token = await cred.user.getIdToken();
      setFirebaseTokenInMemory(token);
      const res = await apiFetch<{ user: User }>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: inviteCode.trim() || undefined,
          alias: alias.trim() || undefined,
          username: username.trim() || undefined,
        }),
      });
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || 'No se pudo iniciar sesión con Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/password-reset/request', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setInfoMsg(res.message);
      setResetStep('confirm');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({ email, code: resetCode, newPassword }),
      });
      setInfoMsg(res.message);
      setMode('login');
      setResetStep('request');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRedeemInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/redeem-invite', {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      });
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (pendingUser && pendingUser.status === 'pending') {
    return (
      <div className="min-h-screen playclouw-canvas-bg flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181528] p-7 shadow-xl border border-violet-100 dark:border-violet-900/60"
        >
          <div className="flex items-center justify-between mb-6">
            <span className="font-display text-lg font-extrabold tracking-tight text-violet-700 dark:text-violet-300">
              PLAYCLOUW
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white min-h-[40px] px-2"
            >
              <LogOut className="w-4 h-4" />
              Salir
            </button>
          </div>

          <div className="flex items-center gap-3.5 mb-5">
            <Avatar src={pendingUser.avatarUrl} alias={pendingUser.alias} size="lg" />
            <div>
              <h2 className="text-xl font-bold text-[#181528] dark:text-white">
                Solicitud en revisión
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pendingUser.alias} · @{pendingUser.username}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] p-4 text-sm text-slate-700 dark:text-slate-200 flex items-start gap-3">
            <Clock className="w-5 h-5 text-violet-600 dark:text-violet-300 shrink-0 mt-0.5" />
            <p>
              PLAYCLOUW es un espacio privado para el equipo. Tu solicitud ya llegó a administración y se habilitará en cuanto sea aprobada.
            </p>
          </div>

          <form onSubmit={handleRedeemInvite} className="mt-5 space-y-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              ¿Ya recibiste un código de invitación?
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                placeholder="Ej. CLOUW-A1B2"
                className="flex-1 min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#120F20] px-4 text-sm uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="min-h-[44px] px-5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                Validar
              </button>
            </div>
            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen playclouw-canvas-bg flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Editorial Visual Left Column */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 shadow-sm overflow-hidden flex flex-col justify-between p-6 md:p-8"
        >
          <div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-display text-2xl font-extrabold tracking-tight text-violet-700 dark:text-violet-300">
                PLAYCLOUW
              </span>
              <PWAInstallButton compact />
            </div>

            <h1 className="mt-6 text-3xl md:text-4xl font-extrabold leading-tight text-[#181528] dark:text-white">
              Nuestro espacio privado para jugar, crear y compartir música.
            </h1>
            <p className="mt-3 text-sm md:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Participa en directo o a tu propio ritmo en 29 juegos, dibuja en el estudio colaborativo, recomienda canciones y suma estrellas reales en el Salón de la Fama.
            </p>
          </div>

          <div className="mt-6 rounded-2xl overflow-hidden border border-violet-100 dark:border-violet-900/50 bg-[#F3F0FF] dark:bg-[#211D35]">
            <img
              src="/src/assets/images/playclouw_hero_banner_1796159382857.jpg"
              alt="Sala creativa del equipo PLAYCLOUW"
              referrerPolicy="no-referrer"
              className="w-full h-52 md:h-64 object-cover"
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-violet-600 dark:text-violet-300" />
              Acceso privado por invitación o aprobación
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-500" />
              Sesión persistente y sincronización real
            </span>
          </div>
        </motion.div>

        {/* Auth Form Right Column */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 shadow-sm p-6 md:p-8 flex flex-col justify-center"
        >
          {/* Mode Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-violet-700'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-violet-700'
              }`}
            >
              Registrarme
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setError(null);
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                mode === 'reset'
                  ? 'bg-white dark:bg-[#181528] text-violet-700 dark:text-violet-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-violet-700'
              }`}
            >
              Recuperar
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-200 space-y-2">
              <p>{error}</p>
              {error.includes('Iniciar sesión') && mode === 'register' && (
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier(email.trim() || username.trim());
                    setMode('login');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-semibold"
                >
                  <span>Ir a Iniciar sesión con estos datos</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {error.includes('Google') && !isNativeApp() && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-semibold mr-2"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Entrar con Google ahora</span>
                </button>
              )}
              {error.includes('Recuperar') && mode !== 'reset' && (
                <button
                  type="button"
                  onClick={() => {
                    if (!email && identifier.includes('@')) setEmail(identifier.trim());
                    setMode('reset');
                    setResetStep('request');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-semibold"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Crear contraseña en Recuperar</span>
                </button>
              )}
              {isNativeApp() && /404|servidor|conectar|URL/i.test(error) && (
                <button
                  type="button"
                  onClick={() => setShowServerConfig(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold"
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>Configurar URL del servidor abajo</span>
                </button>
              )}
            </div>
          )}
          {infoMsg && (
            <div className="mb-4 rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 px-4 py-3 text-xs font-medium text-sky-800 dark:text-sky-200">
              {infoMsg}
            </div>
          )}

          {mode === 'login' && !linkMode && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Correo o nombre de usuario
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="ej. tu@correo.com o tu_usuario"
                  className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Puedes entrar con tu correo o con tu @usuario en web y APK al mismo tiempo.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] pl-4 pr-11 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Mostrar u ocultar contraseña"
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-violet-600 p-1.5"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.99] inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span>{loading ? 'Ingresando...' : 'Iniciar sesión'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  if (!linkEmail && identifier.includes('@')) setLinkEmail(identifier.trim());
                  setLinkMode(true);
                }}
                className="w-full min-h-[42px] rounded-2xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-900 dark:text-sky-100 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Link2 className="w-4 h-4 text-sky-600 dark:text-sky-300" />
                <span>¿Ya tienes sesión abierta en la web? Vincular con código</span>
              </button>

              {!isNativeApp() && (
                <>
                  <div className="relative my-4 flex items-center justify-center">
                    <div className="w-full border-t border-violet-100 dark:border-violet-800/60" />
                    <span className="bg-white dark:bg-[#181528] px-3 text-xs text-slate-400 shrink-0">
                      o entra con Google
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[46px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#211D35] hover:bg-violet-50 dark:hover:bg-violet-950/60 text-sm font-semibold text-[#181528] dark:text-white transition-all flex items-center justify-center gap-2.5"
                  >
                    <UserCheck className="w-4 h-4 text-sky-500" />
                    <span>Continuar con Google</span>
                  </button>
                </>
              )}
            </form>
          )}

          {mode === 'login' && linkMode && (
            <form onSubmit={handleDeviceLinkLogin} className="space-y-4">
              <div className="rounded-2xl bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-3.5 text-xs text-sky-900 dark:text-sky-100 leading-relaxed">
                En tu sesión abierta (web o APK), ve a <strong>Mi perfil → Ajustes → Sesión simultánea Web y APK</strong> y toca <strong>Generar código para APK</strong>. Tu otra sesión seguirá abierta al mismo tiempo.
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Correo de tu cuenta
                </label>
                <input
                  type="email"
                  required
                  value={linkEmail}
                  onChange={(e) => setLinkEmail(e.target.value)}
                  placeholder="tu@gmail.com"
                  className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Código de vinculación (6 dígitos)
                </label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={linkCode}
                  onChange={(e) => setLinkCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-base font-mono-num tracking-widest focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Link2 className="w-4 h-4" />
                <span>{loading ? 'Conectando...' : 'Abrir sesión simultánea aquí'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLinkMode(false);
                  setError(null);
                }}
                className="w-full text-xs text-slate-500 hover:text-violet-600 font-medium py-1"
              >
                Volver a entrar con contraseña
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="rounded-2xl bg-violet-50/90 dark:bg-violet-950/50 border border-violet-200/80 dark:border-violet-800/70 px-3.5 py-2.5 text-xs text-violet-900 dark:text-violet-100 leading-relaxed">
                <strong>¿Eres la administradora del equipo?</strong> Regístrate aquí con tu correo de administración dejando el código de invitación vacío; entrarás aprobada automáticamente y verás el <strong>Panel de administración</strong> dentro de <strong>Mi perfil</strong>.
              </div>
              <div className="flex items-center gap-4">
                <Avatar src={avatarUrl} alias={alias || username || 'PC'} size="lg" />
                <label className="cursor-pointer inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#211D35] text-xs font-medium text-violet-700 dark:text-violet-200 hover:bg-violet-50">
                  <Camera className="w-4 h-4" />
                  <span>Subir foto de perfil</span>
                  <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Nombre de usuario
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ej. luna_dev"
                    className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Alias visible
                  </label>
                  <input
                    type="text"
                    required
                    value={alias}
                    onChange={(e) => setAlias(e.target.value)}
                    placeholder="Tu apodo o nombre"
                    className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@equipo.com"
                  className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] pl-3.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Mostrar u ocultar contraseña"
                      className="absolute right-2 top-2 text-slate-400 hover:text-violet-600 p-1.5"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Código de invitación (opcional)
                  </label>
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Si no tienes, solicita acceso"
                    className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3.5 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.99] disabled:opacity-60"
              >
                {loading
                  ? 'Creando cuenta...'
                  : inviteCode.trim()
                    ? 'Registrarme con invitación'
                    : 'Solicitar acceso al equipo'}
              </button>

              {!isNativeApp() && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#211D35] text-xs font-semibold text-[#181528] dark:text-white hover:bg-violet-50 transition-all"
                >
                  Registrarme usando Google (usa el código arriba si tienes uno)
                </button>
              )}
            </form>
          )}

          {mode === 'reset' && (
            <div className="space-y-4">
              {resetStep === 'request' ? (
                <form onSubmit={handleResetRequest} className="space-y-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Genera un código temporal de recuperación verificado por administración para restablecer tu acceso de forma segura.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      Correo registrado
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="tu@correo.com"
                        className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
                  >
                    Solicitar código de recuperación
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetStep('confirm')}
                    className="w-full text-xs text-violet-600 dark:text-violet-300 font-medium py-1"
                  >
                    Ya tengo un código de recuperación
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetConfirm} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Código temporal (6 dígitos)
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        placeholder="123456"
                        className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] pl-10 pr-4 text-sm font-mono-num"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Nueva contraseña
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full min-h-[44px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] pl-4 pr-11 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        aria-label="Mostrar u ocultar nueva contraseña"
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-violet-600 p-1.5"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
                  >
                    Actualizar contraseña
                  </button>
                </form>
              )}
            </div>
          )}
          {isNativeApp() && (
            <div className="mt-5 pt-4 border-t border-violet-100 dark:border-violet-800/60">
              {serverUnreachable && (
                <div className="mb-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    La APK aún no conecta con el backend. Despliega la app (Deploy / Cloud Run) y pega aquí la URL pública.
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowServerConfig((v) => !v)}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-violet-700 dark:hover:text-violet-300"
              >
                <Server className="w-3.5 h-3.5" />
                <span>{showServerConfig ? 'Ocultar configuración de servidor' : 'Configurar URL del servidor'}</span>
              </button>

              {showServerConfig && (
                <div className="mt-3 space-y-2.5 rounded-2xl bg-[#FAF9FE] dark:bg-[#120F20] p-3 border border-violet-100 dark:border-violet-800/60">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    URL pública del backend PLAYCLOUW
                  </label>
                  <input
                    type="url"
                    value={serverUrlInput}
                    onChange={(e) => setServerUrlInput(e.target.value)}
                    placeholder="https://tu-servidor-playclouw..."
                    className="w-full min-h-[40px] rounded-xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                  {serverCheckStatus && (
                    <p
                      className={`text-[11px] font-medium ${
                        serverUnreachable
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-violet-700 dark:text-violet-300'
                      }`}
                    >
                      {serverCheckStatus}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setServerCheckStatus('Probando...');
                        try {
                          const saved = setCustomApiBaseUrl(serverUrlInput);
                          setServerUrlInput(saved);
                          const health = await apiFetch<{ ok?: boolean; app?: string }>('/api/health');
                          if (health?.ok) {
                            setServerUnreachable(false);
                            setServerCheckStatus('Conexión exitosa con PLAYCLOUW.');
                          } else {
                            setServerUnreachable(true);
                            setServerCheckStatus('El servidor respondió sin confirmar PLAYCLOUW.');
                          }
                        } catch (err: any) {
                          setServerUnreachable(true);
                          setServerCheckStatus(err.message || 'Sin respuesta del servidor.');
                        }
                      }}
                      className="flex-1 min-h-[38px] rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold"
                    >
                      Guardar y probar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};
