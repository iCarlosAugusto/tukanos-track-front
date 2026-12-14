import { nativePostMessage } from './common/components/NativeInterface';
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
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

const EmployeeApp = ({ user }) => {
  const t = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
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
  return (
    <Stack sx={{ height: '100%', overflow: 'hidden' }}>
      <Stack
        direction="row"
        gap={1}
        sx={{
          p: 1,
          overflowX: 'auto',
          flexShrink: 0,
          whiteSpace: 'nowrap',
          '& button': { flexShrink: 0 },
        }}
      >
        {visible.map(([key, title]) => (
          <Button
            key={key}
            variant={paths[key] === pathname ? 'contained' : 'text'}
            onClick={() => navigate(paths[key])}
          >
            {t(title)}
          </Button>
        ))}
        {can(user, 'finance.view') && (
          <Button
            variant={pathname === '/settings/installments' ? 'contained' : 'text'}
            onClick={() => navigate('/settings/installments')}
          >
            {t('rentalInstallments')}
          </Button>
        )}
        <Button sx={{ ml: 'auto' }} onClick={logout}>
          {t('loginLogout')}
        </Button>
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0, position: 'relative' }}>{content}</Box>
    </Stack>
  );
};
export default EmployeeApp;
