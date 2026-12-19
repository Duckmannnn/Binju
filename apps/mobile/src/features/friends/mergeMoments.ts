type Row = { id: string; created_at: string; shared_at: string | null };

export function momentTime(row: Row) {
  return row.shared_at ?? row.created_at;
}

// Keep PostgreSQL's microseconds when two photos land in the same millisecond.
function micros(time: string) {
  return Number((time.match(/\.(\d+)/)?.[1] ?? "").padEnd(6, "0").slice(3, 6));
}

export function mergeMoments<T extends Row>(
  shared: T[],
  personal: T[],
  limit: number,
) {
  const unique = new Map(
    [...personal, ...shared].map((item) => [item.id, item]),
  );
  return Array.from(unique.values())
    .sort((a, b) => {
      const left = momentTime(a),
        right = momentTime(b);
      return (
        Date.parse(right) - Date.parse(left) ||
        micros(right) - micros(left) ||
        (a.id === b.id ? 0 : a.id > b.id ? -1 : 1)
      );
    })
    .slice(0, limit);
}
