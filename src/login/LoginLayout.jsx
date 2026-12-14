import { useMediaQuery, Paper, Typography, Box } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import { useTheme } from '@mui/material/styles';
import { useSelector } from 'react-redux';
import LogoImage from './LogoImage';
import BrandMark from '../common/components/BrandMark';
import { useTranslation } from '../common/components/LocalizationProvider';

// Tukanos: access template of the screen kit, brand panel beside the form card.
const useStyles = makeStyles()((theme) => ({
  root: {
    display: 'flex',
    minHeight: '100%',
    backgroundColor: theme.palette.background.default,
  },
  sidebar: {
    flex: '1 1 420px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: theme.spacing(5),
    padding: theme.spacing(6),
    borderRight: `1px solid ${theme.palette.divider}`,
  },
  eyebrow: {
    fontFamily: theme.typography.fontFamilyMono,
    fontSize: 12,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: theme.palette.primary.main,
  },
  tagline: {
    textTransform: 'uppercase',
    lineHeight: 1,
    marginTop: theme.spacing(1.25),
    maxWidth: 520,
  },
  footer: {
    fontFamily: theme.typography.fontFamilyMono,
    fontSize: 12,
    color: theme.palette.text.secondary,
  },
  main: {
    flex: '1 1 420px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing(6, 3),
    [theme.breakpoints.down('sm')]: {
      padding: theme.spacing(3, 2),
    },
  },
  paper: {
    width: '100%',
    maxWidth: theme.spacing(56),
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 16,
  },
  form: {
    padding: theme.spacing(4),
    [theme.breakpoints.down('sm')]: {
      padding: theme.spacing(3),
    },
  },
}));

const LoginLayout = ({ children }) => {
  const { classes } = useStyles();
  const theme = useTheme();
  const t = useTranslation();
  const wide = !useMediaQuery(theme.breakpoints.down('lg'));
  const customLogo = useSelector((state) => state.session.server?.attributes?.logo);

  return (
    <main className={classes.root}>
      {wide && (
        <section className={classes.sidebar}>
          {customLogo ? <LogoImage color={theme.palette.text.primary} /> : <BrandMark size={30} />}
          <Box>
            <Typography className={classes.eyebrow}>{`— ${t('loginEyebrow')}`}</Typography>
            <Typography variant="h2" component="p" className={classes.tagline}>
              {t('loginTagline')}
            </Typography>
          </Box>
          <Typography className={classes.footer}>{window.location.host}</Typography>
        </section>
      )}
      <div className={classes.main}>
        <Paper className={classes.paper} elevation={0}>
          <form className={classes.form}>{children}</form>
        </Paper>
      </div>
    </main>
  );
};

export default LoginLayout;
