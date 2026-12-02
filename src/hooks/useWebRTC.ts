import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  getIceServers, 
  updateCallSession, 
  endCallSession, 
  sendIceCandidate, 
  clearRoomIceCandidates,
  subscribeToCallSession, 
  subscribeToIceCandidates,
  CallSessionDoc,
  IceCandidateDoc 
} from '@/src/services/webrtcService';
import { updateParticipantMedia } from '@/src/services/roomService';
import { Participant } from '@/src/types/room';

export type CallState = 
  | 'idle' 
  | 'permission-denied' 
  | 'no-device' 
  | 'connecting' 
  | 'connected' 
  | 'disconnected' 
  | 'reconnecting';

interface UseWebRTCProps {
  roomId: string;
  currentUserId: string;
  isHost?: boolean;
  partnerParticipant?: Participant | null;
  onSessionEnded?: () => void;
}

export function useWebRTC({
  roomId,
  currentUserId,
  isHost = false,
  partnerParticipant,
  onSessionEnded,
}: UseWebRTCProps) {
  const [callState, setCallState] = useState<CallState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);

  // Active session and peer connection references
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const iceCandidateQueueRef = useRef<RTCIceCandidateInit[]>([]);
  const unsubSessionRef = useRef<(() => void) | null>(null);
  const unsubCandidatesRef = useRef<(() => void) | null>(null);
  const isInCallRef = useRef<boolean>(false);
  const sessionGenRef = useRef<number>(0);
  const processedOfferSdpRef = useRef<string | null>(null);
  const processedAnswerSdpRef = useRef<string | null>(null);

  const partnerUserId = partnerParticipant?.userId;

  // Cleanup helper: thoroughly releases hardware media tracks and peer connection
  const cleanupMediaAndPeer = useCallback(() => {
    isInCallRef.current = false;
    processedOfferSdpRef.current = null;
    processedAnswerSdpRef.current = null;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      localStreamRef.current = null;
      setLocalStream(null);
    }

    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }

    if (unsubSessionRef.current) {
      unsubSessionRef.current();
      unsubSessionRef.current = null;
    }

    if (unsubCandidatesRef.current) {
      unsubCandidatesRef.current();
      unsubCandidatesRef.current = null;
    }

    iceCandidateQueueRef.current = [];
    remoteStreamRef.current = null;
    setRemoteStream(null);
  }, []);

  // Process queued ICE candidates once remote description is set
  const processQueuedCandidates = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) return;

    const queued = [...iceCandidateQueueRef.current];
    iceCandidateQueueRef.current = [];

    for (const candidateInit of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
      } catch (err) {
        console.warn('Error adding queued ICE candidate:', err);
      }
    }
  }, []);

  // Initialize RTCPeerConnection with local stream tracks
  const setupPeerConnection = useCallback((stream: MediaStream, generation: number) => {
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }

    const pc = new RTCPeerConnection({
      iceServers: getIceServers(),
      iceCandidatePoolSize: 2,
    });

    pcRef.current = pc;

    // Attach local media tracks
    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    // Remote track listener (Safely accumulates both audio and video tracks)
    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        remoteStreamRef.current = event.streams[0];
        setRemoteStream(event.streams[0]);
      } else {
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        remoteStreamRef.current.addTrack(event.track);
        setRemoteStream(new MediaStream(remoteStreamRef.current.getTracks()));
      }
    };

    // ICE Candidate generator
    pc.onicecandidate = (event) => {
      if (event.candidate && isInCallRef.current) {
        sendIceCandidate(roomId, {
          senderId: currentUserId,
          candidate: event.candidate.toJSON(),
          type: isHost ? 'caller' : 'callee',
          generation,
        }).catch(console.warn);
      }
    };

    // Connection state listeners
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected') {
        setCallState('connected');
        setErrorMessage(null);
      } else if (state === 'connecting') {
        setCallState('connecting');
      } else if (state === 'disconnected') {
        setCallState('reconnecting');
      } else if (state === 'failed') {
        setCallState('disconnected');
        setErrorMessage(
          'Media connection could not be established between devices. If on two different cellular/restricted networks, a TURN relay server is required.'
        );
      } else if (state === 'closed') {
        setCallState('idle');
      }
    };

    pc.oniceconnectionstatechange = () => {
      const iceState = pc.iceConnectionState;
      if (iceState === 'connected' || iceState === 'completed') {
        setCallState('connected');
        setErrorMessage(null);
      } else if (iceState === 'disconnected') {
        setCallState('reconnecting');
      } else if (iceState === 'failed') {
        setCallState('disconnected');
        setErrorMessage(
          'Direct network route unavailable. STUN traversal failed; TURN relay server required for cross-network connectivity.'
        );
      }
    };

    return pc;
  }, [roomId, currentUserId, isHost]);

  // Explicit user action: Join Call
  const joinCall = useCallback(async () => {
    setErrorMessage(null);
    setCallState('connecting');

    try {
      // 1. Request Camera & Mic with echo cancellation
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      localStreamRef.current = stream;
      setLocalStream(stream);
      isInCallRef.current = true;

      // 2. Mark participant media as active in Firestore
      await updateParticipantMedia(roomId, {
        audioEnabled: true,
        videoEnabled: true,
      });

      // 3. New call generation epoch
      const generation = Date.now();
      sessionGenRef.current = generation;

      const pc = setupPeerConnection(stream, generation);

      // 4. Subscribe to ICE candidates from partner
      unsubCandidatesRef.current = subscribeToIceCandidates(
        roomId,
        async (iceDoc: IceCandidateDoc) => {
          if (iceDoc.senderId === currentUserId) return;
          if (!iceDoc.candidate) return;

          if (pc.remoteDescription && pc.remoteDescription.type) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(iceDoc.candidate));
            } catch (err) {
              console.warn('Failed adding remote ICE candidate:', err);
            }
          } else {
            iceCandidateQueueRef.current.push(iceDoc.candidate);
          }
        },
        (err) => console.warn('ICE candidate subscription error:', err),
        generation - 5000 // Accept candidates from this session
      );

      // 5. Host is designated Caller / Offerer:
      if (isHost) {
        clearRoomIceCandidates(roomId).catch(console.warn);

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);

        await updateCallSession(roomId, {
          status: 'calling',
          callerId: currentUserId,
          calleeId: partnerUserId || '',
          offer: { type: offer.type, sdp: offer.sdp || '' },
          answer: null,
          generation,
        });
      }

      // 6. Real-time Offer/Answer signaling listener
      unsubSessionRef.current = subscribeToCallSession(
        roomId,
        async (session: CallSessionDoc | null) => {
          if (!session || !isInCallRef.current) return;

          // Remote session ended
          if (session.status === 'ended') {
            cleanupMediaAndPeer();
            setCallState('idle');
            if (onSessionEnded) onSessionEnded();
            return;
          }

          // Case A: Callee receives Offer -> sets Remote Description -> creates Answer
          if (!isHost && session.offer && session.offer.sdp) {
            if (processedOfferSdpRef.current !== session.offer.sdp) {
              processedOfferSdpRef.current = session.offer.sdp;
              try {
                if (pc.signalingState !== 'stable') {
                  // Rollback if needed
                  await Promise.all([
                    pc.setLocalDescription({ type: 'rollback' }),
                    pc.setRemoteDescription(new RTCSessionDescription(session.offer as RTCSessionDescriptionInit)),
                  ]);
                } else {
                  await pc.setRemoteDescription(new RTCSessionDescription(session.offer as RTCSessionDescriptionInit));
                }

                await processQueuedCandidates();

                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);

                await updateCallSession(roomId, {
                  status: 'connected',
                  calleeId: currentUserId,
                  answer: { type: answer.type, sdp: answer.sdp || '' },
                  generation: session.generation || generation,
                });
              } catch (err) {
                console.error('Failed handling remote offer:', err);
              }
            }
          }

          // Case B: Caller receives Answer -> sets Remote Description
          if (isHost && session.answer && session.answer.sdp) {
            if (processedAnswerSdpRef.current !== session.answer.sdp) {
              processedAnswerSdpRef.current = session.answer.sdp;
              if (pc.signalingState === 'have-local-offer') {
                try {
                  await pc.setRemoteDescription(new RTCSessionDescription(session.answer as RTCSessionDescriptionInit));
                  await processQueuedCandidates();
                } catch (err) {
                  console.error('Failed handling remote answer:', err);
                }
              }
            }
          }
        },
        (err) => console.warn('Call session subscription error:', err)
      );

    } catch (err: any) {
      console.error('getUserMedia / JoinCall error:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCallState('permission-denied');
        setErrorMessage(
          'Camera or microphone permission was denied. Please tap the lock/camera icon in your browser address bar to allow access.'
        );
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCallState('no-device');
        setErrorMessage('No camera or microphone was found on this device.');
      } else if (err.name === 'NotReadableError') {
        setCallState('no-device');
        setErrorMessage('Camera or microphone is currently in use by another application.');
      } else {
        setCallState('disconnected');
        setErrorMessage(err.message || 'Could not start call.');
      }
      cleanupMediaAndPeer();
    }
  }, [
    roomId,
    currentUserId,
    isHost,
    partnerUserId,
    setupPeerConnection,
    processQueuedCandidates,
    cleanupMediaAndPeer,
    onSessionEnded,
  ]);

  // Explicit user action: Leave Call
  const leaveCall = useCallback(async () => {
    cleanupMediaAndPeer();
    setCallState('idle');
    setErrorMessage(null);

    try {
      await updateParticipantMedia(roomId, {
        audioEnabled: false,
        videoEnabled: false,
      });

      if (isHost) {
        await endCallSession(roomId);
      } else {
        await updateCallSession(roomId, {
          status: 'calling',
          answer: null,
        });
      }
    } catch (err) {
      console.warn('Error clearing call session on leave:', err);
    }
  }, [roomId, isHost, cleanupMediaAndPeer]);

  // Toggle Microphone Mute
  const toggleMic = useCallback(() => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMicMuted(!audioTrack.enabled);
        updateParticipantMedia(roomId, { audioEnabled: audioTrack.enabled }).catch(console.warn);
      }
    }
  }, [roomId]);

  // Toggle Camera Off / On
  const toggleCam = useCallback(() => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCamOff(!videoTrack.enabled);
        updateParticipantMedia(roomId, { videoEnabled: videoTrack.enabled }).catch(console.warn);
      }
    }
  }, [roomId]);

  // Clean up on unmount or tab close
  useEffect(() => {
    const handleBeforeUnload = () => {
      cleanupMediaAndPeer();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      cleanupMediaAndPeer();
    };
  }, [cleanupMediaAndPeer]);

  return {
    callState,
    errorMessage,
    localStream,
    remoteStream,
    isMicMuted,
    isCamOff,
    joinCall,
    leaveCall,
    toggleMic,
    toggleCam,
    retryCall: joinCall,
  };
}
