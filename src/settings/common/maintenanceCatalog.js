import dayjs from 'dayjs';
import OilBarrelIcon from '@mui/icons-material/OilBarrel';
import DiscFullIcon from '@mui/icons-material/DiscFull';
import AirIcon from '@mui/icons-material/Air';
import TireRepairIcon from '@mui/icons-material/TireRepair';
import StraightenIcon from '@mui/icons-material/Straighten';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import WaterDropIcon from '@mui/icons-material/WaterDrop';
import CarRepairIcon from '@mui/icons-material/CarRepair';
import DescriptionIcon from '@mui/icons-material/Description';
import BuildIcon from '@mui/icons-material/Build';
import { attributeFromRaw, attributeToRaw } from '../../common/util/attributeUnits';

// Tukanos: a maintenance is a reminder that fires when a value of the vehicle crosses
// start + n × period. The screens ask the questions people know the answer to: what the service
// is, how often it repeats and when it was last done. The start is stored as the next due point
// (last done + period), so "done" moves it to the current value + period.

export const DAY = 86400000;
export const MONTH = 30 * DAY;

// The three measures a person thinks in. Any other position attribute is "advanced".
export const measures = {
  distance: { type: 'totalDistance', dataType: 'distance' },
  time: { type: 'serverTime' },
  hours: { type: 'hours', dataType: 'hours' },
};

export const measureOf = (type) => {
  if (!type) {
    return null;
  }
  if (type.endsWith('Time')) {
    return 'time';
  }
  if (type === 'totalDistance' || type === 'odometer') {
    return 'distance';
  }
  if (type === 'hours') {
    return 'hours';
  }
  return 'advanced';
};

// Common intervals for a passenger car, a starting point the person can change.
export const services = [
  { key: 'oil', icon: OilBarrelIcon, measure: 'distance', every: 10000 },
  { key: 'brakePads', icon: DiscFullIcon, measure: 'distance', every: 30000 },
  { key: 'airFilter', icon: AirIcon, measure: 'distance', every: 15000 },
  { key: 'tireRotation', icon: TireRepairIcon, measure: 'distance', every: 10000 },
  { key: 'alignment', icon: StraightenIcon, measure: 'distance', every: 10000 },
  { key: 'timingBelt', icon: AutorenewIcon, measure: 'distance', every: 50000 },
  { key: 'brakeFluid', icon: WaterDropIcon, measure: 'time', every: 24 },
  { key: 'inspection', icon: CarRepairIcon, measure: 'time', every: 12 },
  { key: 'licensing', icon: DescriptionIcon, measure: 'time', every: 12 },
];

export const serviceName = (service, t) =>
  t(`maintenanceService${service.key.charAt(0).toUpperCase()}${service.key.slice(1)}`);

// The icon of a saved maintenance, found by its name.
export const serviceIcon = (name, t) =>
  services.find((service) => serviceName(service, t) === name)?.icon || BuildIcon;

// The value of a vehicle that a maintenance follows, raw as the server stores it.
export const currentValue = (type, position) => {
  if (measureOf(type) === 'time') {
    return Date.now();
  }
  const value = position?.attributes?.[type];
  return typeof value === 'number' ? value : null;
};

// Raw value to what the person reads and types, and back. Time is a date (YYYY-MM-DD) for points
// and days or months for periods.
export const toDisplay = (raw, dataType, units) => {
  if (raw == null) {
    return null;
  }
  const value = attributeFromRaw(raw, dataType, units);
  return dataType === 'distance' || dataType === 'hours' ? Math.round(value) : value;
};

export const fromDisplay = (value, dataType, units) =>
  attributeToRaw(Number(value), dataType, units);

export const periodUnitOf = (period) => (period && period % MONTH === 0 ? 'month' : 'day');

export const timeUnits = { day: DAY, month: MONTH };

// A point moved by one period, forward (1) or back (-1). A period in whole months is counted on
// the calendar, so that 12 months after 20/12 is 20/12 again and not 15/12.
export const shiftPoint = (type, value, period, direction = 1) => {
  if (measureOf(type) === 'time' && periodUnitOf(period) === 'month') {
    return dayjs(value)
      .add(direction * (period / MONTH), 'month')
      .valueOf();
  }
  return value + direction * period;
};

export const formatNumber = (value) =>
  value == null ? '' : Math.round(value).toLocaleString(undefined);

// Where a vehicle stands in the cycle of a maintenance. Records made in the original screen with
// a start of zero repeat at each multiple of the period, and are never shown as overdue.
export const maintenanceStatus = (maintenance, position) => {
  const { type, start, period } = maintenance;
  const current = currentValue(type, position);
  if (current == null || !period) {
    return { state: 'unknown', current, next: start || null };
  }
  let next = start;
  if (!start) {
    next = (Math.floor(current / period) + 1) * period;
  }
  const remaining = next - current;
  let state = 'ok';
  if (remaining <= 0) {
    state = 'overdue';
  } else if (remaining <= period * 0.1) {
    state = 'soon';
  }
  const progress = Math.min(1, Math.max(0, 1 - remaining / period));
  return { state, current, next, remaining, progress };
};

export const stateOrder = { overdue: 0, soon: 1, ok: 2, unknown: 3, unlinked: 4 };

export const stateColor = { overdue: 'error', soon: 'warning', ok: 'success' };
