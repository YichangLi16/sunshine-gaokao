const enabled = value => value === true || value === 1 || value === '1';

export function lockMode(item) {
  return enabled(item.lockedPosition) ? 'position' : enabled(item.lockedContent) ? 'content' : 'none';
}

export function captureLocks(items) {
  return new Map(items.map(item => [item.id, lockMode(item)]));
}

export function changeLock(items, index, mode) {
  return items.map((item, position) => position === index
    ? {...item, lockedContent: mode !== 'none', lockedPosition: mode === 'position'}
    : item);
}

export function orderEdit(items, savedLocks, index, action) {
  const source = items[index];
  if (!source) return {reason: '没有找到这项志愿。'};
  const fixed = item => lockMode(item) === 'position' || savedLocks.get(item.id) === 'position';
  if (action === 'remove') {
    if (lockMode(source) !== 'none' || (savedLocks.get(source.id) || 'none') !== 'none')
      return {reason: `第 ${index + 1} 项受锁定保护。请解除锁定并保存，再移除。`};
    const anchor = items.findIndex((item, position) => position > index && fixed(item));
    if (anchor >= 0)
      return {reason: `移除后，第 ${anchor + 1} 项会向前移。请先解除该项的位置锁定并保存。`};
    return {items: items.filter((_, position) => position !== index)};
  }
  const target = action === 'up' ? index - 1 : index + 1;
  if (!items[target]) return {reason: '已经到达方案边界。'};
  const anchor = [index, target].find(position => fixed(items[position]));
  if (anchor !== undefined)
    return {reason: `第 ${anchor + 1} 项的位置已锁定。请先解除该项的位置锁定并保存。`};
  const ordered = [...items];
  [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
  return {items: ordered};
}
