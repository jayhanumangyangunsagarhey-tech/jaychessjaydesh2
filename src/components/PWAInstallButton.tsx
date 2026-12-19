import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ClayIOSInstallPrompt } from './ClayIOSInstallPrompt';

interface PWAInstallButtonProps {
  onInstalledOrOpened?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ onInstalledOrOpened }) => {
  const { isInstallable, isInstalled, isIOS, iosDeviceType, install } = usePWAInstall();
  const [showClayIOS, setShowClayIOS] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  return (
    <>
      <div className="space-y-1.5">
        {isInstallable && (
          <button
            type="button"
            onClick={() => {
              onInstalledOrOpened?.();
              void install();
            }}
            className="w-full min-h-[42px] px-3 inline-flex items-center justify-center gap-2 rounded-xl bg-[#E8F7FE] dark:bg-[#1CB0F6]/15 hover:bg-[#D4F0FD] dark:hover:bg-[#1CB0F6]/25 border border-[#9ADCF9] dark:border-[#1CB0F6]/40 text-xs font-display font-extrabold text-[#0E7EB5] dark:text-[#38BDF8] cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Install LOVE CHESS App</span>
          </button>
        )}

        {isIOS && (
          <button
            type="button"
            onClick={() => {
              onInstalledOrOpened?.();
              setShowClayIOS(true);
            }}
            className="w-full min-h-[40px] px-3 inline-flex items-center justify-center gap-2 rounded-xl bg-[#F7F5EE] dark:bg-[#1C2B33] hover:bg-[#EEECE2] dark:hover:bg-[#233642] border border-[#DCE2E8] dark:border-[#2A3F4B] border-b-[3px] border-b-[#D5D1C5] dark:border-b-[#131C22] text-xs font-display font-extrabold text-[#1E293B] dark:text-[#F1F5F9] cursor-pointer transition-colors"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#1CB0F6] shrink-0" />
            <span>Add to Home Screen</span>
          </button>
        )}
      </div>

      <ClayIOSInstallPrompt
        isOpen={showClayIOS}
        initialDevice={iosDeviceType}
        onClose={() => setShowClayIOS(false)}
      />
    </>
  );
};
