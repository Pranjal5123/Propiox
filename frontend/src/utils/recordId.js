/** Resolve primary key from MySQL (`id`) or legacy Mongo (`_id`) records. */
export function getRecordId(record) {
  if (record == null) return undefined;
  return record.id ?? record._id;
}

export function matchesRecordId(record, itemId) {
  if (record == null || itemId == null || itemId === '') return false;
  return String(getRecordId(record)) === String(itemId);
}

export function getFieldId(value) {
  if (value == null) return undefined;
  if (typeof value === 'object') return value.id ?? value._id;
  return value;
}
