import React from 'react';
import { Ban, PlusCircle, ArrowLeft, Clock } from 'lucide-react';

interface RoomEndedProps {
  reason?: string;
  onCreateNew: () => void;
  onGoHome: () => void;
}

export const RoomEnded: React.FC<RoomEndedProps> = ({ reason, onCreateNew, onGoHome }) => {
  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-8 text-center shadow-2xl relative overflow-hidden">
        {/* Ambient glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-rose-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shadow-inner">
            <Ban className="w-8 h-8" />
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20 mb-3">
            <Clock className="w-3.5 h-3.5" />
            Session Ended
          </span>

          <h2 className="text-2xl font-extrabold text-white mb-2">This Room Has Ended</h2>
          
          <p className="text-slate-400 text-sm mb-6 leading-relaxed">
            {reason || 'The host has ended this watch room for everyone.'} Its invite link has expired and cannot be used to rejoin.
          </p>

          <div className="flex flex-col gap-3">
            <button
              onClick={onCreateNew}
              className="w-full py-3 px-4 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-rose-500/20 flex items-center justify-center gap-2"
            >
              <PlusCircle className="w-4 h-4" />
              Create a New Room
            </button>

            <button
              onClick={onGoHome}
              className="w-full py-3 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-semibold rounded-xl text-sm transition-all flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Return to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
