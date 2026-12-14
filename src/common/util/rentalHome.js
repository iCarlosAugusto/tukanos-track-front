import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useAsyncTask } from '../../reactHelper';
import { useRentalAccount } from './permissions';
import useFeatures from './useFeatures';

// Tukanos: a rental company (an account with at least one rental) starts on the Today page; an
// account that only tracks vehicles starts on the map. The answer is kept per user so that the
// next visits do not wait for the server.
const storageKey = (userId) => `rentalHome.${userId}`;

const startKey = 'rentalHomeStarted';

export const rentalHomeStarted = () => window.sessionStorage.getItem(startKey) === 'true';

export const markRentalHomeStarted = () => window.sessionStorage.setItem(startKey, 'true');

export const useRentalHome = () => {
  const userId = useSelector((state) => state.session.user.id);
  const rentalAccount = useRentalAccount();
  const features = useFeatures();
  const enabled = rentalAccount && !features.disableDrivers;
  const [rentalHome, setRentalHome] = useState(() => {
    const stored = window.localStorage.getItem(storageKey(userId));
    return stored === null ? null : stored === 'true';
  });

  useAsyncTask(
    async ({ signal }) => {
      if (!enabled) {
        return;
      }
      const response = await fetch('api/rentals?limit=1', { signal });
      if (response.ok) {
        const value = (await response.json()).length > 0;
        window.localStorage.setItem(storageKey(userId), String(value));
        setRentalHome(value);
      }
    },
    [enabled, userId],
  );

  return enabled ? rentalHome : false;
};
