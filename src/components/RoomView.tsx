import React, { useState, useEffect, useRef } from 'react';
import { 
  Users, 
  Users2,
  Film,
  Share2, 
  Wifi, 
  WifiOff, 
  AlertCircle, 
  CheckCircle2, 
  Clock, 
  Copy, 
  Check, 
  MessageSquare, 
  QrCode, 
  ShieldCheck, 
  UserX,
  Headphones,
  X
} from 'lucide-react';
import { Room, Participant, ChatMessage } from '@/src/types/room';
import { 
  subscribeToRoom, 
  subscribeToParticipants, 
  leaveRoom, 
  endRoomForEveryone,
  updateParticipantMedia,
  markParticipantOnline,
  cleanupEndedRoomData
} from '@/src/services/roomService';
import { 
  subscribeToSessionMessages, 
  deleteAllRoomMessages, 
  purgeExpiredRoomMessages 
} from '@/src/services/chatService';
import { useAuth } from '@/src/context/AuthContext';
import { useWebRTC } from '@/src/hooks/useWebRTC';
import { YouTubeStage } from './YouTubeStage';
import { ParticipantTile } from './ParticipantTile';
import { ChatArea } from './ChatArea';
import { RoomControlsBar } from './RoomControlsBar';
import { ShareModal } from './ShareModal';
import { RoomEnded } from './RoomEnded';

interface RoomViewProps {
  roomId: string;
  initialRoom: Room;
  onExit: () => void;
}

export const RoomView: React.FC<RoomViewProps> = ({ roomId, initialRoom, onExit }) => {
  const { user, displayName } = useAuth();
  
  const [room, setRoom] = useState<Room>(initialRoom);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'connecting' | 'connected'>('connecting');
  const [expandedTile, setExpandedTile] = useState<'self' | 'partner' | null>(null);
  const [dismissHeadphonesTip, setDismissHeadphonesTip] = useState(false);

  // Layout Mode: 'cinema' (larger video with PiP corner tiles) vs 'conversation' (larger face tiles)
  const [viewMode, setViewMode] = useState<'cinema' | 'conversation'>(() => {
    return (localStorage.getItem('together_view_mode') as 'cinema' | 'conversation') || 'conversation';
  });

  const handleToggleViewMode = (mode: 'cinema' | 'conversation') => {
    setViewMode(mode);
    localStorage.setItem('together_view_mode', mode);
  };

  const currentUserId = user?.uid || '';

  // In-memory session identity for this active browser window (Requirement: never restored from localStorage)
  const sessionJoinTimestampRef = useRef<number>(Date.now());
  const sessionIdRef = useRef<string>(`sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

  // Real-time listener for Room Document
  useEffect(() => {
    // Explicitly mark participant as online in room
    markParticipantOnline(roomId).catch(console.warn);

    // Managed cleanup: prune messages older than 15-minute retention window
    purgeExpiredRoomMessages(roomId).catch(console.warn);

    const unsubRoom = subscribeToRoom(
      roomId,
      (updatedRoom) => {
        if (updatedRoom) {
          setRoom(updatedRoom);
          setSyncStatus('connected');
        }
      },
      (err) => console.error('Room subscription error:', err)
    );

    // Real-time listener for Participants Subcollection
    const unsubParticipants = subscribeToParticipants(
      roomId,
      (updatedList) => {
        setParticipants(updatedList);
      },
      (err) => console.error('Participants subscription error:', err)
    );

    // Real-time listener for Chat Messages strictly within this active session
    const unsubMessages = subscribeToSessionMessages(
      roomId,
      sessionJoinTimestampRef.current,
      (newMessages) => {
        setMessages(newMessages);
      },
      (err) => console.error('Messages subscription error:', err)
    );

    // Cleanup on unmount or tab close
    const handleBeforeUnload = () => {
      leaveRoom(roomId);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      unsubRoom();
      unsubParticipants();
      unsubMessages();
      window.removeEventListener('beforeunload', handleBeforeUnload);
      leaveRoom(roomId);
    };
  }, [roomId]);

  // Identify self & partner
  const selfParticipant = participants.find((p) => p.userId === currentUserId) || {
    userId: currentUserId,
    displayName: displayName || 'You',
    role: room.creatorId === currentUserId ? 'host' : 'guest',
    isOnline: true,
  };

  const partnerParticipant = participants.find((p) => p.userId !== currentUserId);

  const isHost = room.creatorId === currentUserId;
  const isRoomEnded = room.status === 'ended';
  const isPartnerOnline = partnerParticipant && partnerParticipant.isOnline !== false;
  const hasPartnerJoined = !!partnerParticipant;

  // Real WebRTC Camera & Voice Call Hook
  const {
    callState,
    errorMessage: callErrorMessage,
    localStream,
    remoteStream,
    isMicMuted,
    isCamOff,
    joinCall,
    leaveCall,
    toggleMic,
    toggleCam,
    retryCall,
  } = useWebRTC({
    roomId,
    currentUserId,
    isHost: room.creatorId === currentUserId,
    partnerParticipant,
  });

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setIsShareOpen(true);
    }
  };

  // If room was ended by host, render RoomEnded screen immediately
  if (isRoomEnded) {
    leaveCall();
    deleteAllRoomMessages(roomId).catch(console.warn);
    cleanupEndedRoomData(roomId).catch(console.warn);
    return (
      <RoomEnded
        reason={room.endedReason}
        onCreateNew={() => {
          window.location.href = window.location.origin;
        }}
        onGoHome={onExit}
      />
    );
  }

  const showHeadphonesAdvice = callState === 'connected' && room.videoState?.isPlaying && !dismissHeadphonesTip;

  // Most recent message in this active session (triggers floating overlay on YouTube video)
  const latestMessage = messages.length > 0 ? messages[messages.length - 1] : null;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-6 flex flex-col gap-4 min-h-[calc(100vh-80px)]">
      {/* Top Room Banner Bar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 backdrop-blur-md shadow-lg">
        {/* Room identity & Mode Switcher */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-1.5 text-xs font-mono text-slate-300">
            <span className="text-slate-500 text-[10px]">ROOM</span>
            <span className="font-bold text-slate-200 truncate max-w-[110px] sm:max-w-none">{room.id}</span>
            <button
              onClick={handleCopyLink}
              className="ml-1 text-slate-400 hover:text-white transition-colors p-0.5 rounded cursor-pointer"
              title="Copy room link"
              aria-label="Copy room link"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Mode Switcher Toggle: Cinema vs Conversation (Requirement 1, 2, 3) */}
          <div 
            className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800" 
            role="radiogroup" 
            aria-label="Viewing Layout Mode"
          >
            <button
              type="button"
              role="radio"
              aria-checked={viewMode === 'conversation'}
              onClick={() => handleToggleViewMode('conversation')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'conversation'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Conversation Mode: larger face tiles beside or below video"
            >
              <Users2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Conversation</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={viewMode === 'cinema'}
              onClick={() => handleToggleViewMode('cinema')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'cinema'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Cinema Mode: larger video with compact face tiles in corners"
            >
              <Film className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cinema</span>
            </button>
          </div>

          <button
            onClick={() => setIsShareOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Invite Partner</span>
          </button>
        </div>

        {/* Dynamic Room Synchronization States */}
        <div className="flex items-center gap-2">
          {syncStatus === 'connecting' && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800 text-slate-400 text-xs font-medium border border-slate-700/60">
              <span className="w-2 h-2 rounded-full bg-slate-400 animate-ping" />
              <span>Connecting to room...</span>
            </div>
          )}

          {syncStatus === 'connected' && !hasPartnerJoined && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-300 text-xs font-semibold border border-amber-500/20">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>1/2 In Room • Waiting for partner</span>
            </div>
          )}

          {syncStatus === 'connected' && hasPartnerJoined && isPartnerOnline && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-semibold border border-emerald-500/20">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>2/2 Connected • Synchronized</span>
            </div>
          )}

          {syncStatus === 'connected' && hasPartnerJoined && !isPartnerOnline && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 text-rose-300 text-xs font-semibold border border-rose-500/20">
              <UserX className="w-3.5 h-3.5 text-rose-400" />
              <span>Partner left the room</span>
            </div>
          )}
        </div>
      </div>

      {/* Headphone Advice Banner (Requirement 9) */}
      {showHeadphonesAdvice && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 py-2.5 text-xs text-amber-300 flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2">
            <Headphones className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Headphones recommended:</strong> Using earphones or headphones prevents YouTube video audio from echoing into your microphone.
            </span>
          </div>
          <button
            onClick={() => setDismissHeadphonesTip(true)}
            className="p-1 rounded-md text-amber-400 hover:text-white hover:bg-amber-500/20 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Partner Left Warning Banner if disconnected */}
      {hasPartnerJoined && !isPartnerOnline && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex items-center justify-between gap-3 text-xs text-rose-300 animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong>{partnerParticipant?.displayName || 'Partner'}</strong> left the room. Waiting for them to rejoin...
            </span>
          </div>
          <button
            onClick={() => setIsShareOpen(true)}
            className="text-xs underline font-semibold text-rose-200 hover:text-white shrink-0 cursor-pointer"
          >
            Resend invite link
          </button>
        </div>
      )}

      {/* Main Workspace Layout based on View Mode */}
      {viewMode === 'cinema' ? (
        /* ================= CINEMA MODE ================= */
        /* Larger video stage with compact face tiles in corners (Requirement 1) */
        <div className="flex flex-col gap-3 flex-1">
          <div className="relative w-full max-w-5xl mx-auto flex flex-col gap-3">
            {/* The Expanded YouTube Stage */}
            <YouTubeStage 
              room={room} 
              currentUserId={currentUserId} 
              currentUserDisplayName={displayName || selfParticipant.displayName || 'You'}
              latestMessage={latestMessage}
            />

            {/* Corner Face Tiles Row (Keeps both faces present without covering center video) */}
            <div className="flex items-center justify-between gap-3 px-1">
              {/* Corner 1: Self PiP Tile */}
              <div className="flex flex-col items-start">
                <ParticipantTile
                  participant={selfParticipant}
                  isSelf={true}
                  stream={localStream}
                  callState={callState}
                  errorMessage={callErrorMessage}
                  isMicMuted={isMicMuted}
                  isCamOff={isCamOff}
                  isPip={true}
                  isExpanded={expandedTile === 'self'}
                  onToggleExpand={() => setExpandedTile(expandedTile === 'self' ? null : 'self')}
                  onJoinCall={joinCall}
                  onLeaveCall={leaveCall}
                  onToggleMic={toggleMic}
                  onToggleCam={toggleCam}
                  onRetryCall={retryCall}
                />
              </div>

              <div className="text-[11px] text-slate-500 text-center hidden md:block">
                Cinema View • Both faces stay live in the corners
              </div>

              {/* Corner 2: Partner PiP Tile */}
              <div className="flex flex-col items-end">
                <ParticipantTile
                  participant={partnerParticipant}
                  isSelf={false}
                  isWaitingPlaceholder={!hasPartnerJoined}
                  stream={remoteStream}
                  callState={remoteStream ? 'connected' : partnerParticipant ? 'idle' : 'idle'}
                  isPip={true}
                  isExpanded={expandedTile === 'partner'}
                  onToggleExpand={() => setExpandedTile(expandedTile === 'partner' ? null : 'partner')}
                  onInviteClick={() => setIsShareOpen(true)}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ================= CONVERSATION MODE ================= */
        /* Larger face tiles beside or below the video (Requirement 2) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
          {/* Left: YouTube Stage + 2 Generous Face Tiles */}
          <div className={`flex flex-col gap-4 ${isChatOpen ? 'lg:col-span-8' : 'lg:col-span-12'} transition-all`}>
            {/* YouTube Video Stage */}
            <YouTubeStage 
              room={room} 
              currentUserId={currentUserId} 
              currentUserDisplayName={displayName || selfParticipant.displayName || 'You'}
              latestMessage={latestMessage}
            />

            {/* Two Generous Participant Video Tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {/* Tile 1: Self */}
              <ParticipantTile
                participant={selfParticipant}
                isSelf={true}
                stream={localStream}
                callState={callState}
                errorMessage={callErrorMessage}
                isMicMuted={isMicMuted}
                isCamOff={isCamOff}
                isPip={false}
                isExpanded={expandedTile === 'self'}
                onToggleExpand={() => setExpandedTile(expandedTile === 'self' ? null : 'self')}
                onJoinCall={joinCall}
                onLeaveCall={leaveCall}
                onToggleMic={toggleMic}
                onToggleCam={toggleCam}
                onRetryCall={retryCall}
              />

              {/* Tile 2: Partner */}
              <ParticipantTile
                participant={partnerParticipant}
                isSelf={false}
                isWaitingPlaceholder={!hasPartnerJoined}
                stream={remoteStream}
                callState={remoteStream ? 'connected' : partnerParticipant ? 'idle' : 'idle'}
                isPip={false}
                isExpanded={expandedTile === 'partner'}
                onToggleExpand={() => setExpandedTile(expandedTile === 'partner' ? null : 'partner')}
                onInviteClick={() => setIsShareOpen(true)}
              />
            </div>
          </div>

          {/* Right Column: Chat Area on Desktop */}
          {isChatOpen && (
            <div className="hidden lg:flex lg:col-span-4 flex-col h-[650px] sticky top-20">
              <ChatArea
                roomId={roomId}
                senderName={displayName || selfParticipant.displayName}
                sessionId={sessionIdRef.current}
                messages={messages}
                isOpen={isChatOpen}
                onClose={() => setIsChatOpen(false)}
              />
            </div>
          )}
        </div>
      )}

      {/* Mobile Chat Modal / Drawer */}
      {isChatOpen && (
        <div className="lg:hidden">
          <ChatArea
            roomId={roomId}
            senderName={displayName || selfParticipant.displayName}
            sessionId={sessionIdRef.current}
            messages={messages}
            isOpen={isChatOpen}
            onClose={() => setIsChatOpen(false)}
            isMobileModal={true}
          />
        </div>
      )}

      {/* Floating Bottom Room Controls Bar (Easy to reach on phone without covering video) */}
      <div className="sticky bottom-3 z-30 pt-2 pb-1">
        <RoomControlsBar
          callState={callState}
          audioEnabled={!isMicMuted}
          videoEnabled={!isCamOff}
          chatOpen={isChatOpen}
          unreadCount={messages.length}
          isHost={isHost}
          onJoinCall={joinCall}
          onLeaveCall={leaveCall}
          onToggleAudio={toggleMic}
          onToggleVideo={toggleCam}
          onToggleChat={() => setIsChatOpen(!isChatOpen)}
          onOpenShare={() => setIsShareOpen(true)}
          onEndRoom={async () => {
            leaveCall();
            await deleteAllRoomMessages(roomId);
            await cleanupEndedRoomData(roomId);
            await endRoomForEveryone(roomId, `${displayName || 'Host'} ended the room session.`);
          }}
        />
      </div>

      {/* Share Modal */}
      <ShareModal
        roomId={roomId}
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
      />
    </div>
  );
};
