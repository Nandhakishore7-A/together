import React, { useState } from 'react';
import { 
  Mic, 
  MicOff, 
  Video, 
  VideoOff, 
  Share2, 
  MessageSquare, 
  Power, 
  AlertTriangle,
  PhoneCall,
  PhoneOff,
  Loader2
} from 'lucide-react';
import { CallState } from '@/src/hooks/useWebRTC';

interface RoomControlsBarProps {
  callState: CallState;
  audioEnabled: boolean;
  videoEnabled: boolean;
  chatOpen: boolean;
  unreadCount?: number;
  isHost: boolean;
  onJoinCall: () => void;
  onLeaveCall: () => void;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleChat: () => void;
  onOpenShare: () => void;
  onEndRoom: () => Promise<void>;
}

export const RoomControlsBar: React.FC<RoomControlsBarProps> = ({
  callState,
  audioEnabled,
  videoEnabled,
  chatOpen,
  unreadCount = 0,
  isHost,
  onJoinCall,
  onLeaveCall,
  onToggleAudio,
  onToggleVideo,
  onToggleChat,
  onOpenShare,
  onEndRoom,
}) => {
  const [showConfirmEnd, setShowConfirmEnd] = useState(false);
  const [isEnding, setIsEnding] = useState(false);

  const isInCall = callState === 'connected' || callState === 'connecting';

  const handleConfirmEnd = async () => {
    setIsEnding(true);
    try {
      await onEndRoom();
    } finally {
      setIsEnding(false);
      setShowConfirmEnd(false);
    }
  };

  return (
    <>
      <div className="bg-slate-950/90 border border-slate-800/90 rounded-2xl p-2 sm:p-2.5 shadow-2xl backdrop-blur-xl flex items-center justify-between gap-1 sm:gap-3 max-w-2xl mx-auto">
        {/* Left media buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {!isInCall ? (
            <button
              onClick={onJoinCall}
              className="px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
              title="Join video and voice call"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Join Call</span>
            </button>
          ) : (
            <>
              <button
                onClick={onToggleAudio}
                className={`p-2.5 sm:px-3 sm:py-2.5 rounded-xl font-medium text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  audioEnabled
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800'
                    : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30'
                }`}
                title={audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
              >
                {audioEnabled ? <Mic className="w-4 h-4 text-emerald-400" /> : <MicOff className="w-4 h-4 text-rose-400" />}
                <span className="hidden md:inline">{audioEnabled ? 'Mic' : 'Muted'}</span>
              </button>

              <button
                onClick={onToggleVideo}
                className={`p-2.5 sm:px-3 sm:py-2.5 rounded-xl font-medium text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  videoEnabled
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800'
                    : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30'
                }`}
                title={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
              >
                {videoEnabled ? <Video className="w-4 h-4 text-emerald-400" /> : <VideoOff className="w-4 h-4 text-rose-400" />}
                <span className="hidden md:inline">{videoEnabled ? 'Cam' : 'Off'}</span>
              </button>

              <button
                onClick={onLeaveCall}
                className="p-2.5 sm:px-3 sm:py-2.5 rounded-xl font-medium text-xs flex items-center gap-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 transition-all cursor-pointer"
                title="Leave video call"
              >
                <PhoneOff className="w-4 h-4 text-red-400" />
                <span className="hidden md:inline">Leave Call</span>
              </button>
            </>
          )}
        </div>

        {/* Center utility buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={onOpenShare}
            className="p-2.5 sm:px-3.5 sm:py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
            title="Invite partner"
          >
            <Share2 className="w-4 h-4 text-rose-400" />
            <span className="hidden sm:inline">Invite</span>
          </button>

          <button
            onClick={onToggleChat}
            className={`p-2.5 sm:px-3.5 sm:py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer relative ${
              chatOpen
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20'
                : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800'
            }`}
            title="Toggle room chat"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">Chat</span>
            {unreadCount > 0 && !chatOpen && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>
        </div>

        {/* Right: End Room for Everyone */}
        <div className="flex items-center">
          <button
            onClick={() => setShowConfirmEnd(true)}
            className="px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-red-600/90 hover:bg-red-600 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-red-600/20 cursor-pointer"
            title="End room for everyone"
          >
            <Power className="w-4 h-4" />
            <span>End Room</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal for Ending Room */}
      {showConfirmEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm bg-slate-900 border border-red-500/30 rounded-3xl p-6 text-center shadow-2xl relative">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <h3 className="font-extrabold text-lg text-white mb-2">
              End Room for Everyone?
            </h3>

            <p className="text-xs text-slate-400 mb-6 leading-relaxed">
              This will immediately close the room for both participants, stop media feeds, and permanently expire this invite link.
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                onClick={handleConfirmEnd}
                disabled={isEnding}
                className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                {isEnding ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Ending room...</span>
                  </>
                ) : (
                  <>
                    <Power className="w-4 h-4" />
                    <span>Yes, End Room for Everyone</span>
                  </>
                )}
              </button>

              <button
                onClick={() => setShowConfirmEnd(false)}
                disabled={isEnding}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
