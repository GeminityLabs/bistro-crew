type Change = { path: string; body: string };

const KEY = 'pending-changes';
const read = (): Change[] => JSON.parse(localStorage.getItem(KEY) ?? '[]') as Change[];

export const saveChange = (change: Change): void => {
  localStorage.setItem(KEY, JSON.stringify([...read(), change]));
};

export const syncChanges = async (): Promise<void> => {
  for (const change of read()) {
    const response = await fetch(change.path, { method: 'POST', body: change.body });
    if (!response.ok) return;
    localStorage.setItem(KEY, JSON.stringify(read().slice(1)));
  }
};

window.addEventListener('online', () => void syncChanges());
