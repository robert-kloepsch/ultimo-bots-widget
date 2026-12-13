// Keep this module identical in the widget and the hosted chat. Only the selected
// chat occupies the existing live-session keys. Parked chats never send heartbeats.
const IDLE = 30 * 60000;
const RETENTION = 30 * 86400000;
const parse = (value, fallback) => {
  try { return JSON.parse(value) ?? fallback; } catch { return fallback; }
};

// Some embeds can't access either Web Storage area. Keep the current page
// usable and don't promise that its history will survive a navigation.
export function pageStorage() {
  const data = new Map();
  return {
    getItem: k => data.get(k) ?? null,
    setItem: (k, value) => data.set(k, String(value)),
    removeItem: k => data.delete(k),
  };
}

export function createChatArchive({ botId, keys, get, set, remove, generateId, api }) {
  const saved = `ultimo_chat_archive-${botId}`;
  const info = `ultimo_chat_info-${botId}`;
  const cursors = { history: keys.history, token: keys.token, resume: keys.resume, agentMsg: keys.agentMsg };
  const pending = new Map();
  const listeners = new Set();
  const notify = () => listeners.forEach(fn => fn());
  const selected = () => get(keys.session);
  const put = (key, value) => {
    if (value == null) remove(key);
    else set(key, String(value));
    return get(key) === (value == null ? null : String(value));
  };
  function archived() {
    const rows = parse(get(saved), []);
    if (!Array.isArray(rows)) return [];
    const valid = rows.filter(row => row && typeof row.id === 'string' && typeof row.history === 'string'
      && Number(row.updated) > Date.now() - RETENTION && row.id !== selected());
    if (rows.length !== valid.length) writeArchive(valid);
    return valid;
  }
  function writeArchive(rows) {
    return put(saved, rows.length ? JSON.stringify(rows) : null);
  }
  function metadata() {
    const meta = parse(get(info), null);
    return meta && meta.id === selected() ? meta : { id: selected(), updated: Number(get(keys.active)) || 0 };
  }
  function update(fields) {
    const meta = metadata();
    if (!meta.id) return;
    const next = JSON.stringify({ ...meta, ...fields });
    if (next !== get(info)) {
      put(info, next);
      notify();
    }
  }
  function current() {
    const chat = metadata();
    for (const [field, key] of Object.entries(cursors)) chat[field] = get(key);
    return chat;
  }
  // A page view, pre-chat form or welcome bubble alone is not a conversation.
  function real(chat) {
    if (!chat.id || !chat.history) return false;
    const rows = parse(chat.history, []);
    return Array.isArray(rows) && rows.some(m => m && (m.sender === 'user' || m.sender === 'agent'));
  }
  function list() {
    const rows = archived();
    const active = current();
    if (real(active)) rows.push(active);
    return rows.sort((a, b) => Number(!!b.unread) - Number(!!a.unread) || b.updated - a.updated);
  }
  function install(chat) {
    const { id, updated, unread, agent } = chat;
    for (const [field, key] of Object.entries(cursors)) {
      if (!put(key, chat[field])) return false;
    }
    if (!put(info, updated ? JSON.stringify({ id, updated, unread, agent }) : null)) return false;
    if (!put(keys.active, String(Date.now()))) return false;
    // Publish the id last. Tabs read the complete snapshot in the storage event.
    return put(keys.session, id);
  }
  function swap(next, keep = true) {
    const prev = current();
    const before = archived();
    const rows = before.filter(row => row.id !== next.id);
    if (keep && real(prev) && prev.updated > Date.now() - RETENTION) {
      rows.unshift({ ...prev, localUnread: prev.unread || 0 });
    }
    // Release the large outgoing snapshot before writing its archived copy.
    // No await here: keep the previous conversation intact on quota failure.
    remove(keys.history);
    if (!writeArchive(rows) || !install(next)) {
      remove(keys.history);
      writeArchive(before);
      install(prev);
      return false;
    }
    notify();
    return true;
  }
  function begin() {
    const active = current();
    const idle = Date.now() - (Number(get(keys.active)) || 0);
    if (active.id && (idle > IDLE || (active.updated && active.updated <= Date.now() - RETENTION))) {
      swap({ id: generateId() }, idle <= RETENTION);
    }
    if (!selected()) put(keys.session, generateId());
    return !real(current()) && archived().length > 0;
  }
  function lateHeartbeat(id, data) {
    // The first heartbeat may carry the *only* copy of a resume secret.
    // Only fill missing credentials, never recreate a removed conversation.
    const rows = archived();
    const row = rows.find(c => c.id === id);
    if (!row || (!data?.resume_secret && !data?.session_token)) return;
    if (!row.resume && data.resume_secret) row.resume = data.resume_secret;
    if (!row.token && data.session_token) row.token = data.session_token;
    writeArchive(rows);
  }

  // A resume is read-only. Never ACK an archived reply or advance after_id
  // until the visitor actually opens that conversation.
  async function check(chat) {
    if (!chat.resume) return null;
    if (pending.has(chat.id)) return pending.get(chat.id);
    const request = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(`${api}live/resume?bot_id=${encodeURIComponent(botId)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
          signal: controller.signal,
          body: JSON.stringify({ bot_id: botId, session_id: chat.id, resume_secret: chat.resume, after_id: Number(chat.agentMsg) || 0 }),
        });
        if (res.status === 410 || res.status === 401) return { expired: true };
        if (!res.ok) return null;
        const data = await res.json();
        const rows = archived();
        const row = rows.find(c => c.id === chat.id && c.resume === chat.resume && c.agentMsg === chat.agentMsg);
        if (!row) return null; // switched or removed in the meantime
        const replies = (data.messages || []).filter(m => m.id > (Number(row.agentMsg) || 0) && m.content);
        row.checked = Date.now();
        if (data.session_token) row.token = data.session_token;
        if (data.agent_display_name) row.agent = data.agent_display_name;
        if (replies.length) {
          const last = replies[replies.length - 1];
          if (row.latest !== last.id) {
            row.updated = Math.max(row.updated, Date.parse(last.timestamp) || Date.now());
            row.latest = last.id;
          }
          row.unread = (row.localUnread || 0) + replies.length;
        }
        if (writeArchive(rows) && replies.length) notify();
        return { replies, token: data.session_token };
      } catch { return null; }
      finally { clearTimeout(timeout); pending.delete(chat.id); }
    })();
    pending.set(chat.id, request);
    return request;
  }
  let checking = false;
  async function refresh() {
    if (checking) return;
    checking = true;
    try {
      // Leave headroom under the resume limit for explicit opens and other tabs.
      const rows = archived().filter(row => row.resume).sort((a, b) => (a.checked || 0) - (b.checked || 0));
      const cutoff = Date.now() - 60000;
      const budget = Math.max(0, 12 - rows.filter(r => r.checked > cutoff).length);
      const queue = rows.filter(r => !r.checked || r.checked <= cutoff).slice(0, budget);
      async function work() {
        while (queue.length) {
          const row = queue.shift();
          if (archived().some(c => c.id === row.id)) await check(row);
        }
      }
      await Promise.all([work(), work()]);
    } finally { checking = false; }
  }
  async function open(id) {
    const from = selected();
    if (!id) return swap({ id: generateId() }) ? { id: selected() } : null;
    if (id === from) return { id };
    const target = archived().find(row => row.id === id);
    if (!target) return null;
    const recent = target.checked > Date.now() - 5000 && !target.unread;
    const result = recent ? null : await check(target);
    if (selected() !== from || result?.expired) return null;
    const chat = archived().find(row => row.id === id);
    if (!chat) return null;
    if (result?.token) chat.token = result.token;
    const replies = result?.replies || [];
    if (replies.length) {
      const history = parse(chat.history, []);
      for (const reply of replies) {
        history.push({ kind: 'message', sender: 'agent', text: reply.content, isHtml: true });
        chat.agentMsg = String(reply.id);
      }
      chat.history = JSON.stringify(history);
    }
    chat.unread = 0;
    return swap(chat) ? { id, ack: replies.map(m => m.id) } : null;
  }
  // A vote can finish after switching chats. Patch just this reply in its
  // original snapshot without reordering the list or resetting the idle timer.
  function rememberFeedback(id, answer) {
    const active = selected() === id;
    const rows = active ? [] : archived();
    const row = rows.find(chat => chat.id === id);
    const items = parse(active ? get(keys.history) : row?.history, []);
    const message = Array.isArray(items) && items.find(m => m.feedback?.proof === answer.proof);
    if (!message) return;
    message.feedback = answer;
    if (active) put(keys.history, JSON.stringify(items));
    else { row.history = JSON.stringify(items); writeArchive(rows); }
  }
  function discard(id) {
    const active = id === selected();
    const rows = archived();
    const chat = active ? current() : rows.find(c => c.id === id);
    if (!chat) return false;
    if (active ? !swap({ id: generateId() }, false) : !writeArchive(rows.filter(c => c.id !== id))) return false;
    // Only removal ends access, never switching to another chat. As with Clear
    // chat, this does not erase the team's transcript.
    if (chat.token) {
      fetch(`${api}live/disconnect?bot_id=${encodeURIComponent(botId)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', keepalive: true,
        body: JSON.stringify({ bot_id: botId, session_id: id, session_token: chat.token }),
      }).catch(() => {});
    }
    notify();
    return true;
  }
  return {
    begin, list, open, discard, selected, refresh, metadata, lateHeartbeat, rememberFeedback,
    changed: () => update({ updated: Date.now() }),
    incoming: (agent, read, count = 1) => update({
      agent: agent || metadata().agent,
      unread: read ? 0 : (metadata().unread || 0) + count,
      updated: Date.now(),
    }),
    read: () => { if (metadata().unread) update({ unread: 0 }); },
    archivedUnread: () => archived().reduce((n, row) => n + (Number(row.unread) || 0), 0),
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    storageEvent: key => { if (key === saved || key === info) notify(); },
  };
}
