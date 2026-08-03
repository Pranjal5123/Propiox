import { request } from '@/request';

export function isLeadDuplicateResponse(response) {
  return Boolean(response?.duplicate);
}

export async function submitLeadCreate({ values, mergeIntoId = null }) {
  const jsonData = mergeIntoId ? { ...values, mergeIntoId: Number(mergeIntoId) } : { ...values };
  return request.create({
    entity: 'lead',
    jsonData,
    notifyOnSuccess: false,
    notifyOnFailed: false,
  });
}
