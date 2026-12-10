import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Compass,
  Film,
  Home,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  PlusSquare,
  Settings,
  Shield,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  fetchPrivateSettings,
  mapPostDoc,
  mapStoryDoc,
  mapUserDoc,
  seedStarterShowcase,
  toMillis,
  toggleFollow,
  updatePrivateSettings,
  updateUserPresence,
} from './lib/vybexService';
import type {
  AppTab,
  NotificationItem,
  PostItem,
  StoryItem,
  UserPrivateSettings,
  UserProfile,
} from './types/vybex';
import {
  computeExploreSearch,
  filterFeedPosts,
  formatCompactCount,
  groupActiveStoriesByAuthor,
} from './utils/socialLogic';
import { AuthScreen } from './components/AuthScreen';
import { MediaAvatar } from './components/MediaAvatar';
import { PostCard } from './components/PostCard';
import { StoriesBar } from './components/StoriesBar';
import { StoryViewerModal } from './components/StoryViewerModal';
import { CreateView } from './components/CreateView';
import { ReelsView } from './components/ReelsView';
import { ExploreView } from './components/ExploreView';
import { ProfileView } from './components/ProfileView';
import { MessagesView } from './components/MessagesView';
import { NotificationsView } from './components/NotificationsView';
import { SettingsView } from './components/SettingsView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ReportModal } from './components/ReportModal';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('vybex-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('vybex-theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  // Auth Readiness Gate
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [pendingOnboardingUser, setPendingOnboardingUser] = useState<User | null>(null);
  const [privateSettings, setPrivateSettings] = useState<UserPrivateSettings | null>(null);

  // App Navigation State
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [feedMode, setFeedMode] = useState<'discover' | 'following'>('discover');
  const [createInitialMode, setCreateInitialMode] = useState<'post' | 'reel' | 'story'>('post');
  const [viewedProfileUid, setViewedProfileUid] = useState<string | null>(null);
  const [exploreQuery, setExploreQuery] = useState('');
  const [dmTargetUid, setDmTargetUid] = useState<string | null>(null);
  const [storyModalGroupIdx, setStoryModalGroupIdx] = useState<number | null>(null);

  // Core Data Collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(new Set());
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [feedLimit, setFeedLimit] = useState(12);
  const [seeding, setSeeding] = useState(false);
  const [seedAlreadyDone, setSeedAlreadyDone] = useState(false);

  // Report Modal & Toast
  const [reportTarget, setReportTarget] = useState<{
    type: 'post' | 'user';
    id: string;
    ownerId: string;
    label: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Auth subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setCurrentUser(null);
        setPendingOnboardingUser(null);
        setPrivateSettings(null);
        setAuthReady(true);
        return;
      }

      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (!userSnap.exists()) {
          setCurrentUser(null);
          setPendingOnboardingUser(user);
        } else {
          setCurrentUser(mapUserDoc(user.uid, userSnap.data() as Record<string, unknown>));
          setPendingOnboardingUser(null);
          const priv = await fetchPrivateSettings(user.uid);
          setPrivateSettings(priv);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Presence lifecycle
  useEffect(() => {
    if (!currentUser) return;
    if (privateSettings?.showActivityStatus !== false) {
      void updateUserPresence(currentUser.uid, true);
    }
    const handleUnload = () => {
      void updateUserPresence(currentUser.uid, false);
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [currentUser?.uid, privateSettings?.showActivityStatus]);

  // Real-time Firestore listeners (strictly gated on authReady && currentUser)
  useEffect(() => {
    if (!authReady || !currentUser) return;
    const uid = currentUser.uid;

    // 1. Current user doc live updates
    const unsubMe = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setCurrentUser(mapUserDoc(uid, snap.data() as Record<string, unknown>));
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    // 2. Private settings live updates
    const unsubPriv = onSnapshot(
      doc(db, 'users', uid, 'private', 'settings'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setPrivateSettings({
            email: String(d.email ?? ''),
            allowMessagesFrom: d.allowMessagesFrom === 'following' ? 'following' : 'everyone',
            showActivityStatus: Boolean(d.showActivityStatus ?? true),
            blockedUserIds: Array.isArray(d.blockedUserIds) ? d.blockedUserIds.map(String) : [],
            updatedAt: toMillis(d.updatedAt),
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/settings`)
    );

    // 3. Users directory
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), where('status', 'in', ['active', 'suspended']), limit(60)),
      (snap) => {
        setUsers(
          snap.docs.map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    // 4. Posts & Reels
    const unsubPosts = onSnapshot(
      query(
        collection(db, 'posts'),
        where('status', 'in', ['active', 'removed']),
        limit(80)
      ),
      (snap) => {
        setPosts(
          snap.docs
            .map((d) => mapPostDoc(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => b.createdAt - a.createdAt)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
    );

    // 5. Stories
    const unsubStories = onSnapshot(
      query(
        collection(db, 'stories'),
        where('mediaType', 'in', ['image', 'video']),
        limit(50)
      ),
      (snap) => {
        setStories(
          snap.docs
            .map((d) => mapStoryDoc(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => b.createdAt - a.createdAt)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
    );

    // 6. Following list
    const unsubFollows = onSnapshot(
      query(collection(db, 'follows'), where('followerId', '==', uid), limit(200)),
      (snap) => {
        setFollowingIds(snap.docs.map((d) => String(d.data().followingId)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'follows')
    );

    // 7. Owner-only bookmarks
    const unsubBookmarks = onSnapshot(
      query(collection(db, 'users', uid, 'bookmarks'), where('userId', '==', uid), limit(200)),
      (snap) => {
        setSavedPostIds(new Set(snap.docs.map((d) => String(d.data().postId))));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/bookmarks`)
    );

    // 8. Real-time notifications
    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientId', '==', uid),
        limit(50)
      ),
      (snap) => {
        setNotifications(
          snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                recipientId: String(data.recipientId),
                actorId: String(data.actorId),
                actorUsername: String(data.actorUsername),
                actorAvatarUrl: String(data.actorAvatarUrl ?? ''),
                type: data.type as NotificationItem['type'],
                entityId: String(data.entityId),
                previewText: String(data.previewText ?? ''),
                isRead: Boolean(data.isRead),
                createdAt: toMillis(data.createdAt),
              };
            })
            .sort((a, b) => b.createdAt - a.createdAt)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    getDoc(doc(db, 'meta', 'seeded'))
      .then((s) => setSeedAlreadyDone(s.exists()))
      .catch(() => {});

    return () => {
      unsubMe();
      unsubPriv();
      unsubUsers();
      unsubPosts();
      unsubStories();
      unsubFollows();
      unsubBookmarks();
      unsubNotifs();
    };
  }, [authReady, currentUser?.uid]);

  const blockedIds = privateSettings?.blockedUserIds ?? [];

  const homeFeedPosts = useMemo(() => {
    if (!currentUser) return [];
    return filterFeedPosts(posts, followingIds, blockedIds, currentUser.uid, feedMode);
  }, [posts, followingIds, blockedIds, currentUser, feedMode]);

  const visibleHomePosts = useMemo(
    () => homeFeedPosts.slice(0, feedLimit),
    [homeFeedPosts, feedLimit]
  );

  // Infinite scroll observer
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && visibleHomePosts.length < homeFeedPosts.length) {
          setFeedLimit((prev) => prev + 10);
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleHomePosts.length, homeFeedPosts.length, activeTab]);

  const activeStoryGroups = useMemo(
    () => groupActiveStoriesByAuthor(stories, blockedIds),
    [stories, blockedIds]
  );

  const reels = useMemo(() => {
    const blocked = new Set(blockedIds);
    return posts
      .filter((p) => p.status === 'active' && p.kind === 'reel' && !blocked.has(p.authorId))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [posts, blockedIds]);

  const trendingTags = useMemo(
    () => computeExploreSearch(posts, users, '', blockedIds).trendingHashtags.slice(0, 6),
    [posts, users, blockedIds]
  );

  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  // Initial loading gate
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#0A0A0C]">
        <div className="flex flex-col items-center gap-3">
          <span className="font-display text-2xl font-bold tracking-tight">VYBEX</span>
          <Loader2 className="w-5 h-5 animate-spin text-[#FF3B30]" />
        </div>
      </div>
    );
  }

  // Unauthenticated or Onboarding
  if (!authUser || !currentUser) {
    return (
      <AuthScreen
        pendingOnboardingUser={pendingOnboardingUser}
        onProfileReady={(profile) => {
          setCurrentUser(profile);
          setPendingOnboardingUser(null);
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  // Suspended Guard
  if (currentUser.status === 'suspended') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#0A0A0C] p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#FF3B30]">
            Account Suspended
          </h1>
          <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
            Your VYBEX account (@{currentUser.username}) has been suspended by a moderator for violating community guidelines.
          </p>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="px-5 py-2.5 rounded-xl bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] text-sm font-semibold cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const openProfile = (uid: string) => {
    setViewedProfileUid(uid === currentUser.uid ? null : uid);
    setActiveTab('profile');
  };

  const openExploreSearch = (tagOrUser: string) => {
    setExploreQuery(tagOrUser);
    setActiveTab('explore');
  };

  const openCreate = (mode: 'post' | 'reel' | 'story' = 'post') => {
    setCreateInitialMode(mode);
    setActiveTab('create');
  };

  const handleBlockToggle = async (targetUid: string) => {
    if (!privateSettings) return;
    const isBlocked = privateSettings.blockedUserIds.includes(targetUid);
    const next = isBlocked
      ? privateSettings.blockedUserIds.filter((id) => id !== targetUid)
      : [...privateSettings.blockedUserIds, targetUid];
    try {
      await updatePrivateSettings(currentUser.uid, {
        ...privateSettings,
        blockedUserIds: next,
      });
      showToast(isBlocked ? 'User unblocked.' : 'User blocked.');
      if (!isBlocked) setActiveTab('home');
    } catch {
      showToast('Could not update block list.');
    }
  };

  const handleSeedShowcase = async () => {
    setSeeding(true);
    try {
      const created = await seedStarterShowcase(currentUser);
      setSeedAlreadyDone(true);
      showToast(
        created
          ? 'Starter showcase posts and story added.'
          : 'Showcase posts were already initialized.'
      );
    } catch {
      showToast('Could not initialize starter posts.');
    } finally {
      setSeeding(false);
    }
  };

  const activeProfile =
    (viewedProfileUid ? users.find((u) => u.uid === viewedProfileUid) : null) ??
    currentUser;

  const suggestedCreators = users
    .filter(
      (u) =>
        u.uid !== currentUser.uid &&
        u.status === 'active' &&
        !blockedIds.includes(u.uid) &&
        !followingIds.includes(u.uid)
    )
    .slice(0, 4);

  const desktopNavItems: Array<{
    id: AppTab;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'create', label: 'Create', icon: PlusSquare },
    { id: 'reels', label: 'Reels', icon: Film },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifsCount },
    { id: 'profile', label: 'Profile', icon: UserIcon },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(currentUser.role === 'admin'
      ? [{ id: 'admin' as AppTab, label: 'Admin', icon: Shield }]
      : []),
  ];

  const bottomNavItems: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'create', label: 'Create', icon: PlusSquare },
    { id: 'reels', label: 'Reels', icon: Film },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0A0A0C] text-[#111113] dark:text-[#F4F4F6] flex flex-col md:flex-row">
      {/* Desktop / Tablet Left Navigation Rail */}
      <aside className="hidden md:flex md:flex-col md:w-20 lg:w-60 shrink-0 sticky top-0 h-screen border-r border-[#E5E5EA] dark:border-[#232329] bg-white dark:bg-[#131316] p-3 lg:p-5 justify-between">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => {
              setViewedProfileUid(null);
              setActiveTab('home');
            }}
            className="flex items-center gap-2.5 px-2.5 py-1 cursor-pointer"
          >
            <span className="font-display text-2xl font-bold tracking-tight hidden lg:inline">
              VYBEX
            </span>
            <span className="font-display text-xl font-bold lg:hidden mx-auto">V</span>
          </button>

          <nav aria-label="Main navigation" className="space-y-1">
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id &&
                (item.id !== 'profile' || viewedProfileUid === null);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'profile') setViewedProfileUid(null);
                    if (item.id === 'create') setCreateInitialMode('post');
                    setActiveTab(item.id);
                  }}
                  aria-label={item.label}
                  className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-center lg:justify-start gap-3.5 text-sm transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] font-semibold'
                      : 'text-[#6B6B76] dark:text-[#9494A0] hover:bg-[#F4F4F6] dark:hover:bg-[#1C1C21] hover:text-[#111113] dark:hover:text-white font-medium'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FF3B30] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    ) : null}
                  </div>
                  <span className="hidden lg:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1.5 pt-4 border-t border-[#E5E5EA] dark:border-[#232329]">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-center lg:justify-start gap-3 text-sm font-medium text-[#6B6B76] dark:text-[#9494A0] hover:bg-[#F4F4F6] dark:hover:bg-[#1C1C21] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            <span className="hidden lg:inline">
              {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void signOut(auth)}
            aria-label="Log out"
            className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-center lg:justify-start gap-3 text-sm font-medium text-[#FF3B30] hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span className="hidden lg:inline">Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar (52px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] px-4 bg-white/90 dark:bg-[#131316]/90 backdrop-blur-md border-b border-[#E5E5EA] dark:border-[#232329] flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="font-display text-xl font-bold tracking-tight cursor-pointer"
        >
          VYBEX
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            aria-label="Notifications"
            className="relative w-11 h-11 flex items-center justify-center rounded-xl hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {unreadNotifsCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#FF3B30]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('messages')}
            aria-label="Messages"
            className="w-11 h-11 flex items-center justify-center rounded-xl hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] cursor-pointer"
          >
            <MessageSquare className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 pb-20 md:pb-6">
        {activeTab === 'home' && (
          <div className="max-w-5xl mx-auto py-4 sm:py-6 px-4 grid grid-cols-1 xl:grid-cols-12 gap-8">
            {/* Center Feed */}
            <div className="xl:col-span-8 max-w-[600px] w-full mx-auto space-y-5">
              {/* Stories Tray */}
              <StoriesBar
                currentUser={currentUser}
                storyGroups={activeStoryGroups}
                onSelectGroup={(idx) => setStoryModalGroupIdx(idx)}
                onCreateStory={() => openCreate('story')}
              />

              {/* Feed Mode Switcher */}
              <div className="flex items-center justify-between">
                <div
                  role="tablist"
                  aria-label="Feed filter"
                  className="inline-flex items-center p-1 rounded-xl bg-[#ECECF0] dark:bg-[#1A1A1F]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={feedMode === 'discover'}
                    onClick={() => setFeedMode('discover')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      feedMode === 'discover'
                        ? 'bg-white dark:bg-[#2A2A32] text-[#111113] dark:text-white shadow-sm'
                        : 'text-[#6B6B76] dark:text-[#9494A0]'
                    }`}
                  >
                    For You
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={feedMode === 'following'}
                    onClick={() => setFeedMode('following')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      feedMode === 'following'
                        ? 'bg-white dark:bg-[#2A2A32] text-[#111113] dark:text-white shadow-sm'
                        : 'text-[#6B6B76] dark:text-[#9494A0]'
                    }`}
                  >
                    Following
                  </button>
                </div>

                {currentUser.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('admin')}
                    className="text-xs font-semibold text-[#FF3B30] hover:underline cursor-pointer"
                  >
                    Admin Console
                  </button>
                )}
              </div>

              {/* Posts Feed */}
              {visibleHomePosts.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] p-10 text-center space-y-4">
                  <h2 className="font-display text-xl font-bold">
                    {feedMode === 'following'
                      ? 'Your following feed is quiet'
                      : 'Start your VYBEX feed'}
                  </h2>
                  <p className="text-sm text-[#6B6B76] dark:text-[#9494A0] max-w-sm mx-auto">
                    {feedMode === 'following'
                      ? 'Follow creators in Explore or switch to For You to discover posts across the platform.'
                      : 'Create your first post or add starter photography showcase posts to test likes, comments, and bookmarks.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => openCreate('post')}
                      className="px-4 py-2.5 rounded-xl bg-[#FF3B30] text-white text-xs font-semibold cursor-pointer"
                    >
                      Create first post
                    </button>
                    {!seedAlreadyDone && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={() => void handleSeedShowcase()}
                        className="px-4 py-2.5 rounded-xl border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#FF3B30]" />
                        {seeding ? 'Adding showcase...' : 'Add starter showcase posts'}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {visibleHomePosts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      currentUser={currentUser}
                      isFollowingAuthor={followingIds.includes(post.authorId)}
                      isSaved={savedPostIds.has(post.id)}
                      onOpenProfile={openProfile}
                      onSearchTag={openExploreSearch}
                      onReportPost={(p) =>
                        setReportTarget({
                          type: 'post',
                          id: p.id,
                          ownerId: p.authorId,
                          label: `@${p.authorUsername}'s post`,
                        })
                      }
                      onNotifyToast={showToast}
                    />
                  ))}
                  <div ref={loadMoreRef} className="h-4" />
                </div>
              )}
            </div>

            {/* Desktop Right Discovery Rail */}
            <aside className="hidden xl:block xl:col-span-4 space-y-6">
              <div className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-4 space-y-4">
                <button
                  type="button"
                  onClick={() => openProfile(currentUser.uid)}
                  className="w-full flex items-center gap-3 text-left cursor-pointer"
                >
                  <MediaAvatar
                    src={currentUser.avatarUrl}
                    alt={currentUser.fullName}
                    username={currentUser.username}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">@{currentUser.username}</p>
                    <p className="text-xs text-[#6B6B76] dark:text-[#9494A0] truncate">
                      {currentUser.fullName}
                    </p>
                  </div>
                </button>
                <div className="grid grid-cols-3 pt-2 border-t border-[#E5E5EA] dark:border-[#232329] text-center text-xs">
                  <div>
                    <p className="font-mono tabular-nums font-bold">
                      {formatCompactCount(currentUser.postsCount)}
                    </p>
                    <p className="text-[#6B6B76] dark:text-[#9494A0]">Posts</p>
                  </div>
                  <div>
                    <p className="font-mono tabular-nums font-bold">
                      {formatCompactCount(currentUser.followersCount)}
                    </p>
                    <p className="text-[#6B6B76] dark:text-[#9494A0]">Followers</p>
                  </div>
                  <div>
                    <p className="font-mono tabular-nums font-bold">
                      {formatCompactCount(currentUser.followingCount)}
                    </p>
                    <p className="text-[#6B6B76] dark:text-[#9494A0]">Following</p>
                  </div>
                </div>
              </div>

              {suggestedCreators.length > 0 && (
                <div className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold text-[#6B6B76] dark:text-[#9494A0]">
                      Suggested Creators
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('explore')}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                    >
                      See all
                    </button>
                  </div>
                  <div className="space-y-3">
                    {suggestedCreators.map((u) => (
                      <div key={u.uid} className="flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => openProfile(u.uid)}
                          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                        >
                          <MediaAvatar
                            src={u.avatarUrl}
                            alt={u.fullName}
                            username={u.username}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">@{u.username}</p>
                            <p className="text-[11px] text-[#6B6B76] dark:text-[#9494A0] truncate">
                              {u.fullName}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleFollow(currentUser, u.uid, false)}
                          className="text-xs font-semibold text-[#FF3B30] hover:underline shrink-0 cursor-pointer"
                        >
                          Follow
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {trendingTags.length > 0 && (
                <div className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-4 space-y-2.5">
                  <h2 className="text-xs font-bold text-[#6B6B76] dark:text-[#9494A0]">
                    Trending Hashtags
                  </h2>
                  <div className="space-y-1.5">
                    {trendingTags.map((t) => (
                      <button
                        key={t.tag}
                        type="button"
                        onClick={() => openExploreSearch(`#${t.tag}`)}
                        className="w-full flex items-center justify-between py-1 text-xs hover:text-[#FF3B30] transition-colors cursor-pointer"
                      >
                        <span className="font-semibold">#{t.tag}</span>
                        <span className="font-mono tabular-nums text-[#6B6B76] dark:text-[#9494A0]">
                          {t.count} posts
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}

        {activeTab === 'explore' && (
          <ExploreView
            posts={posts}
            users={users}
            currentUser={currentUser}
            followingIds={followingIds}
            blockedIds={blockedIds}
            savedPostIds={savedPostIds}
            initialQuery={exploreQuery}
            onOpenProfile={openProfile}
            onOpenReels={() => setActiveTab('reels')}
            onReportPost={(p) =>
              setReportTarget({
                type: 'post',
                id: p.id,
                ownerId: p.authorId,
                label: `@${p.authorUsername}'s post`,
              })
            }
            onToast={showToast}
          />
        )}

        {activeTab === 'create' && (
          <CreateView
            currentUser={currentUser}
            allUsers={users}
            initialMode={createInitialMode}
            onPublished={(kind) => {
              showToast(
                kind === 'story'
                  ? 'Story published for 24 hours.'
                  : `${kind === 'reel' ? 'Reel' : 'Post'} published.`
              );
              setActiveTab(kind === 'reel' ? 'reels' : 'home');
            }}
          />
        )}

        {activeTab === 'reels' && (
          <ReelsView
            reels={reels}
            currentUser={currentUser}
            followingIds={followingIds}
            savedPostIds={savedPostIds}
            onCreateReel={() => openCreate('reel')}
            onOpenProfile={openProfile}
            onReportPost={(p) =>
              setReportTarget({
                type: 'post',
                id: p.id,
                ownerId: p.authorId,
                label: `@${p.authorUsername}'s reel`,
              })
            }
            onSearchTag={openExploreSearch}
            onToast={showToast}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={activeProfile}
            currentUser={currentUser}
            posts={posts}
            savedPostIds={savedPostIds}
            followingIds={followingIds}
            blockedIds={blockedIds}
            onOpenSettings={() => setActiveTab('settings')}
            onStartMessage={(targetUid) => {
              setDmTargetUid(targetUid);
              setActiveTab('messages');
            }}
            onBlockUser={(uid) => void handleBlockToggle(uid)}
            onReportUser={(target) =>
              setReportTarget({
                type: 'user',
                id: target.uid,
                ownerId: target.uid,
                label: `@${target.username}`,
              })
            }
            onReportPost={(p) =>
              setReportTarget({
                type: 'post',
                id: p.id,
                ownerId: p.authorId,
                label: `@${p.authorUsername}'s post`,
              })
            }
            onOpenProfile={openProfile}
            onSearchTag={openExploreSearch}
            onToast={showToast}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView
            currentUser={currentUser}
            users={users}
            blockedIds={blockedIds}
            initialTargetUid={dmTargetUid}
            onToast={showToast}
          />
        )}

        {activeTab === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            onSelectNotification={(n) => {
              if (n.type === 'message') {
                setActiveTab('messages');
              } else if (n.type === 'follow') {
                openProfile(n.actorId);
              } else {
                setActiveTab('home');
              }
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            currentUser={currentUser}
            privateSettings={privateSettings}
            users={users}
            theme={theme}
            onToggleTheme={toggleTheme}
            onOpenProfile={() => openProfile(currentUser.uid)}
            onToast={showToast}
          />
        )}

        {activeTab === 'admin' && (
          <AdminDashboardView
            currentUser={currentUser}
            users={users}
            posts={posts}
            onToast={showToast}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (Home | Explore | Create | Reels | Profile) */}
      <nav
        aria-label="Bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-white/95 dark:bg-[#131316]/95 backdrop-blur-md border-t border-[#E5E5EA] dark:border-[#232329] grid grid-cols-5 items-center"
      >
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'profile') setViewedProfileUid(null);
                if (item.id === 'create') setCreateInitialMode('post');
                setActiveTab(item.id);
              }}
              aria-label={item.label}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#FF3B30] font-semibold'
                  : 'text-[#6B6B76] dark:text-[#9494A0]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Story Viewer Modal */}
      {storyModalGroupIdx !== null && activeStoryGroups[storyModalGroupIdx] && (
        <StoryViewerModal
          groups={activeStoryGroups}
          initialGroupIndex={storyModalGroupIdx}
          currentUser={currentUser}
          onClose={() => setStoryModalGroupIdx(null)}
        />
      )}

      {/* Report Modal */}
      {reportTarget && (
        <ReportModal
          reporterId={currentUser.uid}
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          targetOwnerId={reportTarget.ownerId}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => {
            setReportTarget(null);
            showToast('Report submitted to moderation team.');
          }}
        />
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] text-xs font-semibold shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
