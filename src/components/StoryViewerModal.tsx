import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Pause, Play, X } from 'lucide-react';
import { fetchStoryViewers, recordStoryView } from '../lib/vybexService';
import type { StoryGroup, StoryViewItem, UserProfile } from '../types/vybex';
import { formatRelativeTime } from '../utils/socialLogic';
import { MediaAvatar, ResilientMedia } from './MediaAvatar';

export function StoryViewerModal({
  groups,
  initialGroupIndex,
  currentUser,
  onClose,
}: {
  groups: StoryGroup[];
  initialGroupIndex: number;
  currentUser: UserProfile;
  onClose: () => void;
}) {
  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [viewers, setViewers] = useState<StoryViewItem[]>([]);
  const [loadingViewers, setLoadingViewers] = useState(false);

  const currentGroup = groups[groupIdx];
  const currentStory = currentGroup?.stories[storyIdx];

  const goNext = () => {
    if (!currentGroup) return onClose();
    if (storyIdx + 1 < currentGroup.stories.length) {
      setStoryIdx((s) => s + 1);
      setProgress(0);
      setShowViewers(false);
    } else if (groupIdx + 1 < groups.length) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
      setProgress(0);
      setShowViewers(false);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((s) => s - 1);
      setProgress(0);
      setShowViewers(false);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
      setShowViewers(false);
    }
  };

  useEffect(() => {
    if (!currentStory) return;
    void recordStoryView(currentStory, currentUser);
  }, [currentStory?.id, currentUser]);

  useEffect(() => {
    if (!currentStory || paused || showViewers) return;
    const durationMs = currentStory.mediaType === 'video' ? 12000 : 5000;
    const stepMs = 50;
    const incrementPct = (stepMs / durationMs) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + incrementPct >= 100) {
          goNext();
          return 0;
        }
        return prev + incrementPct;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [currentStory?.id, paused, showViewers, groupIdx, storyIdx]);

  const handleOpenViewers = async () => {
    if (!currentStory || currentStory.authorId !== currentUser.uid) return;
    setShowViewers(true);
    setLoadingViewers(true);
    try {
      const list = await fetchStoryViewers(currentStory.id);
      setViewers(list);
    } catch {
      setViewers([]);
    } finally {
      setLoadingViewers(false);
    }
  };

  if (!currentGroup || !currentStory) return null;

  const isOwnStory = currentStory.authorId === currentUser.uid;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Story by ${currentGroup.authorUsername}`}
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-6"
    >
      <div className="relative w-full h-full sm:max-w-[420px] sm:max-h-[760px] sm:rounded-3xl overflow-hidden bg-[#111113] flex flex-col">
        {/* Top Progress Bars + Author */}
        <div className="absolute top-0 inset-x-0 z-20 p-3.5 bg-gradient-to-b from-black/75 to-transparent space-y-3">
          <div className="flex items-center gap-1.5">
            {currentGroup.stories.map((s, idx) => {
              const width =
                idx < storyIdx ? '100%' : idx === storyIdx ? `${progress}%` : '0%';
              return (
                <div
                  key={s.id}
                  className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    className="h-full bg-white transition-[width] duration-75"
                    style={{ width }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <MediaAvatar
                src={currentGroup.authorAvatarUrl}
                alt={currentGroup.authorUsername}
                username={currentGroup.authorUsername}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {currentGroup.authorUsername}
                </p>
                <p className="text-[11px] text-white/75 font-mono tabular-nums">
                  {formatRelativeTime(currentStory.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume story' : 'Pause story'}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Media */}
        <div className="relative flex-1 flex items-center justify-center bg-black">
          <ResilientMedia
            mediaType={currentStory.mediaType}
            mediaUrl={currentStory.mediaUrl}
            alt={currentStory.caption || 'Story'}
            autoPlay
            muted={false}
            className="w-full h-full object-cover"
          />

          {/* Tap Zones */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous story"
            className="absolute left-0 top-20 bottom-20 w-1/3 z-10 flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center">
              <ChevronLeft className="w-5 h-5" />
            </span>
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next story"
            className="absolute right-0 top-20 bottom-20 w-1/3 z-10 flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center">
              <ChevronRight className="w-5 h-5" />
            </span>
          </button>
        </div>

        {/* Bottom Caption & Author Viewer Insights */}
        <div className="absolute bottom-0 inset-x-0 z-20 p-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white space-y-2">
          {currentStory.caption && (
            <p className="text-sm text-white/95">{currentStory.caption}</p>
          )}
          {isOwnStory && (
            <button
              type="button"
              onClick={handleOpenViewers}
              className="inline-flex items-center gap-2 text-xs font-semibold text-white/90 hover:text-white py-1.5 cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span className="font-mono tabular-nums">
                Seen by {currentStory.viewsCount}
              </span>
            </button>
          )}
        </div>

        {/* Story Viewers Drawer */}
        {showViewers && isOwnStory && (
          <div className="absolute inset-x-0 bottom-0 z-30 bg-[#131316] text-white rounded-t-3xl p-5 max-h-[60%] flex flex-col border-t border-white/10">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-sm font-semibold">
                Story viewers ({viewers.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowViewers(false)}
                aria-label="Close viewers list"
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto pt-3 space-y-3">
              {loadingViewers ? (
                <p className="text-xs text-white/60">Loading viewers...</p>
              ) : viewers.length === 0 ? (
                <p className="text-xs text-white/60">
                  No one else has viewed this story yet.
                </p>
              ) : (
                viewers.map((v) => (
                  <div key={v.viewerId} className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <MediaAvatar
                        src={v.viewerAvatarUrl}
                        alt={v.viewerUsername}
                        username={v.viewerUsername}
                        size="sm"
                      />
                      <span className="text-sm font-medium">{v.viewerUsername}</span>
                    </div>
                    <span className="text-xs text-white/60 font-mono tabular-nums">
                      {formatRelativeTime(v.viewedAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
