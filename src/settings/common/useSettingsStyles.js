import { makeStyles } from 'tss-react/mui';

export default makeStyles()((theme) => ({
  table: {
    marginBottom: theme.spacing(10),
  },
  columnAction: {
    width: '1%',
    paddingRight: theme.spacing(1),
  },
  // Tukanos: edit template of the screen kit. On desktop the form is wider and its fields go
  // two per row; anything that is not a text field or select takes the whole row.
  container: {
    marginTop: theme.spacing(1),
    [theme.breakpoints.up('md')]: {
      '&&': {
        maxWidth: 960,
        marginLeft: 0,
        paddingLeft: theme.spacing(2),
      },
      '& .MuiAccordionDetails-root': {
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: theme.spacing(2, 2.5),
        '& > :not(.MuiTextField-root):not(.MuiFormControl-root):not(.MuiAutocomplete-root)': {
          gridColumn: '1 / -1',
        },
      },
    },
  },
  buttons: {
    position: 'sticky',
    bottom: theme.spacing(1),
    zIndex: 2,
    marginTop: theme.spacing(2),
    marginBottom: theme.spacing(2),
    display: 'flex',
    justifyContent: 'flex-end',
    gap: theme.spacing(1.25),
    padding: theme.spacing(1.5, 2),
    backgroundColor: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 14,
    [theme.breakpoints.down('sm')]: {
      '& > *': {
        flex: 1,
      },
    },
  },
  details: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
    paddingBottom: theme.spacing(3),
  },
  verticalActions: {
    display: 'flex',
    flexDirection: 'column',
  },
}));
