import {captureLocks, lockMode} from './plan-order.js';

// The lifetime of a tab is an additional limit. Never use localStorage for these edits.
export const PLAN_DRAFT_TTL_MS = 2 * 60 * 60 * 1000;
const PREFIX = 'sunshine:plan-draft:v1:';
const labels = ['school', 'major', 'majorCode', 'subject', 'batch'];
const idNumber = value => (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) &&
  Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
const planIdOf = id => typeof id === 'string' && /^[\w-]{1,80}$/.test(id) ? id : null;
const validName = name => typeof name === 'string' && name.length <= 120;
const ownerPrefix = owner => PREFIX + idNumber(owner) + ':';
const keyOf = (owner, id) => ownerPrefix(owner) + id;
const validRows = rows => Array.isArray(rows) && rows.length <= 112 &&
  rows.every(row => idNumber(row?.id)) && new Set(rows.map(row => idNumber(row.id))).size === rows.length;

function publicLabels(row) {
  // Needed only for unsaved additions which cannot yet be read back from the server.
  return Object.fromEntries(labels.flatMap(k => typeof row?.[k] === 'string' ? [[k, row[k].slice(0, 512)]] : []));
}

function editableRow(row) {
  const mode = lockMode(row);
  return {id:idNumber(row.id), lockedContent:mode !== 'none', lockedPosition:mode === 'position'};
}

// Dependency injection keeps tests independent of browser storage policy and the wall clock.
export function createPlanDraftStore(getStorage = () => globalThis.sessionStorage, now = () => Date.now()) {
  function read(store, owner, id) {
    const key = keyOf(owner, id);
    const raw = store.getItem(key);
    if (raw == null) return null;
    let d;
    try { d = JSON.parse(raw); } catch { /* Invalid or obsolete data is discarded below. */ }
    const age = now() - d?.updatedAt;
    if (d?.ownerId !== idNumber(owner) || d?.planId !== id || !idNumber(d?.baseVersion) ||
        !Number.isSafeInteger(d?.updatedAt) || age < 0 || age >= PLAN_DRAFT_TTL_MS ||
        !validName(d.name) || !validRows(d.items) || !d.items.every(r =>
          typeof r.lockedContent === 'boolean' && typeof r.lockedPosition === 'boolean' &&
          (!r.lockedPosition || r.lockedContent))) {
      store.removeItem(key);
      return null;
    }
    // Do not pass arbitrary properties from storage to the plan UI.
    return {planId:id, baseVersion:idNumber(d.baseVersion), updatedAt:d.updatedAt, name:d.name,
      items:d.items.map(r => ({...editableRow(r), ...(r.added ? {added:publicLabels(r.added)} : {})}))};
  }

  function keys(store, owner) {
    const prefix = ownerPrefix(owner);
    const result = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith(prefix)) result.push(key);
    }
    return result;
  }

  return {
    writePlanDraft(owner, plan, base) {
      try {
        const id = planIdOf(plan?.id), version = idNumber(plan?.version);
        if (!idNumber(owner) || !id || !version || !validName(plan.name) || !validRows(plan.items)) return false;
        const store = getStorage();
        const previous = read(store, owner, id);
        // A new edit cannot silently replace a draft that is waiting for conflict resolution.
        if (previous && previous.baseVersion !== version) return false;
        if (base && (base.id !== id || idNumber(base.version) !== version || !validRows(base.items))) return false;
        const baseIds = base ? new Set(base.items.map(row => idNumber(row.id))) :
          plan.savedLocks instanceof Map ? new Set(Array.from(plan.savedLocks.keys(), idNumber)) : null;
        const items = plan.items.map(row => ({
          ...editableRow(row),
          ...(baseIds && !baseIds.has(idNumber(row.id)) ? {added:publicLabels(row)} : {})
        }));
        store.setItem(keyOf(owner,id), JSON.stringify({
          ownerId:idNumber(owner), planId:id, baseVersion:version, updatedAt:now(), name:plan.name, items
        }));
        return true;
      } catch { return false; } // Includes access denial and storage quota exhaustion.
    },
    resolvePlanDraft(owner, server) {
      try {
        if (!idNumber(owner) || !planIdOf(server?.id)) return {status:'none'};
        const draft = read(getStorage(), owner, server.id);
        if (!draft) return {status:'none'};
        if (draft.baseVersion !== idNumber(server.version) || !validRows(server.items)) return {status:'conflict',draft};
        const rows = new Map(server.items.map(row => [idNumber(row.id), row]));
        const items = [];
        for (const edit of draft.items) {
          const source = rows.get(edit.id) ?? edit.added;
          if (!source) return {status:'conflict',draft};
          items.push({...source, id:rows.get(edit.id)?.id ?? edit.id,
            lockedContent:edit.lockedContent, lockedPosition:edit.lockedPosition});
        }
        return {status:'ready', draft, plan:{...server, name:draft.name, items,
          savedLocks:captureLocks(server.items), _edited:true}};
      } catch { return {status:'none'}; }
    },
    listPlanDrafts(owner) {
      try {
        if (!idNumber(owner)) return [];
        const store = getStorage(), prefix = ownerPrefix(owner);
        return keys(store,owner).map(k => read(store,owner,k.slice(prefix.length)))
          .filter(Boolean).sort((a,b) => b.updatedAt - a.updatedAt);
      } catch { return []; }
    },
    removePlanDraft(owner,id) {
      try {
        if (!idNumber(owner) || !planIdOf(id)) return false;
        getStorage().removeItem(keyOf(owner,id));
        return true;
      } catch { return false; }
    },
    clearAccountDrafts(owner) {
      try {
        if (!idNumber(owner)) return false;
        const store = getStorage();
        for (const key of keys(store,owner)) store.removeItem(key);
        return true;
      } catch { return false; }
    }
  };
}

export const {writePlanDraft, resolvePlanDraft, listPlanDrafts, removePlanDraft, clearAccountDrafts} = createPlanDraftStore();
