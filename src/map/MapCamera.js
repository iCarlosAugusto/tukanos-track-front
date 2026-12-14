import { useEffect } from 'react';
import * as maplibregl from 'maplibre-gl';
import { map } from './core/MapView';
import { toMapCoordinates } from './core/mapUtil';

const MapCamera = ({ latitude, longitude, positions, coordinates, bottomPadding = 0 }) => {
  useEffect(() => {
    if (coordinates || positions) {
      const coords = coordinates
        ? coordinates.map(([longitude, latitude]) => toMapCoordinates(longitude, latitude))
        : positions.map((item) => toMapCoordinates(item.longitude, item.latitude));
      if (coords.length) {
        const bounds = coords.reduce(
          (bounds, item) => bounds.extend(item),
          new maplibregl.LngLatBounds(coords[0], coords[0]),
        );
        const canvas = map.getCanvas();
        const padding = Math.min(canvas.width, canvas.height) * 0.1;
        map.fitBounds(bounds, {
          padding: bottomPadding
            ? {
                top: padding,
                left: padding,
                right: padding,
                bottom: Math.max(padding, Math.min(bottomPadding, canvas.clientHeight / 2)),
              }
            : padding,
          duration: 0,
        });
      }
    } else {
      map.jumpTo({
        center: toMapCoordinates(longitude, latitude),
        zoom: Math.max(map.getZoom(), 10),
      });
    }
  }, [latitude, longitude, positions, coordinates, bottomPadding]);

  return null;
};

export default MapCamera;
