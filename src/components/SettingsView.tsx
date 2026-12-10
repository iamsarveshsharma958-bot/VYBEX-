import React, { useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserX,
} from 'lucide-react';
import { auth, firebaseProjectId } from '../lib/firebase';
import { updatePrivateSettings, updateUserProfile } from '../lib/vybexService';
import type { UserPrivateSettings, UserProfile } from '../types/vybex';
import { validatePassword } from '../utils/socialLogic';

export function SettingsView({
  currentUser,
  privateSettings,
  users,
  theme,
  onToggleTheme,
  onOpenProfile,
  onToast,
}: {
  currentUser: UserProfile;
  privateSettings: UserPrivateSettings | null;
  users: UserProfile[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenProfile: () => void;
  onToast: (msg: string) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  const [isPrivate, setIsPrivate] = useState(currentUser.isPrivate);
  const [allowMessagesFrom, setAllowMessagesFrom] = useState<'everyone' | 'following'>(
    privateSettings?.allowMessagesFrom ?? 'everyone'
  );
  const [showActivity, setShowActivity] = useState(
    privateSettings?.showActivityStatus ?? true
  );
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  const authUser = auth.currentUser;
  const hasPasswordProvider = authUser?.providerData.some(
    (p) => p.providerId === 'password'
  );

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    if (!authUser || !authUser.email) return;
    if (!currentPassword) return setPwError('Enter your current password.');
    const err = validatePassword(newPassword);
    if (err) return setPwError(err);

    setPwBusy(true);
    try {
      const cred = EmailAuthProvider.credential(authUser.email, currentPassword);
      await reauthenticateWithCredential(authUser, cred);
      await updatePassword(authUser, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      onToast('Password updated successfully.');
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : 'Unable to update password. Check your current password.'
      );
    } finally {
      setPwBusy(false);
    }
  };

  const handleSavePrivacy = async () => {
    setSavingPrivacy(true);
    try {
      await updateUserProfile(currentUser.uid, currentUser, {
        username: currentUser.username,
        fullName: currentUser.fullName,
        bio: currentUser.bio,
        avatarUrl: currentUser.avatarUrl,
        isPrivate,
      });
      await updatePrivateSettings(currentUser.uid, {
        email: privateSettings?.email ?? authUser?.email ?? '',
        allowMessagesFrom,
        showActivityStatus: showActivity,
        blockedUserIds: privateSettings?.blockedUserIds ?? [],
      });
      onToast('Privacy settings saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save privacy settings.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleUnblock = async (blockedUid: string) => {
    if (!privateSettings) return;
    const updated = privateSettings.blockedUserIds.filter((id) => id !== blockedUid);
    try {
      await updatePrivateSettings(currentUser.uid, {
        ...privateSettings,
        blockedUserIds: updated,
      });
      onToast('User unblocked.');
    } catch {
      onToast('Failed to unblock user.');
    }
  };

  const handleResendVerification = async () => {
    if (!authUser) return;
    try {
      await sendEmailVerification(authUser);
      onToast('Verification email sent.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send verification email.');
    }
  };

  const blockedUsers = users.filter((u) =>
    privateSettings?.blockedUserIds.includes(u.uid)
  );

  return (
    <div className="max-w-2xl mx-auto py-4 sm:py-6 px-4 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
          Manage account security, privacy controls, blocked accounts, and appearance.
        </p>
      </div>

      {/* Appearance & Profile Shortcut */}
      <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl divide-y divide-[#E5E5EA] dark:divide-[#232329]">
        <div className="p-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">Appearance</p>
            <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
              Switch between light and dark theme
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-4 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4" />
                Light Mode
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" />
                Dark Mode
              </>
            )}
          </button>
        </div>

        <div className="p-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold">Profile &amp; Bio</p>
            <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
              @{currentUser.username} · {privateSettings?.email || authUser?.email || ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenProfile}
            className="px-4 py-2 rounded-xl bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] text-xs font-semibold cursor-pointer"
          >
            Edit Profile
          </button>
        </div>

        {authUser && !authUser.emailVerified && (
          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Verify your email</p>
              <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
                Confirm {authUser.email} to secure your account
              </p>
            </div>
            <button
              type="button"
              onClick={handleResendVerification}
              className="px-3.5 py-2 rounded-xl border border-[#FF3B30] text-[#FF3B30] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Send link
            </button>
          </div>
        )}
      </section>

      {/* Privacy Settings */}
      <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#FF3B30]" />
          <h2 className="font-display text-base font-bold">Privacy Controls</h2>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium">Private account</p>
            <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
              Only followers can see your posts and reels on your profile
            </p>
          </div>
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="w-4 h-4 accent-[#FF3B30]"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium">Show online activity status</p>
            <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
              Let people you message see when you are active
            </p>
          </div>
          <input
            type="checkbox"
            checked={showActivity}
            onChange={(e) => setShowActivity(e.target.checked)}
            className="w-4 h-4 accent-[#FF3B30]"
          />
        </label>

        <div className="space-y-1.5">
          <label htmlFor="dm-privacy" className="block text-sm font-medium">
            Allow direct messages from
          </label>
          <select
            id="dm-privacy"
            value={allowMessagesFrom}
            onChange={(e) =>
              setAllowMessagesFrom(e.target.value as 'everyone' | 'following')
            }
            className="w-full h-10 px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm"
          >
            <option value="everyone">Everyone on VYBEX</option>
            <option value="following">Only people I follow</option>
          </select>
        </div>

        <button
          type="button"
          disabled={savingPrivacy}
          onClick={handleSavePrivacy}
          className="px-4 py-2 rounded-xl bg-[#FF3B30] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#E0352B] disabled:opacity-60 cursor-pointer"
        >
          {savingPrivacy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Save privacy settings
        </button>
      </section>

      {/* Change Password */}
      <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#FF3B30]" />
          <h2 className="font-display text-base font-bold">Change Password</h2>
        </div>

        {!hasPasswordProvider ? (
          <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
            Your account signs in with Google. Password security is managed through your Google Account settings.
          </p>
        ) : (
          <form onSubmit={handlePasswordChange} className="space-y-3">
            {pwError && (
              <p className="text-xs text-[#FF3B30] font-medium">{pwError}</p>
            )}
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              aria-label="Current password"
              className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 characters)"
              aria-label="New password"
              className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm"
            />
            <button
              type="submit"
              disabled={pwBusy}
              className="px-4 py-2 rounded-xl bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {pwBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Update password
            </button>
          </form>
        )}
      </section>

      {/* Blocked Users */}
      <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <UserX className="w-4 h-4 text-[#FF3B30]" />
          <h2 className="font-display text-base font-bold">Blocked Users</h2>
        </div>
        {blockedUsers.length === 0 ? (
          <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
            You have not blocked any users.
          </p>
        ) : (
          <div className="divide-y divide-[#E5E5EA] dark:divide-[#232329]">
            {blockedUsers.map((u) => (
              <div key={u.uid} className="py-2.5 flex items-center justify-between">
                <span className="text-sm font-medium">@{u.username}</span>
                <button
                  type="button"
                  onClick={() => void handleUnblock(u.uid)}
                  className="px-3 py-1 rounded-lg border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold cursor-pointer"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Firebase Project Reference */}
      <section className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-5 space-y-2 text-xs text-[#6B6B76] dark:text-[#9494A0]">
        <p className="font-semibold text-[#111113] dark:text-[#F4F4F6]">
          Connected Backend
        </p>
        <p>
          Firebase Project: <span className="font-mono">{firebaseProjectId}</span>
        </p>
        <p>
          To enable Email/Password login and Storage uploads on your Firebase project, enable Authentication → Email/Password and Storage in Firebase Console.
        </p>
      </section>

      {/* Logout */}
      <button
        type="button"
        onClick={() => void signOut(auth)}
        className="w-full h-11 rounded-xl border border-red-500/30 bg-red-500/10 text-[#FF3B30] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-red-500/15 cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        Log out of VYBEX
      </button>
    </div>
  );
}
