import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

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

export const defaultNotificationPrefs: NotificationPrefs = {
  new_activity: true,
  game_invite: true,
  pending_turn: true,
  new_message: true,
  results_published: true,
  new_achievement: true,
  star_earned: true,
  rank_change: true,
  upcoming_event: true,
};

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull().unique(),
  alias: text('alias').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  avatarUrl: text('avatar_url'),
  bio: text('bio').default(''),
  role: text('role').notNull().default('member'), // 'admin' | 'moderator' | 'member'
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'suspended' | 'archived'
  inviteCodeUsed: text('invite_code_used'),
  starsCount: integer('stars_count').notNull().default(0),
  level: integer('level').notNull().default(1),
  xp: integer('xp').notNull().default(0),
  notificationPrefs: jsonb('notification_prefs').$type<NotificationPrefs>().default(defaultNotificationPrefs),
  themePreference: text('theme_preference').notNull().default('light'),
  privacyShowActivity: boolean('privacy_show_activity').notNull().default(true),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
  archivedAt: timestamp('archived_at'),
  lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const invites = pgTable('invites', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  label: text('label').notNull().default('Invitación de equipo'),
  createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  maxUses: integer('max_uses').notNull().default(10),
  usesCount: integer('uses_count').notNull().default(0),
  autoApprove: boolean('auto_approve').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const activities = pgTable('activities', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(), // 'musica' | 'trivia' | 'convivencia' | 'creatividad' | 'misterios' | 'competencias' | 'duos' | 'grupales'
  mode: text('mode').notNull().default('individual'), // 'individual' | 'duo' | 'group'
  playType: text('play_type').notNull().default('async'), // 'realtime' | 'async' | 'both'
  gameKey: text('game_key'),
  rules: text('rules').default(''),
  status: text('status').notNull().default('published'), // 'draft' | 'scheduled' | 'published' | 'cancelled' | 'completed'
  isActivityOfDay: boolean('is_activity_of_day').notNull().default(false),
  isEvent: boolean('is_event').notNull().default(false),
  scheduledAt: timestamp('scheduled_at'),
  deadlineAt: timestamp('deadline_at'),
  resultsSummary: jsonb('results_summary').$type<Record<string, unknown>>(),
  resultsPublishedAt: timestamp('results_published_at'),
  createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gameRooms = pgTable('game_rooms', {
  id: serial('id').primaryKey(),
  roomCode: text('room_code').notNull().unique(),
  gameKey: text('game_key').notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(), // 'individual' | 'duo' | 'group'
  syncMode: text('sync_mode').notNull().default('realtime'), // 'realtime' | 'async'
  activityId: integer('activity_id').references(() => activities.id, { onDelete: 'set null' }),
  hostId: integer('host_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull().default('waiting'), // 'waiting' | 'in_progress' | 'completed' | 'abandoned'
  currentRound: integer('current_round').notNull().default(1),
  totalRounds: integer('total_rounds').notNull().default(5),
  currentTurnUserId: integer('current_turn_user_id').references(() => users.id, { onDelete: 'set null' }),
  deadlineAt: timestamp('deadline_at'),
  stateJson: jsonb('state_json').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

export const gameParticipants = pgTable(
  'game_participants',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .references(() => gameRooms.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('joined'), // 'invited' | 'joined' | 'completed' | 'abandoned'
    score: integer('score').notNull().default(0),
    isWinner: boolean('is_winner').notNull().default(false),
    progressJson: jsonb('progress_json').$type<Record<string, unknown>>().default({}),
    starAwarded: boolean('star_awarded').notNull().default(false),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [uniqueIndex('game_participants_room_user_idx').on(table.roomId, table.userId)]
);

export const gameTurns = pgTable('game_turns', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .references(() => gameRooms.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  roundNumber: integer('round_number').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  isCorrect: boolean('is_correct'),
  pointsEarned: integer('points_earned').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const starHistory = pgTable(
  'star_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    activityName: text('activity_name').notNull(),
    activityType: text('activity_type').notNull(), // 'individual_game' | 'duo_game' | 'group_game' | 'activity' | 'challenge' | 'admin_correction'
    referenceUid: text('reference_uid').notNull(),
    completionConfirmed: boolean('completion_confirmed').notNull().default(true),
    starsDelta: integer('stars_delta').notNull().default(1),
    isRevoked: boolean('is_revoked').notNull().default(false),
    awardedAt: timestamp('awarded_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('star_history_user_ref_idx').on(table.userId, table.referenceUid)]
);

export const starCorrections = pgTable('star_corrections', {
  id: serial('id').primaryKey(),
  targetUserId: integer('target_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  adminUserId: integer('admin_user_id')
    .references(() => users.id, { onDelete: 'set null' }),
  starHistoryId: integer('star_history_id').references(() => starHistory.id, { onDelete: 'set null' }),
  action: text('action').notNull(), // 'revoke_duplicate' | 'fix_missing_sync' | 'audit_adjustment'
  delta: integer('delta').notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const drawings = pgTable('drawings', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  mode: text('mode').notNull().default('free'), // 'free' | 'coloring' | 'collab' | 'battle' | 'timed'
  creatorId: integer('creator_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  roomId: integer('room_id').references(() => gameRooms.id, { onDelete: 'set null' }),
  imageDataUrl: text('image_data_url').notNull(),
  likesCount: integer('likes_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const drawingLikes = pgTable(
  'drawing_likes',
  {
    id: serial('id').primaryKey(),
    drawingId: integer('drawing_id')
      .references(() => drawings.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('drawing_likes_unique_idx').on(table.drawingId, table.userId)]
);

export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  type: text('type').notNull().default('general'), // 'general' | 'activities' | 'private' | 'duo' | 'room'
  title: text('title').notNull(),
  createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const conversationMembers = pgTable(
  'conversation_members',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    isMuted: boolean('is_muted').notNull().default(false),
    lastReadAt: timestamp('last_read_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('conversation_members_unique_idx').on(table.conversationId, table.userId)]
);

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  senderId: integer('sender_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  content: text('content').notNull(),
  imageDataUrl: text('image_data_url'),
  replyToId: integer('reply_to_id'),
  isActivityPrompt: boolean('is_activity_prompt').notNull().default(false),
  activityTitle: text('activity_title'),
  isPinned: boolean('is_pinned').notNull().default(false),
  pinnedAt: timestamp('pinned_at'),
  pinnedById: integer('pinned_by_id').references(() => users.id, { onDelete: 'set null' }),
  starAwarded: boolean('star_awarded').notNull().default(false),
  starAwardedById: integer('star_awarded_by_id').references(() => users.id, { onDelete: 'set null' }),
  starAwardedAt: timestamp('star_awarded_at'),
  isEdited: boolean('is_edited').notNull().default(false),
  isDeleted: boolean('is_deleted').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const messageReactions = pgTable(
  'message_reactions',
  {
    id: serial('id').primaryKey(),
    messageId: integer('message_id')
      .references(() => messages.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    emoji: text('emoji').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('message_reactions_unique_idx').on(table.messageId, table.userId, table.emoji)]
);

export const musicItems = pgTable('music_items', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  artist: text('artist').notNull(),
  album: text('album').default(''),
  moodTag: text('mood_tag').notNull().default('chill'),
  externalUrl: text('external_url').notNull(),
  provider: text('provider').notNull().default('Spotify'),
  itemType: text('item_type').notNull().default('member_rec'), // 'song_of_day' | 'artist_of_week' | 'album_rec' | 'member_rec' | 'vote_candidate'
  coverUrl: text('cover_url'),
  note: text('note').default(''),
  recommendedById: integer('recommended_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const playlists = pgTable('playlists', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').default(''),
  mood: text('mood').notNull().default('focus'),
  isCollaborative: boolean('is_collaborative').notNull().default(true),
  creatorId: integer('creator_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const playlistTracks = pgTable('playlist_tracks', {
  id: serial('id').primaryKey(),
  playlistId: integer('playlist_id')
    .references(() => playlists.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  artist: text('artist').notNull(),
  externalUrl: text('external_url').notNull(),
  addedById: integer('added_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const musicVotes = pgTable(
  'music_votes',
  {
    id: serial('id').primaryKey(),
    musicItemId: integer('music_item_id')
      .references(() => musicItems.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('music_votes_unique_idx').on(table.musicItemId, table.userId)]
);

export const musicFavorites = pgTable(
  'music_favorites',
  {
    id: serial('id').primaryKey(),
    musicItemId: integer('music_item_id')
      .references(() => musicItems.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('music_favorites_unique_idx').on(table.musicItemId, table.userId)]
);

export const badges = pgTable('badges', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  iconName: text('icon_name').notNull().default('Award'),
  category: text('category').notNull().default('general'),
  threshold: integer('threshold').notNull().default(1),
});

export const userBadges = pgTable(
  'user_badges',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    badgeId: integer('badge_id')
      .references(() => badges.id, { onDelete: 'cascade' })
      .notNull(),
    awardedAt: timestamp('awarded_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_badges_unique_idx').on(table.userId, table.badgeId)]
);

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  linkTarget: text('link_target'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userBlocks = pgTable(
  'user_blocks',
  {
    id: serial('id').primaryKey(),
    blockerId: integer('blocker_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    blockedId: integer('blocked_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_blocks_unique_idx').on(table.blockerId, table.blockedId)]
);

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  reportedUserId: integer('reported_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  messageId: integer('message_id').references(() => messages.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(),
  details: text('details').default(''),
  status: text('status').notNull().default('open'), // 'open' | 'reviewed' | 'resolved'
  adminNote: text('admin_note').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  starHistory: many(starHistory),
  userBadges: many(userBadges),
  drawings: many(drawings),
}));
