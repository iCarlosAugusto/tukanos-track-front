import { Fragment, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import { Rnd } from 'react-rnd';
import {
  ButtonBase,
  Card,
  CardMedia,
  CircularProgress,
  Divider,
  IconButton,
  Link,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import CloseIcon from '@mui/icons-material/Close';
import RouteIcon from '@mui/icons-material/Route';
import ReplayIcon from '@mui/icons-material/Replay';
import SendIcon from '@mui/icons-material/Send';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';

import { useTranslation } from './LocalizationProvider';
import RemoveDialog from './RemoveDialog';
import PositionValue from './PositionValue';
import DriverValue from './DriverValue';
import EngineLockControl from './EngineLockControl';
import { useDeviceReadonly, useRestriction } from '../util/permissions';
import usePositionAttributes from '../attributes/usePositionAttributes';
import { devicesActions } from '../../store';
import { useCatch, useCatchCallback } from '../../reactHelper';
import { useAttributePreference } from '../util/preferences';
import { formatStatus, getStatusColor } from '../util/formatter';
import fetchOrThrow from '../util/fetchOrThrow';

dayjs.extend(relativeTime);

const useStyles = makeStyles()((theme, { desktopPadding }) => ({
  wideCard: {
    width: `min(880px, calc(100vw - ${desktopPadding} - ${theme.spacing(6)}))`,
  },
  wideRows: {
    gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
    rowGap: theme.spacing(1.5),
  },
  tile: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    '& dd': {
      textAlign: 'left',
      fontWeight: 600,
      fontSize: '1rem',
    },
    '& dt': {
      fontSize: '0.6875rem',
      textTransform: 'uppercase',
      letterSpacing: '0.08em',
    },
  },
  wideActions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
    padding: theme.spacing(1.5, 2),
  },
  wideAction: {
    ...theme.typography.button,
    flexDirection: 'row',
    gap: theme.spacing(0.75),
    padding: theme.spacing(0.75, 1.75),
    minHeight: 40,
    borderRadius: 999,
    border: `1px solid ${theme.palette.divider}`,
    color: theme.palette.text.primary,
    '& span': {
      fontSize: '0.8125rem',
    },
  },
  primaryAction: {
    backgroundColor: theme.palette.primary.main,
    borderColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    '&:hover': {
      backgroundColor: theme.palette.primary.dark,
      color: theme.palette.primary.contrastText,
    },
  },
  card: {
    pointerEvents: 'auto',
    width: theme.dimensions.popupMaxWidth,
    maxWidth: `calc(100vw - ${theme.spacing(2)})`,
    borderRadius: theme.shape.borderRadius * 3,
  },
  media: {
    height: theme.dimensions.popupImageHeight,
    cursor: 'move',
  },
  header: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1),
    padding: theme.spacing(1.5, 1, 1, 2),
    cursor: 'move',
  },
  title: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontWeight: 600,
    lineHeight: 1.3,
  },
  statusLine: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: theme.spacing(1),
    marginTop: 2,
  },
  status: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    fontWeight: 500,
    '&::before': {
      content: '""',
      width: 8,
      height: 8,
      borderRadius: '50%',
      backgroundColor: 'currentColor',
    },
  },
  close: {
    marginTop: -2,
  },
  content: {
    padding: theme.spacing(0.5, 2, 1.5),
    maxHeight: theme.dimensions.cardContentMaxHeight,
    overflow: 'auto',
  },
  lead: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1),
    marginBottom: theme.spacing(1),
    '& svg': {
      marginTop: 1,
      color: theme.palette.text.secondary,
    },
  },
  rows: {
    display: 'grid',
    gridTemplateColumns: 'auto 1fr',
    columnGap: theme.spacing(2),
    rowGap: theme.spacing(0.5),
    margin: 0,
    ...theme.typography.body2,
  },
  label: {
    color: theme.palette.text.secondary,
  },
  value: {
    margin: 0,
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums',
    overflowWrap: 'anywhere',
  },
  details: {
    display: 'inline-block',
    marginTop: theme.spacing(1),
  },
  empty: {
    padding: theme.spacing(0.5, 2, 1.5),
  },
  actions: {
    display: 'grid',
    gridAutoColumns: '1fr',
    gridAutoFlow: 'column',
    borderTop: `1px solid ${theme.palette.divider}`,
    padding: theme.spacing(0.5),
  },
  action: {
    flexDirection: 'column',
    gap: 2,
    padding: theme.spacing(0.75, 0.5),
    borderRadius: theme.shape.borderRadius * 2,
    color: theme.palette.text.secondary,
    '&:hover': {
      color: theme.palette.text.primary,
      backgroundColor: theme.palette.action.hover,
    },
    '&.Mui-focusVisible': {
      outline: `2px solid ${theme.palette.primary.main}`,
      outlineOffset: -2,
    },
    '&.Mui-disabled': {
      opacity: 0.4,
    },
  },
  actionLabel: {
    fontSize: '0.6875rem',
    lineHeight: 1.2,
  },
  root: {
    pointerEvents: 'none',
    position: 'fixed',
    zIndex: 5,
    left: '50%',
    [theme.breakpoints.up('md')]: {
      left: `calc(50% + ${desktopPadding} / 2)`,
      bottom: theme.spacing(3),
    },
    [theme.breakpoints.down('md')]: {
      left: '50%',
      bottom: `calc(${theme.spacing(3)} + ${theme.dimensions.bottomBarHeight}px)`,
    },
    transform: 'translateX(-50%)',
  },
}));

const ActionButton = ({ icon, label, onClick, disabled, wide, primary, busy }) => {
  const { classes, cx } = useStyles({ desktopPadding: 0 });
  return (
    <ButtonBase
      className={cx(
        classes.action,
        wide && classes.wideAction,
        wide && primary && classes.primaryAction,
      )}
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy}
    >
      {icon}
      <span className={classes.actionLabel}>{label}</span>
    </ButtonBase>
  );
};

// Tukanos: `wide` is the map's desktop layout (wide card under the map, values as tiles).
const StatusCard = ({
  deviceId,
  position,
  onClose,
  routeHistory,
  disableActions,
  desktopPadding = 0,
  wide = false,
}) => {
  const { classes, cx } = useStyles({ desktopPadding });
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const t = useTranslation();

  const readonly = useRestriction('readonly');
  const deviceReadonly = useDeviceReadonly();

  const shareDisabled = useSelector((state) => state.session.server.attributes.disableShare);
  const user = useSelector((state) => state.session.user);
  const device = useSelector((state) => state.devices.items[deviceId]);

  const deviceImage = device?.attributes?.deviceImage;

  const positionAttributes = usePositionAttributes(t);
  const positionItems = useAttributePreference(
    'positionItems',
    'fixTime,address,speed,totalDistance',
  );

  const navigationAppLink = useAttributePreference('navigationAppLink');
  const navigationAppTitle = useAttributePreference('navigationAppTitle');

  const [anchorEl, setAnchorEl] = useState(null);
  const [removing, setRemoving] = useState(false);

  const handleRemove = useCatch(async (removed) => {
    if (removed) {
      const response = await fetchOrThrow('api/devices');
      dispatch(devicesActions.refresh(await response.json()));
    }
    setRemoving(false);
  });

  const handleGeofence = useCatchCallback(async () => {
    const newItem = {
      name: t('sharedGeofence'),
      area: `CIRCLE (${position.latitude} ${position.longitude}, 50)`,
    };
    const response = await fetchOrThrow('api/geofences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newItem),
    });
    const item = await response.json();
    await fetchOrThrow('api/permissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: position.deviceId, geofenceId: item.id }),
    });
    navigate(`/settings/geofence/${item.id}`);
  }, [navigate, position, t]);

  const closeMenuAnd = (action) => () => {
    setAnchorEl(null);
    action();
  };

  const shownKeys = position
    ? positionItems
        .split(',')
        .filter((key) => position.hasOwnProperty(key) || position.attributes.hasOwnProperty(key))
    : [];
  const showAddress = shownKeys.includes('address');
  const rowKeys = shownKeys.filter((key) => key !== 'address');
  const driverUniqueId = position?.attributes?.driverUniqueId;

  const canRemove = !disableActions && !deviceReadonly;
  const canShare = !shareDisabled && !user.temporary;

  const renderValue = (key) => (
    <PositionValue
      position={position}
      property={position.hasOwnProperty(key) ? key : null}
      attribute={position.hasOwnProperty(key) ? null : key}
    />
  );

  return (
    <>
      <div className={classes.root}>
        {device && (
          <Rnd
            default={{ x: 0, y: 0, width: 'auto', height: 'auto' }}
            enableResizing={false}
            dragHandleClassName="draggable-header"
            cancel="button"
            style={{ position: 'relative' }}
          >
            <Card elevation={6} className={cx(classes.card, wide && classes.wideCard)}>
              {deviceImage && (
                <CardMedia
                  className={`draggable-header ${classes.media}`}
                  image={`api/media/${device.uniqueId}/${deviceImage}`}
                />
              )}
              <div className={`draggable-header ${classes.header}`}>
                <div className={classes.title}>
                  <Typography variant="subtitle1" className={classes.name} noWrap>
                    {device.name}
                  </Typography>
                  <div className={classes.statusLine}>
                    <Typography
                      variant="caption"
                      className={classes.status}
                      sx={{ color: `${getStatusColor(device.status)}.main` }}
                    >
                      {formatStatus(device.status, t)}
                    </Typography>
                    {device.lastUpdate && (
                      <Typography variant="caption" color="textSecondary">
                        {t('statusCardUpdated').replace(
                          '{time}',
                          dayjs(device.lastUpdate).fromNow(),
                        )}
                      </Typography>
                    )}
                  </div>
                </div>
                <IconButton
                  size="small"
                  className={classes.close}
                  onClick={onClose}
                  onTouchStart={onClose}
                  aria-label={t('sharedHide')}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </div>

              {position ? (
                <div className={classes.content}>
                  {showAddress && (
                    <Typography variant="body2" component="div" className={classes.lead}>
                      <PlaceOutlinedIcon fontSize="small" />
                      <span>{renderValue('address')}</span>
                    </Typography>
                  )}
                  {driverUniqueId && (
                    <Typography variant="body2" component="div" className={classes.lead}>
                      <PersonOutlineIcon fontSize="small" />
                      <span>
                        <DriverValue driverUniqueId={driverUniqueId} />
                      </span>
                    </Typography>
                  )}
                  {rowKeys.length > 0 && (
                    <dl className={cx(classes.rows, wide && classes.wideRows)}>
                      {rowKeys.map((key) =>
                        wide ? (
                          <div key={key} className={classes.tile}>
                            <dt className={classes.label}>
                              {positionAttributes[key]?.name || key}
                            </dt>
                            <dd className={classes.value}>{renderValue(key)}</dd>
                          </div>
                        ) : (
                          <Fragment key={key}>
                            <dt className={classes.label}>
                              {positionAttributes[key]?.name || key}
                            </dt>
                            <dd className={classes.value}>{renderValue(key)}</dd>
                          </Fragment>
                        ),
                      )}
                    </dl>
                  )}
                  <Link
                    component={RouterLink}
                    to={`/position/${position.id}`}
                    variant="body2"
                    className={classes.details}
                  >
                    {t('sharedShowDetails')}
                  </Link>
                </div>
              ) : (
                <Typography variant="body2" color="textSecondary" className={classes.empty}>
                  {t('statusCardNoPosition')}
                </Typography>
              )}

              {!disableActions && <EngineLockControl deviceId={deviceId} position={position} />}

              <div className={wide ? classes.wideActions : classes.actions}>
                {!disableActions && (
                  <>
                    {routeHistory && (
                      <ActionButton
                        icon={
                          routeHistory.loading ? (
                            <CircularProgress size={20} color="inherit" />
                          ) : (
                            <RouteIcon fontSize="small" />
                          )
                        }
                        label={
                          routeHistory.coordinates
                            ? t('mapRouteHide')
                            : routeHistory.loading
                              ? t('sharedLoading')
                              : t('mapRouteShow')
                        }
                        wide={wide}
                        primary
                        busy={routeHistory.loading}
                        onClick={routeHistory.toggle}
                      />
                    )}
                    <ActionButton
                      icon={
                        routeHistory ? (
                          <ReplayIcon fontSize="small" />
                        ) : (
                          <RouteIcon fontSize="small" />
                        )
                      }
                      label={routeHistory ? t('reportReplay') : t('statusCardRoute')}
                      wide={wide}
                      primary={!routeHistory}
                      onClick={() => navigate(`/replay?deviceId=${deviceId}`)}
                      disabled={!position}
                    />
                    <ActionButton
                      icon={<SendIcon fontSize="small" />}
                      label={t('statusCardCommands')}
                      wide={wide}
                      onClick={() => navigate(`/settings/device/${deviceId}/command`)}
                    />
                    <ActionButton
                      icon={<EditIcon fontSize="small" />}
                      label={t('sharedEdit')}
                      wide={wide}
                      onClick={() => navigate(`/settings/device/${deviceId}`)}
                      disabled={deviceReadonly}
                    />
                  </>
                )}
                <ActionButton
                  icon={<MoreHorizIcon fontSize="small" />}
                  label={t('statusCardMore')}
                  wide={wide}
                  onClick={(e) => setAnchorEl(e.currentTarget)}
                  disabled={!position && !canShare && !canRemove}
                />
              </div>
            </Card>
          </Rnd>
        )}
      </div>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        {position && [
          position.protocol === 'jt808' && (
            <MenuItem key="video" onClick={() => navigate(`/stream?deviceId=${deviceId}`)}>
              {t('linkLiveVideo')}
            </MenuItem>
          ),
          !readonly && (
            <MenuItem key="geofence" onClick={closeMenuAnd(handleGeofence)}>
              {t('sharedCreateGeofence')}
            </MenuItem>
          ),
          <MenuItem
            key="google"
            component="a"
            target="_blank"
            href={`https://www.google.com/maps/search/?api=1&query=${position.latitude}%2C${position.longitude}`}
          >
            {t('linkGoogleMaps')}
          </MenuItem>,
          <MenuItem
            key="apple"
            component="a"
            target="_blank"
            href={`https://maps.apple.com/?ll=${position.latitude},${position.longitude}`}
          >
            {t('linkAppleMaps')}
          </MenuItem>,
          <MenuItem
            key="street"
            component="a"
            target="_blank"
            href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${position.latitude}%2C${position.longitude}&heading=${position.course}`}
          >
            {t('linkStreetView')}
          </MenuItem>,
          navigationAppTitle && navigationAppLink && (
            <MenuItem
              key="navigation"
              component="a"
              target="_blank"
              href={navigationAppLink
                .replace('{latitude}', position.latitude)
                .replace('{longitude}', position.longitude)}
            >
              {navigationAppTitle}
            </MenuItem>
          ),
        ]}
        {canShare && (
          <MenuItem onClick={() => navigate(`/settings/device/${deviceId}/share`)}>
            {t('sharedShare')}
          </MenuItem>
        )}
        {canRemove && (position || canShare) && <Divider />}
        {canRemove && (
          <MenuItem onClick={closeMenuAnd(() => setRemoving(true))} sx={{ color: 'error.main' }}>
            <ListItemIcon sx={{ color: 'inherit' }}>
              <DeleteOutlineIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('statusCardRemoveDevice')}</ListItemText>
          </MenuItem>
        )}
      </Menu>
      <RemoveDialog
        open={removing}
        endpoint="devices"
        itemId={deviceId}
        onResult={(removed) => handleRemove(removed)}
      />
    </>
  );
};

export default StatusCard;
