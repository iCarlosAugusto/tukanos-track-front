import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Button,
  Checkbox,
  CircularProgress,
  Collapse,
  Container,
  FormControlLabel,
  InputAdornment,
  LinearProgress,
  Paper,
  Switch,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import SearchIcon from '@mui/icons-material/Search';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import KeyIcon from '@mui/icons-material/Key';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import VideocamIcon from '@mui/icons-material/Videocam';
import PhoneIcon from '@mui/icons-material/Phone';
import MemoryIcon from '@mui/icons-material/Memory';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import TuneIcon from '@mui/icons-material/Tune';
import CheckIcon from '@mui/icons-material/Check';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import EngineLockControl from '../common/components/EngineLockControl';
import HoldButton from '../common/components/HoldButton';
import { useAsyncTask, useCatch } from '../reactHelper';
import { useRestriction } from '../common/util/permissions';
import { prefixString } from '../common/util/stringUtils';
import { getStatusColor } from '../common/util/formatter';
import useCommandAttributes from '../common/attributes/useCommandAttributes';
import fetchOrThrow from '../common/util/fetchOrThrow';

// Groups follow what the operator wants to do, not how the protocol names things.
const GROUPS = [
  { key: 'engine', icon: KeyIcon, types: ['engineStop', 'engineResume'] },
  {
    key: 'location',
    icon: MyLocationIcon,
    types: ['positionSingle', 'positionPeriodic', 'positionStop'],
  },
  {
    key: 'alarm',
    icon: NotificationsActiveIcon,
    types: [
      'alarmArm',
      'alarmDisarm',
      'alarmDismiss',
      'alarmSos',
      'alarmGeofence',
      'alarmSpeed',
      'setSpeedLimit',
      'alarmBattery',
      'alarmRemove',
      'alarmVibration',
      'alarmFall',
      'alarmClock',
    ],
  },
  {
    key: 'media',
    icon: VideocamIcon,
    types: ['requestPhoto', 'videoStart', 'videoStop', 'voiceMonitoring', 'voiceMessage'],
  },
  {
    key: 'phone',
    icon: PhoneIcon,
    types: ['sendSms', 'sendUssd', 'message', 'sosNumber', 'setPhonebook', 'silenceTime'],
  },
  {
    key: 'device',
    icon: MemoryIcon,
    types: [
      'getDeviceStatus',
      'getVersion',
      'getModemStatus',
      'deviceIdentification',
      'outputControl',
      'setOdometer',
      'setTimezone',
      'setAgps',
      'setIndicator',
      'modePowerSaving',
      'modeDeepSleep',
      'configuration',
      'setConnection',
      'firmwareUpdate',
      'rebootDevice',
      'powerOff',
      'factoryReset',
      'custom',
    ],
  },
];

// Commands that are hard to undo need a held press, toned by how bad a mistake would be.
const RISK = {
  engineStop: 'error',
  engineResume: 'success',
  powerOff: 'error',
  factoryReset: 'error',
  setConnection: 'error',
  rebootDevice: 'warning',
  firmwareUpdate: 'warning',
  modeDeepSleep: 'warning',
};

const NOTES = {
  engineStop: 'commandNoteEngineStop',
  powerOff: 'commandNotePowerOff',
  factoryReset: 'commandNoteFactoryReset',
  setConnection: 'commandNoteSetConnection',
  rebootDevice: 'commandNoteRebootDevice',
  firmwareUpdate: 'commandNoteFirmwareUpdate',
  modeDeepSleep: 'commandNoteModeDeepSleep',
};

// Some protocols only offer a custom command, but their trackers answer well known text
// commands. These presets send that text, and stand in for a type the protocol lacks.
const PRESETS = {
  gt06: [
    { key: 'where', group: 'location', type: 'positionSingle', data: 'WHERE#' },
    { key: 'status', group: 'device', type: 'getDeviceStatus', data: 'STATUS#' },
    { key: 'version', group: 'device', type: 'getVersion', data: 'VERSION#' },
    { key: 'param', group: 'device', label: 'commandPresetParams', data: 'PARAM#' },
    { key: 'reset', group: 'device', type: 'rebootDevice', data: 'RESET#' },
  ],
};

const normalize = (value) => (value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const useStyles = makeStyles()((theme) => ({
  container: {
    paddingTop: theme.spacing(2),
    paddingBottom: theme.spacing(6),
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
  },
  summary: {
    position: 'relative',
    overflow: 'hidden',
    padding: theme.spacing(2, 2, 2.25),
  },
  summaryProgress: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
  },
  facts: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: theme.spacing(2),
    rowGap: theme.spacing(0.5),
    marginTop: theme.spacing(0.75),
  },
  status: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: theme.spacing(0.75),
    fontWeight: 500,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
    backgroundColor: 'currentColor',
  },
  protocol: {
    padding: theme.spacing(0.125, 0.75),
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.action.selected,
    color: theme.palette.text.primary,
    fontWeight: 500,
  },
  detection: {
    marginTop: theme.spacing(1.5),
  },
  reply: {
    marginTop: theme.spacing(1.5),
    padding: theme.spacing(1, 1.5),
    borderLeft: `3px solid ${theme.palette.success.main}`,
    backgroundColor: theme.palette.action.hover,
    borderRadius: theme.shape.borderRadius,
  },
  replyText: {
    marginTop: 2,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
  },
  tools: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing(0.5, 2),
  },
  search: {
    flex: '1 1 220px',
  },
  groupHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    padding: theme.spacing(1.25, 2),
    color: theme.palette.text.secondary,
  },
  groupTitle: {
    fontWeight: 600,
    color: theme.palette.text.primary,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    minHeight: 56,
    padding: theme.spacing(1, 1.5, 1, 2),
    borderTop: `1px solid ${theme.palette.divider}`,
  },
  rowExpandable: {
    cursor: 'pointer',
    '&:hover': {
      backgroundColor: theme.palette.action.hover,
    },
    '&:focus-visible': {
      outline: `2px solid ${theme.palette.primary.main}`,
      outlineOffset: -2,
    },
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowLine: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    lineHeight: 1.35,
    marginTop: 2,
  },
  chevron: {
    color: theme.palette.text.secondary,
    transition: 'transform 150ms ease-out',
    '@media (prefers-reduced-motion: reduce)': {
      transition: 'none',
    },
  },
  chevronOpen: {
    transform: 'rotate(180deg)',
  },
  sendButton: {
    flexShrink: 0,
    minWidth: 96,
  },
  holdButton: {
    flexShrink: 0,
    height: 36,
    padding: theme.spacing(0, 1.5),
    borderRadius: theme.shape.borderRadius,
    fontSize: theme.typography.caption.fontSize,
    whiteSpace: 'nowrap',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1.5),
    padding: theme.spacing(0.5, 2, 2),
  },
  formActions: {
    display: 'flex',
    justifyContent: 'flex-end',
  },
  empty: {
    padding: theme.spacing(3, 2),
    textAlign: 'center',
  },
}));

const defaultValues = (fields) => {
  const values = {};
  fields.forEach(({ key, type }) => {
    values[key] = type === 'boolean' ? false : '';
  });
  return values;
};

const CommandRow = ({
  label,
  note,
  risk,
  fields,
  busy,
  disabled,
  result,
  expanded,
  onToggle,
  onSend,
}) => {
  const { classes, cx } = useStyles();
  const theme = useTheme();
  const t = useTranslation();

  const [values, setValues] = useState(() => defaultValues(fields));
  const [hint, setHint] = useState(false);

  const hasFields = fields.length > 0;
  const valid = fields.every(({ key, type }) => type === 'boolean' || values[key] !== '');

  const time = (value) =>
    value.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  const send = () => {
    setHint(false);
    const attributes = {};
    fields.forEach(({ key, type }) => {
      attributes[key] = type === 'number' ? Number(values[key]) : values[key];
    });
    onSend(attributes);
  };

  const action = risk ? (
    <HoldButton
      className={classes.holdButton}
      tone={theme.palette[risk]}
      disabled={disabled || (hasFields && !valid)}
      busy={busy}
      label={t('commandPanelHold')}
      onConfirm={send}
      onShortPress={() => setHint(true)}
    />
  ) : (
    <Button
      className={classes.sendButton}
      variant={hasFields ? 'contained' : 'outlined'}
      size="small"
      disabled={disabled || busy || (hasFields && !valid)}
      onClick={send}
      startIcon={busy ? <CircularProgress size={14} color="inherit" /> : null}
    >
      {t('commandPanelSend')}
    </Button>
  );

  let line = null;
  if (hint) {
    line = (
      <Typography variant="caption" className={classes.rowLine} color="text.primary">
        {t('commandPanelHoldHint')}
      </Typography>
    );
  } else if (result) {
    line = (
      <Typography
        variant="caption"
        className={classes.rowLine}
        color={result.queued ? 'warning.main' : 'success.main'}
      >
        {result.queued ? (
          <ScheduleIcon sx={{ fontSize: 14 }} />
        ) : (
          <CheckIcon sx={{ fontSize: 14 }} />
        )}
        {t(result.queued ? 'commandPanelQueuedAt' : 'commandPanelSentAt').replace(
          '{time}',
          time(result.time),
        )}
      </Typography>
    );
  } else if (note) {
    line = (
      <Typography variant="caption" className={classes.rowLine} color="text.secondary">
        {note}
      </Typography>
    );
  }

  const text = (
    <div className={classes.rowText}>
      <Typography variant="body2" sx={{ fontWeight: 500 }}>
        {label}
      </Typography>
      <div role="status">{line}</div>
    </div>
  );

  if (!hasFields) {
    return (
      <div className={classes.row}>
        {text}
        {action}
      </div>
    );
  }

  return (
    <>
      <div
        className={cx(classes.row, classes.rowExpandable)}
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
      >
        {text}
        <ExpandMoreIcon className={cx(classes.chevron, expanded && classes.chevronOpen)} />
      </div>
      <Collapse in={expanded} unmountOnExit>
        <div className={classes.form}>
          {fields.map(({ key, name, type }) =>
            type === 'boolean' ? (
              <FormControlLabel
                key={key}
                control={
                  <Checkbox
                    checked={values[key]}
                    onChange={(e) => setValues({ ...values, [key]: e.target.checked })}
                  />
                }
                label={name}
              />
            ) : (
              <TextField
                key={key}
                label={name}
                type={type === 'number' ? 'number' : 'text'}
                value={values[key]}
                onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                autoFocus={key === fields[0].key}
              />
            ),
          )}
          <div className={classes.formActions}>{action}</div>
        </div>
      </Collapse>
    </>
  );
};

const CommandDevicePage = () => {
  const { classes } = useStyles();
  const theme = useTheme();
  const t = useTranslation();

  const { id } = useParams();
  const deviceId = parseInt(id, 10);

  const device = useSelector((state) => state.devices.items[deviceId]);
  const position = useSelector((state) => state.session.positions[deviceId]);
  const textEnabled = useSelector((state) => state.session.server.textEnabled);
  const limitCommands = useRestriction('limitCommands');
  const commandAttributes = useCommandAttributes(t);

  const [viaSms, setViaSms] = useState(false);
  const [noQueue, setNoQueue] = useState(false);
  const [query, setQuery] = useState('');
  const [catalog, setCatalog] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [sending, setSending] = useState(null);
  const [results, setResults] = useState({});
  const [lastSent, setLastSent] = useState(null);

  useAsyncTask(
    async ({ signal }) => {
      setCatalog(null);
      const savedResponse = await fetchOrThrow(`api/commands/send?deviceId=${deviceId}`, {
        signal,
      });
      const saved = await savedResponse.json();
      let types = [];
      if (!limitCommands) {
        const params = new URLSearchParams({ deviceId, textChannel: viaSms });
        const typesResponse = await fetchOrThrow(`api/commands/types?${params}`, { signal });
        types = (await typesResponse.json()).map((it) => it.type);
      }
      setCatalog({ saved, types });
    },
    [deviceId, viaSms, limitCommands],
  );

  const handleSend = useCatch(async (key, command) => {
    setSending(key);
    try {
      const body = { ...command, deviceId };
      if (!body.id) {
        body.textChannel = viaSms;
        if (noQueue && !viaSms) {
          body.attributes = { ...body.attributes, noQueue: true };
        }
      }
      const response = await fetchOrThrow('api/commands/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const time = new Date();
      setResults((current) => ({
        ...current,
        [key]: { queued: response.status === 202, time },
      }));
      setLastSent(time);
    } finally {
      setSending(null);
    }
  });

  const types = catalog?.types || [];
  const saved = catalog?.saved || [];
  const presets =
    types.includes('custom') && !viaSms
      ? (PRESETS[position?.protocol] || []).filter((preset) => !types.includes(preset.type))
      : [];
  const detected = types.filter((type) => type !== 'custom');
  // A reply counts only when it arrived after the last command sent from this screen.
  const reply =
    lastSent && position?.attributes?.result && new Date(position.serverTime) > lastSent
      ? position.attributes.result
      : null;
  // Without a position the server cannot tell the protocol and offers only a custom command.
  const waiting = catalog && !limitCommands && detected.length === 0 && !position;

  // The engine panel is the same control as on the map, so it only fits the data channel.
  const enginePanel = !viaSms && types.some((type) => RISK[type] && type.startsWith('engine'));

  const buildSections = () => {
    if (!catalog) return [];
    const match = (label) => !query || normalize(label).includes(normalize(query));
    const known = new Set(GROUPS.flatMap((group) => group.types));

    const typeRow = (type) => ({
      key: `type-${type}`,
      label: t(prefixString('command', type)),
      note: NOTES[type] ? t(NOTES[type]) : null,
      risk: RISK[type],
      fields: commandAttributes[type] || [],
      command: { type },
    });

    const presetRow = (preset) => ({
      key: `preset-${preset.key}`,
      label: t(preset.label || prefixString('command', preset.type)),
      note: [
        NOTES[preset.type] ? t(NOTES[preset.type]) : null,
        t('commandPresetText').replace('{data}', preset.data),
      ]
        .filter(Boolean)
        .join(' '),
      risk: RISK[preset.type],
      fields: [],
      command: { type: 'custom', attributes: { data: preset.data } },
    });

    const result = GROUPS.map((group) => ({
      key: group.key,
      icon: group.icon,
      title: t(prefixString('commandGroup', group.key)),
      rows:
        enginePanel && group.key === 'engine'
          ? []
          : [
              ...presets.filter((preset) => preset.group === group.key).map(presetRow),
              ...group.types.filter((type) => types.includes(type)).map(typeRow),
            ],
    }));

    const other = types.filter((type) => !known.has(type));
    result.push({
      key: 'other',
      icon: TuneIcon,
      title: t('commandGroupOther'),
      rows: other.map(typeRow),
    });

    result.push({
      key: 'saved',
      icon: BookmarkIcon,
      title: t('sharedSavedCommands'),
      rows: saved.map((command) => ({
        key: `saved-${command.id}`,
        label: command.description,
        note: NOTES[command.type] ? t(NOTES[command.type]) : null,
        risk: RISK[command.type],
        fields: [],
        command: { id: command.id },
      })),
    });

    return result
      .map((section) => ({
        ...section,
        rows: match(section.title) ? section.rows : section.rows.filter((row) => match(row.label)),
      }))
      .filter((section) => section.rows.length > 0);
  };
  const sections = buildSections();

  const engineTitle = t('commandGroupEngine');
  const showEngine =
    enginePanel &&
    (!query ||
      [engineTitle, t('engineLockBlock'), t('engineLockUnblock')].some((label) =>
        normalize(label).includes(normalize(query)),
      ));

  const total = detected.length + presets.length + saved.length;
  const statusColor = theme.palette[getStatusColor(device?.status)]?.main;

  let detection;
  if (!catalog) {
    detection = t('commandPanelDetecting');
  } else if (limitCommands) {
    detection = t('commandPanelLimited');
  } else if (waiting) {
    detection = t('commandPanelWaiting');
  } else {
    detection =
      detected.length + presets.length === 1
        ? t('commandPanelDetectedOne')
        : t('commandPanelDetectedMany').replace('{count}', detected.length + presets.length);
  }

  return (
    <PageLayout
      header={false}
      menu={<SettingsMenu />}
      breadcrumbs={['settingsTitle', 'deviceCommand']}
    >
      <Container maxWidth="sm" className={classes.container}>
        <Paper variant="outlined" className={classes.summary}>
          <Typography variant="h6" component="h1" sx={{ lineHeight: 1.3 }}>
            {device ? t('commandPanelTitle').replace('{name}', device.name) : t('deviceCommand')}
          </Typography>
          <div className={classes.facts}>
            {device && (
              <Typography variant="body2" className={classes.status} sx={{ color: statusColor }}>
                <span className={classes.statusDot} aria-hidden />
                {t(prefixString('deviceStatus', device.status || 'unknown'))}
              </Typography>
            )}
            {position?.protocol && (
              <Typography variant="caption" className={classes.protocol}>
                {t('commandPanelProtocol').replace('{protocol}', position.protocol)}
              </Typography>
            )}
            {device?.lastUpdate && (
              <Typography variant="body2" color="text.secondary">
                {t('commandPanelLastSeen').replace('{time}', dayjs(device.lastUpdate).fromNow())}
              </Typography>
            )}
          </div>
          <Typography
            variant="body2"
            className={classes.detection}
            color={waiting ? 'text.primary' : 'text.secondary'}
            role="status"
          >
            {detection}
          </Typography>
          {reply && (
            <div className={classes.reply} role="status">
              <Typography variant="caption" color="text.secondary">
                {t('commandPanelReply').replace(
                  '{time}',
                  dayjs(position.serverTime).format('HH:mm'),
                )}
              </Typography>
              <Typography variant="body2" className={classes.replyText}>
                {reply}
              </Typography>
            </div>
          )}
          {!catalog && <LinearProgress className={classes.summaryProgress} />}
        </Paper>

        {catalog && (total > 6 || !limitCommands) && (
          <div className={classes.tools}>
            {total > 6 && (
              <TextField
                className={classes.search}
                placeholder={t('commandPanelSearch')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                slotProps={{
                  htmlInput: { 'aria-label': t('commandPanelSearch') },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            )}
            {textEnabled && !limitCommands && (
              <FormControlLabel
                control={<Switch checked={viaSms} onChange={(e) => setViaSms(e.target.checked)} />}
                label={<Typography variant="body2">{t('commandPanelViaSms')}</Typography>}
              />
            )}
            {!viaSms && !limitCommands && (
              <FormControlLabel
                control={
                  <Switch checked={noQueue} onChange={(e) => setNoQueue(e.target.checked)} />
                }
                label={<Typography variant="body2">{t('commandPanelNoQueue')}</Typography>}
              />
            )}
          </div>
        )}

        {showEngine && (
          <Paper variant="outlined" component="section" aria-label={engineTitle}>
            <div className={classes.groupHeader}>
              <KeyIcon fontSize="small" />
              <Typography variant="subtitle2" component="h2" className={classes.groupTitle}>
                {engineTitle}
              </Typography>
            </div>
            <EngineLockControl deviceId={deviceId} position={position} />
          </Paper>
        )}

        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Paper
              key={section.key}
              variant="outlined"
              component="section"
              aria-label={section.title}
            >
              <div className={classes.groupHeader}>
                <Icon fontSize="small" />
                <Typography variant="subtitle2" component="h2" className={classes.groupTitle}>
                  {section.title}
                </Typography>
              </div>
              {section.rows.map((row) => (
                <CommandRow
                  key={row.key}
                  label={row.label}
                  note={row.note}
                  risk={row.risk}
                  fields={row.fields}
                  busy={sending === row.key}
                  disabled={Boolean(sending) && sending !== row.key}
                  result={results[row.key]}
                  expanded={expanded === row.key}
                  onToggle={() => setExpanded(expanded === row.key ? null : row.key)}
                  onSend={(attributes) =>
                    handleSend(
                      row.key,
                      row.command.id || row.command.attributes
                        ? row.command
                        : { ...row.command, attributes },
                    )
                  }
                />
              ))}
            </Paper>
          );
        })}

        {catalog && sections.length === 0 && !showEngine && (
          <Paper variant="outlined" className={classes.empty}>
            <Typography variant="body2" color="text.secondary">
              {query ? t('commandPanelSearchEmpty') : t('commandPanelNone')}
            </Typography>
          </Paper>
        )}
      </Container>
    </PageLayout>
  );
};

export default CommandDevicePage;
