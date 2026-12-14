import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';

interface InstallPromptModalProps {
  isOpen: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
  onDismiss: () => void;
}

export const InstallPromptModal: React.FC<InstallPromptModalProps> = ({
  isOpen,
  isInstallable,
  isIOS,
  onInstall,
  onDismiss,
}) => {
  const [showManualSteps, setShowManualSteps] = useState(false);

  if (!isOpen) return null;

  const handleDownloadClick = async () => {
    if (isInstallable) {
      const accepted = await onInstall();
      if (accepted) {
        onDismiss();
      }
      return;
    }
    setShowManualSteps(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/35 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-visit-install-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#FAF8F4]/95 backdrop-blur-xl shadow-2xl border border-zinc-900/10">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300" />
        </div>

        <div className="px-6 pt-4 pb-6 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-950 text-[#F4D5C6] shadow-xs shrink-0">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M7 5.5C6.44772 5.5 6 5.94772 6 6.5V19L12 15.2L18 19V6.5C18 5.94772 17.5523 5.5 17 5.5H7Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <div>
                <h2
                  id="first-visit-install-title"
                  className="font-serif-editorial text-xl font-semibold text-zinc-900"
                >
                  Get Stash on Your Phone
                </h2>
                <p className="text-xs text-zinc-500">
                  Save links straight from your Share menu
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close download prompt"
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 hover:bg-zinc-900/[0.05] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-zinc-600">
            Install Stash as a lightweight Android app so it works offline and appears right inside YouTube, Instagram, X, and Chrome&apos;s Share Sheet. Everything stays private on your device.
          </p>

          {showManualSteps && (
            <div className="mt-4 rounded-xl border border-zinc-900/10 bg-white/85 p-3.5 text-xs leading-relaxed text-zinc-700">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-900 mb-1">
                <Smartphone className="w-3.5 h-3.5 text-[#2B4C7E]" aria-hidden="true" />
                <span>
                  {isIOS ? 'Install on iPhone / iPad' : 'Install from your browser menu'}
                </span>
              </div>
              {isIOS ? (
                <p>
                  Tap the <strong className="text-zinc-900">Share</strong> button in Safari&apos;s toolbar, then tap{' '}
                  <strong className="text-zinc-900">Add to Home Screen</strong>.
                </p>
              ) : (
                <p>
                  Open this site in <strong className="text-zinc-900">Chrome</strong>, tap the{' '}
                  <strong className="text-zinc-900">⋮ menu</strong> at the top right, and select{' '}
                  <strong className="text-zinc-900">Add to Home screen</strong> or{' '}
                  <strong className="text-zinc-900">Install app</strong>.
                </p>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadClick}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] flex-[2] rounded-xl bg-zinc-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isIOS ? 'Install on Home Screen' : 'Download Android App'}</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[44px] flex-1 rounded-xl border border-zinc-900/10 bg-white/80 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-white transition-colors cursor-pointer"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
