// The same DOM view lives in the widget's shadow tree and the hosted chat's
// empty history slot. No HTML from transcripts or from the network goes into it.
const translations = {
  en: ['Your chats','New chat','Last 30 days in this browser','AI assistant','Team','New reply','Continue chat','Remove from history','Remove chat?','This chat will disappear from this browser. You won’t receive further replies here. The team keeps its copy.','Cancel','Remove','Today','Yesterday','No chats yet','Chat','Options','Close','Couldn’t switch chats. Please try again.'],
  de: ['Deine Chats','Neuer Chat','Letzte 30 Tage in diesem Browser','KI-Assistent','Team','Neue Antwort','Weiterchatten','Aus Verlauf entfernen','Chat entfernen?','Dieser Chat verschwindet aus diesem Browser. Du erhältst hier keine weiteren Antworten dazu. Beim Team bleibt er erhalten.','Abbrechen','Entfernen','Heute','Gestern','Noch keine Chats','Gespräch','Optionen','Schließen','Chatwechsel fehlgeschlagen. Bitte versuche es erneut.'],
  fr: ['Vos discussions','Nouvelle discussion','30 derniers jours dans ce navigateur','Assistant IA','Équipe','Nouvelle réponse','Continuer','Retirer de l’historique','Retirer cette discussion ?','Elle disparaîtra de ce navigateur. Vous ne recevrez plus de réponses ici. L’équipe en conserve une copie.','Annuler','Retirer','Aujourd’hui','Hier','Aucune discussion','Discussion','Options','Fermer','Réessayez dans un instant.'],
  es: ['Tus chats','Nuevo chat','Últimos 30 días en este navegador','Asistente de IA','Equipo','Nueva respuesta','Continuar','Quitar del historial','¿Quitar el chat?','Desaparecerá de este navegador y no recibirás más respuestas aquí. El equipo conservará el chat.','Cancelar','Quitar','Hoy','Ayer','Aún no hay chats','Chat','Opciones','Cerrar','Vuelve a intentarlo.'],
  it: ['Le tue chat','Nuova chat','Ultimi 30 giorni in questo browser','Assistente IA','Team','Nuova risposta','Continua','Rimuovi dalla cronologia','Rimuovere la chat?','Scomparirà da questo browser e non riceverai altre risposte qui. Il team conserverà la chat.','Annulla','Rimuovi','Oggi','Ieri','Nessuna chat','Chat','Opzioni','Chiudi','Riprova tra poco.'],
  pt: ['As tuas conversas','Nova conversa','Últimos 30 dias neste navegador','Assistente de IA','Equipa','Nova resposta','Continuar','Remover do histórico','Remover conversa?','A conversa desaparecerá deste navegador e deixarás de receber respostas aqui. A equipa manterá uma cópia.','Cancelar','Remover','Hoje','Ontem','Sem conversas','Conversa','Opções','Fechar','Tenta novamente.'],
  nl: ['Je chats','Nieuwe chat','Afgelopen 30 dagen in deze browser','AI-assistent','Team','Nieuw antwoord','Doorgaan','Uit geschiedenis verwijderen','Chat verwijderen?','Dit gesprek verdwijnt uit deze browser. Je krijgt hier geen antwoorden meer. Het team bewaart de chat.','Annuleren','Verwijderen','Vandaag','Gisteren','Nog geen chats','Chat','Opties','Sluiten','Probeer het opnieuw.'],
  pl: ['Twoje rozmowy','Nowa rozmowa','Ostatnie 30 dni w tej przeglądarce','Asystent AI','Zespół','Nowa odpowiedź','Kontynuuj','Usuń z historii','Usunąć rozmowę?','Rozmowa zniknie z tej przeglądarki. Nie otrzymasz tutaj dalszych odpowiedzi. Zespół zachowa rozmowę.','Anuluj','Usuń','Dzisiaj','Wczoraj','Brak rozmów','Rozmowa','Opcje','Zamknij','Spróbuj ponownie.'],
};
const languages = [...(navigator.languages || []), navigator.language, document.documentElement.lang];
const lang = languages.map(l => String(l).slice(0, 2).toLowerCase()).find(l => translations[l]) || 'en';
const [title, start, hint, ai, team, fresh, resume, forget, question, explanation, cancel, remove,
  today, yesterday, empty, fallback, options, close, error] = translations[lang];

function subject(chat) {
  let messages;
  try { messages = JSON.parse(chat.history); } catch { return fallback; }
  const first = Array.isArray(messages) && messages.find(m => m?.sender === 'user' && m.text);
  const text = String(first?.text || '').replace(/<[^>]*>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/https?:\/\/\S+|\S+@\S+|\d[\d -]{5,}\d/g, '…').replace(/\s+/g, ' ').trim();
  if (!text || text === '…') return fallback;
  return text.length > 46 ? text.slice(0, 45).trimEnd() + '…' : text;
}
function when(time) {
  const date = new Date(Number(time));
  if (!Number.isFinite(+date)) return '';
  const day = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(new Date()) - day(date)) / 86400000);
  if (days <= 0) return today;
  if (days === 1) return yesterday;
  if (days < 7 && Intl.RelativeTimeFormat) return new Intl.RelativeTimeFormat(lang).format(-days, 'day');
  return date.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
}

export const chatIcons = {
  back: 'M20 12H4m7-7-7 7 7 7',
  write: 'M13 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-7M10 14l.7-3.2L18 3.5a1.8 1.8 0 1 1 2.5 2.5l-7.3 7.3Z',
  chats: 'M5 4h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 1-2ZM10 19h6l5 3v-9',
  close: 'm6 6 12 12M18 6 6 18',
  add: 'M12 5v14M5 12h14',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  clock: 'M3 12a9 9 0 1 0 9-9 9 9 0 0 0-8 5M3 4v5h5m4-2v5l3 2',
  trash: 'M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7',
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', chatIcons[name]);
  svg.append(path);
  return svg;
}
function el(tag, name, text) {
  const node = document.createElement(tag);
  node.className = 'saicf-h-' + name;
  if (text) node.textContent = text;
  return node;
}
function button(name, label, fn, glyph, iconOnly = false) {
  const node = el('button', name);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  if (glyph) node.append(icon(glyph));
  if (!iconOnly) node.append(label);
  node.addEventListener('click', fn);
  return node;
}

export function mountChatHistory(root, { archive, color, foreground, onClose, onShow, onSelect, onChange, allowed, busy, persistent }) {
  const panel = root.parentElement;
  const back = panel.querySelector('.saicf-h-back');
  const write = panel.querySelector('.saicf-h-write');
  const clear = panel.querySelector('.saicf-h-clear');
  const screen = el('section', 'screen');
  screen.tabIndex = -1;
  screen.setAttribute('aria-label', title);
  const header = el('div', 'head');
  const list = el('div', 'list');
  const foot = el('div', 'foot');
  const create = button('create', start, () => choose(null), 'add');
  const hintNode = el('div', 'hint', persistent ? hint : {
    de: 'Nur in diesem Tab', en: 'Only in this tab', fr: 'Dans cet onglet uniquement',
    es: 'Solo en esta pestaña', it: 'Solo in questa scheda', pt: 'Apenas neste separador',
    nl: 'Alleen op dit tabblad', pl: 'Tylko w tej karcie',
  }[lang]);
  hintNode.prepend(icon('clock'));
  const status = el('div', 'status');
  status.setAttribute('role', 'status');
  header.append(icon('chats'), el('span', 'title', title));
  if (onClose) {
    const dismissButton = button('close', close, onClose, 'close', true);
    dismissButton.classList.add('saicf-h-nav');
    header.append(dismissButton);
  }
  header.style.backgroundColor = create.style.backgroundColor = color;
  header.style.color = create.style.color = back.style.color = write.style.color = foreground;
  foot.append(status, create, hintNode);
  // Reuse the chat's rendered branding, including its link and the option to show nothing.
  const branding = panel.querySelector('.saicf-chat-footer > .saicf-powered-by, .chat-footer > .chat-powered-by')?.cloneNode(true);
  if (branding) {
    // Cloning preserves the markup but not the logo's error handler.
    branding.querySelector('img')?.addEventListener('error', event => {
      if (branding.textContent.trim()) event.target.remove();
      else branding.remove();
    }, { once: true });
    foot.append(branding);
  }
  screen.append(header, list, foot);
  root.append(screen);
  root.hidden = true;
  let menu = null, dialog = null, choosing = false, disposed = false, trigger = null;
  function nav(node, label, glyph, fn) {
    node.setAttribute('aria-label', label);
    node.title = label;
    node.replaceChildren(icon(glyph));
    node.onclick = fn;
  }
  nav(back, title, 'back', show);
  nav(write, start, 'write', () => choose(null));
  if (clear) {
    clear.textContent = forget;
    clear.onclick = () => confirm(archive.selected());
  }
  function closeMenu() {
    menu?.remove();
    menu = null;
    trigger?.setAttribute('aria-expanded', 'false');
  }
  function dismiss() {
    if (!dialog) return;
    dialog.remove();
    dialog = null;
    screen.inert = false;
    root.hidden = screen.hidden;
    if (root.hidden) {
      root.classList.remove('saicf-h-overlay');
      for (const child of panel.querySelectorAll('[data-saicf-paused]')) {
        child.inert = false;
        child.removeAttribute('data-saicf-paused');
      }
      back.focus({ preventScroll: true });
    } else {
      trigger?.focus({ preventScroll: true });
    }
  }
  function hide() {
    closeMenu();
    dismiss();
    root.hidden = screen.hidden = true;
    panel.classList.remove('saicf-choosing-chat');
    status.textContent = '';
  }
  function show() {
    if (choosing || !allowed() || busy()) return;
    onShow();
    screen.hidden = root.hidden = false;
    panel.classList.add('saicf-choosing-chat');
    render();
    archive.refresh();
    screen.focus({ preventScroll: true });
  }
  async function choose(id) {
    if (choosing || !allowed() || busy()) return;
    choosing = true;
    closeMenu();
    status.textContent = '';
    screen.setAttribute('aria-busy', 'true');
    try {
      const result = await archive.open(id);
      if (disposed) return;
      if (!result) {
        status.textContent = error;
        choosing = false;
        show();
        return;
      }
      hide();
      archive.read();
      onSelect(result.id, result.ack || []);
    } finally {
      choosing = false;
      screen.removeAttribute('aria-busy');
    }
  }
  function confirm(id) {
    if (choosing || dialog || !allowed() || busy()) return;
    closeMenu();
    onShow();
    const chat = archive.list().find(c => c.id === id);
    const mask = el('div', 'mask');
    const sheet = el('div', 'sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', question);
    const actions = el('div', 'actions');
    const no = button('cancel', cancel, dismiss);
    actions.append(no, button('remove', remove, () => {
      const active = id === archive.selected();
      if (!archive.discard(id)) { dismiss(); return; }
      const keepList = !screen.hidden && archive.list().length > 0;
      dismiss();
      if (active) onSelect(archive.selected(), []);
      if (!keepList) hide();
      else { render(); create.focus({ preventScroll: true }); }
    }));
    sheet.append(el('strong', 'question', question), el('div', 'subject', chat && subject(chat)),
      el('div', 'detail', explanation), actions);
    mask.append(sheet);
    mask.onclick = event => { if (event.target === mask) dismiss(); };
    root.hidden = false;
    if (screen.hidden) {
      root.classList.add('saicf-h-overlay');
      for (const child of panel.children) {
        if (child === root || child.inert) continue;
        child.inert = true;
        child.setAttribute('data-saicf-paused', '');
      }
    }
    screen.inert = true;
    root.append(mask);
    dialog = mask;
    no.focus({ preventScroll: true });
  }
  function optionsFor(chat, node) {
    if (choosing) return;
    const prev = trigger === node && menu;
    closeMenu();
    if (prev) return;
    trigger = node;
    trigger.setAttribute('aria-expanded', 'true');
    menu = el('div', 'menu');
    menu.append(button('resume', resume, () => choose(chat.id), 'chats'),
      button('forget', forget, () => confirm(chat.id), 'trash'));
    screen.append(menu);
    const rect = node.getBoundingClientRect(), bounds = screen.getBoundingClientRect();
    const top = rect.bottom - bounds.top;
    menu.style.top = (top + menu.offsetHeight < bounds.height ? top : Math.max(0, rect.top - bounds.top - menu.offsetHeight)) + 'px';
    menu.querySelector('button').focus({ preventScroll: true });
  }
  function render() {
    const rows = archive.list();
    const enabled = allowed();
    back.hidden = write.hidden = !rows.length || !enabled;
    back.disabled = write.disabled = busy();
    back.classList.toggle('saicf-h-dot', !!archive.archivedUnread());
    if (clear) { clear.hidden = !enabled; clear.disabled = busy(); }
    if (root.hidden || screen.hidden || dialog || menu) return;
    const scroll = list.scrollTop;
    list.replaceChildren();
    if (!rows.length) list.append(el('div', 'empty', empty));
    for (const chat of rows) {
      const row = el('div', 'row');
      const label = subject(chat);
      const open = button('open', label, () => choose(chat.id), null, true);
      const human = chat.agent || Number(chat.agentMsg);
      const who = human ? String(chat.agent || team) : ai;
      const words = el('span', 'words');
      const subtitle = chat.unread ? (lang === 'de' && chat.agent ? fresh + ' von ' + who : fresh + ' · ' + who) : who;
      const topic = el('span', 'topic', label);
      topic.title = label;
      words.append(topic, el('span', 'meta', subtitle));
      if (chat.unread) row.classList.add('saicf-h-fresh');
      open.removeAttribute('aria-label');
      open.append(words, el('span', 'date', when(chat.updated)));
      const more = button('more', options + ' · ' + label, () => optionsFor(chat, more), 'more', true);
      more.setAttribute('aria-expanded', 'false');
      row.append(open, more);
      list.append(row);
    }
    list.scrollTop = scroll;
  }
  function keys(event) {
    if (event.key === 'Escape') {
      if (dialog) dismiss();
      else if (menu) { closeMenu(); trigger?.focus(); }
      else if (!screen.hidden) { hide(); onSelect(archive.selected(), []); }
    }
  }
  function outside(event) {
    if (menu && !menu.contains(event.target) && !trigger.contains(event.target)) closeMenu();
  }
  root.addEventListener('keydown', keys);
  root.addEventListener('pointerdown', outside);
  list.addEventListener('scroll', closeMenu);
  screen.hidden = true;
  const unsubscribe = archive.subscribe(() => { render(); onChange?.(); });
  render();
  return {
    show, hide, render, choose, visible: () => !root.hidden,
    destroy() {
      disposed = true;
      unsubscribe();
      back.onclick = write.onclick = null;
      if (clear) clear.onclick = null;
      root.removeEventListener('keydown', keys);
      root.removeEventListener('pointerdown', outside);
      panel.classList.remove('saicf-choosing-chat');
      root.replaceChildren();
    },
  };
}
