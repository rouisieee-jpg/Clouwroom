import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellOff,
  BellRing,
  Edit3,
  Image as ImageIcon,
  MessageSquarePlus,
  Pin,
  PinOff,
  Reply,
  Send,
  ShieldAlert,
  Smile,
  Sparkles,
  Star,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import { apiFetch, compressImageFile } from '../../lib/api';
import { realtimeClient } from '../../lib/realtime';
import { ChatMessage, ConversationItem, User } from '../../types';
import { Avatar } from '../ui/Avatar';

interface ChatViewProps {
  currentUser: User;
  initialConversationId?: number;
  preferActivities?: boolean;
  onBack: () => void;
  onOpenMemberProfile: (userId: number) => void;
  onStarUpdated?: () => void;
}

const QUICK_EMOJIS = ['💜', '✨', '🔥', '😂', '👏', '🎵'];

export const ChatView: React.FC<ChatViewProps> = ({
  currentUser,
  initialConversationId,
  preferActivities,
  onBack,
  onOpenMemberProfile,
  onStarUpdated,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(initialConversationId || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [members, setMembers] = useState<{ id: number; alias: string; username: string; avatarUrl: string | null }[]>([]);
  const [text, setText] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [showEmojiForMsg, setShowEmojiForMsg] = useState<number | null>(null);
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<ChatMessage | null>(null);
  const [reportReason, setReportReason] = useState('Contenido inapropiado');
  const [reportDetails, setReportDetails] = useState('');

  // WhatsApp-style activities, pinning, zoom & admin star award state
  const [isActivityMode, setIsActivityMode] = useState(false);
  const [activityTitle, setActivityTitle] = useState('');
  const [pinOnSend, setPinOnSend] = useState(false);
  const [pinnedCycleIdx, setPinnedCycleIdx] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<number | null>(null);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [awardingMsgId, setAwardingMsgId] = useState<number | null>(null);
  const [pinningMsgId, setPinningMsgId] = useState<number | null>(null);
  const [chatNotice, setChatNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const showNotice = (type: 'ok' | 'err', textMsg: string) => {
    setChatNotice({ type, text: textMsg });
    setTimeout(() => {
      setChatNotice((prev) => (prev?.text === textMsg ? null : prev));
    }, 3500);
  };

  const loadConversations = async (forcePick = false) => {
    try {
      const [convRes, memRes] = await Promise.all([
        apiFetch<{ conversations: ConversationItem[]; activitiesConvId?: number | null }>('/api/chat/conversations'),
        apiFetch<{ members: any[] }>('/api/members'),
      ]);
      const list = convRes.conversations || [];
      setConversations(list);
      setMembers((memRes.members || []).filter((m) => m.id !== currentUser.id));

      if (forcePick || !activeConvId) {
        if (initialConversationId && list.some((c) => c.id === initialConversationId)) {
          setActiveConvId(initialConversationId);
        } else if (preferActivities) {
          const actConv = list.find((c) => c.type === 'activities') || list[0];
          if (actConv) setActiveConvId(actConv.id);
        } else if (list.length > 0) {
          setActiveConvId(list[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadMessages = async (convId: number, scrollBottom = true) => {
    try {
      const res = await apiFetch<{ messages: ChatMessage[] }>(`/api/chat/conversations/${convId}/messages`);
      setMessages(res.messages || []);
      if (scrollBottom) {
        setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadConversations(true);
  }, [initialConversationId, preferActivities]);

  useEffect(() => {
    if (!activeConvId) return;
    loadMessages(activeConvId, true);
    const channel = `chat:${activeConvId}`;
    realtimeClient.subscribe(channel);
    const unsub = realtimeClient.onMessage((msg) => {
      if (msg.channel !== channel) return;
      if (msg.event === 'chat:message') {
        setMessages((prev) =>
          prev.some((m) => m.id === msg.payload.id) ? prev : [...prev, msg.payload]
        );
        setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      } else if (
        msg.event === 'chat:edited' ||
        msg.event === 'chat:deleted' ||
        msg.event === 'chat:reaction' ||
        msg.event === 'chat:pinned' ||
        msg.event === 'chat:starred'
      ) {
        loadMessages(activeConvId, false);
        if (msg.event === 'chat:starred') {
          onStarUpdated?.();
        }
      }
    });
    return () => {
      realtimeClient.unsubscribe(channel);
      unsub();
    };
  }, [activeConvId]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;
  const pinnedMessages = messages.filter((m) => m.isPinned && !m.isDeleted);

  useEffect(() => {
    if (pinnedMessages.length > 0) {
      setPinnedCycleIdx(pinnedMessages.length - 1);
    } else {
      setPinnedCycleIdx(0);
    }
  }, [pinnedMessages.length]);

  const handleJumpToMessage = (msgId: number) => {
    const el = msgRefs.current[msgId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(msgId);
      setTimeout(() => setHighlightedMsgId(null), 1600);
    }
  };

  const handleAttachImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 960);
      setAttachedImage(compressed);
    } catch {
      showNotice('err', 'No se pudo procesar la imagen seleccionada.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId) return;

    if (editingMsg) {
      if (!text.trim()) return;
      await apiFetch(`/api/chat/messages/${editingMsg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: text.trim() }),
      });
      setEditingMsg(null);
      setText('');
      await loadMessages(activeConvId, false);
      return;
    }

    if (!text.trim() && !attachedImage) return;
    try {
      await apiFetch(`/api/chat/conversations/${activeConvId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: text.trim(),
          imageDataUrl: attachedImage,
          replyToId: replyTo?.id || null,
          isActivityPrompt: isAdmin && isActivityMode,
          activityTitle: isAdmin && isActivityMode ? activityTitle.trim() || null : null,
          pinMessage: isAdmin && pinOnSend,
        }),
      });
      setText('');
      setAttachedImage(null);
      setReplyTo(null);
      setIsActivityMode(false);
      setActivityTitle('');
      setPinOnSend(false);
      await loadConversations();
      await loadMessages(activeConvId, true);
    } catch (err: any) {
      showNotice('err', err.message || 'No se pudo enviar el mensaje.');
    }
  };

  const handleDeleteMessage = async (msgId: number) => {
    await apiFetch(`/api/chat/messages/${msgId}`, { method: 'DELETE' });
    if (activeConvId) await loadMessages(activeConvId, false);
  };

  const handleReact = async (msgId: number, emoji: string) => {
    setShowEmojiForMsg(null);
    await apiFetch(`/api/chat/messages/${msgId}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
    if (activeConvId) await loadMessages(activeConvId, false);
  };

  const handleTogglePin = async (msg: ChatMessage, explicitPinned?: boolean) => {
    if (!isAdmin) return;
    setPinningMsgId(msg.id);
    try {
      const res = await apiFetch<{ isPinned: boolean }>(`/api/chat/messages/${msg.id}/pin`, {
        method: 'PATCH',
        body: JSON.stringify({
          pinned: typeof explicitPinned === 'boolean' ? explicitPinned : !msg.isPinned,
        }),
      });
      showNotice('ok', res.isPinned ? 'Mensaje fijado en el chat.' : 'Mensaje desfijado.');
      if (activeConvId) await loadMessages(activeConvId, false);
    } catch (err: any) {
      showNotice('err', err.message || 'No se pudo fijar el mensaje.');
    } finally {
      setPinningMsgId(null);
    }
  };

  const handleAwardStar = async (msg: ChatMessage) => {
    if (!isAdmin || msg.starAwarded || !msg.imageDataUrl) return;
    setAwardingMsgId(msg.id);
    try {
      const repliedPrompt = msg.replyToId ? messages.find((x) => x.id === msg.replyToId) : null;
      const fallbackAct = [...messages]
        .reverse()
        .find((x) => x.isActivityPrompt && !x.isDeleted && x.activityTitle);
      const activityName =
        repliedPrompt?.activityTitle ||
        msg.activityTitle ||
        fallbackAct?.activityTitle ||
        'Actividad en chat con imagen';

      await apiFetch(`/api/chat/messages/${msg.id}/award-star`, {
        method: 'POST',
        body: JSON.stringify({ activityName }),
      });
      showNotice('ok', `★ +1 estrella sumada a ${msg.senderAlias}.`);
      onStarUpdated?.();
      if (activeConvId) await loadMessages(activeConvId, false);
    } catch (err: any) {
      showNotice('err', err.message || 'No se pudo otorgar la estrella.');
    } finally {
      setAwardingMsgId(null);
    }
  };

  const handleToggleMute = async () => {
    if (!activeConv) return;
    await apiFetch(`/api/chat/conversations/${activeConv.id}/mute`, {
      method: 'PATCH',
      body: JSON.stringify({ muted: !activeConv.isMuted }),
    });
    await loadConversations();
  };

  const handleStartPrivateChat = async (peerId: number, peerAlias: string) => {
    const res = await apiFetch<{ conversation: ConversationItem }>('/api/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ type: 'private', title: peerAlias, memberIds: [peerId] }),
    });
    setShowNewChatModal(false);
    await loadConversations();
    setActiveConvId(res.conversation.id);
  };

  const handleBlockUser = async (userId: number) => {
    await apiFetch('/api/safety/block', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    if (activeConvId) await loadMessages(activeConvId, false);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    await apiFetch('/api/safety/report', {
      method: 'POST',
      body: JSON.stringify({
        reportedUserId: reportTarget.senderId,
        messageId: reportTarget.id,
        reason: reportReason,
        details: reportDetails,
      }),
    });
    setReportTarget(null);
    setReportDetails('');
  };

  const currentPinned =
    pinnedMessages.length > 0
      ? pinnedMessages[Math.min(pinnedCycleIdx, pinnedMessages.length - 1)]
      : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-white dark:bg-[#181528] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver</span>
        </button>

        <button
          type="button"
          onClick={() => setShowNewChatModal(true)}
          className="min-h-[40px] px-4 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>Nuevo chat privado</span>
        </button>
      </div>

      {chatNotice && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-xs font-semibold border ${
            chatNotice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
          }`}
        >
          {chatNotice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100vh-210px)] lg:min-h-[520px]">
        {/* Conversations Sidebar */}
        <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-3 max-h-52 lg:max-h-none overflow-y-auto space-y-1.5 shadow-sm">
          {conversations.map((c) => {
            const isActivitiesChat = c.type === 'activities';
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveConvId(c.id)}
                className={`w-full p-3 rounded-2xl text-left flex items-center justify-between gap-3 transition-colors ${
                  activeConvId === c.id
                    ? 'bg-[#F3F0FF] dark:bg-violet-950/60'
                    : 'hover:bg-[#FAF9FE] dark:hover:bg-[#211D35]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {isActivitiesChat ? (
                    <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-violet-600 to-sky-500 flex items-center justify-center text-white shrink-0 shadow-xs">
                      <Sparkles className="w-4 h-4" />
                    </div>
                  ) : (
                    <Avatar src={c.peerAvatar} alias={c.displayTitle} size="sm" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold text-[#181528] dark:text-white truncate">
                        {c.displayTitle}
                      </p>
                      {isActivitiesChat && (
                        <span className="px-1.5 py-0.5 rounded-md bg-violet-100 dark:bg-violet-900/70 text-[10px] font-bold text-violet-700 dark:text-violet-200 shrink-0">
                          Oficial
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {c.lastMessage
                        ? `${c.lastMessage.senderAlias}: ${c.lastMessage.content}`
                        : isActivitiesChat
                          ? 'Actividades y fotos · Todos unidos'
                          : c.type === 'general'
                            ? 'Canal principal del equipo'
                            : 'Sin mensajes aún'}
                    </p>
                  </div>
                </div>
                {c.unreadCount > 0 && (
                  <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-violet-600 text-white text-[11px] font-mono-num font-bold flex items-center justify-center shrink-0">
                    {c.unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active Conversation Thread */}
        <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 flex flex-col overflow-hidden shadow-sm min-h-[460px] max-h-[72vh] lg:max-h-none">
          {/* Thread Header */}
          {activeConv && (
            <div className="px-5 py-3.5 border-b border-violet-100 dark:border-violet-900/50 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {activeConv.type === 'activities' ? (
                  <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-violet-600 to-sky-500 flex items-center justify-center text-white shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                ) : (
                  <Avatar src={activeConv.peerAvatar} alias={activeConv.displayTitle} size="sm" />
                )}
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#181528] dark:text-white truncate">
                    {activeConv.displayTitle}
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate">
                    {activeConv.type === 'activities'
                      ? 'Canal oficial de actividades · Todos unidos automáticamente'
                      : activeConv.type === 'general'
                        ? 'Chat general del equipo'
                        : 'Conversación privada'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {activeConv.peerUserId && (
                  <button
                    type="button"
                    onClick={() => onOpenMemberProfile(activeConv.peerUserId!)}
                    className="min-h-[36px] px-3 rounded-xl border border-violet-200 dark:border-violet-800 text-xs font-medium"
                  >
                    Ver perfil
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleMute}
                  title={activeConv.isMuted ? 'Activar notificaciones' : 'Silenciar'}
                  className="min-h-[36px] min-w-[36px] rounded-xl border border-violet-200 dark:border-violet-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
                >
                  {activeConv.isMuted ? <BellOff className="w-4 h-4 text-amber-500" /> : <BellRing className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {/* WhatsApp-style Sticky Pinned Messages Bar */}
          {currentPinned && (
            <div className="px-4 py-2 bg-[#F3F0FF] dark:bg-[#211D35] border-b border-violet-200/70 dark:border-violet-800/70 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  handleJumpToMessage(currentPinned.id);
                  if (pinnedMessages.length > 1) {
                    setPinnedCycleIdx((i) => (i + 1) % pinnedMessages.length);
                  }
                }}
                className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
              >
                <div className="w-7 h-7 rounded-xl bg-violet-600/15 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <Pin className="w-3.5 h-3.5" />
                </div>
                {currentPinned.imageDataUrl && (
                  <img
                    src={currentPinned.imageDataUrl}
                    alt="Miniatura fijada"
                    className="w-8 h-8 rounded-lg object-cover shrink-0 border border-violet-200 dark:border-violet-700"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-violet-800 dark:text-violet-200 flex items-center gap-1.5 truncate">
                    <span>
                      {currentPinned.activityTitle
                        ? `Actividad fijada: ${currentPinned.activityTitle}`
                        : `Mensaje fijado de ${currentPinned.senderAlias}`}
                    </span>
                    {pinnedMessages.length > 1 && (
                      <span className="font-mono-num text-[10px] opacity-75">
                        ({(pinnedCycleIdx % pinnedMessages.length) + 1}/{pinnedMessages.length})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    {currentPinned.content || 'Imagen fijada'}
                  </p>
                </div>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  disabled={pinningMsgId === currentPinned.id}
                  onClick={() => handleTogglePin(currentPinned, false)}
                  title="Desfijar mensaje"
                  className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-[#181528] border border-violet-200 dark:border-violet-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 shrink-0 inline-flex items-center gap-1"
                >
                  <PinOff className="w-3 h-3" />
                  <span className="hidden sm:inline">Desfijar</span>
                </button>
              )}
            </div>
          )}

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {messages.length === 0 && activeConv?.type === 'activities' && (
              <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#211D35] border border-violet-100 dark:border-violet-800/60 p-5 text-center space-y-1.5">
                <Sparkles className="w-6 h-6 text-violet-500 mx-auto" />
                <p className="text-sm font-bold text-[#181528] dark:text-white">
                  Bienvenido al chat de Actividades del Equipo
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-300">
                  Aquí administración publica retos con imagen o texto, puede fijar mensajes importantes y entregar ★ estrellas por las fotos que envíes.
                </p>
              </div>
            )}

            {messages.map((m) => {
              const isMine = m.senderId === currentUser.id;
              const repliedMsg = m.replyToId ? messages.find((x) => x.id === m.replyToId) : null;
              const isHighlighted = highlightedMsgId === m.id;
              return (
                <div
                  key={m.id}
                  ref={(el) => {
                    msgRefs.current[m.id] = el;
                  }}
                  className={`flex gap-2.5 transition-all rounded-2xl ${
                    isMine ? 'flex-row-reverse' : ''
                  } ${isHighlighted ? 'ring-2 ring-amber-400 bg-amber-50/50 dark:bg-amber-900/20 p-1' : ''}`}
                >
                  <button type="button" onClick={() => onOpenMemberProfile(m.senderId)} className="shrink-0 self-end">
                    <Avatar src={m.senderAvatar} alias={m.senderAlias} size="xs" />
                  </button>
                  <div className={`max-w-[82%] space-y-1 ${isMine ? 'items-end text-right' : ''}`}>
                    <div className={`flex items-center gap-2 text-[11px] text-slate-500 ${isMine ? 'justify-end' : ''}`}>
                      <span className="font-semibold">{m.senderAlias}</span>
                      <span>
                        {new Date(m.createdAt).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {m.isPinned && !m.isDeleted && (
                        <span className="inline-flex items-center gap-0.5 text-violet-600 dark:text-violet-300 font-semibold">
                          <Pin className="w-3 h-3" /> Fijado
                        </span>
                      )}
                      {m.isEdited && !m.isDeleted && <span>(editado)</span>}
                    </div>

                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-sm text-left ${
                        isMine
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#F3F0FF] dark:bg-[#211D35] text-[#181528] dark:text-white'
                      } ${m.isActivityPrompt && !m.isDeleted ? 'ring-2 ring-amber-400/80 shadow-sm' : ''}`}
                    >
                      {m.isActivityPrompt && !m.isDeleted && (
                        <div
                          className={`mb-2 pb-1.5 border-b flex items-center gap-1.5 text-xs font-extrabold ${
                            isMine ? 'border-white/20 text-amber-200' : 'border-violet-200 dark:border-violet-700 text-violet-700 dark:text-amber-300'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>{m.activityTitle ? `ACTIVIDAD · ${m.activityTitle}` : 'ACTIVIDAD DEL EQUIPO'}</span>
                        </div>
                      )}

                      {repliedMsg && (
                        <button
                          type="button"
                          onClick={() => handleJumpToMessage(repliedMsg.id)}
                          className="mb-1.5 w-full text-left rounded-xl bg-black/10 px-2.5 py-1 text-[11px] opacity-90 hover:opacity-100"
                        >
                          Respondiendo a {repliedMsg.senderAlias}:{' '}
                          {repliedMsg.content ? repliedMsg.content.slice(0, 50) : 'Imagen'}
                        </button>
                      )}

                      {m.imageDataUrl && !m.isDeleted && (
                        <button
                          type="button"
                          onClick={() => setZoomImage(m.imageDataUrl)}
                          className="block mb-2 rounded-xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-amber-300"
                          title="Toca para ampliar imagen"
                        >
                          <img
                            src={m.imageDataUrl}
                            alt="Imagen en chat"
                            referrerPolicy="no-referrer"
                            className="max-h-64 w-auto rounded-xl object-cover hover:opacity-95 transition-opacity"
                          />
                        </button>
                      )}

                      <p className={m.isDeleted ? 'italic opacity-70' : 'whitespace-pre-wrap break-words'}>
                        {m.content}
                      </p>

                      {/* Star Awarded Status or Admin Award Button on Image Messages */}
                      {!m.isDeleted && m.imageDataUrl && (
                        <div className="mt-2.5 pt-2 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                          {m.starAwarded ? (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold ${
                                isMine
                                  ? 'bg-amber-400/25 text-amber-100 border border-amber-300/40'
                                  : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 border border-amber-300/60 dark:border-amber-700'
                              }`}
                            >
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              ★ +1 Estrella otorgada
                            </span>
                          ) : isAdmin ? (
                            <button
                              type="button"
                              disabled={awardingMsgId === m.id}
                              onClick={() => handleAwardStar(m)}
                              className="min-h-[30px] px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#181528] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-60"
                            >
                              <Star className="w-3.5 h-3.5 fill-[#181528]" />
                              <span>{awardingMsgId === m.id ? 'Sumando...' : 'Dar ★ (+1)'}</span>
                            </button>
                          ) : null}
                        </div>
                      )}
                    </div>

                    {/* Reactions */}
                    {m.reactions && m.reactions.length > 0 && (
                      <div className={`flex flex-wrap gap-1 ${isMine ? 'justify-end' : ''}`}>
                        {Object.entries(
                          m.reactions.reduce<Record<string, number>>((acc, r) => {
                            acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                            return acc;
                          }, {})
                        ).map(([emoji, count]) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleReact(m.id, emoji)}
                            className="px-2 py-0.5 rounded-xl bg-white dark:bg-[#211D35] border border-violet-200 dark:border-violet-800 text-xs"
                          >
                            {emoji} <span className="font-mono-num">{count}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Message Actions */}
                    {!m.isDeleted && (
                      <div className={`flex items-center gap-2 text-[11px] text-slate-400 relative ${isMine ? 'justify-end' : ''}`}>
                        <button type="button" onClick={() => setShowEmojiForMsg(showEmojiForMsg === m.id ? null : m.id)} className="hover:text-violet-600" title="Reaccionar">
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setReplyTo(m)} className="hover:text-violet-600" title="Responder">
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            disabled={pinningMsgId === m.id}
                            onClick={() => handleTogglePin(m)}
                            title={m.isPinned ? 'Desfijar mensaje' : 'Fijar mensaje en el chat'}
                            className={m.isPinned ? 'text-violet-600 dark:text-violet-300' : 'hover:text-violet-600'}
                          >
                            {m.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMsg(m);
                              setText(m.content);
                            }}
                            className="hover:text-violet-600"
                            title="Editar"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(isMine || isAdmin) && (
                          <button type="button" onClick={() => handleDeleteMessage(m.id)} className="hover:text-rose-500" title="Eliminar">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!isMine && (
                          <>
                            <button type="button" onClick={() => handleBlockUser(m.senderId)} title="Bloquear usuario" className="hover:text-rose-500">
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => setReportTarget(m)} title="Reportar" className="hover:text-amber-500">
                              <ShieldAlert className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {showEmojiForMsg === m.id && (
                          <div className="absolute bottom-6 left-0 z-20 flex items-center gap-1 rounded-2xl bg-white dark:bg-[#181528] border border-violet-200 dark:border-violet-800 p-1.5 shadow-lg">
                            {QUICK_EMOJIS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => handleReact(m.id, em)}
                                className="w-7 h-7 rounded-lg hover:bg-violet-50 dark:hover:bg-violet-900/50 text-sm"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          {/* Composer */}
          <form onSubmit={handleSend} className="p-3 border-t border-violet-100 dark:border-violet-900/50 space-y-2 shrink-0">
            {/* Admin Manual Activity & Pin Bar */}
            {isAdmin && !editingMsg && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isActivityMode;
                      setIsActivityMode(next);
                      if (next && activeConv?.type === 'activities') {
                        setPinOnSend(true);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                      isActivityMode
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-[#FAF9FE] dark:bg-[#211D35] border-violet-200 dark:border-violet-800 text-violet-700 dark:text-violet-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Publicar como actividad</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FAF9FE] dark:bg-[#211D35] border border-violet-200 dark:border-violet-800 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pinOnSend}
                      onChange={(e) => setPinOnSend(e.target.checked)}
                      className="accent-violet-600"
                    />
                    <Pin className="w-3 h-3 text-violet-600" />
                    <span>Fijar al enviar</span>
                  </label>
                </div>

                {isActivityMode && (
                  <input
                    type="text"
                    value={activityTitle}
                    onChange={(e) => setActivityTitle(e.target.value)}
                    placeholder="Título corto de la actividad (ej. Reto foto del día)"
                    maxLength={90}
                    className="w-full min-h-[36px] rounded-xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                )}
              </div>
            )}

            {(replyTo || editingMsg || attachedImage) && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F3F0FF] dark:bg-[#211D35] px-3 py-1.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  {attachedImage && (
                    <img
                      src={attachedImage}
                      alt="Vista previa"
                      className="w-9 h-9 rounded-lg object-cover shrink-0 border border-violet-200 dark:border-violet-700"
                    />
                  )}
                  <span className="truncate">
                    {editingMsg
                      ? 'Editando mensaje'
                      : replyTo
                        ? `Respondiendo a ${replyTo.senderAlias}`
                        : 'Imagen lista para enviar'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    setAttachedImage(null);
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <label
                title="Enviar foto o imagen"
                className="cursor-pointer min-h-[42px] min-w-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 flex items-center justify-center text-violet-600 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-[#211D35]"
              >
                <ImageIcon className="w-4 h-4" />
                <input type="file" accept="image/*" onChange={handleAttachImage} className="hidden" />
              </label>

              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  isActivityMode
                    ? 'Describe la actividad o sube una imagen...'
                    : activeConv?.type === 'activities'
                      ? 'Envía tu imagen o mensaje de la actividad...'
                      : 'Escribe un mensaje al equipo...'
                }
                className="flex-1 min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-4 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />

              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Enviar</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* WhatsApp-style Fullscreen Image Lightbox */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setZoomImage(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            aria-label="Cerrar vista ampliada"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImage}
            alt="Vista ampliada"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* New Private Chat Modal */}
      {showNewChatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#181528] p-5 shadow-2xl border border-violet-100 dark:border-violet-900 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#181528] dark:text-white">Conversación privada</h3>
              <button type="button" onClick={() => setShowNewChatModal(false)} className="p-1.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {members.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No hay otros integrantes aprobados aún.</p>
              ) : (
                members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleStartPrivateChat(m.id, m.alias)}
                    className="w-full p-2.5 rounded-2xl hover:bg-[#F3F0FF] dark:hover:bg-[#211D35] flex items-center gap-3 text-left"
                  >
                    <Avatar src={m.avatarUrl} alias={m.alias} size="sm" />
                    <div>
                      <p className="text-sm font-bold text-[#181528] dark:text-white">{m.alias}</p>
                      <p className="text-xs text-slate-500">@{m.username}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report User Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#181528] p-5 shadow-2xl border border-violet-100 dark:border-violet-900 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#181528] dark:text-white">
                Reportar mensaje de {reportTarget.senderAlias}
              </h3>
              <button type="button" onClick={() => setReportTarget(null)} className="p-1.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full min-h-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] px-3 text-sm"
            >
              <option value="Contenido inapropiado">Contenido inapropiado</option>
              <option value="Falta de respeto">Falta de respeto</option>
              <option value="Spam o ruido">Spam o ruido</option>
            </select>
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Detalles adicionales para administración..."
              rows={3}
              className="w-full rounded-2xl border border-violet-200 dark:border-violet-800 bg-[#FAF9FE] dark:bg-[#120F20] p-3 text-sm"
            />
            <button type="submit" className="w-full min-h-[42px] rounded-2xl bg-amber-600 text-white text-sm font-semibold">
              Enviar reporte privado
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
