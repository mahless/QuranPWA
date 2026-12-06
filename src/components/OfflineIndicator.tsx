import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-28 left-1/2 -translate-x-1/2 z-[55] flex items-center justify-center gap-2 rounded-full bg-amber-600 text-white px-4 py-1.5 text-xs font-bold shadow-lg max-w-[calc(100vw-1.5rem)] text-center"
    >
      <WifiOff size={14} className="shrink-0" />
      <span>وضع عدم الاتصال — البيانات المحفوظة متاحة</span>
    </div>
  );
};
