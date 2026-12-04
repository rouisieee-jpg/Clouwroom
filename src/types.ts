export interface NotificationPrefs {
  new_activity: boolean;
  game_invite: boolean;
  pending_turn: boolean;
  new_message: boolean;
  results_published: boolean;
  new_achievement: boolean;
  star_earned: boolean;
  rank_change: boolean;
  upcoming_event: boolean;
}

export interface User {
  id: number;
  uid: string;
  username: string;
  alias: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  role: 'admin' | 'moderator' | 'member';
  status: 'pending' | 'approved' | 'suspended' | 'archived';
  hasPassword?: boolean;
  starsCount: number;
  level: number;
  xp: number;
  themePreference: 'light' | 'dark';
  privacyShowActivity: boolean;
  notificationPrefs: NotificationPrefs | null;
  joinedAt: string;
}

export interface Activity {
  id: number;
  title: string;
  description: string;
  category: string;
  mode: 'individual' | 'duo' | 'group';
  playType: 'realtime' | 'async' | 'both';
  gameKey: string | null;
  rules: string;
  status: string;
  isActivityOfDay: boolean;
  isEvent: boolean;
  scheduledAt: string | null;
  deadlineAt: string | null;
  resultsSummary: Record<string, unknown> | null;
  resultsPublishedAt: string | null;
  completedByMe?: boolean;
}

export interface RoomParticipant {
  userId: number;
  alias: string;
  username: string;
  avatarUrl: string | null;
  status: 'invited' | 'joined' | 'completed' | 'abandoned';
  score: number;
  isWinner: boolean;
  starAwarded: boolean;
  progressJson?: Record<string, unknown>;
}

export interface GameRoom {
  id: number;
  roomCode: string;
  gameKey: string;
  title: string;
  category: 'individual' | 'duo' | 'group';
  syncMode: 'realtime' | 'async';
  activityId: number | null;
  hostId: number;
  status: 'waiting' | 'in_progress' | 'completed' | 'abandoned';
  currentRound: number;
  totalRounds: number;
  currentTurnUserId: number | null;
  deadlineAt: string | null;
  stateJson: Record<string, unknown>;
  createdAt: string;
  completedAt: string | null;
  participants: RoomParticipant[];
  myStatus?: string | null;
  myProgress?: Record<string, unknown> | null;
}

export interface GameTurn {
  id: number;
  roomId: number;
  userId: number;
  alias: string;
  avatarUrl: string | null;
  roundNumber: number;
  payload: Record<string, unknown>;
  isCorrect: boolean | null;
  pointsEarned: number;
  createdAt: string;
}

export interface StarHistoryEntry {
  id: number;
  userId: number;
  activityName: string;
  activityType: string;
  referenceUid: string;
  completionConfirmed: boolean;
  starsDelta: number;
  isRevoked: boolean;
  awardedAt: string;
}

export interface DrawingItem {
  id: number;
  title: string;
  mode: string;
  creatorId: number;
  creatorAlias: string;
  creatorAvatar: string | null;
  imageDataUrl: string;
  likesCount: number;
  likedByMe: boolean;
  createdAt: string;
}

export interface MusicItem {
  id: number;
  title: string;
  artist: string;
  album: string;
  moodTag: string;
  externalUrl: string;
  provider: string;
  itemType: string;
  coverUrl: string | null;
  note: string;
  recommendedByAlias: string;
  votesCount: number;
  votedByMe: boolean;
  favoritedByMe: boolean;
  createdAt: string;
}

export interface PlaylistTrack {
  id: number;
  playlistId: number;
  title: string;
  artist: string;
  externalUrl: string;
  addedByAlias: string;
}

export interface PlaylistItem {
  id: number;
  title: string;
  description: string;
  mood: string;
  isCollaborative: boolean;
  tracks: PlaylistTrack[];
}

export interface ConversationItem {
  id: number;
  type: 'general' | 'activities' | 'private' | 'duo' | 'room';
  title: string;
  displayTitle: string;
  peerAvatar: string | null;
  peerUserId: number | null;
  isMuted: boolean;
  unreadCount: number;
  lastMessage: {
    content: string;
    createdAt: string;
    isDeleted: boolean;
    senderAlias: string;
  } | null;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  senderId: number;
  senderAlias: string;
  senderUsername: string;
  senderAvatar: string | null;
  content: string;
  imageDataUrl: string | null;
  replyToId: number | null;
  isEdited: boolean;
  isDeleted: boolean;
  isActivityPrompt?: boolean;
  activityTitle?: string | null;
  isPinned?: boolean;
  pinnedAt?: string | null;
  starAwarded?: boolean;
  starAwardedAt?: string | null;
  createdAt: string;
  reactions: { emoji: string; userId: number; alias?: string }[];
}

export interface RankingEntry {
  id: number;
  alias: string;
  username: string;
  avatarUrl: string | null;
  level: number;
  status: string;
  joinedAt: string;
  totalHistoricalStars: number;
  periodStars: number;
  activitiesCompleted: number;
  position: number;
}

export interface BadgeItem {
  id: number;
  key: string;
  name: string;
  description: string;
  iconName: string;
  category: string;
  threshold: number;
  unlocked?: boolean;
  awardedAt?: string | null;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  body: string;
  linkTarget: string | null;
  isRead: boolean;
  createdAt: string;
}

export type AppTab = 'home' | 'games' | 'music' | 'ranking' | 'profile';
export type SubView =
  | null
  | { type: 'game_room'; roomId: number }
  | { type: 'creative'; initialMode?: string }
  | { type: 'chat'; conversationId?: number; preferActivities?: boolean }
  | { type: 'member_profile'; userId: number }
  | { type: 'settings' }
  | { type: 'admin' };
