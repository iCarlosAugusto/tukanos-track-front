import { useNavigate } from 'react-router-dom';
import { Button, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import { useTranslation } from '../common/components/LocalizationProvider';

const useStyles = makeStyles()((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
    padding: theme.spacing(3, 2.5),
    overflowY: 'auto',
  },
  steps: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1.5),
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  step: {
    display: 'flex',
    gap: theme.spacing(1.5),
    alignItems: 'flex-start',
  },
  number: {
    flex: 'none',
    width: 28,
    height: 28,
    borderRadius: '50%',
    border: `1px solid ${theme.palette.divider}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 12,
  },
  first: {
    backgroundColor: theme.palette.primary.main,
    borderColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
  },
}));

// Tukanos: shown on the map instead of an empty list while the account has no vehicle.
const FirstDeviceCard = () => {
  const { classes, cx } = useStyles();
  const navigate = useNavigate();
  const t = useTranslation();

  return (
    <div className={classes.root}>
      <div>
        <Typography variant="h6">{t('mapFirstTitle')}</Typography>
        <Typography variant="body2" color="textSecondary">
          {t('mapFirstText')}
        </Typography>
      </div>
      <ol className={classes.steps}>
        {['mapFirstStep1', 'mapFirstStep2', 'mapFirstStep3'].map((key, index) => (
          <li key={key} className={classes.step}>
            <span className={cx(classes.number, index === 0 && classes.first)}>{index + 1}</span>
            <Typography variant="body2">{t(key)}</Typography>
          </li>
        ))}
      </ol>
      <Button variant="contained" onClick={() => navigate('/settings/device')}>
        {t('mapFirstAction')}
      </Button>
    </div>
  );
};

export default FirstDeviceCard;
