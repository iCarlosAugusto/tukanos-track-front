import AddIcon from '@mui/icons-material/Add';
import { Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import BaseFab from '../../common/components/BaseFab';
import PageActions from '../../common/components/PageActions';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useRestriction } from '../../common/util/permissions';

const AddFab = ({ editPath, disabled }) => {
  const navigate = useNavigate();
  const t = useTranslation();

  const readonly = useRestriction('readonly');

  if (!readonly && !disabled) {
    // Tukanos: on desktop the add action sits in the page header (screen kit, list template).
    return (
      <PageActions
        fallback={
          <BaseFab onClick={() => navigate(editPath)}>
            <AddIcon />
          </BaseFab>
        }
      >
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate(editPath)}>
          {t('sharedAdd')}
        </Button>
      </PageActions>
    );
  }
  return '';
};

export default AddFab;
