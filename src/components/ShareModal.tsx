import React, { useState } from 'react';
import { X, Copy, Check, Share2, QrCode, ShieldCheck, Users } from 'lucide-react';

interface ShareModalProps {
  roomId: string;
  isOpen: boolean;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ roomId, isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [showQR, setShowQR] = useState(false);

  if (!isOpen) return null;

  const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback copy
      const input = document.createElement('input');
      input.value = inviteUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join me on Together',
          text: 'Join my private watch room on Together to watch YouTube together and chat!',
          url: inviteUrl,
        });
      } catch (err) {
        // User cancelled or share failed
      }
    } else {
      handleCopy();
    }
  };

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&color=10-15-30&bgcolor=ffffff&data=${encodeURIComponent(inviteUrl)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div 
        className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 relative overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Glow effect */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-rose-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-lg text-white">Invite Your Partner</h3>
            <p className="text-xs text-slate-400">This room holds strictly two people.</p>
          </div>
        </div>

        {/* Security badge */}
        <div className="mb-5 flex items-center gap-2 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Private cryptographic link. Only the first person with this link can enter.</span>
        </div>

        {/* Invite link input */}
        <div className="mb-4">
          <label className="block text-xs font-medium text-slate-400 mb-1.5">
            Room Invite URL
          </label>
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-1.5 focus-within:border-rose-500/50 transition-colors">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              className="bg-transparent flex-1 text-xs text-slate-300 px-2 py-1 outline-none font-mono truncate"
            />
            <button
              onClick={handleCopy}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                copied
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-rose-500 hover:bg-rose-600 text-white'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <button
            onClick={handleNativeShare}
            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-xs font-semibold rounded-xl text-slate-200 transition-colors"
          >
            <Share2 className="w-4 h-4 text-rose-400" />
            <span>Share via App</span>
          </button>

          <button
            onClick={() => setShowQR(!showQR)}
            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-xs font-semibold rounded-xl text-slate-200 transition-colors"
          >
            <QrCode className="w-4 h-4 text-amber-400" />
            <span>{showQR ? 'Hide QR Code' : 'Scan Phone QR'}</span>
          </button>
        </div>

        {/* QR Code view */}
        {showQR && (
          <div className="p-4 bg-white rounded-xl flex flex-col items-center justify-center gap-2 animate-fade-in mb-4">
            <img
              src={qrImageUrl}
              alt="Scan to join room"
              className="w-48 h-48 rounded-lg"
              loading="lazy"
            />
            <p className="text-[11px] font-medium text-slate-700 text-center">
              Scan with camera on another phone to join instantly
            </p>
          </div>
        )}

        <div className="text-center">
          <button
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
