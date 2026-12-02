import React, { useState } from 'react';
import { Users, ArrowRight, Sparkles, User, AlertCircle, Loader2, ExternalLink, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';
import { Room } from '@/src/types/room';

interface JoinModalProps {
  room: Room;
  onJoin: (displayName: string) => Promise<void>;
  onCancel: () => void;
}

export const JoinModal: React.FC<JoinModalProps> = ({ room, onJoin, onCancel }) => {
  const { user, displayName, setDisplayName, signInWithGoogle, authError, clearAuthError, popupBlocked, isInIframe } = useAuth();
  const [nameInput, setNameInput] = useState(displayName || user?.displayName || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Sync name when user becomes authenticated
  React.useEffect(() => {
    if (user?.displayName && !nameInput) {
      setNameInput(user.displayName);
    }
  }, [user]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!user) {
      setLocalError('Please sign in with Google using the button below before entering the room.');
      return;
    }

    setIsSubmitting(true);
    try {
      const finalName = nameInput.trim() || user.displayName || 'Guest';
      setDisplayName(finalName);
      await onJoin(finalName);
    } catch (err: any) {
      if (err.message === 'ROOM_FULL') {
        setLocalError('This room has just filled up (limit 2 participants).');
      } else {
        setLocalError(err.message || 'Failed to join the room.');
      }
      setIsSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-7 shadow-2xl relative overflow-hidden text-slate-100">
        {/* Ambient top glow */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-rose-500/20 to-pink-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-5">
            <Users className="w-7 h-7" />
          </div>

          <div className="inline-block px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-semibold text-rose-300 mb-2">
            Private Watch Party
          </div>

          <h2 className="text-2xl font-bold text-white mb-1.5">
            {room.creatorName} invited you
          </h2>
          <p className="text-xs text-slate-400 mb-6 leading-relaxed">
            Join this room to watch YouTube synchronously, talk, and share reactions together.
          </p>

          {/* Account status / Google Sign in */}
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
              <div className="text-xs">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                  <span>Google Account Required</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Sign in to enter this private two-person watch party.
                </p>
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
                    <span>Sign in with Google to Join</span>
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
                    Open Together in a standalone tab to complete sign-in without pop-up restrictions.
                  </p>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-amber-500/20 hover:bg-amber-500/30 px-3 py-1.5 rounded-lg transition-colors border border-amber-500/30"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Invite in New Tab</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {displayError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{displayError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Your Display Name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (localError) setLocalError(null);
                    if (authError) clearAuthError();
                  }}
                  placeholder="e.g. Jordan, Sam, Riley"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition-all"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Your partner will see this name in the room.
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-rose-500/25 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed group cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Connecting to room...</span>
                </>
              ) : (
                <>
                  <span>Join Watch Room</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={onCancel}
              className="text-xs text-slate-500 hover:text-slate-400 transition-colors cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
