import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, 
  MessageSquare, 
  X, 
  Sparkles, 
  ShieldCheck, 
  Info, 
  AlertCircle, 
  Loader2,
  Trash2
} from 'lucide-react';
import { ChatMessage } from '@/src/types/room';
import { sendChatMessage, MAX_MESSAGE_LENGTH } from '@/src/services/chatService';

interface ChatAreaProps {
  roomId: string;
  senderName: string;
  sessionId?: string;
  messages: ChatMessage[];
  isOpen: boolean;
  onClose?: () => void;
  isMobileModal?: boolean;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  roomId,
  senderName,
  sessionId,
  messages,
  isOpen,
  onClose,
  isMobileModal,
}) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showPrivacyInfo, setShowPrivacyInfo] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;

    if (clean.length > MAX_MESSAGE_LENGTH) {
      setSendError(`Message exceeds ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    setSending(true);
    setSendError(null);

    try {
      await sendChatMessage(roomId, clean, senderName, sessionId);
      setText('');
      // Scroll to bottom after sending
      setTimeout(scrollToBottom, 50);
    } catch (err: any) {
      // Intentionally do not log user chat text to console for privacy
      console.warn('Chat dispatch failed due to network or permission error');
      setSendError(err.message || 'Failed to send message. Please check connection and try again.');
    } finally {
      setSending(false);
    }
  };

  const sendQuickReaction = async (reaction: string) => {
    try {
      await sendChatMessage(roomId, reaction, senderName, sessionId);
      setTimeout(scrollToBottom, 50);
    } catch (err) {
      setSendError('Failed to send reaction.');
    }
  };

  if (!isOpen && isMobileModal) return null;

  const remainingChars = MAX_MESSAGE_LENGTH - text.length;

  return (
    <div
      className={`flex flex-col bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden ${
        isMobileModal
          ? 'fixed inset-x-3 bottom-16 top-16 z-50 max-w-md mx-auto shadow-2xl max-h-[85dvh]'
          : 'w-full h-full'
      }`}
    >
      {/* Chat header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-slate-950/80">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-rose-400" />
          <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200">Room Chat</h3>
          <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded-full font-mono">
            {messages.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Privacy Info Toggle */}
          <button
            onClick={() => setShowPrivacyInfo(!showPrivacyInfo)}
            className="p-1 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition-colors cursor-pointer"
            title="Session privacy details"
          >
            <Info className="w-3.5 h-3.5" />
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Privacy Notice Banner */}
      <div className="px-3 py-1.5 bg-slate-950/60 border-b border-slate-800/80 flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
          <span>Session-only privacy • Rejoining clears previous chat</span>
        </div>
      </div>

      {/* Expandable Privacy Info Drawer */}
      {showPrivacyInfo && (
        <div className="p-3 bg-slate-950/95 border-b border-rose-500/30 text-xs text-slate-300 space-y-1.5 animate-fade-in">
          <div className="font-bold text-rose-300 text-[11px] flex items-center justify-between">
            <span>How Chat Privacy Works in Together:</span>
            <button
              onClick={() => setShowPrivacyInfo(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <ul className="text-[11px] text-slate-400 space-y-1 list-disc list-inside leading-relaxed">
            <li>
              <strong>Episodic Rejoin Privacy:</strong> Messages are delivered only while your current browser tab is active. If you close your tab and reopen the link, old messages will not be restored.
            </li>
            <li>
              <strong>Continuous Session:</strong> If your partner stays in the room without leaving, their screen retains their active conversation until they close their session.
            </li>
            <li>
              <strong>Permanent Destruction:</strong> When the room ends, all message records in the database are purged and blocked by security rules.
            </li>
          </ul>
        </div>
      )}

      {/* Messages list */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs overscroll-contain">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 text-slate-500">
            <Sparkles className="w-6 h-6 text-slate-600 mb-2" />
            <p className="font-medium text-slate-300 text-xs">No messages in this session</p>
            <p className="text-[11px] text-slate-500 mt-1 max-w-[200px] leading-relaxed">
              Say hi! Messages appear in real-time and float briefly over the video player.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderName === senderName;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} animate-fade-in`}
              >
                <span className="text-[10px] text-slate-500 mb-0.5 px-1 font-medium">
                  {isMe ? 'You' : msg.senderName}
                </span>
                <div
                  className={`px-3 py-2 rounded-2xl max-w-[85%] break-words leading-relaxed text-xs shadow-sm ${
                    isMe
                      ? 'bg-rose-500 text-white rounded-tr-sm'
                      : 'bg-slate-800 text-slate-100 rounded-tl-sm border border-slate-700/60'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick reaction chips */}
      <div className="px-3 py-1.5 border-t border-slate-800/80 bg-slate-950/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {['❤️', '😂', '🔥', '🍿', '😮', '👏', '🎬', '👋'].map((emoji) => (
          <button
            key={emoji}
            onClick={() => sendQuickReaction(emoji)}
            className="text-xs hover:scale-125 transition-transform p-1 rounded hover:bg-slate-800/80 cursor-pointer"
            title={`React ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Error alert if send failed */}
      {sendError && (
        <div className="px-3 py-1.5 bg-rose-500/10 border-t border-rose-500/30 text-rose-400 text-[11px] flex items-center justify-between">
          <div className="flex items-center gap-1.5 truncate">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{sendError}</span>
          </div>
          <button onClick={() => setSendError(null)} className="p-0.5 hover:text-white">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Input bar (Keeps keyboard accessible on mobile) */}
      <form
        onSubmit={handleSend}
        className="p-2.5 bg-slate-950 border-t border-slate-800 flex items-center gap-2 sticky bottom-0"
      >
        <div className="flex-1 relative">
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (sendError) setSendError(null);
            }}
            placeholder="Type a message..."
            maxLength={MAX_MESSAGE_LENGTH}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-3 pr-12 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
          />
          {text.length > 300 && (
            <span
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono ${
                remainingChars < 20 ? 'text-rose-400' : 'text-slate-500'
              }`}
            >
              {remainingChars}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="p-2 bg-rose-500 hover:bg-rose-600 disabled:opacity-40 text-white rounded-xl transition-all shadow-md shadow-rose-500/20 cursor-pointer shrink-0"
        >
          {sending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
        </button>
      </form>
    </div>
  );
};
