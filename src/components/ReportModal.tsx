import React, { useState } from 'react';
import { Flag, Loader2, X } from 'lucide-react';
import { submitModerationReport } from '../lib/vybexService';
import { CONSTRAINTS } from '../utils/socialLogic';

export function ReportModal({
  reporterId,
  targetType,
  targetId,
  targetOwnerId,
  targetLabel,
  onClose,
  onSubmitted,
}: {
  reporterId: string;
  targetType: 'post' | 'user';
  targetId: string;
  targetOwnerId: string;
  targetLabel: string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const quickReasons = [
    'Spam or misleading content',
    'Harassment or hate speech',
    'Inappropriate or explicit media',
    'Impersonation or stolen work',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < CONSTRAINTS.REPORT_REASON_MIN) {
      return setError('Please enter at least 3 characters describing the issue.');
    }
    setSubmitting(true);
    setError('');
    try {
      await submitModerationReport({
        reporterId,
        targetType,
        targetId,
        targetOwnerId,
        reason: trimmed,
      });
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Report ${targetType}`}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#FF3B30]" />
            <h2 className="font-display text-lg font-bold">Report {targetLabel}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="w-9 h-9 rounded-full hover:bg-[#F2F2F7] dark:hover:bg-[#1E1E24] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          {quickReasons.map((qr) => (
            <button
              key={qr}
              type="button"
              onClick={() => setReason(qr)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                reason === qr
                  ? 'border-[#FF3B30] bg-[#FF3B30]/10 text-[#FF3B30]'
                  : 'border-[#E5E5EA] dark:border-[#232329] hover:bg-[#FAFAFA] dark:hover:bg-[#18181D]'
              }`}
            >
              {qr}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Add details for our moderation team..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm resize-none"
        />

        {error && <p className="text-xs text-[#FF3B30]">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E5E5EA] dark:border-[#232329] text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-xl bg-[#FF3B30] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Submit report
          </button>
        </div>
      </form>
    </div>
  );
}
