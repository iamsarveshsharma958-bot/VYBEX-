import { useMemo, useState } from 'react';
import { Film, Hash, Heart, MessageCircle, Search, X } from 'lucide-react';
import { toggleFollow } from '../lib/vybexService';
import type { PostItem, UserProfile } from '../types/vybex';
import { computeExploreSearch, formatCompactCount } from '../utils/socialLogic';
import { MediaAvatar, ResilientMedia } from './MediaAvatar';
import { PostCard } from './PostCard';

export function ExploreView({
  posts,
  users,
  currentUser,
  followingIds,
  blockedIds,
  savedPostIds,
  initialQuery = '',
  onOpenProfile,
  onOpenReels,
  onReportPost,
  onToast,
}: {
  posts: PostItem[];
  users: UserProfile[];
  currentUser: UserProfile;
  followingIds: string[];
  blockedIds: string[];
  savedPostIds: Set<string>;
  initialQuery?: string;
  onOpenProfile: (uid: string) => void;
  onOpenReels: () => void;
  onReportPost: (post: PostItem) => void;
  onToast: (msg: string) => void;
}) {
  const [queryText, setQueryText] = useState(initialQuery);
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  const { matchedUsers, matchedPosts, trendingHashtags } = useMemo(
    () => computeExploreSearch(posts, users, queryText, blockedIds),
    [posts, users, queryText, blockedIds]
  );

  const popularReels = useMemo(
    () =>
      matchedPosts
        .filter((p) => p.kind === 'reel')
        .sort((a, b) => b.likesCount - a.likesCount)
        .slice(0, 6),
    [matchedPosts]
  );

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-6 px-4 space-y-8">
      {/* Search Bar */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B6B76] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search @usernames, #hashtags, or captions..."
            aria-label="Search users and hashtags"
            className="w-full h-12 pl-11 pr-10 rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-full hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Interactive Hashtag Filter Row */}
        {trendingHashtags.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <span className="text-xs font-semibold text-[#6B6B76] dark:text-[#9494A0] shrink-0">
              Trending:
            </span>
            {trendingHashtags.map((item) => {
              const active = queryText.toLowerCase() === `#${item.tag}`;
              return (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => setQueryText(active ? '' : `#${item.tag}`)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113]'
                      : 'bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] hover:border-[#FF3B30]'
                  }`}
                >
                  <Hash className="w-3 h-3" />
                  {item.tag}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Discover Creators */}
      {matchedUsers.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold tracking-tight">
            {queryText ? 'Matching Creators' : 'Discover Creators'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {matchedUsers
              .filter((u) => u.uid !== currentUser.uid)
              .slice(0, 6)
              .map((user) => {
                const isFollowing = followingIds.includes(user.uid);
                return (
                  <div
                    key={user.uid}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329]"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(user.uid)}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <MediaAvatar
                        src={user.avatarUrl}
                        alt={user.fullName}
                        username={user.username}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">@{user.username}</p>
                        <p className="text-xs text-[#6B6B76] dark:text-[#9494A0] truncate">
                          {user.fullName} · {formatCompactCount(user.followersCount)} followers
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFollow(currentUser, user.uid, isFollowing)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                        isFollowing
                          ? 'border border-[#E5E5EA] dark:border-[#2A2A32] hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24]'
                          : 'bg-[#FF3B30] text-white hover:bg-[#E0352B]'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* Popular Reels Strip */}
      {popularReels.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold tracking-tight">Popular Reels</h2>
            <button
              type="button"
              onClick={onOpenReels}
              className="text-xs font-semibold text-[#FF3B30] hover:underline cursor-pointer"
            >
              Watch all reels
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {popularReels.map((reel) => (
              <button
                key={reel.id}
                type="button"
                onClick={onOpenReels}
                className="relative aspect-[9/16] rounded-xl overflow-hidden bg-[#131316] group cursor-pointer"
              >
                <ResilientMedia
                  mediaType={reel.mediaType}
                  mediaUrl={reel.mediaUrl}
                  alt={reel.caption || 'Reel'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <span className="absolute top-2 right-2 text-white">
                  <Film className="w-4 h-4" />
                </span>
                <div className="absolute bottom-2 left-2 right-2 text-left text-white">
                  <p className="text-[11px] font-semibold truncate">@{reel.authorUsername}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Explore Grid */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold tracking-tight">
          {queryText ? `Posts matching "${queryText}"` : 'Explore Posts'}
        </h2>
        {matchedPosts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] p-10 text-center text-sm text-[#6B6B76] dark:text-[#9494A0]">
            No posts match your search yet. Try another hashtag or username.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-3">
            {matchedPosts.map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => setSelectedPost(post)}
                className="relative aspect-square rounded-lg sm:rounded-xl overflow-hidden bg-[#131316] group cursor-pointer"
              >
                <ResilientMedia
                  mediaType={post.mediaType}
                  mediaUrl={post.mediaUrl}
                  alt={post.caption || `Post by ${post.authorUsername}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-xs font-mono tabular-nums font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Heart className="w-4 h-4 fill-current" />
                    {formatCompactCount(post.likesCount)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="w-4 h-4 fill-current" />
                    {formatCompactCount(post.commentsCount)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Post Detail Modal */}
      {selectedPost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Post details"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl relative">
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              aria-label="Close post details"
              className="absolute -top-11 right-0 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <PostCard
              post={selectedPost}
              currentUser={currentUser}
              isFollowingAuthor={followingIds.includes(selectedPost.authorId)}
              isSaved={savedPostIds.has(selectedPost.id)}
              onOpenProfile={(uid) => {
                setSelectedPost(null);
                onOpenProfile(uid);
              }}
              onSearchTag={(tag) => {
                setSelectedPost(null);
                setQueryText(tag);
              }}
              onReportPost={onReportPost}
              onNotifyToast={onToast}
            />
          </div>
        </div>
      )}
    </div>
  );
}
