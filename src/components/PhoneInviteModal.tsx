import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Smartphone, X } from 'lucide-react';

interface PhoneInviteModalProps {
  open: boolean;
  roomId?: string;
  roomCode?: string;
  roomTitle?: string;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function PhoneInviteModal({
  open,
  roomId,
  roomCode,
  roomTitle,
  onClose,
  onToast,
}: PhoneInviteModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!open) return null;

  const baseUrl = window.location.origin;
  const inviteUrl = roomId ? `${baseUrl}/?room=${encodeURIComponent(roomId)}` : baseUrl;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      onToast('Link copied — open it on another phone!');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Copy the link from the box below.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phone-invite-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#191E38] border border-white/12 p-6 space-y-5 shadow-2xl animate-soft-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="phone-invite-title"
              className="font-display text-xl font-bold text-[#F8FAFC] flex items-center gap-2"
            >
              <Smartphone className="w-5 h-5 text-[#FFB020]" />
              <span>Open on Another Phone</span>
            </h2>
            <p className="text-xs text-[#9AA8C7]">
              {roomTitle
                ? `Join "${roomTitle}" live on a second device or invite friends.`
                : 'Scan the QR code or send the link to join on any phone.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite modal"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#9AA8C7] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-3 p-5 rounded-2xl bg-white">
          <QRCodeSVG value={inviteUrl} size={180} level="M" />
          <p className="text-[11px] font-semibold text-[#334155]">
            Point your phone camera at this QR code
          </p>
        </div>

        {roomCode && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#101223] border border-[#FFB020]/30">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA8C7]">
                Room ID
              </p>
              <p className="font-mono text-lg font-bold text-[#FFB020] tabular-nums tracking-wide">
                {roomCode}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(roomCode);
                  setCopiedCode(true);
                  onToast(`Room ID ${roomCode} copied.`);
                  window.setTimeout(() => setCopiedCode(false), 1800);
                } catch {
                  onToast(`Room ID: ${roomCode}`);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-[#FFB020] hover:bg-[#FFC24D] text-[#101223] text-xs font-bold cursor-pointer shrink-0"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Copied' : 'Copy ID'}</span>
            </button>
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="invite-url-input" className="block text-xs font-semibold text-[#9AA8C7]">
            Direct share link
          </label>
          <div className="flex items-center gap-2">
            <input
              id="invite-url-input"
              type="text"
              readOnly
              value={inviteUrl}
              className="flex-1 h-11 px-3 rounded-xl bg-[#101223] border border-white/10 text-xs font-mono text-[#DCE4F5] min-w-0"
            />
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl bg-[#3B82F6] hover:bg-[#4F90F8] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <ol className="space-y-1.5 text-xs text-[#9AA8C7] leading-relaxed list-decimal list-inside bg-[#101223]/60 rounded-2xl p-4 border border-white/6">
          <li>Open the camera app on the second phone and scan the QR code above (or paste the link in Chrome / Safari).</li>
          <li>Each phone gets its own guest profile and coin wallet automatically.</li>
          <li>Allow microphone access when tapping an open seat to talk live between phones.</li>
        </ol>
      </div>
    </div>
  );
}
