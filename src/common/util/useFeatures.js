import { createSelector } from '@reduxjs/toolkit';
import { useSelector } from 'react-redux';

const get = (server, user, key) => {
  if (server && user) {
    if (user.administrator) {
      return false;
    }
    if (server.forceSettings) {
      return server.attributes[key] || user.attributes[key] || false;
    }
    return user.attributes[key] || server.attributes[key] || false;
  }
  return false;
};

// Tukanos: a B2C account (not an administrator) sees a simpler panel, without the fleet features:
// groups, drivers, maintenance, calendars, computed attributes, saved commands and protocols.
const isB2cAccount = (user) => Boolean(user && !user.administrator && user.accountType === 'b2c');

const featureSelector = createSelector(
  (state) => state.session.server,
  (state) => state.session.user,
  (server, user) => {
    const b2c = isB2cAccount(user);
    const disableStatusCard = get(server, user, 'ui.disableStatusCard');
    const disableDeviceList = get(server, user, 'ui.disableDeviceList');
    const disableTabs = get(server, user, 'ui.disableTabs');
    const disableSavedCommands = b2c || get(server, user, 'ui.disableSavedCommands');
    const disableAttributes = get(server, user, 'ui.disableAttributes');
    const disableVehicleFeatures = get(server, user, 'ui.disableVehicleFeatures');
    const disableDrivers = b2c || disableVehicleFeatures || get(server, user, 'ui.disableDrivers');
    const disableMaintenance =
      b2c || disableVehicleFeatures || get(server, user, 'ui.disableMaintenance');
    const disableGroups = b2c || get(server, user, 'ui.disableGroups');
    const disableEvents = get(server, user, 'ui.disableEvents');
    const disableComputedAttributes = b2c || get(server, user, 'ui.disableComputedAttributes');
    const disableCalendars = b2c || get(server, user, 'ui.disableCalendars');

    return {
      disableStatusCard,
      disableDeviceList,
      disableTabs,
      disableSavedCommands,
      disableAttributes,
      disableDrivers,
      disableMaintenance,
      disableGroups,
      disableEvents,
      disableComputedAttributes,
      disableCalendars,
      disableProtocols: b2c,
    };
  },
);

export default () => useSelector(featureSelector);
