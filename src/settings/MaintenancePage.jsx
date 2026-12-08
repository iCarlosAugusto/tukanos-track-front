import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Autocomplete,
  Box,
  Button,
  ButtonBase,
  Chip,
  Container,
  FormControl,
  InputAdornment,
  InputLabel,
  Link,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import BuildIcon from '@mui/icons-material/Build';
import { useAsyncTask, useCatch } from '../reactHelper';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import usePositionAttributes from '../common/attributes/usePositionAttributes';
import useAttributeUnits from '../common/util/useAttributeUnits';
import {
  attributeFromRaw,
  attributeToRaw,
  attributeUnitString,
} from '../common/util/attributeUnits';
import fetchOrThrow from '../common/util/fetchOrThrow';
import SettingsMenu from './components/SettingsMenu';
import useSettingsStyles from './common/useSettingsStyles';
import { fill } from './components/RentalStatementView';
import { DueSticker, useMaintenanceFormat } from './components/MaintenanceParts';
import {
  MONTH,
  currentValue,
  maintenanceStatus,
  measureOf,
  measures,
  periodUnitOf,
  serviceName,
  shiftPoint,
  services,
  timeUnits,
} from './common/maintenanceCatalog';

// A question of the form, with what it is for under it.
const Step = ({ title, hint, children }) => (
  <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, mb: 2, borderRadius: 2 }}>
    <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
      {title}
    </Typography>
    {hint && (
      <Typography variant="body2" color="textSecondary" sx={{ mt: 0.25 }}>
        {hint}
      </Typography>
    )}
    <Box sx={{ mt: 2 }}>{children}</Box>
  </Paper>
);

const ServiceCard = ({ icon: Icon, title, caption, selected, onClick }) => (
  <ButtonBase
    onClick={onClick}
    aria-pressed={selected}
    sx={(theme) => ({
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: 0.75,
      p: 1.5,
      borderRadius: 2,
      textAlign: 'left',
      border: `1px solid ${selected ? theme.palette.primary.main : theme.palette.divider}`,
      boxShadow: selected ? `inset 0 0 0 1px ${theme.palette.primary.main}` : 'none',
      bgcolor: selected ? alpha(theme.palette.primary.main, 0.08) : 'transparent',
      color: 'text.primary',
      '&:hover': { bgcolor: alpha(theme.palette.primary.main, selected ? 0.12 : 0.04) },
      '&.Mui-focusVisible': {
        outline: `2px solid ${theme.palette.primary.main}`,
        outlineOffset: 2,
      },
    })}
  >
    <Icon fontSize="small" color={selected ? 'primary' : 'action'} />
    <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
      {title}
    </Typography>
    {caption && (
      <Typography variant="caption" color="textSecondary">
        {caption}
      </Typography>
    )}
  </ButtonBase>
);

// The form starts from the saved maintenance when editing, or from the service in the address
// (?service=oil) when adding.
const MaintenanceForm = ({ id, initial, linked }) => {
  const t = useTranslation();
  const navigate = useNavigate();
  const { classes } = useSettingsStyles();
  const [searchParams] = useSearchParams();
  const units = useAttributeUnits();
  const positionAttributes = usePositionAttributes(t);
  const { point, amount } = useMaintenanceFormat();

  const devices = useSelector((state) => state.devices.items);
  const positions = useSelector((state) => state.session.positions);

  const distanceUnit = attributeUnitString('distance', units, t);

  const dataTypeOf = (type) =>
    measureOf(type) === 'advanced'
      ? positionAttributes[type]?.dataType
      : measures[measureOf(type)]?.dataType;

  // What the person types for a point in time or a reading, from the raw value, and back.
  const pointToInput = (type, raw) => {
    if (raw == null) {
      return '';
    }
    if (measureOf(type) === 'time') {
      return dayjs(raw).format('YYYY-MM-DD');
    }
    const value = attributeFromRaw(raw, dataTypeOf(type), units);
    return measureOf(type) === 'advanced' ? value : Math.round(value);
  };
  const inputToPoint = (type, value) =>
    measureOf(type) === 'time'
      ? dayjs(value, 'YYYY-MM-DD').valueOf()
      : attributeToRaw(Number(value), dataTypeOf(type), units);

  const preset = initial
    ? null
    : services.find((service) => service.key === searchParams.get('service'));

  const [item, setItem] = useState(
    () =>
      initial || {
        name: preset ? serviceName(preset, t) : '',
        type: measures[preset?.measure || 'distance'].type,
        start: 0,
        period: 0,
        attributes: {},
      },
  );
  const [serviceKey, setServiceKey] = useState(preset?.key || null);
  const [measure, setMeasure] = useState(() =>
    initial ? measureOf(initial.type) : preset?.measure || 'distance',
  );
  const [timeUnit, setTimeUnit] = useState(() =>
    initial && measureOf(initial.type) === 'time' ? periodUnitOf(initial.period) : 'month',
  );
  const [every, setEvery] = useState(() => {
    if (!initial) {
      return preset ? String(preset.every) : '';
    }
    if (measureOf(initial.type) === 'time') {
      return String(initial.period / timeUnits[periodUnitOf(initial.period)]);
    }
    return String(pointToInput(initial.type, initial.period));
  });
  const [vehicles, setVehicles] = useState([]);
  const [last, setLast] = useState(() =>
    initial
      ? {
          item: initial.start
            ? pointToInput(
                initial.type,
                shiftPoint(initial.type, initial.start, initial.period, -1),
              )
            : '',
        }
      : {},
  );
  const [saving, setSaving] = useState(false);

  const periodToRaw = (type, value) =>
    measureOf(type) === 'time'
      ? Number(value) * timeUnits[timeUnit]
      : attributeToRaw(Number(value), dataTypeOf(type), units);

  const defaultLast = (type, deviceId) => {
    if (measureOf(type) === 'time') {
      return dayjs().format('YYYY-MM-DD');
    }
    return pointToInput(type, currentValue(type, positions[deviceId]));
  };

  const applyService = (service) => {
    const type = measures[service.measure].type;
    setServiceKey(service.key);
    setMeasure(service.measure);
    setEvery(String(service.every));
    if (service.measure === 'time') {
      setTimeUnit('month');
    }
    setItem((previous) => ({ ...previous, name: serviceName(service, t), type }));
    if (measureOf(item?.type) !== service.measure) {
      setLast(
        Object.fromEntries(vehicles.map((deviceId) => [deviceId, defaultLast(type, deviceId)])),
      );
    }
  };

  const changeMeasure = (value) => {
    if (!value || value === measure) {
      return;
    }
    const type = value === 'advanced' ? '' : measures[value].type;
    setMeasure(value);
    setEvery('');
    setItem({ ...item, type });
    setLast(
      id
        ? { item: '' }
        : Object.fromEntries(
            vehicles.map((deviceId) => [deviceId, type ? defaultLast(type, deviceId) : '']),
          ),
    );
  };

  const changeVehicles = (selected) => {
    const ids = selected.map((device) => device.id);
    setVehicles(ids);
    setLast((previous) =>
      Object.fromEntries(
        ids.map((deviceId) => [
          deviceId,
          previous[deviceId] ?? (item.type ? defaultLast(item.type, deviceId) : ''),
        ]),
      ),
    );
  };

  const period =
    every !== '' && Number(every) > 0 && item?.type ? periodToRaw(item.type, every) : 0;
  const nextOf = (value) =>
    value === '' || value == null || !period
      ? null
      : shiftPoint(item.type, inputToPoint(item.type, value), period);
  const preview = (value, deviceId) => {
    const next = nextOf(value);
    return next == null
      ? null
      : maintenanceStatus({ type: item.type, start: next, period }, positions[deviceId]);
  };

  const valid =
    item &&
    item.name &&
    item.type &&
    period > 0 &&
    (id
      ? last.item !== ''
      : vehicles.length > 0 && vehicles.every((deviceId) => last[deviceId] !== ''));

  const handleSave = useCatch(async () => {
    setSaving(true);
    try {
      if (id) {
        await fetchOrThrow(`api/maintenance/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...item, period, start: nextOf(last.item) }),
        });
      } else {
        // One reminder per vehicle, each with its own last service.
        await Promise.all(
          vehicles.map(async (deviceId) => {
            const response = await fetchOrThrow('api/maintenance', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...item, period, start: nextOf(last[deviceId]) }),
            });
            const created = await response.json();
            await fetchOrThrow('api/permissions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ deviceId, maintenanceId: created.id }),
            });
          }),
        );
      }
      navigate(-1);
    } finally {
      setSaving(false);
    }
  });

  const unitAdornment = () => {
    if (measure === 'distance') return distanceUnit;
    if (measure === 'hours') return 'h';
    if (measure === 'advanced') return attributeUnitString(dataTypeOf(item?.type), units, t);
    return null;
  };

  const lastLabel = t(measure === 'time' ? 'maintenanceLastOn' : 'maintenanceLastAt');
  const readingLabel = measure === 'hours' ? 'maintenanceHoursNow' : 'maintenanceOdometerNow';

  const lastField = (key, deviceId) => (
    <TextField
      size="small"
      fullWidth
      type={measure === 'time' ? 'date' : 'number'}
      label={lastLabel}
      value={last[key] ?? ''}
      onChange={(e) => setLast({ ...last, [key]: e.target.value })}
      slotProps={{
        inputLabel: { shrink: true },
        input: unitAdornment()
          ? { endAdornment: <InputAdornment position="end">{unitAdornment()}</InputAdornment> }
          : undefined,
      }}
      helperText={
        measure !== 'time' && deviceId && currentValue(item.type, positions[deviceId]) != null
          ? fill(t(readingLabel), {
              value: point(item.type, currentValue(item.type, positions[deviceId])),
            })
          : undefined
      }
    />
  );

  const vehicleRow = (key, deviceId, title) => (
    <Box
      key={key}
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) minmax(0, 1.1fr) auto' },
        alignItems: 'center',
        gap: 1.5,
        py: 1.5,
        borderTop: 1,
        borderColor: 'divider',
      }}
    >
      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
        {title}
      </Typography>
      {lastField(key, deviceId)}
      <DueSticker type={item.type} status={preview(last[key], deviceId)} size="small" />
    </Box>
  );

  const deviceOptions = Object.values(devices).sort((a, b) => a.name.localeCompare(b.name));
  const advancedOptions = Object.entries(positionAttributes).filter(
    ([key, value]) => value.type === 'number' && measureOf(key) === 'advanced',
  );

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'sharedMaintenance']}>
      <Container maxWidth="md" className={classes.container}>
        {item && (
          <>
            {!id && (
              <Step title={t('maintenanceStepWhat')} hint={t('maintenanceStepWhatHint')}>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))',
                    gap: 1,
                  }}
                >
                  {services.map((service) => (
                    <ServiceCard
                      key={service.key}
                      icon={service.icon}
                      title={serviceName(service, t)}
                      caption={fill(t('maintenanceEvery'), {
                        amount:
                          service.measure === 'time'
                            ? amount(measures.time.type, service.every * MONTH)
                            : `${service.every.toLocaleString(undefined)} ${distanceUnit}`,
                      })}
                      selected={serviceKey === service.key}
                      onClick={() => applyService(service)}
                    />
                  ))}
                  <ServiceCard
                    icon={BuildIcon}
                    title={t('maintenanceServiceOther')}
                    caption={t('maintenanceServiceOtherHint')}
                    selected={serviceKey === 'other'}
                    onClick={() => {
                      setServiceKey('other');
                      setItem({ ...item, name: '' });
                    }}
                  />
                </Box>
              </Step>
            )}

            <Step
              title={t('maintenanceStepHow')}
              hint={t(
                `maintenanceMeasureHint${measure.charAt(0).toUpperCase()}${measure.slice(1)}`,
              )}
            >
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField
                  label={t('sharedName')}
                  value={item.name || ''}
                  onChange={(e) => setItem({ ...item, name: e.target.value })}
                />
                <ToggleButtonGroup
                  exclusive
                  color="primary"
                  size="small"
                  value={measure === 'advanced' ? null : measure}
                  onChange={(_, value) => changeMeasure(value)}
                  aria-label={t('maintenanceMeasure')}
                  sx={{ flexWrap: 'wrap' }}
                >
                  <ToggleButton value="distance">{t('maintenanceMeasureDistance')}</ToggleButton>
                  <ToggleButton value="time">{t('maintenanceMeasureTime')}</ToggleButton>
                  <ToggleButton value="hours">{t('maintenanceMeasureHours')}</ToggleButton>
                </ToggleButtonGroup>
                {measure === 'advanced' && (
                  <FormControl size="small">
                    <InputLabel>{t('maintenanceAdvancedType')}</InputLabel>
                    <Select
                      label={t('maintenanceAdvancedType')}
                      value={item.type || ''}
                      onChange={(e) => setItem({ ...item, type: e.target.value })}
                    >
                      {advancedOptions.map(([key, value]) => (
                        <MenuItem key={key} value={key}>
                          {value.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                )}
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                  <TextField
                    type="number"
                    label={t('maintenanceEveryLabel')}
                    value={every}
                    onChange={(e) => setEvery(e.target.value)}
                    sx={{ flex: '1 1 auto', maxWidth: 240 }}
                    slotProps={{
                      htmlInput: { min: 0 },
                      input:
                        measure !== 'time' && unitAdornment()
                          ? {
                              endAdornment: (
                                <InputAdornment position="end">{unitAdornment()}</InputAdornment>
                              ),
                            }
                          : undefined,
                    }}
                  />
                  {measure === 'time' && (
                    <Select
                      value={timeUnit}
                      onChange={(e) => setTimeUnit(e.target.value)}
                      sx={{ minWidth: 120 }}
                    >
                      <MenuItem value="month">{t('maintenanceUnitMonths')}</MenuItem>
                      <MenuItem value="day">{t('maintenanceUnitDays')}</MenuItem>
                    </Select>
                  )}
                </Box>
                {measure !== 'advanced' && (
                  <Link
                    component="button"
                    type="button"
                    variant="body2"
                    onClick={() => changeMeasure('advanced')}
                    sx={{ alignSelf: 'flex-start' }}
                  >
                    {t('maintenanceAdvancedLink')}
                  </Link>
                )}
              </Box>
            </Step>

            {id ? (
              <Step title={t('maintenanceStepLast')} hint={t('maintenanceStepLastEditHint')}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1 }}>
                  {linked.length ? (
                    linked.map((deviceId) => (
                      <Chip
                        key={deviceId}
                        size="small"
                        label={devices[deviceId]?.name || `#${deviceId}`}
                      />
                    ))
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      {t('maintenanceNoVehicle')}
                    </Typography>
                  )}
                </Box>
                {vehicleRow('item', linked[0], t('maintenanceThisReminder'))}
              </Step>
            ) : (
              <Step title={t('maintenanceStepVehicles')} hint={t('maintenanceStepVehiclesHint')}>
                <Autocomplete
                  multiple
                  options={deviceOptions}
                  value={vehicles.map((deviceId) => devices[deviceId]).filter(Boolean)}
                  onChange={(_, value) => changeVehicles(value)}
                  getOptionLabel={(device) => device.name}
                  isOptionEqualToValue={(option, value) => option.id === value.id}
                  disabled={!item.type}
                  renderInput={(params) => (
                    <TextField {...params} label={t('maintenanceVehicles')} />
                  )}
                  sx={{ mb: vehicles.length ? 1 : 0 }}
                />
                {vehicles.map((deviceId) =>
                  vehicleRow(deviceId, deviceId, devices[deviceId]?.name),
                )}
              </Step>
            )}

            <div className={classes.buttons}>
              <Button color="primary" variant="outlined" onClick={() => navigate(-1)}>
                {t('sharedCancel')}
              </Button>
              <Button
                color="primary"
                variant="contained"
                onClick={handleSave}
                disabled={saving || !valid}
              >
                {id || vehicles.length < 2
                  ? t('sharedSave')
                  : fill(t('maintenanceSaveMany'), { count: vehicles.length })}
              </Button>
            </div>
          </>
        )}
      </Container>
    </PageLayout>
  );
};

const MaintenancePage = () => {
  const { id } = useParams();
  const devices = useSelector((state) => state.devices.items);
  const deviceIds = Object.keys(devices).sort().join();

  const [initial, setInitial] = useState(undefined);
  const [linked, setLinked] = useState([]);

  useAsyncTask(
    async ({ signal }) => {
      if (!id) {
        setInitial(null);
        return;
      }
      setInitial(undefined);
      const response = await fetchOrThrow(`api/maintenance/${id}`, { signal });
      setInitial(await response.json());
    },
    [id],
  );

  // The vehicles this maintenance is linked to, asked vehicle by vehicle.
  useAsyncTask(
    async ({ signal }) => {
      if (!id) {
        return;
      }
      const ids = await Promise.all(
        deviceIds
          .split(',')
          .filter(Boolean)
          .map(async (deviceId) => {
            const response = await fetchOrThrow(`api/maintenance?deviceId=${deviceId}`, { signal });
            const list = await response.json();
            return list.some((maintenance) => String(maintenance.id) === id)
              ? Number(deviceId)
              : null;
          }),
      );
      setLinked(ids.filter(Boolean));
    },
    [id, deviceIds],
  );

  if (initial === undefined) {
    return (
      <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'sharedMaintenance']}>
        <Container maxWidth="md" sx={{ mt: 2 }}>
          <Skeleton variant="rounded" height={240} />
        </Container>
      </PageLayout>
    );
  }
  return <MaintenanceForm key={id || 'new'} id={id} initial={initial} linked={linked} />;
};

export default MaintenancePage;
