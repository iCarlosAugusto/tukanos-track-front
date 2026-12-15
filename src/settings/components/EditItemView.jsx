import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Container,
  Button,
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Skeleton,
  Typography,
  TextField,
} from '@mui/material';
import { useCatch, useAsyncTask } from '../../reactHelper';
import { useTranslation } from '../../common/components/LocalizationProvider';
import PageLayout from '../../common/components/PageLayout';
import useSettingsStyles from '../common/useSettingsStyles';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { FormDraftContext, storeCreatedItem } from '../../common/util/formDraft';

const EditItemView = ({
  children,
  endpoint,
  item,
  setItem,
  defaultItem,
  validate,
  onItemSaved,
  menu,
  breadcrumbs,
  maxWidth = 'xs',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const { id } = useParams();
  const [saving, setSaving] = useState(false);

  useAsyncTask(
    async ({ signal }) => {
      if (!item) {
        // Tukanos: back from creating an item a select needed, the form is as it was left.
        const draft = location.state?.formDraft;
        if (draft) {
          setItem(draft);
        } else if (id) {
          const response = await fetchOrThrow(`api/${endpoint}/${id}`, { signal });
          setItem(await response.json());
        } else {
          setItem(defaultItem || {});
        }
      }
    },
    [id, item, defaultItem, endpoint, setItem, location.state],
  );

  const handleSave = useCatch(async () => {
    let url = `api/${endpoint}`;
    if (id) {
      url += `/${id}`;
    }

    setSaving(true);
    try {
      const response = await fetchOrThrow(url, {
        method: !id ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });

      // Tukanos: an item created from a select's "add new" option goes back to that select.
      const createToken = !id && location.state?.selectCreateToken;
      const saved = onItemSaved || createToken ? await response.json() : null;
      if (createToken) {
        storeCreatedItem(createToken, saved);
      }
      if (onItemSaved) {
        // Tukanos: awaited, so that work after the save (e.g. license photos) ends before leaving.
        await onItemSaved(saved);
      }
      navigate(-1);
    } finally {
      setSaving(false);
    }
  });

  return (
    <FormDraftContext value={item}>
      <PageLayout menu={menu} breadcrumbs={breadcrumbs}>
        <Container maxWidth={maxWidth} className={classes.container}>
          {item ? (
            children
          ) : (
            <Accordion defaultExpanded>
              <AccordionSummary>
                <Typography variant="subtitle1">
                  <Skeleton width="10em" />
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                {[...Array(3)].map((_, i) => (
                  <Skeleton key={-i} width="100%">
                    <TextField />
                  </Skeleton>
                ))}
              </AccordionDetails>
            </Accordion>
          )}
          <div className={classes.buttons}>
            <Button
              color="primary"
              variant="outlined"
              onClick={() => navigate(-1)}
              disabled={!item}
            >
              {t('sharedCancel')}
            </Button>
            <Button
              color="primary"
              variant="contained"
              onClick={handleSave}
              disabled={saving || !item || !validate()}
            >
              {t('sharedSave')}
            </Button>
          </div>
        </Container>
      </PageLayout>
    </FormDraftContext>
  );
};

export default EditItemView;
