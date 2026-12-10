import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  adminRemovePost,
  adminResolveReport,
  adminUpdateUserStatus,
  toMillis,
} from '../lib/vybexService';
import type { PostItem, ReportItem, UserProfile } from '../types/vybex';
import {
  computePlatformAnalytics,
  formatCompactCount,
  formatRelativeTime,
} from '../utils/socialLogic';
import { MediaAvatar } from './MediaAvatar';

export function AdminDashboardView({
  currentUser,
  users,
  posts,
  onToast,
}: {
  currentUser: UserProfile;
  users: UserProfile[];
  posts: PostItem[];
  onToast: (msg: string) => void;
}) {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [tab, setTab] = useState<'reports' | 'users' | 'content'>('reports');
  const [userSearch, setUserSearch] = useState('');

  useEffect(() => {
    if (currentUser.role !== 'admin') return;
    const q = query(
      collection(db, 'reports'),
      where('status', 'in', ['open', 'resolved', 'dismissed']),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setReports(
          snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                reporterId: String(data.reporterId),
                targetType: (data.targetType === 'user' ? 'user' : 'post') as 'post' | 'user',
                targetId: String(data.targetId),
                targetOwnerId: String(data.targetOwnerId),
                reason: String(data.reason),
                status: (data.status === 'resolved' || data.status === 'dismissed'
                  ? data.status
                  : 'open') as ReportItem['status'],
                resolvedBy: String(data.resolvedBy ?? ''),
                createdAt: toMillis(data.createdAt),
                updatedAt: toMillis(data.updatedAt),
              };
            })
            .sort((a, b) => b.createdAt - a.createdAt)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );
    return unsub;
  }, [currentUser.role]);

  const analytics = useMemo(
    () => computePlatformAnalytics(users, posts, reports),
    [users, posts, reports]
  );

  if (currentUser.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto py-16 px-6 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-[#FF3B30] mx-auto" />
        <h1 className="font-display text-2xl font-bold">Admin access required</h1>
        <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
          This workspace is restricted to verified platform administrators.
        </p>
      </div>
    );
  }

  const filteredUsers = users.filter(
    (u) =>
      u.username.includes(userSearch.trim().toLowerCase()) ||
      u.fullName.toLowerCase().includes(userSearch.trim().toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto py-4 sm:py-6 px-4 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Admin Moderation Console
          </h1>
          <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
            Monitor platform health, review reported content, and manage user accounts.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Admin sections"
          className="inline-flex items-center p-1 rounded-xl bg-[#ECECF0] dark:bg-[#1A1A1F] self-start"
        >
          {(
            [
              { id: 'reports', label: `Reports (${analytics.openReports})` },
              { id: 'users', label: `Users (${analytics.totalUsers})` },
              { id: 'content', label: `Content (${posts.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-[#2A2A32] text-[#111113] dark:text-white shadow-sm'
                  : 'text-[#6B6B76] dark:text-[#9494A0]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Registered Users',
            value: formatCompactCount(analytics.totalUsers),
            sub: `${analytics.suspendedUsers} suspended`,
          },
          {
            label: 'Active Posts & Reels',
            value: formatCompactCount(analytics.activePosts + analytics.activeReels),
            sub: `${analytics.activeReels} reels · ${analytics.removedContent} removed`,
          },
          {
            label: 'Total Engagements',
            value: formatCompactCount(analytics.totalEngagement),
            sub: 'Likes, comments & shares',
          },
          {
            label: 'Open Reports',
            value: formatCompactCount(analytics.openReports),
            sub: 'Pending moderation review',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-4 space-y-1"
          >
            <p className="text-xs font-medium text-[#6B6B76] dark:text-[#9494A0]">
              {stat.label}
            </p>
            <p className="font-mono tabular-nums text-2xl font-bold">{stat.value}</p>
            <p className="text-[11px] text-[#6B6B76] dark:text-[#9494A0]">{stat.sub}</p>
          </div>
        ))}
      </div>

      {/* Reports Queue */}
      {tab === 'reports' && (
        <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl overflow-hidden">
          {reports.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6B6B76] dark:text-[#9494A0]">
              No reports submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5EA] dark:divide-[#232329]">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold uppercase tracking-wide text-[#FF3B30]">
                        {rep.targetType}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[#6B6B76]">
                        {formatRelativeTime(rep.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium capitalize">{rep.status}</span>
                    </div>
                    <p className="text-sm font-medium">{rep.reason}</p>
                    <p className="text-xs text-[#6B6B76] dark:text-[#9494A0] font-mono truncate">
                      Target ID: {rep.targetId}
                    </p>
                  </div>

                  {rep.status === 'open' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void adminResolveReport(rep, currentUser.uid, 'resolved', true)
                            .then(() => onToast('Action enforced and report resolved.'))
                            .catch(() => onToast('Failed to resolve report.'));
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#FF3B30] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {rep.targetType === 'post' ? 'Remove Post' : 'Suspend User'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void adminResolveReport(rep, currentUser.uid, 'dismissed', false)
                            .then(() => onToast('Report dismissed.'))
                            .catch(() => onToast('Failed to dismiss report.'));
                        }}
                        className="px-3.5 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Users Table */}
      {tab === 'users' && (
        <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E5E5EA] dark:border-[#232329] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Users className="w-4 h-4" />
              Registered Accounts
            </div>
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Filter users..."
              className="h-9 px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-xs w-52"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E5EA] dark:border-[#232329] text-xs text-[#6B6B76] dark:text-[#9494A0]">
                <tr>
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Posts</th>
                  <th className="py-3 px-4 font-semibold text-right">Followers</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5EA] dark:divide-[#232329]">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-[#FAFAFA] dark:hover:bg-[#18181D]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <MediaAvatar
                          src={u.avatarUrl}
                          alt={u.fullName}
                          username={u.username}
                          size="xs"
                        />
                        <div>
                          <p className="font-semibold text-xs">@{u.username}</p>
                          <p className="text-[11px] text-[#6B6B76] dark:text-[#9494A0]">
                            {u.fullName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs capitalize">{u.role}</td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          u.status === 'suspended'
                            ? 'text-[#FF3B30] font-semibold'
                            : 'text-emerald-600 dark:text-emerald-400 font-medium'
                        }
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {u.postsCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {u.followersCount}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {u.uid !== currentUser.uid && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = u.status === 'active' ? 'suspended' : 'active';
                            void adminUpdateUserStatus(u.uid, next)
                              .then(() =>
                                onToast(
                                  next === 'suspended'
                                    ? `@${u.username} suspended.`
                                    : `@${u.username} reactivated.`
                                )
                              )
                              .catch(() => onToast('Failed to update user status.'));
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold inline-flex items-center gap-1 hover:border-[#FF3B30] cursor-pointer"
                        >
                          {u.status === 'active' ? (
                            <>
                              <Ban className="w-3 h-3 text-[#FF3B30]" />
                              Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3 h-3 text-emerald-500" />
                              Reactivate
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Content Moderation */}
      {tab === 'content' && (
        <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl divide-y divide-[#E5E5EA] dark:divide-[#232329]">
          {posts.map((p) => (
            <div
              key={p.id}
              className="p-4 flex items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold">
                  @{p.authorUsername} · {p.kind} ·{' '}
                  <span className={p.status === 'removed' ? 'text-[#FF3B30]' : ''}>
                    {p.status}
                  </span>
                </p>
                <p className="text-sm truncate">{p.caption || 'Media post'}</p>
              </div>
              {p.status === 'active' && (
                <button
                  type="button"
                  onClick={() => {
                    void adminRemovePost(p.id)
                      .then(() => onToast('Post removed by moderator.'))
                      .catch(() => onToast('Could not remove post.'));
                  }}
                  className="px-3 py-1.5 rounded-xl bg-red-500/10 text-[#FF3B30] text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
