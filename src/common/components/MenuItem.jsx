import { makeStyles } from 'tss-react/mui';
import { ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import { Link } from 'react-router-dom';

const useStyles = makeStyles()(() => ({
  menuItemText: {
    whiteSpace: 'nowrap',
  },
}));

// external: a page outside the app (terms, privacy). It opens in a new tab, which the store app
// sends to the system browser, instead of leaving the app inside the WebView.
const MenuItem = ({ title, link, icon, selected, external }) => {
  const { classes } = useStyles();
  const linkProps = external
    ? { component: 'a', href: link, target: '_blank', rel: 'noopener' }
    : { component: Link, to: link };
  return (
    <ListItemButton key={link} {...linkProps} selected={selected}>
      <ListItemIcon>{icon}</ListItemIcon>
      <ListItemText primary={title} className={classes.menuItemText} />
    </ListItemButton>
  );
};

export default MenuItem;
