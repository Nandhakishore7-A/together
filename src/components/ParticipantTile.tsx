import React, { useEffect, useRef } from 'react';
import { 
  Mic, 
  MicOff, 
  Video, 
  VideoOff, 
  PhoneCall, 
  PhoneOff, 
  Maximize2, 
  Minimize2, 
  AlertCircle, 
  Loader2, 
  UserPlus, 
  Share2, 
  Lock, 
  RotateCcw,
  Wifi,
  WifiOff
} from 'lucide-react';
import { Participant } from '@/src/types/room';
import { CallState } from '@/src/hooks/useWebRTC';

interface VideoRendererProps {
  stream: MediaStream | null;
  muted?: boolean;
  className?: string;
}

const VideoRenderer: React.FC<VideoRendererProps> = ({ stream, muted = false, className = '' }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (stream) {
      videoEl.srcObject = stream;
      videoEl.play().catch((err) => {
        console.warn('Video play interrupted:', err);
      });
    } else {
      videoEl.srcObject = null;
    }
  }, [stream]);

  if (!stream) return null;

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};

interface ParticipantTileProps {
  participant?: Participant | null;
  isSelf?: boolean;
  isWaitingPlaceholder?: boolean;
  stream?: MediaStream | null;
  callState?: CallState;
  errorMessage?: string | null;
  isMicMuted?: boolean;
  isCamOff?: boolean;
  isExpanded?: boolean;
  isPip?: boolean;
  onJoinCall?: () => void;
  onLeaveCall?: () => void;
  onToggleMic?: () => void;
  onToggleCam?: () => void;
  onRetryCall?: () => void;
  onInviteClick?: () => void;
  onToggleExpand?: () => void;
}

export const ParticipantTile: React.FC<ParticipantTileProps> = ({
  participant,
  isSelf,
  isWaitingPlaceholder,
  stream,
  callState = 'idle',
  errorMessage,
  isMicMuted = false,
  isCamOff = false,
  isExpanded = false,
  isPip = false,
  onJoinCall,
  onLeaveCall,
  onToggleMic,
  onToggleCam,
  onRetryCall,
  onInviteClick,
  onToggleExpand,
}) => {
  // Empty State: Waiting for partner to join the room (Requirement 6)
  if (isWaitingPlaceholder || !participant) {
    if (isPip) {
      return (
        <div 
          onClick={onInviteClick}
          className="w-28 sm:w-36 h-20 sm:h-24 rounded-2xl border border-dashed border-rose-500/40 bg-slate-950/85 backdrop-blur-md p-2 flex flex-col items-center justify-center text-center cursor-pointer hover:border-rose-400 transition-all shadow-xl group"
          title="Click to invite partner"
        >
          <UserPlus className="w-4 h-4 text-rose-400 animate-pulse mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-bold text-slate-300">Invite Partner</span>
          <span className="text-[9px] text-slate-500">Tap to share</span>
        </div>
      );
    }

    return (
      <div className="relative rounded-2xl border-2 border-dashed border-slate-800 bg-slate-900/50 p-5 sm:p-6 flex flex-col items-center justify-center text-center min-h-[170px] sm:min-h-[210px] overflow-hidden group">
        <div className="absolute inset-0 bg-gradient-to-b from-rose-500/5 to-transparent pointer-events-none" />

        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mb-3 group-hover:scale-110 transition-transform shadow-inner">
          <UserPlus className="w-6 h-6 animate-pulse" />
        </div>

        <h4 className="text-sm font-bold text-slate-200 mb-1">Waiting for Partner</h4>
        <p className="text-xs text-slate-400 mb-4 max-w-[220px] leading-relaxed">
          Share your private invite link so your partner can join this room.
        </p>

        {onInviteClick && (
          <button
            onClick={onInviteClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-md shadow-rose-500/20 transition-all cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Invite Partner</span>
          </button>
        )}
      </div>
    );
  }

  const isOnline = participant.isOnline !== false;
  const initials = participant.displayName
    ? participant.displayName
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'U';

  const gradient = isSelf
    ? 'from-rose-500 to-pink-600'
    : 'from-violet-500 to-indigo-600';

  const hasActiveVideoStream = !!stream && !isCamOff;

  // Render PiP Compact mode for Cinema Mode (Requirement 1 & 8)
  if (isPip) {
    return (
      <div
        className={`w-28 sm:w-40 h-20 sm:h-28 rounded-2xl border ${
          isOnline ? 'border-slate-700/80' : 'border-amber-500/40'
        } bg-slate-950/90 backdrop-blur-md shadow-2xl overflow-hidden relative group transition-all flex flex-col justify-between`}
      >
        {/* Live video in PiP */}
        {hasActiveVideoStream ? (
          <div className="absolute inset-0 z-0 bg-black">
            <VideoRenderer stream={stream} muted={isSelf} />
            <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/90 to-transparent pointer-events-none" />
          </div>
        ) : (
          <div className="absolute inset-0 z-0 flex flex-col items-center justify-center p-2 bg-slate-900/90">
            <div className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${gradient} flex items-center justify-center text-white text-xs font-bold shadow-md`}>
              {initials}
            </div>
            {isCamOff && (
              <span className="text-[9px] text-slate-400 mt-1">Cam Off</span>
            )}
          </div>
        )}

        {/* PiP Top Badges */}
        <div className="relative z-10 flex items-center justify-between p-1.5">
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-950/80 text-white backdrop-blur-sm border border-slate-800">
            {isSelf ? 'You' : participant.displayName.split(' ')[0]}
          </span>

          {onToggleExpand && (
            <button
              onClick={onToggleExpand}
              className="p-1 rounded-md bg-slate-950/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Expand face"
            >
              <Maximize2 className="w-2.5 h-2.5" />
            </button>
          )}
        </div>

        {/* PiP Bottom Indicators (Requirement 5: subtle indicators) */}
        <div className="relative z-10 flex items-center justify-between p-1.5 text-[9px] text-white">
          <div className="flex items-center gap-1">
            <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            <span className="text-[9px] text-slate-300 font-medium truncate max-w-[60px]">
              {isOnline ? 'Live' : 'Off'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {isMicMuted && (
              <div className="p-0.5 rounded bg-rose-500/20 text-rose-400" title="Microphone muted">
                <MicOff className="w-2.5 h-2.5" />
              </div>
            )}
            {isCamOff && (
              <div className="p-0.5 rounded bg-rose-500/20 text-rose-400" title="Camera off">
                <VideoOff className="w-2.5 h-2.5" />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Standard / Conversation Mode Tile
  return (
    <div
      className={`relative rounded-2xl border ${
        isOnline ? 'border-slate-800 bg-slate-900/90' : 'border-amber-500/30 bg-slate-900/60'
      } flex flex-col justify-between overflow-hidden backdrop-blur-md shadow-xl transition-all ${
        isExpanded 
          ? 'fixed inset-4 sm:inset-10 z-50 bg-slate-950/95 border-rose-500/40 shadow-2xl' 
          : 'min-h-[170px] sm:min-h-[210px]'
      }`}
    >
      {/* Background Video Stream (Local or Remote) */}
      {hasActiveVideoStream && (
        <div className="absolute inset-0 z-0 bg-black">
          <VideoRenderer stream={stream} muted={isSelf} />
          {/* Subtle bottom gradient for readability */}
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/90 to-transparent pointer-events-none" />
        </div>
      )}

      {/* Top Bar Badges */}
      <div className="flex items-center justify-between gap-2 p-3 z-10">
        <div className="flex items-center gap-1.5">
          <span
            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border backdrop-blur-md ${
              isSelf
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                : 'bg-violet-500/20 text-violet-300 border-violet-500/30'
            }`}
          >
            {isSelf ? 'You' : participant.role === 'host' ? 'Host' : 'Partner'}
          </span>

          {/* Subtle Indicator: Partner Connected status (Requirement 5) */}
          <span
            className={`flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border backdrop-blur-md ${
              callState === 'connected'
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                : isOnline
                ? 'bg-slate-800/80 text-slate-300 border-slate-700/60'
                : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
            }`}
          >
            {callState === 'connected' ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Call Live</span>
              </>
            ) : isOnline ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>In Room</span>
              </>
            ) : (
              <>
                <WifiOff className="w-2.5 h-2.5" />
                <span>Offline</span>
              </>
            )}
          </span>
        </div>

        {/* Indicators and Expand */}
        <div className="flex items-center gap-1">
          {/* Subtle Indicator: Muted mic (Requirement 5) */}
          {isMicMuted && (
            <div 
              className="px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-semibold flex items-center gap-1"
              title="Microphone is muted"
            >
              <MicOff className="w-3 h-3 text-rose-400" />
              <span className="hidden sm:inline">Muted</span>
            </div>
          )}

          {/* Subtle Indicator: Camera off (Requirement 5) */}
          {isCamOff && (
            <div 
              className="px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-semibold flex items-center gap-1"
              title="Camera is off"
            >
              <VideoOff className="w-3 h-3 text-rose-400" />
              <span className="hidden sm:inline">Cam Off</span>
            </div>
          )}

          {/* Expand / Minimize button */}
          {onToggleExpand && (
            <button
              onClick={onToggleExpand}
              className="p-1 rounded-lg bg-slate-950/70 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors cursor-pointer ml-1"
              title={isExpanded ? 'Minimize video' : 'Expand video'}
              aria-label={isExpanded ? 'Minimize video' : 'Expand video'}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Center Content: Avatar or Call States */}
      <div className="flex flex-col items-center justify-center p-4 my-auto z-10 text-center">
        {/* State A: Permission Denied */}
        {isSelf && callState === 'permission-denied' && (
          <div className="flex flex-col items-center gap-2 max-w-[240px] animate-fade-in">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Lock className="w-5 h-5" />
            </div>
            <h5 className="font-bold text-xs text-white">Camera & Mic Blocked</h5>
            <p className="text-[11px] text-slate-400 leading-tight">
              Please click the lock/camera icon in your browser URL bar to allow permissions.
            </p>
            {onRetryCall && (
              <button
                onClick={onRetryCall}
                className="mt-1 px-3 py-1 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold transition-all cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Try Again</span>
              </button>
            )}
          </div>
        )}

        {/* State B: No Device / Hardware busy */}
        {isSelf && callState === 'no-device' && (
          <div className="flex flex-col items-center gap-2 max-w-[240px] animate-fade-in">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h5 className="font-bold text-xs text-white">Device Unavailable</h5>
            <p className="text-[11px] text-slate-400 leading-tight">
              {errorMessage || 'No camera or microphone was detected.'}
            </p>
          </div>
        )}

        {/* State C: Connecting / Reconnecting */}
        {(callState === 'connecting' || callState === 'reconnecting') && (
          <div className="flex flex-col items-center gap-2 animate-fade-in">
            <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
            <span className="text-xs font-medium text-slate-300">
              {callState === 'connecting' ? 'Connecting media...' : 'Reconnecting call...'}
            </span>
          </div>
        )}

        {/* State D: Idle (Not in Call yet) -> Explicit "Join Call" Prompt */}
        {isSelf && callState === 'idle' && (
          <div className="flex flex-col items-center gap-2 animate-fade-in">
            <div
              className={`w-14 h-14 rounded-2xl bg-gradient-to-tr ${gradient} flex items-center justify-center text-white font-extrabold text-lg shadow-lg ring-2 ring-slate-800 mb-1`}
            >
              {initials}
            </div>
            <span className="text-xs font-bold text-slate-200">{participant.displayName}</span>
            {onJoinCall && (
              <button
                onClick={onJoinCall}
                className="mt-1 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-bold shadow-lg shadow-emerald-500/25 transition-all flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Join Video Call</span>
              </button>
            )}
          </div>
        )}

        {/* State E: Partner Idle (Partner has not clicked Join Call yet) */}
        {!isSelf && callState !== 'connected' && callState !== 'connecting' && (
          <div className="flex flex-col items-center gap-2 animate-fade-in">
            <div
              className={`w-14 h-14 rounded-2xl bg-gradient-to-tr ${gradient} flex items-center justify-center text-white font-extrabold text-lg shadow-lg ring-2 ring-slate-800 mb-1`}
            >
              {initials}
            </div>
            <span className="text-xs font-bold text-slate-200">{participant.displayName}</span>
            <span className="text-[11px] text-slate-400">Video call not connected yet</span>
          </div>
        )}

        {/* State F: In Call but Camera is Toggled Off */}
        {callState === 'connected' && !hasActiveVideoStream && (
          <div className="flex flex-col items-center gap-2 animate-fade-in">
            <div
              className={`w-14 h-14 rounded-2xl bg-gradient-to-tr ${gradient} flex items-center justify-center text-white font-extrabold text-lg shadow-lg ring-2 ring-slate-800 mb-1`}
            >
              {initials}
            </div>
            <span className="text-xs font-bold text-slate-200">{participant.displayName}</span>
            <span className="text-[11px] text-slate-400 bg-slate-950/80 px-2 py-0.5 rounded-full border border-slate-800">
              Camera is turned off
            </span>
          </div>
        )}
      </div>

      {/* Bottom Bar: Name label & Call Media Controls */}
      <div className="p-3 z-10 flex items-center justify-between gap-2 border-t border-slate-800/80 bg-slate-950/60 backdrop-blur-md">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-bold text-xs text-white truncate max-w-[100px] sm:max-w-[130px]">
            {participant.displayName}
          </span>
          {isSelf && <span className="text-[10px] text-slate-400">(You)</span>}
        </div>

        {/* Interactive Controls if In-Call */}
        {isSelf && callState === 'connected' && (
          <div className="flex items-center gap-1.5">
            {onToggleMic && (
              <button
                onClick={onToggleMic}
                className={`p-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  !isMicMuted
                    ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                }`}
                title={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                aria-label={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {!isMicMuted ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-rose-400" />}
              </button>
            )}

            {onToggleCam && (
              <button
                onClick={onToggleCam}
                className={`p-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  !isCamOff
                    ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                }`}
                title={isCamOff ? 'Turn camera on' : 'Turn camera off'}
                aria-label={isCamOff ? 'Turn camera on' : 'Turn camera off'}
              >
                {!isCamOff ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5 text-rose-400" />}
              </button>
            )}

            {onLeaveCall && (
              <button
                onClick={onLeaveCall}
                className="p-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-xs font-medium transition-colors cursor-pointer"
                title="Leave video call"
                aria-label="Leave video call"
              >
                <PhoneOff className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
