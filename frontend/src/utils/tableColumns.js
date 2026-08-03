const NON_SORTABLE_KEYS = new Set(['action']);

function compareValues(aVal, bVal) {
  if (aVal == null && bVal == null) return 0;
  if (aVal == null) return -1;
  if (bVal == null) return 1;
  if (typeof aVal === 'number' && typeof bVal === 'number') return aVal - bVal;
  return String(aVal).localeCompare(String(bVal), undefined, { numeric: true, sensitivity: 'base' });
}

function getNestedValue(record, dataIndex) {
  if (!dataIndex) return undefined;
  if (Array.isArray(dataIndex)) {
    return dataIndex.reduce((acc, key) => acc?.[key], record);
  }
  return record[dataIndex];
}

function matchSortField(col, field) {
  if (!field) return false;
  const dataIndex = col.dataIndex;
  if (!dataIndex) return col.key === field;
  if (Array.isArray(dataIndex)) {
    return dataIndex.join('.') === field || (dataIndex.length === 1 && dataIndex[0] === field);
  }
  return dataIndex === field;
}

export function normalizeSorterField(field) {
  if (Array.isArray(field)) {
    return field.length === 1 ? field[0] : field.join('.');
  }
  return field;
}

export function resolveServerSortField(sorter) {
  if (!sorter?.order || sorter.field == null) return null;
  const field = sorter.field;
  if (Array.isArray(field)) {
    if (field.length === 1) return field[0];
    return null;
  }
  return field;
}

export function buildOrderBy(sorter) {
  const field = resolveServerSortField(sorter);
  if (!field || !sorter.order) return undefined;
  const dir = sorter.order === 'ascend' ? 'ASC' : 'DESC';
  return `${field} ${dir}`;
}

function inferColumnWidth(col) {
  if (col.width) return col.width;
  if (col.key === 'action') return 56;
  const title = typeof col.title === 'string' ? col.title : '';
  return Math.min(260, Math.max(120, title.length * 8 + 52));
}

function applySortOrder(col, sortState) {
  if (sortState?.field && sortState?.order && matchSortField(col, sortState.field)) {
    return sortState.order;
  }
  return undefined;
}

export function enhanceTableColumns(columns, { sortState, serverSideOnly = false } = {}) {
  if (!Array.isArray(columns)) return [];

  return columns.map((col) => {
    const width = inferColumnWidth(col);
    const ellipsis = col.ellipsis ?? col.key !== 'action';

    if (col.sorter !== undefined || NON_SORTABLE_KEYS.has(col.key) || !col.dataIndex) {
      return {
        ...col,
        width,
        ellipsis,
        sortOrder: applySortOrder(col, sortState),
      };
    }

    const dataIndex = col.dataIndex;
    const isNested = Array.isArray(dataIndex) && dataIndex.length > 1;

    if (serverSideOnly && isNested) {
      return {
        ...col,
        width,
        ellipsis,
        sorter: false,
      };
    }

    const enhanced = {
      ...col,
      width,
      ellipsis,
      showSorterTooltip: col.showSorterTooltip ?? true,
      sortDirections: col.sortDirections ?? ['ascend', 'descend'],
    };

    if (isNested) {
      enhanced.sorter = (a, b) =>
        compareValues(getNestedValue(a, dataIndex), getNestedValue(b, dataIndex));
    } else {
      enhanced.sorter = true;
    }

    enhanced.sortOrder = applySortOrder(col, sortState);
    return enhanced;
  });
}
