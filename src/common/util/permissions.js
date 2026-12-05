import { useSelector } from 'react-redux';

export const useAdministrator = () =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    return admin;
  });

export const useManager = () =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    const manager = (state.session.user.userLimit || 0) !== 0;
    return admin || manager;
  });

// Tukanos: the rental features (rentals, cashier, online payments) are for rental accounts. A B2C
// account (accountType "b2c") does not see them; an administrator always does.
export const useRentalAccount = () =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    return admin || state.session.user.accountType !== 'b2c';
  });

export const useDeviceReadonly = () =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    const serverReadonly = state.session.server.readonly;
    const userReadonly = state.session.user.readonly;
    const serverDeviceReadonly = state.session.server.deviceReadonly;
    const userDeviceReadonly = state.session.user.deviceReadonly;
    return !admin && (serverReadonly || userReadonly || serverDeviceReadonly || userDeviceReadonly);
  });

export const useRestriction = (key) =>
  useSelector((state) => {
    const admin = state.session.user.administrator;
    const serverValue = state.session.server[key];
    const userValue = state.session.user[key];
    return !admin && (serverValue || userValue);
  });
