import React, { useMemo, useState } from 'react';
import {
  Ban,
  Bookmark,
  Film,
  Flag,
  Grid,
  Loader2,
  Lock,
  MessageSquare,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { uploadMediaFile } from '../lib/firebase';
import { toggleFollow, updateUserProfile } from '../lib/vybexService';
import type { PostItem, UserProfile } from '../types/vybex';
import {
  formatCompactCount,
  validateBio,
  validateFullName,
  validateMediaFile,
  validateUsername,
} from '../utils/socialLogic';
import { MediaAvatar, ResilientMedia } from './MediaAvatar';
import { PostCard } from './PostCard';

export function ProfileView({
  profile,
  currentUser,
  posts,
  savedPostIds,
  followingIds,
  blockedIds,
  onOpenSettings,
  onStartMessage,
  onBlockUser,
  onReportUser,
  onReportPost,
  onOpenProfile,
  onSearchTag,
  onToast,
}: {
  profile: UserProfile;
  currentUser: UserProfile;
  posts: PostItem[];
  savedPostIds: Set<string>;
  followingIds: string[];
  blockedIds: string[];
  onOpenSettings: () => void;
  onStartMessage: (targetUid: string) => void;
  onBlockUser: (targetUid: string) => void;
  onReportUser: (target: UserProfile) => void;
  onReportPost: (post: PostItem) => void;
  onOpenProfile: (uid: string) => void;
  onSearchTag: (tag: string) => void;
  onToast: (msg: string) => void;
}) {
  const isOwner = profile.uid === currentUser.uid;
  const isFollowing = followingIds.includes(profile.uid);
  const isBlocked = blockedIds.includes(profile.uid);

  const [tab, setTab] = useState<'posts' | 'reels' | 'saved'>('posts');
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);
  const [editing, setEditing] = useState(false);

  const [editUsername, setEditUsername] = useState(profile.username);
  const [editFullName, setEditFullName] = useState(profile.fullName);
  const [editBio, setEditBio] = useState(profile.bio);
  const [editPrivate, setEditPrivate] = useState(profile.isPrivate);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(profile.avatarUrl);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const userPosts = useMemo(
    () =>
      posts
        .filter((p) => p.status === 'active' && p.authorId === profile.uid && p.kind === 'post')
        .sort((a, b) => b.createdAt - a.createdAt),
    [posts, profile.uid]
  );

  const userReels = useMemo(
    () =>
      posts
        .filter((p) => p.status === 'active' && p.authorId === profile.uid && p.kind === 'reel')
        .sort((a, b) => b.createdAt - a.createdAt),
    [posts, profile.uid]
  );

  const savedPosts = useMemo(
    () =>
      isOwner
        ? posts
            .filter((p) => p.status === 'active' && savedPostIds.has(p.id))
            .sort((a, b) => b.createdAt - a.createdAt)
        : [],
    [isOwner, posts, savedPostIds]
  );

  const displayedPosts =
    tab === 'posts' ? userPosts : tab === 'reels' ? userReels : savedPosts;

  const canViewPrivate = !profile.isPrivate || isOwner || isFollowing;

  const openEditor = () => {
    setEditUsername(profile.username);
    setEditFullName(profile.fullName);
    setEditBio(profile.bio);
    setEditPrivate(profile.isPrivate);
    setAvatarPreview(profile.avatarUrl);
    setAvatarFile(null);
    setEditError('');
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const uErr = validateUsername(editUsername);
    if (uErr) return setEditError(uErr);
    const nErr = validateFullName(editFullName);
    if (nErr) return setEditError(nErr);
    const bErr = validateBio(editBio);
    if (bErr) return setEditError(bErr);

    setEditError('');
    setSaving(true);
    try {
      let nextAvatar = avatarPreview;
      if (avatarFile) {
        nextAvatar = await uploadMediaFile(
          avatarFile,
          `users/${currentUser.uid}/avatar_${Date.now()}`
        );
      }
      await updateUserProfile(currentUser.uid, currentUser, {
        username: editUsername,
        fullName: editFullName,
        bio: editBio,
        avatarUrl: nextAvatar,
        isPrivate: editPrivate,
      });
      setEditing(false);
      onToast('Profile updated.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-8 px-4 space-y-6">
      {/* Profile Header */}
      <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-5 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <MediaAvatar
            src={profile.avatarUrl}
            alt={profile.fullName}
            username={profile.username}
            size="xl"
            isOnline={profile.isOnline}
          />

          <div className="flex-1 min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl font-bold tracking-tight truncate">
                    @{profile.username}
                  </h1>
                  {profile.isPrivate && (
                    <Lock className="w-4 h-4 text-[#6B6B76]" aria-label="Private account" />
                  )}
                </div>
                <p className="text-sm text-[#6B6B76] dark:text-[#9494A0] truncate">
                  {profile.fullName}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isOwner ? (
                  <>
                    <button
                      type="button"
                      onClick={openEditor}
                      className="px-4 py-2 rounded-xl bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                    >
                      Edit profile
                    </button>
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      aria-label="Open settings"
                      className="w-10 h-10 rounded-xl border border-[#E5E5EA] dark:border-[#232329] flex items-center justify-center hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] cursor-pointer"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void toggleFollow(currentUser, profile.uid, isFollowing)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        isFollowing
                          ? 'border border-[#E5E5EA] dark:border-[#2A2A32] hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24]'
                          : 'bg-[#FF3B30] text-white hover:bg-[#E0352B]'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartMessage(profile.uid)}
                      className="px-3.5 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#2A2A32] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => onBlockUser(profile.uid)}
                      aria-label={isBlocked ? 'Unblock user' : 'Block user'}
                      title={isBlocked ? 'Unblock user' : 'Block user'}
                      className="w-10 h-10 rounded-xl border border-[#E5E5EA] dark:border-[#2A2A32] flex items-center justify-center text-[#6B6B76] hover:text-[#FF3B30] cursor-pointer"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReportUser(profile)}
                      aria-label="Report user"
                      title="Report user"
                      className="w-10 h-10 rounded-xl border border-[#E5E5EA] dark:border-[#2A2A32] flex items-center justify-center text-[#6B6B76] hover:text-[#FF3B30] cursor-pointer"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {profile.bio && (
              <p className="text-sm leading-relaxed max-w-xl">{profile.bio}</p>
            )}

            {/* Metrics */}
            <div className="flex items-center gap-6 pt-1 text-sm">
              <div>
                <span className="font-mono tabular-nums font-bold">
                  {formatCompactCount(profile.postsCount)}
                </span>{' '}
                <span className="text-[#6B6B76] dark:text-[#9494A0]">posts</span>
              </div>
              <div>
                <span className="font-mono tabular-nums font-bold">
                  {formatCompactCount(profile.followersCount)}
                </span>{' '}
                <span className="text-[#6B6B76] dark:text-[#9494A0]">followers</span>
              </div>
              <div>
                <span className="font-mono tabular-nums font-bold">
                  {formatCompactCount(profile.followingCount)}
                </span>{' '}
                <span className="text-[#6B6B76] dark:text-[#9494A0]">following</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Profile media sections"
        className="flex items-center border-b border-[#E5E5EA] dark:border-[#232329] gap-6 px-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'posts'}
          onClick={() => setTab('posts')}
          className={`pb-3 text-xs font-semibold inline-flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'posts'
              ? 'border-[#FF3B30] text-[#111113] dark:text-white'
              : 'border-transparent text-[#6B6B76] dark:text-[#9494A0]'
          }`}
        >
          <Grid className="w-4 h-4" />
          Posts ({userPosts.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'reels'}
          onClick={() => setTab('reels')}
          className={`pb-3 text-xs font-semibold inline-flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'reels'
              ? 'border-[#FF3B30] text-[#111113] dark:text-white'
              : 'border-transparent text-[#6B6B76] dark:text-[#9494A0]'
          }`}
        >
          <Film className="w-4 h-4" />
          Reels ({userReels.length})
        </button>

        {isOwner && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'saved'}
            onClick={() => setTab('saved')}
            className={`pb-3 text-xs font-semibold inline-flex items-center gap-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'saved'
                ? 'border-[#FF3B30] text-[#111113] dark:text-white'
                : 'border-transparent text-[#6B6B76] dark:text-[#9494A0]'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            Saved ({savedPosts.length})
          </button>
        )}
      </div>

      {/* Grid */}
      {!canViewPrivate ? (
        <div className="rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] p-12 text-center space-y-2">
          <Lock className="w-6 h-6 mx-auto text-[#6B6B76]" />
          <h3 className="font-semibold text-base">This account is private</h3>
          <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
            Follow @{profile.username} to view their posts and reels.
          </p>
        </div>
      ) : displayedPosts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] p-12 text-center text-sm text-[#6B6B76] dark:text-[#9494A0]">
          {tab === 'saved'
            ? 'Bookmarked posts you save will appear privately here.'
            : `No ${tab} shared yet.`}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
          {displayedPosts.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => setSelectedPost(post)}
              className="relative aspect-square rounded-lg sm:rounded-xl overflow-hidden bg-[#131316] group cursor-pointer"
            >
              <ResilientMedia
                mediaType={post.mediaType}
                mediaUrl={post.mediaUrl}
                alt={post.caption || 'Post'}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </button>
          ))}
        </div>
      )}

      {/* Edit Profile Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-md bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Edit Profile</h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Close editor"
                className="w-9 h-9 rounded-full hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {editError}
              </div>
            )}

            <div className="flex items-center gap-4">
              <MediaAvatar
                src={avatarPreview}
                alt={editFullName}
                username={editUsername}
                size="lg"
              />
              <label
                htmlFor="edit-avatar-input"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold cursor-pointer hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24]"
              >
                <Upload className="w-3.5 h-3.5" />
                Change photo
              </label>
              <input
                id="edit-avatar-input"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const err = validateMediaFile(f, 'image');
                  if (err) return setEditError(err);
                  setAvatarFile(f);
                  setAvatarPreview(URL.createObjectURL(f));
                }}
                className="sr-only"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-username" className="block text-xs font-semibold">
                Username
              </label>
              <input
                id="edit-username"
                type="text"
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value.toLowerCase())}
                className="w-full h-10 px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-fullname" className="block text-xs font-semibold">
                Full name
              </label>
              <input
                id="edit-fullname"
                type="text"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-bio" className="block text-xs font-semibold">
                Bio
              </label>
              <textarea
                id="edit-bio"
                rows={3}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm resize-none"
              />
            </div>

            <label className="flex items-center justify-between py-2 cursor-pointer">
              <span className="text-sm font-medium">Private account</span>
              <input
                type="checkbox"
                checked={editPrivate}
                onChange={(e) => setEditPrivate(e.target.checked)}
                className="w-4 h-4 accent-[#FF3B30]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#FF3B30] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#E0352B] disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Selected Post Modal */}
      {selectedPost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Post view"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl relative">
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              aria-label="Close post"
              className="absolute -top-11 right-0 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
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
                onSearchTag(tag);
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
