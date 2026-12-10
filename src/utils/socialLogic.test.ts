import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeExploreSearch,
  computePlatformAnalytics,
  CONSTRAINTS,
  extractHashtags,
  extractMentions,
  filterFeedPosts,
  formatCompactCount,
  formatRelativeTime,
  getConversationId,
  getFollowId,
  groupActiveStoriesByAuthor,
  isStoryActive,
  normalizeUsername,
  sanitizeExternalUrl,
  validateBio,
  validateCaption,
  validateComment,
  validateEmail,
  validatePassword,
  validateUsername,
} from './socialLogic';
import type { PostItem, ReportItem, StoryItem, UserProfile } from '../types/vybex';

const makeUser = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  uid: 'u1',
  username: 'alex_chen',
  fullName: 'Alex Chen',
  bio: 'Street photography',
  avatarUrl: '',
  isPrivate: false,
  role: 'user',
  status: 'active',
  followersCount: 10,
  followingCount: 5,
  postsCount: 2,
  isOnline: true,
  lastSeenAt: 1000,
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

const makePost = (overrides: Partial<PostItem> = {}): PostItem => ({
  id: 'p1',
  authorId: 'u1',
  authorUsername: 'alex_chen',
  authorFullName: 'Alex Chen',
  authorAvatarUrl: '',
  kind: 'post',
  mediaType: 'image',
  mediaUrl: '/src/assets/images/test.jpg',
  posterUrl: '',
  caption: 'Evening walk #street #tokyo @maya_lin',
  hashtags: ['street', 'tokyo'],
  mentions: ['maya_lin'],
  likesCount: 12,
  commentsCount: 3,
  sharesCount: 1,
  status: 'active',
  createdAt: 1000,
  updatedAt: 1000,
  ...overrides,
});

test('username normalization and validation enforces blueprint rules', () => {
  assert.equal(normalizeUsername(' @Alex_Chen '), 'alex_chen');
  assert.equal(validateUsername('alex_chen.01'), null);
  assert.ok(validateUsername('ab') !== null);
  assert.ok(validateUsername('bad user!') !== null);
  assert.ok(validateUsername('a'.repeat(CONSTRAINTS.USERNAME_MAX + 1)) !== null);
});

test('form validations reject invalid email, password, bio, caption, and comment', () => {
  assert.equal(validateEmail('user@vybex.app'), null);
  assert.ok(validateEmail('not-an-email') !== null);
  assert.equal(validatePassword('secret123'), null);
  assert.ok(validatePassword('12345') !== null);
  assert.ok(validateBio('x'.repeat(CONSTRAINTS.BIO_MAX + 1)) !== null);
  assert.ok(validateCaption('x'.repeat(CONSTRAINTS.CAPTION_MAX + 1)) !== null);
  assert.ok(validateComment('   ') !== null);
});

test('extractHashtags and extractMentions deduplicate and enforce max caps', () => {
  const tags = extractHashtags('Mood #Tokyo #tokyo #Street_Photo #Night');
  assert.deepEqual(tags, ['tokyo', 'street_photo', 'night']);

  const mentions = extractMentions('Shot with @Maya_Lin and @maya_lin and @KAI.photo');
  assert.deepEqual(mentions, ['maya_lin', 'kai.photo']);
});

test('deterministic conversation and follow IDs are symmetric/ordered', () => {
  assert.equal(getConversationId('user_b', 'user_a'), 'user_a_user_b');
  assert.equal(getConversationId('user_a', 'user_b'), 'user_a_user_b');
  assert.equal(getFollowId('u1', 'u2'), 'u1_u2');
});

test('story expiration filters out 24h expired stories and blocked authors', () => {
  const now = 1_700_000_000_000;
  const active: StoryItem = {
    id: 's1',
    authorId: 'u1',
    authorUsername: 'alex_chen',
    authorAvatarUrl: '',
    mediaType: 'image',
    mediaUrl: '/src/assets/images/test.jpg',
    caption: 'Live now',
    viewsCount: 4,
    createdAt: now - 1000,
    expiresAt: now + 60_000,
  };
  const expired: StoryItem = {
    ...active,
    id: 's2',
    expiresAt: now - 1,
  };
  const blocked: StoryItem = {
    ...active,
    id: 's3',
    authorId: 'u9',
  };

  assert.equal(isStoryActive(active.expiresAt, now), true);
  assert.equal(isStoryActive(expired.expiresAt, now), false);

  const groups = groupActiveStoriesByAuthor([active, expired, blocked], ['u9'], now);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].stories.length, 1);
  assert.equal(groups[0].stories[0].id, 's1');
});

test('feed filtering respects following mode, removed status, and blocked users', () => {
  const posts = [
    makePost({ id: 'p1', authorId: 'u1', createdAt: 300 }),
    makePost({ id: 'p2', authorId: 'u2', createdAt: 400 }),
    makePost({ id: 'p3', authorId: 'u3', status: 'removed', createdAt: 500 }),
    makePost({ id: 'p4', authorId: 'u4', createdAt: 600 }),
  ];

  const followingFeed = filterFeedPosts(posts, ['u2'], ['u4'], 'u1', 'following');
  assert.deepEqual(
    followingFeed.map((p) => p.id),
    ['p2', 'p1']
  );

  const discoverFeed = filterFeedPosts(posts, ['u2'], ['u4'], 'u1', 'discover');
  assert.deepEqual(
    discoverFeed.map((p) => p.id),
    ['p2', 'p1']
  );
});

test('explore search matches usernames, hashtags, and computes trending tags', () => {
  const users = [makeUser({ uid: 'u1', username: 'alex_chen' }), makeUser({ uid: 'u2', username: 'maya_lin', fullName: 'Maya Lin' })];
  const posts = [
    makePost({ id: 'p1', hashtags: ['architecture', 'tokyo'], likesCount: 20 }),
    makePost({ id: 'p2', authorId: 'u2', authorUsername: 'maya_lin', hashtags: ['tokyo'], likesCount: 5 }),
  ];

  const tagResult = computeExploreSearch(posts, users, '#tokyo');
  assert.equal(tagResult.matchedPosts.length, 2);
  assert.equal(tagResult.trendingHashtags[0].tag, 'tokyo');
  assert.equal(tagResult.trendingHashtags[0].count, 2);

  const userResult = computeExploreSearch(posts, users, '@maya');
  assert.equal(userResult.matchedUsers.length, 1);
  assert.equal(userResult.matchedUsers[0].username, 'maya_lin');
});

test('formatting and analytics helpers compute accurate figures', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTime(now - 10_000, now), 'now');
  assert.equal(formatRelativeTime(now - 5 * 60_000, now), '5m');
  assert.equal(formatRelativeTime(now - 3 * 3600_000, now), '3h');
  assert.equal(formatCompactCount(1450), '1.5K');
  assert.equal(formatCompactCount(2_300_000), '2.3M');

  const analytics = computePlatformAnalytics(
    [makeUser({ status: 'active' }), makeUser({ uid: 'u2', status: 'suspended' })],
    [makePost({ kind: 'post', likesCount: 10, commentsCount: 2, sharesCount: 1 }), makePost({ id: 'r1', kind: 'reel', status: 'removed', likesCount: 0, commentsCount: 0, sharesCount: 0 })],
    [{ id: 'rep1', reporterId: 'u1', targetType: 'post', targetId: 'p1', targetOwnerId: 'u2', reason: 'spam', status: 'open', resolvedBy: '', createdAt: 1, updatedAt: 1 } as ReportItem]
  );
  assert.equal(analytics.totalUsers, 2);
  assert.equal(analytics.suspendedUsers, 1);
  assert.equal(analytics.activePosts, 1);
  assert.equal(analytics.removedContent, 1);
  assert.equal(analytics.openReports, 1);
  assert.equal(analytics.totalEngagement, 13);
});

test('sanitizeExternalUrl blocks javascript: and data: XSS vectors', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeExternalUrl('https://firebasestorage.googleapis.com/v0/b/x/o/y'), 'https://firebasestorage.googleapis.com/v0/b/x/o/y');
  assert.equal(sanitizeExternalUrl('/src/assets/images/test.jpg'), '/src/assets/images/test.jpg');
});
