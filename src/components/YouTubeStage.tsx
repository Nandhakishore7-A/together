import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Youtube, 
  Search, 
  Check, 
  Play, 
  Pause, 
  RotateCcw, 
  RotateCw,
  Volume2, 
  VolumeX, 
  Maximize, 
  AlertCircle, 
  Sparkles, 
  Radio, 
  X,
  Volume1,
  ExternalLink,
  Loader2
} from 'lucide-react';
import { Room, VideoState, ChatMessage } from '@/src/types/room';
import { updateRoomVideoState, sendEphemeralReaction } from '@/src/services/roomService';
import { loadYouTubeIframeApi, YTPlayer } from '@/src/lib/youtubeApi';
import { parseYouTubeUrl, formatTime, SAMPLE_VIDEOS } from '@/src/lib/youtubeUtils';
import { ReactionOverlay } from './ReactionOverlay';

interface YouTubeStageProps {
  room: Room;
  currentUserId: string;
  currentUserDisplayName: string;
  latestMessage?: ChatMessage | null;
}

export const YouTubeStage: React.FC<YouTubeStageProps> = ({
  room,
  currentUserId,
  currentUserDisplayName,
  latestMessage,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);

  // Synchronization and anti-loop references
  const isApplyingRemoteUpdateRef = useRef<boolean>(false);
  const lastProcessedUpdatedAtRef = useRef<number>(0);
  const lastBroadcastTimeRef = useRef<number>(0);
  const isUserScrubbingRef = useRef<boolean>(false);
  const timerIntervalRef = useRef<any>(null);

  // Active loaded video ID tracker (Guarantees single normalized video ID path for both participants)
  const activeVideoIdRef = useRef<string>('');
  const handlePlayerStateChangeRef = useRef<(data: number) => void>(() => {});
  const handlePlayerErrorRef = useRef<(code: number) => void>(() => {});

  // Floating overlay message state (Requirement: new messages briefly appear over video, then fade away)
  const [overlayMessage, setOverlayMessage] = useState<ChatMessage | null>(null);

  useEffect(() => {
    if (!latestMessage) return;
    setOverlayMessage(latestMessage);
    const timer = setTimeout(() => {
      setOverlayMessage(null);
    }, 4500);
    return () => clearTimeout(timer);
  }, [latestMessage?.id, latestMessage?.createdTimestamp]);

  // Local Player UI State
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const [isApiLoaded, setIsApiLoaded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLocalPlaying, setIsLocalPlaying] = useState(false);
  const [volume, setVolume] = useState(() => {
    const saved = localStorage.getItem('together_player_volume');
    return saved !== null ? parseInt(saved, 10) : 80;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [videoError, setVideoError] = useState<{ code: number; message: string } | null>(null);

  // URL modal & change state
  const [inputOpen, setInputOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isSubmittingUrl, setIsSubmittingUrl] = useState(false);

  // Notification pill for last remote action
  const [actionNotification, setActionNotification] = useState<string | null>(null);

  const videoState = room.videoState || {
    videoId: 'jfKfPfyJRdk',
    isPlaying: false,
    currentTime: 0,
    updatedBy: room.creatorId,
    updatedByName: room.creatorName,
    updatedAt: Date.now(),
  };

  // 1. Load YouTube IFrame API script once
  useEffect(() => {
    loadYouTubeIframeApi().then(() => {
      setIsApiLoaded(true);
    });
  }, []);

  // 2. Initialize YouTube Player once API is loaded
  useEffect(() => {
    if (!isApiLoaded || !containerRef.current) return;

    let isSubscribed = true;
    const playerId = `yt-player-${room.id}`;

    // Create a target div inside container
    const mountNode = document.createElement('div');
    mountNode.id = playerId;
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(mountNode);

    // Calculate initial start seconds for late joiners
    const initialElapsed = videoState.isPlaying 
      ? Math.max(0, (Date.now() - (videoState.updatedAt || Date.now())) / 1000)
      : 0;
    const initialStart = Math.max(0, Math.floor((videoState.currentTime || 0) + initialElapsed));

    const initialVideoId = videoState.videoId || 'jfKfPfyJRdk';
    activeVideoIdRef.current = initialVideoId;

    const player = new window.YT!.Player(playerId, {
      width: '100%',
      height: '100%',
      videoId: initialVideoId,
      playerVars: {
        autoplay: videoState.isPlaying ? 1 : 0,
        controls: 1, // Native YouTube controls remain available
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        start: initialStart,
      },
      events: {
        onReady: (event) => {
          if (!isSubscribed) return;
          playerRef.current = event.target;
          activeVideoIdRef.current = initialVideoId;
          setIsPlayerReady(true);
          setVideoError(null);

          // Apply local volume preference
          event.target.setVolume(volume);
          if (isMuted) event.target.mute();

          // Sync initial position
          if (initialStart > 0) {
            event.target.seekTo(initialStart, true);
          }

          if (videoState.isPlaying) {
            try {
              event.target.playVideo();
            } catch {
              setAutoplayBlocked(true);
            }
          }
        },
        onStateChange: (event) => {
          if (!isSubscribed) return;
          handlePlayerStateChangeRef.current(event.data);
        },
        onError: (event) => {
          if (!isSubscribed) return;
          handlePlayerErrorRef.current(event.data);
        },
      },
    });

    return () => {
      isSubscribed = false;
      if (playerRef.current && typeof playerRef.current.destroy === 'function') {
        try {
          playerRef.current.destroy();
        } catch {}
      }
      playerRef.current = null;
      setIsPlayerReady(false);
    };
  }, [isApiLoaded, room.id]);

  // Handle YouTube Error events
  const handlePlayerError = (errorCode: number) => {
    let msg = 'Could not load this video.';
    if (errorCode === 101 || errorCode === 150) {
      msg = 'The owner of this video has disabled playback in embedded players. Please choose another YouTube video.';
    } else if (errorCode === 100) {
      msg = 'This video has been removed or is marked as private.';
    } else if (errorCode === 2) {
      msg = 'Invalid YouTube video ID or link.';
    } else if (errorCode === 5) {
      msg = 'HTML5 playback error. Please try another video.';
    }
    setVideoError({ code: errorCode, message: msg });
  };
  handlePlayerErrorRef.current = handlePlayerError;

  // 3. Handle Player State changes from user interactions
  const handlePlayerStateChange = (stateData: number) => {
    const player = playerRef.current;
    if (!player) return;

    const YTState = window.YT?.PlayerState;
    if (!YTState) return;

    if (stateData === YTState.PLAYING) {
      setIsLocalPlaying(true);
      setAutoplayBlocked(false);
      setVideoError(null);

      // Check duration
      const dur = player.getDuration();
      if (dur > 0) setDuration(dur);

      // If triggered by a remote sync, DO NOT broadcast back to avoid loops!
      if (isApplyingRemoteUpdateRef.current) {
        return;
      }

      // Local user pressed Play
      const cur = player.getCurrentTime() || 0;
      broadcastVideoChange({
        videoId: activeVideoIdRef.current || videoState.videoId,
        isPlaying: true,
        currentTime: cur,
        action: 'play',
        actionDetails: 'started playback',
      });
    } else if (stateData === YTState.PAUSED) {
      setIsLocalPlaying(false);

      if (isApplyingRemoteUpdateRef.current) {
        return;
      }

      // Local user pressed Pause
      const cur = player.getCurrentTime() || 0;
      broadcastVideoChange({
        videoId: activeVideoIdRef.current || videoState.videoId,
        isPlaying: false,
        currentTime: cur,
        action: 'pause',
        actionDetails: 'paused video',
      });
    } else if (stateData === YTState.ENDED) {
      setIsLocalPlaying(false);
    }
  };
  handlePlayerStateChangeRef.current = handlePlayerStateChange;

  // 4. Broadcast changes to Firestore (throttled to at least 250ms apart, unless changing video ID)
  const broadcastVideoChange = async (update: Partial<VideoState>) => {
    const player = playerRef.current;
    const now = Date.now();

    const isVideoChange = update.videoId && update.videoId !== (activeVideoIdRef.current || videoState.videoId);
    if (!isVideoChange && now - lastBroadcastTimeRef.current < 250) {
      return;
    }
    lastBroadcastTimeRef.current = now;

    // Only set lastProcessedUpdatedAtRef for play/pause/seek events to prevent re-echo.
    // NEVER suppress videoId changes: both participants must process video changes symmetrically!
    if (!isVideoChange) {
      lastProcessedUpdatedAtRef.current = now;
    }

    const newPayload: VideoState = {
      videoId: update.videoId || activeVideoIdRef.current || videoState.videoId,
      videoTitle: update.videoTitle || videoState.videoTitle,
      isPlaying: update.isPlaying ?? videoState.isPlaying,
      currentTime: update.currentTime ?? (player ? player.getCurrentTime() : 0),
      action: update.action || 'play',
      actionDetails: update.actionDetails,
      updatedBy: currentUserId,
      updatedByName: currentUserDisplayName || 'You',
      updatedAt: now,
    };

    try {
      await updateRoomVideoState(room.id, newPayload);
    } catch (err) {
      console.error('Failed to sync video state:', err);
    }
  };

  // 5. Apply Remote State updates from Firestore
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !isPlayerReady) return;

    const targetVideoId = videoState.videoId || 'jfKfPfyJRdk';

    // PATH 1: Video ID changed — applies to BOTH participants through the EXACT SAME path!
    if (targetVideoId !== activeVideoIdRef.current) {
      activeVideoIdRef.current = targetVideoId;
      setVideoError(null);
      isApplyingRemoteUpdateRef.current = true;

      const elapsed = videoState.isPlaying 
        ? Math.max(0, (Date.now() - (videoState.updatedAt || Date.now())) / 1000)
        : 0;
      const targetTime = Math.max(0, Math.floor((videoState.currentTime || 0) + elapsed));

      if (videoState.isPlaying) {
        player.loadVideoById(targetVideoId, targetTime);
      } else {
        player.cueVideoById(targetVideoId, targetTime);
      }

      if (videoState.updatedBy && videoState.updatedBy !== currentUserId && videoState.updatedByName) {
        setActionNotification(`${videoState.updatedByName} changed the video`);
        setTimeout(() => setActionNotification(null), 4000);
      }

      setTimeout(() => {
        isApplyingRemoteUpdateRef.current = false;
      }, 1000);
      return;
    }

    // PATH 2: Play/Pause/Seek sync within the currently loaded video
    const remoteUpdatedAt = videoState.updatedAt || 0;

    // Ignore if this is an echo of our own play/pause that was already handled locally
    if (remoteUpdatedAt && remoteUpdatedAt === lastProcessedUpdatedAtRef.current) {
      return;
    }
    lastProcessedUpdatedAtRef.current = remoteUpdatedAt;

    // Show banner notifying who changed playback (if from partner)
    if (videoState.updatedBy && videoState.updatedBy !== currentUserId && videoState.updatedByName) {
      const name = videoState.updatedByName;
      let label = `${name} `;
      if (videoState.action === 'play') label += 'started playback';
      else if (videoState.action === 'pause') label += 'paused playback';
      else if (videoState.action === 'seek') label += `jumped to ${formatTime(videoState.currentTime)}`;
      else label += 'updated playback';

      setActionNotification(label);
      setTimeout(() => setActionNotification(null), 4000);
    }

    // Set guard flag to prevent control loops
    isApplyingRemoteUpdateRef.current = true;

    try {
      const elapsed = videoState.isPlaying 
        ? Math.max(0, (Date.now() - remoteUpdatedAt) / 1000)
        : 0;
      const expectedTime = Math.max(0, (videoState.currentTime || 0) + elapsed);
      const localTime = player.getCurrentTime() || 0;
      const drift = Math.abs(localTime - expectedTime);

      // Only seek if drift is meaningful (> 2.0 seconds) to avoid constant micro-seeking
      if (drift > 2.0) {
        player.seekTo(expectedTime, true);
        setCurrentTime(expectedTime);
      }

      // Sync Play / Pause state
      const playerState = player.getPlayerState();
      const YTState = window.YT?.PlayerState;

      if (videoState.isPlaying) {
        if (playerState !== YTState?.PLAYING && playerState !== YTState?.BUFFERING) {
          try {
            player.playVideo();
          } catch {
            setAutoplayBlocked(true);
          }
        }
      } else {
        if (playerState === YTState?.PLAYING || playerState === YTState?.BUFFERING) {
          player.pauseVideo();
        }
      }
    } finally {
      setTimeout(() => {
        isApplyingRemoteUpdateRef.current = false;
      }, 700);
    }
  }, [
    videoState.videoId,
    videoState.isPlaying,
    videoState.currentTime,
    videoState.updatedAt,
    isPlayerReady,
  ]);

  // 6. Time tracker ticker and drift monitor while playing
  useEffect(() => {
    timerIntervalRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player || !isPlayerReady) return;

      if (!isUserScrubbingRef.current) {
        const time = player.getCurrentTime() || 0;
        setCurrentTime(time);
        const dur = player.getDuration() || 0;
        if (dur > 0 && dur !== duration) setDuration(dur);
      }

      // Periodic gentle drift correction if partner is playing
      if (
        videoState.isPlaying &&
        !isApplyingRemoteUpdateRef.current &&
        !isUserScrubbingRef.current &&
        videoState.updatedAt
      ) {
        const elapsed = (Date.now() - videoState.updatedAt) / 1000;
        const expected = (videoState.currentTime || 0) + elapsed;
        const cur = player.getCurrentTime() || 0;
        // If drift exceeds 3.5s, gently seek
        if (Math.abs(cur - expected) > 3.5 && expected < (player.getDuration() || 99999)) {
          isApplyingRemoteUpdateRef.current = true;
          player.seekTo(expected, true);
          setTimeout(() => {
            isApplyingRemoteUpdateRef.current = false;
          }, 500);
        }
      }
    }, 500);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [isPlayerReady, videoState.isPlaying, videoState.updatedAt, videoState.currentTime, duration]);

  // User Actions: Play / Pause button
  const handleTogglePlay = () => {
    const player = playerRef.current;
    if (!player) return;

    if (isLocalPlaying) {
      player.pauseVideo();
      broadcastVideoChange({
        isPlaying: false,
        currentTime: player.getCurrentTime(),
        action: 'pause',
        actionDetails: 'paused video',
      });
    } else {
      setAutoplayBlocked(false);
      player.playVideo();
      broadcastVideoChange({
        isPlaying: true,
        currentTime: player.getCurrentTime(),
        action: 'play',
        actionDetails: 'started playback',
      });
    }
  };

  // User Action: Relative Seek (-10s / +10s)
  const handleRelativeSeek = (seconds: number) => {
    const player = playerRef.current;
    if (!player) return;

    const cur = player.getCurrentTime() || 0;
    const dur = player.getDuration() || 0;
    const target = Math.max(0, Math.min(dur || 99999, cur + seconds));

    player.seekTo(target, true);
    setCurrentTime(target);

    broadcastVideoChange({
      currentTime: target,
      action: 'seek',
      actionDetails: `jumped to ${formatTime(target)}`,
    });
  };

  // User Action: Scrubber Seek
  const handleScrubberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = parseFloat(e.target.value);
    setCurrentTime(newTime);
  };

  const handleScrubberStart = () => {
    isUserScrubbingRef.current = true;
  };

  const handleScrubberCommit = (e: React.MouseEvent<HTMLInputElement> | React.TouchEvent<HTMLInputElement>) => {
    isUserScrubbingRef.current = false;
    const player = playerRef.current;
    if (!player) return;

    const targetTime = currentTime;
    player.seekTo(targetTime, true);

    broadcastVideoChange({
      currentTime: targetTime,
      action: 'seek',
      actionDetails: `jumped to ${formatTime(targetTime)}`,
    });
  };

  // User Action: Local Volume change (Never sent to partner!)
  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    setVolume(val);
    localStorage.setItem('together_player_volume', String(val));
    if (playerRef.current) {
      playerRef.current.setVolume(val);
      if (val === 0) {
        playerRef.current.mute();
        setIsMuted(true);
      } else if (isMuted) {
        playerRef.current.unMute();
        setIsMuted(false);
      }
    }
  };

  const handleToggleMute = () => {
    const player = playerRef.current;
    if (!player) return;

    if (isMuted) {
      player.unMute();
      player.setVolume(volume > 0 ? volume : 50);
      setIsMuted(false);
    } else {
      player.mute();
      setIsMuted(true);
    }
  };

  // User Action: Change Video URL
  const handleSubmitUrl = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setUrlError(null);

    const parseResult = parseYouTubeUrl(urlInput);
    if (!parseResult.videoId) {
      setUrlError(parseResult.error || 'Invalid YouTube link.');
      return;
    }

    setIsSubmittingUrl(true);
    try {
      setVideoError(null);
      await broadcastVideoChange({
        videoId: parseResult.videoId,
        isPlaying: true,
        currentTime: 0,
        action: 'change_video',
        actionDetails: 'loaded a new video',
      });
      setUrlInput('');
      setInputOpen(false);
    } catch (err: any) {
      setUrlError(err.message || 'Failed to update video.');
    } finally {
      setIsSubmittingUrl(false);
    }
  };

  // Select Sample Video
  const handleSelectSample = (sampleId: string) => {
    setUrlInput(sampleId);
    setUrlError(null);
  };

  // Unlock Autoplay on Tap
  const handleUnlockAutoplay = () => {
    const player = playerRef.current;
    if (player) {
      setAutoplayBlocked(false);
      player.unMute();
      player.playVideo();
    }
  };

  // Fullscreen
  const handleFullscreen = () => {
    if (containerRef.current) {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(console.warn);
      } else {
        containerRef.current.parentElement?.requestFullscreen().catch(console.warn);
      }
    }
  };

  return (
    <div className="flex flex-col bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl backdrop-blur-md relative">
      {/* Top Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950/90 border-b border-slate-800/80 text-xs gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-red-600/20 text-red-400 flex items-center justify-center shrink-0">
            <Youtube className="w-4 h-4 text-red-500" />
          </div>
          <span className="font-bold text-slate-100 truncate">YouTube Synchronized Stage</span>

          {/* Sync indicator */}
          <div className="hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Synced</span>
          </div>

          {/* Subtle Indicator: Playback Paused (Requirement 5) */}
          {!videoState.isPlaying && (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[10px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span>Paused</span>
            </div>
          )}
        </div>

        {/* Change Video Button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              setInputOpen(!inputOpen);
              setUrlError(null);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-all text-xs font-semibold border border-slate-700/60 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-rose-400" />
            <span>{inputOpen ? 'Close' : 'Change Video'}</span>
          </button>
        </div>
      </div>

      {/* Action Notification Banner (Showing which participant changed playback) */}
      {actionNotification && (
        <div className="bg-rose-500/15 border-b border-rose-500/30 px-4 py-1.5 text-xs text-rose-300 flex items-center justify-between gap-2 animate-fade-in">
          <div className="flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
            <span className="font-medium">{actionNotification}</span>
          </div>
          <button
            onClick={() => setActionNotification(null)}
            className="text-rose-400 hover:text-white p-0.5"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Change Video Panel */}
      {inputOpen && (
        <div className="p-4 bg-slate-950/95 border-b border-slate-800 animate-fade-in">
          <form onSubmit={handleSubmitUrl} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Enter YouTube Watch, Short, or youtu.be URL
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                  className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-rose-500 font-mono"
                />
                <button
                  type="submit"
                  disabled={!urlInput.trim() || isSubmittingUrl}
                  className="px-4 py-2.5 bg-rose-500 hover:bg-rose-600 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-md shadow-rose-500/20"
                >
                  {isSubmittingUrl ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Sync to Room</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {urlError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{urlError}</span>
              </div>
            )}

            {/* Quick Sample Video Chips */}
            <div>
              <span className="text-[11px] text-slate-400 font-medium block mb-1.5">
                Or try a popular sample video:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_VIDEOS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSelectSample(sample.id)}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Main Video Viewport (16:9 container) */}
      <div className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden group">
        {/* Mount container for YouTube IFrame API */}
        <div ref={containerRef} className="w-full h-full" />

        {/* Loading state overlay */}
        {!isPlayerReady && !videoError && (
          <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center text-slate-400 gap-3">
            <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
            <p className="text-xs font-medium">Connecting to YouTube Player...</p>
          </div>
        )}

        {/* Video Error Overlay (When embedding disabled, unavailable, or invalid) */}
        {videoError && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center text-center p-6 z-20">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 mb-3">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-white mb-1.5">Video Cannot Be Played</h4>
            <p className="text-xs text-slate-300 max-w-sm mb-4 leading-relaxed">
              {videoError.message}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setInputOpen(true)}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-md shadow-rose-500/20 transition-all cursor-pointer"
              >
                Choose Another Video
              </button>
            </div>
          </div>
        )}

        {/* Browser Autoplay Blocked Overlay (Requirement 10) */}
        {autoplayBlocked && !videoError && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 z-20 text-center animate-fade-in">
            <button
              onClick={handleUnlockAutoplay}
              className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-rose-500 to-pink-600 hover:scale-105 active:scale-95 text-white flex items-center justify-center shadow-2xl shadow-rose-500/40 mb-3 transition-transform cursor-pointer"
              title="Tap to play"
            >
              <Play className="w-8 h-8 ml-1" />
            </button>
            <h3 className="font-extrabold text-base text-white mb-1">
              Tap to start watching together
            </h3>
            <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
              Your browser requires a quick tap before playing synchronized sound.
            </p>
          </div>
        )}

        {/* Floating Overlay for incoming chat messages over the video */}
        {overlayMessage && (
          <div className="absolute bottom-4 left-4 z-20 max-w-[85%] sm:max-w-md bg-slate-950/85 backdrop-blur-md border border-slate-700/80 rounded-2xl px-3.5 py-2 shadow-2xl flex items-center gap-2.5 animate-fade-in pointer-events-none">
            <div className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
            <div className="text-xs truncate">
              <span className="font-bold text-rose-300 mr-1.5">{overlayMessage.senderName}:</span>
              <span className="text-slate-100 font-medium">{overlayMessage.text}</span>
            </div>
          </div>
        )}

        {/* Ephemeral Reaction Bubbles Overlay (Requirement 4) */}
        <ReactionOverlay recentReaction={room.recentReaction} />
      </div>

      {/* Synchronized Player Control Bar */}
      <div className="px-4 py-3 bg-slate-950/90 border-t border-slate-800/80 flex flex-col gap-2">
        {/* Scrubber and Time */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-mono text-slate-400 min-w-[38px]">
            {formatTime(currentTime)}
          </span>

          <input
            type="range"
            min={0}
            max={duration || 100}
            step={1}
            value={currentTime}
            onChange={handleScrubberChange}
            onMouseDown={handleScrubberStart}
            onTouchStart={handleScrubberStart}
            onMouseUp={handleScrubberCommit}
            onTouchEnd={handleScrubberCommit}
            className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-rose-500 focus:outline-none"
          />

          <span className="text-[11px] font-mono text-slate-500 min-w-[38px] text-right">
            {formatTime(duration)}
          </span>
        </div>

        {/* Control Buttons */}
        <div className="flex items-center justify-between gap-2">
          {/* Left: Playback Controls (Synchronized across both devices) */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={handleTogglePlay}
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-rose-500/20 transition-all cursor-pointer"
              title={isLocalPlaying ? 'Pause for both' : 'Play for both'}
            >
              {isLocalPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              <span className="hidden sm:inline">{isLocalPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              onClick={() => handleRelativeSeek(-10)}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs transition-colors cursor-pointer"
              title="Jump back 10 seconds (synced)"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              onClick={() => handleRelativeSeek(10)}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs transition-colors cursor-pointer"
              title="Jump forward 10 seconds (synced)"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            {/* Quick Shared Reactions Bar (Requirement 4) */}
            <div className="flex items-center gap-0.5 bg-slate-900/90 border border-slate-800 rounded-xl px-1.5 py-0.5" role="toolbar" aria-label="Shared reactions">
              {['❤️', '😂', '😮', '🔥'].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => sendEphemeralReaction(room.id, emoji, currentUserDisplayName)}
                  className="text-xs hover:scale-125 transition-transform p-1 rounded hover:bg-slate-800 cursor-pointer active:scale-95"
                  title={`Send ${emoji} reaction`}
                  aria-label={`Send ${emoji} reaction`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            {videoState.updatedByName && (
              <span className="hidden md:inline-block text-[11px] text-slate-500 ml-2">
                Last changed by <strong className="text-slate-400 font-semibold">{videoState.updatedByName}</strong>
              </span>
            )}
          </div>

          {/* Right: Local Volume and Fullscreen (Local to each device - Requirement 12) */}
          <div className="flex items-center gap-2">
            {/* Volume control */}
            <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-800/80 rounded-xl px-2.5 py-1">
              <button
                onClick={handleToggleMute}
                className="text-slate-400 hover:text-white transition-colors p-1"
                title={isMuted ? 'Unmute (local)' : 'Mute (local)'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : volume < 50 ? (
                  <Volume1 className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-14 sm:w-20 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-rose-500 focus:outline-none"
                title={`Local Volume: ${isMuted ? 0 : volume}%`}
              />
            </div>

            {/* Fullscreen Button */}
            <button
              onClick={handleFullscreen}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors cursor-pointer"
              title="Toggle fullscreen"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
