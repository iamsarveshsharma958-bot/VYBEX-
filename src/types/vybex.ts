export type UserRole = 'user' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type PostKind = 'post' | 'reel';
export type MediaType = 'image' | 'video';
export type NotificationType = 'follow' | 'like' | 'comment' | 'mention' | 'message';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface UserProfile {
  uid: string;
  username: string;
  fullName: string;
  bio: string;
  avatarUrl: string;
  isPrivate: boolean;
  role: UserRole;
  status: AccountStatus;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isOnline: boolean;
  lastSeenAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface UserPrivateSettings {
  email: string;
  allowMessagesFrom: 'everyone' | 'following';
  showActivityStatus: boolean;
  blockedUserIds: string[];
  updatedAt: number;
}

export interface PostItem {
  id: string;
  authorId: string;
  authorUsername: string;
  authorFullName: string;
  authorAvatarUrl: string;
  kind: PostKind;
  mediaType: MediaType;
  mediaUrl: string;
  posterUrl: string;
  caption: string;
  hashtags: string[];
  mentions: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  status: 'active' | 'removed';
  createdAt: number;
  updatedAt: number;
}

export interface CommentItem {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorAvatarUrl: string;
  text: string;
  createdAt: number;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorUsername: string;
  authorAvatarUrl: string;
  mediaType: MediaType;
  mediaUrl: string;
  caption: string;
  viewsCount: number;
  createdAt: number;
  expiresAt: number;
}

export interface StoryGroup {
  authorId: string;
  authorUsername: string;
  authorAvatarUrl: string;
  stories: StoryItem[];
  latestAt: number;
}

export interface StoryViewItem {
  storyId: string;
  viewerId: string;
  viewerUsername: string;
  viewerAvatarUrl: string;
  viewedAt: number;
}

export interface ConversationItem {
  id: string;
  participantIds: string[];
  lastMessageText: string;
  lastMessageSenderId: string;
  unreadBy: string[];
  createdAt: number;
  updatedAt: number;
}

export interface DirectMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  mediaType: 'none' | 'image' | 'video';
  mediaUrl: string;
  readBy: string[];
  createdAt: number;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorUsername: string;
  actorAvatarUrl: string;
  type: NotificationType;
  entityId: string;
  previewText: string;
  isRead: boolean;
  createdAt: number;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: 'post' | 'user';
  targetId: string;
  targetOwnerId: string;
  reason: string;
  status: ReportStatus;
  resolvedBy: string;
  createdAt: number;
  updatedAt: number;
}

export type AppTab =
  | 'home'
  | 'explore'
  | 'create'
  | 'reels'
  | 'profile'
  | 'messages'
  | 'notifications'
  | 'settings'
  | 'admin';
