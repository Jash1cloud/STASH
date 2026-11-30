import React from 'react';
import { Share2, Smartphone, X } from 'lucide-react';

interface AndroidShareGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSimulateShare: () => void;
}

export const AndroidShareGuideModal: React.FC<AndroidShareGuideModalProps> = ({
  isOpen,
  onClose,
  onSimulateShare,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="android-guide-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
                <Smartphone className="w-4 h-4" aria-hidden="true" />
              </span>
              <h2
                id="android-guide-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                Android Share Sheet Setup
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Android Share setup guide"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Stash uses the Android Web Share Target API so it appears natively inside your phone&apos;s Share menu alongside your other apps.
          </p>

          <ol className="mt-4 space-y-3 text-sm text-slate-700">
            <li className="flex gap-3">
              <span className="font-mono text-xs font-medium text-blue-600 pt-0.5 shrink-0">01</span>
              <span>
                Open this page in <strong className="font-medium text-slate-900">Chrome on Android</strong> and tap <strong className="font-medium text-slate-900">Install App</strong> (or Chrome menu → Add to Home screen).
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-xs font-medium text-blue-600 pt-0.5 shrink-0">02</span>
              <span>
                In YouTube, Instagram, X, Reddit, or Chrome, tap <strong className="font-medium text-slate-900">Share</strong> and choose <strong className="font-medium text-slate-900">Stash</strong>.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-mono text-xs font-medium text-blue-600 pt-0.5 shrink-0">03</span>
              <span>
                Assign a topic folder in one tap and it lands straight on your main board.
              </span>
            </li>
          </ol>

          <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSimulateShare();
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] flex-1 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>Test Share Capture</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
