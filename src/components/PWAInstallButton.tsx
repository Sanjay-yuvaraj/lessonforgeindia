import React, { useState } from 'react';
import { Download, Monitor, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, browserHint, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Suppress when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded border border-[#2A313D] bg-[#1B1F26] text-[#E8ECF2] hover:border-[#E09F3E] hover:bg-[#232832] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs font-medium' : 'px-3.5 py-2 text-xs font-medium'
        }`}
      >
        <Download className="h-3.5 w-3.5 text-[#E09F3E]" />
        {isInstallable ? 'Install LessonForge' : 'Install App'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-md rounded-md border border-[#2A313D] bg-[#14171C] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#262B34] px-5 py-4">
              <div className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-[#E09F3E]" />
                <h2 id="pwa-install-guide-title" className="text-sm font-semibold text-[#E8ECF2]">
                  Install LessonForge AI
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="rounded p-1 text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-3 text-xs leading-relaxed text-[#B8C0CC]">
              {browserHint === 'ios' ? (
                <>
                  <p>Safari on iPhone/iPad uses the Share menu to install web apps:</p>
                  <ol className="list-decimal pl-4 space-y-1.5 text-[#9BA4B2]">
                    <li>Tap the <strong className="text-[#E8ECF2]">Share</strong> icon in Safari&apos;s toolbar.</li>
                    <li>Scroll down and tap <strong className="text-[#E8ECF2]">Add to Home Screen</strong>.</li>
                    <li>Tap <strong className="text-[#E8ECF2]">Add</strong> to launch standalone.</li>
                  </ol>
                </>
              ) : browserHint === 'firefox' ? (
                <>
                  <p>
                    Desktop Firefox does not support automatic one-click PWA installation prompts. For the best standalone desktop experience on Windows, open LessonForge AI in <strong className="text-[#E8ECF2]">Google Chrome</strong> or <strong className="text-[#E8ECF2]">Microsoft Edge</strong>.
                  </p>
                </>
              ) : (
                <>
                  <p>Install LessonForge AI directly from your browser—no EXE, MSI, Python, or extensions needed:</p>
                  <ol className="list-decimal pl-4 space-y-1.5 text-[#9BA4B2]">
                    <li>
                      <strong className="text-[#E8ECF2]">Google Chrome (Windows/macOS):</strong> Click the <strong className="text-[#E8ECF2]">Install</strong> icon inside the right edge of the address bar, or open the ⋮ menu → <em>Cast, save, and share</em> → <em>Install LessonForge AI</em>.
                    </li>
                    <li>
                      <strong className="text-[#E8ECF2]">Microsoft Edge (Windows):</strong> Click the <strong className="text-[#E8ECF2]">App available</strong> icon in the address bar, or open the ⋯ menu → <em>Apps</em> → <em>Install this site as an app</em>.
                    </li>
                  </ol>
                </>
              )}
              <p className="text-[11px] text-[#6F7887] border-t border-[#262B34] pt-2.5">
                Note: Installation requires HTTPS (or localhost). Once installed and models are cached, local editing works without internet.
              </p>
            </div>

            <div className="flex justify-end border-t border-[#262B34] px-5 py-3">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded bg-[#E09F3E] px-4 py-1.5 text-xs font-semibold text-[#111317] hover:bg-[#ECB054]"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
