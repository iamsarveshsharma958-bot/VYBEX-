import type { PostItem, ReportItem, StoryGroup, StoryItem, UserProfile } from '../types/vybex';

// Synced verbatim with firebase-blueprint.json & firestore.rules
export const CONSTRAINTS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  USERNAME_PATTERN: /^[a-z0-9_.]+$/,
  USERNAME_MIN: 3,
  USERNAME_MAX: 24,
  FULLNAME_MAX: 60,
  BIO_MAX: 160,
  CAPTION_MAX: 2200,
  COMMENT_MAX: 500,
  STORY_CAPTION_MAX: 200,
  MESSAGE_MAX: 2000,
  REPORT_REASON_MIN: 3,
  REPORT_REASON_MAX: 300,
  HASHTAGS_MAX: 15,
  MENTIONS_MAX: 15,
  AVATAR_MAX_BYTES: 10 * 1024 * 1024,
  IMAGE_MAX_BYTES: 15 * 1024 * 1024,
  VIDEO_MAX_BYTES: 50 * 1024 * 1024,
  STORY_TTL_MS: 24 * 60 * 60 * 1000,
} as const;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '');
}

export function validateUsername(raw: string): string | null {
  const clean = normalizeUsername(raw);
  if (clean.length < CONSTRAINTS.USERNAME_MIN) {
    return `Username must be at least ${CONSTRAINTS.USERNAME_MIN} characters.`;
  }
  if (clean.length > CONSTRAINTS.USERNAME_MAX) {
    return `Username must be ${CONSTRAINTS.USERNAME_MAX} characters or fewer.`;
  }
  if (!CONSTRAINTS.USERNAME_PATTERN.test(clean)) {
    return 'Username may only contain lowercase letters, numbers, underscores, and periods.';
  }
  return null;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email address is required.';
  if (trimmed.length > 120) return 'Email address is too long.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) return 'Password must be at least 6 characters.';
  if (password.length > 128) return 'Password is too long.';
  return null;
}

export function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Full name is required.';
  if (trimmed.length > CONSTRAINTS.FULLNAME_MAX) {
    return `Full name must be ${CONSTRAINTS.FULLNAME_MAX} characters or fewer.`;
  }
  return null;
}

export function validateBio(bio: string): string | null {
  if (bio.trim().length > CONSTRAINTS.BIO_MAX) {
    return `Bio must be ${CONSTRAINTS.BIO_MAX} characters or fewer.`;
  }
  return null;
}

export function validateCaption(caption: string, isStory = false): string | null {
  const max = isStory ? CONSTRAINTS.STORY_CAPTION_MAX : CONSTRAINTS.CAPTION_MAX;
  if (caption.trim().length > max) {
    return `Caption must be ${max} characters or fewer.`;
  }
  return null;
}

export function validateComment(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return 'Comment cannot be empty.';
  if (trimmed.length > CONSTRAINTS.COMMENT_MAX) {
    return `Comment must be ${CONSTRAINTS.COMMENT_MAX} characters or fewer.`;
  }
  return null;
}

export function validateMediaFile(
  file: { type: string; size: number },
  allowed: 'image' | 'both'
): string | null {
  const isImage = file.type.startsWith('image/');
  const isVideo = file.type.startsWith('video/');
  if (allowed === 'image' && !isImage) {
    return 'Please select an image file (JPG, PNG, or WebP).';
  }
  if (allowed === 'both' && !isImage && !isVideo) {
    return 'Please select an image or video file.';
  }
  if (isImage && file.size > CONSTRAINTS.IMAGE_MAX_BYTES) {
    return 'Image file must be 15 MB or smaller.';
  }
  if (isVideo && file.size > CONSTRAINTS.VIDEO_MAX_BYTES) {
    return 'Video file must be 50 MB or smaller.';
  }
  return null;
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([a-zA-Z0-9_]{1,32})/g) ?? [];
  const unique = new Set<string>();
  for (const tag of matches) {
    unique.add(tag.slice(1).toLowerCase());
    if (unique.size >= CONSTRAINTS.HASHTAGS_MAX) break;
  }
  return Array.from(unique);
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9_.]{3,24})/g) ?? [];
  const unique = new Set<string>();
  for (const m of matches) {
    unique.add(m.slice(1).toLowerCase());
    if (unique.size >= CONSTRAINTS.MENTIONS_MAX) break;
  }
  return Array.from(unique);
}

export function getConversationId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

export function getFollowId(followerId: string, followingId: string): string {
  return `${followerId}_${followingId}`;
}

export function isStoryActive(expiresAtMs: number, nowMs = Date.now()): boolean {
  return expiresAtMs > nowMs;
}

export function groupActiveStoriesByAuthor(
  stories: StoryItem[],
  blockedIds: string[] = [],
  nowMs = Date.now()
): StoryGroup[] {
  const blocked = new Set(blockedIds);
  const byAuthor = new Map<string, StoryGroup>();

  for (const story of stories) {
    if (!isStoryActive(story.expiresAt, nowMs)) continue;
    if (blocked.has(story.authorId)) continue;
    const existing = byAuthor.get(story.authorId);
    if (!existing) {
      byAuthor.set(story.authorId, {
        authorId: story.authorId,
        authorUsername: story.authorUsername,
        authorAvatarUrl: story.authorAvatarUrl,
        stories: [story],
        latestAt: story.createdAt,
      });
    } else {
      existing.stories.push(story);
      if (story.createdAt > existing.latestAt) {
        existing.latestAt = story.createdAt;
      }
    }
  }

  for (const group of byAuthor.values()) {
    group.stories.sort((a, b) => a.createdAt - b.createdAt);
  }

  return Array.from(byAuthor.values()).sort((a, b) => b.latestAt - a.latestAt);
}

export function filterFeedPosts(
  posts: PostItem[],
  followingIds: string[],
  blockedIds: string[],
  currentUserId: string,
  mode: 'following' | 'discover'
): PostItem[] {
  const followingSet = new Set(followingIds);
  const blockedSet = new Set(blockedIds);

  return posts
    .filter((p) => {
      if (p.status !== 'active') return false;
      if (blockedSet.has(p.authorId)) return false;
      if (mode === 'following') {
        return p.authorId === currentUserId || followingSet.has(p.authorId);
      }
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function computeExploreSearch(
  posts: PostItem[],
  users: UserProfile[],
  queryText: string,
  blockedIds: string[] = []
): {
  matchedUsers: UserProfile[];
  matchedPosts: PostItem[];
  trendingHashtags: { tag: string; count: number }[];
} {
  const blocked = new Set(blockedIds);
  const activePosts = posts.filter((p) => p.status === 'active' && !blocked.has(p.authorId));
  const activeUsers = users.filter((u) => u.status === 'active' && !blocked.has(u.uid));

  const tagCounts = new Map<string, number>();
  for (const p of activePosts) {
    for (const tag of p.hashtags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const trendingHashtags = Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const q = queryText.trim().toLowerCase();
  if (!q) {
    return {
      matchedUsers: activeUsers.slice(0, 12),
      matchedPosts: [...activePosts].sort(
        (a, b) => b.likesCount + b.commentsCount * 2 - (a.likesCount + a.commentsCount * 2)
      ),
      trendingHashtags,
    };
  }

  const cleanTag = q.startsWith('#') ? q.slice(1) : q;
  const cleanUser = q.startsWith('@') ? q.slice(1) : q;

  const matchedUsers = activeUsers.filter(
    (u) =>
      u.username.toLowerCase().includes(cleanUser) ||
      u.fullName.toLowerCase().includes(cleanUser)
  );

  const matchedPosts = activePosts.filter(
    (p) =>
      p.hashtags.some((t) => t.includes(cleanTag)) ||
      p.caption.toLowerCase().includes(q) ||
      p.authorUsername.toLowerCase().includes(cleanUser)
  );

  return { matchedUsers, matchedPosts, trendingHashtags };
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  const d = new Date(timestampMs);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatCompactCount(count: number): string {
  if (count >= 1_000_000) {
    const val = Math.round((count / 1_000_000) * 10) / 10;
    return `${val.toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (count >= 1_000) {
    const val = Math.round((count / 1_000) * 10) / 10;
    return `${val.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.max(0, count));
}

export function computePlatformAnalytics(
  users: UserProfile[],
  posts: PostItem[],
  reports: ReportItem[]
) {
  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.status === 'active').length;
  const suspendedUsers = users.filter((u) => u.status === 'suspended').length;
  const activePosts = posts.filter((p) => p.status === 'active' && p.kind === 'post').length;
  const activeReels = posts.filter((p) => p.status === 'active' && p.kind === 'reel').length;
  const removedContent = posts.filter((p) => p.status === 'removed').length;
  const totalEngagement = posts.reduce(
    (acc, p) => acc + p.likesCount + p.commentsCount + p.sharesCount,
    0
  );
  const openReports = reports.filter((r) => r.status === 'open').length;

  return {
    totalUsers,
    activeUsers,
    suspendedUsers,
    activePosts,
    activeReels,
    removedContent,
    totalEngagement,
    openReports,
  };
}

export function sanitizeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return '';
}
