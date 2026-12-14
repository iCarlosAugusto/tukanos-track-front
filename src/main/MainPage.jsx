import { lazy, Suspense, useState, useCallback, useEffect } from 'react';
import { Chip, Paper } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useDispatch, useSelector } from 'react-redux';
import DeviceList from './DeviceList';
import StatusCard from '../common/components/StatusCard';
import { devicesActions } from '../store';
import usePersistedState from '../common/util/usePersistedState';
import EventsDrawer from './EventsDrawer';
import useFilter from './useFilter';
import MainToolbar from './MainToolbar';
import { useAttributePreference } from '../common/util/preferences';
import useFeatures from '../common/util/useFeatures';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useDeviceReadonly, useRestriction } from '../common/util/permissions';
import FirstDeviceCard from './FirstDeviceCard';
import useTrackingHistory from './useTrackingHistory';

const RAIL_WIDTH = 72;

const isMoving = (position) => !!position && (position.attributes?.motion || position.speed > 2);

const quickFilters = {
  all: () => true,
  moving: (device, position) => device.status === 'online' && isMoving(position),
  stopped: (device, position) => device.status === 'online' && !isMoving(position),
  noSignal: (device) => device.status !== 'online',
};

const MainMap = lazy(() => import('./MainMap'));

const useStyles = makeStyles()((theme) => ({
  root: {
    height: '100%',
    position: 'relative',
  },
  sidebar: {
    pointerEvents: 'none',
    display: 'flex',
    flexDirection: 'column',
    [theme.breakpoints.up('md')]: {
      position: 'absolute',
      left: 0,
      top: 0,
      height: `calc(100% - ${theme.spacing(3)})`,
      width: theme.dimensions.drawerWidthDesktop,
      margin: theme.spacing(1.5),
      zIndex: 3,
    },
    [theme.breakpoints.down('md')]: {
      height: '100%',
      width: '100%',
    },
  },
  header: {
    pointerEvents: 'auto',
    zIndex: 6,
    [theme.breakpoints.up('md')]: {
      borderRadius: `${theme.shape.borderRadius * 2}px ${theme.shape.borderRadius * 2}px 0 0`,
    },
  },
  listBox: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  chips: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(0.75),
    padding: theme.spacing(0, 2, 1.5),
  },
  middle: {
    flex: 1,
    display: 'grid',
    minHeight: 0,
  },
  contentMap: {
    pointerEvents: 'auto',
    gridArea: '1 / 1',
  },
  contentList: {
    pointerEvents: 'auto',
    gridArea: '1 / 1',
    zIndex: 4,
    display: 'flex',
    minHeight: 0,
    [theme.breakpoints.up('md')]: {
      borderRadius: `0 0 ${theme.shape.borderRadius * 2}px ${theme.shape.borderRadius * 2}px`,
    },
    [theme.breakpoints.down('md')]: {
      alignSelf: 'end',
      height: '45%',
      flexDirection: 'column',
      borderRadius: '20px 20px 0 0',
      borderTop: `1px solid ${theme.palette.divider}`,
    },
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 4,
    margin: theme.spacing(1, 'auto', 0),
    flex: 'none',
    backgroundColor: theme.palette.divider,
  },
}));

const MainPage = () => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const theme = useTheme();
  const t = useTranslation();

  const features = useFeatures();

  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  const mapOnSelect = useAttributePreference('mapOnSelect', true);

  const selectedDeviceId = useSelector((state) => state.devices.selectedId);
  const positions = useSelector((state) => state.session.positions);
  const deviceReadonly = useDeviceReadonly();
  const noDevices = useSelector(
    (state) => state.devices.loaded && !Object.keys(state.devices.items).length,
  );
  const firstDevice = noDevices && !deviceReadonly;
  const [filteredPositions, setFilteredPositions] = useState([]);
  const selectedPosition = filteredPositions.find(
    (position) => selectedDeviceId && position.deviceId === selectedDeviceId,
  );
  const disableReports = useRestriction('disableReports');
  const historyDeviceId =
    selectedPosition && !disableReports && !features.disableStatusCard ? selectedDeviceId : null;
  const routeHistory = useTrackingHistory(historyDeviceId);

  const [filteredDevices, setFilteredDevices] = useState([]);

  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = usePersistedState('deviceFilter', {
    statuses: [],
    groups: [],
    geofences: [],
  });
  const [filterSort, setFilterSort] = usePersistedState('filterSort', '');
  const [filterMap, setFilterMap] = usePersistedState('filterMap', false);

  const [quick, setQuick] = useState('all');
  const quickCount = (key) =>
    filteredDevices.filter((d) => quickFilters[key](d, positions[d.id])).length;
  const listDevices = filteredDevices.filter((d) => quickFilters[quick](d, positions[d.id]));
  const quickLabels = {
    all: t('mapFilterAll'),
    moving: t('mapMoving'),
    stopped: t('mapStopped'),
    noSignal: t('mapNoSignal'),
  };

  // Tukanos: on the phone the list is a sheet over the bottom of the map, open by default.
  const [devicesOpen, setDevicesOpen] = useState(true);
  const [eventsOpen, setEventsOpen] = useState(false);

  const onEventsClick = useCallback(() => setEventsOpen(true), [setEventsOpen]);

  useEffect(() => {
    if (!desktop && mapOnSelect && selectedDeviceId) {
      setDevicesOpen(false);
    }
  }, [desktop, mapOnSelect, selectedDeviceId]);

  useFilter(
    keyword,
    filter,
    filterSort,
    filterMap && !features.disableDeviceList,
    positions,
    setFilteredDevices,
    setFilteredPositions,
  );

  return (
    <div className={classes.root}>
      {desktop && (
        <Suspense fallback={null}>
          <MainMap
            filteredPositions={filteredPositions}
            selectedPosition={selectedPosition}
            routeCoordinates={routeHistory.coordinates}
          />
        </Suspense>
      )}
      <div className={classes.sidebar}>
        {!features.disableDeviceList && (
          <Paper square elevation={desktop ? 0 : 3} className={classes.header}>
            <MainToolbar
              filteredDevices={filteredDevices}
              devicesOpen={devicesOpen}
              setDevicesOpen={setDevicesOpen}
              keyword={keyword}
              setKeyword={setKeyword}
              filter={filter}
              setFilter={setFilter}
              filterSort={filterSort}
              setFilterSort={setFilterSort}
              filterMap={filterMap}
              setFilterMap={setFilterMap}
              onEventsClick={desktop || features.disableEvents ? null : onEventsClick}
            />
            {(devicesOpen || desktop) && filteredDevices.length > 0 && (
              <div className={classes.chips}>
                {Object.keys(quickFilters).map((key) => (
                  <Chip
                    key={key}
                    label={`${quickLabels[key]} ${quickCount(key)}`}
                    color={quick === key ? 'primary' : 'default'}
                    variant={quick === key ? 'filled' : 'outlined'}
                    onClick={() => setQuick(key)}
                    size="small"
                  />
                ))}
              </div>
            )}
          </Paper>
        )}
        <div className={classes.middle}>
          {!desktop && (
            <div className={classes.contentMap}>
              <Suspense fallback={null}>
                <MainMap
                  filteredPositions={filteredPositions}
                  selectedPosition={selectedPosition}
                  onEventsClick={onEventsClick}
                  routeCoordinates={routeHistory.coordinates}
                />
              </Suspense>
            </div>
          )}
          {!features.disableDeviceList && (
            <Paper
              square
              className={classes.contentList}
              style={devicesOpen || firstDevice ? {} : { visibility: 'hidden' }}
            >
              {!desktop && <div className={classes.handle} />}
              {firstDevice && <FirstDeviceCard />}
              <div className={classes.listBox} style={firstDevice ? { display: 'none' } : {}}>
                <DeviceList devices={listDevices} />
              </div>
            </Paper>
          )}
        </div>
      </div>
      {!desktop && <EventsDrawer open={eventsOpen} onClose={() => setEventsOpen(false)} />}
      {selectedDeviceId && !features.disableStatusCard && (
        <StatusCard
          deviceId={selectedDeviceId}
          position={selectedPosition}
          routeHistory={historyDeviceId ? routeHistory : null}
          onClose={() => dispatch(devicesActions.selectId(null))}
          desktopPadding={`${
            (features.disableDeviceList ? 0 : parseInt(theme.dimensions.drawerWidthDesktop, 10)) +
            (features.disableTabs ? 0 : RAIL_WIDTH)
          }px`}
          wide={desktop}
        />
      )}
    </div>
  );
};

export default MainPage;
