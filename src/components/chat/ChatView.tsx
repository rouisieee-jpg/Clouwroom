import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellOff,
  BellRing,
  Edit3,
  Image as ImageIcon,
  MessageSquarePlus,
  Reply,
  Send,
  ShieldAlert,
  Smile,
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
  onBack: () => void;
  onOpenMemberProfile: (userId: number) => void;
}

const QUICK_EMOJIS = ['💜', '✨', '🔥', '😂', '👏', '🎵'];

export const ChatView: React.FC<ChatViewProps> = ({
  currentUser,
  initialConversationId,
  onBack,
  onOpenMemberProfile,
}) => {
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
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async () => {
    try {
      const [convRes, memRes] = await Promise.all([
        apiFetch<{ conversations: ConversationItem[] }>('/api/chat/conversations'),
        apiFetch<{ members: any[] }>('/api/members'),
      ]);
      const list = convRes.conversations || [];
      setConversations(list);
      setMembers((memRes.members || []).filter((m) => m.id !== currentUser.id));
      if (!activeConvId && list.length > 0) {
        setActiveConvId(list[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadMessages = async (convId: number) => {
    try {
      const res = await apiFetch<{ messages: ChatMessage[] }>(`/api/chat/conversations/${convId}/messages`);
      setMessages(res.messages || []);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (!activeConvId) return;
    loadMessages(activeConvId);
    const channel = `chat:${activeConvId}`;
    realtimeClient.subscribe(channel);
    const unsub = realtimeClient.onMessage((msg) => {
      if (msg.channel !== channel) return;
      if (msg.event === 'chat:message') {
        setMessages((prev) =>
          prev.some((m) => m.id === msg.payload.id) ? prev : [...prev, msg.payload]
        );
        setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      } else if (msg.event === 'chat:edited' || msg.event === 'chat:deleted' || msg.event === 'chat:reaction') {
        loadMessages(activeConvId);
      }
    });
    return () => {
      realtimeClient.unsubscribe(channel);
      unsub();
    };
  }, [activeConvId]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const handleAttachImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file, 900);
    setAttachedImage(compressed);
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
      await loadMessages(activeConvId);
      return;
    }

    if (!text.trim() && !attachedImage) return;
    await apiFetch(`/api/chat/conversations/${activeConvId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        content: text.trim(),
        imageDataUrl: attachedImage,
        replyToId: replyTo?.id || null,
      }),
    });
    setText('');
    setAttachedImage(null);
    setReplyTo(null);
    await loadConversations();
  };

  const handleDeleteMessage = async (msgId: number) => {
    await apiFetch(`/api/chat/messages/${msgId}`, { method: 'DELETE' });
    if (activeConvId) await loadMessages(activeConvId);
  };

  const handleReact = async (msgId: number, emoji: string) => {
    setShowEmojiForMsg(null);
    await apiFetch(`/api/chat/messages/${msgId}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
    if (activeConvId) await loadMessages(activeConvId);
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
    if (activeConvId) await loadMessages(activeConvId);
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-210px)] min-h-[500px]">
        {/* Conversations Sidebar */}
        <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 p-3 overflow-y-auto space-y-1.5 shadow-sm">
          {conversations.map((c) => (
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
                <Avatar src={c.peerAvatar} alias={c.displayTitle} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#181528] dark:text-white truncate">
                    {c.displayTitle}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {c.lastMessage
                      ? `${c.lastMessage.senderAlias}: ${c.lastMessage.content}`
                      : c.type === 'general'
                        ? 'Canal principal del equipo'
                        : 'Sin mensajes aún'}
                  </p>
                </div>
              </div>
              {c.unreadCount > 0 && (
                <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-violet-600 text-white text-[11px] font-mono-num font-bold flex items-center justify-center">
                  {c.unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Active Conversation Thread */}
        <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#181528] border border-violet-100 dark:border-violet-900/60 flex flex-col overflow-hidden shadow-sm">
          {/* Thread Header */}
          {activeConv && (
            <div className="px-5 py-3.5 border-b border-violet-100 dark:border-violet-900/50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={activeConv.peerAvatar} alias={activeConv.displayTitle} size="sm" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#181528] dark:text-white truncate">
                    {activeConv.displayTitle}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {activeConv.type === 'general' ? 'Chat general del equipo' : 'Conversación privada'}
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

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {messages.map((m) => {
              const isMine = m.senderId === currentUser.id;
              const repliedMsg = m.replyToId ? messages.find((x) => x.id === m.replyToId) : null;
              return (
                <div key={m.id} className={`flex gap-2.5 ${isMine ? 'flex-row-reverse' : ''}`}>
                  <button type="button" onClick={() => onOpenMemberProfile(m.senderId)} className="shrink-0 self-end">
                    <Avatar src={m.senderAvatar} alias={m.senderAlias} size="xs" />
                  </button>
                  <div className={`max-w-[78%] space-y-1 ${isMine ? 'items-end text-right' : ''}`}>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold">{m.senderAlias}</span>
                      <span>
                        {new Date(m.createdAt).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {m.isEdited && !m.isDeleted && <span>(editado)</span>}
                    </div>

                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-sm text-left ${
                        isMine
                          ? 'bg-violet-600 text-white'
                          : 'bg-[#F3F0FF] dark:bg-[#211D35] text-[#181528] dark:text-white'
                      }`}
                    >
                      {repliedMsg && (
                        <div className="mb-1.5 rounded-xl bg-black/10 px-2.5 py-1 text-[11px] opacity-90">
                          Respondiendo a {repliedMsg.senderAlias}: {repliedMsg.content.slice(0, 50)}
                        </div>
                      )}
                      {m.imageDataUrl && (
                        <img
                          src={m.imageDataUrl}
                          alt="Imagen en chat"
                          referrerPolicy="no-referrer"
                          className="mb-2 max-h-56 rounded-xl object-cover"
                        />
                      )}
                      <p className={m.isDeleted ? 'italic opacity-70' : 'whitespace-pre-wrap break-words'}>
                        {m.content}
                      </p>
                    </div>

                    {/* Reactions */}
                    {m.reactions && m.reactions.length > 0 && (
                      <div className="flex flex-wrap gap-1">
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
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 relative">
                        <button type="button" onClick={() => setShowEmojiForMsg(showEmojiForMsg === m.id ? null : m.id)} className="hover:text-violet-600">
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setReplyTo(m)} className="hover:text-violet-600">
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {isMine ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsg(m);
                                setText(m.content);
                              }}
                              className="hover:text-violet-600"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => handleDeleteMessage(m.id)} className="hover:text-rose-500">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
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
          <form onSubmit={handleSend} className="p-3 border-t border-violet-100 dark:border-violet-900/50 space-y-2">
            {(replyTo || editingMsg || attachedImage) && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F3F0FF] dark:bg-[#211D35] px-3 py-1.5 text-xs">
                <span className="truncate">
                  {editingMsg
                    ? `Editando mensaje`
                    : replyTo
                      ? `Respondiendo a ${replyTo.senderAlias}`
                      : 'Imagen lista para enviar'}
                </span>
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
              <label className="cursor-pointer min-h-[42px] min-w-[42px] rounded-2xl border border-violet-200 dark:border-violet-800 flex items-center justify-center text-violet-600 dark:text-violet-300 hover:bg-violet-50">
                <ImageIcon className="w-4 h-4" />
                <input type="file" accept="image/*" onChange={handleAttachImage} className="hidden" />
              </label>

              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Escribe un mensaje al equipo..."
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
