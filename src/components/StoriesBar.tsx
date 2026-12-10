import { Plus } from 'lucide-react';
import type { StoryGroup, UserProfile } from '../types/vybex';
import { MediaAvatar } from './MediaAvatar';

export function StoriesBar({
  currentUser,
  storyGroups,
  onSelectGroup,
  onCreateStory,
}: {
  currentUser: UserProfile;
  storyGroups: StoryGroup[];
  onSelectGroup: (groupIndex: number) => void;
  onCreateStory: () => void;
}) {
  const myGroupIndex = storyGroups.findIndex((g) => g.authorId === currentUser.uid);

  return (
    <section
      aria-label="24-hour stories"
      className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-3.5"
    >
      <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
        {/* Add Story / Own Story */}
        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (myGroupIndex >= 0) {
                  onSelectGroup(myGroupIndex);
                } else {
                  onCreateStory();
                }
              }}
              aria-label={myGroupIndex >= 0 ? 'View your story' : 'Add your story'}
              className="cursor-pointer"
            >
              <MediaAvatar
                src={currentUser.avatarUrl}
                alt={currentUser.fullName}
                username={currentUser.username}
                size="lg"
                hasStoryRing={myGroupIndex >= 0}
              />
            </button>
            <button
              type="button"
              onClick={onCreateStory}
              aria-label="Upload a new story"
              className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#FF3B30] text-white flex items-center justify-center ring-2 ring-white dark:ring-[#131316] hover:bg-[#E0352B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-[11px] font-medium text-[#6B6B76] dark:text-[#9494A0] max-w-[64px] truncate">
            Your story
          </span>
        </div>

        {/* Other Creators' Stories */}
        {storyGroups.map((group, idx) => {
          if (group.authorId === currentUser.uid) return null;
          return (
            <button
              key={group.authorId}
              type="button"
              onClick={() => onSelectGroup(idx)}
              className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group"
            >
              <MediaAvatar
                src={group.authorAvatarUrl}
                alt={group.authorUsername}
                username={group.authorUsername}
                size="lg"
                hasStoryRing
              />
              <span className="text-[11px] font-medium text-[#111113] dark:text-[#F4F4F6] max-w-[64px] truncate group-hover:text-[#FF3B30] transition-colors">
                {group.authorUsername}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
