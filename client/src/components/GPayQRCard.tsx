import { Copy, Check, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';

interface GPayQRCardProps {
  upiId?: string;
  upiName?: string;
  upiPhone?: string;
  qrImageUrl?: string;
  amount?: number;
}

/**
 * Owner GPay / UPI QR card.
 * Displays the owner's uploaded QR image if configured in Chef Settings,
 * or renders a crisp, authentic GPay-styled placeholder QR code until uploaded.
 */
export default function GPayQRCard({
  upiId = 'saladsbyselva@okaxis',
  upiName = 'Selva Priya — Salads by Selva',
  upiPhone,
  qrImageUrl,
  amount,
}: GPayQRCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(upiId);
    setCopied(true);
    toast.success('UPI ID copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  // Deterministic pseudo-QR matrix so the placeholder looks crisp & realistic like a real GPay QR
  const size = 21;
  const cells: Array<{ x: number; y: number }> = [];
  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFinder(r, c)) continue;
      if (r >= 8 && r <= 12 && c >= 8 && c <= 12) continue; // center badge space
      const hash = ((r * 37 + c * 17 + upiId.length * 13) ^ (r * c + 7)) % 11;
      if (hash < 6) cells.push({ x: c, y: r });
    }
  }

  return (
    <div className="rounded-3xl bg-white text-[#2A2A2A] border border-[#2C4A3B]/15 p-6 shadow-md max-w-sm mx-auto text-center">
      {/* GPay-inspired header */}
      <div className="flex items-center justify-center gap-2 mb-3">
        <span className="w-8 h-8 rounded-full bg-[#2C4A3B] text-[#F8F1E4] font-serif font-bold text-sm flex items-center justify-center">
          S
        </span>
        <div className="text-left">
          <p className="text-sm font-semibold text-[#2C4A3B] leading-tight">{upiName}</p>
          <p className="text-[11px] text-[#5E6D63]">Google Pay • PhonePe • Paytm • BHIM UPI</p>
        </div>
      </div>

      {/* QR Box */}
      <div className="relative mx-auto w-56 h-56 rounded-2xl bg-[#F8F1E4] p-3 border-2 border-[#2C4A3B]/15 flex items-center justify-center">
        {qrImageUrl ? (
          <img src={qrImageUrl} alt="Owner GPay UPI QR Code" className="w-full h-full object-contain rounded-xl" />
        ) : (
          <svg viewBox="0 0 21 21" className="w-full h-full" role="img" aria-label="Salads by Selva GPay QR">
            <rect width="21" height="21" fill="#FFFFFF" rx="1" />
            {/* 3 classic QR Finder Patterns */}
            {[
              [0, 0],
              [14, 0],
              [0, 14],
            ].map(([fx, fy], idx) => (
              <g key={idx} transform={`translate(${fx}, ${fy})`}>
                <rect x="0" y="0" width="7" height="7" rx="1" fill="#1F2937" />
                <rect x="1" y="1" width="5" height="5" rx="0.6" fill="#FFFFFF" />
                <rect x="2" y="2" width="3" height="3" rx="0.4" fill="#2C4A3B" />
              </g>
            ))}
            {/* Data modules */}
            {cells.map((cell, i) => (
              <rect key={i} x={cell.x + 0.1} y={cell.y + 0.1} width="0.82" height="0.82" rx="0.15" fill="#1F2937" />
            ))}
            {/* Center GPay-style multi-color ring + leaf */}
            <circle cx="10.5" cy="10.5" r="2.3" fill="#FFFFFF" stroke="#2C4A3B" strokeWidth="0.35" />
            <text x="10.5" y="11.35" textAnchor="middle" fontSize="2.2" fontWeight="700" fill="#2C4A3B">
              ₹
            </text>
          </svg>
        )}
      </div>

      {amount != null && amount > 0 && (
        <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#F8F1E4] border border-[#2C4A3B]/15">
          <span className="text-xs text-[#5E6D63]">Amount to Pay:</span>
          <span className="font-serif text-lg font-bold text-[#2C4A3B]">₹{amount.toFixed(2)}</span>
        </div>
      )}

      {/* Copyable UPI ID */}
      <div className="mt-4 flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#F8F1E4] border border-[#2C4A3B]/10">
        <div className="text-left min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-[#5E6D63]">UPI ID</p>
          <p className="text-xs font-mono font-semibold text-[#2C4A3B] truncate">{upiId}</p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#2C4A3B] text-[#F8F1E4] text-xs font-medium hover:opacity-90 cursor-pointer shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      {upiPhone && !upiPhone.toLowerCase().includes('updated') && (
        <p className="text-xs text-[#5E6D63] mt-2">GPay Number: {upiPhone}</p>
      )}

      <p className="mt-3 text-[11px] text-[#5E6D63] flex items-center justify-center gap-1">
        <ShieldCheck className="w-3.5 h-3.5 text-[#2C4A3B]" />
        Scan with any UPI app & upload screenshot below
      </p>
    </div>
  );
}
