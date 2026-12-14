import { useCan, useEmployee } from '../common/util/employee';
import { useMemo, useReducer, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  InputAdornment,
  Paper,
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { useAsyncTask, useCatch } from '../reactHelper';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import AddFab from './components/AddFab';
import CollectionActions from './components/CollectionActions';
import SearchHeader from './components/SearchHeader';
import fetchOrThrow from '../common/util/fetchOrThrow';
import useAttributeUnits from '../common/util/useAttributeUnits';
import { attributeUnitString } from '../common/util/attributeUnits';
import { useRestriction } from '../common/util/permissions';
import { fill } from './components/RentalStatementView';
import {
  DueMeter,
  DueSticker,
  ServiceGlyph,
  useMaintenanceFormat,
} from './components/MaintenanceParts';
import {
  fromDisplay,
  maintenanceStatus,
  measureOf,
  serviceIcon,
  serviceName,
  shiftPoint,
  services,
  stateOrder,
  toDisplay,
} from './common/maintenanceCatalog';

const filters = ['', 'overdue', 'soon', 'ok'];
const filterKeys = {
  '': 'maintenanceFilterAll',
  overdue: 'maintenanceFilterOverdue',
  soon: 'maintenanceFilterSoon',
  ok: 'maintenanceFilterOk',
};

// Asks for when the service was done (today, or the reading now) and moves the next due point one
// period past it.
const DoneDialog = ({ row, onClose }) => {
  const t = useTranslation();
  const units = useAttributeUnits();
  const { amount } = useMaintenanceFormat();
  const { maintenance, status, vehicles } = row;
  const measure = measureOf(maintenance.type);
  const dataType = measure === 'distance' ? 'distance' : 'hours';

  const [value, setValue] = useState(() => {
    if (measure === 'time') {
      return dayjs().format('YYYY-MM-DD');
    }
    return status.current != null ? toDisplay(status.current, dataType, units) : '';
  });

  const handleSave = useCatch(async () => {
    const done =
      measure === 'time'
        ? dayjs(value, 'YYYY-MM-DD').valueOf()
        : fromDisplay(value, dataType, units);
    await fetchOrThrow(`api/maintenance/${maintenance.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...maintenance,
        start: shiftPoint(maintenance.type, done, maintenance.period),
      }),
    });
    onClose(true);
  });

  const unit = measure === 'distance' ? attributeUnitString('distance', units, t) : 'h';

  return (
    <Dialog open onClose={() => onClose(false)} maxWidth="xs" fullWidth>
      <DialogTitle>{fill(t('maintenanceDoneTitle'), { name: maintenance.name })}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          {fill(t('maintenanceDoneText'), { period: amount(maintenance.type, maintenance.period) })}
          {vehicles > 1 && ` ${fill(t('maintenanceDoneShared'), { count: vehicles })}`}
        </DialogContentText>
        <TextField
          fullWidth
          autoFocus
          type={measure === 'time' ? 'date' : 'number'}
          label={t(measure === 'time' ? 'maintenanceDoneOn' : 'maintenanceDoneAt')}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          slotProps={{
            inputLabel: { shrink: true },
            input:
              measure === 'time'
                ? undefined
                : { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> },
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose(false)}>{t('sharedCancel')}</Button>
        <Button variant="contained" onClick={handleSave} disabled={value === '' || value == null}>
          {t('maintenanceDoneSave')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const MaintenanceRow = ({ row, onDone, onReload, readonly }) => {
  const t = useTranslation();
  const { maintenance, device, status } = row;

  const canEdit = useCan('maintenance.edit');
  const canMarkDone =
    canEdit &&
    !readonly &&
    device &&
    measureOf(maintenance.type) !== 'advanced' &&
    status.state !== 'unknown' &&
    status.state !== 'unlinked';
  return (
    <Box
      component="li"
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '40px minmax(0, 1fr) auto',
          md: '40px minmax(0, 1.2fr) minmax(0, 1fr) auto auto',
        },
        gridTemplateAreas: {
          xs: '"icon name actions" ". meter meter" ". sticker done"',
          md: '"icon name meter sticker actions"',
        },
        alignItems: 'center',
        columnGap: 2,
        rowGap: 1,
        px: 2,
        py: 1.75,
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      <Box
        sx={{
          gridArea: 'icon',
          width: 40,
          height: 40,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'action.hover',
          color: 'text.secondary',
        }}
      >
        <ServiceGlyph icon={serviceIcon(maintenance.name, t)} fontSize="small" />
      </Box>
      <Box sx={{ gridArea: 'name', minWidth: 0 }}>
        <Typography variant="body1" sx={{ fontWeight: 600 }} noWrap>
          {maintenance.name}
        </Typography>
        <Typography variant="body2" color="textSecondary" noWrap>
          {device ? device.name : t('maintenanceNoVehicle')}
        </Typography>
      </Box>
      <Box sx={{ gridArea: 'meter', minWidth: 0 }}>
        {device ? (
          <DueMeter type={maintenance.type} status={status} />
        ) : (
          <Typography variant="body2" color="textSecondary">
            {t('maintenanceNoVehicleHint')}
          </Typography>
        )}
      </Box>
      <Box sx={{ gridArea: 'sticker', display: 'flex', alignItems: 'center', gap: 1.5 }}>
        {device && <DueSticker type={maintenance.type} status={status} size="small" />}
        {canMarkDone && (
          <Button
            size="small"
            variant={status.state === 'ok' ? 'text' : 'outlined'}
            startIcon={<CheckIcon />}
            onClick={() => onDone(row)}
            sx={{ display: { xs: 'none', md: 'inline-flex' }, whiteSpace: 'nowrap' }}
          >
            {t('maintenanceDone')}
          </Button>
        )}
      </Box>
      {canMarkDone && (
        <Box
          sx={{ gridArea: 'done', display: { xs: 'flex', md: 'none' }, justifyContent: 'flex-end' }}
        >
          <Button
            size="small"
            variant={status.state === 'ok' ? 'text' : 'outlined'}
            startIcon={<CheckIcon />}
            onClick={() => onDone(row)}
          >
            {t('maintenanceDone')}
          </Button>
        </Box>
      )}
      <Box sx={{ gridArea: 'actions', justifySelf: 'end' }}>
        <CollectionActions
          itemId={maintenance.id}
          editPath="/settings/maintenance"
          endpoint="maintenance"
          onReload={onReload}
          readonly={readonly}
        />
      </Box>
    </Box>
  );
};

// Shortcuts to the common services when there is nothing yet.
const EmptyState = ({ readonly }) => {
  const t = useTranslation();
  const navigate = useNavigate();
  return (
    <Box sx={{ px: 2, py: 4, maxWidth: 640 }}>
      <Typography variant="h6" sx={{ fontWeight: 600 }}>
        {t('maintenanceEmptyTitle')}
      </Typography>
      <Typography variant="body2" color="textSecondary" sx={{ mt: 0.5, mb: 2 }}>
        {t('maintenanceEmptyText')}
      </Typography>
      {!readonly && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {services.slice(0, 6).map((service) => {
            return (
              <Chip
                key={service.key}
                icon={<ServiceGlyph icon={service.icon} fontSize="small" />}
                label={serviceName(service, t)}
                variant="outlined"
                onClick={() => navigate(`/settings/maintenance?service=${service.key}`)}
              />
            );
          })}
        </Box>
      )}
    </Box>
  );
};

const MaintenancesPage = () => {
  const t = useTranslation();
  const create = useCan('maintenance.create');
  const employee = useEmployee();
  const readonly = useRestriction('readonly');

  const devices = useSelector((state) => state.devices.items);
  const positions = useSelector((state) => state.session.positions);
  const deviceIds = Object.keys(devices).sort().join();

  const [reloadKey, reload] = useReducer((k) => k + 1, 0);
  const [maintenances, setMaintenances] = useState(null);
  const [links, setLinks] = useState({});
  const [alertsOn, setAlertsOn] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = useState('');
  const [doneRow, setDoneRow] = useState(null);

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      const [maintenanceResponse, notificationResponse] = await Promise.all([
        fetchOrThrow('api/maintenance', { signal }),
        employee ? null : fetchOrThrow('api/notifications', { signal }),
      ]);
      const linked = {};
      await Promise.all(
        deviceIds
          .split(',')
          .filter(Boolean)
          .map(async (deviceId) => {
            const response = await fetchOrThrow(`api/maintenance?deviceId=${deviceId}`, { signal });
            (await response.json()).forEach((item) => {
              linked[item.id] = [...(linked[item.id] || []), Number(deviceId)];
            });
          }),
      );
      const notifications = employee ? [] : await notificationResponse.json();
      setAlertsOn(notifications.some((notification) => notification.type === 'maintenance'));
      setLinks(linked);
      setMaintenances(await maintenanceResponse.json());
    },
    [reloadKey, deviceIds, employee],
  );

  const enableAlerts = useCatch(async () => {
    await fetchOrThrow('api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'maintenance',
        always: true,
        notificators: 'web',
        attributes: {},
      }),
    });
    setAlertsOn(true);
  });

  const rows = useMemo(() => {
    if (!maintenances) {
      return [];
    }
    return maintenances
      .flatMap((maintenance) => {
        const linked = links[maintenance.id] || [];
        if (!linked.length) {
          return [
            {
              key: `${maintenance.id}`,
              maintenance,
              device: null,
              status: { state: 'unlinked' },
              vehicles: 0,
            },
          ];
        }
        return linked.map((deviceId) => ({
          key: `${maintenance.id}-${deviceId}`,
          maintenance,
          device: devices[deviceId],
          status: maintenanceStatus(maintenance, positions[deviceId]),
          vehicles: linked.length,
        }));
      })
      .sort(
        (a, b) =>
          stateOrder[a.status.state] - stateOrder[b.status.state] ||
          (b.status.progress || 0) - (a.status.progress || 0),
      );
  }, [maintenances, links, devices, positions]);

  const searched = rows.filter((row) => {
    const text = `${row.maintenance.name} ${row.device?.name || ''}`.toLowerCase();
    return text.includes(keyword.toLowerCase());
  });
  const counts = Object.fromEntries(
    filters.map((value) => [
      value,
      value ? searched.filter((row) => row.status.state === value).length : searched.length,
    ]),
  );
  const visible = filter ? searched.filter((row) => row.status.state === filter) : searched;

  const handleDoneClose = (saved) => {
    setDoneRow(null);
    if (saved) {
      reload();
    }
  };

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'sharedMaintenance']}>
      <Box sx={{ width: '100%', maxWidth: 1180, mx: 'auto', pb: 10 }}>
        {maintenances && maintenances.length > 0 && (
          <SearchHeader keyword={keyword} setKeyword={setKeyword} />
        )}
        {!employee && !alertsOn && !readonly && maintenances?.length > 0 && (
          <Alert
            severity="info"
            sx={{ mx: 2, mb: 2 }}
            action={
              <Button color="inherit" size="small" onClick={enableAlerts}>
                {t('maintenanceAlertsEnable')}
              </Button>
            }
          >
            {t('maintenanceAlertsOff')}
          </Alert>
        )}
        {maintenances && maintenances.length > 0 && (
          <Box
            role="group"
            aria-label={t('maintenanceFilter')}
            sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, px: 2, pb: 1.5 }}
          >
            {filters.map((value) => {
              const selected = filter === value;
              return (
                <Chip
                  key={value || 'all'}
                  label={`${t(filterKeys[value])} ${counts[value]}`}
                  color={selected ? 'primary' : 'default'}
                  variant={selected ? 'filled' : 'outlined'}
                  onClick={() => setFilter(value)}
                  aria-pressed={selected}
                />
              );
            })}
          </Box>
        )}
        {!maintenances && (
          <Box sx={{ px: 2, pt: 3 }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} variant="rounded" height={64} sx={{ mb: 1 }} />
            ))}
          </Box>
        )}
        {maintenances && maintenances.length === 0 && <EmptyState readonly={readonly || !create} />}
        {maintenances && maintenances.length > 0 && (
          <Paper
            variant="outlined"
            sx={{ mx: { xs: 0, sm: 2 }, borderRadius: { xs: 0, sm: 2 }, overflow: 'hidden' }}
          >
            <Box
              component="ul"
              sx={{ listStyle: 'none', m: 0, p: 0, '& > li:last-of-type': { borderBottom: 0 } }}
            >
              {visible.map((row) => (
                <MaintenanceRow
                  key={row.key}
                  row={row}
                  onDone={setDoneRow}
                  onReload={reload}
                  readonly={readonly}
                />
              ))}
            </Box>
            {visible.length === 0 && (
              <Typography variant="body2" color="textSecondary" sx={{ px: 2, py: 2 }}>
                {t('maintenanceListEmptyFilter')}
              </Typography>
            )}
          </Paper>
        )}
      </Box>
      {doneRow && <DoneDialog row={doneRow} onClose={handleDoneClose} />}
      {create && <AddFab editPath="/settings/maintenance" />}
    </PageLayout>
  );
};

export default MaintenancesPage;
