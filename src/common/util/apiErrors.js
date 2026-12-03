// Tukanos: the server answers errors with English text. Messages of our own endpoints are mapped to
// translation keys here; anything else is shown as it came.
const messageKeys = {
  'Rental is closed and can not be changed': 'rentalErrorClosed',
  'Vehicle and renter of an active rental can not be changed': 'rentalErrorActiveTargets',
  'Return the vehicle before removing an active rental': 'rentalErrorRemoveActive',
  'Vehicle is required': 'rentalErrorVehicleRequired',
  'Renter is required': 'rentalErrorRenterRequired',
  'Start and end time are required': 'rentalErrorTimesRequired',
  'Start time is required': 'rentalErrorStartRequired',
  'End time is required': 'rentalErrorEndRequired',
  'End time must be after start time': 'rentalErrorEndBeforeStart',
  'Allowance and price can not be negative': 'rentalErrorNegative',
  'Vehicle already has a rental in this period': 'rentalErrorOverlap',
  'Only scheduled rentals can be checked out': 'rentalErrorCheckoutStatus',
  'Vehicle is still in another active rental': 'rentalErrorVehicleBusy',
  'Vehicle is linked to another driver': 'rentalErrorOtherDriver',
  'Only active rentals can be returned': 'rentalErrorReturnStatus',
  'Only scheduled rentals can be cancelled': 'rentalErrorCancelStatus',
  'A driver with this document already exists': 'driverErrorDocument',
  'Invalid CPF or CNPJ': 'driverDocumentInvalid',
  'Invalid mobile phone number': 'driverPhoneInvalid',
  'Invalid email address': 'driverEmailInvalid',
  'Rental has financial entries': 'rentalErrorHasEntries',
  'Unknown entry type': 'rentalErrorEntryType',
  'Amount must be greater than zero': 'rentalErrorAmount',
  'Description is required': 'rentalErrorDescription',
  'Payment method is required': 'rentalErrorMethod',
  'Entry to reverse not found': 'rentalErrorReverseMissing',
  'A reversal can not be reversed': 'rentalErrorReverseReversal',
  'Entry is already reversed': 'rentalErrorAlreadyReversed',
  'Deposit is not enough': 'rentalErrorDepositShort',
  'No deposit was received': 'rentalErrorNoDeposit',
  'Deposit can only pay an open balance': 'rentalErrorDepositBalance',
  'Refund is larger than the renter credit': 'rentalErrorRefund',
  'Charges are already posted': 'rentalErrorChargesPosted',
  'Charges are posted when the vehicle is returned': 'rentalErrorChargesNotReturned',
  'Unsupported image type': 'imageErrorUnsupported',
  'Image size limit exceeded': 'imageErrorSize',
  'Renter email is required for the customer access': 'customerAccessErrorEmailRequired',
  'Email is not configured on the server': 'customerAccessErrorMail',
  'Email already used by another user': 'customerAccessErrorEmailUsed',
  'Customer site URL is not configured on the server': 'customerAccessErrorSiteUrl',
  'Renters sign in at the customer site': 'customerErrorPanelLogin',
  'Choose the payment provider': 'paymentErrorProvider',
  'Unknown payment provider': 'paymentErrorProvider',
  'Save the payment account first': 'paymentErrorSaveFirst',
  'The file is empty': 'paymentErrorFileEmpty',
  'The file is too large': 'paymentErrorFileLarge',
  'Only the rental company user can change the payment account': 'paymentCompanyOnly',
};

const translateApiError = (message, t) => {
  const key = messageKeys[message?.trim()];
  return (key && t(key)) || message;
};

export default translateApiError;
