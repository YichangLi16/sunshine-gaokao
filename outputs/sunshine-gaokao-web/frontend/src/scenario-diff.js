// id identifies an admission option, not a school: campuses and tracks can share a name.
export function compareScenario(beforeItems, afterItems) {
  const positions = items => new Map(items.map(({id}, i) => [String(id), i + 1]));
  const before = positions(beforeItems), after = positions(afterItems);
  const added = [], removed = [], moved = [], unchanged = [];
  for (const [index, item] of afterItems.entries()) {
    const beforePosition = before.get(String(item.id)) ?? null;
    const entry = {item, beforePosition, afterPosition: index + 1};
    (beforePosition === null ? added : beforePosition === index + 1 ? unchanged : moved).push(entry);
  }
  for (const [index, item] of beforeItems.entries()) {
    if (!after.has(String(item.id))) removed.push({item, beforePosition: index + 1, afterPosition: null});
  }
  return {added, removed, moved, unchanged, retained: moved.length + unchanged.length};
}
