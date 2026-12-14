import { Navigate, Outlet } from 'react-router-dom';
import { useRentalAccount } from '../util/permissions';

// Tukanos: routes of the rental features. A B2C account that opens one by its address goes to the
// preferences instead; the server refuses the rental endpoints to it as well (RentalAccessPolicy).
const RentalAccountRoute = () =>
  useRentalAccount() ? <Outlet /> : <Navigate to="/settings/preferences" replace />;

export default RentalAccountRoute;
