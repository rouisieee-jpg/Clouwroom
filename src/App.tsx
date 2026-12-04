import React, { useCallback, useEffect, useState } from 'react';
import { onIdTokenChanged, signOut } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  CheckCheck,
  Disc3,
  Gamepad2,
  Home,
  LogOut,
  MessageCircle,
  Palette,
  Shield,
  Sparkles,
  Star,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  apiFetch,
  clearNativeSessionToken,
  flushOfflineQueue,
  setFirebaseTokenInMemory,
} from './lib/api';
import { realtimeClient } from './lib/realtime';
import { GAME_CATALOG } from './data/gameCatalog';
import { AppTab, NotificationItem, SubView, User } from './types';

import { AuthScreen } from './components/auth/AuthScreen';
import { HomeView } from './components/home/HomeView';
import { GamesLibraryView } from './components/games/GamesLibraryView';
import { GameRoomView } from './components/games/GameRoomView';
import { CreativeStudioView } from './components/creative/CreativeStudioView';
import { MusicView } from './components/music/MusicView';
import { RankingView } from './components/ranking/RankingView';
import { ChatView } from './components/chat/ChatView';
import { ProfileView } from './components/profile/ProfileView';
import { SettingsView } from './components/profile/SettingsView';
import { AdminPanelView } from './components/admin/AdminPanelView';
import { Avatar } from './components/ui/Avatar';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { PWAInstallButton } from './components/ui/PWAInstallButton';
import { StarCelebration } from './components/ui/StarCelebration';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [subView, setSubView] = useState<SubView>(null);
  const [preselectGameKey, setPreselectGameKey] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Notifications drawer state
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  // Star celebration state
  const [celebration, setCelebration] = useState<{
    visible: boolean;
    activityName: string;
    newStars?: number;
    newlyUnlocked?: { id: number; name: string; description: string }[];
  }>({ visible: false, activityName: '' });

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: User | null; unreadNotifications?: number }>('/api/auth/me');
      setUser(res.user);
      if (typeof res.unreadNotifications === 'number') {
        setUnreadCount(res.unreadNotifications);
      }
      return res.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  // Theme sync
  useEffect(() => {
    const isDark = user?.themePreference === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
  }, [user?.themePreference]);

  // Bootstrap persistent session (cookie + Firebase Auth sync)
  useEffect(() => {
    let active = true;
    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      try {
        if (fbUser) {
          const token = await fbUser.getIdToken();
          setFirebaseTokenInMemory(token);
        } else {
          setFirebaseTokenInMemory(null);
        }
        if (active) {
          await refreshMe();
        }
      } finally {
        if (active) setBooting(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [refreshMe]);

  // Connect WebSocket & flush offline queue once approved
  useEffect(() => {
    if (!user || user.status !== 'approved') {
      realtimeClient.disconnect();
      return;
    }

    realtimeClient.connect();
    flushOfflineQueue().then((synced) => {
      if (synced > 0) refreshMe();
    });

    const offMsg = realtimeClient.onMessage((msg) => {
      if (msg.event === 'notification:new') {
        setUnreadCount((c) => c + 1);
        if (msg.payload?.notification) {
          setNotifications((prev) => [msg.payload.notification, ...prev]);
        }
      } else if (msg.event === 'star:awarded') {
        refreshMe();
      } else if (msg.event === 'profile:updated' && msg.payload?.user) {
        setUser(msg.payload.user);
      }
    });

    return () => {
      offMsg();
    };
  }, [user?.id, user?.status, refreshMe]);

  const loadNotifications = async () => {
    setLoadingNotifs(true);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      const list = res.notifications || [];
      setNotifications(list);
      setUnreadCount(list.filter((n) => !n.isRead).length);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingNotifs(false);
    }
  };

  const openNotifications = () => {
    setNotifOpen(true);
    loadNotifications();
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
    }
  };

  const handleNotificationClick = async (notif: NotificationItem) => {
    if (!notif.isRead) {
      try {
        await apiFetch(`/api/notifications/${notif.id}/read`, { method: 'PATCH' });
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore read error
      }
    }

    setNotifOpen(false);
    const target = notif.linkTarget || '';
    if (target.startsWith('room:')) {
      const roomId = Number(target.split(':')[1]);
      if (roomId) {
        setActiveTab('games');
        setSubView({ type: 'game_room', roomId });
      }
    } else if (target.startsWith('chat:')) {
      const convId = Number(target.split(':')[1]);
      setSubView({ type: 'chat', conversationId: convId || undefined });
    } else if (target === 'admin:members') {
      setActiveTab('profile');
      setSubView({ type: 'admin' });
    } else if (target === 'profile:stars') {
      setSubView(null);
      setActiveTab('profile');
    } else if (target === 'creative') {
      setSubView({ type: 'creative' });
    } else if (target === 'music') {
      setSubView(null);
      setActiveTab('music');
    } else if (target === 'ranking:badges') {
      setSubView(null);
      setActiveTab('ranking');
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    clearNativeSessionToken();
    setFirebaseTokenInMemory(null);
    realtimeClient.disconnect();
    setAuthNotice(null);
    setUser(null);
    setSubView(null);
    setActiveTab('home');
    setNotifications([]);
    setUnreadCount(0);
  };

  const handleAccountDeleted = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    clearNativeSessionToken();
    setFirebaseTokenInMemory(null);
    realtimeClient.disconnect();
    setAuthNotice(
      'Tu cuenta fue eliminada. Ya puedes volver a iniciar sesión o crear una cuenta nueva, incluso con el mismo Gmail.'
    );
    setUser(null);
    setSubView(null);
    setActiveTab('home');
    setNotifications([]);
    setUnreadCount(0);
  };

  const handleQuickPlayGame = async (
    gameKey: string,
    syncMode: 'realtime' | 'async' = 'realtime',
    activityId?: number
  ) => {
    const meta = GAME_CATALOG.find((g) => g.key === gameKey);
    if (!meta) {
      setSubView(null);
      setActiveTab('games');
      return;
    }

    if (meta.category === 'individual') {
      try {
        const res = await apiFetch<{ room: { id: number } }>('/api/games/rooms', {
          method: 'POST',
          body: JSON.stringify({
            gameKey: meta.key,
            title: meta.title,
            category: meta.category,
            syncMode,
            activityId,
          }),
        });
        setActiveTab('games');
        setSubView({ type: 'game_room', roomId: res.room.id });
        return;
      } catch (err) {
        console.error(err);
      }
    }

    setPreselectGameKey(meta.key);
    setSubView(null);
    setActiveTab('games');
  };

  const handleStarEarned = (
    activityName: string,
    newStars?: number,
    newlyUnlocked?: { id: number; name: string; description: string }[]
  ) => {
    setCelebration({
      visible: true,
      activityName,
      newStars,
      newlyUnlocked: newlyUnlocked || [],
    });
    if (typeof newStars === 'number') {
      setUser((prev) => (prev ? { ...prev, starsCount: newStars } : prev));
    }
    refreshMe();
  };

  const selectTab = (tab: AppTab) => {
    setSubView(null);
    setActiveTab(tab);
  };

  if (booting) {
    return (
      <div className="min-h-screen playclouw-canvas-bg flex flex-col items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-4"
        >
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-violet-600 to-sky-500 flex items-center justify-center text-white shadow-lg">
            <Sparkles className="w-8 h-8" />
          </div>
          <div className="text-center">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#181528] dark:text-white">
              PLAYCLOUW
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Cargando espacio del equipo...
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!user || user.status === 'pending') {
    return (
      <AuthScreen
        pendingUser={user && user.status === 'pending' ? user : null}
        initialNotice={authNotice}
        onAuthenticated={(authedUser) => {
          setAuthNotice(null);
          setUser(authedUser);
          refreshMe();
        }}
        onLogout={handleLogout}
      />
    );
  }

  if (user.status === 'suspended' || user.status === 'archived') {
    return (
      <div className="min-h-screen playclouw-canvas-bg flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181528] p-7 text-center shadow-xl border border-violet-100 dark:border-violet-900/60">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center mb-4">
            <Shield className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-[#181528] dark:text-white">
            Acceso restringido
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Tu cuenta se encuentra actualmente{' '}
            {user.status === 'suspended' ? 'suspendida' : 'archivada'} por la administración del
            equipo.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-6 inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Inicio', icon: Home },
    { id: 'games', label: 'Juegos', icon: Gamepad2 },
    { id: 'music', label: 'Música', icon: Disc3 },
    { id: 'ranking', label: 'Ranking', icon: Trophy },
    { id: 'profile', label: 'Mi perfil', icon: UserIcon },
  ];

  const renderMainContent = () => {
    if (subView) {
      switch (subView.type) {
        case 'game_room':
          return (
            <GameRoomView
              roomId={subView.roomId}
              currentUser={user}
              onBack={() => setSubView(null)}
              onStarEarned={handleStarEarned}
            />
          );
        case 'creative':
          return (
            <CreativeStudioView
              currentUser={user}
              onBack={() => setSubView(null)}
              onStarEarned={handleStarEarned}
            />
          );
        case 'chat':
          return (
            <ChatView
              currentUser={user}
              initialConversationId={subView.conversationId}
              preferActivities={subView.preferActivities}
              onBack={() => setSubView(null)}
              onOpenMemberProfile={(uid) => setSubView({ type: 'member_profile', userId: uid })}
              onStarUpdated={() => refreshMe()}
            />
          );
        case 'member_profile':
          return (
            <ProfileView
              currentUser={user}
              targetUserId={subView.userId}
              onBack={() => setSubView(null)}
              onOpenSubView={(s) => setSubView(s)}
            />
          );
        case 'settings':
          return (
            <SettingsView
              currentUser={user}
              onUserUpdated={(updated) => setUser(updated)}
              onLogout={handleLogout}
              onAccountDeleted={handleAccountDeleted}
              onBack={() => setSubView(null)}
            />
          );
        case 'admin':
          if (user.role === 'admin' || user.role === 'moderator') {
            return (
              <AdminPanelView
                currentUser={user}
                onBack={() => setSubView(null)}
                onOpenActivitiesChat={(convId) =>
                  setSubView({ type: 'chat', conversationId: convId, preferActivities: true })
                }
              />
            );
          }
          break;
      }
    }

    switch (activeTab) {
      case 'home':
        return (
          <HomeView
            user={user}
            onNavigateTab={selectTab}
            onOpenSubView={(s) => setSubView(s)}
            onQuickPlayGame={handleQuickPlayGame}
            onStarEarned={handleStarEarned}
          />
        );
      case 'games':
        return (
          <GamesLibraryView
            currentUser={user}
            onOpenRoom={(roomId) => setSubView({ type: 'game_room', roomId })}
            onOpenSubView={(s) => setSubView(s)}
            preselectGameKey={preselectGameKey}
            onClearPreselect={() => setPreselectGameKey(null)}
          />
        );
      case 'music':
        return <MusicView currentUser={user} />;
      case 'ranking':
        return (
          <RankingView
            currentUser={user}
            onOpenMemberProfile={(uid) => setSubView({ type: 'member_profile', userId: uid })}
          />
        );
      case 'profile':
        return (
          <ProfileView
            currentUser={user}
            onOpenSubView={(s) => setSubView(s)}
          />
        );
    }
  };

  return (
    <div className="min-h-screen playclouw-canvas-bg text-[#181528] dark:text-[#F5F3FF] flex flex-col md:flex-row">
      {/* Desktop Sidebar Rail */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 z-30 bg-white/85 dark:bg-[#181528]/90 backdrop-blur-xl border-r border-violet-100 dark:border-violet-900/60 px-4 py-5 justify-between">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => selectTab('home')}
            className="flex items-center gap-3 px-2 w-full text-left"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 via-purple-500 to-sky-500 flex items-center justify-center text-white shadow-sm shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display text-lg font-extrabold tracking-tight block leading-none text-[#181528] dark:text-white">
                PLAYCLOUW
              </span>
              <span className="text-[11px] font-medium text-violet-600 dark:text-violet-300">
                Equipo privado
              </span>
            </div>
          </button>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = !subView && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-[#211D35]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-violet-100 dark:border-violet-900/60 space-y-1">
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
              Espacios
            </p>
            <button
              type="button"
              onClick={() => setSubView({ type: 'chat' })}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${
                subView?.type === 'chat'
                  ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-900 dark:text-sky-100'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-[#211D35]'
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0 text-sky-500" />
              <span>Chat del equipo</span>
            </button>

            <button
              type="button"
              onClick={() => setSubView({ type: 'creative' })}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${
                subView?.type === 'creative'
                  ? 'bg-violet-100 dark:bg-violet-900/50 text-violet-900 dark:text-violet-100'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-[#211D35]'
              }`}
            >
              <Palette className="w-4 h-4 shrink-0 text-violet-500" />
              <span>Estudio creativo</span>
            </button>

            <button
              type="button"
              onClick={openNotifications}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-[#211D35] transition-all"
            >
              <span className="flex items-center gap-3">
                <Bell className="w-4 h-4 shrink-0 text-amber-500" />
                <span>Notificaciones</span>
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-violet-600 text-white text-[11px] font-bold font-mono-num">
                  {unreadCount}
                </span>
              )}
            </button>

            {(user.role === 'admin' || user.role === 'moderator') && (
              <button
                type="button"
                onClick={() => setSubView({ type: 'admin' })}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${
                  subView?.type === 'admin'
                    ? 'bg-violet-100 dark:bg-violet-900/50 text-violet-900 dark:text-violet-100'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-[#211D35]'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0 text-violet-600 dark:text-violet-400" />
                <span>Administración</span>
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-violet-100 dark:border-violet-900/60">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => selectTab('profile')}
            className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] hover:bg-violet-100/80 dark:hover:bg-violet-900/40 transition-colors text-left"
          >
            <Avatar src={user.avatarUrl} alias={user.alias} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold truncate text-[#181528] dark:text-white">
                {user.alias}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                <span className="font-mono-num font-semibold">{user.starsCount}</span>
                <span>· Nv. {user.level}</span>
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header (compact <= 56px) */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 bg-white/85 dark:bg-[#181528]/90 backdrop-blur-xl border-b border-violet-100 dark:border-violet-900/60 flex items-center justify-between">
        <button
          type="button"
          onClick={() => selectTab('home')}
          className="flex items-center gap-2.5"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 flex items-center justify-center text-white shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-extrabold tracking-tight text-[#181528] dark:text-white">
            PLAYCLOUW
          </span>
        </button>

        <div className="flex items-center gap-1">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setSubView({ type: 'creative' })}
            aria-label="Estudio creativo"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-[#211D35]"
          >
            <Palette className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setSubView({ type: 'chat' })}
            aria-label="Chat del equipo"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-[#211D35]"
          >
            <MessageCircle className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={openNotifications}
            aria-label="Notificaciones"
            className="relative w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-[#211D35]"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-num">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 md:pl-64 lg:pl-72 pb-24 md:pb-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-7">
          {renderMainContent()}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (5 exact tabs) */}
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/92 dark:bg-[#181528]/95 backdrop-blur-xl border-t border-violet-100 dark:border-violet-900/60 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = !subView && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors ${
                  isActive
                    ? 'text-violet-700 dark:text-violet-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-xl transition-all ${
                    isActive ? 'bg-violet-100 dark:bg-violet-900/60' : ''
                  }`}
                >
                  {item.id === 'profile' ? (
                    <Avatar src={user.avatarUrl} alias={user.alias} size="xs" />
                  ) : (
                    <Icon className="w-5 h-5" />
                  )}
                </div>
                <span className="text-[11px] font-semibold leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Notifications Drawer */}
      <AnimatePresence>
        {notifOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#181528]/40 backdrop-blur-xs flex justify-end"
            onClick={() => setNotifOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white dark:bg-[#181528] h-full shadow-2xl border-l border-violet-100 dark:border-violet-900/70 flex flex-col"
            >
              <div className="p-5 border-b border-violet-100 dark:border-violet-900/60 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#181528] dark:text-white">
                    Notificaciones
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {unreadCount > 0 ? `${unreadCount} sin leer` : 'Todo al día'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-[#211D35] text-violet-700 dark:text-violet-300 text-xs font-semibold hover:bg-violet-100"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Leer todo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Cerrar notificaciones"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#211D35]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {loadingNotifs ? (
                  <p className="text-sm text-slate-500 text-center py-10">
                    Cargando notificaciones...
                  </p>
                ) : notifications.length === 0 ? (
                  <div className="text-center py-14 px-4">
                    <Bell className="w-10 h-10 mx-auto text-violet-300 dark:text-violet-700 mb-3" />
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      Aún no tienes notificaciones
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Aquí aparecerán invitaciones, turnos pendientes, estrellas y avisos.
                    </p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleNotificationClick(n)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all ${
                        n.isRead
                          ? 'bg-slate-50/70 dark:bg-[#211D35]/50 border-slate-100 dark:border-violet-900/40'
                          : 'bg-violet-50/90 dark:bg-violet-950/50 border-violet-200 dark:border-violet-700 shadow-xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-[#181528] dark:text-white">
                          {n.title}
                        </p>
                        {!n.isRead && (
                          <span className="w-2.5 h-2.5 rounded-full bg-violet-600 shrink-0 mt-1.5" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{n.body}</p>
                      <p className="text-[11px] text-slate-400 mt-1.5">
                        {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Offline Sync Banner */}
      <OfflineIndicator onSynced={refreshMe} />

      {/* Global +1 Star Celebration */}
      <StarCelebration
        visible={celebration.visible}
        activityName={celebration.activityName}
        newStars={celebration.newStars}
        newlyUnlocked={celebration.newlyUnlocked}
        onClose={() => setCelebration((prev) => ({ ...prev, visible: false }))}
      />
    </div>
  );
}
