import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 px-4 py-2 bg-amber-500/15 border-b border-amber-500/25 text-amber-800 dark:text-amber-300 text-xs font-medium"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode · All Solo AI and Pass &amp; Play games work normally</span>
    </div>
  );
};
