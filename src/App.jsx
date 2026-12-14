import EmployeeApp from './EmployeeApp';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useMediaQuery, useTheme } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import BottomMenu from './common/components/BottomMenu';
import MapHeader from './main/MapHeader';
import SocketController from './SocketController';
import CachingController from './CachingController';
import { useCatch, useAsyncTask } from './reactHelper';
import { sessionActions } from './store';
import UpdateController from './UpdateController';
import MotionController from './main/MotionController';
import TermsDialog from './common/components/TermsDialog';
import Loader from './common/components/Loader';
import useFeatures from './common/util/useFeatures';
import fetchOrThrow from './common/util/fetchOrThrow';

const useStyles = makeStyles()((theme) => ({
  shell: {
    display: 'flex',
    flexDirection: 'row',
    flexGrow: 1,
    minHeight: 0,
    [theme.breakpoints.down('md')]: {
      flexDirection: 'column',
    },
  },
  rail: {
    flexShrink: 0,
    zIndex: 6,
    '@media print': {
      display: 'none',
    },
  },
  page: {
    flexGrow: 1,
    minWidth: 0,
    overflow: 'auto',
  },
  menu: {
    zIndex: 4,
    '@media print': {
      display: 'none',
    },
  },
}));

const App = () => {
  const { classes } = useStyles();
  const theme = useTheme();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const features = useFeatures();

  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  const newServer = useSelector((state) => state.session.server.newServer);
  const termsUrl = useSelector((state) => state.session.server.attributes.termsUrl);
  const user = useSelector((state) => state.session.user);

  const acceptTerms = useCatch(async () => {
    if (user.companyId) {
      const response = await fetchOrThrow('api/session/terms', {
        method: 'POST',
        body: new URLSearchParams(),
      });
      dispatch(sessionActions.updateUser(await response.json()));
      return;
    }
    const response = await fetchOrThrow(`api/users/${user.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...user, attributes: { ...user.attributes, termsAccepted: true } }),
    });
    dispatch(sessionActions.updateUser(await response.json()));
  });

  useAsyncTask(
    async ({ signal }) => {
      if (!user) {
        const response = await fetch('api/session', { signal });
        if (response.ok) {
          dispatch(sessionActions.updateUser(await response.json()));
        } else {
          window.sessionStorage.setItem('postLogin', location.pathname + location.search);
          navigate(newServer ? '/register' : '/login', { replace: true });
        }
      }
      return null;
    },
    [user, dispatch, navigate, newServer, location.pathname, location.search],
  );

  if (user == null) {
    return <Loader />;
  }
  if (termsUrl && !user.attributes.termsAccepted) {
    return <TermsDialog open onCancel={() => navigate('/login')} onAccept={() => acceptTerms()} />;
  }
  if (user.companyId) return <EmployeeApp user={user} />;
  const showMapHeader = desktop && location.pathname === '/';
  return (
    <>
      <SocketController />
      <CachingController />
      <UpdateController />
      <MotionController />
      {showMapHeader && <MapHeader showAccount={!features.disableTabs} />}
      <div className={classes.shell}>
        {desktop && !features.disableTabs && (
          <div className={classes.rail}>
            <BottomMenu vertical hideAccount={showMapHeader} />
          </div>
        )}
        <div className={classes.page}>
          <Outlet />
        </div>
        {!desktop && !features.disableTabs && (
          <div className={classes.menu}>
            <BottomMenu />
          </div>
        )}
      </div>
    </>
  );
};

export default App;
