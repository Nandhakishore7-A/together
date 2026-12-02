import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/src/context/AuthContext';
import { Header } from '@/src/components/Header';
import { HomeScreen } from '@/src/components/HomeScreen';
import { RoomView } from '@/src/components/RoomView';
import { JoinModal } from '@/src/components/JoinModal';
import { RoomFull } from '@/src/components/RoomFull';
import { RoomEnded } from '@/src/components/RoomEnded';
import { Room } from '@/src/types/room';
import { getRoom, createRoom, joinRoom, leaveRoom } from '@/src/services/roomService';
import { Loader2, AlertCircle, Sparkles, Users, ExternalLink } from 'lucide-react';

function AppContent() {
  const { user, loading: authLoading, displayName, setDisplayName, signInWithGoogle, popupBlocked, isInIframe } = useAuth();

  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null);
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [isLoadingRoom, setIsLoadingRoom] = useState<boolean>(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isRoomFull, setIsRoomFull] = useState<boolean>(false);
  const [needsJoinPrompt, setNeedsJoinPrompt] = useState<boolean>(false);
  const [pendingInviteRoomId, setPendingInviteRoomId] = useState<string | null>(null);

  // Helper to parse room param
  const parseRoomFromUrl = () => {
    const urlParams = new URLSearchParams(window.location.search);
    let rId = urlParams.get('room');
    if (!rId && window.location.hash.includes('room=')) {
      rId = window.location.hash.split('room=')[1]?.split('&')[0];
    }
    return rId;
  };

  // Parse room from URL query param or hash on initial load & popstate
  useEffect(() => {
    const roomIdFromUrl = parseRoomFromUrl();
    if (roomIdFromUrl) {
      if (!user) {
        setPendingInviteRoomId(roomIdFromUrl);
      } else {
        setPendingInviteRoomId(null);
        handleLoadRoom(roomIdFromUrl);
      }
    } else {
      setPendingInviteRoomId(null);
      setCurrentRoomId(null);
      setCurrentRoom(null);
      setIsRoomFull(false);
      setNeedsJoinPrompt(false);
    }

    const handlePopState = () => {
      const rId = parseRoomFromUrl();
      if (rId) {
        if (!user) {
          setPendingInviteRoomId(rId);
        } else {
          setPendingInviteRoomId(null);
          handleLoadRoom(rId);
        }
      } else {
        setPendingInviteRoomId(null);
        setCurrentRoomId(null);
        setCurrentRoom(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user]);

  // When user logs in with a pending room invite, load the room automatically
  useEffect(() => {
    if (user && pendingInviteRoomId) {
      const rId = pendingInviteRoomId;
      setPendingInviteRoomId(null);
      handleLoadRoom(rId);
    }
  }, [user, pendingInviteRoomId]);

  const updateUrlWithRoom = (roomId: string | null) => {
    if (roomId) {
      const newUrl = `${window.location.pathname}?room=${encodeURIComponent(roomId)}`;
      window.history.pushState({ roomId }, '', newUrl);
    } else {
      window.history.pushState({}, '', window.location.pathname);
    }
  };

  const handleLoadRoom = async (roomId: string) => {
    setIsLoadingRoom(true);
    setRoomError(null);
    setIsRoomFull(false);
    setNeedsJoinPrompt(false);

    try {
      if (!user) {
        setPendingInviteRoomId(roomId);
        setIsLoadingRoom(false);
        return;
      }

      const room = await getRoom(roomId);
      if (!room) {
        setRoomError('Room not found. The invite link might be invalid or expired.');
        setIsLoadingRoom(false);
        return;
      }

      setCurrentRoom(room);
      setCurrentRoomId(roomId);

      // Check if room ended
      if (room.status === 'ended') {
        setIsLoadingRoom(false);
        return;
      }

      // Check participant membership
      const myUid = user?.uid;
      const isAlreadyMember = myUid && room.participantIds?.includes(myUid);

      if (!isAlreadyMember) {
        if (room.participantCount >= 2 || (room.participantIds && room.participantIds.length >= 2)) {
          setIsRoomFull(true);
          setIsLoadingRoom(false);
          return;
        }

        // Room has space and visitor is not joined yet -> prompt for display name
        setNeedsJoinPrompt(true);
      }
    } catch (err: any) {
      console.error('Error fetching room:', err);
      if (!user) {
        setPendingInviteRoomId(roomId);
      } else {
        setRoomError(err.message || 'Could not access room.');
      }
    } finally {
      setIsLoadingRoom(false);
    }
  };

  const handleCreateRoom = async (name: string) => {
    try {
      if (!user) {
        throw new Error('Please sign in with Google before creating a room.');
      }
      const newRoomId = await createRoom(name);
      updateUrlWithRoom(newRoomId);
      await handleLoadRoom(newRoomId);
    } catch (err: any) {
      console.error('Error creating room:', err);
      throw err;
    }
  };

  const handleJoinExistingRoom = async (roomId: string, name: string) => {
    try {
      if (!user) {
        throw new Error('Please sign in with Google before joining a room.');
      }
      const res = await joinRoom(roomId, name);
      updateUrlWithRoom(roomId);
      await handleLoadRoom(roomId);
    } catch (err: any) {
      if (err.message === 'ROOM_FULL') {
        setIsRoomFull(true);
      }
      throw err;
    }
  };

  const handleJoinFromPrompt = async (name: string) => {
    if (!currentRoomId) return;
    try {
      if (!user) {
        throw new Error('Please sign in with Google before joining a room.');
      }
      await joinRoom(currentRoomId, name);
      setNeedsJoinPrompt(false);
      await handleLoadRoom(currentRoomId);
    } catch (err: any) {
      if (err.message === 'ROOM_FULL') {
        setIsRoomFull(true);
        setNeedsJoinPrompt(false);
      }
      throw err;
    }
  };

  const handleExitRoom = async () => {
    if (currentRoomId) {
      await leaveRoom(currentRoomId).catch(console.warn);
    }
    updateUrlWithRoom(null);
    setCurrentRoomId(null);
    setCurrentRoom(null);
    setPendingInviteRoomId(null);
    setIsRoomFull(false);
    setNeedsJoinPrompt(false);
    setRoomError(null);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-slate-400">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin mb-3" />
        <p className="text-xs font-medium">Opening Watch2Together...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Header
        roomId={currentRoomId || undefined}
        onLeaveRoom={currentRoomId ? handleExitRoom : undefined}
      />

      <main className="flex-1 flex flex-col">
        {isLoadingRoom && (
          <div className="min-h-[70vh] flex flex-col items-center justify-center p-4 text-slate-400">
            <Loader2 className="w-8 h-8 text-rose-500 animate-spin mb-3" />
            <p className="text-xs font-medium">Connecting to watch party...</p>
          </div>
        )}

        {!isLoadingRoom && roomError && (
          <div className="min-h-[70vh] flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center shadow-2xl">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mx-auto mb-4">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-white mb-2">Room Error</h2>
              <p className="text-xs text-slate-400 mb-6">{roomError}</p>
              <button
                onClick={handleExitRoom}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Back to Home
              </button>
            </div>
          </div>
        )}

        {!isLoadingRoom && !roomError && isRoomFull && currentRoomId && (
          <RoomFull
            roomId={currentRoomId}
            onCreateNew={handleExitRoom}
            onGoHome={handleExitRoom}
          />
        )}

        {!isLoadingRoom && !roomError && !isRoomFull && currentRoom?.status === 'ended' && (
          <RoomEnded
            reason={currentRoom.endedReason}
            onCreateNew={handleExitRoom}
            onGoHome={handleExitRoom}
          />
        )}

        {!isLoadingRoom && !roomError && !isRoomFull && needsJoinPrompt && currentRoom && (
          <JoinModal
            room={currentRoom}
            onJoin={handleJoinFromPrompt}
            onCancel={handleExitRoom}
          />
        )}

        {!isLoadingRoom && !roomError && !isRoomFull && !needsJoinPrompt && currentRoomId && currentRoom && (
          <RoomView
            roomId={currentRoomId}
            initialRoom={currentRoom}
            onExit={handleExitRoom}
          />
        )}

        {!isLoadingRoom && !roomError && pendingInviteRoomId && !user && (
          <div className="min-h-[75vh] flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-7 shadow-2xl relative overflow-hidden text-center text-slate-100">
              <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mx-auto mb-4">
                <Users className="w-7 h-7" />
              </div>
              <div className="inline-block px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-semibold text-rose-300 mb-2">
                Private Watch Party Invite
              </div>
              <h2 className="text-xl font-bold text-white mb-2">You're invited to watch together</h2>
              <p className="text-xs text-slate-400 mb-6 leading-relaxed">
                Sign in with Google to enter this private two-person room and watch synchronized YouTube with video and chat.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const loggedIn = await signInWithGoogle();
                  if (loggedIn) {
                    const rId = pendingInviteRoomId;
                    setPendingInviteRoomId(null);
                    handleLoadRoom(rId);
                  }
                }}
                className="w-full py-3.5 px-4 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-rose-500/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Sign in with Google to Join</span>
              </button>

              {(popupBlocked || isInIframe) && (
                <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs text-left space-y-2">
                  <div className="flex items-center gap-1.5 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Pop-up blocked or running in preview?</span>
                  </div>
                  <p className="text-[11px] text-amber-200/80 leading-relaxed">
                    Open this invite in a standalone browser tab to sign in with Google without pop-up restrictions:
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

              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleExitRoom}
                  className="text-xs text-slate-500 hover:text-slate-400 transition-colors cursor-pointer"
                >
                  Decline & Go Home
                </button>
              </div>
            </div>
          </div>
        )}

        {!isLoadingRoom && !roomError && !currentRoomId && (!pendingInviteRoomId || !!user) && (
          <HomeScreen
            onCreateRoom={handleCreateRoom}
            onJoinRoomId={handleJoinExistingRoom}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
