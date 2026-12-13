// Same DOM, translations and write order in the widget and the hosted chat.
const labels = {
  en: ['Just now', 'Helpful', 'Not helpful', 'What could be better? (optional)', 'Send', 'Skip', 'Add a reason', 'Edit reason', 'Could not save. Please try again.', 'Reason saved'],
  de: ['Gerade eben', 'Hilfreich', 'Nicht hilfreich', 'Was hat dir gefehlt? (optional)', 'Senden', 'Überspringen', 'Grund hinzufügen', 'Grund bearbeiten', 'Speichern fehlgeschlagen. Bitte erneut versuchen.', 'Grund gespeichert'],
  es: ['Ahora mismo', 'Útil', 'No fue útil', '¿Qué faltó? (opcional)', 'Enviar', 'Omitir', 'Añadir motivo', 'Editar motivo', 'No se pudo guardar. Inténtalo de nuevo.', 'Motivo guardado'],
  fr: ['À l’instant', 'Utile', 'Pas utile', 'Que manquait-il ? (facultatif)', 'Envoyer', 'Passer', 'Ajouter une raison', 'Modifier la raison', 'Enregistrement impossible. Réessayez.', 'Raison enregistrée'],
  it: ['Ora', 'Utile', 'Non utile', 'Cosa mancava? (facoltativo)', 'Invia', 'Salta', 'Aggiungi motivo', 'Modifica motivo', 'Salvataggio non riuscito. Riprova.', 'Motivo salvato'],
  nl: ['Zojuist', 'Nuttig', 'Niet nuttig', 'Wat ontbrak er? (optioneel)', 'Versturen', 'Overslaan', 'Reden toevoegen', 'Reden bewerken', 'Opslaan mislukt. Probeer opnieuw.', 'Reden opgeslagen'],
  pl: ['Przed chwilą', 'Pomocna', 'Niepomocna', 'Czego zabrakło? (opcjonalnie)', 'Wyślij', 'Pomiń', 'Dodaj powód', 'Edytuj powód', 'Nie udało się zapisać. Spróbuj ponownie.', 'Powód zapisany'],
  pt: ['Agora mesmo', 'Útil', 'Não foi útil', 'O que faltou? (opcional)', 'Enviar', 'Ignorar', 'Adicionar motivo', 'Editar motivo', 'Não foi possível guardar. Tenta de novo.', 'Motivo guardado'],
};
const lang = [...(navigator.languages || []), navigator.language, document.documentElement.lang]
  .map(l => String(l).slice(0, 2).toLowerCase()).find(l => labels[l]) || 'en';
const [now, up, down, prompt, send, skip, add, edit, error, saved] = labels[lang];
const relative = Intl.RelativeTimeFormat && new Intl.RelativeTimeFormat(lang, { style: 'short' });
const clocks = new Set();
let clockTimer;

function updateClocks() {
  const today = new Date();
  for (const el of clocks) {
    if (!el.isConnected) { clocks.delete(el); continue; }
    const sent = new Date(el.dateTime);
    const minutes = Math.floor((today - sent) / 60000);
    const sameDay = today.toDateString() === sent.toDateString();
    const text = minutes < 1 ? now : minutes < 60 && relative ? relative.format(-minutes, 'minute')
      : sent.toLocaleString(lang, { hour: '2-digit', minute: '2-digit',
        ...(sameDay ? {} : { month: 'short', day: 'numeric' }) });
    if (el.textContent !== text) el.textContent = text;
    if (!sameDay && minutes >= 60) clocks.delete(el);
  }
  if (!clocks.size) { clearInterval(clockTimer); clockTimer = null; }
}

export function readFeedback(event) {
  try {
    const { id, sent, proof } = JSON.parse(event.data);
    if (Number.isSafeInteger(id) && Number.isFinite(Date.parse(sent)) && /^[a-f0-9]{64}$/.test(proof)) {
      return { id, sent, proof, rating: 0, reason: '' };
    }
  } catch { /* An older or incomplete stream must still render its answer. */ }
  return null;
}

function element(parent, tag, name, text) {
  const el = document.createElement(tag);
  el.className = 'saicf-f-' + name;
  if (text) el.textContent = text;
  parent.appendChild(el);
  return el;
}

function button(parent, name, label, click) {
  const el = element(parent, 'button', name, label);
  el.type = 'button';
  el.onclick = click;
  return el;
}

export function mountAnswerFeedback(root, { answer, botId, sessionId, api, onSaved }) {
  if (!answer || !Number.isFinite(Date.parse(answer.sent))) return;
  const line = element(root, 'div', 'line');
  const clock = element(line, 'time', 'clock', now);
  clock.dateTime = answer.sent;
  clock.title = new Date(answer.sent).toLocaleString(lang);
  clocks.add(clock);
  // Reloaded rows can still be detached during this synchronous render.
  queueMicrotask(updateClocks);
  if (!clockTimer) clockTimer = setInterval(updateClocks, 15000);

  let confirmed = answer;
  let desired = answer;
  let writing = false;
  function thumb(value, name, label) {
    const el = button(line, name, '', () => {
      const rating = desired.rating === value ? 0 : value;
      input.value = '';
      editor.hidden = rating !== -1;
      if (!editor.hidden) scheduleReveal();
      submit(rating, '');
    });
    el.setAttribute('aria-label', label);
    el.title = label;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8c2 0 3 1 3 3l-1 4h5.5a2.5 2.5 0 0 1 2.4 3.2l-2 7A2.5 2.5 0 0 1 17.5 21H7');
    svg.appendChild(path);
    el.appendChild(svg);
    return el;
  }
  const positive = thumb(1, 'up', up);
  const negative = thumb(-1, 'down', down);
  const explain = button(line, 'explain', add, () => {
    input.value = desired.reason || '';
    editor.hidden = false;
    paint();
    input.focus({ preventScroll: true });
  });
  const editor = element(root, 'div', 'editor');
  editor.hidden = true;
  const input = element(editor, 'textarea', 'input');
  input.rows = 2;
  input.maxLength = 500;
  input.placeholder = prompt;
  input.setAttribute('aria-label', prompt);
  // Scroll only the transcript, just enough to show this answer's entire form.
  function revealEditor() {
    if (editor.hidden || !editor.isConnected) return stopTracking();
    const chat = editor.closest('.saicf-chat-body, .chat-body');
    if (!chat) return;
    const bounds = chat.getBoundingClientRect();
    const viewport = window.visualViewport;
    // Some mobile browsers overlay the keyboard without shrinking the chat.
    const bottom = viewport ? Math.min(bounds.bottom, viewport.offsetTop + viewport.height) : bounds.bottom;
    const covered = bounds.bottom - bottom;
    editor.style.marginBottom = covered ? (10 + covered) + 'px' : '';
    const box = editor.getBoundingClientRect();
    const overflow = box.bottom - bottom;
    // Leave room for the floating jump-to-latest button below older answers.
    const below = chat.scrollHeight - chat.clientHeight - chat.scrollTop - overflow;
    const room = bottom - Math.max(bounds.top, viewport?.offsetTop || 0) - box.height;
    const gap = Math.min(below >= 56 ? 48 : 16, Math.max(0, room));
    if (overflow + gap > 0) {
      chat.scrollBy({
        top: Math.ceil(overflow + gap),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
  }
  function scheduleReveal() {
    requestAnimationFrame(revealEditor);
  }
  function stopTracking() {
    window.visualViewport?.removeEventListener('resize', scheduleReveal);
    editor.style.removeProperty('margin-bottom');
  }
  editor.addEventListener('focusin', () => {
    scheduleReveal();
    window.visualViewport?.addEventListener('resize', scheduleReveal);
  });
  editor.addEventListener('focusout', () => {
    // Keep the button under the finger between textarea blur and the tap's click.
    requestAnimationFrame(() => {
      if (!editor.matches(':focus-within')) stopTracking();
    });
  });
  input.oninput = () => { save.disabled = !input.value.trim() && !desired.reason; };
  const actions = element(editor, 'div', 'actions');
  function dismiss() {
    editor.hidden = true;
    paint();
    negative.focus({ preventScroll: true });
  }
  button(actions, 'skip', skip, dismiss);
  const save = button(actions, 'save', send, () => submit(-1, input.value.trim(), true));
  input.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismiss(); }
  };
  const status = element(root, 'span', 'status');
  status.setAttribute('role', 'status');

  function paint() {
    positive.setAttribute('aria-pressed', String(desired.rating === 1));
    negative.setAttribute('aria-pressed', String(desired.rating === -1));
    if (desired.rating !== -1) editor.hidden = true;
    explain.hidden = desired.rating !== -1 || !editor.hidden;
    explain.textContent = desired.reason ? edit : add;
    save.disabled = !input.value.trim() && !desired.reason;
  }

  // Serialize writes per answer. While a request is in flight, taps update the
  // buttons immediately and only the most recent intent is sent next.
  let sendReason = false;
  async function submit(rating, reason, withReason = false) {
    desired = { ...answer, rating, reason };
    sendReason = withReason;
    status.textContent = '';
    paint();
    if (writing) return;
    writing = true;
    try {
      while (desired !== confirmed) {
        const next = desired;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
          const res = await fetch(api + 'answer-feedback/' + encodeURIComponent(botId), {
            method: 'POST', credentials: 'omit', keepalive: true, signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: next.id, session_id: sessionId, proof: next.proof,
              rating: next.rating, reason: next.reason }),
          });
          if (!res.ok) throw new Error('feedback');
        } catch {
          if (desired !== next) continue;
          desired = confirmed;
          status.textContent = error;
          paint();
          break;
        } finally { clearTimeout(timeout); }
        confirmed = next;
        onSaved(confirmed);
        if (desired === next && sendReason) {
          editor.hidden = true;
          status.textContent = saved;
          paint();
        }
      }
    } finally { writing = false; }
  }
  paint();
  return () => { stopTracking(); clocks.delete(clock); root.replaceChildren(); };
}

export const feedbackStyle = `
.saicf-feedback{order:3;flex:0 0 100%;min-width:0;box-sizing:border-box;color:#6c6e7b;font-size:12px;line-height:1.4;margin-top:-5px;text-align:left}
.saicf-message-avatar~.saicf-feedback,.chat-message-avatar~.saicf-feedback{padding-left:30px}
.saicf-feedback [hidden]{display:none!important}
.saicf-f-line,.saicf-f-actions{display:flex;align-items:center;flex-wrap:wrap}
.saicf-f-line{column-gap:4px}
.saicf-f-clock{display:flex;align-items:center;white-space:nowrap;font:inherit}
.saicf-f-clock:after{content:"";width:1px;height:14px;background:#dbdce2;margin:0 2px 0 12px}
.saicf-feedback button{appearance:none;background:none;color:inherit;border:0;margin:0;padding:0 7px;height:32px;font:inherit;cursor:pointer;border-radius:var(--saicf-item-radius,7px);touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center}
.saicf-feedback svg{display:block;width:16px;height:16px;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.8;fill:none}
.saicf-feedback .saicf-f-down svg{transform:rotate(180deg)}
.saicf-feedback button[aria-pressed]{width:32px}
.saicf-feedback button[aria-pressed=true]{color:#404040}
.saicf-feedback button[aria-pressed=true] svg{fill:currentColor}
.saicf-feedback button:focus-visible{outline:2px solid currentColor;outline-offset:1px}
@media(hover:hover){.saicf-feedback button:where(:enabled:hover){background:#f0f1f5;color:#252833}}
.saicf-f-editor{width:min(100%,350px);margin:5px 0 10px;border-radius:var(--saicf-button-radius,10px);padding:9px;border:1px solid #dadde4;background:white;box-sizing:border-box}
.saicf-f-editor:focus-within{border-color:#9295a2}
.saicf-f-editor .saicf-f-input{font:inherit;font-size:14px;line-height:1.4;color:#24252c;background:none;text-align:left;display:block;box-sizing:border-box;padding:3px;margin:0;border:0;width:100%;resize:none;overflow-y:auto;outline:none}
.saicf-f-actions{justify-content:flex-end;gap:6px;margin-top:4px}
.saicf-feedback .saicf-f-save{background:#24252c;color:white;padding:0 12px}
.saicf-feedback .saicf-f-save:enabled:hover{background:#393b45;color:#fff}
.saicf-feedback button:disabled{opacity:.45;cursor:default}
.saicf-f-status:empty{display:none}
@media(pointer:coarse){.saicf-feedback button{min-height:44px;min-width:44px}.saicf-f-editor .saicf-f-input{font-size:16px}}
`;
