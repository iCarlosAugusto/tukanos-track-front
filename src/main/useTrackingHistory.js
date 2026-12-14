import { useEffect, useState } from 'react';
import { useTranslation } from '../common/components/LocalizationProvider';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useAsyncTask } from '../reactHelper';

const useTrackingHistory = (deviceId) => {
  const t = useTranslation();
  const [request, setRequest] = useState(null);
  const activeRequest = request?.deviceId === deviceId ? request : null;

  useEffect(() => {
    setRequest((current) => (current?.deviceId === deviceId ? current : null));
  }, [deviceId]);

  const requestedId = activeRequest?.deviceId;
  useAsyncTask(
    async ({ signal }) => {
      if (!requestedId) return;

      try {
        const points = [];
        let beforeId;
        do {
          const query = beforeId ? `?beforeId=${beforeId}` : '';
          const response = await fetchOrThrow(`/api/positions/history/${requestedId}${query}`, {
            signal,
          });
          const page = await response.json();
          points.push(...page.points);
          beforeId = page.nextBeforeId;
        } while (beforeId);

        points.sort((first, second) => first.fixTime - second.fixTime || first.id - second.id);
        const coordinates = [];
        for (const { latitude, longitude } of points) {
          const previous = coordinates[coordinates.length - 1];
          if (!previous || previous[0] !== longitude || previous[1] !== latitude) {
            coordinates.push([longitude, latitude]);
          }
        }
        if (coordinates.length < 2) {
          throw new Error(t('mapRouteNoHistory'));
        }
        signal.throwIfAborted();
        setRequest({ deviceId: requestedId, coordinates });
      } catch (error) {
        signal.throwIfAborted();
        setRequest(null);
        throw error;
      }
    },
    [requestedId, t],
  );

  return {
    coordinates: activeRequest?.coordinates,
    loading: Boolean(activeRequest && !activeRequest.coordinates),
    toggle: () => setRequest((current) => (current ? null : { deviceId })),
  };
};

export default useTrackingHistory;
