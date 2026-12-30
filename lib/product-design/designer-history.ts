const DAY_MS = 24 * 60 * 60 * 1000;
const seoulDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
});

type HistoryLog = { id: string; createdAt: string };
type HistoryTask = { id: string; createdAt: string; logs: HistoryLog[] };

/** Today and the preceding two calendar days in Korea, newest first. */
export function recentDesignerHistory<T extends HistoryTask>(tasks: T[], now = new Date()) {
  const today = seoulDate.format(now);
  const start = new Date(`${today}T00:00:00+09:00`).getTime() - 2 * DAY_MS;
  const end = start + 3 * DAY_MS;
  const days = new Map<string, { task: T; logs: T["logs"]; timestamp: number }[]>();
  for (const task of tasks) {
    const taskDays = new Map<string, { logs: T["logs"]; timestamp: number }>();
    for (const log of task.logs) {
      const timestamp = Date.parse(log.createdAt);
      if (!(timestamp >= start && timestamp < end)) continue;
      const date = seoulDate.format(new Date(timestamp));
      const entry: { logs: T["logs"]; timestamp: number } = taskDays.get(date) ?? { logs: [], timestamp };
      entry.logs.push(log);
      entry.timestamp = Math.max(entry.timestamp, timestamp);
      taskDays.set(date, entry);
    }
    if (task.logs.length === 0) {
      const timestamp = Date.parse(task.createdAt);
      if (timestamp >= start && timestamp < end) {
        taskDays.set(seoulDate.format(new Date(timestamp)), { logs: [], timestamp });
      }
    }
    for (const [date, entry] of taskDays) {
      entry.logs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      const items = days.get(date) ?? [];
      items.push({ task, ...entry });
      days.set(date, items);
    }
  }
  return [...days].sort(([a], [b]) => b.localeCompare(a)).map(([date, items]) => ({
    date,
    items: items.sort((a, b) => b.timestamp - a.timestamp || a.task.id.localeCompare(b.task.id)),
  }));
}
