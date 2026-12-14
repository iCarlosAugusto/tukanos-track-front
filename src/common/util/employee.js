import { useSelector } from 'react-redux';

export const modules = [
  ['tracking', 'employeeTracking', ['view']],
  ['devices', 'deviceTitle', ['view', 'create', 'edit', 'delete']],
  ['rentals', 'rentalTitle', ['view', 'create', 'edit', 'delete']],
  ['finance', 'employeeFinance', ['view', 'create']],
  ['maintenance', 'employeeMaintenance', ['view', 'create', 'edit', 'delete']],
];

export const can = (user, grant) =>
  !user.companyId || Boolean(user.employeeAccess?.grants.includes(grant));

export const useCan = (grant) => useSelector((state) => can(state.session.user, grant));
export const useEmployee = () => useSelector((state) => Boolean(state.session.user.companyId));
