import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Flag,
  Heart,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Send,
  Share2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  addPostComment,
  fetchPostComments,
  incrementPostShare,
  toggleBookmark,
  toggleFollow,
  togglePostLike,
} from '../lib/vybexService';
import type { CommentItem, PostItem, UserProfile } from '../types/vybex';
import { formatCompactCount, formatRelativeTime, validateComment } from '../utils/socialLogic';
import { MediaAvatar, ResilientMedia } from './MediaAvatar';

function ReelSlide({
  reel,
  isActive,
  currentUser,
  isFollowing,
  isSaved,
  onOpenProfile,
  onReport,
  onSearchTag,
  onToast,
}: {
  reel: PostItem;
  isActive: boolean;
  currentUser: UserProfile;
  isFollowing: boolean;
  isSaved: boolean;
  onOpenProfile: (uid: string) => void;
  onReport: (post: PostItem) => void;
  onSearchTag: (tag: string) => void;
  onToast: (msg: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(reel.likesCount);
  const [commentsCount, setCommentsCount] = useState(reel.commentsCount);
  const [saved, setSaved] = useState(isSaved);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentInput, setCommentInput] = useState('');

  useEffect(() => {
    setLikesCount(reel.likesCount);
    setCommentsCount(reel.commentsCount);
  }, [reel.likesCount, reel.commentsCount]);

  useEffect(() => {
    setSaved(isSaved);
  }, [isSaved]);

  useEffect(() => {
    let mounted = true;
    getDoc(doc(db, 'posts', reel.id, 'likes', currentUser.uid))
      .then((snap) => {
        if (mounted) setLiked(snap.exists());
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [reel.id, currentUser.uid]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (isActive && !paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isActive, paused]);

  const handleToggleLike = async () => {
    const next = !liked;
    setLiked(next);
    setLikesCount((c) => Math.max(0, c + (next ? 1 : -1)));
    try {
      await togglePostLike(reel, currentUser, !next);
    } catch {
      setLiked(!next);
      setLikesCount((c) => Math.max(0, c - (next ? 1 : -1)));
    }
  };

  const handleToggleSave = async () => {
    const next = !saved;
    setSaved(next);
    try {
      await toggleBookmark(currentUser.uid, reel.id, !next);
      onToast(next ? 'Reel saved.' : 'Removed from bookmarks.');
    } catch {
      setSaved(!next);
    }
  };

  const handleOpenComments = async () => {
    setCommentsOpen(true);
    try {
      const list = await fetchPostComments(reel.id);
      setComments(list);
    } catch {
      // ignore
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateComment(commentInput);
    if (err) return onToast(err);
    try {
      const added = await addPostComment(reel, currentUser, commentInput);
      setComments((prev) => [...prev, added]);
      setCommentsCount((c) => c + 1);
      setCommentInput('');
    } catch {
      onToast('Failed to send comment.');
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/?post=${reel.id}`;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url).catch(() => {});
    }
    await incrementPostShare(reel.id).catch(() => {});
    onToast('Reel link copied.');
  };

  return (
    <div className="relative h-full w-full snap-start flex items-center justify-center bg-black overflow-hidden sm:rounded-2xl">
      {reel.mediaType === 'video' ? (
        <video
          ref={videoRef}
          src={reel.mediaUrl}
          loop
          muted={muted}
          playsInline
          onClick={() => setPaused((p) => !p)}
          className="w-full h-full object-cover cursor-pointer"
        />
      ) : (
        <ResilientMedia
          mediaType="image"
          mediaUrl={reel.mediaUrl}
          alt={reel.caption || 'Reel'}
          className="w-full h-full object-cover"
        />
      )}

      {/* Playback Controls */}
      {reel.mediaType === 'video' && (
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Play reel' : 'Pause reel'}
            className="w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer"
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute reel' : 'Mute reel'}
            className="w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      )}

      {/* Right Rail Actions */}
      <div className="absolute right-3 bottom-20 z-20 flex flex-col items-center gap-3 text-white">
        <button
          type="button"
          onClick={() => void handleToggleLike()}
          aria-label={liked ? 'Unlike reel' : 'Like reel'}
          className="flex flex-col items-center gap-1 cursor-pointer"
        >
          <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
            <Heart className={`w-5 h-5 ${liked ? 'text-[#FF3B30] fill-current' : ''}`} />
          </span>
          <span className="text-xs font-mono tabular-nums">{formatCompactCount(likesCount)}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleOpenComments()}
          aria-label="Open reel comments"
          className="flex flex-col items-center gap-1 cursor-pointer"
        >
          <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
            <MessageCircle className="w-5 h-5" />
          </span>
          <span className="text-xs font-mono tabular-nums">{formatCompactCount(commentsCount)}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleShare()}
          aria-label="Share reel"
          className="flex flex-col items-center gap-1 cursor-pointer"
        >
          <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
            <Share2 className="w-5 h-5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => void handleToggleSave()}
          aria-label={saved ? 'Unsave reel' : 'Save reel'}
          className="flex flex-col items-center gap-1 cursor-pointer"
        >
          <span className="w-11 h-11 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
            <Bookmark className={`w-5 h-5 ${saved ? 'text-[#FF3B30] fill-current' : ''}`} />
          </span>
        </button>

        {reel.authorId !== currentUser.uid && (
          <button
            type="button"
            onClick={() => onReport(reel)}
            aria-label="Report reel"
            className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center cursor-pointer"
          >
            <Flag className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Bottom Scrim Metadata */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-4 pr-16 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white space-y-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenProfile(reel.authorId)}
            className="flex items-center gap-2 cursor-pointer"
          >
            <MediaAvatar
              src={reel.authorAvatarUrl}
              alt={reel.authorUsername}
              username={reel.authorUsername}
              size="sm"
            />
            <span className="text-sm font-semibold">@{reel.authorUsername}</span>
          </button>
          {reel.authorId !== currentUser.uid && !isFollowing && (
            <button
              type="button"
              onClick={() => void toggleFollow(currentUser, reel.authorId, false)}
              className="px-2.5 py-1 rounded-lg border border-white/40 text-xs font-semibold hover:bg-white/15 cursor-pointer"
            >
              Follow
            </button>
          )}
        </div>
        {reel.caption && <p className="text-sm text-white/95 line-clamp-2">{reel.caption}</p>}
        {reel.hashtags.length > 0 && (
          <div className="flex flex-wrap gap-2 text-xs text-white/80">
            {reel.hashtags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSearchTag(`#${tag}`)}
                className="hover:underline cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Comments Sheet */}
      {commentsOpen && (
        <div className="absolute inset-x-0 bottom-0 z-30 bg-[#131316] text-white rounded-t-3xl p-4 max-h-[68%] flex flex-col border-t border-white/10">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h3 className="text-sm font-semibold">Comments ({commentsCount})</h3>
            <button
              type="button"
              onClick={() => setCommentsOpen(false)}
              aria-label="Close comments"
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto py-3 space-y-3">
            {comments.length === 0 ? (
              <p className="text-xs text-white/60">No comments yet.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="flex items-start gap-2.5 text-sm">
                  <MediaAvatar
                    src={c.authorAvatarUrl}
                    alt={c.authorUsername}
                    username={c.authorUsername}
                    size="xs"
                  />
                  <div>
                    <p>
                      <span className="font-semibold mr-1.5">{c.authorUsername}</span>
                      {c.text}
                    </p>
                    <span className="text-[11px] text-white/50 font-mono">
                      {formatRelativeTime(c.createdAt)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-2">
            <input
              type="text"
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="Write a comment..."
              className="flex-1 h-10 px-3 rounded-xl bg-white/10 text-sm text-white placeholder:text-white/50 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send comment"
              className="w-10 h-10 rounded-xl bg-[#FF3B30] text-white flex items-center justify-center cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export function ReelsView({
  reels,
  currentUser,
  followingIds,
  savedPostIds,
  onCreateReel,
  onOpenProfile,
  onReportPost,
  onSearchTag,
  onToast,
}: {
  reels: PostItem[];
  currentUser: UserProfile;
  followingIds: string[];
  savedPostIds: Set<string>;
  onCreateReel: () => void;
  onOpenProfile: (uid: string) => void;
  onReportPost: (post: PostItem) => void;
  onSearchTag: (tag: string) => void;
  onToast: (msg: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const scrollToIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(reels.length - 1, idx));
    setActiveIndex(clamped);
    const el = containerRef.current;
    if (el) {
      el.scrollTo({ top: clamped * el.clientHeight, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') scrollToIndex(activeIndex + 1);
      if (e.key === 'ArrowUp') scrollToIndex(activeIndex - 1);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, reels.length]);

  if (reels.length === 0) {
    return (
      <div className="max-w-md mx-auto py-16 px-6 text-center space-y-4">
        <h2 className="font-display text-2xl font-bold">No Reels yet</h2>
        <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
          Upload the first short-form video reel to kick off the vertical feed.
        </p>
        <button
          type="button"
          onClick={onCreateReel}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3B30] text-white text-sm font-semibold hover:bg-[#E0352B] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Upload Reel
        </button>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-116px)] md:h-[calc(100vh-24px)] max-w-[440px] mx-auto relative flex items-center py-0 sm:py-3">
      <div
        ref={containerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientHeight > 0) {
            setActiveIndex(Math.round(el.scrollTop / el.clientHeight));
          }
        }}
        className="w-full h-full snap-y snap-mandatory overflow-y-scroll no-scrollbar sm:rounded-2xl"
      >
        {reels.map((reel, idx) => (
          <ReelSlide
            key={reel.id}
            reel={reel}
            isActive={idx === activeIndex}
            currentUser={currentUser}
            isFollowing={followingIds.includes(reel.authorId)}
            isSaved={savedPostIds.has(reel.id)}
            onOpenProfile={onOpenProfile}
            onReport={onReportPost}
            onSearchTag={onSearchTag}
            onToast={onToast}
          />
        ))}
      </div>

      {/* Desktop Up/Down Stepper */}
      {reels.length > 1 && (
        <div className="hidden sm:flex flex-col gap-2 absolute -right-14 top-1/2 -translate-y-1/2">
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Previous reel"
            className="w-10 h-10 rounded-full bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] flex items-center justify-center disabled:opacity-30 cursor-pointer"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex >= reels.length - 1}
            aria-label="Next reel"
            className="w-10 h-10 rounded-full bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] flex items-center justify-center disabled:opacity-30 cursor-pointer"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
