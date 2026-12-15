import { nativePostMessage } from './common/components/NativeInterface';
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  Alert,
  Box,
  Divider,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from '@mui/material';
import ExitToAppIcon from '@mui/icons-material/ExitToApp';
import PageLayout from './common/components/PageLayout';
import MenuItem from './common/components/MenuItem';
import {
  CashierIcon,
  ContractsIcon,
  InstallmentsIcon,
  MaintenanceIcon,
  MapPinIcon,
  VehiclesIcon,
} from './common/components/NavigationIcons';
import { useTranslation } from './common/components/LocalizationProvider';
import { can, modules } from './common/util/employee';
import { useAsyncTask } from './reactHelper';
import fetchOrThrow from './common/util/fetchOrThrow';
import { devicesActions, driversActions, sessionActions } from './store';
import MapView from './map/core/MapView';
import MapCamera from './map/MapCamera';
import MapPositionMarkers from './map/MapPositionMarkers';

const paths = {
  tracking: '/',
  devices: '/settings/devices',
  rentals: '/settings/rentals',
  finance: '/settings/cashier',
  maintenance: '/settings/maintenances',
};

const prefixes = {
  devices: '/settings/device',
  rentals: '/settings/rental',
  finance: '/settings/cashier',
  maintenance: '/settings/maintenance',
};

const icons = {
  tracking: <MapPinIcon />,
  devices: <VehiclesIcon />,
  rentals: <ContractsIcon />,
  finance: <CashierIcon />,
  maintenance: <MaintenanceIcon />,
};

const EmployeeApp = ({ user }) => {
  const t = useTranslation();
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const [positions, setPositions] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const visible = modules.filter(([module]) => can(user, module + '.view'));
  const tracking = can(user, 'tracking.view');
  const drivers = can(user, 'finance.view') || can(user, 'rentals.view');
  useAsyncTask(
    async ({ signal }) => {
      const load = async (endpoint) => (await fetchOrThrow('api/' + endpoint, { signal })).json();
      let timer;
      const refresh = async () => {
        try {
          const current = await load('session');
          if (signal.aborted) return;
          if (
            current.id !== user.id ||
            JSON.stringify(current.employeeAccess) !== JSON.stringify(user.employeeAccess)
          ) {
            window.location.reload();
            return;
          }
          const [devices, points, renters] = await Promise.all([
            visible.length ? load('devices') : [],
            tracking ? load('positions') : [],
            drivers ? load('drivers') : [],
          ]);
          if (signal.aborted) return;
          dispatch(devicesActions.refresh(devices));
          dispatch(driversActions.refresh(renters));
          dispatch(sessionActions.updatePositions(points));
          setPositions(points);
          setLoaded(true);
          setFailed(false);
        } catch {
          if (!signal.aborted) setFailed(true);
        } finally {
          if (!signal.aborted) timer = setTimeout(refresh, 30000);
        }
      };
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
      await refresh();
    },
    [dispatch, user, tracking, drivers, visible.length],
  );

  const editor = pathname.match(/^\/settings\/(device|rental|maintenance)(\/\d+)?$/);
  const module =
    editor && { device: 'devices', rental: 'rentals', maintenance: 'maintenance' }[editor[1]];
  const allowed =
    visible.some(([key]) => paths[key] === pathname) ||
    (pathname === '/settings/installments' && can(user, 'finance.view')) ||
    (editor &&
      (editor[2]
        ? can(user, module + '.edit') || (module === 'rentals' && drivers)
        : can(user, module + '.create')));
  const logout = async () => {
    await fetchOrThrow('api/session', { method: 'DELETE' });
    nativePostMessage('logout');
    window.location.replace('/login');
  };
  let content;
  if (failed) content = <Alert severity="error">{t('employeeError')}</Alert>;
  else if (!visible.length) content = <Alert severity="info">{t('employeeEmpty')}</Alert>;
  else if (!allowed) content = <Navigate replace to={paths[visible[0][0]]} />;
  else if (!loaded) content = <Typography>{t('sharedLoading')}</Typography>;
  else if (pathname !== '/') content = <Outlet />;
  else
    content = positions.length ? (
      <MapView>
        <MapCamera positions={positions} />
        <MapPositionMarkers positions={positions} showTitles />
      </MapView>
    ) : (
      <Alert severity="info">{t('employeeNoPosition')}</Alert>
    );
  const isSelected = (key) =>
    key === 'tracking' ? pathname === '/' : pathname.startsWith(prefixes[key]);
  const activeTitle = pathname.startsWith('/settings/installments')
    ? 'rentalInstallments'
    : visible.find(([key]) => isSelected(key))?.[1] || visible[0]?.[1] || 'employeeAccess';
  const menu = (
    <>
      <List>
        {visible.map(([key, title]) => (
          <MenuItem
            key={key}
            title={t(title)}
            link={paths[key]}
            icon={icons[key]}
            selected={isSelected(key)}
          />
        ))}
        {can(user, 'finance.view') && (
          <MenuItem
            title={t('rentalInstallments')}
            link="/settings/installments"
            icon={<InstallmentsIcon />}
            selected={pathname.startsWith('/settings/installments')}
          />
        )}
      </List>
      <Divider />
      <List>
        <ListItemButton onClick={logout}>
          <ListItemIcon>
            <ExitToAppIcon />
          </ListItemIcon>
          <ListItemText primary={t('loginLogout')} sx={{ whiteSpace: 'nowrap' }} />
        </ListItemButton>
      </List>
    </>
  );
  return (
    <PageLayout menu={menu} breadcrumbs={[activeTitle]} alwaysShow header={false}>
      <Box sx={{ flex: 1, minHeight: 0, position: 'relative' }}>{content}</Box>
    </PageLayout>
  );
};
export default EmployeeApp;
