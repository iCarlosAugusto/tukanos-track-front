import { useEmployee } from '../util/employee';
import { useState } from 'react';
import {
  AppBar,
  Breadcrumbs,
  Divider,
  Drawer,
  IconButton,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import MenuIcon from '@mui/icons-material/Menu';
import { Link as RouterLink, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from './LocalizationProvider';
import BrandMark from './BrandMark';
import { PageActionsContext } from './PageActions';

const useStyles = makeStyles()((theme, { miniVariant }) => ({
  root: {
    height: '100%',
    display: 'flex',
    [theme.breakpoints.down('md')]: {
      flexDirection: 'column',
    },
  },
  desktopDrawer: {
    position: 'relative',
    width: miniVariant ? theme.spacing(9) : theme.dimensions.navWidthDesktop,
    overflowX: 'hidden',
    transition: theme.transitions.create('width', {
      easing: theme.transitions.easing.sharp,
      duration: theme.transitions.duration.enteringScreen,
    }),
    ...(miniVariant && {
      '& .MuiListItemButton-root': {
        minHeight: 48,
      },
      '& .MuiListItemText-root': {
        display: 'none',
      },
    }),
    '@media print': {
      display: 'none',
    },
  },
  mobileDrawer: {
    width: theme.dimensions.drawerWidthTablet,
    '@media print': {
      display: 'none',
    },
  },
  mobileToolbar: {
    zIndex: 1,
    '@media print': {
      display: 'none',
    },
  },
  content: {
    flexGrow: 1,
    minHeight: 0,
    alignItems: 'stretch',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    minHeight: 44,
    textDecoration: 'none',
  },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: theme.spacing(2),
    padding: theme.spacing(3, 2, 1),
  },
  eyebrow: {
    fontFamily: theme.typography.fontFamilyMono,
    fontSize: 12,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: theme.palette.primary.main,
  },
  title: {
    textTransform: 'uppercase',
    lineHeight: 1,
    marginTop: theme.spacing(0.75),
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing(1.25),
    '&:empty': {
      display: 'none',
    },
  },
}));

// Tukanos: header of the screen kit. The parent sections go above the title, in mono.
const PageHeader = ({ breadcrumbs, setActionsNode }) => {
  const { classes } = useStyles({});
  const t = useTranslation();
  const parents = breadcrumbs.slice(0, -1);
  return (
    <div className={classes.header}>
      <div>
        {parents.length > 0 && (
          <Typography className={classes.eyebrow}>
            {`— ${parents.map((it) => t(it)).join(' · ')}`}
          </Typography>
        )}
        <Typography variant="h3" component="h1" className={classes.title}>
          {t(breadcrumbs[breadcrumbs.length - 1])}
        </Typography>
      </div>
      <div className={classes.actions} ref={setActionsNode} />
    </div>
  );
};

const PageTitle = ({ breadcrumbs }) => {
  const theme = useTheme();
  const t = useTranslation();

  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  if (desktop) {
    return (
      <Typography variant="h6" noWrap>
        {t(breadcrumbs[0])}
      </Typography>
    );
  }
  return (
    <Breadcrumbs>
      {breadcrumbs.slice(0, -1).map((breadcrumb) => (
        <Typography variant="h6" color="inherit" key={breadcrumb}>
          {t(breadcrumb)}
        </Typography>
      ))}
      <Typography variant="h6" color="textPrimary">
        {t(breadcrumbs[breadcrumbs.length - 1])}
      </Typography>
    </Breadcrumbs>
  );
};

const PageLayout = ({ menu, breadcrumbs, alwaysShow = false, children, header = true }) => {
  const [miniVariant, setMiniVariant] = useState(false);
  const { classes } = useStyles({ miniVariant });
  const theme = useTheme();
  const { key: locationKey } = useLocation();

  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  const [searchParams] = useSearchParams();

  const [openDrawer, setOpenDrawer] = useState(!desktop && searchParams.has('menu'));
  const [actionsNode, setActionsNode] = useState(null);

  const employee = useEmployee();

  // Closes the mobile menu after any navigation, the current page's item included, but not on the
  // first render: an effect here also ran on mount, closing the menu that ?menu=true had just
  // opened, and the drawer then stayed mounted as an invisible layer that took every touch.
  const [drawerLocationKey, setDrawerLocationKey] = useState(locationKey);
  if (drawerLocationKey !== locationKey) {
    setDrawerLocationKey(locationKey);
    setOpenDrawer(false);
  }

  if (employee && !alwaysShow) {
    return <div style={{ height: '100%', overflow: 'auto' }}>{children}</div>;
  }
  const toggleDrawer = () => setMiniVariant(!miniVariant);

  return (
    <div className={classes.root}>
      {desktop ? (
        <Drawer
          variant="permanent"
          className={classes.desktopDrawer}
          slotProps={{ paper: { className: classes.desktopDrawer } }}
        >
          <Toolbar>
            {!miniVariant && (
              <RouterLink to="/" className={classes.brand}>
                <BrandMark />
              </RouterLink>
            )}
            <IconButton
              color="inherit"
              edge="start"
              sx={{ ml: miniVariant ? -2 : 'auto' }}
              onClick={toggleDrawer}
            >
              {miniVariant !== (theme.direction === 'rtl') ? (
                <ChevronRightIcon />
              ) : (
                <ChevronLeftIcon />
              )}
            </IconButton>
          </Toolbar>
          <Divider />
          {menu}
        </Drawer>
      ) : (
        <Drawer
          variant="temporary"
          open={openDrawer}
          onClose={() => setOpenDrawer(false)}
          slotProps={{ paper: { className: classes.mobileDrawer } }}
        >
          {menu}
        </Drawer>
      )}
      {!desktop && (
        <AppBar className={classes.mobileToolbar} position="static" color="inherit">
          <Toolbar>
            <IconButton
              color="inherit"
              edge="start"
              sx={{ mr: 2 }}
              onClick={() => setOpenDrawer(true)}
            >
              <MenuIcon />
            </IconButton>
            <PageTitle breadcrumbs={breadcrumbs} />
          </Toolbar>
        </AppBar>
      )}
      <div className={classes.content}>
        {desktop && header && (
          <PageHeader breadcrumbs={breadcrumbs} setActionsNode={setActionsNode} />
        )}
        <PageActionsContext value={desktop && header ? actionsNode : null}>
          {children}
        </PageActionsContext>
      </div>
    </div>
  );
};

export default PageLayout;
