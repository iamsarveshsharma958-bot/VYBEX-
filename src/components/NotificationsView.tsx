import { AtSign, CheckCheck, Heart, MessageCircle, MessageSquare, UserPlus } from 'lucide-react';
import { markAllNotificationsRead, markNotificationRead } from '../lib/vybexService';
import type { NotificationItem, NotificationType } from '../types/vybex';
import { formatRelativeTime } from '../utils/socialLogic';
import { MediaAvatar } from './MediaAvatar';

function NotificationIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case 'like':
      return <Heart className="w-4 h-4 text-[#FF3B30] fill-current" />;
    case 'comment':
      return <MessageCircle className="w-4 h-4 text-sky-500" />;
    case 'follow':
      return <UserPlus className="w-4 h-4 text-emerald-500" />;
    case 'mention':
      return <AtSign className="w-4 h-4 text-amber-500" />;
    case 'message':
      return <MessageSquare className="w-4 h-4 text-[#FF3B30]" />;
  }
}

export function NotificationsView({
  notifications,
  onSelectNotification,
}: {
  notifications: NotificationItem[];
  onSelectNotification: (notif: NotificationItem) => void;
}) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="max-w-2xl mx-auto py-4 sm:py-6 px-4 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
            Real-time followers, likes, comments, mentions, and direct messages.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead(notifications)}
            className="px-3.5 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#232329] bg-white dark:bg-[#131316] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] cursor-pointer whitespace-nowrap"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] p-12 text-center text-sm text-[#6B6B76] dark:text-[#9494A0]">
          You are all caught up. Activity on your posts and profile will appear here live.
        </div>
      ) : (
        <div className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl divide-y divide-[#E5E5EA] dark:divide-[#232329] overflow-hidden">
          {notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (!n.isRead) void markNotificationRead(n.id);
                onSelectNotification(n);
              }}
              className={`w-full px-4 py-3.5 flex items-center gap-3.5 text-left transition-colors cursor-pointer ${
                !n.isRead
                  ? 'bg-[#FF3B30]/[0.04] hover:bg-[#FF3B30]/[0.08]'
                  : 'hover:bg-[#FAFAFA] dark:hover:bg-[#18181D]'
              }`}
            >
              <MediaAvatar
                src={n.actorAvatarUrl}
                alt={n.actorUsername}
                username={n.actorUsername}
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm leading-snug">{n.previewText}</p>
                <span className="text-[11px] text-[#6B6B76] dark:text-[#9494A0] font-mono tabular-nums">
                  {formatRelativeTime(n.createdAt)}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <NotificationIcon type={n.type} />
                {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#FF3B30]" />}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
