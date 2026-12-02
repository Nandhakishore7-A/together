import React, { useState } from 'react';
import { 
  Users, 
  Tv, 
  Lock, 
  ArrowRight, 
  Plus, 
  LogIn, 
  Sparkles, 
  Video, 
  MessageSquare,
  AlertCircle,
  Loader2,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';

interface HomeScreenProps {
  onCreateRoom: (name: string) => Promise<void>;
  onJoinRoomId: (roomId: string, name: string) => Promise<void>;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onCreateRoom, onJoinRoomId }) => {
  const { user, displayName, setDisplayName, signInWithGoogle, authError, clearAuthError, popupBlocked, isInIframe } = useAuth();
  
  const [activeTab, setActiveTab] = useState<'create' | 'join'>('create');
  const [nameInput, setNameInput] = useState(displayName || user?.displayName || '');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Sync display name if user logs in via Google
  React.useEffect(() => {
    if (user?.displayName && !nameInput) {
      setNameInput(user.displayName);
    }
  }, [user]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNameInput(e.target.value);
    if (localError) setLocalError(null);
    if (authError) clearAuthError();
  };

  const handleDirectSignIn = async () => {
    setLocalError(null);
    clearAuthError();
    setIsSigningIn(true);
    try {
      const activeUser = await signInWithGoogle();
      if (activeUser?.displayName && !nameInput) {
        setNameInput(activeUser.displayName);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!user) {
      setLocalError('Please sign in with Google using the button below to create a room.');
      return;
    }

    setLoading(true);
    try {
      const finalName = nameInput.trim() || user.displayName || 'Host';
      setDisplayName(finalName);
      await onCreateRoom(finalName);
    } catch (err: any) {
      console.error('Error creating room:', err);
      setLocalError(err.message || 'Could not create room.');
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    let code = joinCodeInput.trim();
    if (!code) {
      setLocalError('Please enter a room code or paste the invite link.');
      return;
    }

    if (!user) {
      setLocalError('Please sign in with Google using the button below to join this room.');
      return;
    }

    // If full URL was pasted, extract room code from query or hash
    if (code.includes('room=')) {
      try {
        const urlObj = new URL(code, window.location.origin);
        code = urlObj.searchParams.get('room') || code.split('room=')[1].split('&')[0];
      } catch {
        code = code.split('room=')[1].split('&')[0];
      }
    }

    setLoading(true);
    try {
      const finalName = nameInput.trim() || user.displayName || 'Guest';
      setDisplayName(finalName);
      await onJoinRoomId(code, finalName);
    } catch (err: any) {
      console.error('Error joining room:', err);
      if (err.message === 'ROOM_FULL') {
        setLocalError('This room already has 2 participants and is full.');
      } else {
        setLocalError(err.message || 'Could not join room. Verify the code and try again.');
      }
      setLoading(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 md:py-16">
      {/* Hero Section */}
      <div className="text-center mb-10 md:mb-14">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-semibold mb-4 backdrop-blur-sm">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Intimate Watch Parties for Two</span>
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white mb-4">
          Watch together, <br className="hidden sm:inline" />
          <span className="bg-gradient-to-r from-rose-400 via-pink-400 to-amber-300 bg-clip-text text-transparent">
            wherever you are.
          </span>
        </h1>

        <p className="max-w-xl mx-auto text-sm sm:text-base text-slate-400 leading-relaxed">
          Open a private room for two people. Synchronize YouTube videos, react face-to-face, and enjoy private moments together.
        </p>
      </div>

      {/* Main Interactive Card */}
      <div className="max-w-md mx-auto bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative overflow-hidden">
        {/* Glow */}
        <div className="absolute top-0 right-1/4 w-40 h-40 bg-rose-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Tab switchers */}
        <div className="flex bg-slate-950 p-1.5 rounded-2xl border border-slate-800 mb-6">
          <button
            type="button"
            onClick={() => {
              setActiveTab('create');
              setLocalError(null);
            }}
            className={`flex-1 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'create'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Plus className="w-4 h-4" />
            Create a Room
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('join');
              setLocalError(null);
            }}
            className={`flex-1 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'join'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <LogIn className="w-4 h-4" />
            Join a Room
          </button>
        </div>

        {/* Account Status / Google Sign In Prompt */}
        {user ? (
          <div className="mb-5 flex items-center justify-between p-3 rounded-2xl bg-slate-950/80 border border-slate-800 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img src={user.photoURL} alt="" className="w-7 h-7 rounded-full ring-1 ring-rose-500/50 object-cover shrink-0" />
              ) : (
                <div className="w-7 h-7 rounded-full bg-rose-500/20 text-rose-300 flex items-center justify-center font-bold text-xs shrink-0">
                  {(user.displayName || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-semibold text-slate-200 truncate">{user.displayName || 'Google User'}</div>
                <div className="text-[10px] text-slate-400 truncate">{user.email}</div>
              </div>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium shrink-0 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              Verified
            </span>
          </div>
        ) : (
          <div className="mb-5 p-4 rounded-2xl bg-slate-950/90 border border-slate-800/80 space-y-3">
            <div className="flex items-start justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                  <span>Google Account Required</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Sign in once to unlock private 2-person watch parties.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSigningIn}
              onClick={handleDirectSignIn}
              className="w-full py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-900 font-semibold rounded-xl text-xs sm:text-sm transition-all shadow-md flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                  <span>Connecting to Google...</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Sign in with Google</span>
                </>
              )}
            </button>

            {/* Popup blocker recovery banner */}
            {(popupBlocked || isInIframe) && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] space-y-1.5">
                <div className="flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Pop-up blocked or running in preview?</span>
                </div>
                <p className="text-[10px] text-amber-200/80 leading-relaxed">
                  Open Together in a standalone browser tab to sign in with Google without pop-up restrictions.
                </p>
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-amber-500/20 hover:bg-amber-500/30 px-3 py-1.5 rounded-lg transition-colors border border-amber-500/30"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open App in New Tab</span>
                </a>
              </div>
            )}
          </div>
        )}

        {/* Display name field */}
        <div className="mb-5">
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            Your Name / Nickname
          </label>
          <input
            type="text"
            maxLength={50}
            value={nameInput}
            onChange={handleNameChange}
            placeholder={user?.displayName || "What should your partner call you?"}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all"
          />
        </div>

        {displayError && (
          <div className="mb-5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{displayError}</span>
          </div>
        )}

        {/* Tab 1: Create room */}
        {activeTab === 'create' && (
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs text-slate-400 space-y-1.5">
              <div className="flex items-center gap-2 text-slate-300 font-medium">
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Private by design</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Generates a secure invite link. Capped strictly at 2 participants.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-rose-500/25 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating room...</span>
                </>
              ) : (
                <>
                  <span>Create Watch Room</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* Tab 2: Join room */}
        {activeTab === 'join' && (
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Invite Link or Room Code
              </label>
              <input
                type="text"
                required
                value={joinCodeInput}
                onChange={(e) => {
                  setJoinCodeInput(e.target.value);
                  if (localError) setLocalError(null);
                  if (authError) clearAuthError();
                }}
                placeholder="Paste URL or enter code (e.g. tg_...)"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 font-mono focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-rose-500/25 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Joining room...</span>
                </>
              ) : (
                <>
                  <span>Join Room</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* Quick Google Sign In */}
        {!user && (
          <div className="mt-6 pt-5 border-t border-slate-800 text-center">
            <button
              type="button"
              onClick={async () => {
                const googleUser = await signInWithGoogle();
                if (googleUser?.displayName) {
                  setNameInput(googleUser.displayName);
                }
              }}
              className="text-xs text-slate-400 hover:text-slate-200 transition-colors inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-rose-400" />
              <span>Sign in with Google for saved avatar & identity</span>
            </button>
          </div>
        )}
      </div>

      {/* Feature Grid */}
      <div className="mt-14 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
        <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60 backdrop-blur-sm">
          <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mb-3">
            <Tv className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-white mb-1">Synchronized YouTube</h3>
          <p className="text-xs text-slate-400">Play, pause, and explore YouTube videos together seamlessly in real-time.</p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60 backdrop-blur-sm">
          <div className="w-9 h-9 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center text-pink-400 mb-3">
            <Video className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-white mb-1">Two-Person Video</h3>
          <p className="text-xs text-slate-400">Side-by-side or picture-in-picture participant tiles designed for two screens.</p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/60 backdrop-blur-sm">
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 mb-3">
            <Lock className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-sm font-bold text-white mb-1">Strict 2-Person Limit</h3>
          <p className="text-xs text-slate-400">Protected by Firebase security rules so strangers cannot enter or browse rooms.</p>
        </div>
      </div>
    </div>
  );
};
