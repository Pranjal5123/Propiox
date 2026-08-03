import { createSelector } from 'reselect';
import { matchesRecordId } from '@/utils/recordId';

const selectErp = (state) => state.erp;

export const selectCurrentItem = createSelector([selectErp], (erp) => erp.current);

export const selectListItems = createSelector([selectErp], (erp) => erp.list);
export const selectItemById = (itemId) =>
  createSelector(selectListItems, (list) =>
    list.result?.items?.find((item) => matchesRecordId(item, itemId))
  );

export const selectCreatedItem = createSelector([selectErp], (erp) => erp.create);

export const selectUpdatedItem = createSelector([selectErp], (erp) => erp.update);

export const selectRecordPaymentItem = createSelector([selectErp], (erp) => erp.recordPayment);

export const selectReadItem = createSelector([selectErp], (erp) => erp.read);

export const selectDeletedItem = createSelector([selectErp], (erp) => erp.delete);

export const selectSearchedItems = createSelector([selectErp], (erp) => erp.search);
export const selectMailItem = createSelector([selectErp], (erp) => erp.mail);
