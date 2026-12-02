import React from 'react';
import { Sparkles, Users, LogOut, UserCircle } from 'lucide-react';
import { useAuth } from '@/src/context/AuthContext';

interface HeaderProps {
  roomId?: string;
  onLeaveRoom?: () => void;
  statusBadge?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({ roomId, onLeaveRoom, statusBadge }) => {
  const { user, displayName, signInWithGoogle, signOut, isAnonymousAuthSupported } = useAuth();

  return (
    <header className="sticky top-0 z-30 w-full border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md px-4 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        {/* Logo and Brand */}
        <div className="flex items-center gap-3">
          <a href="/" className="flex items-center gap-2 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-rose-500 via-pink-500 to-amber-400 p-[1.5px] shadow-lg shadow-rose-500/20">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center transition-transform group-hover:scale-105">
                <Users className="w-5 h-5 text-rose-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-lg tracking-tight text-white">Together</span>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-400 px-1.5 py-0.5 rounded border border-rose-500/20">
                  1-on-1
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">Private watch party for two</p>
            </div>
          </a>

          {statusBadge && <div className="ml-2">{statusBadge}</div>}
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-2.5">
          {user && (
            <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-800 rounded-full px-3 py-1.5 text-xs text-slate-300">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName || 'User'}
                  className="w-5 h-5 rounded-full object-cover ring-1 ring-rose-500/40"
                />
              ) : (
                <UserCircle className="w-4 h-4 text-slate-400" />
              )}
              <span className="font-medium max-w-[110px] truncate text-slate-200">
                {displayName || user.displayName || 'User'}
              </span>
              <button
                type="button"
                onClick={() => signOut()}
                className="ml-1 text-slate-400 hover:text-rose-400 transition-colors p-0.5 rounded cursor-pointer"
                title="Sign out of Google"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!user && (
            <button
              onClick={() => signInWithGoogle()}
              className="text-xs bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1.5 font-medium"
            >
              <Sparkles className="w-3.5 h-3.5 text-rose-400" />
              Sign in
            </button>
          )}

          {onLeaveRoom && (
            <button
              onClick={onLeaveRoom}
              className="text-xs text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1 border border-slate-800"
              title="Leave room"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
