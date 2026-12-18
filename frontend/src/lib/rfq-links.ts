/** Catalog fixture IDs are not API IDs. Never use them to address a workshop. */
export const isRfqId = (id: string) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);

export function requestForProduct(id: string) {
  return isRfqId(id) ? `/rfqs/new?sampleProductId=${id}` : '/rfqs/new';
}
