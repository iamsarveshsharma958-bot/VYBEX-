import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { ArrowRight, Eye, EyeOff, Loader2, Moon, Sun, Upload, UserCheck } from 'lucide-react';
import { auth, firebaseProjectId, uploadMediaFile } from '../lib/firebase';
import { checkUsernameAvailable, createUserProfileAndSettings } from '../lib/vybexService';
import {
  normalizeUsername,
  validateBio,
  validateEmail,
  validateFullName,
  validateMediaFile,
  validatePassword,
  validateUsername,
} from '../utils/socialLogic';
import type { UserProfile } from '../types/vybex';

type AuthMode = 'login' | 'signup' | 'forgot' | 'onboarding';

export function AuthScreen({
  pendingOnboardingUser,
  onProfileReady,
  theme,
  onToggleTheme,
}: {
  pendingOnboardingUser: User | null;
  onProfileReady: (profile: UserProfile) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>(
    pendingOnboardingUser ? 'onboarding' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState(pendingOnboardingUser?.displayName || '');
  const [bio, setBio] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(
    pendingOnboardingUser?.photoURL || ''
  );

  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [needsEmailProviderSetup, setNeedsEmailProviderSetup] = useState(false);

  const activeMode = pendingOnboardingUser ? 'onboarding' : mode;

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateMediaFile(file, 'image');
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const emailErr = validateEmail(email);
    if (emailErr) return setError(emailErr);
    const passErr = validatePassword(password);
    if (passErr) return setError(passErr);

    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      if (msg.includes('operation-not-allowed')) {
        setNeedsEmailProviderSetup(true);
        setError('Email/Password sign-in is not enabled yet in Firebase Console.');
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
        setError('Invalid email or password. Please check your credentials.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const emailErr = validateEmail(email);
    if (emailErr) return setError(emailErr);
    const passErr = validatePassword(password);
    if (passErr) return setError(passErr);
    const userErr = validateUsername(username);
    if (userErr) return setError(userErr);
    const nameErr = validateFullName(fullName);
    if (nameErr) return setError(nameErr);
    const bioErr = validateBio(bio);
    if (bioErr) return setError(bioErr);

    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const available = await checkUsernameAvailable(username);
      if (!available) {
        setError(`@${normalizeUsername(username)} is already taken. Choose another handle.`);
        setBusy(false);
        return;
      }

      let finalAvatar = avatarPreview;
      if (avatarFile) {
        try {
          finalAvatar = await uploadMediaFile(
            avatarFile,
            `users/${cred.user.uid}/avatar_${Date.now()}`,
            setUploadPct
          );
        } catch {
          finalAvatar = '';
        }
      }

      const profile = await createUserProfileAndSettings(cred.user, {
        username,
        fullName,
        bio,
        avatarUrl: finalAvatar,
      });
      onProfileReady(profile);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create account.';
      if (msg.includes('operation-not-allowed')) {
        setNeedsEmailProviderSetup(true);
        setError('Email/Password sign-up is not enabled yet in Firebase Console.');
      } else if (msg.includes('email-already-in-use')) {
        setError('An account with this email already exists. Try signing in instead.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOnboardingUser) return;
    setError('');
    const userErr = validateUsername(username);
    if (userErr) return setError(userErr);
    const nameErr = validateFullName(fullName);
    if (nameErr) return setError(nameErr);
    const bioErr = validateBio(bio);
    if (bioErr) return setError(bioErr);

    setBusy(true);
    try {
      const available = await checkUsernameAvailable(username);
      if (!available) {
        setError(`@${normalizeUsername(username)} is already taken.`);
        setBusy(false);
        return;
      }

      let finalAvatar = pendingOnboardingUser.photoURL || '';
      if (avatarFile) {
        try {
          finalAvatar = await uploadMediaFile(
            avatarFile,
            `users/${pendingOnboardingUser.uid}/avatar_${Date.now()}`,
            setUploadPct
          );
        } catch {
          // Keep Google avatar fallback if Storage is not yet enabled
        }
      }

      const profile = await createUserProfileAndSettings(pendingOnboardingUser, {
        username,
        fullName,
        bio,
        avatarUrl: finalAvatar,
      });
      onProfileReady(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const emailErr = validateEmail(email);
    if (emailErr) return setError(emailErr);

    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo('Password reset link sent. Check your inbox and spam folder.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0A0A0C] text-[#111113] dark:text-[#F4F4F6] flex flex-col lg:grid lg:grid-cols-12">
      {/* Editorial Showcase Column */}
      <div className="hidden lg:flex lg:col-span-6 lg:sticky lg:top-0 lg:h-screen relative overflow-hidden bg-[#131316]">
        <img
          src="/src/assets/images/vybex_auth_showcase_1796826926652.jpg"
          alt="Twilight street scene in Tokyo"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20" />
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center justify-between">
            <span className="font-display text-2xl font-bold tracking-tight text-white">
              VYBEX
            </span>
          </div>
          <div className="max-w-lg space-y-4">
            <h1 className="font-display text-4xl font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
              Visual stories, vertical reels, and real-time conversations in one calm space.
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              Share photography, 24-hour moments, and short-form video with creators who care about craft.
            </p>
          </div>
        </div>
      </div>

      {/* Authentication Form Column */}
      <div className="flex-1 lg:col-span-6 flex flex-col justify-between p-6 sm:p-8 lg:px-14 lg:py-8">
        <div className="flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight lg:hidden">
            VYBEX
          </span>
          <div className="ml-auto">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#E5E5EA] dark:border-[#232329] bg-white dark:bg-[#131316] hover:bg-[#F2F2F7] dark:hover:bg-[#1C1C21] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8 space-y-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {activeMode === 'login' && 'Sign in to VYBEX'}
              {activeMode === 'signup' && 'Create your VYBEX account'}
              {activeMode === 'forgot' && 'Reset your password'}
              {activeMode === 'onboarding' && 'Finish setting up your profile'}
            </h2>
            <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
              {activeMode === 'login' && 'Welcome back. Pick up right where you left off.'}
              {activeMode === 'signup' && 'Claim your handle and start sharing photos, stories, and reels.'}
              {activeMode === 'forgot' && 'Enter your email and we will send a password reset link.'}
              {activeMode === 'onboarding' && 'Choose a unique @username and upload a profile photo.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300 space-y-1.5"
            >
              <p className="font-medium">{error}</p>
              {needsEmailProviderSetup && (
                <p className="text-xs opacity-90">
                  In Firebase Console ({firebaseProjectId}) → Authentication → Sign-in method, enable Email/Password, or use Google Sign-In below right away.
                </p>
              )}
            </div>
          )}

          {info && (
            <div
              role="status"
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300"
            >
              {info}
            </div>
          )}

          {activeMode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-xs font-semibold">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-semibold">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfo('');
                      setMode('forgot');
                    }}
                    className="text-xs font-medium text-[#FF3B30] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[#6B6B76] hover:text-[#111113] dark:hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#FF3B30] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#E0352B] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                Sign in
              </button>
            </form>
          )}

          {(activeMode === 'signup' || activeMode === 'onboarding') && (
            <form
              onSubmit={activeMode === 'signup' ? handleSignupSubmit : handleOnboardingSubmit}
              className="space-y-4"
              noValidate
            >
              {/* Avatar Upload */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full overflow-hidden bg-[#ECECF0] dark:bg-[#1E1E24] border border-[#E5E5EA] dark:border-[#2A2A32] flex items-center justify-center shrink-0">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Profile preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserCheck className="w-6 h-6 text-[#6B6B76]" />
                  )}
                </div>
                <div>
                  <label
                    htmlFor="auth-avatar-upload"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#232329] bg-white dark:bg-[#131316] text-xs font-semibold hover:bg-[#F2F2F7] dark:hover:bg-[#1C1C21] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload profile photo
                  </label>
                  <input
                    id="auth-avatar-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarSelect}
                    className="sr-only"
                  />
                  <p className="text-[11px] text-[#6B6B76] dark:text-[#9494A0] mt-1">
                    JPG, PNG, or WebP up to 15 MB
                  </p>
                </div>
              </div>

              {activeMode === 'signup' && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="signup-email" className="block text-xs font-semibold">
                      Email address
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="signup-password" className="block text-xs font-semibold">
                      Password
                    </label>
                    <input
                      id="signup-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="setup-username" className="block text-xs font-semibold">
                    Username
                  </label>
                  <input
                    id="setup-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    placeholder="alex.visuals"
                    className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="setup-fullname" className="block text-xs font-semibold">
                    Full name
                  </label>
                  <input
                    id="setup-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="setup-bio" className="block text-xs font-semibold">
                  Bio
                </label>
                <textarea
                  id="setup-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Photographer, filmmaker, or visual storyteller"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#FF3B30] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#E0352B] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {uploadPct !== null
                  ? `Uploading photo (${uploadPct}%)...`
                  : activeMode === 'signup'
                  ? 'Create account'
                  : 'Complete profile'}
              </button>
            </form>
          )}

          {activeMode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="forgot-email" className="block text-xs font-semibold">
                  Account email
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#FF3B30] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#E0352B] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Send reset link
              </button>
            </form>
          )}

          {activeMode !== 'onboarding' && (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#E5E5EA] dark:border-[#232329]" />
                <span className="px-3 text-xs text-[#6B6B76] dark:text-[#9494A0]">or</span>
                <div className="flex-grow border-t border-[#E5E5EA] dark:border-[#232329]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="w-full h-11 rounded-xl border border-[#E5E5EA] dark:border-[#232329] bg-white dark:bg-[#131316] text-sm font-semibold flex items-center justify-center gap-2.5 hover:bg-[#F2F2F7] dark:hover:bg-[#1C1C21] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="text-center text-sm text-[#6B6B76] dark:text-[#9494A0]">
                {activeMode === 'login' ? (
                  <>
                    New to VYBEX?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setInfo('');
                        setMode('signup');
                      }}
                      className="font-semibold text-[#111113] dark:text-[#F4F4F6] hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setInfo('');
                        setMode('login');
                      }}
                      className="font-semibold text-[#111113] dark:text-[#F4F4F6] hover:underline cursor-pointer"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        <p className="text-xs text-[#6B6B76] dark:text-[#9494A0] text-center">
          VYBEX Social Platform · Secured with Firebase Authentication &amp; Cloud Firestore
        </p>
      </div>
    </div>
  );
}
