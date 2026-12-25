import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded border border-[#D99B26]/50 bg-[#1B1F26] px-3 py-1.5 text-xs font-medium text-[#F5DEAF] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#E09F3E]" />
      Offline Mode — Running locally from cached assets &amp; models
    </div>
  );
};
