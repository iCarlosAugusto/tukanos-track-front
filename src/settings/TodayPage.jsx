import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import RentalDashboardView from './components/RentalDashboardView';
import { markRentalHomeStarted } from '../common/util/rentalHome';

// Tukanos: start page of a rental company: what needs attention today, the fleet and the period.
const TodayPage = () => {
  const devices = useSelector((state) => state.devices.items);
  useEffect(markRentalHomeStarted, []);

  return (
    <PageLayout header={false} menu={<SettingsMenu />} breadcrumbs={['rentalToday']}>
      <RentalDashboardView devices={devices} />
    </PageLayout>
  );
};

export default TodayPage;
