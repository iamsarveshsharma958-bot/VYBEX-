import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  addPostComment,
  deleteOwnPost,
  fetchPostComments,
  incrementPostShare,
  toggleBookmark,
  toggleFollow,
  togglePostLike,
} from '../lib/vybexService';
import type { CommentItem, PostItem, UserProfile } from '../types/vybex';
import { formatCompactCount, formatRelativeTime, validateComment } from '../utils/socialLogic';
import { MediaAvatar, ResilientMedia } from './MediaAvatar';

export function PostCard({
  post,
  currentUser,
  isFollowingAuthor,
  isSaved,
  onOpenProfile,
  onSearchTag,
  onReportPost,
  onNotifyToast,
}: {
  post: PostItem;
  currentUser: UserProfile;
  isFollowingAuthor: boolean;
  isSaved: boolean;
  onOpenProfile: (uid: string) => void;
  onSearchTag: (tag: string) => void;
  onReportPost: (post: PostItem) => void;
  onNotifyToast: (msg: string) => void;
}) {
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount);
  const [sharesCount, setSharesCount] = useState(post.sharesCount);
  const [saved, setSaved] = useState(isSaved);
  const [showHeartBurst, setShowHeartBurst] = useState(false);

  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lastTapRef = useRef<number>(0);

  useEffect(() => {
    setLikesCount(post.likesCount);
    setCommentsCount(post.commentsCount);
    setSharesCount(post.sharesCount);
  }, [post.likesCount, post.commentsCount, post.sharesCount]);

  useEffect(() => {
    setSaved(isSaved);
  }, [isSaved]);

  useEffect(() => {
    let active = true;
    const checkLiked = async () => {
      try {
        const snap = await getDoc(doc(db, 'posts', post.id, 'likes', currentUser.uid));
        if (active) setLiked(snap.exists());
      } catch {
        // Ignore transient read errors
      }
    };
    void checkLiked();
    return () => {
      active = false;
    };
  }, [post.id, currentUser.uid]);

  const handleToggleLike = async (forceLike = false) => {
    if (forceLike && liked) {
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 650);
      return;
    }
    const nextLiked = forceLike ? true : !liked;
    const delta = nextLiked ? 1 : -1;
    setLiked(nextLiked);
    setLikesCount((c) => Math.max(0, c + delta));
    if (nextLiked) {
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 650);
    }
    try {
      await togglePostLike(post, currentUser, !nextLiked);
    } catch {
      setLiked(!nextLiked);
      setLikesCount((c) => Math.max(0, c - delta));
      onNotifyToast('Could not update like. Please try again.');
    }
  };

  const handleMediaTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      void handleToggleLike(true);
    }
    lastTapRef.current = now;
  };

  const handleToggleSave = async () => {
    const next = !saved;
    setSaved(next);
    try {
      await toggleBookmark(currentUser.uid, post.id, !next);
      onNotifyToast(next ? 'Saved to your bookmarks.' : 'Removed from bookmarks.');
    } catch {
      setSaved(!next);
      onNotifyToast('Could not update bookmark.');
    }
  };

  const handleOpenComments = async () => {
    const nextOpen = !showComments;
    setShowComments(nextOpen);
    if (nextOpen && comments.length === 0) {
      setLoadingComments(true);
      try {
        const loaded = await fetchPostComments(post.id);
        setComments(loaded);
      } catch {
        onNotifyToast('Unable to load comments.');
      } finally {
        setLoadingComments(false);
      }
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateComment(commentText);
    if (err) {
      setCommentError(err);
      return;
    }
    setCommentError('');
    setSubmittingComment(true);
    try {
      const added = await addPostComment(post, currentUser, commentText);
      setComments((prev) => [...prev, added]);
      setCommentsCount((c) => c + 1);
      setCommentText('');
    } catch {
      setCommentError('Failed to post comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?post=${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `@${post.authorUsername} on VYBEX`,
          text: post.caption || 'Check out this post on VYBEX',
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setSharesCount((c) => c + 1);
      await incrementPostShare(post.id);
      onNotifyToast('Post link copied to share.');
    } catch {
      // User dismissed share sheet
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    try {
      await deleteOwnPost(post.id, post.authorId);
      onNotifyToast('Post deleted.');
    } catch {
      onNotifyToast('Could not delete post.');
    }
  };

  const renderCaption = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(#[a-zA-Z0-9_]+|@[a-zA-Z0-9_.]+)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('#')) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSearchTag(part)}
            className="text-[#FF3B30] hover:underline font-medium cursor-pointer"
          >
            {part}
          </button>
        );
      }
      if (part.startsWith('@')) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSearchTag(part)}
            className="font-semibold text-[#111113] dark:text-[#F4F4F6] hover:underline cursor-pointer"
          >
            {part}
          </button>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  return (
    <article className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile(post.authorId)}
            aria-label={`View ${post.authorUsername}'s profile`}
            className="shrink-0 cursor-pointer"
          >
            <MediaAvatar
              src={post.authorAvatarUrl}
              alt={post.authorFullName}
              username={post.authorUsername}
              size="sm"
            />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm">
              <button
                type="button"
                onClick={() => onOpenProfile(post.authorId)}
                className="font-semibold truncate hover:underline cursor-pointer"
              >
                {post.authorUsername}
              </button>
              <span className="text-[#6B6B76] dark:text-[#9494A0]" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-[#6B6B76] dark:text-[#9494A0] font-mono tabular-nums whitespace-nowrap">
                {formatRelativeTime(post.createdAt)}
              </span>
            </div>
            <p className="text-xs text-[#6B6B76] dark:text-[#9494A0] truncate">
              {post.authorFullName}
              {post.kind === 'reel' ? ' · Reel' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 relative">
          {post.authorId !== currentUser.uid && !isFollowingAuthor && (
            <button
              type="button"
              onClick={() => void toggleFollow(currentUser, post.authorId, false)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#FF3B30] hover:bg-[#FF3B30]/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Follow
            </button>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen((m) => !m)}
            aria-label="Post options"
            aria-expanded={menuOpen}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-[#6B6B76] hover:text-[#111113] dark:hover:text-white hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-20 w-44 rounded-xl bg-white dark:bg-[#1A1A1F] border border-[#E5E5EA] dark:border-[#2A2A32] shadow-lg py-1">
              {post.authorId === currentUser.uid ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[#FF3B30] flex items-center gap-2 hover:bg-[#F2F2F7] dark:hover:bg-[#232329] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete post
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onReportPost(post);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[#FF3B30] flex items-center gap-2 hover:bg-[#F2F2F7] dark:hover:bg-[#232329] cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Report post
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Media Frame (Double-tap to like) */}
      <div
        onClick={handleMediaTap}
        onDoubleClick={() => void handleToggleLike(true)}
        className="relative bg-[#111113] aspect-[4/3] sm:aspect-square max-h-[540px] w-full overflow-hidden select-none cursor-pointer"
      >
        <ResilientMedia
          mediaType={post.mediaType}
          mediaUrl={post.mediaUrl}
          posterUrl={post.posterUrl}
          alt={post.caption || `Post by @${post.authorUsername}`}
          controls={post.mediaType === 'video'}
          className="w-full h-full object-cover"
        />
        {showHeartBurst && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Heart className="w-20 h-20 text-white fill-[#FF3B30] drop-shadow-xl animate-ping" />
          </div>
        )}
      </div>

      {/* Actions & Metadata */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleToggleLike(false)}
              aria-label={liked ? 'Unlike post' : 'Like post'}
              className={`min-h-[44px] px-2.5 inline-flex items-center gap-1.5 rounded-xl transition-colors cursor-pointer ${
                liked
                  ? 'text-[#FF3B30]'
                  : 'text-[#111113] dark:text-[#F4F4F6] hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24]'
              }`}
            >
              <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
              <span className="text-xs font-mono tabular-nums font-medium">
                {formatCompactCount(likesCount)}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenComments}
              aria-label="Toggle comments"
              className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 rounded-xl text-[#111113] dark:text-[#F4F4F6] hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] transition-colors cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" />
              <span className="text-xs font-mono tabular-nums font-medium">
                {formatCompactCount(commentsCount)}
              </span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="Share post"
              className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 rounded-xl text-[#111113] dark:text-[#F4F4F6] hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] transition-colors cursor-pointer"
            >
              <Share2 className="w-5 h-5" />
              {sharesCount > 0 && (
                <span className="text-xs font-mono tabular-nums font-medium">
                  {formatCompactCount(sharesCount)}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleSave}
            aria-label={saved ? 'Remove bookmark' : 'Save post'}
            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
              saved
                ? 'text-[#FF3B30]'
                : 'text-[#111113] dark:text-[#F4F4F6] hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24]'
            }`}
          >
            <Bookmark className={`w-5 h-5 ${saved ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Caption */}
        {post.caption && (
          <p className="text-sm leading-relaxed text-[#111113] dark:text-[#F4F4F6]">
            <button
              type="button"
              onClick={() => onOpenProfile(post.authorId)}
              className="font-semibold mr-1.5 hover:underline cursor-pointer"
            >
              {post.authorUsername}
            </button>
            {renderCaption(post.caption)}
          </p>
        )}

        {/* Comments Drawer */}
        {showComments && (
          <div className="pt-3 border-t border-[#E5E5EA] dark:border-[#232329] space-y-3">
            {loadingComments ? (
              <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
                No comments yet. Start the conversation.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5 text-sm">
                    <MediaAvatar
                      src={c.authorAvatarUrl}
                      alt={c.authorUsername}
                      username={c.authorUsername}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="leading-snug">
                        <button
                          type="button"
                          onClick={() => onOpenProfile(c.authorId)}
                          className="font-semibold mr-1.5 hover:underline cursor-pointer"
                        >
                          {c.authorUsername}
                        </button>
                        <span>{c.text}</span>
                      </p>
                      <span className="text-[11px] text-[#6B6B76] dark:text-[#9494A0] font-mono tabular-nums">
                        {formatRelativeTime(c.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSubmitComment} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add a comment..."
                  aria-label="Add a comment"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#F4F4F6] dark:bg-[#1C1C21] border border-transparent focus:border-[#FF3B30] text-sm focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingComment}
                  aria-label="Submit comment"
                  className="h-10 px-3.5 rounded-xl bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Post
                </button>
              </div>
              {commentError && (
                <p className="text-xs text-[#FF3B30]">{commentError}</p>
              )}
            </form>
          </div>
        )}
      </div>
    </article>
  );
}
