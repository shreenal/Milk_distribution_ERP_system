export function isDerivedLedgerUnchanged<Stored, Line>(
  stored: Stored[],
  lines: Line[],
  keyOfStored: (row: Stored) => string,
  keyOfLine: (line: Line) => string,
  equals: (row: Stored, line: Line) => boolean,
): boolean {
  if (stored.length !== lines.length) return false;
  const byKey = new Map(stored.map((row) => [keyOfStored(row), row]));
  return lines.every((line) => {
    const row = byKey.get(keyOfLine(line));
    return row !== undefined && equals(row, line);
  });
}

export function obsoleteDerivedRows<Existing, Incoming>(
  existing: Existing[],
  incoming: Incoming[],
  keyOfExisting: (row: Existing) => string,
  keyOfIncoming: (row: Incoming) => string,
): Existing[] {
  const incomingKeys = new Set(incoming.map(keyOfIncoming));
  return existing.filter((row) => !incomingKeys.has(keyOfExisting(row)));
}
