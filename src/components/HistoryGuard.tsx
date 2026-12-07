import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { syncHistoryGuardOnLocationChange } from '../utils/backNavigationGuard';

export default function HistoryGuard() {
  const location = useLocation();

  useLayoutEffect(() => {
    syncHistoryGuardOnLocationChange(location.pathname);
  }, [location.pathname, location.search, location.hash, location.key]);

  return null;
}
