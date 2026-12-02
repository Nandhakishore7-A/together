export interface VideoState {
  videoId: string;
  videoTitle?: string;
  isPlaying: boolean;
  currentTime: number;
  updatedBy: string;
  updatedByName?: string;
  updatedAt: number; // Client timestamp in ms (Date.now())
  action?: 'play' | 'pause' | 'seek' | 'change_video';
  actionDetails?: string;
}

export interface EphemeralReaction {
  emoji: string;
  senderId: string;
  senderName: string;
  timestamp: number;
}

export interface Room {
  id: string;
  creatorId: string;
  creatorName: string;
  status: 'waiting' | 'active' | 'ended';
  participantCount: number;
  participantIds: string[];
  endedReason?: string;
  videoState?: VideoState;
  recentReaction?: EphemeralReaction;
  createdAt?: any;
  updatedAt?: any;
  endedAt?: any;
}

export interface Participant {
  userId: string;
  displayName: string;
  role: 'host' | 'guest';
  isOnline: boolean;
  audioEnabled?: boolean;
  videoEnabled?: boolean;
  joinedAt?: any;
  lastActiveAt?: any;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  sessionId?: string;
  createdTimestamp?: number;
  createdAt: any;
}
