import React, { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install Ella as an Android / Desktop App"
        className="h-8 px-2.5 rounded-full bg-sky-500/80 hover:bg-sky-500 text-white border border-sky-200/40 flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        {!compact && <span className="hidden lg:inline">Install App</span>}
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        title="Install Ella on Android 9+ / Android TV"
        className="h-8 px-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white/95 border border-white/25 flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
      >
        <Smartphone className="w-3.5 h-3.5" />
        {!compact && <span className="hidden xl:inline">Android App</span>}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="glass-panel-strong rounded-3xl max-w-sm w-full p-5 text-white shadow-2xl space-y-3">
            <h3 className="font-display text-lg font-semibold">Install Ella on Android & TV</h3>
            {isIOS ? (
              <p className="text-xs text-white/80 leading-relaxed">
                Tap <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="text-xs text-white/80 leading-relaxed">
                In Chrome on Android 9+ or Android TV, open the browser menu (<strong>⋮</strong>) and tap{' '}
                <strong>Install app</strong> / <strong>Add to Home screen</strong> so Ella runs offline and full-screen.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl accent-bg text-xs font-semibold text-white cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-3 left-3 z-[80] flex items-center gap-2 rounded-full bg-amber-500/90 backdrop-blur-md border border-amber-200/40 px-3 py-1.5 text-[11px] font-medium text-white shadow-lg pointer-events-none">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode · Notes, Alarms, Tasks & Calls Active</span>
    </div>
  );
};
