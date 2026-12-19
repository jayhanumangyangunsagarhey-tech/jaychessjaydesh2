import { useEffect } from 'react';
import { startBackendAudioAutoSync, unlockAudio } from '../utils/kokoroVoice';

/**
 * Headless audio initializer: automatically syncs with backend-downloaded
 * Coach Mark voice audio and unlocks Web Audio playback on first user tap.
 */
export default function VoiceToggle() {
  useEffect(() => {
    startBackendAudioAutoSync();
    const handleUnlock = () => unlockAudio();
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  return null;
}
