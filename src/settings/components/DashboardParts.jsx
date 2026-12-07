import { Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Link,
  List,
  ListItem,
  ListItemButton,
  Table,
  Typography,
  useMediaQuery,
} from '@mui/material';

// Phones get lists instead of wide tables, and denser tiles and charts.
export const useMobile = () => useMediaQuery((theme) => theme.breakpoints.down('sm'));

// A titled block of a dashboard. The description says in one line what the block holds, and the
// action, such as a filter, sits at the end of the title row.
export const Section = ({ title, description, action, id, children }) => (
  <Box id={id} sx={{ mt: 4, scrollMarginTop: 16 }}>
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-end',
        flexWrap: 'wrap',
        gap: 1,
        px: 2,
        mb: 1,
      }}
    >
      <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
        {description && (
          <Typography variant="body2" color="textSecondary">
            {description}
          </Typography>
        )}
      </Box>
      {action}
    </Box>
    {children}
  </Box>
);

export const rentalPath = (rentalId) => `/settings/rental/${rentalId}`;

export const RentalLink = ({ rentalId }) => (
  <Link component={RouterLink} to={rentalPath(rentalId)}>
    {`#${rentalId}`}
  </Link>
);

// A table of numbers with tighter cells on phones, that scrolls sideways on its own if it still
// does not fit, instead of making the whole page scroll. The last table of a page with an add
// button keeps room below it, so that the button does not cover the last row.
export const DataTable = ({ children, last = false }) => (
  <Box sx={{ overflowX: 'auto', mb: last ? 10 : 0 }}>
    <Table
      size="small"
      sx={{
        '& .MuiTableCell-root': {
          px: { xs: 1, sm: 2 },
          whiteSpace: { xs: 'nowrap', sm: 'normal' },
        },
        '& .MuiTableCell-root:first-of-type': { pl: 2 },
        '& .MuiTableCell-root:last-of-type': { pr: 2 },
      }}
    >
      {children}
    </Table>
  </Box>
);

export const MobileList = ({ children, empty, last = false }) => (
  <List disablePadding sx={{ mb: last ? 10 : 0, borderTop: 1, borderColor: 'divider' }}>
    {children}
    {empty && (
      <Typography variant="body2" sx={{ px: 2, py: 1.5 }}>
        {empty}
      </Typography>
    )}
  </List>
);

// One record of a list on phones: what it is on the left, the amount on the right. With a
// destination the whole row opens it.
export const MobileRow = ({ to, primary, secondary, value, valueSecondary }) => {
  const Row = to ? ListItemButton : ListItem;
  const link = to ? { component: RouterLink, to } : {};
  return (
    <Row {...link} divider sx={{ px: 2, py: 1, gap: 2, alignItems: 'flex-start' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            columnGap: 1,
            rowGap: 0.5,
          }}
        >
          {primary}
        </Box>
        <Typography variant="body2" color="textSecondary" sx={{ mt: 0.25 }}>
          {secondary}
        </Typography>
      </Box>
      {(value !== undefined || valueSecondary) && (
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {value}
          </Typography>
          {valueSecondary && (
            <Typography variant="caption" color="textSecondary">
              {valueSecondary}
            </Typography>
          )}
        </Box>
      )}
    </Row>
  );
};
