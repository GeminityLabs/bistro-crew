import { recognize } from 'tesseract.js';

export type Item = { id: string; name: string; price: number };

export const scanReceipt = async (image: Blob): Promise<Item[]> => {
  const { data } = await recognize(image);
  return data.text.split('\n').flatMap((line, index) => {
    const match = line.match(/^(.+?)\s+(\d+\.\d{2})$/);
    return match ? [{ id: String(index), name: match[1], price: Number(match[2]) }] : [];
  });
};

// Each item's price is shared equally by the people who tapped it.
export const splitByItem = (items: Item[], eaters: Map<string, string[]>): Map<string, number> => {
  const totals = new Map<string, number>();
  for (const item of items) {
    const people = eaters.get(item.id) ?? [];
    for (const person of people) totals.set(person, (totals.get(person) ?? 0) + item.price / people.length);
  }
  return totals;
};
