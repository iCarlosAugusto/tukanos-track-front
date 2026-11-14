// Tukanos: the server answers errors with English text. Messages of our own endpoints are mapped to
// translation keys here; anything else is shown as it came.
const messageKeys = {
  'Rental is closed and can not be changed': 'rentalErrorClosed',
  'Vehicle and renter of an active rental can not be changed': 'rentalErrorActiveTargets',
  'Return the vehicle before removing an active rental': 'rentalErrorRemoveActive',
  'Vehicle is required': 'rentalErrorVehicleRequired',
  'Renter is required': 'rentalErrorRenterRequired',
  'Start and end time are required': 'rentalErrorTimesRequired',
  'End time must be after start time': 'rentalErrorEndBeforeStart',
  'Allowance and price can not be negative': 'rentalErrorNegative',
  'Vehicle already has a rental in this period': 'rentalErrorOverlap',
  'Only scheduled rentals can be checked out': 'rentalErrorCheckoutStatus',
  'Vehicle is still in another active rental': 'rentalErrorVehicleBusy',
  'Vehicle is linked to another driver': 'rentalErrorOtherDriver',
  'Only active rentals can be returned': 'rentalErrorReturnStatus',
  'Only scheduled rentals can be cancelled': 'rentalErrorCancelStatus',
  'A driver with this document already exists': 'driverErrorDocument',
};

const translateApiError = (message, t) => {
  const key = messageKeys[message?.trim()];
  return (key && t(key)) || message;
};

export default translateApiError;
