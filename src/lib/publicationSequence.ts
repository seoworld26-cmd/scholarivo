export function formatPublicationSequenceNumber(value: unknown, totalPublications: number) {
  const number = Math.max(0, Number(value) || 0);
  return `#${totalPublications < 100 ? String(number).padStart(2, "0") : String(number)}`;
}

export function backfillPublicationSequenceNumbers<T extends Record<string, any>>(publications: T[]): T[] {
  const used = new Set(publications.map(item => Number(item.publicationSequenceNumber) || 0).filter(Boolean));
  let nextNumber = 1;
  return publications.map(item => {
    if (item.publicationSequenceNumber) return item;
    while (used.has(nextNumber)) nextNumber++;
    used.add(nextNumber);
    return { ...item, publicationSequenceNumber: nextNumber++ };
  });
}

export function preservePublicationSequenceNumbers<T extends Record<string, any>>(previous: T[], next: T[]): T[] {
  let maximum = Math.max(0, ...previous.map(item => Number(item.publicationSequenceNumber) || 0), ...next.map(item => Number(item.publicationSequenceNumber) || 0));
  return next.map(item => item.publicationSequenceNumber ? item : { ...item, publicationSequenceNumber: ++maximum });
}
