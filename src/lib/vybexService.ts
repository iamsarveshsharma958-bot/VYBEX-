import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AccountStatus,
  CommentItem,
  ConversationItem,
  DirectMessageItem,
  NotificationItem,
  NotificationType,
  PostItem,
  PostKind,
  MediaType,
  ReportItem,
  ReportStatus,
  StoryItem,
  StoryViewItem,
  UserPrivateSettings,
  UserProfile,
  UserRole,
} from '../types/vybex';
import {
  CONSTRAINTS,
  extractHashtags,
  extractMentions,
  getConversationId,
  getFollowId,
  normalizeUsername,
} from '../utils/socialLogic';

export const BOOTSTRAP_ADMIN_EMAIL = 'samarthsharma9827@gmail.com';

export function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

export function mapUserDoc(id: string, data: Record<string, unknown>): UserProfile {
  return {
    uid: String(data.uid ?? id),
    username: String(data.username ?? 'user'),
    fullName: String(data.fullName ?? 'VYBEX Creator'),
    bio: String(data.bio ?? ''),
    avatarUrl: String(data.avatarUrl ?? ''),
    isPrivate: Boolean(data.isPrivate ?? false),
    role: (data.role === 'admin' ? 'admin' : 'user') as UserRole,
    status: (data.status === 'suspended' ? 'suspended' : 'active') as AccountStatus,
    followersCount: Number(data.followersCount ?? 0),
    followingCount: Number(data.followingCount ?? 0),
    postsCount: Number(data.postsCount ?? 0),
    isOnline: Boolean(data.isOnline ?? false),
    lastSeenAt: toMillis(data.lastSeenAt),
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export function mapPostDoc(id: string, data: Record<string, unknown>): PostItem {
  return {
    id,
    authorId: String(data.authorId ?? ''),
    authorUsername: String(data.authorUsername ?? ''),
    authorFullName: String(data.authorFullName ?? ''),
    authorAvatarUrl: String(data.authorAvatarUrl ?? ''),
    kind: (data.kind === 'reel' ? 'reel' : 'post') as PostKind,
    mediaType: (data.mediaType === 'video' ? 'video' : 'image') as MediaType,
    mediaUrl: String(data.mediaUrl ?? ''),
    posterUrl: String(data.posterUrl ?? ''),
    caption: String(data.caption ?? ''),
    hashtags: Array.isArray(data.hashtags) ? data.hashtags.map(String) : [],
    mentions: Array.isArray(data.mentions) ? data.mentions.map(String) : [],
    likesCount: Number(data.likesCount ?? 0),
    commentsCount: Number(data.commentsCount ?? 0),
    sharesCount: Number(data.sharesCount ?? 0),
    status: data.status === 'removed' ? 'removed' : 'active',
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export function mapStoryDoc(id: string, data: Record<string, unknown>): StoryItem {
  return {
    id,
    authorId: String(data.authorId ?? ''),
    authorUsername: String(data.authorUsername ?? ''),
    authorAvatarUrl: String(data.authorAvatarUrl ?? ''),
    mediaType: (data.mediaType === 'video' ? 'video' : 'image') as MediaType,
    mediaUrl: String(data.mediaUrl ?? ''),
    caption: String(data.caption ?? ''),
    viewsCount: Number(data.viewsCount ?? 0),
    createdAt: toMillis(data.createdAt),
    expiresAt: toMillis(data.expiresAt),
  };
}

export async function checkUsernameAvailable(rawUsername: string): Promise<boolean> {
  const username = normalizeUsername(rawUsername);
  const path = `usernames/${username}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfileAndSettings(
  authUser: User,
  input: {
    username: string;
    fullName: string;
    bio: string;
    avatarUrl: string;
  }
): Promise<UserProfile> {
  const uid = authUser.uid;
  const cleanUsername = normalizeUsername(input.username);
  const cleanFullName = input.fullName.trim().slice(0, CONSTRAINTS.FULLNAME_MAX);
  const cleanBio = input.bio.trim().slice(0, CONSTRAINTS.BIO_MAX);
  const cleanAvatar = input.avatarUrl.trim().slice(0, 1500);

  const usernameRef = doc(db, 'usernames', cleanUsername);
  const existingClaim = await getDoc(usernameRef);
  if (existingClaim.exists() && existingClaim.data()?.uid !== uid) {
    throw new Error(`Username @${cleanUsername} is already taken.`);
  }

  const isBootstrapAdmin =
    authUser.email === BOOTSTRAP_ADMIN_EMAIL && authUser.emailVerified === true;

  const batch = writeBatch(db);
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'settings');

  batch.set(usernameRef, {
    uid,
    username: cleanUsername,
    createdAt: serverTimestamp(),
  });

  batch.set(userRef, {
    uid,
    username: cleanUsername,
    fullName: cleanFullName || cleanUsername,
    bio: cleanBio,
    avatarUrl: cleanAvatar,
    isPrivate: false,
    role: isBootstrapAdmin ? 'admin' : 'user',
    status: 'active',
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    isOnline: true,
    lastSeenAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(privateRef, {
    email: (authUser.email ?? '').slice(0, 120),
    allowMessagesFrom: 'everyone',
    showActivityStatus: true,
    blockedUserIds: [],
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  const snap = await getDoc(userRef);
  return mapUserDoc(uid, snap.data() as Record<string, unknown>);
}

export async function updateUserProfile(
  uid: string,
  currentProfile: UserProfile,
  updates: {
    username: string;
    fullName: string;
    bio: string;
    avatarUrl: string;
    isPrivate: boolean;
  }
): Promise<void> {
  const newUsername = normalizeUsername(updates.username);
  const oldUsername = currentProfile.username;
  const batch = writeBatch(db);

  if (newUsername !== oldUsername) {
    const newClaimRef = doc(db, 'usernames', newUsername);
    const snap = await getDoc(newClaimRef);
    if (snap.exists() && snap.data()?.uid !== uid) {
      throw new Error(`Username @${newUsername} is already taken.`);
    }
    batch.delete(doc(db, 'usernames', oldUsername));
    batch.set(newClaimRef, {
      uid,
      username: newUsername,
      createdAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'users', uid), {
    username: newUsername,
    fullName: updates.fullName.trim().slice(0, CONSTRAINTS.FULLNAME_MAX),
    bio: updates.bio.trim().slice(0, CONSTRAINTS.BIO_MAX),
    avatarUrl: updates.avatarUrl.trim().slice(0, 1500),
    isPrivate: updates.isPrivate,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserPresence(uid: string, isOnline: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical presence update; ignore if signed out mid-flight
  }
}

export async function fetchPrivateSettings(uid: string): Promise<UserPrivateSettings | null> {
  const path = `users/${uid}/private/settings`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'settings'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      email: String(d.email ?? ''),
      allowMessagesFrom: d.allowMessagesFrom === 'following' ? 'following' : 'everyone',
      showActivityStatus: Boolean(d.showActivityStatus ?? true),
      blockedUserIds: Array.isArray(d.blockedUserIds) ? d.blockedUserIds.map(String) : [],
      updatedAt: toMillis(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updatePrivateSettings(
  uid: string,
  settings: Omit<UserPrivateSettings, 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/private/settings`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'settings'), {
      email: settings.email.slice(0, 120),
      allowMessagesFrom: settings.allowMessagesFrom,
      showActivityStatus: settings.showActivityStatus,
      blockedUserIds: settings.blockedUserIds.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createNotification(input: {
  recipientId: string;
  actor: UserProfile;
  type: NotificationType;
  entityId: string;
  previewText: string;
}): Promise<void> {
  if (input.recipientId === input.actor.uid) return;
  const notifRef = doc(collection(db, 'notifications'));
  try {
    await setDoc(notifRef, {
      recipientId: input.recipientId,
      actorId: input.actor.uid,
      actorUsername: input.actor.username,
      actorAvatarUrl: input.actor.avatarUrl.slice(0, 1500),
      type: input.type,
      entityId: input.entityId.slice(0, 260),
      previewText: input.previewText.slice(0, 200),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifRef.id}`);
  }
}

export async function toggleFollow(
  follower: UserProfile,
  targetUserId: string,
  currentlyFollowing: boolean
): Promise<void> {
  if (follower.uid === targetUserId) return;
  const followId = getFollowId(follower.uid, targetUserId);
  const followRef = doc(db, 'follows', followId);
  const followerRef = doc(db, 'users', follower.uid);
  const targetRef = doc(db, 'users', targetUserId);

  const batch = writeBatch(db);
  if (currentlyFollowing) {
    batch.delete(followRef);
    batch.update(followerRef, { followingCount: increment(-1), updatedAt: serverTimestamp() });
    batch.update(targetRef, { followersCount: increment(-1), updatedAt: serverTimestamp() });
  } else {
    batch.set(followRef, {
      followerId: follower.uid,
      followingId: targetUserId,
      createdAt: serverTimestamp(),
    });
    batch.update(followerRef, { followingCount: increment(1), updatedAt: serverTimestamp() });
    batch.update(targetRef, { followersCount: increment(1), updatedAt: serverTimestamp() });
  }

  try {
    await batch.commit();
    if (!currentlyFollowing) {
      await createNotification({
        recipientId: targetUserId,
        actor: follower,
        type: 'follow',
        entityId: follower.uid,
        previewText: `@${follower.username} started following you`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function createPost(
  author: UserProfile,
  input: {
    kind: PostKind;
    mediaType: MediaType;
    mediaUrl: string;
    posterUrl?: string;
    caption: string;
  },
  allUsers: UserProfile[] = []
): Promise<string> {
  const cleanCaption = input.caption.trim().slice(0, CONSTRAINTS.CAPTION_MAX);
  const hashtags = extractHashtags(cleanCaption);
  const mentions = extractMentions(cleanCaption);
  const postRef = doc(collection(db, 'posts'));
  const batch = writeBatch(db);

  batch.set(postRef, {
    authorId: author.uid,
    authorUsername: author.username,
    authorFullName: author.fullName,
    authorAvatarUrl: author.avatarUrl.slice(0, 1500),
    kind: input.kind,
    mediaType: input.mediaType,
    mediaUrl: input.mediaUrl.trim().slice(0, 1500),
    posterUrl: (input.posterUrl ?? '').trim().slice(0, 1500),
    caption: cleanCaption,
    hashtags,
    mentions,
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', author.uid), {
    postsCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    // Notify mentioned users
    for (const mentionedUsername of mentions) {
      const target = allUsers.find((u) => u.username === mentionedUsername);
      if (target && target.uid !== author.uid) {
        await createNotification({
          recipientId: target.uid,
          actor: author,
          type: 'mention',
          entityId: postRef.id,
          previewText: `@${author.username} mentioned you in a ${input.kind}`,
        });
      }
    }
    return postRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${postRef.id}`);
  }
}

export async function deleteOwnPost(postId: string, authorId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'posts', postId));
  batch.update(doc(db, 'users', authorId), {
    postsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function togglePostLike(
  post: PostItem,
  actor: UserProfile,
  currentlyLiked: boolean
): Promise<void> {
  const likeRef = doc(db, 'posts', post.id, 'likes', actor.uid);
  const postRef = doc(db, 'posts', post.id);
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(postRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
  } else {
    batch.set(likeRef, {
      userId: actor.uid,
      postId: post.id,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
  }

  try {
    await batch.commit();
    if (!currentlyLiked && post.authorId !== actor.uid) {
      await createNotification({
        recipientId: post.authorId,
        actor,
        type: 'like',
        entityId: post.id,
        previewText: `@${actor.username} liked your ${post.kind}`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/likes/${actor.uid}`);
  }
}

export async function toggleBookmark(
  uid: string,
  postId: string,
  currentlySaved: boolean
): Promise<void> {
  const bookmarkRef = doc(db, 'users', uid, 'bookmarks', postId);
  try {
    if (currentlySaved) {
      await deleteDoc(bookmarkRef);
    } else {
      await setDoc(bookmarkRef, {
        userId: uid,
        postId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/bookmarks/${postId}`);
  }
}

export async function fetchPostComments(postId: string): Promise<CommentItem[]> {
  const path = `posts/${postId}/comments`;
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      where('postId', '==', postId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          postId: String(data.postId),
          authorId: String(data.authorId),
          authorUsername: String(data.authorUsername),
          authorAvatarUrl: String(data.authorAvatarUrl ?? ''),
          text: String(data.text),
          createdAt: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addPostComment(
  post: PostItem,
  author: UserProfile,
  text: string
): Promise<CommentItem> {
  const cleanText = text.trim().slice(0, CONSTRAINTS.COMMENT_MAX);
  const commentRef = doc(collection(db, 'posts', post.id, 'comments'));
  const postRef = doc(db, 'posts', post.id);
  const batch = writeBatch(db);

  batch.set(commentRef, {
    postId: post.id,
    authorId: author.uid,
    authorUsername: author.username,
    authorAvatarUrl: author.avatarUrl.slice(0, 1500),
    text: cleanText,
    createdAt: serverTimestamp(),
  });
  batch.update(postRef, {
    commentsCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    if (post.authorId !== author.uid) {
      await createNotification({
        recipientId: post.authorId,
        actor: author,
        type: 'comment',
        entityId: post.id,
        previewText: `@${author.username} commented: "${cleanText.slice(0, 60)}"`,
      });
    }
    return {
      id: commentRef.id,
      postId: post.id,
      authorId: author.uid,
      authorUsername: author.username,
      authorAvatarUrl: author.avatarUrl,
      text: cleanText,
      createdAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${post.id}/comments/${commentRef.id}`);
  }
}

export async function incrementPostShare(postId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function createStory(
  author: UserProfile,
  input: { mediaType: MediaType; mediaUrl: string; caption: string }
): Promise<string> {
  const storyRef = doc(collection(db, 'stories'));
  const expiresAtDate = new Date(Date.now() + CONSTRAINTS.STORY_TTL_MS);

  try {
    await setDoc(storyRef, {
      authorId: author.uid,
      authorUsername: author.username,
      authorAvatarUrl: author.avatarUrl.slice(0, 1500),
      mediaType: input.mediaType,
      mediaUrl: input.mediaUrl.trim().slice(0, 1500),
      caption: input.caption.trim().slice(0, CONSTRAINTS.STORY_CAPTION_MAX),
      viewsCount: 0,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromDate(expiresAtDate),
    });
    return storyRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stories/${storyRef.id}`);
  }
}

export async function recordStoryView(story: StoryItem, viewer: UserProfile): Promise<void> {
  if (story.authorId === viewer.uid) return;
  const viewRef = doc(db, 'stories', story.id, 'views', viewer.uid);
  try {
    const existing = await getDoc(viewRef);
    if (existing.exists()) return;
    const batch = writeBatch(db);
    batch.set(viewRef, {
      storyId: story.id,
      viewerId: viewer.uid,
      viewerUsername: viewer.username,
      viewerAvatarUrl: viewer.avatarUrl.slice(0, 1500),
      viewedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'stories', story.id), {
      viewsCount: increment(1),
    });
    await batch.commit();
  } catch {
    // Do not interrupt story viewing playback on view write contention
  }
}

export async function fetchStoryViewers(storyId: string): Promise<StoryViewItem[]> {
  const path = `stories/${storyId}/views`;
  try {
    const q = query(
      collection(db, 'stories', storyId, 'views'),
      where('storyId', '==', storyId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          storyId: String(data.storyId),
          viewerId: String(data.viewerId),
          viewerUsername: String(data.viewerUsername),
          viewerAvatarUrl: String(data.viewerAvatarUrl ?? ''),
          viewedAt: toMillis(data.viewedAt),
        };
      })
      .sort((a, b) => b.viewedAt - a.viewedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ensureConversation(uidA: string, uidB: string): Promise<string> {
  const convId = getConversationId(uidA, uidB);
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      const participants = uidA < uidB ? [uidA, uidB] : [uidB, uidA];
      await setDoc(convRef, {
        participantIds: participants,
        lastMessageText: '',
        lastMessageSenderId: '',
        unreadBy: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function sendDirectMessage(
  conversationId: string,
  sender: UserProfile,
  recipientId: string,
  input: { text: string; mediaType: 'none' | 'image' | 'video'; mediaUrl: string }
): Promise<void> {
  const cleanText = input.text.trim().slice(0, CONSTRAINTS.MESSAGE_MAX);
  const msgRef = doc(collection(db, 'conversations', conversationId, 'messages'));
  const convRef = doc(db, 'conversations', conversationId);
  const preview =
    cleanText || (input.mediaType === 'video' ? 'Sent a video' : 'Sent a photo');

  const batch = writeBatch(db);
  batch.set(msgRef, {
    conversationId,
    senderId: sender.uid,
    text: cleanText,
    mediaType: input.mediaType,
    mediaUrl: input.mediaUrl.trim().slice(0, 1500),
    readBy: [sender.uid],
    createdAt: serverTimestamp(),
  });
  batch.update(convRef, {
    lastMessageText: preview.slice(0, 500),
    lastMessageSenderId: sender.uid,
    unreadBy: [recipientId],
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await createNotification({
      recipientId,
      actor: sender,
      type: 'message',
      entityId: conversationId,
      previewText: `@${sender.username}: ${preview.slice(0, 80)}`,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `conversations/${conversationId}/messages/${msgRef.id}`
    );
  }
}

export async function markConversationRead(
  conversation: ConversationItem,
  uid: string,
  messages: DirectMessageItem[]
): Promise<void> {
  const batch = writeBatch(db);
  let hasChanges = false;

  if (conversation.unreadBy.includes(uid)) {
    batch.update(doc(db, 'conversations', conversation.id), {
      lastMessageText: conversation.lastMessageText,
      lastMessageSenderId: conversation.lastMessageSenderId,
      unreadBy: conversation.unreadBy.filter((id) => id !== uid),
      updatedAt: serverTimestamp(),
    });
    hasChanges = true;
  }

  for (const m of messages) {
    if (m.senderId !== uid && !m.readBy.includes(uid)) {
      batch.update(doc(db, 'conversations', conversation.id, 'messages', m.id), {
        readBy: [...m.readBy, uid].slice(0, 2),
      });
      hasChanges = true;
    }
  }

  if (!hasChanges) return;
  try {
    await batch.commit();
  } catch {
    // Ignore benign read-receipt race conditions
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(notifications: NotificationItem[]): Promise<void> {
  const unread = notifications.filter((n) => !n.isRead);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  for (const n of unread.slice(0, 50)) {
    batch.update(doc(db, 'notifications', n.id), { isRead: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function submitModerationReport(input: {
  reporterId: string;
  targetType: 'post' | 'user';
  targetId: string;
  targetOwnerId: string;
  reason: string;
}): Promise<void> {
  const reportRef = doc(collection(db, 'reports'));
  try {
    await setDoc(reportRef, {
      reporterId: input.reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      targetOwnerId: input.targetOwnerId,
      reason: input.reason.trim().slice(0, CONSTRAINTS.REPORT_REASON_MAX),
      status: 'open',
      resolvedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportRef.id}`);
  }
}

export async function adminUpdateUserStatus(
  targetUid: string,
  status: AccountStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminRemovePost(postId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      status: 'removed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function adminResolveReport(
  report: ReportItem,
  adminUid: string,
  decision: Exclude<ReportStatus, 'open'>,
  alsoRemoveContent = false
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'reports', report.id), {
    status: decision,
    resolvedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
  if (alsoRemoveContent && report.targetType === 'post') {
    batch.update(doc(db, 'posts', report.targetId), {
      status: 'removed',
      updatedAt: serverTimestamp(),
    });
  }
  if (alsoRemoveContent && report.targetType === 'user') {
    batch.update(doc(db, 'users', report.targetId), {
      status: 'suspended',
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${report.id}`);
  }
}

export async function seedStarterShowcase(author: UserProfile): Promise<boolean> {
  const sentinelRef = doc(db, 'meta', 'seeded');
  const existing = await getDoc(sentinelRef);
  if (existing.exists()) return false;

  const batch = writeBatch(db);
  batch.set(sentinelRef, {
    seededBy: author.uid,
    createdAt: serverTimestamp(),
  });

  const starterPosts: Array<{
    kind: PostKind;
    mediaType: MediaType;
    mediaUrl: string;
    caption: string;
  }> = [
    {
      kind: 'post',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/vybex_post_architecture_1796826927934.jpg',
      caption: 'Late afternoon shadows cutting across concrete and travertine. #architecture #minimalism #design',
    },
    {
      kind: 'post',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/vybex_post_studio_1796826928925.jpg',
      caption: 'Quiet morning at the ceramics bench before firing the stoneware batch. #ceramics #studio #craft',
    },
    {
      kind: 'post',
      mediaType: 'image',
      mediaUrl: '/src/assets/images/vybex_post_landscape_1796826927819.jpg',
      caption: 'Blue hour settling over the Dolomites valley refuge. #mountains #travel #photography',
    },
  ];

  for (const item of starterPosts) {
    const pRef = doc(collection(db, 'posts'));
    batch.set(pRef, {
      authorId: author.uid,
      authorUsername: author.username,
      authorFullName: author.fullName,
      authorAvatarUrl: author.avatarUrl.slice(0, 1500),
      kind: item.kind,
      mediaType: item.mediaType,
      mediaUrl: item.mediaUrl,
      posterUrl: '',
      caption: item.caption,
      hashtags: extractHashtags(item.caption),
      mentions: [],
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sRef = doc(collection(db, 'stories'));
  batch.set(sRef, {
    authorId: author.uid,
    authorUsername: author.username,
    authorAvatarUrl: author.avatarUrl.slice(0, 1500),
    mediaType: 'image',
    mediaUrl: '/src/assets/images/vybex_auth_showcase_1796826926652.jpg',
    caption: 'Twilight stroll in Tokyo',
    viewsCount: 0,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromDate(new Date(Date.now() + CONSTRAINTS.STORY_TTL_MS)),
  });

  batch.update(doc(db, 'users', author.uid), {
    postsCount: increment(starterPosts.length),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/seeded');
  }
}
