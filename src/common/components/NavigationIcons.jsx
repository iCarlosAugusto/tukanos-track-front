import SvgIcon from '@mui/material/SvgIcon';

const NavigationIcon = ({ children }) => (
  <SvgIcon sx={{ fontSize: 20 }}>
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </g>
  </SvgIcon>
);

export const TodayIcon = () => (
  <NavigationIcon>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M8 3v4m8-4v4M3 10h18" />
  </NavigationIcon>
);

export const ContractsIcon = () => (
  <NavigationIcon>
    <path d="M6 3h8l4 4v14H6zM9 12h6m-6 4h6" />
  </NavigationIcon>
);

export const InstallmentsIcon = () => (
  <NavigationIcon>
    <path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6m-6 4h6" />
  </NavigationIcon>
);

export const CashierIcon = () => (
  <NavigationIcon>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 10h18m-6 4h2" />
  </NavigationIcon>
);

export const MapPinIcon = () => (
  <NavigationIcon>
    <path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0Z" />
    <circle cx="12" cy="10" r="2.5" />
  </NavigationIcon>
);

export const VehiclesIcon = () => (
  <NavigationIcon>
    <circle cx="5" cy="16" r="3.5" />
    <circle cx="19" cy="16" r="3.5" />
    <path d="M5 16l4-11H5m14 11L15 5h4M8 9h8" />
  </NavigationIcon>
);

export const MaintenanceIcon = () => (
  <NavigationIcon>
    <path d="M21 8a5 5 0 0 1-6.5 4.8l-7.3 7.3a2.3 2.3 0 0 1-3.3-3.3l7.3-7.3A5 5 0 0 1 16 3l-2 3 1 3 3 1z" />
  </NavigationIcon>
);

export const RentersIcon = () => (
  <NavigationIcon>
    <circle cx="12" cy="7" r="4" />
    <path d="M4 21v-1a8 8 0 0 1 16 0v1" />
  </NavigationIcon>
);

export const ReportsIcon = () => (
  <NavigationIcon>
    <path d="M3 20h18M5 20v-9m6 9V4m6 16v-6" />
  </NavigationIcon>
);

export const SettingsIcon = () => (
  <NavigationIcon>
    <path d="m10 2-.6 2.3-2 .9-2.1-1.3-2 2 1.3 2.1-.9 2L2 10.6v2.8l1.7.6.9 2-1.3 2.1 2 2 2.1-1.3 2 .9L10 22h4l.6-2.3 2-.9 2.1 1.3 2-2-1.3-2.1.9-2 1.7-.6v-2.8l-1.7-.6-.9-2 1.3-2.1-2-2-2.1 1.3-2-.9L14 2z" />
    <circle cx="12" cy="12" r="3" />
  </NavigationIcon>
);
