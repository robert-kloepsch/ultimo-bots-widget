import './public-path.js'; // first: where the on-demand parts of the core load from
import { marked } from 'marked';
import DOMPurify from 'dompurify';

// Bundled, version-pinned (package.json) — the Webflow Marketplace requires
// the shipped artifact to be self-contained: no runtime CDN imports. The
// widget uses the imported bindings; the globals exist only for legacy host
// pages that consume them, and are never set over a page's own copy.
if (typeof globalThis.marked === 'undefined') globalThis.marked = marked;
if (typeof globalThis.DOMPurify === 'undefined') globalThis.DOMPurify = DOMPurify;

// Captured at eval time (only valid synchronously): on Webflow the hosted
// <script> tag carries the bot id as a data-bot_id attribute
// (ScriptApply.attributes) and no container div exists — the bootstrap
// creates the container from this.
const OWN_SCRIPT_BOT_ID = (() => {
  const s = document.currentScript;
  if (!s || !s.getAttribute) return null;
  return s.getAttribute('data-bot_id') || s.getAttribute('data-user-id');
})();

const FONT_SOURCES = {
  'inter, sans-serif':
    'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap',
  'roboto, sans-serif':
    'https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap',
  'open sans, sans-serif':
    'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap',
  'poppins, sans-serif':
    'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap',
  'montserrat, sans-serif':
    'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&display=swap',
  'lato, sans-serif':
    'https://fonts.googleapis.com/css2?family=Lato:wght@400;700&display=swap',
  'nunito, sans-serif':
    'https://fonts.googleapis.com/css2?family=Nunito:wght@400;600&display=swap',
  'source sans 3, sans-serif':
    'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600&display=swap',
  'playfair display, serif':
    'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600&display=swap',
  'manrope, sans-serif':
    'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&display=swap',
  'raleway, sans-serif':
    'https://fonts.googleapis.com/css2?family=Raleway:wght@400;500;600&display=swap',
  'dm sans, sans-serif':
    'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap',
  'work sans, sans-serif':
    'https://fonts.googleapis.com/css2?family=Work+Sans:wght@400;500;600&display=swap',
  'karla, sans-serif':
    'https://fonts.googleapis.com/css2?family=Karla:wght@400;600&display=swap',
  'nunito sans, sans-serif':
    'https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@400;600&display=swap',
  'pt sans, sans-serif':
    'https://fonts.googleapis.com/css2?family=PT+Sans:wght@400;700&display=swap',
  'oswald, sans-serif':
    'https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600&display=swap',
  'space grotesk, sans-serif':
    'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600&display=swap',
  'merriweather, serif':
    'https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&display=swap',
  'libre baskerville, serif':
    'https://fonts.googleapis.com/css2?family=Libre+Baskerville:wght@400;700&display=swap',
};

function normalizeFontKey(fontFamily = '') {
  return fontFamily
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ensureFontLoaded(fontFamily) {
  if (!fontFamily) return;
  const key = normalizeFontKey(fontFamily);
  const href = FONT_SOURCES[key];
  if (!href) return;
  if (document.querySelector(`link[data-ultimo-font="${key}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.setAttribute('data-ultimo-font', key);
  document.head.appendChild(link);
}

// ── Colour helpers ────────────────────────────────────────────────────
// Used to derive the "Talk to a human" pill colours from the user's
// configured theme_color + header_font_color so the CTA matches the
// header instead of being a hardcoded faded purple.
function _hexToRgb(hex) {
  const m = String(hex || '').replace('#', '').trim();
  const v = m.length === 3 ? m.split('').map((c) => c + c).join('') : m.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(v)) return null;
  const n = parseInt(v, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function _rgbToHex({ r, g, b }) {
  const h = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}
function _relLum({ r, g, b }) {
  const f = (c) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function _contrast(a, b) {
  const la = _relLum(a);
  const lb = _relLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function _mix(a, b, t) {
  return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t };
}
function deriveLiveCtaColors(themeColorHex, headerFontColorHex) {
  const theme = _hexToRgb(themeColorHex) || { r: 86, g: 22, b: 234 };
  const white = { r: 255, g: 255, b: 255 };
  const black = { r: 0, g: 0, b: 0 };
  // The CTA must always read as part of the same brand surface as the
  // header — so the background is the configured theme colour and the
  // foreground is the configured header font colour, no WCAG override.
  const fg = _hexToRgb(headerFontColorHex) || white;
  return {
    bg: _rgbToHex(theme),
    fg: _rgbToHex(fg),
    hoverBg: _rgbToHex(_mix(theme, black, 0.12)),
    activeBg: _rgbToHex(_mix(theme, black, 0.2)),
    border: _rgbToHex(_mix(theme, black, 0.08)),
  };
}

// ── AI disclosure (EU AI Act Art. 50(1), applies from 2 August 2026) ──
// Visitors must be told they are talking to an AI at the latest at the first
// interaction. The strip under the header carries that notice. It is a system
// element: NOT part of widget_configuration, and deliberately independent of
// the "Powered by" badge, which paying customers are allowed to remove.
const AI_DISCLOSURE_TEXT = {
  en: 'You are chatting with an AI assistant',
  de: 'Sie chatten mit einem KI-Assistenten',
  fr: 'Vous discutez avec un assistant IA',
  es: 'Estás chateando con un asistente de IA',
  it: 'Stai chattando con un assistente IA',
  pt: 'Está a conversar com um assistente de IA',
  nl: 'Je chat met een AI-assistent',
  pl: 'Rozmawiasz z asystentem AI',
};

// Taken from the visitor's browser, not from the bot config — no settings
// column, no portal UI, and a French visitor on a German site still reads it
// in their own language. Unknown locale falls back to English.
function resolveDisclosureText() {
  const lang = String(navigator.language || 'en').slice(0, 2).toLowerCase();
  return AI_DISCLOSURE_TEXT[lang] || AI_DISCLOSURE_TEXT.en;
}

// ── Pre-chat form ("Enforce User Details") in the visitor's language ──
// Robert, 18.10.2026: customers abroad asked for it. The widget translates its own texts here; the owner's field
// labels come translated from the backend (warm_lead_function -> user_display_i18n.labels), with the owner's label
// as the fallback. The values a visitor enters are stored under the field's name whatever language the form showed.
const PRE_CHAT_TEXT = {
  en: { title: 'Before we start chatting', subtitle: 'Please provide your details to continue',
        start: 'Start Chat', submitting: 'Submitting…', anyLanguage: 'You can chat with us in any language.' },
  de: { title: 'Bevor wir loslegen', subtitle: 'Bitte geben Sie Ihre Angaben ein, um fortzufahren',
        start: 'Chat starten', submitting: 'Wird gesendet…', anyLanguage: 'Sie können in jeder Sprache mit uns chatten.' },
  fr: { title: 'Avant de commencer', subtitle: 'Veuillez indiquer vos coordonnées pour continuer',
        start: 'Démarrer le chat', submitting: 'Envoi…', anyLanguage: 'Vous pouvez nous écrire dans n’importe quelle langue.' },
  es: { title: 'Antes de empezar', subtitle: 'Indique sus datos para continuar',
        start: 'Iniciar chat', submitting: 'Enviando…', anyLanguage: 'Puede escribirnos en cualquier idioma.' },
  it: { title: 'Prima di iniziare', subtitle: 'Inserisca i suoi dati per continuare',
        start: 'Avvia chat', submitting: 'Invio…', anyLanguage: 'Può scriverci in qualsiasi lingua.' },
  pt: { title: 'Antes de começarmos', subtitle: 'Indique os seus dados para continuar',
        start: 'Iniciar conversa', submitting: 'A enviar…', anyLanguage: 'Pode escrever-nos em qualquer língua.' },
  nl: { title: 'Voordat we beginnen', subtitle: 'Vul uw gegevens in om verder te gaan',
        start: 'Chat starten', submitting: 'Bezig met verzenden…', anyLanguage: 'U kunt in elke taal met ons chatten.' },
  pl: { title: 'Zanim zaczniemy', subtitle: 'Podaj swoje dane, aby kontynuować',
        start: 'Rozpocznij czat', submitting: 'Wysyłanie…', anyLanguage: 'Możesz pisać do nas w dowolnym języku.' },
};

// Voice input (widget_configurations.voice_input, Boost and up; backend controller/voice_input.py): the texts of the
// microphone and the recording bar, in the visitor's language like the pre-chat form.
const VOICE_TEXT = {
  en: { start: 'Speak your message', cancel: 'Cancel', done: 'Done', recording: 'Recording', working: 'Transcribing…',
        blocked: 'Microphone access is blocked', nothing: 'Nothing heard, please try again', failed: 'Voice input is not available right now' },
  de: { start: 'Nachricht einsprechen', cancel: 'Abbrechen', done: 'Fertig', recording: 'Aufnahme läuft', working: 'Wird umgewandelt…',
        blocked: 'Mikrofon-Zugriff ist blockiert', nothing: 'Nichts gehört, bitte noch einmal versuchen', failed: 'Spracheingabe ist gerade nicht verfügbar' },
  fr: { start: 'Dicter votre message', cancel: 'Annuler', done: 'Terminé', recording: 'Enregistrement', working: 'Transcription…',
        blocked: 'L’accès au micro est bloqué', nothing: 'Rien entendu, veuillez réessayer', failed: 'La saisie vocale n’est pas disponible pour le moment' },
  it: { start: 'Detta il tuo messaggio', cancel: 'Annulla', done: 'Fatto', recording: 'Registrazione', working: 'Trascrizione…',
        blocked: 'L’accesso al microfono è bloccato', nothing: 'Non ho sentito nulla, riprova', failed: 'L’input vocale non è disponibile al momento' },
  es: { start: 'Dicta tu mensaje', cancel: 'Cancelar', done: 'Listo', recording: 'Grabando', working: 'Transcribiendo…',
        blocked: 'El acceso al micrófono está bloqueado', nothing: 'No se oyó nada, inténtalo de nuevo', failed: 'La entrada de voz no está disponible ahora' },
  pt: { start: 'Dite a sua mensagem', cancel: 'Cancelar', done: 'Concluído', recording: 'A gravar', working: 'A transcrever…',
        blocked: 'O acesso ao microfone está bloqueado', nothing: 'Nada ouvido, tente novamente', failed: 'A entrada de voz não está disponível agora' },
  nl: { start: 'Spreek je bericht in', cancel: 'Annuleren', done: 'Klaar', recording: 'Opname loopt', working: 'Wordt omgezet…',
        blocked: 'Toegang tot de microfoon is geblokkeerd', nothing: 'Niets gehoord, probeer het opnieuw', failed: 'Spraakinvoer is nu niet beschikbaar' },
  pl: { start: 'Nagraj wiadomość', cancel: 'Anuluj', done: 'Gotowe', recording: 'Nagrywanie', working: 'Przetwarzanie…',
        blocked: 'Dostęp do mikrofonu jest zablokowany', nothing: 'Nic nie usłyszano, spróbuj ponownie', failed: 'Wprowadzanie głosowe jest teraz niedostępne' },
};

// The message field next to the closed widget (widget_configurations.teaser_input): its placeholder
// once the visitor clicks in (the owner's own chat placeholder wins), the send arrow and the hide button.
const TEASER_TEXT = {
  en: { placeholder: 'Write a message…', send: 'Send', hide: 'Close' },
  de: { placeholder: 'Nachricht schreiben…', send: 'Senden', hide: 'Schließen' },
  fr: { placeholder: 'Écrivez un message…', send: 'Envoyer', hide: 'Fermer' },
  it: { placeholder: 'Scrivi un messaggio…', send: 'Invia', hide: 'Chiudi' },
  es: { placeholder: 'Escribe un mensaje…', send: 'Enviar', hide: 'Cerrar' },
  pt: { placeholder: 'Escreva uma mensagem…', send: 'Enviar', hide: 'Fechar' },
  nl: { placeholder: 'Schrijf een bericht…', send: 'Versturen', hide: 'Sluiten' },
  pl: { placeholder: 'Napisz wiadomość…', send: 'Wyślij', hide: 'Zamknij' },
};

// Files and images in the chat (widget_configurations.attachments_enabled, Boost and up; backend
// controller/chat_attachments/): the paperclip, the files waiting above the field and what can go wrong, in the
// visitor's language. `notice` stands under the waiting files unless the owner wrote their own.
const FILE_TEXT = {
  en: { attach: 'Attach a photo or PDF', remove: 'Remove', uploading: 'Uploading…', image: 'Image', document: 'Document',
        notice: 'Files are read by AI to answer you. Please don’t send sensitive documents.',
        too_large: 'This file is too large.', unsupported_type: 'Only photos (JPEG, PNG, WebP) and PDF files.',
        too_many: 'Up to 3 files per message.', limit: 'Too many files for now. Please try again later.',
        off: 'Files can’t be sent here.', failed: 'Upload failed. Please try again.' },
  de: { attach: 'Foto oder PDF anhängen', remove: 'Entfernen', uploading: 'Wird hochgeladen…', image: 'Bild', document: 'Dokument',
        notice: 'Dateien werden von KI gelesen, um dir zu antworten. Bitte schick keine sensiblen Dokumente.',
        too_large: 'Diese Datei ist zu groß.', unsupported_type: 'Nur Fotos (JPEG, PNG, WebP) und PDF-Dateien.',
        too_many: 'Bis zu 3 Dateien pro Nachricht.', limit: 'Gerade zu viele Dateien. Bitte versuch es später noch einmal.',
        off: 'Hier können keine Dateien gesendet werden.', failed: 'Hochladen fehlgeschlagen. Bitte noch einmal versuchen.' },
  fr: { attach: 'Joindre une photo ou un PDF', remove: 'Retirer', uploading: 'Envoi…', image: 'Image', document: 'Document',
        notice: 'Les fichiers sont lus par une IA pour vous répondre. N’envoyez pas de documents sensibles.',
        too_large: 'Ce fichier est trop volumineux.', unsupported_type: 'Uniquement des photos (JPEG, PNG, WebP) et des PDF.',
        too_many: 'Jusqu’à 3 fichiers par message.', limit: 'Trop de fichiers pour le moment. Réessayez plus tard.',
        off: 'Impossible d’envoyer des fichiers ici.', failed: 'L’envoi a échoué. Veuillez réessayer.' },
  it: { attach: 'Allega foto o PDF', remove: 'Rimuovi', uploading: 'Caricamento…', image: 'Immagine', document: 'Documento',
        notice: 'I file vengono letti da un’IA per risponderti. Non inviare documenti sensibili.',
        too_large: 'Questo file è troppo grande.', unsupported_type: 'Solo foto (JPEG, PNG, WebP) e file PDF.',
        too_many: 'Fino a 3 file per messaggio.', limit: 'Troppi file per ora. Riprova più tardi.',
        off: 'Qui non è possibile inviare file.', failed: 'Caricamento non riuscito. Riprova.' },
  es: { attach: 'Adjuntar foto o PDF', remove: 'Quitar', uploading: 'Subiendo…', image: 'Imagen', document: 'Documento',
        notice: 'Una IA lee los archivos para responderte. No envíes documentos sensibles.',
        too_large: 'Este archivo es demasiado grande.', unsupported_type: 'Solo fotos (JPEG, PNG, WebP) y archivos PDF.',
        too_many: 'Hasta 3 archivos por mensaje.', limit: 'Demasiados archivos por ahora. Inténtalo más tarde.',
        off: 'Aquí no se pueden enviar archivos.', failed: 'La subida falló. Inténtalo de nuevo.' },
  pt: { attach: 'Anexar foto ou PDF', remove: 'Remover', uploading: 'A enviar…', image: 'Imagem', document: 'Documento',
        notice: 'Os ficheiros são lidos por IA para lhe responder. Não envie documentos sensíveis.',
        too_large: 'Este ficheiro é demasiado grande.', unsupported_type: 'Apenas fotos (JPEG, PNG, WebP) e ficheiros PDF.',
        too_many: 'Até 3 ficheiros por mensagem.', limit: 'Demasiados ficheiros por agora. Tente mais tarde.',
        off: 'Aqui não é possível enviar ficheiros.', failed: 'O envio falhou. Tente novamente.' },
  nl: { attach: 'Foto of pdf bijvoegen', remove: 'Verwijderen', uploading: 'Uploaden…', image: 'Afbeelding', document: 'Document',
        notice: 'Bestanden worden door AI gelezen om je te antwoorden. Stuur geen gevoelige documenten.',
        too_large: 'Dit bestand is te groot.', unsupported_type: 'Alleen foto’s (JPEG, PNG, WebP) en pdf-bestanden.',
        too_many: 'Maximaal 3 bestanden per bericht.', limit: 'Te veel bestanden op dit moment. Probeer het later opnieuw.',
        off: 'Hier kunnen geen bestanden worden verstuurd.', failed: 'Uploaden mislukt. Probeer het opnieuw.' },
  pl: { attach: 'Dołącz zdjęcie lub PDF', remove: 'Usuń', uploading: 'Przesyłanie…', image: 'Obraz', document: 'Dokument',
        notice: 'Pliki są odczytywane przez AI, aby ci odpowiedzieć. Nie wysyłaj poufnych dokumentów.',
        too_large: 'Ten plik jest za duży.', unsupported_type: 'Tylko zdjęcia (JPEG, PNG, WebP) i pliki PDF.',
        too_many: 'Maksymalnie 3 pliki w wiadomości.', limit: 'Za dużo plików. Spróbuj ponownie później.',
        off: 'Tutaj nie można wysyłać plików.', failed: 'Przesyłanie nie powiodło się. Spróbuj ponownie.' },
};
const FILE_MAX_PER_MESSAGE = 3;
const FILE_MAX_IMAGE_EDGE = 1600;      // the visitor's browser shrinks photos before the upload (the server does too)
const FILE_MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

// Recording needs a secure page, the MediaRecorder API and a page (or iframe) that may use the microphone; in-app
// browsers and iframes without allow="microphone" fail here, and then the microphone is simply not shown.
function voiceInputSupported() {
  try {
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return false;
    const policy = document.permissionsPolicy || document.featurePolicy;
    return !(policy && policy.allowsFeature && !policy.allowsFeature('microphone'));
  } catch {
    return false;
  }
}

// The visitor's first browser language the form knows, otherwise the page's <html lang>, otherwise English.
function resolveVisitorLanguage() {
  const pick = (code) => {
    const c = String(code || '').slice(0, 2).toLowerCase();
    return Object.prototype.hasOwnProperty.call(PRE_CHAT_TEXT, c) ? c : null;
  };
  const browser = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
  for (const code of browser) {
    const c = pick(code);
    if (c) return c;
  }
  return pick(document.documentElement && document.documentElement.lang) || 'en';
}

// The icon carries the customer's theme colour, but a pale brand would be
// invisible on the light strip, so darken it (hue intact) until it clears the
// WCAG 3:1 floor for non-text UI. Same "never unreadable" idea as the CTA above.
function deriveDisclosureIconColor(themeColorHex) {
  const stripBg = { r: 247, g: 247, b: 249 };
  const black = { r: 0, g: 0, b: 0 };
  const theme = _hexToRgb(themeColorHex);
  if (!theme) return '#4a4658';
  let c = theme;
  for (let t = 0.1; t <= 0.6 && _contrast(c, stripBg) < 3; t += 0.1) {
    c = _mix(theme, black, t);
  }
  return _rgbToHex(c);
}

(function bootstrap() {
  const POLL_INTERVAL = 200;
  const MAX_WAIT = 60000;
  let waited = 0;

  let started = false;

  // The Webflow App's reviewed release (widget.ultimo-bots.com/<version>/
  // ultimo-widget.js, applied by the App) owns a page it is on: this embed
  // then stays idle, so the two never run side by side (Webflow Marketplace:
  // legacy and replacement runtimes must not execute together). Measured
  // 30.10.2026: the Webflow sites that kept an old pasted embed next to the
  // App's script named the same agent in both. Decided once the page is
  // parsed, when every tag it carries is in the DOM.
  const HOSTED_RELEASE = /^https:\/\/widget\.ultimo-bots\.com\/\d+\.\d+\.\d+\/ultimo-widget\.js(?:[?#]|$)/;
  function hostedReleaseOnPage() {
    return Array.from(document.getElementsByTagName('script'))
      .some((s) => HOSTED_RELEASE.test(s.src || ''));
  }

  function startIfReady() {
    if (started) return true;
    if (document.readyState === 'loading') return false;
    if (hostedReleaseOnPage()) {
      started = true;
      console.info('Ultimo Bots: the hosted widget on this page takes over; this embed stays idle.');
      return true;
    }
    let container = document.getElementById('chat-widget-container');
    // Webflow hosted-script path: no pre-created container — build it from
    // the bot id found on our own <script> tag.
    if (!container && OWN_SCRIPT_BOT_ID && document.body) {
      container = document.createElement('div');
      container.id = 'chat-widget-container';
      container.setAttribute('data-user-id', OWN_SCRIPT_BOT_ID);
      document.body.appendChild(container);
    }
    if (container && container.getAttribute('data-user-id')) {
      started = true;
      // One widget per page. A page can carry this script twice (seen 07.12.2026 on a Wix site with two installs:
      // two embeds, both copies mounted on the first container): two stacked launchers, two pop-up sets, two
      // message fields. The first copy that starts wins; any later copy stays idle.
      if (window.__ultimoBotsEmbedStarted) {
        console.info('Ultimo Bots: the widget script is on this page more than once; this copy stays idle.');
        return true;
      }
      window.__ultimoBotsEmbedStarted = true;
      initializeChatWidget();
      return true;
    }
    return false;
  }

  const observer = new MutationObserver(() => {
    if (startIfReady()) observer.disconnect();
  });
  // A header-placed script executes before <body> exists — arm the observer
  // once it does (the DOMContentLoaded tryStart below covers startup then).
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      if (!started && document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
    });
  }

  function tryStart() {
    if (startIfReady()) return;
    if (waited < MAX_WAIT) {
      waited += POLL_INTERVAL;
      setTimeout(tryStart, POLL_INTERVAL);
    } else {
      console.error(`Chat widget bootstrap: container not found after ${MAX_WAIT / 1000}s`);
      observer.disconnect();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tryStart);
  } else {
    tryStart();
  }
})();

async function initializeChatWidget() {
  ['https://portal.ultimo-bots.com']
    .forEach(h => {
      if (!document.querySelector(`link[rel="preconnect"][href="${h}"]`)) {
        const l = document.createElement('link');
        l.rel = 'preconnect'; l.href = h; l.crossOrigin = ''; document.head.appendChild(l);
      }
    });
  let _linkTarget = '_self';

  function applyMarkedLinkRenderer() {
    if (typeof marked !== 'undefined' && marked.use) {
      marked.use({
        renderer: {
          link(...args) {
            let href, title, text;
            if (args.length === 1 && typeof args[0] === 'object' && args[0] !== null) {
              // marked v12+ passes a single token object
              ({ href, title, text } = args[0]);
            } else {
              // marked v11 passes positional args
              [href, title, text] = args;
            }
            const displayText = text || title || 'Link';
            const titleAttr = title ? ` title="${title}"` : '';
            const rel = _linkTarget === '_blank' ? ' rel="noopener noreferrer"' : '';
            return `<a href="${href}" target="${_linkTarget}"${rel}${titleAttr}>${displayText}</a>`;
          }
        }
      });
    }
  }

  // marked + DOMPurify ship inside the bundle (see the imports at the top of
  // this file) — configure them right away. The ensure*/load* functions stay
  // as no-ops because the message-render paths still await them.
  marked.setOptions({ gfm: true, breaks: true, headerIds: false });
  applyMarkedLinkRenderer();

  async function ensureMarked() { /* bundled — always ready */ }
  async function loadDompurify() { /* bundled — always ready */ }

  // Helper: markdown-parse + sanitise.
  function sanitizedMarkdown(text) {
    const html = (typeof marked !== 'undefined') ? marked.parse(text) : String(text || '');
    if (typeof DOMPurify !== 'undefined') {
      return DOMPurify.sanitize(html, { ADD_ATTR: ['target', 'rel'] });
    }
    // Fallback: escape everything if DOMPurify hasn't loaded yet.
    return html
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  const container = document.getElementById('chat-widget-container');
  if (!container) { console.error('Chat widget container not found'); return; }

  if (container.parentElement !== document.body) document.body.appendChild(container);

  Object.assign(container.style, {
    // Shopify's Dawn ships `a:empty, ul:empty, div:empty, … { display: none }`
    // in base.css, and every Dawn-derived theme inherits it. Our host has NO
    // light-DOM children (the whole widget lives in the Shadow DOM, which
    // :empty cannot see), so it matches `div:empty` and the entire widget is
    // hidden — silently: it still boots, fetches its config and builds the
    // Shadow DOM, so there is no error anywhere and every node just measures
    // 0x0. Diagnosed 2026-08-09 on a merchant's Dawn store.
    // An INLINE declaration outranks any normal author rule regardless of
    // specificity, which is all it takes. Deliberately NOT !important: a site
    // that hides the widget on purpose (`#chat-widget-container { display:
    // none !important }`) must keep winning over us.
    display: 'block',
    // WP Rocket adds content-visibility:auto to this empty host. That makes
    // its 0 x 0 box the containing block for the fixed launcher and chat,
    // placing them outside the viewport. Keep them relative to the viewport.
    contentVisibility: 'visible',
    position: 'fixed',
    top: '0',
    left: '0',
    width: '0',
    height: '0',
    zIndex: '2147483647',
    pointerEvents: 'none',
  });

  const botId = container.getAttribute('data-user-id');
  if (!botId) { console.error('User ID not found (data-user-id is missing)'); return; }

  const POPUP_KEY = `saicf-popup-seen-${botId}`;
  let   popUpSeen = sessionStorage.getItem(POPUP_KEY) === '1';

  function markPopUpSeen() {
    if (!popUpSeen) {
      popUpSeen = true;
      sessionStorage.setItem(POPUP_KEY, '1');
    }
  }

  if (!container.isConnected) {
    document.body.appendChild(container);
  }
  const shadowRoot = container.shadowRoot || container.attachShadow({ mode: 'open' });

  shadowRoot.host.setAttribute('lang', 'en');

  if (!document.getElementById('saicf-global-scroll-style')) {
    const globalScrollStyle = document.createElement('style');
    globalScrollStyle.id = 'saicf-global-scroll-style';
    globalScrollStyle.textContent = `
      body.no-scroll,
      html.no-scroll {
        overflow: hidden !important;
        position: fixed !important;
        inset: 0 !important;
        width: 100% !important;
        touch-action: none !important;
        overscroll-behavior: none !important;
      }
    `;
    document.head.appendChild(globalScrollStyle);
  }

  const styleTag = document.createElement('style');
  styleTag.textContent = `
    /**********************************************************
     * Embedded widget.css (now isolated to this Shadow DOM)
     **********************************************************/

    /* ───────── FULL ISOLATION: kill any inherited styles ───────── */
    :host {
      all: initial;
      box-sizing: border-box;
      font-family: var(--saicf-font-family, "DM Sans", sans-serif);
      z-index: 2147483647 !important;
      position: fixed !important;   /* 👈 add this */
      top: 0; left: 0; width: 0; height: 0;
      pointer-events: none;
    }

    .saicf-chat-window,
    .saicf-chat-widget-icon,
    .saicf-pop-up-container { pointer-events: auto; }

    /* keep border‑box for everything inside */
    :host *, :host *::before, :host *::after {
      box-sizing: inherit;
    }

    :host, .saicf-chat-window, .saicf-chat-window * {
      font-family: var(--saicf-font-family, "DM Sans", sans-serif) !important;
    }

    :host {
      --widget-size: 80px; /* fallback – will be overwritten by JS */
    }

    .saicf-chat-window p {
      line-height: 1.3 !important;
      font-size: 15px !important;
    }
    .saicf-chat-widget-icon {
      position: fixed;
      bottom: 20px;
      right: 20px;
      color: white;
      border-radius: 50%;
      width: 100px;
      height: 100px;
      display: flex;
      justify-content: center;
      align-items: center;
      cursor: pointer;
      box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
      font-size: 36px;
      z-index: 999998 !important;
    }
    /* Launcher faces: the normal face and the close chevron are stacked
       and cross-rotate when .saicf-icon-open is toggled (desktop only —
       on mobile the launcher is hidden while the chat is open). */
    .saicf-icon-face {
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100%;
      height: 100%;
      transition: transform 0.3s ease, opacity 0.3s ease;
    }
    .saicf-icon-close {
      position: absolute;
      inset: 0;
      display: flex;
      justify-content: center;
      align-items: center;
      opacity: 0;
      transform: rotate(-90deg);
      pointer-events: none;
      transition: transform 0.3s ease, opacity 0.3s ease;
    }
    .saicf-bubble { width: 62%; height: 62%; display: block; overflow: visible; margin-top: 2px; }
    .saicf-bubble-core, .saicf-bubble-dot, .saicf-bubble-hop { transform-box: fill-box; transform-origin: center; }
    .saicf-bubble-core { transition: transform .26s cubic-bezier(.22, 1, .36, 1), opacity .2s ease-out; }
    .saicf-bubble-dot {
      opacity: 0;
      transform: scale(.3);
      transition: transform .18s ease-in, opacity .14s ease-in;
    }
    @media (hover: hover) {
      .saicf-default-icon:not(.saicf-icon-open):hover .saicf-bubble-core { transform: scale(.55); opacity: 0; }
      .saicf-default-icon:not(.saicf-icon-open):hover .saicf-bubble-dot {
        opacity: 1;
        transform: none;
        transition: transform .32s cubic-bezier(.34, 1.56, .64, 1) .06s, opacity .16s ease-out .06s;
      }
      .saicf-default-icon:not(.saicf-icon-open):hover .saicf-bubble-hop { animation: saicf-bubble-hop .85s cubic-bezier(.45, 0, .3, 1) .16s 2 both; }
      .saicf-default-icon:not(.saicf-icon-open):hover .saicf-bubble-hop:nth-child(2) { animation-delay: .31s; }
      .saicf-default-icon:not(.saicf-icon-open):hover .saicf-bubble-hop:nth-child(3) { animation-delay: .46s; }
    }
    @keyframes saicf-bubble-hop {
      0%, 60%, 100% { transform: translateY(0); }
      30% { transform: translateY(-1.7px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .saicf-bubble-hop { animation: none !important; }
      .saicf-bubble-core, .saicf-bubble-dot { transition: opacity .2s ease !important; transform: none !important; }
    }
    .saicf-close-chev { width: 60%; height: 60%; display: block; overflow: visible; }
    .saicf-close-chev polyline { stroke-dasharray: 20 40; stroke-dashoffset: 0; }
    .saicf-close-hover-dip.saicf-chev-run .saicf-close-chev {
      animation: saicf-chev-dip .85s cubic-bezier(.45, 0, .3, 1) .08s 1 both;
    }
    .saicf-close-hover-draw.saicf-chev-run polyline {
      animation: saicf-chev-draw .7s cubic-bezier(.45, 0, .3, 1) .08s 1 both;
    }
    @keyframes saicf-chev-dip {
      0%, 100% { transform: translateY(0); }
      32% { transform: translateY(9%); }
      58% { transform: translateY(-2.5%); }
      78% { transform: translateY(1%); }
    }
    @keyframes saicf-chev-draw {
      /* once: both arms draw back a little towards the tip and out again; at least 70 % of the line stays visible
         (Robert 2026-12-08: the full run-out twice was too much) */
      0%, 100% { stroke-dasharray: 20 40; stroke-dashoffset: 0; }
      45% { stroke-dasharray: 14 40; stroke-dashoffset: -3; }
    }
    @media (prefers-reduced-motion: reduce) {
      .saicf-close-chev, .saicf-close-chev polyline { animation: none !important; }
      .saicf-close-chev { transition: opacity .2s ease; }
      .saicf-chat-widget-icon.saicf-icon-open:hover .saicf-close-chev { opacity: .72; }
    }
    .saicf-chat-widget-icon.saicf-icon-open .saicf-icon-face {
      opacity: 0;
      transform: rotate(90deg);
    }
    .saicf-chat-widget-icon.saicf-icon-open .saicf-icon-close {
      opacity: 1;
      transform: rotate(0deg);
    }
    .saicf-chat-title {
      font-size: 15px;
      font-weight: 700;
    }
    .saicf-chat-window {
      /* Single flush line for every row of the panel: header, notice strip,
         messages, quick replies, input. Change it here and the whole left and
         right edge moves together. Edge icons are aligned by their visible
         glyph (tight viewBox + ::after touch target), not by their icon box. */
      --saicf-gutter: 10px;
      position: fixed;
      bottom: 12px;
      right: 12px;
      width: 430px;
      height: 620px;
      background-color: transparent;
      border: none;
      border-radius: calc(16px * var(--saicf-rk, 1));
      /* Clip children to the rounded corners — the footer/input row has
         its own opaque background and would otherwise paint square
         bottom corners over the radius. */
      overflow: hidden;
      box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
      display: flex !important;
      flex-direction: column;
      z-index: 2147483647 !important;
      /* Desktop: fade in, in place above the launcher — no slide.
         (Mobile has its own fullscreen slide-up in the max-width media
         query, with !important.) 0.3s fits inside closeChat()'s 300ms
         display:none timeout so the fade-out isn't cut off. */
      opacity: 0;
      transition: opacity 0.3s ease;
    }
    .saicf-chat-window.show {
      opacity: 1;
    }
    .hidden {
      display: none !important;
    }
    .saicf-chat-header {
      color: white;
      padding: 10px var(--saicf-gutter);
      border-radius: calc(16px * var(--saicf-rk, 1)) calc(16px * var(--saicf-rk, 1)) 0px 0px;
      display: flex;
      flex-direction: column;
    }
    .saicf-chat-header-title {
      display: flex;
      justify-content: space-between;
      align-items: center;
      /* The 30px logo is what gives the header its height; without a logo the
         title text alone (~18px) made the bar visibly flatter. Reserve the
         logo height so the header is identical with and without one. */
      min-height: 30px;
    }
    .saicf-logo-message-container {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .saicf-agent-bar {
      display: none;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 8px var(--saicf-gutter);
      padding-top: 0px;
      background-color: rgba(0, 0, 0, 0.08);
      color: inherit;
      font-size: 12px;
      line-height: 1.3;
      text-align: center;
      margin-top: -8px;
    }
    .saicf-agent-bar.is-visible {
      display: flex;
    }
    .saicf-agent-bar-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background-color: #22c55e;
      box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.6);
      animation: saicfAgentBarPulse 2s ease-out infinite;
      flex-shrink: 0;
      align-self: center;
      position: relative;
      top: -1px;
    }
    @keyframes saicfAgentBarPulse {
      0%   { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.55); }
      70%  { box-shadow: 0 0 0 6px rgba(34, 197, 94, 0); }
      100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0); }
    }
    .saicf-agent-bar-text {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      opacity: 0.95;
    }
    .saicf-agent-bar-name {
      font-weight: 600;
    }
    /* AI disclosure strip — EU AI Act Art. 50(1). Neutral by design: the chat
       body is always white, so fixed colours stay legible under every customer
       theme. Only the icon picks up theme_color, guarded for contrast. */
    .saicf-ai-disclosure {
      display: flex;
      align-items: center;
      gap: 8px;
      /* Fixed height + hairline via inset shadow (not border) so the content
         box is exactly 36px: icon (14px) and dismiss (10px) land on integer
         offsets around the one shared 18px centerline. min-height + padding
         made the centering dependent on text wrapping and half-pixels.
         flex-shrink 0 is LOAD-BEARING: the chat window is a fixed-height
         flex column, and without it the strip gets squeezed flat as soon as
         the content column is taller than the window. */
      flex: 0 0 auto;
      height: 36px;
      min-height: 36px;
      padding: 0 var(--saicf-gutter);
      background-color: #f7f7f9;
      box-shadow: inset 0 -1px 0 #e9e8ee;
      color: #4a4658;
      font-size: 13px;
    }
    .saicf-ai-disclosure-icon {
      display: block;
      width: 14px;
      height: 14px;
      flex: 0 0 auto;
      /* No vertical nudge: pixel measurement (pixel_truth.mjs) showed plain
         flex centering puts icon, text mass and dismiss within 0.05px for
         both Roboto and DM Sans. Do not add font-metric "corrections" here —
         that experiment made it visibly worse twice. */
    }
    .saicf-ai-disclosure-text {
      min-width: 0;
      line-height: 1.35;
      /* long translations on narrow screens stay one line instead of pushing
         the row taller and off the centerline */
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .saicf-ai-disclosure-dismiss {
      /* flex item on the same centerline as icon and text — absolute
         positioning gave it a second, subtly different centering mechanism */
      position: relative;
      margin-left: auto;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 10px;
      height: 10px;
      flex: 0 0 auto;
      padding: 0;
      border: none;
      background: none;
      color: #8a8698;
      cursor: pointer;
      outline: none;
    }
    /* box is the glyph so the cross lands on the gutter; the touch target is
       given back here instead of by padding, which would break the alignment */
    .saicf-ai-disclosure-dismiss::after {
      content: "";
      position: absolute;
      inset: -10px;
    }
    .saicf-ai-disclosure-dismiss svg {
      display: block;
      width: 10px;
      height: 10px;
      fill: currentColor;
    }
    .saicf-ai-disclosure-dismiss:hover {
      color: #4a4658;
    }
    .saicf-ai-disclosure-dismiss:focus-visible {
      outline: 2px solid #4a4658;
      outline-offset: 2px;
    }
    .saicf-close-btn {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      border: none;
      color: rgb(218, 43, 43);
      margin: 0;
      padding: 0;
      outline: none;
      cursor: pointer;
    }
    /* The button box equals the visible cross (the icon carries a tight
       viewBox), so the glyph sits exactly on the gutter. Padding would push it
       inward, so the touch target is restored with a transparent overlay. */
    .saicf-close-btn svg {
      /* 16.5px = the visible size of the old 32px icon box (264/512 glyph
         at uniform scale). Same glyph on screen, box now equals it. */
      display: block;
      width: 16.5px;
      height: 16.5px;
      fill: currentColor;
    }
    .saicf-close-btn::after {
      content: "";
      position: absolute;
      /* 8px sideways is exactly half the header-actions gap, so this target
         never overlaps the one of the button next to it */
      inset: -10px -8px;
    }
    .saicf-close-chat-widget-icon {
      cursor: pointer;
      transition: opacity 0.4s ease, transform 0.4s ease;
    }
    .saicf-close-chat-widget-icon .fa-xmark,
    .saicf-close-chat-widget-icon svg {
      font-size: 1.6rem;   /* or whatever looks right */
    }
    .saicf-close-chat-widget-icon:hover {
      transform: scale(1.05);
    }
    .saicf-chat-body-wrapper {
      position: relative;
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .saicf-chat-body {
      flex: 1;
      padding: 0 var(--saicf-gutter) 8px;
      overflow-y: auto;
      overflow-anchor: none;
      /* Reaching the top/bottom of the chat must never scroll the HOST page
         (the widget embeds on customer sites). */
      overscroll-behavior: contain;
      display: flex;
      flex-direction: column;
      background-color: white;
      position: relative;
    }
    /* ── Thin, unobtrusive scrollbar ──
       Two mutually exclusive paths (per spec, standard props disable the
       webkit pseudo-element styling wherever both are supported):
       1. Standard CSS Scrollbars (Firefox, Chromium 121+, Safari 18.2+):
          thin native bar, translucent thumb, no track.
       2. Older Chromium/WebKit (embedded webviews): webkit pseudo-elements.
       iOS/Android overlay scrollbars are already thin + auto-hiding and
       ignore most of this — nothing breaks there. */
    .saicf-chat-body,
    .saicf-chat-input {
      scrollbar-width: thin;
      scrollbar-color: rgba(0, 0, 0, 0.22) transparent;
    }
    @supports not (scrollbar-width: thin) {
      .saicf-chat-body::-webkit-scrollbar,
      .saicf-chat-input::-webkit-scrollbar {
        width: 6px;
      }
      .saicf-chat-body::-webkit-scrollbar-track,
      .saicf-chat-input::-webkit-scrollbar-track {
        background: transparent;
      }
      .saicf-chat-body::-webkit-scrollbar-thumb,
      .saicf-chat-input::-webkit-scrollbar-thumb {
        background: rgba(0, 0, 0, 0.22);
        border-radius: 8px;
      }
      .saicf-chat-body::-webkit-scrollbar-thumb:hover,
      .saicf-chat-input::-webkit-scrollbar-thumb:hover {
        background: rgba(0, 0, 0, 0.35);
      }
    }
    .saicf-scroll-to-bottom-btn {
      position: absolute;
      bottom: 8px;
      left: 50%;
      transform: translateX(-50%);
      width: 32px;
      height: 32px;
      border-radius: calc(50% * var(--saicf-rk, 1));
      border: 1px solid #e0e0e0;
      background: #fff;
      color: #555;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 6px rgba(0,0,0,0.15);
      z-index: 10;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.25s ease, background-color 0.2s;
      padding: 0;
      margin: 0;
      outline: none;
    }
    .saicf-scroll-to-bottom-btn.visible {
      opacity: 1;
      pointer-events: auto;
    }
    .saicf-scroll-to-bottom-btn:hover {
      background-color: #f5f5f5;
    }
    .saicf-chat-footer {
      display: flex;
      flex-direction: column;
      // padding: 10px;
      background-color: white;
      gap: 8px;
    }
    .saicf-powered-by {
      display: flex;
      justify-content: center;
    }
    .saicf-powered-by-text {
      font-size: 10px;
      color: rgb(146, 146, 146);
      cursor: pointer;
      text-decoration: underline;
    }
    .saicf-powered-by-text.saicf-powered-by-text--custom {
      cursor: default;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      line-height: 14px;
    }
    /* linked (custom_branding_url): the whole line opens the customer's site */
    a.saicf-powered-by-text--custom { cursor: pointer; color: rgb(146, 146, 146); }
    a.saicf-powered-by-text--custom:hover .saicf-powered-by-label { text-decoration: underline; }
    a.saicf-powered-by-text--custom:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 2px; }
    .saicf-powered-by-logo {
      display: block;
      height: 14px;
      width: auto;
      max-width: 112px;
      object-fit: contain;
    }
    .saicf-input-send-container {
      display: flex;
      border-top: 1px solid #f1f1f1;
      padding: 10px var(--saicf-gutter);
      background-color: #fafafa;
      align-items: flex-end;
    }
    .saicf-chat-footer textarea {
      flex: 1 !important;
      padding: 10px !important;
      border: 1px solid #ccc !important;
      border-radius: calc(8px * var(--saicf-rk, 1)) !important;
      outline: none !important;
      font-size: 16px !important;
      font-family: inherit !important;
      resize: none !important;
      line-height: 24px !important;
      max-height: 140px !important;
      overflow-y: hidden !important;
      box-sizing: border-box !important;
    }
    .saicf-chat-footer textarea.has-overflow {
      overflow-y: auto !important;
    }
    /* Scoped to the send-message button (input row) so it doesn't leak
       onto other buttons inside the footer (e.g. the inline live-agent
       CTA above the predefined-question chips). */
    .saicf-input-send-container button {
      display: flex;
      align-items: center;
      margin-left: 6px;
      padding-left: 15px;
      padding-right: 15px;
      color: white;
      border: none;
      border-radius: calc(10px * var(--saicf-rk, 1));
      cursor: pointer;
      transition: background-color 0.4s ease, transform 0.2s ease;
      height: 44px;
      min-height: 44px;
      align-self: flex-end;
    }
    .saicf-input-send-container button:hover {
      background-color: #0595d3;
      transform: translateY(-1.5px);
    }
    /* Voice input: the microphone inside the input field on the right, and the bar that takes the row's place while
       recording (cancel, the live wave, done). The field's frame moves to a wrapper (an inset shadow, so the height
       stays 44px), the textarea keeps a transparent border; a long text scrolls left of the microphone. */
    .saicf-input-field {
      flex: 1;
      display: flex;
      align-items: flex-end;
      min-width: 0;
      border-radius: calc(8px * var(--saicf-rk, 1));
      background: #fff;
      box-shadow: inset 0 0 0 1px #ccc;
    }
    .saicf-input-field:has(> textarea:disabled) { background: #f5f5f5; }
    .saicf-chat-footer .saicf-input-field textarea,
    .saicf-chat-footer .saicf-input-field textarea:disabled {
      min-width: 0 !important;
      padding-right: 2px !important;
      border-color: transparent !important;
      background: transparent !important;
    }
    .saicf-input-send-container button.saicf-mic-btn {
      flex: 0 0 auto;
      justify-content: center;
      width: 36px;
      height: 36px;
      min-height: 36px;
      margin: 0 4px 4px 0;
      padding: 0;
      border-radius: calc(50% * var(--saicf-rk, 1));
      background: transparent;
      color: #6b6b76;
    }
    .saicf-input-send-container button.saicf-mic-btn:hover {
      background-color: #f0f0f3 !important;
      color: #2b2b33;
      transform: none;
    }
    .saicf-mic-btn svg { width: 20px; height: 20px; }
    .saicf-input-send-container button.saicf-attach-btn { margin-right: 0; }
    /* Files waiting above the field (chat_attachments): a small chip each, then the note */
    .saicf-file-tray { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 12px 6px; }
    .saicf-file-tray[hidden] { display: none; }
    .saicf-file-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 200px; padding: 3px 4px 3px 3px;
      border: 1px solid #e2e2e8; border-radius: calc(10px * var(--saicf-rk, 1)); background: #fff; font-size: 12px; color: #2b2b33; pointer-events: auto; }
    .saicf-file-chip img, .saicf-file-chip .saicf-file-doc { width: 34px; height: 34px; border-radius: calc(7px * var(--saicf-rk, 1)); object-fit: cover;
      flex: 0 0 auto; }
    .saicf-file-chip .saicf-file-doc { display: inline-flex; align-items: center; justify-content: center; background: #f0f0f3;
      color: #5b5b66; font-weight: 700; font-size: 10px; }
    .saicf-file-chip span.saicf-file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .saicf-file-chip.is-uploading { opacity: .65; }
    .saicf-file-chip.is-error { border-color: #f0b4b4; color: #a32020; }
    .saicf-file-chip button { border: none; background: transparent; color: #6b6b76; cursor: pointer; font-size: 16px;
      line-height: 1; padding: 0 4px; height: auto; min-height: 0; }
    .saicf-file-chip button:hover { color: #2b2b33; transform: none; background: transparent !important; }
    .saicf-file-note { flex-basis: 100%; font-size: 11px; color: #75757f; line-height: 1.35; }
    .saicf-sent-files { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin-bottom: 4px; }
    .saicf-sent-files img { width: 120px; height: 90px; object-fit: cover; border-radius: calc(10px * var(--saicf-rk, 1)); display: block; }
    .saicf-sent-files .saicf-sent-doc { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px;
      border-radius: calc(10px * var(--saicf-rk, 1)); background: rgba(255,255,255,.22); font-size: 13px; }
    .saicf-chat-window.saicf-drop-active .saicf-chat-footer { box-shadow: inset 0 0 0 2px #8a8a96; }
    .saicf-mic-btn[disabled] { opacity: .45; cursor: not-allowed; }
    .saicf-recording > .saicf-input-field,
    .saicf-recording > .saicf-send-message { display: none !important; }
    .saicf-voice-bar {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      height: 44px;
      padding: 0 4px;
      border: 1px solid #ccc;
      border-radius: calc(8px * var(--saicf-rk, 1));
      background: #fff;
      box-sizing: border-box;
    }
    .saicf-voice-bar[hidden] { display: none; }
    .saicf-input-send-container .saicf-voice-bar button {
      flex: 0 0 auto;
      justify-content: center;
      align-self: center;
      width: 34px;
      height: 34px;
      min-height: 34px;
      margin: 0;
      padding: 0;
      border-radius: calc(50% * var(--saicf-rk, 1));
    }
    .saicf-input-send-container .saicf-voice-bar button:hover { transform: none; }
    .saicf-input-send-container button.saicf-voice-cancel { background: #f0f0f3; color: #4a4a55; }
    .saicf-input-send-container button.saicf-voice-cancel:hover { background-color: #e4e4ea !important; }
    .saicf-voice-bar button svg { width: 16px; height: 16px; }
    .saicf-voice-wave { flex: 1; min-width: 0; height: 28px; }
    .saicf-voice-status {
      position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;
    }
    .saicf-voice-bar.is-busy .saicf-voice-wave { opacity: .3; }
    .saicf-voice-bar.is-busy .saicf-voice-status {
      position: static; width: auto; height: auto; clip: auto; color: #666; font-size: 13px;
    }
    .saicf-voice-bar.is-busy .saicf-voice-done svg { display: none; }
    .saicf-voice-bar.is-busy .saicf-voice-done::after {
      content: '';
      width: 14px;
      height: 14px;
      border: 2px solid rgba(255, 255, 255, .45);
      border-top-color: #fff;
      border-radius: 50%;
      animation: saicf-voice-spin .8s linear infinite;
    }
    @keyframes saicf-voice-spin { to { transform: rotate(360deg); } }
    .saicf-message-row {
      display: flex;
      align-items: flex-start;
      gap: 0px;
      margin: 6px 0;
    }
    .saicf-message-row.user {
      flex-direction: column;
      align-items: flex-end;
      justify-content: flex-end;
    }
    .saicf-message-row.user .saicf-widget-message {
      margin-left: auto;
    }
    .saicf-message-avatar {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background-size: cover;
      background-position: center;
      background-color: rgba(0,0,0,0.05);
      border: 1px solid rgba(0,0,0,0.08);
      flex-shrink: 0;
      margin-top: 7px;
    }

    .saicf-widget-message {
      max-width: 80%;
      margin: 5px 0;
      padding: 5px;
      border-radius: calc(10px * var(--saicf-rk, 1));
      display: inline-block;
    }
    /* Bot and agent bubbles are white on white, so their padding is pure
       inset. With an avatar in front the text is meant to be indented, but
       without one the first line has to start on the gutter like every other
       row, so drop the left padding in that case only. */
    .saicf-message-row.bot > .saicf-widget-message:first-child,
    .saicf-message-row.agent > .saicf-widget-message:first-child {
      padding-left: 0;
    }
    .saicf-message-row.bot .saicf-widget-message {
      max-width: calc(100% - 48px);
    }
    .saicf-message-row.agent .saicf-widget-message {
      max-width: calc(100% - 48px);
    }
    .saicf-message-row.agent .saicf-message-avatar {
      background-color: transparent;
      border: none;
    }
    .widget-user-message {
      align-self: flex-end !important;
      color: white !important;
      border-radius: calc(8px * var(--saicf-rk, 1)) !important;
      padding: 8px !important;
      font-size: 15px !important;
      position: relative;
    }
    .saicf-msg-tick {
      display: block;
      align-self: flex-end;
      font-size: 10px;
      line-height: 1;
      opacity: 0.75;
      margin-top: 2px;
      margin-right: 2px;
      color: #9ca3af;
      letter-spacing: -1px;
    }
    .saicf-msg-tick.read {
      color: #0ea5e9;
      opacity: 1;
    }
    .widget-bot-message {
      align-self: flex-start !important;
      background-color: #ffffff !important;
      color: rgb(43, 43, 43) !important;
      border-radius: calc(8px * var(--saicf-rk, 1));
      font-size: 15px !important;
    }
    /* Headings inside bot bubbles: same size as paragraph */
    .widget-bot-message h1,
    .widget-bot-message h2,
    .widget-bot-message h3,
    .widget-bot-message h4,
    .widget-bot-message h5,
    .widget-bot-message h6 {
      font-size: 1em !important;
      line-height: inherit !important;
      margin: 0 0 .9em !important;
    }
    .widget-bot-message strong {
      color: rgb(57, 57, 57);
    }
    .widget-bot-message ul li:not(:last-child) {
      margin-bottom: 6px;
    }
    .widget-user-message > :first-child,
    .widget-bot-message > :first-child {
      margin-top: 0;
    }
    .widget-user-message > :last-child,
    .widget-bot-message > :last-child {
      margin-bottom: 0;
    }
    /* Agent messages – same style as bot */
    .widget-agent-message {
      align-self: flex-start !important;
      background-color: #ffffff !important;
      color: rgb(43, 43, 43) !important;
      border-radius: calc(8px * var(--saicf-rk, 1));
      font-size: 15px !important;
    }
    .widget-agent-message h1,
    .widget-agent-message h2,
    .widget-agent-message h3,
    .widget-agent-message h4,
    .widget-agent-message h5,
    .widget-agent-message h6 {
      font-size: 1em !important;
      line-height: inherit !important;
      margin: 0 0 .9em !important;
    }
    .widget-agent-message strong {
      color: rgb(57, 57, 57);
    }
    .widget-agent-message ul li:not(:last-child) {
      margin-bottom: 6px;
    }
    .widget-agent-message > :first-child {
      margin-top: 0;
    }
    .widget-agent-message > :last-child {
      margin-bottom: 0;
    }
    /* System notice (agent joined / left) */
    @keyframes saicf-notice-in {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes saicf-pulse-dot {
      0%, 80%, 100% { opacity: .25; transform: scale(.7); }
      40% { opacity: 1; transform: scale(1.1); }
    }
    .saicf-system-notice {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin: 8px 0;
      animation: saicf-notice-in .35s ease-out;
    }
    .saicf-system-notice-text {
      background: #f0f0f0;
      color: #666;
      font-size: 12px;
      padding: 4px 12px;
      border-radius: calc(12px * var(--saicf-rk, 1));
      display: inline-flex;
      align-items: center;
      gap: 6px;
      text-align: center;
      max-width: 100%;
    }
    /* Pill that carries a button: becomes a centred column so the button sits
       on its own line under the text + dots, inside the same grey container. */
    .saicf-system-notice-text.has-action {
      flex-direction: column;
      gap: 8px;
      padding: 8px 14px;
      border-radius: calc(14px * var(--saicf-rk, 1));
    }
    /* Inner row holding the text and the waiting dots. */
    .saicf-notice-line {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .saicf-waiting-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #888;
      display: inline-block;
      animation: saicf-pulse-dot 1.2s ease-in-out infinite;
    }
    .saicf-waiting-dot:nth-child(2) { animation-delay: .2s; }
    .saicf-waiting-dot:nth-child(3) { animation-delay: .4s; }
    /* Lives inside .saicf-system-notice-text. Border is lighter than the old
       standalone version because it now sits on #f0f0f0, not on white.
       line-height carries the height so the pill does not grow. */
    .saicf-cancel-request {
      background: #fff;
      border: 1px solid #d5d5d5;
      color: #666;
      font-size: 11px;
      line-height: 19px;
      padding: 0 16px;
      border-radius: calc(10px * var(--saicf-rk, 1));
      cursor: pointer;
      flex-shrink: 0;
      white-space: nowrap;
      transition: background .2s, color .2s, border-color .2s;
    }
    .saicf-cancel-request:hover {
      background: #e8e8e8;
      border-color: #bbb;
      color: #333;
    }
    .saicf-confirm-overlay {
      position: absolute;
      inset: 0;
      background: rgba(0,0,0,.35);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2147483647;
      animation: saicf-notice-in .2s ease-out;
    }
    .saicf-confirm-box {
      background: #fff;
      border-radius: calc(14px * var(--saicf-rk, 1));
      padding: 20px 24px;
      max-width: 280px;
      width: 85%;
      box-shadow: 0 8px 32px rgba(0,0,0,.2);
      text-align: center;
    }
    .saicf-confirm-box p {
      margin: 0 0 16px;
      font-size: 14px;
      color: #333;
      line-height: 1.4;
    }
    .saicf-confirm-actions {
      display: flex;
      gap: 10px;
      justify-content: center;
    }
    .saicf-confirm-actions button {
      flex: 1;
      padding: 8px 0;
      border-radius: calc(8px * var(--saicf-rk, 1));
      border: none;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: background .15s;
    }
    .saicf-confirm-cancel {
      background: #f0f0f0;
      color: #555;
    }
    .saicf-confirm-cancel:hover { background: #e0e0e0; }
    .saicf-confirm-ok {
      background: #e53935;
      color: #fff;
    }
    .saicf-confirm-ok:hover { background: #c62828; }
    /* Headings inside user bubbles: same size as paragraph */
    .widget-user-message h1,
    .widget-user-message h2,
    .widget-user-message h3,
    .widget-user-message h4,
    .widget-user-message h5,
    .widget-user-message h6 {
      font-size: 1em !important;
      line-height: inherit !important;
      margin: 0 0 .9em !important;
    }
    .saicf-widget-send-icon {
      font-size: 18px;
      font-style: normal;
    }
    .saicf-loading-row {
      display: flex;
      justify-content: flex-start;
      margin: 6px 0;
    }
    .saicf-loading-dots {
      display: flex;
      justify-content: left;
      align-items: center;
      height: 40px;
      margin-top: 10px;
      margin-bottom: 5px;
    }
    .saicf-loading-dots div {
      width: 8px;
      height: 8px;
      margin: 0 4px;
      border-radius: 50%;
      animation: loading 0.6s infinite alternate;
    }
    @keyframes loading {
      to {
        opacity: 0.3;
        transform: translateY(-8px);
      }
    }
    .saicf-loading-dots div:nth-child(2) {
      animation-delay: 0.2s;
    }
    .saicf-loading-dots div:nth-child(3) {
      animation-delay: 0.4s;
    }
    /* ── Agent activity timeline (SSE "status" events, Perplexity-style) ──
       Ported 1:1 from the portal chat modal (chatModal.css .chat-status-*).
       Rendered as a bot-message row (avatar + bubble) from the first frame
       after send — replaces the loading dots on the AI path. Rules:
       - fixed 26px row height, rows never wrap (details ellipsize) -> the
         block only grows by exact row increments the spacer absorbs;
       - completed rows check off in place; only the last row pulses;
       - on answer start the bubble fades as ONE piece, then folds shut
         while already invisible (the avatar sits OUTSIDE it and never
         moves); the answer is buffered during the fade and then TYPED
         from its first word by the reveal loop.
       Accent color rides --saicf-status-rgb (set from theme_color in the
       themed CSS block, fallback = portal purple). */
    /* Geometry mirrors .saicf-message-row / .saicf-widget-message EXACTLY so
       the first step sits on the same baseline as the avatar, the welcome
       message and the answer that replaces it: row margin 6px + timeline
       margin 7px + half a 26px row = 20px, which is the avatar's centre
       (margin-top 7px + half of 24px+2px border). */
    .saicf-status-row {
      display: flex;
      flex-direction: row;
      align-items: flex-start;
      gap: 0px;
      margin: 6px 0;
      animation: saicf-status-bubble-in 0.28s cubic-bezier(0.25, 0.9, 0.3, 1);
    }
    @keyframes saicf-status-bubble-in {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: none; }
    }
    .saicf-status-timeline {
      display: flex;
      flex-direction: column;
      background: #fff;
      border-radius: calc(10px * var(--saicf-rk, 1));
      margin: 7px 0;
      padding: 0 5px;
      max-width: calc(100% - 48px);
      max-height: 280px;
      overflow: hidden;
    }
    /* No avatar in front -> flush with the gutter, exactly like a bot bubble
       (.saicf-message-row.bot > .saicf-widget-message:first-child). */
    .saicf-status-row > .saicf-status-timeline:first-child {
      padding-left: 0;
    }
    .saicf-status-timeline.collapsing {
      max-height: 0;
      margin-top: 0;
      margin-bottom: 0;
      opacity: 0;
      transition: opacity 0.24s ease,
                  max-height 0.2s ease 0.24s, margin 0.2s ease 0.24s;
    }
    .saicf-status-step {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 26px;
      flex-shrink: 0;
      font-size: 13px;
      color: #6b6b76;
      white-space: nowrap;
      overflow: hidden;
      /* Entry animates OPACITY/TRANSFORM ONLY — never height. An animated
         height desynchronizes the spacer (it measures 0px at insert, the row
         then grows unwatched, the next recalc snaps back) and the scrollbar
         thumb dances through every status update. Fixed 26px from the first
         frame keeps every measurement deterministic. */
      animation: saicf-status-row-in 0.2s ease;
    }
    @keyframes saicf-status-row-in {
      from { opacity: 0; transform: translateY(-4px); }
      to   { opacity: 1; transform: none; }
    }
    .saicf-status-icon {
      width: 15px;
      height: 15px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: rgb(var(--saicf-status-rgb, 86, 22, 234));
      flex-shrink: 0;
    }
    .saicf-status-icon svg {
      animation: saicf-status-check-pop 0.22s cubic-bezier(0.3, 1.4, 0.5, 1);
    }
    @keyframes saicf-status-check-pop {
      from { transform: scale(0.4); opacity: 0; }
      to   { transform: scale(1); opacity: 1; }
    }
    .saicf-status-step.done {
      color: #9a9aa5;
    }
    .saicf-status-step.done .saicf-status-icon {
      opacity: 0.6;
    }
    .saicf-status-step.active .saicf-status-label {
      background: linear-gradient(90deg, #55555e 0%, #55555e 40%, rgba(var(--saicf-status-rgb, 86, 22, 234), 0.45) 50%, #55555e 60%, #55555e 100%);
      background-size: 200% 100%;
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
      animation: saicf-status-shimmer 1.6s linear infinite;
    }
    @keyframes saicf-status-shimmer {
      from { background-position: 200% 0; }
      to   { background-position: 0% 0; }
    }
    .saicf-status-pulse {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: rgb(var(--saicf-status-rgb, 86, 22, 234));
      box-shadow: 0 0 0 0 rgba(var(--saicf-status-rgb, 86, 22, 234), 0.35);
      animation: saicf-status-pulse 1.2s ease-in-out infinite;
    }
    @keyframes saicf-status-pulse {
      0%   { transform: scale(0.8); box-shadow: 0 0 0 0 rgba(var(--saicf-status-rgb, 86, 22, 234), 0.35); }
      55%  { transform: scale(1);   box-shadow: 0 0 0 5px rgba(var(--saicf-status-rgb, 86, 22, 234), 0); }
      100% { transform: scale(0.8); box-shadow: 0 0 0 0 rgba(var(--saicf-status-rgb, 86, 22, 234), 0); }
    }
    .saicf-status-detail {
      font-size: 12.5px;
      font-style: italic;
      color: #8a8a95;
      margin-left: 2px;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .saicf-status-step.active .saicf-status-detail {
      color: #75758a;
    }
    .saicf-chat-widget-icon.align-left {
      left: 25px !important;
      right: auto !important;
    }
    .saicf-chat-widget-icon.elevated {
      bottom: 70px !important;
    }
    .saicf-chat-window.align-left {
      left: 20px !important;
      right: auto !important;
    }
    .saicf-chat-window.elevated {
      bottom: 12px !important;
    }
    .saicf-widget-message table {
      border-collapse: separate;
      border-spacing: 0px;
      margin-top: 15px;
      margin-bottom: 15px;
      width: 100%;
      overflow: auto;
    }
    .saicf-widget-message th, .saicf-widget-message td {
      border: 1px solid rgba(0, 0, 0, 0.08);
      padding: .35rem .50rem;
      text-align: left;
      font-size: 14px;
    }
    .saicf-widget-message th {
      color: #000000;
      background-color: rgba(0, 0, 0, 0.06);
      border-right: 0;
      padding: .5rem .50rem;
      border-bottom: none;
    }
    .saicf-widget-message th:last-child {
      border-right: 1px solid rgba(0, 0, 0, 0.08);
    }
    .saicf-widget-message td {
      border-bottom: 0px solid rgba(0, 0, 0, 0.08);
      border-right: 0px solid rgba(0, 0, 0, 0.08);
    }
    .saicf-widget-message td:last-child {
      border-right: 1px solid rgba(0, 0, 0, 0.08);
    }
    .saicf-widget-message tr:first-child th:first-child {
      border-top-left-radius: 8px;
    }
    .saicf-widget-message tr:first-child th:last-child {
      border-top-right-radius: 8px;
    }
    .saicf-widget-message tr:last-child td:first-child {
      border-bottom-left-radius: 8px;
    }
    .saicf-widget-message tr:last-child td:last-child {
      border-bottom-right-radius: 8px;
    }
    .saicf-widget-message tr:last-child td {
      border-bottom: 1px solid rgba(0, 0, 0, 0.08);
    }

    /**********************************************************
     * Pop-up message styles
     **********************************************************/
    /* Same look as the question cards of the message field (teaser_input): white cards, corners from the widget's
       corner setting (up to 22 px), 8 px between everything, the same shadow, hairline, grey X and entrance. */
    .saicf-pop-up-container {
      position: fixed;
      right: 20px;
      bottom: calc(28px + var(--widget-size));
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
      max-width: min(320px, calc(100vw - 40px));
      z-index: 999999;
      font-family: var(--saicf-font-family, "DM Sans", sans-serif);
    }
    .saicf-pop-up-container.hidden {
      pointer-events: none;
    }
    .saicf-pop-up-container.align-left {
      left: 25px !important;
      right: auto !important;
    }

    .saicf-pop-up-container.elevated {
      bottom: calc(78px + var(--widget-size));   /* elevated launcher + 8 px gap */
    }

    .saicf-pop-up-message {
      padding: 10px 18px;
      border: 1px solid rgba(0, 0, 0, .06);
      border-radius: min(22px, calc(var(--saicf-teaser-r, 50) * .6px));
      background: #fff;
      box-shadow: rgba(0, 0, 0, .16) 0 1px 3px -1px, rgba(0, 0, 0, .14) 0 4px 12px -3px, rgba(0, 0, 0, .08) 0 12px 32px -6px;
      color: #111;
      font: 400 14px/1.5 var(--saicf-font-family, "DM Sans", sans-serif);
      text-align: left;
      overflow-wrap: anywhere;
      cursor: pointer;
      opacity: 0;
      transform: translateY(8px);
      transition: opacity .22s ease-out, transform .22s ease-out, background-color .15s ease;
    }
    .saicf-pop-up-message.show { opacity: 1; transform: none; }
    .saicf-pop-up-message:hover { background: #f5f5f5; }
    /* the X: on the stack's outer edge (left; right when the launcher is on the left), 8 px above the top card */
    .saicf-pop-up-close {
      align-self: flex-start;
      flex: none;
      width: 24px;
      height: 24px;
      margin: 0;
      padding: 0;
      border: 0;
      outline: none;
      border-radius: calc(var(--saicf-teaser-r, 50) * .24px);
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgb(240, 240, 240);
      color: rgb(110, 110, 110);
      cursor: pointer;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: background-color .15s ease;
    }
    .saicf-pop-up-container.align-left .saicf-pop-up-close { align-self: flex-end; }
    .saicf-pop-up-close svg { width: 12px; height: 12px; display: block; flex: none; }
    .saicf-pop-up-close:hover, .saicf-pop-up-close:focus-visible { background: rgb(227, 227, 227); color: #111; }
    .saicf-pop-up-close.show {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
      animation: saicf-pop-up-x-in .22s ease-out both;
    }
    @keyframes saicf-pop-up-x-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) {
      .saicf-pop-up-message { transition: none; transform: none; }
      .saicf-pop-up-close.show { animation: none; }
    }

    /* ───────── Unread-agent badge on the minimized chat icon ───────── */
    /* Like text.com (Robert 2026-12-08): a red circle with a white bold number at the launcher's top-right (top-left
       for a launcher on the left), about 38 % of the launcher, ringed in the page colour so it looks cut out, and far
       enough out that it keeps a clear gap to the icon. One vector SVG (ring, circle, number), so it stays sharp at any
       zoom; layoutUnreadBadge() draws and places it. */
    .saicf-unread-badge{
      position:absolute;
      top:0;
      right:0;
      pointer-events:none;
      line-height:0;
      z-index:1;
      transform-origin:50% 50%;
    }
    .saicf-unread-badge svg{display:block;overflow:visible;}
    .saicf-unread-badge.hidden{display:none;}
    .saicf-unread-badge.pop{animation:saicf-badge-pop .32s cubic-bezier(.34, 1.56, .64, 1);}
    @keyframes saicf-badge-pop{from{transform:scale(.3);opacity:0;}to{transform:scale(1);opacity:1;}}
    @media (prefers-reduced-motion: reduce){.saicf-unread-badge.pop{animation:none;}}

    /* ───────── predefined-question chips ───────── */
    .saicf-predefined-container{
      display:flex;
      flex-wrap:wrap-reverse;
      justify-content: flex-end;
      gap:8px;
      padding:0 var(--saicf-gutter);
      background: white;
    }

    .saicf-predefined-container::-webkit-scrollbar{display:none;}

    .saicf-predefined-question{
      flex:0 0 auto;
      border: 1px solid #e8e8e8ff;
      background: transparent;
      color:#333;
      border-radius:calc(20px * var(--saicf-rk, 1));
      padding:6px 12px;
      font-size:14px;
      white-space:nowrap;
      cursor:pointer;
      transition:background-color .25s,transform .2s;
      /* Keep the chip on its own compositing layer permanently: the
         hover translateY otherwise toggles the layer on/off, switching
         text between subpixel and grayscale antialiasing — visible as a
         dark "bold flash" when the mouse leaves. */
      will-change: transform;
    }
    .saicf-predefined-question:hover{
      background: #f1f1f1ff;
      transform:translateY(-1px);
    }

    /* ——— busy/disabled visuals ——— */
    .saicf-send-message[disabled] {
      opacity: .5 !important;
      cursor: not-allowed !important;
    }
    .saicf-chat-footer textarea:disabled {
      background: #f5f5f5 !important;
      cursor: not-allowed !important;
    }
    .saicf-predefined-question.is-disabled {
      opacity: .5 !important;
      pointer-events: none !important;
    }

    /* ───────── Inline "Talk to a human" CTA above the predefined chips.
       Mirrors the menu-item action so visitors don't need to discover the
       three-dots menu. Visibility is bound to live-chat settings + agent
       availability. ───────── */
    .saicf-live-cta-row {
      display: flex;
      justify-content: center;
      padding: 6px var(--saicf-gutter) 2px;
      background: white;
    }
    .saicf-live-cta-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 500;
      /* Brand-purple, intentionally NOT theme-coloured — mirrors the portal
         test chat exactly so previews stay consistent. */
      color: #5616ea;
      background: #f5f1ff;
      border: 1px solid #e0d4ff;
      border-radius: calc(13px * var(--saicf-rk, 1));
      cursor: pointer;
      margin-bottom: -4px;
      font-family: inherit;
      transition: background-color .15s ease, transform .1s ease, border-color .15s ease;
    }
    .saicf-live-cta-btn svg {
      width: 14px;
      height: 14px;
      flex-shrink: 0;
    }
    .saicf-live-cta-btn:hover:not(.is-disabled) {
      background: #ebe1ff;
      border-color: #d2c0ff;
      transform: translateY(-1px);
    }
    .saicf-live-cta-btn:active:not(.is-disabled) {
      transform: translateY(0);
    }
    .saicf-live-cta-btn.is-disabled {
      opacity: .65;
      cursor: not-allowed;
    }

    /* ───────── Header actions: close "X" + three-dots menu ───────── */
    .saicf-header-actions {
      display: flex;
      align-items: center;
      gap: 16px;
      position: relative; /* anchor menu below */
    }

    .saicf-ellipsis-btn {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      border: none;
      color: inherit;
      padding: 0;
      margin: 0;
      cursor: pointer;
      transition: transform .2s ease;
    }
    .saicf-ellipsis-btn:hover { transform: scale(1.05); }
    /* 23.5 x 6.1px = the visible size the dots had before (28px box at
       uniform scale); ratio follows the measured 432:112 glyph box */
    .saicf-ellipsis-btn svg { width: 23.5px; height: 6.1px; display: block; }
    .saicf-ellipsis-btn::after {
      content: "";
      position: absolute;
      inset: -14px -8px;
    }

    .saicf-menu {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      min-width: 200px;
      background: #fff;
      color: #1f2937;
      border: 1px solid rgba(0,0,0,.08);
      box-shadow: 0 8px 24px rgba(0,0,0,.15);
      border-radius: calc(10px * var(--saicf-rk, 1));
      padding: 6px;
      z-index: 2147483647; /* above header */
      opacity: 0;
      pointer-events: none;
      transform: translateY(-6px);
      transition: opacity .15s ease, transform .15s ease;
    }
    .saicf-menu.is-open {
      opacity: 1;
      pointer-events: auto;
      transform: translateY(0);
    }

    .saicf-menu-item {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border: 0;
      background: transparent;
      font: inherit;
      color: inherit;
      border-radius: calc(8px * var(--saicf-rk, 1));
      cursor: pointer;
      text-align: left;
    }
    .saicf-menu-item:hover { background: #f3f4f6; }
    .saicf-menu-item.is-disabled {
      opacity: 0.5;
      pointer-events: none;
    }

    .saicf-menu-item svg { width: 16px; height: 16px; flex-shrink: 0; display: block; }
    .saicf-menu-item { white-space: nowrap; }

    @media (min-width: 769px) {
      /* Desktop: the chat window opens ABOVE the launcher icon (which
         stays visible and flips to a close chevron). bottom = icon
         offset (20px) + icon size + 12px gap; height leaves 12px of
         headroom at the top of the viewport. */
      .saicf-chat-window {
        right: 20px;
        bottom: calc(32px + var(--widget-size));
        width: min(430px, calc(100svw - 24px));
        height: min(620px, calc(100svh - 44px - var(--widget-size)));
        max-height: calc(100svh - 44px - var(--widget-size));
      }
      .saicf-chat-window.align-left {
        left: 25px !important;
      }
      /* Elevated launcher sits at bottom: 70px — keep the window above it. */
      .saicf-chat-window.elevated {
        bottom: calc(82px + var(--widget-size)) !important;
        height: min(620px, calc(100svh - 94px - var(--widget-size)));
        max-height: calc(100svh - 94px - var(--widget-size));
      }
    }

    @media (max-width: 768px) {
      /* Hide the dim overlay; the window itself covers the screen */
      .saicf-chat-overlay {
        display: none !important;
      }

      /* Fullscreen chat window (slides up when .show is added).
         --saicf-kb is the iOS on-screen keyboard overlap (set from
         visualViewport in JS): it lifts the footer/input above the
         keyboard while the window itself keeps covering the FULL layout
         viewport. Do not shrink the window's height instead — that
         leaves the strip behind the keyboard/URL bar uncovered and the
         host page shows through. */
      .saicf-chat-window {
        position: fixed !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        padding-bottom: var(--saicf-kb, 0px) !important;
        border-radius: 0 !important;
        background: #ffffff !important;
        opacity: 0 !important;
        /* Fade in like desktop — no slide-up. This rule's display:flex
           !important outranks .hidden (later in the sheet), so the
           fullscreen window is ALWAYS rendered on mobile; without the
           old off-screen translateY it would invisibly cover the page
           and swallow the tap on the launcher. visibility +
           pointer-events keep it inert until .show; the delayed
           visibility flip lets the 0.3s fade-out finish. */
        visibility: hidden !important;
        pointer-events: none !important;
        transition: opacity 0.3s ease, visibility 0s linear 0.3s !important;
        display: flex !important;
        flex-direction: column !important;
      }

      /* When opened */
      .saicf-chat-window.show {
        opacity: 1 !important;
        visibility: visible !important;
        pointer-events: auto !important;
        transition: opacity 0.3s ease !important;
      }

      /* Internal pieces tuned for fullscreen */
      .saicf-chat-window .saicf-chat-header {
        border-radius: 0 !important;
      }

      .saicf-chat-header {
        padding: 12px var(--saicf-gutter);
        /* No margin below the header: the AI-disclosure strip sits directly
           underneath and a gap showed as a white line between the two.
           Desktop never had this margin either. */
      }
      .saicf-chat-window .saicf-chat-body {
        flex: 1 1 auto !important;
        min-height: 0 !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
      }

      /* Keep your existing mobile sizing for other bits */
      .saicf-close-chat-widget-icon {
        font-size: 22px;
      }
      .saicf-chat-title {
        font-size: 18px;
      }
      .widget-user-message,
      .widget-bot-message {
        font-size: 17px;
      }
      .saicf-chat-widget-icon {
        width: 70px;
        height: 70px;
      }
      .saicf-pop-up-container {
        right: 20px;
        bottom: calc(28px + var(--widget-size));
      }
      .saicf-pop-up-container.align-left {
        left: 20px !important;
        right: auto !important;
      }
      .saicf-chat-window.align-left {
        left: 0 !important;
        right: 0 !important;
      }
    }

    /* ───────── Loading Spinner ───────── */
    .saicf-config-loading {
      display: flex;
      align-items: center;
      justify-content: center;
      flex: 1;
      background: #fff;
      min-height: 0;
      border-radius: 0 0 calc(16px * var(--saicf-rk, 1)) calc(16px * var(--saicf-rk, 1));
    }

    .saicf-config-spinner {
      width: 32px;
      height: 32px;
      color: #5616ea;
      animation: saicf-spin 1s linear infinite;
    }

    @keyframes saicf-spin {
      to { transform: rotate(360deg); }
    }

    /* ───────── Pre-chat Form ───────── */
    .saicf-pre-chat-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 30px 24px;
      flex: 1 1 0%;
      width: 100%;
      min-height: 0;
      text-align: center;
      background: #fff;
      overflow-y: auto;
      border-radius: 0 0 calc(16px * var(--saicf-rk, 1)) calc(16px * var(--saicf-rk, 1));
    }

    .saicf-pre-chat-header {
      margin-bottom: 24px;
      flex-shrink: 0;
    }

    .saicf-pre-chat-icon {
      width: 48px;
      height: 48px;
      margin-bottom: 12px;
      color: #5616ea;
    }

    .saicf-pre-chat-header h3 {
      font-size: 20px;
      font-weight: 600;
      color: #333;
      margin: 0 0 6px 0;
    }

    .saicf-pre-chat-header p {
      font-size: 14px;
      color: #666;
      margin: 0;
    }

    .saicf-pre-chat-header .saicf-pre-chat-note {
      margin-top: 8px;
      font-size: 13px;
      color: #555;
    }

    .saicf-pre-chat-fields {
      width: 100%;
      max-width: 320px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      margin-bottom: 20px;
    }

    .saicf-pre-chat-field {
      display: flex;
      flex-direction: column;
      text-align: left;
    }

    .saicf-pre-chat-field label {
      font-size: 13px;
      font-weight: 600;
      color: #444;
      margin-bottom: 5px;
    }

    .saicf-pre-chat-field input {
      padding: 11px 12px;
      border: 1px solid #ddd;
      border-radius: calc(8px * var(--saicf-rk, 1));
      font-size: 15px;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
      outline: none;
      font-family: inherit;
    }

    .saicf-pre-chat-field input:focus {
      border-color: currentColor;
    }

    .saicf-pre-chat-field input:disabled {
      background-color: #f5f5f5;
      cursor: not-allowed;
    }

    .saicf-pre-chat-field input::placeholder {
      color: #999;
    }

    .saicf-pre-chat-submit {
      background-color: #5616ea;
      color: white;
      border: none;
      border-radius: calc(8px * var(--saicf-rk, 1));
      padding: 12px 28px;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.2s ease, transform 0.2s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-width: 140px;
      font-family: inherit;
    }

    .saicf-pre-chat-submit:hover:not(:disabled) {
      background-color: #4512c4;
      transform: translateY(-1px);
    }

    .saicf-pre-chat-submit:disabled {
      background-color: #ccc;
      cursor: not-allowed;
      transform: none;
    }

    .saicf-pre-chat-submit .saicf-btn-spinner {
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255,255,255,0.3);
      border-top-color: #fff;
      border-radius: 50%;
      animation: saicf-spin 0.8s linear infinite;
    }

    /* Powered-by on the pre-chat screen — same markup/classes as the
       chat-footer version; margin-top:auto pins it to the bottom of the
       form column (scrolls with the form if the fields overflow). */
    .saicf-pre-chat-container .saicf-powered-by {
      margin-top: auto;
      padding-top: 16px;
      flex-shrink: 0;
    }

    @media (max-width: 768px) {
      .saicf-pre-chat-container {
        padding: 24px 20px;
      }

      .saicf-pre-chat-icon {
        width: 40px;
        height: 40px;
      }

      .saicf-pre-chat-header h3 {
        font-size: 18px;
      }

      .saicf-pre-chat-fields {
        max-width: 100%;
      }
    }


    /* ───────── Agent typing indicator ───────── */
    .saicf-agent-typing-row {
      display: flex;
      align-items: flex-start;
      margin: 6px 0;
    }
    .saicf-agent-typing-bubble {
      display: flex;
      align-items: center;
      gap: 4px;
      background-color: #f0f0f0;
      border-radius: calc(16px * var(--saicf-rk, 1));
      border-bottom-left-radius: 4px;
      padding: 10px 14px;
    }
    .saicf-agent-typing-bubble .saicf-typing-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background-color: #999;
      animation: saicfTypingBounce 1.2s ease-in-out infinite;
    }
    .saicf-agent-typing-bubble .saicf-typing-dot:nth-child(2) {
      animation-delay: 0.2s;
    }
    .saicf-agent-typing-bubble .saicf-typing-dot:nth-child(3) {
      animation-delay: 0.4s;
    }
    @keyframes saicfTypingBounce {
      0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
      30% { transform: translateY(-5px); opacity: 1; }
    }

    /**********************************************************
     * In-chat product gallery — mirrors the portal
     * ProductCarousel (chatModal.js). Structured product cards
     * the agent attaches to a reply (delivered on the products
     * SSE event), rendered as a horizontally-scrollable strip
     * under the bot reply. Arrow-hover + the "View" CTA pick up
     * the bot's theme_color (see the dynamic style block below).
     **********************************************************/

    /* The bot row is a flex row (avatar + bubble). The gallery
       breaks to its own full-width line beneath the reply. */
    .saicf-message-row.bot { flex-wrap: wrap; }

    .ub-pc-inline {
      flex-basis: 100%;
      width: 100%;
      box-sizing: border-box;
      margin-top: 2px;
    }
    /* Indent the strip past the bot avatar so it lines up with the bubble. */
    .ub-pc-inline.ub-pc-inline--indent { padding-left: 24px; }

    .ub-pc {
      position: relative;
      width: 100%;
    }

    .ub-pc-track {
      display: flex;
      gap: 12px;
      overflow-x: auto;
      scroll-snap-type: x proximity;
      padding: 6px 2px 10px;          /* room so hover-lift + shadow aren't clipped */
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;          /* Firefox */
    }
    .ub-pc-track::-webkit-scrollbar { display: none; }  /* WebKit */

    /* ── Card ── */
    .ub-pc-card {
      flex: 0 0 auto;
      width: 190px;
      scroll-snap-align: start;
      display: flex;
      flex-direction: column;
      background: #ffffff;
      border: 1px solid #ececf1;
      border-radius: calc(16px * var(--saicf-rk, 1));
      overflow: hidden;
      text-decoration: none;
      color: inherit;
      box-shadow: 0 1px 2px rgba(20, 20, 40, 0.04);
      will-change: transform;
      -webkit-backface-visibility: hidden;
      backface-visibility: hidden;
      transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
                  box-shadow 0.3s ease,
                  border-color 0.3s ease;
    }
    .ub-pc-card-link { cursor: pointer; }
    .ub-pc-card-link:hover {
      transform: translateY(-4px);
      border-color: #cfcfd6;
    }

    /* ── Image ── */
    .ub-pc-img {
      position: relative;
      width: 100%;
      aspect-ratio: 4 / 3;          /* fixed -> no layout shift while images load */
      background: linear-gradient(135deg, #f5f3ff 0%, #f0f0f5 100%);
      overflow: hidden;
    }
    .ub-pc-img img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transform: translateZ(0);
      will-change: transform;
      -webkit-backface-visibility: hidden;
      backface-visibility: hidden;
      transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .ub-pc-card-link:hover .ub-pc-img img { transform: scale(1.06) translateZ(0); }

    .ub-pc-img-fallback {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #b9b4d6;
    }

    .ub-pc-badge {
      position: absolute;
      top: 8px;
      left: 8px;
      padding: 3px 8px;
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: #2c2c3a;
      background: rgba(255, 255, 255, 0.92);
      backdrop-filter: blur(6px);
      border-radius: calc(10px * var(--saicf-rk, 1));
      box-shadow: 0 1px 3px rgba(20, 20, 40, 0.12);
      text-transform: capitalize;
    }

    /* ── Body ── */
    .ub-pc-body {
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 11px 12px 12px;
      flex: 1;
    }

    .ub-pc-brand {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #8a86a0;
    }

    .ub-pc-title {
      font-size: 14px;
      font-weight: 600;
      line-height: 1.3;
      color: #1a1a2e;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .ub-pc-specs {
      font-size: 11.5px;
      line-height: 1.35;
      color: #6f6b82;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-transform: capitalize;
    }

    .ub-pc-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: auto;
      padding-top: 9px;
    }

    .ub-pc-price {
      font-size: 15px;
      font-weight: 700;
      color: #15151f;
      white-space: nowrap;
    }

    /* CTA colour is overridden with theme_color in the dynamic block. */
    .ub-pc-cta {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11.5px;
      font-weight: 600;
      color: #3a3550;
      white-space: nowrap;
    }
    .ub-pc-cta-ic { display: inline-flex; }
    .ub-pc-card-link:hover .ub-pc-cta { text-decoration: underline; }

    /* ── Scroll arrows ── */
    .ub-pc-arrow {
      position: absolute;
      top: calc(50% - 12px);          /* roughly centred on the image, not the text */
      transform: translateY(-50%);
      width: 34px;
      height: 34px;
      border-radius: calc(50% * var(--saicf-rk, 1));
      border: 1px solid #ececf1;
      background: #ffffff;
      color: #3a3550;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      z-index: 3;
      box-shadow: 0 4px 14px rgba(20, 20, 40, 0.16);
      transition: opacity 0.2s ease, transform 0.15s ease, background 0.15s ease, color 0.15s ease;
    }
    /* Arrow hover colour is overridden with theme_color in the dynamic block. */
    .ub-pc-arrow:hover { background: #3a3550; color: #fff; border-color: #3a3550; }
    .ub-pc-arrow:active { transform: translateY(-50%) scale(0.92); }
    .ub-pc-arrow-l { left: -6px; }
    .ub-pc-arrow-r { right: -6px; }

    .ub-pc-arrow-off {
      opacity: 0;
      pointer-events: none;
    }

    /* ── Buy button (Shopify-mirrored products only: cards that carry variants).
       Colour comes from the theme via the dynamic block; this is the fallback. ── */
    .ub-pc-buy-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      width: 100%;
      box-sizing: border-box;
      margin-top: 9px;
      padding: 8px 10px;
      border: none;
      border-radius: calc(10px * var(--saicf-rk, 1));
      background: #3a3550;
      color: #ffffff;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.2;
      cursor: pointer;
      transition: filter 0.15s ease, opacity 0.15s ease;
    }
    .ub-pc-buy-btn:hover:not(:disabled) { filter: brightness(1.12); }
    .ub-pc-buy-btn:disabled { opacity: 0.6; cursor: default; }
    .ub-pc-buy-btn:disabled.ub-pc-buy-busy { opacity: 0.9; cursor: progress; }

    /* ── Variant sheet: bottom sheet INSIDE the chat window (Shadow-DOM safe,
       never document.body). Backdrop + panel, Chatbase-style. ── */
    .ub-pc-sheet-overlay {
      position: absolute;
      inset: 0;
      z-index: 20;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      background: rgba(15, 15, 25, 0.35);
      -webkit-backdrop-filter: blur(7px);
      backdrop-filter: blur(7px);
      border-radius: calc(16px * var(--saicf-rk, 1));
      animation: ub-pc-sheet-fade 0.18s ease;
    }
    @keyframes ub-pc-sheet-fade { from { opacity: 0; } to { opacity: 1; } }
    .ub-pc-sheet {
      background: #ffffff;
      border-radius: calc(20px * var(--saicf-rk, 1));
      margin: 10px;
      padding: 20px;
      box-shadow: 0 18px 48px rgba(10, 10, 25, 0.22);
      animation: ub-pc-sheet-up 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    }
    @keyframes ub-pc-sheet-up {
      from { transform: translateY(24px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    .ub-pc-sheet-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
    }
    .ub-pc-sheet-title {
      font-size: 17px;
      font-weight: 700;
      line-height: 1.3;
      color: #111219;
    }
    .ub-pc-sheet-close {
      flex: 0 0 auto;
      width: 30px;
      height: 30px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: none;
      border-radius: calc(8px * var(--saicf-rk, 1));
      background: transparent;
      color: #111219;
      cursor: pointer;
      padding: 0;
      transition: background 0.15s ease;
    }
    .ub-pc-sheet-close:hover { background: #f2f2f5; }
    .ub-pc-sheet-field { margin-bottom: 14px; }
    .ub-pc-sheet-label {
      display: block;
      font-size: 13.5px;
      font-weight: 500;
      color: #5f6270;
      margin-bottom: 7px;
    }
    .ub-pc-sheet-select {
      width: 100%;
      box-sizing: border-box;
      -webkit-appearance: none;
      -moz-appearance: none;
      appearance: none;
      padding: 12px 42px 12px 14px;
      border: 1px solid #e4e4ea;
      border-radius: calc(12px * var(--saicf-rk, 1));
      background-color: #ffffff;
      background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7078' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: right 14px center;
      background-size: 16px 16px;
      color: #111219;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.3;
      cursor: pointer;
      transition: border-color 0.15s ease;
    }
    .ub-pc-sheet-select:hover { border-color: #cfcfd8; }
    .ub-pc-sheet-panel {
      background: #f5f5f7;
      border-radius: calc(16px * var(--saicf-rk, 1));
      padding: 14px 16px;
      margin-top: 16px;
    }
    .ub-pc-sheet-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin: 0 0 12px;
    }
    .ub-pc-sheet-total-label { font-size: 14px; color: #5f6270; }
    .ub-pc-sheet-price {
      font-size: 16px;
      font-weight: 700;
      color: #111219;
      white-space: nowrap;
    }
    .ub-pc-sheet-status {
      font-size: 12.5px;
      line-height: 1.4;
      color: #b3261e;
      margin: 0 0 10px;
    }
    .ub-pc-sheet-status:empty { display: none; }
    .ub-pc-sheet-status.ub-pc-sheet-status-ok { color: #1f9d55; }
    .ub-pc-sheet-add {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 100%;
      box-sizing: border-box;
      padding: 13px 14px;
      border: none;
      border-radius: calc(12px * var(--saicf-rk, 1));
      background: #3a3550;
      color: #ffffff;
      font-family: inherit;
      font-size: 14.5px;
      font-weight: 600;
      cursor: pointer;
      transition: filter 0.15s ease, opacity 0.15s ease, background 0.2s ease;
    }
    .ub-pc-sheet-add:hover:not(:disabled) { filter: brightness(1.12); }
    .ub-pc-sheet-add:disabled { opacity: 0.55; cursor: default; }
    .ub-pc-sheet-cart-link {
      display: block;
      text-align: center;
      margin-top: 10px;
      font-size: 12.5px;
      font-weight: 600;
      color: #3a3550;
      text-decoration: underline;
      cursor: pointer;
    }
    .ub-pc-btn-spin {
      width: 15px;
      height: 15px;
      flex: 0 0 auto;
      transform-origin: 50% 50%;
      animation: ub-pc-spin 0.8s linear infinite;
    }
    @keyframes ub-pc-spin { to { transform: rotate(360deg); } }

    @media (max-width: 768px) {
      .ub-pc-card { width: 158px; }
      /* On touch devices the arrows just get in the way — swipe instead. */
      .ub-pc-arrow { display: none; }
      /* Fullscreen window has square corners — the sheet hugs the bottom. */
      .ub-pc-sheet-overlay { border-radius: 0; }
      .ub-pc-sheet { margin: 8px; }
    }
  `;
  shadowRoot.appendChild(styleTag);

  const widgetRoot = document.createElement('div');
  widgetRoot.id = 'widget-root';
  shadowRoot.appendChild(widgetRoot);

  if (typeof marked !== 'undefined') {
    marked.setOptions({
      gfm: true,
      breaks: true,
      headerIds: false,
    });
  }

  let widgetConfig;
  // Waiting indicator on the AI path while the answer is generated. Per-bot
  // opt-out of the agent-activity status timeline: widget_configurations
  // .loading_indicator === 'dots' brings back the legacy three bouncing dots
  // (setLoading). Anything else (missing field, old backend) -> timeline.
  let useLegacyLoadingDots = false;
  let promotingText = 'This website is powered by smart AI chatbots from Ultimo Bots.';
  let preChatFields = [];
  let preChatAnyLanguage = false;
  const preChatLang = resolveVisitorLanguage();
  const preChatText = PRE_CHAT_TEXT[preChatLang];
  let requirePreChat = false;
  const PRE_CHAT_KEY = `saicf-prechat-completed-${botId}`;
  let preChatCompleted = localStorage.getItem(PRE_CHAT_KEY) === '1';
  // A message the visitor wrote into the field next to the closed widget while the pre-chat form still has to be
  // filled in: sent once the form is done (setUpTeaser, submitPreChatForm).
  let teaserPendingMessage = null;
  const startTime = Date.now();

  try {
    const hostPageUrl = encodeURIComponent(window.location.href);

    const res = await fetch(
      `https://portal.ultimo-bots.com/api/widget_configuration/${botId}?host_url=${hostPageUrl}`,
      { cache: 'no-store' }
    );

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    } 
    widgetConfig = await res.json();
    promotingText = widgetConfig.promoting_text ?? promotingText;
    useLegacyLoadingDots = widgetConfig.loading_indicator === 'dots';

    // Link target behavior
    if (widgetConfig.open_links_in_new_tab === true) {
      _linkTarget = '_blank';
    }
    applyMarkedLinkRenderer();

    // Check for pre-chat requirement
    requirePreChat = widgetConfig.require_pre_chat === true;
    let requiredFieldIds = [];
    try {
      requiredFieldIds = typeof widgetConfig.pre_chat_required_fields === 'string'
        ? JSON.parse(widgetConfig.pre_chat_required_fields)
        : widgetConfig.pre_chat_required_fields || [];
    } catch {
      requiredFieldIds = [];
    }

    if (requirePreChat && requiredFieldIds.length > 0) {
      // Fetch warm lead parameters to get field details
      try {
        const warmLeadRes = await fetch(
          `https://portal.ultimo-bots.com/api/warm_lead_function/${botId}`,
          { cache: 'no-store' }
        );
        if (warmLeadRes.ok) {
          const warmLeadData = await warmLeadRes.json();
          const allParams = warmLeadData.bot_function_parameters || [];
          preChatAnyLanguage = warmLeadData.any_language_note === true;

          // Filter to only the required fields
          preChatFields = allParams.filter(p => requiredFieldIds.includes(p.id));

          if (preChatFields.length === 0) {
            requirePreChat = false;
          }
        } else {
          requirePreChat = false;
        }
      } catch (err) {
        console.error('Error fetching warm lead parameters:', err);
        requirePreChat = false;
      }
    } else {
      requirePreChat = false;
    }
  } catch (err) {
    console.error('Widget config load failed – widget aborted', err);
    return;
  }

  // Fetch live chat settings (non-blocking — widget works without it)
  let liveSettings = { show_request_button: false, request_button_text: '' };
  let agentAvailable = false;
  try {
    const [liveRes, availRes] = await Promise.all([
      fetch(`https://portal.ultimo-bots.com/api/live_chat_settings_public/${botId}`, { cache: 'no-store' }),
      fetch(`https://portal.ultimo-bots.com/api/live/agent_available/${botId}`, { cache: 'no-store' }),
    ]);
    if (liveRes.ok) {
      liveSettings = await liveRes.json();
    }
    if (availRes.ok) {
      const availData = await availRes.json();
      agentAvailable = availData.available === true;
    }
  } catch (err) {
    console.error('Live chat settings load failed:', err);
  }

  const removePoweredBy     = widgetConfig.remove_powered_by       ?? false;
  // The backend sends the effective value (switched on AND a plan from Boost up).
  const voiceInput          = widgetConfig.voice_input === true && voiceInputSupported();
  const voiceText           = VOICE_TEXT[String(resolveVisitorLanguage())] || VOICE_TEXT.en;
  // Files in the chat: the backend sends the effective value (switched on AND a plan from Boost up).
  const filesOn             = widgetConfig.attachments_enabled === true;
  const fileText            = FILE_TEXT[String(resolveVisitorLanguage())] || FILE_TEXT.en;
  const fileNoticeText      = String(widgetConfig.attachments_notice || '').trim() || fileText.notice;
  const inputField          = voiceInput || filesOn;
  // Page context (backend agent_studio/page_context.py): with the agent's switch on, every message carries the page's
  // address (no query, no #: those can hold personal data) and title. Off: nothing about the page is sent.
  const pageContextOn       = widgetConfig.page_context === true;
  const customBrandingText  = (widgetConfig.custom_branding_text || '').trim();
  const customBrandingTextHtml = customBrandingText
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // Its logo (portal upload, 08.12.2026): an https image URL; the portal preview also passes a PNG data URL.
  const customBrandingLogoRaw = String(widgetConfig.custom_branding_logo_path || '').trim();
  const customBrandingLogo = (/^https:\/\/[^\s"'<>]+$/.test(customBrandingLogoRaw)
    || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(customBrandingLogoRaw)) ? customBrandingLogoRaw : '';
  // ... and the address that whole line opens in a new tab (http/https only); empty = the line is no link.
  const customBrandingUrlRaw = String(widgetConfig.custom_branding_url || '').trim();
  const customBrandingUrl = /^https?:\/\/[^\s"'<>]+$/i.test(customBrandingUrlRaw) ? customBrandingUrlRaw : '';

  const themeColor          = widgetConfig.theme_color             || '#0082ba';
  const hoverColor          = widgetConfig.button_hover_color      || '#0595d3';
  const headerFontColor     = widgetConfig.header_font_color       || '#ffffff';

  // ── Derive "Talk to a human" CTA colours from the theme + header font.
  // Filled pill that mirrors the header so it always feels on-brand and
  // never looks "faded". If the user's header_font_color happens to be
  // unreadable on theme_color (WCAG AA < 4.5), fall back to whichever of
  // white/black wins, so the label is always legible.
  const liveCtaColors = deriveLiveCtaColors(themeColor, headerFontColor);
  // Status-timeline accent as an "r, g, b" triplet for the CSS var
  // --saicf-status-rgb (rgba() shadows + text gradients need raw channels).
  const _statusRgbObj = _hexToRgb(themeColor) || { r: 86, g: 22, b: 234 };
  const statusAccentRgb = `${_statusRgbObj.r}, ${_statusRgbObj.g}, ${_statusRgbObj.b}`;
  const welcomeMessages     = widgetConfig.welcome_message
            ? Array.isArray(widgetConfig.welcome_message)
              ? widgetConfig.welcome_message
              : [widgetConfig.welcome_message]
            : [""];
  const widgetHeaderText    = widgetConfig.header_text             || 'Chat with us!';
  const widgetBorderRadius  = widgetConfig.widget_border_radius    ?? 50;
  const widgetSize          = widgetConfig.widget_size             ?? 75;
  const logo                = widgetConfig.header_icon_path        || null;
  const icon                = widgetConfig.widget_icon_path        || null;
  const popUpDelaySeconds   = widgetConfig.pop_up_delay_seconds    ?? 2;
  const popUpMessages       = widgetConfig.pop_up_messages         ?? false;
  const inputPlaceholder    = widgetConfig.input_placeholder       || 'Type your message...';
  const avatar              = widgetConfig.avatar_icon_path        || null;

  // Agent avatar from live chat settings (preset SVG or custom image URL)
  const agentAvatar = (function buildAgentAvatar() {
    const url = liveSettings.agent_avatar_url || '';
    const color = liveSettings.agent_avatar_color || '#5616ea';
    if (!url) return null;
    const PRESET_SVGS = {
      'preset:person': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${color}"/><g transform="translate(14,12) scale(0.08)"><path fill="#fff" d="M224 256A128 128 0 1 0 224 0a128 128 0 1 0 0 256zm-45.7 48C79.8 304 0 383.8 0 482.3C0 498.7 13.3 512 29.7 512H418.3c16.4 0 29.7-13.3 29.7-29.7C448 383.8 368.2 304 269.7 304H178.3z"/></g></svg>`,
      'preset:headset': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${color}"/><g transform="translate(12,12) scale(0.078125)"><path fill="#fff" d="M256 48C141.1 48 48 141.1 48 256v40c0 13.3-10.7 24-24 24s-24-10.7-24-24V256C0 114.6 114.6 0 256 0S512 114.6 512 256V400.1c0 48.6-39.4 88-88.1 88L313.6 488c-8.3 14.3-23.8 24-41.6 24H240c-26.5 0-48-21.5-48-48s21.5-48 48-48h32c17.8 0 33.3 9.7 41.6 24l110.4 .1c22.1 0 40-17.9 40-40V256c0-114.9-93.1-208-208-208zM144 208h16c17.7 0 32 14.3 32 32V352c0 17.7-14.3 32-32 32H144c-35.3 0-64-28.7-64-64V272c0-35.3 28.7-64 64-64zm224 0c35.3 0 64 28.7 64 64v48c0 35.3-28.7 64-64 64H352c-17.7 0-32-14.3-32-32V240c0-17.7 14.3-32 32-32h16z"/></g></svg>`,
      'preset:smile': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${color}"/><g transform="translate(12,12) scale(0.078125)"><path fill="#fff" d="M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM164.1 325.5C182 346.2 212.6 368 256 368s74-21.8 91.9-42.5c5.8-6.7 15.9-7.4 22.6-1.6s7.4 15.9 1.6 22.6C349.8 372.1 311.1 400 256 400s-93.8-27.9-116.1-53.5c-5.8-6.7-5.1-16.8 1.6-22.6s16.8-5.1 22.6 1.6zM144.4 208a32 32 0 1 1 64 0 32 32 0 1 1 -64 0zm192-32a32 32 0 1 1 0 64 32 32 0 1 1 0-64z"/></g></svg>`,
    };
    if (PRESET_SVGS[url]) {
      return 'data:image/svg+xml,' + encodeURIComponent(PRESET_SVGS[url]);
    }
    return url;
  })();
  const fontFamily          = (widgetConfig.font_family && String(widgetConfig.font_family).trim())
    || '"DM Sans", sans-serif';

  ensureFontLoaded(fontFamily);
  shadowRoot.host.style.setProperty('--saicf-font-family', fontFamily);

  // widget_configurations.pulsing (the old pulsing launcher) is no longer read since 2026-12-07: off for every
  // agent; the column and the stored values stay.

  const horizontalAlignment = widgetConfig.widget_horizontal_alignment || 'right';
  const verticalAlignment   = widgetConfig.widget_vertical_alignment   || 'bottom';

  const chatWidgetIcon = document.createElement('div');
  chatWidgetIcon.className = 'saicf-chat-widget-icon';
  if (!icon) {
    chatWidgetIcon.style.backgroundColor = themeColor;
    chatWidgetIcon.style.paddingBottom = '1px';
  }
  if (widgetBorderRadius != null) {
    chatWidgetIcon.style.borderRadius = `${widgetBorderRadius}%`;
  }
  // The same setting rounds the open chat (Robert 2026-12-08): every corner of the window, header, bubbles, chips, input,
  // buttons and cards is its usual radius times --saicf-rk = setting / 50. So 50, the default, looks exactly as before,
  // and 0 is square everywhere (phones show the window full screen, without corners).
  {
    const rk = Number(widgetBorderRadius);
    container.style.setProperty('--saicf-rk', String(Number.isFinite(rk) ? Math.min(50, Math.max(0, rk)) / 50 : 1));
  }
  if (widgetSize != null) {
    chatWidgetIcon.style.height = `${widgetSize}px`;
    chatWidgetIcon.style.width = `${widgetSize}px`;

    container.style.setProperty('--widget-size', `${widgetSize}px`);
  }
  if (icon) {
    chatWidgetIcon.innerHTML = `
      <div class="saicf-icon-face">
        <img
          src="${icon}"
          alt="Widget Icon"
          style="max-width: 100%; max-height: 100%; border-radius: ${widgetBorderRadius}%;">
      </div>
    `;
  } else {
    // Default launcher icon (our own drawing): a white speech bubble whose inside is the button colour at rest. On
    // hover (mouse only) the inside turns white and three dots in the button colour hop in two calm waves, then rest;
    // leaving brings the dark inside back. Custom icon images keep their look.
    chatWidgetIcon.classList.add('saicf-default-icon');
    chatWidgetIcon.innerHTML = `
<div class="saicf-icon-face">
  <svg class="saicf-bubble" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M6.6 3.2h10.8a4.4 4.4 0 0 1 4.4 4.4v5.6a4.4 4.4 0 0 1-4.4 4.4h-5.1l-4 3.45a.7.7 0 0 1-1.15-.53V17.6h-.55a4.4 4.4 0 0 1-4.4-4.4V7.6a4.4 4.4 0 0 1 4.4-4.4Z"/>
    <rect class="saicf-bubble-core" x="5.4" y="6.4" width="13.2" height="8" rx="2.1" fill="${themeColor}"/>
    <g fill="${themeColor}">
      <g class="saicf-bubble-hop"><circle class="saicf-bubble-dot" cx="8.4" cy="10.4" r="1.3"/></g>
      <g class="saicf-bubble-hop"><circle class="saicf-bubble-dot" cx="12" cy="10.4" r="1.3"/></g>
      <g class="saicf-bubble-hop"><circle class="saicf-bubble-dot" cx="15.6" cy="10.4" r="1.3"/></g>
    </g>
  </svg>
</div>
`;
  }
  // Close-state face (desktop only): while the chat window is open the
  // launcher stays visible below it, rotates to this chevron and acts
  // as the close button (see .saicf-icon-open).
  // Drawn as one stroke (same size and weight as the former filled glyph) so it can move on hover, as lively as the
  // three hopping dots on the closed launcher (.saicf-close-chev):
  //   'dip'  = the chevron dips down once with a soft spring and settles (pointing where the chat goes)
  //   'draw' = both arms draw back a little towards the tip and out again, once (at least 70 % of the line stays)
  // One run per mouse entry; the run always finishes, also when the pointer leaves in the middle of it.
  const CLOSE_HOVER_STYLE = 'draw';
  const iconCloseFace = document.createElement('div');
  iconCloseFace.className = `saicf-icon-close saicf-close-hover-${CLOSE_HOVER_STYLE}`;
  iconCloseFace.innerHTML = `
    <svg class="saicf-close-chev" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${headerFontColor}"
      stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="5 9.5 12 16.5 19 9.5" pathLength="20"/>
    </svg>
  `;
  chatWidgetIcon.appendChild(iconCloseFace);
  const canHover = !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
  chatWidgetIcon.addEventListener('mouseenter', () => {
    if (!canHover || !chatWidgetIcon.classList.contains('saicf-icon-open')) return;
    if (iconCloseFace.classList.contains('saicf-chev-run')) return;
    iconCloseFace.classList.add('saicf-chev-run');
  });
  iconCloseFace.addEventListener('animationend', () => iconCloseFace.classList.remove('saicf-chev-run'));
  // Unread-agent-message badge overlay on the minimized icon. Appended AFTER
  // the icon's innerHTML is set so it isn't overwritten.
  const unreadBadge = document.createElement('div');
  unreadBadge.className = 'saicf-unread-badge hidden';
  let unreadText = '';
  let badgeLaidAtSize = 0; // launcher width the badge was last drawn for
  let badgeLaidAtScale = 0; // bitmap resolution the badge was last drawn at (0: SVG)
  unreadBadge.setAttribute('role', 'status');
  unreadBadge.addEventListener('animationend', () => unreadBadge.classList.remove('pop')); // nothing left scaled after the pop
  chatWidgetIcon.appendChild(unreadBadge);

  const BADGE_RED = '#e8273f';
  const BADGE_RING = 2.5;  // px of page colour around the red circle
  const BADGE_GAP = 3;     // px at least between the ring and the icon's box
  const BADGE_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  let badgeMeasureCtx = null;

  // The ink box of the number (left, right, ascent, descent) at font size fs, measured at 200 px and scaled down,
  // because small sizes come back rounded to whole pixels. Null where the browser has no text metrics.
  function badgeInk(text, fs) {
    try {
      badgeMeasureCtx = badgeMeasureCtx || document.createElement('canvas').getContext('2d');
      badgeMeasureCtx.font = '700 200px ' + BADGE_FONT;
      const m = badgeMeasureCtx.measureText(text);
      if (m.actualBoundingBoxAscent == null) return null;
      const k = fs / 200;
      return { l: m.actualBoundingBoxLeft * k, r: m.actualBoundingBoxRight * k,
        a: m.actualBoundingBoxAscent * k, d: m.actualBoundingBoxDescent * k };
    } catch (_e) { return null; }
  }

  // The page colour behind the launcher, for the ring (white when the page sets none).
  function badgeRingColour() {
    for (const el of [document.body, document.documentElement]) {
      const bg = el ? getComputedStyle(el).backgroundColor : '';
      if (bg && bg !== 'transparent' && !bg.replace(/ /g, '').endsWith(',0)')) return bg;
    }
    return '#fff';
  }

  // How far the badge's centre sits from the launcher's top edge and its outer side edge. Normally on the launcher's
  // outline at 45 degrees; moved further out along that line until the ring keeps BADGE_GAP to the icon's box (our
  // bubble, or the owner's image), but never past the launcher's corner.
  function badgeCentreOffset(size, radius, outer) {
    const along = size * (radius / 100) * (1 - Math.SQRT1_2);
    const face = chatWidgetIcon.querySelector('.saicf-bubble') || chatWidgetIcon.querySelector('.saicf-icon-face img');
    const L = chatWidgetIcon.getBoundingClientRect();
    if (!face || !L.width) return along;
    let box = face.getBoundingClientRect();
    if (face.classList && face.classList.contains('saicf-bubble')) {
      // the bubble's drawn box inside its 24-unit viewBox: x 2.2 to 21.8, y 3.2 to 21.1
      const u = box.width / 24;
      box = { left: box.left + 2.2 * u, right: box.left + 21.8 * u, top: box.top + 3.2 * u };
    }
    const k = L.width / size; // the launcher may be drawn scaled (hover)
    const isLeft = chatWidgetIcon.classList.contains('align-left');
    const px = (isLeft ? box.left - L.left : L.right - box.right) / k; // icon box from the outer side edge
    const py = (box.top - L.top) / k;                                   // and from the top edge
    // an image that fills the launcher leaves no room: the badge stays on the outline and covers its corner, as on
    // text.com (further out it would float apart from the launcher)
    if (!(px > 0 && py > 0)) return along;
    const R = outer + BADGE_GAP;
    // largest c with (px - c)^2 + (py - c)^2 >= R^2 and c below both distances
    const disc = (px + py) * (px + py) - 2 * (px * px + py * py - R * R);
    if (disc < 0) return along; // never closer than R, wherever it sits
    const c = ((px + py) - Math.sqrt(disc)) / 2;
    return Math.max(0, Math.min(along, c));
  }

  // Draws the badge for the launcher as it is shown now (phones may show it at another size): one SVG with the ring
  // in the page colour, the red circle (a pill for 9+) and the number, placed by the ink of its glyphs so it sits
  // exactly in the middle in any font.
  function layoutUnreadBadge() {
    const text = unreadText;
    const size = chatWidgetIcon.offsetWidth || Number(widgetSize) || 60;
    const radius = Math.min(50, Math.max(0, Number.isFinite(Number(widgetBorderRadius)) ? Number(widgetBorderRadius) : 50));
    const d = Math.round(Math.min(26, Math.max(18, size * 0.38)));
    const fs = d * 0.56;
    const ink = badgeInk(text, fs);
    const inkW = ink ? ink.l + ink.r : fs * 0.6 * text.length;
    const w = Math.max(d, Math.round(inkW + d * 0.5)); // a circle; a pill when the text is wider (9+)
    const W = w + 2 * BADGE_RING, H = d + 2 * BADGE_RING;
    const c = badgeCentreOffset(size, radius, d / 2 + BADGE_RING);
    const isLeft = chatWidgetIcon.classList.contains('align-left');
    // whole pixels: a badge at a fractional offset is re-snapped differently each frame while a phone's toolbar
    // slides during a fast scroll, and trembles
    const off = Math.round(c - H / 2) + 'px';
    unreadBadge.style.top = off;
    unreadBadge.style.right = isLeft ? 'auto' : off;
    unreadBadge.style.left = isLeft ? off : 'auto';
    badgeLaidAtSize = size;
    // a pill (9+) keeps its round end where the single digit circle sits and grows inwards
    const cx = W / 2, cy = H / 2;
    const tx = ink ? cx - (ink.r - ink.l) / 2 : cx;
    const ty = ink ? cy + (ink.a - ink.d) / 2 : cy + fs * 0.35;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(H));
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('shape-rendering', 'geometricPrecision');
    const ring = document.createElementNS(svgNS, 'rect');
    ring.setAttribute('width', String(W));
    ring.setAttribute('height', String(H));
    ring.setAttribute('rx', String(H / 2));
    ring.setAttribute('fill', badgeRingColour());
    const dot = document.createElementNS(svgNS, 'rect');
    dot.setAttribute('x', String(BADGE_RING));
    dot.setAttribute('y', String(BADGE_RING));
    dot.setAttribute('width', String(w));
    dot.setAttribute('height', String(d));
    dot.setAttribute('rx', String(d / 2));
    dot.setAttribute('fill', BADGE_RED);
    const num = document.createElementNS(svgNS, 'text');
    num.setAttribute('x', String(tx));
    num.setAttribute('y', String(ty));
    num.setAttribute('fill', '#fff');
    num.setAttribute('font-family', BADGE_FONT);
    num.setAttribute('font-weight', '700');
    num.setAttribute('font-size', String(fs));
    num.setAttribute('text-rendering', 'geometricPrecision');
    num.textContent = text;
    svg.appendChild(ring);
    svg.appendChild(dot);
    svg.appendChild(num);
    if (bitmapFaces()) {
      // the same drawing as a bitmap at the screen's resolution (see bitmapFaces): ring, red circle, number
      const k = faceScale();
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(W * k);
      cv.height = Math.ceil(H * k);
      const ctx = cv.getContext('2d');
      ctx.scale(k, k);
      ctx.fillStyle = badgeRingColour();
      ctx.fill(new Path2D(roundedRectPath(0, 0, W, H, H / 2)));
      ctx.fillStyle = BADGE_RED;
      ctx.fill(new Path2D(roundedRectPath(BADGE_RING, BADGE_RING, w, d, d / 2)));
      ctx.fillStyle = '#fff';
      ctx.font = '700 ' + fs + 'px ' + BADGE_FONT;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fillText(text, tx, ty);
      const img = document.createElement('img');
      img.alt = '';
      img.setAttribute('aria-hidden', 'true');
      img.width = W;
      img.height = H;
      img.style.cssText = 'display:block;width:' + W + 'px;height:' + H + 'px;';
      img.src = cv.toDataURL('image/png');
      unreadBadge.replaceChildren(img);
      badgeLaidAtScale = k;
    } else {
      unreadBadge.replaceChildren(svg);
      badgeLaidAtScale = 0;
    }
    unreadBadge.setAttribute('aria-label', text);
  }
  // ── Phones and tablets: the closed launcher's icon and badge as bitmaps ──
  // iPhone Safari draws inline SVG in the fixed launcher again on every step while its toolbar slides during a
  // scroll, at a slightly different sub-pixel spot each time: the white bubble and the red badge tremble (Robert,
  // 2026-12-08; on his iPhone only the bitmap variant of the test page stayed calm). Where the device cannot hover
  // ((hover: hover) false, the same condition that keeps the dots' hover animation off there), the bubble and the
  // badge are drawn once into a bitmap at the screen's resolution, at exactly the spot and size of the SVG. The SVG
  // stays in place, invisible (the badge position is measured from it). Devices with a mouse keep the SVG and the
  // hover animation as before. Redrawn when the launcher size, the pixel ratio, the pinch zoom or the hover
  // capability changes; owner icon images are left alone.
  const hoverMQ = window.matchMedia ? window.matchMedia('(hover: hover)') : null;
  function bitmapFaces() {
    return !!hoverMQ && !hoverMQ.matches && typeof Path2D === 'function' && !!document.createElement('canvas').getContext;
  }
  // device pixels per CSS pixel, pinch zoom included, so the bitmap stays as sharp as the vector drawing
  function faceScale() {
    const z = (window.visualViewport && window.visualViewport.scale) || 1;
    return Math.min(12, Math.max(1, Math.ceil((window.devicePixelRatio || 1) * Math.max(1, z) - 0.01)));
  }
  function roundedRectPath(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    return 'M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w) + ' ' + (y + r) +
      'V' + (y + h - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w - r) + ' ' + (y + h) + 'H' + (x + r) +
      'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (y + h - r) + 'V' + (y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + r) + ' ' + y + 'Z';
  }
  let bubbleBitmap = null;
  let bubbleLaidKey = '';
  function drawBubbleBitmap() {
    const svg = chatWidgetIcon.querySelector('svg.saicf-bubble');
    if (!svg) return; // the owner's own icon image
    if (!bitmapFaces()) {
      if (bubbleBitmap) { bubbleBitmap.remove(); bubbleBitmap = null; }
      svg.style.removeProperty('visibility');
      bubbleLaidKey = '';
      return;
    }
    const L = chatWidgetIcon.getBoundingClientRect();
    const S = svg.getBoundingClientRect();
    if (!L.width || !S.width) return;
    // where the 24-unit viewBox is drawn inside the SVG box (meet: the smaller side, centred), relative to the launcher;
    // browsers paint the SVG box snapped to device pixels, so the bitmap snaps it the same way
    const z = L.width / chatWidgetIcon.offsetWidth || 1; // a launcher drawn scaled (zoom on Wix phones)
    const dpr = window.devicePixelRatio || 1;
    const snap = (v) => Math.round(v * dpr) / dpr;
    const sl = snap(S.left) - L.left, st = snap(S.top) - L.top;
    const sw = snap(S.right) - snap(S.left), sh = snap(S.bottom) - snap(S.top);
    const side = Math.min(sw, sh) / z;
    const x0 = sl / z + (sw / z - side) / 2;
    const y0 = st / z + (sh / z - side) / 2;
    const k = faceScale();
    const white = getComputedStyle(chatWidgetIcon).color || '#fff';
    const core = svg.querySelector('.saicf-bubble-core');
    const coreFill = (core && getComputedStyle(core).fill) || themeColor;
    const key = [x0, y0, side, k, white, coreFill].join('|');
    if (key === bubbleLaidKey && bubbleBitmap) return;
    // whole-pixel box around the drawing; the drawing keeps its exact sub-pixel spot inside it
    const bx = Math.floor(x0), by = Math.floor(y0);
    const bw = Math.ceil(x0 + side) - bx, bh = Math.ceil(y0 + side) - by;
    const cv = document.createElement('canvas');
    cv.width = bw * k;
    cv.height = bh * k;
    const ctx = cv.getContext('2d');
    ctx.scale(k, k);
    ctx.translate(x0 - bx, y0 - by);
    ctx.scale(side / 24, side / 24);
    ctx.fillStyle = white;
    ctx.fill(new Path2D(svg.querySelector('path').getAttribute('d')));
    ctx.fillStyle = coreFill;
    ctx.fill(new Path2D(roundedRectPath(5.4, 6.4, 13.2, 8, 2.1)));
    if (!bubbleBitmap) {
      bubbleBitmap = document.createElement('img');
      bubbleBitmap.className = 'saicf-bubble-bitmap';
      bubbleBitmap.alt = '';
      bubbleBitmap.setAttribute('aria-hidden', 'true');
      chatWidgetIcon.appendChild(bubbleBitmap);
    }
    bubbleBitmap.style.cssText = 'position:absolute;left:' + bx + 'px;top:' + by + 'px;width:' + bw + 'px;height:' + bh +
      'px;margin:0;padding:0;border:0;display:block;pointer-events:none;';
    bubbleBitmap.onload = () => { svg.style.visibility = 'hidden'; };
    bubbleBitmap.src = cv.toDataURL('image/png');
    bubbleLaidKey = key;
  }
  // Redraw only when the launcher really changes size (phone/desktop breakpoint), the pixel ratio or zoom changes, or
  // the device gains or loses a mouse. Phones fire window resize on every step of the toolbar sliding away during a
  // scroll; redrawing then made the badge and the launcher tremble (Robert, 2026-12-08). A ResizeObserver on the
  // launcher does nothing while the page scrolls.
  const relayoutFaces = () => {
    drawBubbleBitmap();
    if (unreadBadge.classList.contains('hidden')) return;
    const scaleNow = bitmapFaces() ? faceScale() : 0;
    if ((chatWidgetIcon.offsetWidth && chatWidgetIcon.offsetWidth !== badgeLaidAtSize) || scaleNow !== badgeLaidAtScale) layoutUnreadBadge();
  };
  const relayoutBadgeIfResized = relayoutFaces;
  if (window.ResizeObserver) new ResizeObserver(relayoutFaces).observe(chatWidgetIcon);
  else window.addEventListener('resize', relayoutBadgeIfResized, { passive: true });
  if (hoverMQ) {
    if (hoverMQ.addEventListener) hoverMQ.addEventListener('change', relayoutFaces);
    else if (hoverMQ.addListener) hoverMQ.addListener(relayoutFaces);
  }
  if (window.matchMedia && window.devicePixelRatio) {
    // pixel ratio changes (browser zoom, moving the window to another screen): one listener per ratio
    const watchRatio = () => {
      const mq = window.matchMedia('(resolution: ' + window.devicePixelRatio + 'dppx)');
      const onChange = () => { if (mq.removeEventListener) mq.removeEventListener('change', onChange); relayoutFaces(); watchRatio(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
    };
    watchRatio();
  }
  if (window.visualViewport) {
    // pinch zoom: redraw sharper once the zoom has settled; a scroll only compares one number
    let zoomSeen = window.visualViewport.scale || 1;
    let zoomTimer = 0;
    window.visualViewport.addEventListener('resize', () => {
      const zNow = window.visualViewport.scale || 1;
      if (Math.abs(zNow - zoomSeen) < 0.01 || !bitmapFaces()) return;
      zoomSeen = zNow;
      clearTimeout(zoomTimer);
      zoomTimer = setTimeout(relayoutFaces, 250);
    }, { passive: true });
  }

  const chatOverlay = document.createElement('div');
  chatOverlay.className = 'saicf-chat-overlay hidden';

  const chatWindow = document.createElement('div');
  chatWindow.className = 'saicf-chat-window hidden';

  const logoHTML = logo
    ? `<img src="${logo}" alt="Chat Logo" width="30" height="30" loading="lazy" decoding="async"
         style="height:30px;width:30px;border-radius:50%;object-fit:cover;"/>`
    : '';
  const headerHTML = `
    <div class="saicf-chat-header" style="background-color:${themeColor};">
      <div class="saicf-chat-header-title">
        <div class="saicf-logo-message-container">
          ${logoHTML}
          <span class="saicf-chat-title" style="color:${headerFontColor};">${widgetHeaderText}</span>
        </div>

        <div class="saicf-header-actions" aria-label="Chat actions">
          <!-- three dots -->
          <button class="saicf-ellipsis-btn" aria-label="More actions" title="More">
            <svg viewBox="8 200 432 112" fill="${headerFontColor}">
              <path d="M120 256a56 56 0 1 1-112 0 56 56 0 1 1 112 0zm160 0a56 56 0 1 1-112 0 56 56 0 1 1 112 0zm160 0a56 56 0 1 1-112 0 56 56 0 1 1 112 0z"/>
            </svg>
          </button>

          <!-- close X (unchanged) -->
          <button class="saicf-close-btn saicf-close-chat-widget-icon" aria-label="Close chat" style="color:${headerFontColor};">
            <svg viewBox="56 152 264 264">
              <path d="M310.6 361.4 233.3 284l77.3-77.3c12.5-12.5 12.5-32.8 0-45.3-12.5-12.5-32.8-12.5-45.3 0L188 238.7 110.7 161.4c-12.5-12.5-32.8-12.5-45.3 0-12.5 12.5-12.5 32.8 0 45.3l77.3 77.3-77.3 77.3c-12.5 12.5-12.5 32.8 0 45.3 12.5 12.5 32.8 12.5 45.3 0L188 327.3l77.3 77.3c12.5 12.5 32.8 12.5 45.3 0 12.5-12.5 12.5-32.8 0-45.3z"/>
            </svg>
          </button>

          <!-- dropdown menu -->
          <div class="saicf-menu" role="menu" hidden>
            <button class="saicf-menu-item saicf-menu-item--clear" role="menuitem">
              <svg viewBox="0 0 448 512" fill="currentColor">
                <path d="M135.2 17.7c2.9-10.7 12.7-17.7 23.8-17.7h129.9c11.1 0 20.9 7.1 23.8 17.7L328 32H432c8.8 0 16 7.2 16 16s-7.2 16-16 16H416 32 16C7.2 64 0 56.8 0 48S7.2 32 16 32H120l15.2-14.3zM64 96H384l-21.2 355.9c-1.5 25.1-22.3 44.1-47.4 44.1H132.6c-25.1 0-45.9-19-47.4-44.1L64 96z"/>
              </svg>
              Clear chat
            </button>
            ${liveSettings.show_request_button && agentAvailable ? `
            <button class="saicf-menu-item saicf-menu-item--agent" role="menuitem">
              <svg viewBox="0 0 512 512" fill="currentColor">
                <path d="M256 48C141.1 48 48 141.1 48 256c0 39.6 11.1 76.5 30.3 108L48 464l100-30.3c31.5 19.2 68.4 30.3 108 30.3 114.9 0 208-93.1 208-208S370.9 48 256 48z"/>
              </svg>
              ${liveSettings.request_button_text || 'Talk to a human'}
            </button>` : ''}
          </div>
        </div>
      </div>
    </div>
    <div class="saicf-agent-bar" style="background-color:${themeColor};color:${headerFontColor};" hidden>
      <span class="saicf-agent-bar-dot" aria-hidden="true"></span>
      <span class="saicf-agent-bar-text">
        <span class="saicf-agent-bar-name"></span>
        <span class="saicf-agent-bar-status"> is connected</span>
      </span>
    </div>
  `;
  // Sits above every panel state (config loading, pre-chat form, chat), so the
  // notice is on screen before the visitor can type, wherever the conversation
  // starts. Hidden only while a human agent has taken over — see syncAiDisclosure.
  const disclosureHTML = `
    <div class="saicf-ai-disclosure">
      <svg class="saicf-ai-disclosure-icon" viewBox="0 0 512 512" fill="${deriveDisclosureIconColor(themeColor)}" aria-hidden="true">
        <path d="M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM216 336l24 0 0-64-24 0c-13.3 0-24-10.7-24-24s10.7-24 24-24l48 0c13.3 0 24 10.7 24 24l0 88 8 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-80 0c-13.3 0-24-10.7-24-24s10.7-24 24-24zm40-208a32 32 0 1 1 0 64 32 32 0 1 1 0-64z"/>
      </svg>
      <span class="saicf-ai-disclosure-text">${resolveDisclosureText()}</span>
      <button class="saicf-ai-disclosure-dismiss" type="button" aria-label="Dismiss notice" title="Dismiss">
        <svg viewBox="32 96 320 320" aria-hidden="true">
          <path d="M342.6 150.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L192 210.7 86.6 105.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3L146.7 256 41.4 361.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L192 301.3 297.4 406.6c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L237.3 256 342.6 150.6z"/>
        </svg>
      </button>
    </div>
  `;

  // The badge's href stays our homepage, exactly as it always was: customers' sites carry it into the pages search
  // engines read, and those links count for the homepage. A person's click goes through the counting redirect instead
  // (one click per agent, no IP stored, then the /powered-by landing page in the browser's language, tagged so a signup
  // from there is tied to this agent): the href is swapped the moment the click starts, before the browser follows it.
  const POWERED_BY_HOME = 'https://www.ultimo-bots.com';
  const poweredByTrack = `https://portal.ultimo-bots.com/api/acquisition/powered-by?bot=${encodeURIComponent(botId)}&from=widget`;
  const poweredByHTML = removePoweredBy
    ? ((customBrandingText || customBrandingLogo)
      ? `
        <div class="saicf-powered-by">
          <${customBrandingUrl ? `a href="${customBrandingUrl.replace(/&/g, '&amp;')}" target="_blank" rel="noopener"` : 'span'}
            class="saicf-powered-by-text saicf-powered-by-text--custom">${customBrandingLogo
            ? `<img class="saicf-powered-by-logo" src="${customBrandingLogo.replace(/&/g, '&amp;')}" alt="${customBrandingText ? '' : 'Logo'}" loading="lazy" decoding="async">`
            : ''}${customBrandingText ? `<span class="saicf-powered-by-label">${customBrandingTextHtml}</span>` : ''}</${customBrandingUrl ? 'a' : 'span'}>
        </div>
      `
      : '')
    : `
        <div class="saicf-powered-by">
          <a class="saicf-powered-by-text"
            href="${POWERED_BY_HOME}"
            target="_blank"
            rel="noopener"
            title="${promotingText}">
            Powered by Ultimo Bots
          </a>
        </div>
      `;

  chatWindow.innerHTML = `
    ${headerHTML}
    ${disclosureHTML}
    <div class="saicf-config-loading">
      <svg class="saicf-config-spinner" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="currentColor">
        <path d="M304 48a48 48 0 1 0 -96 0 48 48 0 1 0 96 0zm0 416a48 48 0 1 0 -96 0 48 48 0 1 0 96 0zM48 304a48 48 0 1 0 0-96 48 48 0 1 0 0 96zm464-48a48 48 0 1 0 -96 0 48 48 0 1 0 96 0zM142.9 437A48 48 0 1 0 75 369.1 48 48 0 1 0 142.9 437zm0-294.2A48 48 0 1 0 75 75a48 48 0 1 0 67.9 67.9zM369.1 437A48 48 0 1 0 437 369.1 48 48 0 1 0 369.1 437z"/>
      </svg>
    </div>
    <div class="saicf-pre-chat-container hidden">
      <div class="saicf-pre-chat-header">
        <svg class="saicf-pre-chat-icon" style="color:${themeColor};" viewBox="0 0 640 512" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
          <path d="M208 352c114.9 0 208-78.8 208-176S322.9 0 208 0S0 78.8 0 176c0 38.6 14.7 74.3 39.6 103.4c-3.5 9.4-8.7 17.7-14.2 24.7c-4.8 6.2-9.7 11-13.3 14.3c-1.8 1.6-3.3 2.9-4.3 3.7c-.5 .4-.9 .7-1.1 .8l-.2 .2 0 0 0 0C1 327.2-1.4 334.4 .8 340.9S9.1 352 16 352c21.8 0 43.8-5.6 62.1-12.5c9.2-3.5 17.8-7.4 25.3-11.4C134.1 343.3 169.8 352 208 352zM448 176c0 112.3-99.1 196.9-216.5 207C255.8 457.4 336.4 512 432 512c38.2 0 73.9-8.7 104.7-23.9c7.5 4 16 7.9 25.2 11.4c18.3 6.9 40.3 12.5 62.1 12.5c6.9 0 13.1-4.5 15.2-11.1c2.1-6.6-.2-13.8-5.8-17.9l0 0 0 0-.2-.2c-.2-.2-.6-.4-1.1-.8c-1-.8-2.5-2-4.3-3.7c-3.6-3.3-8.5-8.1-13.3-14.3c-5.5-7-10.7-15.4-14.2-24.7c24.9-29 39.6-64.7 39.6-103.4c0-92.8-84.9-168.9-192.6-175.5c.4 5.1 .6 10.3 .6 15.5z"/>
        </svg>
        <h3>${preChatText.title}</h3>
        <p>${preChatText.subtitle}</p>
        <p class="saicf-pre-chat-note hidden">${preChatText.anyLanguage}</p>
      </div>
      <div class="saicf-pre-chat-fields"></div>
      <button class="saicf-pre-chat-submit" disabled>${preChatText.start}</button>
      ${poweredByHTML}
    </div>
    <div class="saicf-chat-body hidden"></div>
    <div class="saicf-chat-footer hidden">
      ${liveSettings.show_request_button && agentAvailable ? `
      <div class="saicf-live-cta-row">
        <button class="saicf-live-cta-btn" type="button">
          <svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">
            <path d="M256 48C141.1 48 48 141.1 48 256v40c0 13.3-10.7 24-24 24s-24-10.7-24-24V256C0 114.6 114.6 0 256 0S512 114.6 512 256V400.1c0 48.6-39.4 88-88.1 88L313.6 488c-8.3 14.3-23.8 24-41.6 24H240c-26.5 0-48-21.5-48-48s21.5-48 48-48h32c17.8 0 33.3 9.7 41.6 24l110.4 .1c22.1 0 40-17.9 40-40V256c0-114.9-93.1-208-208-208zM144 208h16c17.7 0 32 14.3 32 32V352c0 17.7-14.3 32-32 32H144c-35.3 0-64-28.7-64-64V272c0-35.3 28.7-64 64-64zm224 0c35.3 0 64 28.7 64 64v48c0 35.3-28.7 64-64 64H352c-17.7 0-32-14.3-32-32V240c0-17.7 14.3-32 32-32h16z"/>
          </svg>
          <span class="saicf-live-cta-btn-label">${liveSettings.request_button_text || 'Talk to a human'}</span>
        </button>
      </div>` : ''}
      <div class="saicf-predefined-container hidden"></div>
      ${poweredByHTML}
      ${filesOn ? '<div class="saicf-file-tray" hidden></div>' : ''}
      <div class="saicf-input-send-container">
        ${inputField ? '<div class="saicf-input-field">' : ''}
        <textarea class="saicf-chat-input" placeholder="${inputPlaceholder}" rows="1"></textarea>
        ${filesOn ? `
        <button class="saicf-mic-btn saicf-attach-btn" type="button" aria-label="${fileText.attach}" title="${fileText.attach}">
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
          </svg>
        </button>
        <input class="saicf-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/*,application/pdf" multiple hidden>` : ''}
        ${voiceInput ? `
        <button class="saicf-mic-btn" type="button" aria-label="${voiceText.start}" title="${voiceText.start}">
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>
          </svg>
        </button>` : ''}
        ${inputField ? '</div>' : ''}
        ${voiceInput ? `
        <div class="saicf-voice-bar" hidden>
          <button class="saicf-voice-cancel" type="button" aria-label="${voiceText.cancel}" title="${voiceText.cancel}">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
          <canvas class="saicf-voice-wave" aria-hidden="true"></canvas>
          <span class="saicf-voice-status" role="status" aria-live="polite">${voiceText.recording}</span>
          <button class="saicf-voice-done" type="button" aria-label="${voiceText.done}" title="${voiceText.done}" style="background-color:${themeColor};">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${headerFontColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
          </button>
        </div>` : ''}
        <button class="saicf-send-message" style="background-color:${themeColor};" aria-label="Send message">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" style="width: 16px; height: 16px; fill: ${headerFontColor};">
            <path d="M214.6 41.4c-12.5-12.5-32.8-12.5-45.3 0L7 203.6c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L160 140.3V464c0 17.7 14.3 32 32 32s32-14.3 32-32V140.3l107.6 108.7c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L214.6 41.4z"/>
          </svg>
        </button>
      </div>
    </div>
  `;

  const popUpContainer = document.createElement('div');

  (function zoomWidgetForWixMobile () {
    if (window.screen.width > 600) return;

    const vp = document.querySelector('meta[name="viewport"][id="wixMobileViewport"]');
    if (!vp) return;

    const m = /width\s*=\s*(\d+)/i.exec(vp.content || '');
    if (!m) return;

    const forcedWidth = +m[1];

    const physical    = window.screen.width;
    if (physical <= forcedWidth) return;

    const zoomFactor  = forcedWidth / physical;

    container.style.zoom = zoomFactor;
    container.style.setProperty('-moz-transform', `scale(${zoomFactor})`);
    container.style.setProperty('-moz-transform-origin', 'top left');
  })();

  popUpContainer.className = 'saicf-pop-up-container hidden';

  const popUpCloseBtn = document.createElement('button');
  popUpCloseBtn.className = 'saicf-pop-up-close';
  popUpCloseBtn.setAttribute('aria-label', 'Close pop-up message');
  popUpCloseBtn.type = 'button';
  popUpCloseBtn.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M3 3l6 6M9 3 3 9"/></svg>';
  {
    // corners like the launcher's (% of its height), the same rule as the message field's cards
    const r = Number(widgetBorderRadius);
    popUpContainer.style.setProperty('--saicf-teaser-r', String(Number.isFinite(r) ? Math.min(50, Math.max(0, r)) : 50));
  }
  popUpContainer.appendChild(popUpCloseBtn);

  welcomeMessages.forEach(msg => {
    if (!String(msg ?? '').trim()) return; // no empty card when the agent has no welcome message
    const msgEl = document.createElement('div');
    msgEl.className = 'saicf-pop-up-message';
    msgEl.innerHTML = msg.replace(/\n/g, '<br>');
    popUpContainer.appendChild(msgEl);

    msgEl.addEventListener('click', () => {
      // Only show welcome messages if pre-chat is completed or not required
      if (!requirePreChat || preChatCompleted) {
        ensureMarked().then(() => {
          if (chatBody.querySelectorAll('.saicf-message-row').length === 0) {
            welcomeMessages.forEach(msg => appendMessage(msg, 'bot', { skipSave: true }));
          }
        });
      }
      chatWindow.classList.remove('hidden');
      forceReflow(chatWindow);
      chatWindow.classList.add('show');
      gameCenter.setWindowOpen(true);
      chatOverlay.classList.remove('hidden');

      if (window.matchMedia('(max-width: 768px)').matches) {
        // Mobile: fullscreen window, launcher hidden underneath.
        chatWidgetIcon.classList.add('hidden');
        document.body.classList.add('no-scroll');
      } else {
        // Desktop: window opens above the launcher, which flips to a
        // close chevron and acts as the close button.
        chatWidgetIcon.classList.add('saicf-icon-open');
      }

      widgetOpenedOnce = true;
      markPopUpSeen();
      hidePopUp();
    });
  });

  widgetRoot.appendChild(chatWidgetIcon);
  widgetRoot.appendChild(chatOverlay);
  widgetRoot.appendChild(chatWindow);
  widgetRoot.appendChild(popUpContainer);

  if (horizontalAlignment === 'left') {
    chatWidgetIcon.classList.add('align-left');
    chatWindow.classList.add('align-left');
    popUpContainer.classList.add('align-left');
  }
  if (verticalAlignment === 'elevated') {
    chatWidgetIcon.classList.add('elevated');
    chatWindow.classList.add('elevated');
    popUpContainer.classList.add('elevated');
  }

  const dynamicStyleEl = document.createElement('style');
  dynamicStyleEl.textContent = `
    /* While open, the launcher shows the chevron on the theme colour —
       matters for custom image icons, which have no background of
       their own (the image fades out in the open state). */
    .saicf-chat-widget-icon.saicf-icon-open {
      background-color: ${themeColor};
    }
    .saicf-input-send-container button:hover {
      background-color: ${hoverColor} !important;
    }
    .widget-user-message {
      background-color: ${themeColor} !important;
    }
    .saicf-loading-dots div {
      background-color: ${themeColor} !important;
    }
    /* Status-timeline accent (pulse, check, shimmer highlight) follows the
       customer's theme color; rgb triplet so rgba() shadows/gradients work. */
    .saicf-chat-window {
      --saicf-status-rgb: ${statusAccentRgb};
    }
    .saicf-config-spinner {
      color: ${themeColor};
    }
    .saicf-pre-chat-submit {
      background-color: ${themeColor} !important;
    }
    .saicf-pre-chat-submit:hover:not(:disabled) {
      background-color: ${hoverColor} !important;
    }
    .saicf-pre-chat-icon {
      fill: ${themeColor};
    }
    .saicf-pre-chat-field input:focus {
      border-color: ${themeColor};
      box-shadow: 0 0 0 3px ${themeColor}22;
    }
    /* "Talk to a human" CTA — derived from theme + header font so the
       button reads as part of the same brand surface as the header. */
    .saicf-live-cta-btn {
      color: ${liveCtaColors.fg} !important;
      background: ${liveCtaColors.bg} !important;
      border-color: ${liveCtaColors.border} !important;
    }
    .saicf-live-cta-btn:hover:not(.is-disabled) {
      background: ${liveCtaColors.hoverBg} !important;
      border-color: ${liveCtaColors.hoverBg} !important;
    }
    .saicf-live-cta-btn:active:not(.is-disabled) {
      background: ${liveCtaColors.activeBg} !important;
      border-color: ${liveCtaColors.activeBg} !important;
    }
    /* "X has joined the chat" right after the wait: same surface as the
       header, so it reads as the moment the visitor was waiting for. */
    @keyframes saicf-arrival-pulse {
      0%   { box-shadow: 0 0 0 0 ${themeColor}66; }
      70%  { box-shadow: 0 0 0 10px ${themeColor}00; }
      100% { box-shadow: 0 0 0 0 ${themeColor}00; }
    }
    .saicf-system-notice.is-arrival .saicf-system-notice-text {
      background: ${liveCtaColors.bg};
      color: ${liveCtaColors.fg};
      font-weight: 600;
      padding: 6px 14px;
      animation: saicf-arrival-pulse 1.6s ease-out 3;
    }
    @media (prefers-reduced-motion: reduce) {
      .saicf-system-notice.is-arrival .saicf-system-notice-text { animation: none; }
    }
    /* Product gallery: the "View" CTA text and the scroll-arrow hover state
       pick up the bot's configured theme colour. */
    .ub-pc-cta {
      color: ${themeColor};
    }
    .ub-pc-arrow:hover {
      background: ${themeColor};
      color: #fff;
      border-color: ${themeColor};
    }
    /* Buy button + variant sheet share the brand surface with the header. */
    .ub-pc-buy-btn {
      background: ${themeColor};
      color: ${headerFontColor};
    }
    .ub-pc-sheet-add {
      background: ${themeColor};
      color: ${headerFontColor};
    }
    .ub-pc-sheet-cart-link { color: ${themeColor}; }
    /* Calm focus: a brand-coloured border only — a spread box-shadow ring reads
       as a stray border/glow next to the reference design. */
    .ub-pc-sheet-select:focus {
      outline: none;
      border-color: ${themeColor};
    }
  `;
  shadowRoot.appendChild(dynamicStyleEl);

  const closeChatBtn   = chatWindow.querySelector('.saicf-close-btn');
  // A branding logo that cannot load leaves no broken-image box, only the text.
  chatWindow.querySelectorAll('.saicf-powered-by-logo').forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));
  const chatBody       = chatWindow.querySelector('.saicf-chat-body');
  const chatFooter     = chatWindow.querySelector('.saicf-chat-footer');

  // Wrap chatBody for scroll-down button positioning
  const chatBodyWrapper = document.createElement('div');
  chatBodyWrapper.className = 'saicf-chat-body-wrapper';
  chatBody.parentElement.insertBefore(chatBodyWrapper, chatBody);
  chatBodyWrapper.appendChild(chatBody);

  // Waiting-room games. Mounted on the chat WINDOW, not the body wrapper: the
  // game replaces everything under the header (disclosure strip, messages,
  // quick replies, composer) so it gets the full height and never scrolls.
  // Pure UI: it owns no live-chat state, see src/games/index.js. The
  // leaderboard is per website; the session token proves a round came from a
  // visitor who is really waiting (backend /api/live/games).
  // The games (code + their CSS) are an on-demand part of the core (dist/core/games.<hash>.js): fetched only when a
  // visitor really waits for a live agent (armOffer). Until then gameCenter is a small stand-in with the same three
  // calls. If the part cannot be fetched, the wait simply shows no game offer; the next wait tries again.
  const gameCenterOptions = () => ({
    mountTarget: chatWindow,
    bestKey: (game) => `ultimo_game_best-${botId}-${game}`,
    leaderboard: {
      async fetch(game) {
        const q = new URLSearchParams({ bot_id: botId, session_id: sessionId });
        const res = await fetch(`https://portal.ultimo-bots.com/api/live/games/${game}/leaderboard?${q}`);
        return res.ok ? res.json() : null;
      },
      async submit(game, score, durationMs) {
        const res = await fetch(`https://portal.ultimo-bots.com/api/live/games/${game}/score?bot_id=${encodeURIComponent(botId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bot_id: botId,
            session_id: sessionId,
            session_token: getStoredSessionToken(),
            score,
            duration_ms: durationMs,
          }),
        });
        return res.ok ? res.json() : null;
      },
    },
  });
  const gameCenter = (() => {
    let impl = null;
    let loading = null;
    let windowOpen = false;
    let waitGen = 0; // bumped by teardown(): an offer whose wait ended while the part was loading is dropped
    const load = () => {
      if (impl) return Promise.resolve(impl);
      if (!loading) {
        loading = import(/* webpackChunkName: "games" */ './games/index.js').then((m) => {
          const css = document.createElement('style');
          css.textContent = m.gameStyles(themeColor);
          shadowRoot.appendChild(css);
          impl = m.createGameCenter(gameCenterOptions());
          impl.setWindowOpen(windowOpen);
          return impl;
        }, (err) => {
          loading = null; // the next wait tries again
          try { console.warn('Ultimo Bots: waiting-room games could not be loaded', err && err.message); } catch (_e) { /* */ }
          return null;
        });
      }
      return loading;
    };
    return {
      armOffer(noticeEl) {
        const gen = waitGen;
        load().then((gc) => { if (gc && gen === waitGen && noticeEl && noticeEl.isConnected) gc.armOffer(noticeEl); });
      },
      teardown() {
        waitGen += 1;
        if (impl) impl.teardown();
      },
      setWindowOpen(open) {
        windowOpen = !!open;
        if (impl) impl.setWindowOpen(windowOpen);
      },
    };
  })();

  // Create spacer + sentinel elements for scroll positioning
  const bottomSpacerEl = document.createElement('div');
  bottomSpacerEl.style.flexShrink = '0';
  chatBody.appendChild(bottomSpacerEl);

  const messagesEndEl = document.createElement('div');
  chatBody.appendChild(messagesEndEl);

  // Create scroll-down button
  const scrollDownBtn = document.createElement('button');
  scrollDownBtn.className = 'saicf-scroll-to-bottom-btn';
  scrollDownBtn.setAttribute('aria-label', 'Scroll to latest');
  scrollDownBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512" width="14" height="14"><path d="M169.4 470.6c12.5 12.5 32.8 12.5 45.3 0l160-160c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L224 370.8V64c0-17.7-14.3-32-32-32s-32 14.3-32 32v306.7L54.6 265.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l160 160z" fill="currentColor"/></svg>';
  scrollDownBtn.addEventListener('click', () => {
    // In live agent mode, just scroll to bottom — no spacer logic
    if (liveSessionStatus === 'agent_joined' || liveSessionStatus === 'agent_requested') {
      scrollToBottom();
      scrollDownBtn.classList.remove('visible');
      return;
    }
    // Recalculate spacer, then smooth-scroll to the anchor position.
    userScrolledAway = false;
    programmaticScroll = true;
    recalcSpacer();
    const allUserMsgs = chatBody.querySelectorAll('.saicf-message-row.user');
    const lastUserMsg = allUserMsgs[allUserMsgs.length - 1];
    if (spacerActive && lastUserMsg) {
      smoothScrollTarget = lastUserMsg.offsetTop - TOP_MARGIN;
    } else {
      smoothScrollTarget = chatBody.scrollHeight - chatBody.clientHeight;
    }
    chatBody.scrollTo({ top: smoothScrollTarget, behavior: 'smooth' });
    scrollDownBtn.classList.remove('visible');
  });
  chatBodyWrapper.appendChild(scrollDownBtn);
  const chatInput      = chatWindow.querySelector('.saicf-chat-footer textarea');
  const sendMessageBtn = chatWindow.querySelector('.saicf-send-message');
  const micBtn         = chatWindow.querySelector('.saicf-mic-btn:not(.saicf-attach-btn)');
  const ellipsisBtn    = chatWindow.querySelector('.saicf-ellipsis-btn');
  const actionsWrap    = chatWindow.querySelector('.saicf-header-actions');
  const menu           = chatWindow.querySelector('.saicf-menu');
  const clearBtn       = chatWindow.querySelector('.saicf-menu-item--clear');
  const configLoading  = chatWindow.querySelector('.saicf-config-loading');
  const aiDisclosure   = chatWindow.querySelector('.saicf-ai-disclosure');

  // ── Files in the chat (FILE_TEXT; backend controller/chat_attachments/) ──────────────────────────────────────
  // The paperclip (and paste / drop) picks photos and PDFs; photos are shrunk in the browser first. Each file goes
  // up at once (POST /api/chat-attachments/upload/{bot}, bound to this conversation) and waits above the field
  // with a small preview; the message then names only the files' ids. Nothing we store has a public address: the
  // visitor's preview is local, the sent message keeps a tiny thumbnail for the restored transcript.
  const fileTray  = chatWindow.querySelector('.saicf-file-tray');
  const attachBtn = chatWindow.querySelector('.saicf-attach-btn');
  const fileInput = chatWindow.querySelector('.saicf-file-input');
  let pendingFiles = [];
  const FILE_ERRORS = { unsupported_type: 'unsupported_type', too_large: 'too_large', too_many_pixels: 'too_large',
    too_many: 'too_many', limit: 'limit', storage_full: 'limit', attachments_off: 'off' };

  function fileEsc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderFileTray() {
    if (!fileTray) return;
    if (!pendingFiles.length) { fileTray.hidden = true; fileTray.innerHTML = ''; return; }
    fileTray.hidden = false;
    fileTray.innerHTML = pendingFiles.map((f) => {
      // the extension on the tile ("PDF", "ZIP"): a refused file stays recognisable
      const ext = String(f.name || '').includes('.') ? String(f.name).split('.').pop().slice(0, 4).toUpperCase() : 'FILE';
      const preview = f.thumb ? `<img src="${fileEsc(f.thumb)}" alt="">` : `<span class="saicf-file-doc">${fileEsc(ext)}</span>`;
      const label = f.status === 'uploading' ? fileText.uploading : f.status === 'error' ? f.error : f.name;
      return `<div class="saicf-file-chip is-${f.status}" data-local="${fileEsc(f.localId)}" title="${fileEsc(label)}">${preview}` +
        `<span class="saicf-file-name">${fileEsc(label)}</span>` +
        `<button type="button" aria-label="${fileEsc(fileText.remove)}" data-remove="${fileEsc(f.localId)}">×</button></div>`;
    }).join('') + `<div class="saicf-file-note">${fileEsc(fileNoticeText)}</div>`;
  }

  function clearPendingFiles() {
    pendingFiles = [];
    renderFileTray();
  }

  function shrinkImage(file) {
    return new Promise((resolve) => {
      let url;
      try { url = URL.createObjectURL(file); } catch { resolve({ blob: file, thumb: null }); return; }
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight;
          const scale = Math.min(1, FILE_MAX_IMAGE_EDGE / Math.max(w, h));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * scale));
          c.height = Math.max(1, Math.round(h * scale));
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const t = document.createElement('canvas');
          const ts = Math.min(1, 240 / Math.max(w, h));
          t.width = Math.max(1, Math.round(w * ts));
          t.height = Math.max(1, Math.round(h * ts));
          const tctx = t.getContext('2d');
          tctx.fillStyle = '#fff';
          tctx.fillRect(0, 0, t.width, t.height);
          tctx.drawImage(img, 0, 0, t.width, t.height);
          const thumb = t.toDataURL('image/jpeg', 0.7);
          c.toBlob((blob) => {
            URL.revokeObjectURL(url);
            resolve({ blob: blob || file, thumb });
          }, 'image/jpeg', 0.85);
        } catch {
          URL.revokeObjectURL(url);
          resolve({ blob: file, thumb: null });
        }
      };
      // a format the browser cannot show (e.g. HEIC): sent as it is, the server says whether it can read it
      img.onerror = () => { URL.revokeObjectURL(url); resolve({ blob: file, thumb: null }); };
      img.src = url;
    });
  }

  async function uploadPendingFile(entry, blob, name) {
    const form = new FormData();
    form.append('file', blob, name);
    form.append('session_id', sessionId);
    form.append('platform', 'website');
    try {
      const res = await fetch(`https://portal.ultimo-bots.com/api/chat-attachments/upload/${encodeURIComponent(botId)}`, {
        method: 'POST', body: form, credentials: 'omit',
      });
      let data = {};
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.ok && data.status === 'ready' && data.id) {
        entry.status = 'ready';
        entry.id = data.id;
      } else {
        entry.status = 'error';
        const key = FILE_ERRORS[data.reason || data.detail] ||
          (res.status === 403 ? 'off' : res.status === 429 ? 'limit' : res.status === 413 ? 'too_large' : 'failed');
        entry.error = fileText[key] || fileText.failed;
      }
    } catch {
      entry.status = 'error';
      entry.error = fileText.failed;
    }
    renderFileTray();
  }

  function addFiles(list) {
    if (!filesOn || !list) return;
    const files = Array.from(list);
    for (const file of files) {
      if (pendingFiles.length >= FILE_MAX_PER_MESSAGE) {
        pendingFiles.push({ localId: `f${Date.now()}${Math.random().toString(36).slice(2, 6)}`, name: file.name,
          kind: 'document', status: 'error', error: fileText.too_many });
        break;
      }
      const isImage = /^image\//.test(file.type || '');
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
      const entry = { localId: `f${Date.now()}${Math.random().toString(36).slice(2, 6)}`, name: file.name || fileText.image,
        kind: isImage ? 'image' : 'document', status: 'uploading', thumb: null };
      pendingFiles.push(entry);
      if (!isImage && !isPdf) {
        entry.status = 'error';
        entry.error = fileText.unsupported_type;
        continue;
      }
      if (isPdf && file.size > FILE_MAX_DOCUMENT_BYTES) {
        entry.status = 'error';
        entry.error = fileText.too_large;
        continue;
      }
      (async () => {
        if (isImage) {
          const shrunk = await shrinkImage(file);
          entry.thumb = shrunk.thumb;
          renderFileTray();
          const base = String(file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
          await uploadPendingFile(entry, shrunk.blob, shrunk.blob === file ? file.name : `${base}.jpg`);
        } else {
          await uploadPendingFile(entry, file, file.name);
        }
      })();
    }
    renderFileTray();
  }

  if (filesOn && attachBtn && fileInput) {
    attachBtn.addEventListener('click', () => { if (!isBusy) fileInput.click(); });
    fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
    fileTray.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-remove]') : null;
      if (!btn) return;
      pendingFiles = pendingFiles.filter((f) => f.localId !== btn.getAttribute('data-remove'));
      renderFileTray();
    });
    chatInput.addEventListener('paste', (e) => {
      const files = e.clipboardData && e.clipboardData.files;
      if (files && files.length) {
        addFiles(files);
        if (!(e.clipboardData.getData('text') || '').trim()) e.preventDefault();
      }
    });
    chatWindow.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
        chatWindow.classList.add('saicf-drop-active');
      }
    });
    chatWindow.addEventListener('dragleave', (e) => {
      if (!chatWindow.contains(e.relatedTarget)) chatWindow.classList.remove('saicf-drop-active');
    });
    chatWindow.addEventListener('drop', (e) => {
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      chatWindow.classList.remove('saicf-drop-active');
      addFiles(e.dataTransfer.files);
    });
  }

  // The sent files above the visitor's text (a small thumbnail stays in the restored transcript).
  function attachSentFiles(row, files) {
    const bubble = row && row.querySelector('.saicf-widget-message');
    if (!bubble || !files.length) return;
    const html = files.map((f) => (f.thumb
      ? `<img src="${fileEsc(f.thumb)}" alt="${fileEsc(f.name)}">`
      : `<span class="saicf-sent-doc">${fileEsc(f.kind === 'image' ? fileText.image : fileText.document)}: ${fileEsc(f.name)}</span>`)).join('');
    bubble.insertAdjacentHTML('afterbegin', `<div class="saicf-sent-files">${html}</div>`);
  }

  // The visitor may dismiss the notice (by then they have been informed, which
  // is what Art. 50(1) asks for); the customer may not. Kept in memory only, so
  // it is back on the next page load rather than suppressed for good. It also
  // steps aside while a human agent is in the chat, where it would be wrong.
  let aiDisclosureDismissed = false;
  function syncAiDisclosure() {
    if (!aiDisclosure) return;
    const liveAgentConnected = !!chatWindow.querySelector('.saicf-agent-bar.is-visible');
    aiDisclosure.classList.toggle('hidden', aiDisclosureDismissed || liveAgentConnected);
  }
  const aiDisclosureDismissBtn = chatWindow.querySelector('.saicf-ai-disclosure-dismiss');
  if (aiDisclosureDismissBtn) {
    aiDisclosureDismissBtn.addEventListener('click', () => {
      aiDisclosureDismissed = true;
      syncAiDisclosure();
    });
  }

  const preChatContainer = chatWindow.querySelector('.saicf-pre-chat-container');
  const preChatFieldsContainer = chatWindow.querySelector('.saicf-pre-chat-fields');
  const preChatSubmitBtn = chatWindow.querySelector('.saicf-pre-chat-submit');

  // Pre-chat form state
  const preChatFormValues = {};

  // Function to render pre-chat form fields
  // the field's label in the visitor's language (translated by the backend), else the owner's label
  function preChatLabel(field) {
    const labels = field.user_display_i18n && field.user_display_i18n.labels;
    const text = String((labels && labels[preChatLang]) || field.user_display || field.name || '');
    // first letter only: "capitalize" on every word turned translations into "Nom De L'entreprise"
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function renderPreChatFields() {
    preChatFieldsContainer.innerHTML = '';
    const note = preChatContainer.querySelector('.saicf-pre-chat-note');
    if (note) note.classList.toggle('hidden', !preChatAnyLanguage);

    preChatFields.forEach(field => {
      const fieldWrapper = document.createElement('div');
      fieldWrapper.className = 'saicf-pre-chat-field';

      const label = document.createElement('label');
      const fieldLabel = preChatLabel(field);
      label.textContent = fieldLabel;
      label.setAttribute('for', `prechat-field-${field.id}`);

      const input = document.createElement('input');
      input.type = field.name.toLowerCase().includes('email') ? 'email' : 'text';
      input.id = `prechat-field-${field.id}`;
      input.placeholder = fieldLabel;
      input.required = true;

      preChatFormValues[field.id] = '';

      input.addEventListener('input', (e) => {
        preChatFormValues[field.id] = e.target.value;
        validatePreChatForm();
      });

      fieldWrapper.appendChild(label);
      fieldWrapper.appendChild(input);
      preChatFieldsContainer.appendChild(fieldWrapper);
    });
  }

  // Function to validate pre-chat form
  function validatePreChatForm() {
    const allFilled = preChatFields.every(field => {
      const value = preChatFormValues[field.id];
      return value && value.trim() !== '';
    });
    preChatSubmitBtn.disabled = !allFilled;
  }

  // Function to submit pre-chat form
  async function submitPreChatForm() {
    preChatSubmitBtn.disabled = true;
    preChatSubmitBtn.textContent = preChatText.submitting;

    try {
      // Build params object matching chatModal.js format: {fieldName: value}
      const params = {};
      preChatFields.forEach(field => {
        params[field.name] = preChatFormValues[field.id];
      });

      const response = await fetch(`https://portal.ultimo-bots.com/api/leads/pre_chat?bot_id=${encodeURIComponent(botId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bot_id: botId,
          session_id: sessionId,
          params: params
        })
      });

      if (!response.ok) {
        throw new Error('Failed to submit pre-chat form');
      }

      preChatCompleted = true;
      localStorage.setItem(PRE_CHAT_KEY, '1');

      // Treat pre-chat submission as the start of a chat: kick off the
      // heartbeat so the backend creates the live session row and fires the
      // standard `new_chat` notification (toast + email) to the bot owner.
      // Without this, no notification would ever fire for visitors who fill
      // out the pre-chat form and then leave before sending a message.
      if (!liveHeartbeatStarted) {
        liveHeartbeatStarted = true;
        try { await sendHeartbeat(); } catch { /* non-fatal */ }
        startHeartbeat();
      }

      // Transition to chat view
      preChatContainer.classList.add('hidden');
      chatBodyWrapper.classList.remove('hidden');
      chatBody.classList.remove('hidden');
      chatFooter.classList.remove('hidden');

      // Load chat history or show welcome messages
      if (chatBody.querySelectorAll('.saicf-message-row').length === 0) {
        await loadChatHistory();
        if (chatBody.querySelectorAll('.saicf-message-row').length === 0) {
          await ensureMarked();
          welcomeMessages.forEach(msg => appendMessage(msg, 'bot', { skipSave: true }));
        }
      }
      // A message the visitor wrote into the field next to the closed widget waited for the form: send it now.
      if (teaserPendingMessage) {
        const waiting = teaserPendingMessage;
        teaserPendingMessage = null;
        chatInput.value = waiting;
        resizeTextarea(chatInput);
        if (!isBusy) sendMessage();
      }
    } catch (err) {
      console.error('Error submitting pre-chat form:', err);
      preChatSubmitBtn.textContent = preChatText.start;
      preChatSubmitBtn.disabled = false;
    }
  }

  // Pre-chat submit handler
  preChatSubmitBtn.addEventListener('click', () => {
    submitPreChatForm();
  });

  // Hide loading spinner and show appropriate view (with 200ms minimum)
  function initializeWidgetView() {
    const elapsed = Date.now() - startTime;
    const minDelay = 200;
    const remainingDelay = Math.max(0, minDelay - elapsed);

    setTimeout(() => {
      configLoading.classList.add('hidden');

      if (requirePreChat && !preChatCompleted) {
        renderPreChatFields();
        chatBodyWrapper.classList.add('hidden');
        preChatContainer.classList.remove('hidden');
      } else {
        chatBody.classList.remove('hidden');
        chatFooter.classList.remove('hidden');
      }
    }, remainingDelay);
  }

  // Initialize the widget view
  initializeWidgetView();

function toggleMenu(open) {
  const willOpen = typeof open === 'boolean' ? open : !menu.classList.contains('is-open');
  menu.classList.toggle('is-open', willOpen);
  if (willOpen) {
    menu.removeAttribute('aria-hidden');
    menu.removeAttribute('hidden');
  } else {
    menu.setAttribute('aria-hidden', 'true');
    menu.setAttribute('hidden', '');
  }
}


  shadowRoot.addEventListener('click', (e) => {
    if (!menu.classList.contains('is-open')) return;
    if (actionsWrap.contains(e.target)) return;
    toggleMenu(false);
  });

  shadowRoot.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('is-open')) toggleMenu(false);
  });

  ellipsisBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMenu();
  });

  function doClearChat() {
    // W17: Teardown live chat state for old session
    // NB: this path sets liveSessionStatus directly and never goes through
    // setLiveSessionStatusFn, so the game has to be torn down explicitly here.
    gameCenter.teardown();
    stopHeartbeat();
    stopAgentPolling();
    hideAgentTyping();
    if (liveWs) { try { liveWs.close(); } catch(e) {} liveWs = null; }
    wsConnected = false;
    wsConnecting = false;
    liveSessionStatus = 'active';
    lastAgentMessageId = 0; // W5
    agentRequestPending = false;
    joinAckSent = false;
    hideAgentBar();
    if (visitorTypingTimer) { clearTimeout(visitorTypingTimer); visitorTypingTimer = null; }
    visitorIsTyping = false;

    // Reset the agent button text back to default
    if (requestAgentBtn) {
      const svgMarkup = requestAgentBtn.querySelector('svg')?.outerHTML || '';
      requestAgentBtn.innerHTML = svgMarkup + ` ${liveSettings.request_button_text || 'Talk to a human'}`;
      requestAgentBtn.classList.remove('is-disabled');
    }
    // Remove any waiting notice with cancel button
    const waitingCancel = chatBody.querySelector('.saicf-cancel-request');
    if (waitingCancel) waitingCancel.closest('.saicf-system-notice')?.remove();

    // End old session in backend so it disappears from the portal.
    // We deliberately use fetch({ keepalive, credentials: 'omit' }) instead
    // of navigator.sendBeacon — sendBeacon always sends cookies, and the
    // backend's CORS responds with Access-Control-Allow-Origin: *, which
    // browsers reject for credentialed requests.
    if (liveHeartbeatStarted) {
      try {
        const tok = getStoredSessionToken();
        const payload = { session_id: sessionId, bot_id: botId };
        if (tok) payload.session_token = tok;
        fetch(`https://portal.ultimo-bots.com/api/live/disconnect?bot_id=${encodeURIComponent(botId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'omit',
          keepalive: true,
        }).catch(() => { /* non-fatal */ });
      } catch { /* non-fatal */ }
    }

    // The old session is gone — drop its token too so we don't accidentally
    // replay it against the new session_id we're about to mint.
    setStoredSessionToken(null);
    wsAuthenticated = false;

    // Old history first, new session id last: other tabs react to the id and
    // must not find the old history under it.
    convRemove(CONV_HISTORY_KEY);
    convRemove(CONV_AGENT_MSG_KEY);
    convRemove(CONV_RESUME_KEY);
    sessionId = generateSessionId();
    convSet(CONV_SESSION_KEY, sessionId);
    clearPendingFiles();  // the files belonged to the old conversation

    // W17: Don't restart heartbeat for new session — wait for first message
    liveHeartbeatStarted = false;

    clearChatBody();

    if (Array.isArray(welcomeMessages) && welcomeMessages.length) {
      welcomeMessages.forEach(msg => appendMessage(msg, 'bot', { skipSave: true }));
    }

    chatInput.focus();
  }

  function clearChatBody() {
    chatBody.innerHTML = '';

    // Re-add spacer elements after clearing
    chatBody.appendChild(bottomSpacerEl);
    chatBody.appendChild(messagesEndEl);
    bottomSpacerEl.style.height = '0px';
    spacerActive = false;
    programmaticScroll = false;
    pendingUserScroll = false;
    smoothScrollTarget = null;
    userScrolledAway = false;
    // A cleared chat has nothing to scroll to — the arrow must never
    // survive the clear (it lives in the wrapper, not in chatBody).
    statusTimelineRemove();
    scrollDownBtn.classList.remove('visible');

    const loadingRow = chatBody.querySelector('.saicf-loading-row');
    if (loadingRow) {
      loadingRow.remove();
    } else {
      const legacyDots = chatBody.querySelector('.saicf-loading-dots');
      if (legacyDots) legacyDots.remove();
    }
    resetStreamingBotMessage();
  }

  clearBtn.addEventListener('click', (e) => {
    e.preventDefault();
    toggleMenu(false);

    // Show inline confirm if agent is connected or requested
    if (liveSessionStatus === 'agent_joined' || liveSessionStatus === 'agent_requested') {
      const overlay = document.createElement('div');
      overlay.className = 'saicf-confirm-overlay';
      overlay.innerHTML = `
        <div class="saicf-confirm-box">
          <p>This will disconnect the live agent. Clear chat?</p>
          <div class="saicf-confirm-actions">
            <button class="saicf-confirm-cancel">Cancel</button>
            <button class="saicf-confirm-ok">Clear</button>
          </div>
        </div>
      `;
      overlay.querySelector('.saicf-confirm-cancel').addEventListener('click', () => overlay.remove());
      overlay.querySelector('.saicf-confirm-ok').addEventListener('click', () => {
        overlay.remove();
        doClearChat();
      });
      chatWindow.appendChild(overlay);
      return;
    }

    doClearChat();
  });

  const _origCloseChat = closeChat;
  closeChat = function () {
    toggleMenu(false);
    resetStreamingBotMessage();
    _origCloseChat();
  };

  let isBusy = false;
  let pendingUserScroll = false;
  let spacerActive = false;
  let programmaticScroll = false;
  let isStreamingState = false;
  let userScrolledAway = false;
  let ignoreScrollEvents = false;
  let smoothScrollTarget = null; // store target so completion check is exact
  // Agent activity timeline state (functions live next to setLoading below;
  // declared here because updateScrollDownVisibility reads statusCollapsing).
  let statusRowEl = null;        // the .saicf-status-row block (avatar + bubble)
  let statusListEl = null;       // the .saicf-status-timeline bubble
  let statusStepEls = new Map(); // step key -> row element (insertion-ordered)
  let statusCollapsing = false;  // fade-out running; buffer, don't render text
  let statusCollapseTimer = null;
  let statusDetailTimer = null;  // typewriter for the newest step's detail
  const TOP_MARGIN = 6;
  // The chat body's bottom padding inflates scrollHeight but sits BELOW the
  // spacer — unaccounted it puts the pinned position exactly that many px
  // above the absolute bottom (leftover scrollbar travel after the arrow).
  const CHAT_BODY_PAD_BOTTOM = parseFloat(getComputedStyle(chatBody).paddingBottom) || 0;
  const isMobile = window.matchMedia('(max-width: 768px)').matches;

  // Recalculate spacer so user message stays at top.
  // Key insight: lastUserMsg.offsetTop is CONSTANT during streaming
  // (only content below it changes). So the target scrollTop is always
  // lastUserMsg.offsetTop - TOP_MARGIN. Setting scrollTop to a value
  // it already holds is a no-op (no event, no jitter).
  function recalcSpacer() {
    // In live agent mode, spacer is always disabled — scroll-to-bottom only
    if (liveSessionStatus === 'agent_joined' || liveSessionStatus === 'agent_requested') {
      bottomSpacerEl.style.height = '0px';
      spacerActive = false;
      return 0;
    }
    if (!bottomSpacerEl || !chatBody) return 0;
    const allUserMsgs = chatBody.querySelectorAll('.saicf-message-row.user');
    const lastUserMsg = allUserMsgs[allUserMsgs.length - 1];
    if (!lastUserMsg) return 0;

    const containerH = chatBody.clientHeight;
    const msgOffsetTop = lastUserMsg.offsetTop;  // constant during streaming
    const naturalContentH = bottomSpacerEl.offsetTop;
    const contentBelowUserMsg = naturalContentH - msgOffsetTop;
    // Includes the body's bottom padding so the pinned position IS the
    // absolute scroll bottom (no leftover travel after the arrow click).
    const neededSpacer = Math.max(0, containerH - contentBelowUserMsg - TOP_MARGIN - CHAT_BODY_PAD_BOTTOM);
    bottomSpacerEl.style.height = neededSpacer + 'px';
    spacerActive = neededSpacer > 0;

    // Anchor scroll so user msg stays at TOP_MARGIN from viewport top.
    // msgOffsetTop is constant during streaming, so when already correct
    // chatBody.scrollTop === target and the assignment is a true no-op.
    // Skip when: user scrolled away, or desktop smooth scroll in progress.
    if (spacerActive && !userScrolledAway && !programmaticScroll) {
      const target = msgOffsetTop - TOP_MARGIN;
      if (Math.abs(chatBody.scrollTop - target) > 1) {
        ignoreScrollEvents = true;
        chatBody.scrollTop = target;
        requestAnimationFrame(() => { ignoreScrollEvents = false; });
      }
    }

    return neededSpacer;
  }

  // Position user message at top after sending.
  function doPositioning() {
    // In live agent mode, just scroll to bottom — no spacer pinning
    if (liveSessionStatus === 'agent_joined' || liveSessionStatus === 'agent_requested') {
      pendingUserScroll = false;
      scrollToBottom();
      return;
    }
    if (!chatBody || !pendingUserScroll) return;
    pendingUserScroll = false;

    // Collapsing the spacer to re-measure clamps scrollTop upward whenever
    // the raw content is shorter than the viewport — remember the visitor's
    // position and restore it after sizing, or the smooth scroll below
    // starts at the TOP and visibly rides down the whole history.
    const prevScrollTop = chatBody.scrollTop;

    // Reset spacer for fresh measurement
    bottomSpacerEl.style.height = '0px';
    spacerActive = false;

    // Size the spacer. Set programmaticScroll FIRST so recalcSpacer
    // skips its instant anchor — we want a smooth scroll instead.
    programmaticScroll = true;
    recalcSpacer();
    chatBody.scrollTop = prevScrollTop;

    if (spacerActive) {
      // Scroll to the exact anchor value (msgOffsetTop - TOP_MARGIN),
      // not scrollHeight - clientHeight, so there's zero discrepancy
      // when the smooth scroll completes.
      const allUserMsgs = chatBody.querySelectorAll('.saicf-message-row.user');
      const lastUserMsg = allUserMsgs[allUserMsgs.length - 1];
      smoothScrollTarget = lastUserMsg ? lastUserMsg.offsetTop - TOP_MARGIN : 0;
      chatBody.scrollTo({ top: smoothScrollTarget, behavior: 'smooth' });
    } else {
      programmaticScroll = false;
    }
  }

  // Track scroll-down button visibility
  function updateScrollDownVisibility() {
    if (!chatBody) return;
    // Hide during smooth scroll animation
    if (programmaticScroll) {
      scrollDownBtn.classList.remove('visible');
      return;
    }
    // And during the status-timeline fade-out: the pre-grown spacer makes
    // the bottom-distance momentarily equal the block height, which would
    // flash the arrow for the 460ms hand-off.
    if (statusCollapsing) {
      scrollDownBtn.classList.remove('visible');
      return;
    }
    const { scrollTop, scrollHeight, clientHeight } = chatBody;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 40;
    const shouldShow = !isAtBottom && scrollHeight > clientHeight;
    scrollDownBtn.classList.toggle('visible', shouldShow);
  }

  // Scroll event handler
  chatBody.addEventListener('scroll', function () {
    if (ignoreScrollEvents) return;
    if (programmaticScroll) {
      // Detect smooth scroll completion: arrived at target or at bottom
      const atTarget = smoothScrollTarget !== null && Math.abs(chatBody.scrollTop - smoothScrollTarget) < 2;
      const atBottom = chatBody.scrollHeight - chatBody.scrollTop - chatBody.clientHeight < 2;
      if (atTarget || atBottom) {
        programmaticScroll = false;
        smoothScrollTarget = null;
      }
      return;
    }
    updateScrollDownVisibility();
  });

  // Detect user-initiated scrolls via touch events (mobile) or
  // wheel/mousedown (desktop). This is reliable on iOS where scroll
  // events from programmatic scrollTop, keyboard dismiss, and resize
  // are indistinguishable from user scrolls.
  if (isMobile) {
    let userTouching = false;
    chatBody.addEventListener('touchstart', () => { userTouching = true; }, { passive: true });
    chatBody.addEventListener('touchend', () => {
      // Defer so the final scroll events from the touch are processed
      setTimeout(() => { userTouching = false; }, 100);
    }, { passive: true });
    chatBody.addEventListener('scroll', function () {
      if (userTouching && isStreamingState && !userScrolledAway) {
        userScrolledAway = true;
        updateScrollDownVisibility();
      }
    }, { passive: true });
  } else {
    // Desktop: wheel and mousedown are reliable indicators
    chatBody.addEventListener('wheel', function () {
      if (isStreamingState && !userScrolledAway) {
        userScrolledAway = true;
        updateScrollDownVisibility();
      }
    }, { passive: true });
    chatBody.addEventListener('mousedown', function () {
      if (isStreamingState && !userScrolledAway) {
        userScrolledAway = true;
        updateScrollDownVisibility();
      }
    });
  }

  // Watch for container resizes (e.g. mobile keyboard dismiss changes
  // clientHeight). Re-size the spacer so the user message stays pinned.
  let lastBodyHeight = chatBody.clientHeight;
  const bodyResizeObserver = new ResizeObserver(() => {
    const newH = chatBody.clientHeight;
    if (newH === lastBodyHeight) return;
    lastBodyHeight = newH;
    if (spacerActive) {
      recalcSpacer();
    }
  });
  bodyResizeObserver.observe(chatBody);

  // ── iOS on-screen keyboard fit ───────────────────────────────────
  // iPhone Safari does NOT shrink the layout viewport when the keyboard
  // opens — only the *visual* viewport shrinks. The fullscreen mobile
  // chat window (position:fixed; height:100%) therefore keeps extending
  // behind the keyboard, hiding the footer/input. Safari's native
  // "scroll focused field into view" also mis-computes on the FIRST tap
  // (it runs before the keyboard has settled), which is why a second
  // tap used to bring the input back.
  // Fix: measure the keyboard overlap from visualViewport and lift the
  // window's content above it via --saicf-kb (padding-bottom in the
  // mobile media query). The window itself stays fullscreen so its
  // white background keeps covering the strip behind the keyboard/URL
  // bar — shrinking the window instead let the host page show through.
  const visualVP = window.visualViewport;
  function applyViewportFit() {
    if (!visualVP || !window.matchMedia('(max-width: 768px)').matches) return;
    // Keyboard overlap = layout viewport height minus the visible part.
    const kb = Math.max(0, window.innerHeight - visualVP.height - visualVP.offsetTop);
    chatWindow.style.setProperty('--saicf-kb', kb + 'px');
  }
  function clearViewportFit() {
    chatWindow.style.removeProperty('--saicf-kb');
  }
  if (visualVP) {
    const onViewportChange = () => {
      if (!chatWindow.classList.contains('show')) return;
      applyViewportFit();
      // The window just shrank/grew with the keyboard — keep the newest
      // message visible while the visitor is typing. ONLY when the visitor
      // is already at the bottom: this also fires on plain input focus (see
      // the safety net below), and yanking someone who deliberately scrolled
      // up back to the newest message just because they clicked the input
      // would throw away their reading position.
      const active = widgetRoot.getRootNode().activeElement;
      const atBottom =
        chatBody.scrollHeight - chatBody.scrollTop - chatBody.clientHeight < 40;
      if (active === chatInput && atBottom) requestAnimationFrame(() => scrollToBottom());
    };
    visualVP.addEventListener('resize', onViewportChange);
    visualVP.addEventListener('scroll', onViewportChange);

    // First-tap safety net: iOS occasionally settles the keyboard
    // without a (timely) resize event. Re-fit shortly after focus so
    // the very first tap into the input never leaves it hidden.
    chatInput.addEventListener('focus', () => {
      [300, 800].forEach(ms => setTimeout(onViewportChange, ms));
    });
  }

  // Handle scroll positioning for incoming live content (agent messages,
  // system notices). Simple scroll-to-bottom like standard chat apps.
  function handleIncomingLiveContent() {
    scrollToBottom();
  }

  function getPredefinedChips() {
    return Array.from(chatWindow.querySelectorAll('.saicf-predefined-question'));
  }

  function setBusy(b) {
    isBusy = b;

    chatInput.disabled = b;
    sendMessageBtn.disabled = b;
    chatInput.setAttribute('aria-disabled', String(b));
    sendMessageBtn.setAttribute('aria-disabled', String(b));
    if (micBtn) micBtn.disabled = b;

    getPredefinedChips().forEach(chip => {
      chip.classList.toggle('is-disabled', b);
      chip.tabIndex = b ? -1 : 0;
      chip.setAttribute('aria-disabled', String(b));
    });
  }

  // ── Voice input ──
  // The microphone records (MediaRecorder), the bar shows the live wave, "done" sends the recording to the backend
  // (controller/voice_input.py) and puts the text into the input field; the visitor reads it and sends it. At most
  // two minutes per recording. The microphone is released as soon as the recording ends or the chat closes.
  const VOICE_MAX_MS = 120000;
  const inputRow = chatWindow.querySelector('.saicf-input-send-container');
  const voiceBar = chatWindow.querySelector('.saicf-voice-bar');
  let voice = null; // { stream, recorder, chunks, started, ctx, analyser, raf, timer, levels, finishing }
  // While the browser is still asking for the microphone a second click must not start a second recorder: it kept
  // recording unseen and its data spoiled every later recording (03.11.2026).
  let voiceStarting = false;

  function voiceNotice(message) {
    chatInput.placeholder = message;
    clearTimeout(voiceNotice.timer);
    voiceNotice.timer = setTimeout(() => { chatInput.placeholder = inputPlaceholder; }, 4000);
  }

  function voiceRelease(v) {
    clearTimeout(v.timer);
    cancelAnimationFrame(v.raf);
    v.stream.getTracks().forEach((track) => track.stop());
    if (v.ctx) v.ctx.close().catch(() => {});
  }

  function voiceBarClose() {
    voiceBar.hidden = true;
    voiceBar.classList.remove('is-busy');
    voiceBar.querySelector('.saicf-voice-status').textContent = voiceText.recording;
    inputRow.classList.remove('saicf-recording');
  }

  // A row of thin bars, newest on the right; a dot where it is quiet.
  function voiceDraw() {
    if (!voice) return;
    const canvas = voiceBar.querySelector('.saicf-voice-wave');
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth * ratio;
    const height = canvas.clientHeight * ratio;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (voice.analyser) {
      const samples = new Uint8Array(voice.analyser.fftSize);
      voice.analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i += 1) sum += ((samples[i] - 128) / 128) ** 2;
      voice.levels.push(Math.min(1, Math.sqrt(sum / samples.length) * 4));
    } else {
      voice.levels.push(0);
    }
    const step = 4 * ratio;
    const count = Math.floor(width / step);
    if (voice.levels.length > count) voice.levels.splice(0, voice.levels.length - count);
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, width, height);
    g.fillStyle = '#4a4a55';
    voice.levels.forEach((level, i) => {
      const h = Math.max(2 * ratio, level * height);
      g.fillRect(width - (voice.levels.length - i) * step, (height - h) / 2, 2 * ratio, h);
    });
    voice.raf = requestAnimationFrame(voiceDraw);
  }

  async function voiceStart() {
    if (voice || voiceStarting || isBusy) return;
    voiceStarting = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      voiceNotice(err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? voiceText.blocked : voiceText.failed);
      return;
    } finally {
      voiceStarting = false;
    }
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm']
      .find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    let recorder;
    try {
      recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      voiceNotice(voiceText.failed);
      return;
    }
    const v = { stream, recorder, chunks: [], levels: [], started: Date.now() };
    voice = v;
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) v.chunks.push(e.data); }; // its own recording only
    recorder.start(250);
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      voice.ctx = new Ctx();
      voice.analyser = voice.ctx.createAnalyser();
      voice.analyser.fftSize = 512;
      voice.ctx.createMediaStreamSource(stream).connect(voice.analyser);
    } catch { /* no wave, recording still works */ }
    inputRow.classList.add('saicf-recording');
    voiceBar.hidden = false;
    voiceBar.querySelector('.saicf-voice-done').focus();
    voice.timer = setTimeout(voiceFinish, VOICE_MAX_MS);
    voiceDraw();
  }

  // Also while transcribing: the request is dropped, the input keeps what was there.
  function voiceCancel() {
    if (!voice) return;
    const v = voice;
    voice = null;
    v.cancelled = true;
    if (v.abort) v.abort.abort();
    try {
      v.recorder.onstop = null;
      if (v.recorder.state !== 'inactive') v.recorder.stop();
    } catch { /* already stopped */ }
    voiceRelease(v);
    voiceBarClose();
  }

  function voiceFinish() {
    if (!voice || voice.finishing) return;
    const v = voice;
    v.finishing = true;
    clearTimeout(v.timer);
    v.recorder.onstop = async () => {
      voiceRelease(v);
      const seconds = (Date.now() - v.started) / 1000;
      const blob = new Blob(v.chunks, { type: v.recorder.mimeType || (v.chunks[0] && v.chunks[0].type) || 'audio/webm' });
      voiceBar.classList.add('is-busy');
      voiceBar.querySelector('.saicf-voice-status').textContent = voiceText.working;
      let text = '';
      let notice = voiceText.failed;
      try {
        const form = new FormData();
        form.append('audio', blob, 'voice');
        const abort = new AbortController();
        v.abort = abort;
        const timer = setTimeout(() => abort.abort(), 60000);
        const res = await fetch(
          `https://portal.ultimo-bots.com/api/voice/transcribe/${encodeURIComponent(botId)}?seconds=${seconds.toFixed(1)}`,
          { method: 'POST', body: form, signal: abort.signal }).finally(() => clearTimeout(timer));
        if (res.ok) text = String((await res.json()).text || '').trim();
        if (res.ok || res.status === 400) notice = voiceText.nothing;
      } catch { /* the notice says it */ }
      if (v.cancelled) return;
      if (voice === v) voice = null;
      voiceBarClose();
      if (!text) { voiceNotice(notice); chatInput.focus(); return; }
      chatInput.value = chatInput.value.trim() ? `${chatInput.value.trimEnd()} ${text}` : text;
      chatInput.dispatchEvent(new Event('input'));
      chatInput.focus();
      chatInput.setSelectionRange(chatInput.value.length, chatInput.value.length);
    };
    try {
      if (v.recorder.state !== 'inactive') v.recorder.stop();
      else v.recorder.onstop();
    } catch {
      v.recorder.onstop();
    }
  }

  if (micBtn) {
    micBtn.addEventListener('click', voiceStart);
    voiceBar.querySelector('.saicf-voice-cancel').addEventListener('click', voiceCancel);
    voiceBar.querySelector('.saicf-voice-done').addEventListener('click', voiceFinish);
    voiceBar.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); voiceCancel(); }
    });
  }

  const predefinedContainer = chatWindow.querySelector('.saicf-predefined-container');

  let predefinedQuestions = widgetConfig.predefined_questions ?? [];
  try {
    if (typeof predefinedQuestions === 'string') {
      predefinedQuestions = JSON.parse(predefinedQuestions);
    }
  } catch {}

  const hasRealQuestions =
    Array.isArray(predefinedQuestions) &&
    (predefinedQuestions.length > 1 ||
    (predefinedQuestions.length === 1 && predefinedQuestions[0].trim() !== ''));

  if (hasRealQuestions) {
    predefinedContainer.classList.remove('hidden');

    predefinedQuestions.forEach(q => {
      if (!q) return;
      const chip        = document.createElement('div');
      chip.className    = 'saicf-predefined-question';
      chip.textContent  = q;

      chip.addEventListener('click', () => {
        if (isBusy) return;
        chatInput.value = q;
        sendMessage();
      });

      predefinedContainer.appendChild(chip);
    });
  }

  // ── Conversation storage, shared by every tab of the site ──
  // Session id, live token, chat history and the last agent message id live in
  // localStorage: a link opened in a new tab continues the chat instead of
  // starting a new session (and a second "new chat" notification). A
  // conversation ends 30 minutes after its last activity (a message, or a
  // heartbeat of any open tab), unless the team replied to it since: then it
  // continues on the visitor's next visit, for up to 30 days. With localStorage
  // blocked it stays per tab.
  const CONV_IDLE_MS = 30 * 60 * 1000;
  const CONV_FOLLOWUP_MS = 30 * 24 * 60 * 60 * 1000;
  const CONV_SESSION_KEY = `sessionId-${botId}`;
  const CONV_HISTORY_KEY = `chat-history-${botId}`;
  const CONV_TOKEN_KEY = `ultimo_live_session_token-${botId}`;
  const CONV_AGENT_MSG_KEY = `ultimo_live_last_agent_msg-${botId}`;
  const CONV_ACTIVE_KEY = `ultimo_conv_active-${botId}`;
  // Proves on a later visit that this browser owns the chat (see /api/live/resume).
  const CONV_RESUME_KEY = `ultimo_live_resume-${botId}`;
  let convResumeOnly = false; // back after a break: continue only if the team replied
  let convShared = false; // true when the tabs share localStorage
  const convStore = (() => {
    try {
      localStorage.setItem(`${CONV_ACTIVE_KEY}-probe`, '1');
      localStorage.removeItem(`${CONV_ACTIVE_KEY}-probe`);
      convShared = true;
      return localStorage;
    } catch { return sessionStorage; }
  })();
  function convGet(key) {
    try { return convStore.getItem(key); } catch { return null; }
  }
  function convSet(key, value) {
    try { convStore.setItem(key, value); } catch { /* quota or blocked */ }
  }
  function convRemove(key) {
    try { convStore.removeItem(key); } catch { /* blocked */ }
  }
  function convTouch() {
    convSet(CONV_ACTIVE_KEY, String(Date.now()));
  }
  (function startConversationStorage() {
    if (!convShared) return;
    const idle = Date.now() - (Number(convGet(CONV_ACTIVE_KEY)) || 0);
    if (idle > CONV_IDLE_MS) {
      if (idle <= CONV_FOLLOWUP_MS && convGet(CONV_RESUME_KEY) && convGet(CONV_HISTORY_KEY)) {
        convResumeOnly = true; // decided by resumeConversation() once the widget is up
      } else {
        [CONV_SESSION_KEY, CONV_HISTORY_KEY, CONV_TOKEN_KEY, CONV_AGENT_MSG_KEY, CONV_RESUME_KEY].forEach(convRemove);
      }
    }
    // A tab that ran the previous widget (sessionStorage only) keeps its chat,
    // once: the old keys are removed, so a cleared or expired conversation can
    // never come back from them.
    try {
      const legacy = [CONV_SESSION_KEY, CONV_HISTORY_KEY, CONV_TOKEN_KEY]
        .map((key) => [key, sessionStorage.getItem(key)]);
      if (!convGet(CONV_SESSION_KEY) && legacy[1][1]) {
        legacy.forEach(([key, value]) => { if (value) convSet(key, value); });
        convTouch();
      }
      legacy.forEach(([key]) => sessionStorage.removeItem(key));
    } catch { /* sessionStorage blocked */ }
  })();

  let sessionId = convGet(CONV_SESSION_KEY) || generateSessionId();
  convSet(CONV_SESSION_KEY, sessionId);
  let widgetOpenedOnce = popUpSeen;
  let streamingBotRow = null;
  let streamingBotBubble = null;

  // ── Live chat state ──
  let heartbeatInterval = null;
  let agentPollInterval = null;
  let lastAgentMessageId = Number(convGet(CONV_AGENT_MSG_KEY)) || 0;
  let liveSessionStatus = 'active'; // active | agent_requested | agent_joined
  // Remembered with the conversation, so a reload or another tab fetches only
  // the agent messages it has not shown yet.
  function noteAgentMessageId(id) {
    if (!id || id <= lastAgentMessageId) return;
    lastAgentMessageId = id;
    convSet(CONV_AGENT_MSG_KEY, String(id));
  }
  let agentRequestPending = false;
  let liveHeartbeatStarted = false; // tracks whether heartbeat has been started for this session
  // W2: tracks whether the live WS has completed its widget_init handshake.
  // When true, safety-net polling can slow way down because events arrive
  // over the WS channel.
  let wsAuthenticated = false;

  // ── Live chat: session_token storage (W6) ──
  // The backend mints a session_token on first heartbeat response and
  // expects it back on every subsequent HTTP call that mutates or reads
  // session state. Shared by the tabs with the conversation they share.
  function getStoredSessionToken() {
    return convGet(CONV_TOKEN_KEY) || null;
  }
  function setStoredSessionToken(t) {
    if (t) convSet(CONV_TOKEN_KEY, t);
    else convRemove(CONV_TOKEN_KEY);
  }
  // Drop all live state so the next user action re-bootstraps with a fresh
  // session_id + token. Called on 401 from any token-protected endpoint.
  function resetLiveSessionForAuthFailure() {
    // Same reason as doClearChat: liveSessionStatus is assigned directly below,
    // bypassing setLiveSessionStatusFn and its teardown.
    gameCenter.teardown();
    setStoredSessionToken(null);
    stopHeartbeat();
    stopAgentPolling();
    liveHeartbeatStarted = false;
    liveSessionStatus = 'active';
    lastAgentMessageId = 0;
    agentRequestPending = false;
    joinAckSent = false;
    wsAuthenticated = false;
    if (liveWs) { try { liveWs.close(); } catch {} liveWs = null; }
    wsConnected = false;
    wsConnecting = false;
    hideAgentBar();
    // The old socket's close handler is ignored now (bound to its socket).
    visitorIsTyping = false;
    // Rotate the session id so the next heartbeat registers cleanly.
    convRemove(CONV_AGENT_MSG_KEY);
    convRemove(CONV_RESUME_KEY);
    sessionId = generateSessionId();
    convSet(CONV_SESSION_KEY, sessionId);
  }
  // Per-session agent display name. Set by `live_agent_joined` / `widget_init_ack`
  // events when the portal agent picked a custom name in JoinConversationModal.
  // Falls back to the bot-level `liveSettings.agent_display_name` when null.
  let currentAgentDisplayName = null;

  function effectiveAgentDisplayName(fallback) {
    return currentAgentDisplayName || liveSettings.agent_display_name || fallback || 'Agent';
  }

  // ── WebSocket state ──
  let liveWs = null;
  let wsConnected = false;
  let wsConnecting = false;
  let wsReconnectDelay = 1000;
  let wsReconnectTimer = null;
  // W16: consecutive widget_init token rejections (auth_error frames with
  // reason 'invalid session_token'). See the auth_error case for the policy.
  let wsAuthFailStreak = 0;
  let visitorTypingTimer = null;
  let visitorIsTyping = false;
  let agentTypingRow = null; // the typing indicator DOM element
  let agentTypingTimer = null; // safety timeout to auto-hide stuck typing dots
  // Handshake: track join_ack emission so we only send it once per join
  let joinAckSent = false;

  // ── WebSocket: connect ──
  function connectLiveWs() {
    if (wsConnecting) return;
    if (liveWs && (liveWs.readyState === WebSocket.OPEN || liveWs.readyState === WebSocket.CONNECTING)) return;
    if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }

    wsConnecting = true;
    let ws;
    try {
      ws = new WebSocket('wss://portal.ultimo-bots.com/api/ws');
    } catch (err) {
      wsConnecting = false;
      console.error('WS constructor error:', err);
      scheduleWsReconnect();
      return;
    }
    liveWs = ws;
    // The token this socket's widget_init carried (see auth_error).
    let initToken = null;

    // Every handler belongs to this socket only: once liveWs points elsewhere
    // (chat cleared, session reset, another tab's conversation), a late
    // open/message/close of this one is ignored instead of dropping the newer
    // socket and reconnecting again.
    ws.addEventListener('open', () => {
      if (liveWs !== ws) return;
      wsConnecting = false;
      wsConnected = true;
      // W16: do NOT reset the backoff here. A 4401 auth rejection closes the
      // socket AFTER a successful open, so resetting on open would pin the
      // reconnect delay at ~1s forever (widget_init → 4401 → reconnect loop
      // hammering the backend). The backoff resets on widget_init_ack instead.
      initToken = getStoredSessionToken();
      ws.send(JSON.stringify({
        type: 'widget_init',
        session_id: sessionId,
        bot_id: botId,
        session_token: initToken,
      }));
      // Switch polling to slower interval now that WS is live
      restartAgentPollingWithCurrentInterval();
    });

    ws.addEventListener('message', (ev) => {
      if (liveWs !== ws) return;
      let event;
      try { event = JSON.parse(ev.data); } catch { return; }

      switch (event.type) {
        case 'widget_init_ack': {
          // W2: WS handshake is now complete. Demote safety-net polling
          // cadence and let pollAgentMessages pick up the slower interval.
          wsAuthenticated = true;
          // W16: handshake succeeded — NOW reset the reconnect backoff and
          // the token-rejection streak (not on 'open', see comment there).
          wsReconnectDelay = 1000;
          wsAuthFailStreak = 0;
          restartAgentPollingWithCurrentInterval();
          // Handshake: backend confirms our widget WS is registered and echoes
          // the current session status. If the backend says an agent is
          // currently joined we ALWAYS re-ack — this covers rejoin races
          // where we never saw the left/joined transition (e.g. brief
          // disconnect during an agent leave→rejoin cycle).
          if (event.session_status === 'agent_joined') {
            if (event.agent_display_name) {
              currentAgentDisplayName = event.agent_display_name;
            }
            if (liveSessionStatus !== 'agent_joined') {
              setLiveSessionStatusFn('agent_joined');
            }
            // Always show the agent bar (covers rejoin where status transition
            // was a no-op and setLiveSessionStatusFn skipped the UI update).
            showAgentBar(effectiveAgentDisplayName('A live agent'));
            // Always try to ack. sendJoinAck handles idempotency itself.
            joinAckSent = false;
            sendJoinAck();
          } else if (event.session_status && event.session_status !== 'agent_joined') {
            if (event.session_status === 'agent_requested') restoreWaitingForAgent();
            // Backend says no agent is connected. If our local state is stale
            // (e.g. we missed a `live_agent_left` during a WS disconnect),
            // sync down so the agent bar is removed.
            if (liveSessionStatus === 'agent_joined' || liveSessionStatus === 'agent_requested') {
              setLiveSessionStatusFn(event.session_status === 'agent_requested' ? 'agent_requested' : 'active');
            }
            // Safety net: ensure the bar DOM matches reality even if the state
            // machine was already in sync but the UI wasn't.
            hideAgentBar();
          }
          break;
        }
        case 'live_agent_message': {
          // Any agent message means the agent is no longer "typing" — clear
          // the dots BEFORE the dedup/early-return checks so a re-delivered
          // message (after WS reconnect) still hides a stuck indicator.
          hideAgentTyping();
          // Deduplicate: skip if a message with this id is already rendered
          if (event.id && event.id <= lastAgentMessageId) break;
          if (!event.content) break;
          // Remembered before appendMessage saves the history: a reload never shows it twice.
          noteAgentMessageId(event.id);
          appendMessage(event.content, 'agent');
          // Send ack via WS; fall back to HTTP if WS is not open
          if (event.id) sendMessageAck([event.id]);
          if (document.hidden) flashTitle(`New message from ${effectiveAgentDisplayName('the agent')}`);
          // If the chat window is currently minimized/closed, surface an
          // unread badge on the icon and an attention pop-up so the visitor
          // doesn't miss the agent's reply.
          if (!chatWindow.classList.contains('show')) {
            unreadAgentCount += 1;
            updateUnreadBadge();
            showAgentMessagePopUp(event.content);
          }
          break;
        }
        case 'live_agent_joined': {
          // Capture per-join agent display name from the portal modal so the
          // visitor sees the personalised name, not the bot-level fallback.
          if (event.agent_display_name) {
            currentAgentDisplayName = event.agent_display_name;
          }
          // Every agent-join event is a reason to re-ack. This covers the
          // re-join case where our liveSessionStatus may already be
          // 'agent_joined' (stale state after a leave/rejoin cycle) — in
          // that case setLiveSessionStatusFn is a no-op and would not fire
          // the handshake. So we ack directly here.
          joinAckSent = false;
          if (liveSessionStatus !== 'agent_joined') {
            setLiveSessionStatusFn('agent_joined');
          } else {
            sendJoinAck();
          }
          break;
        }
        case 'live_agent_left': {
          hideAgentTyping();
          setLiveSessionStatusFn('active');
          break;
        }
        case 'live_agent_requested': {
          // AI-tool-triggered request from the backend's `generate_response`.
          // Mirror the menu-button UI: show the "Please wait / Cancel" notice.
          if (liveSessionStatus !== 'agent_requested' && liveSessionStatus !== 'agent_joined') {
            showWaitingForAgentNotice();
          }
          break;
        }
        case 'typing_start': {
          showAgentTyping();
          break;
        }
        case 'typing_stop': {
          hideAgentTyping();
          break;
        }
        case 'message_delivered': {
          // Backend confirms visitor messages were delivered to the agent.
          // Flip a ✓ indicator on the corresponding user bubbles.
          if (event.direction === 'visitor') {
            markVisitorMessagesDelivered(
              Array.isArray(event.message_ids) ? event.message_ids.length : 1
            );
          }
          break;
        }
        case 'messages_read': {
          // Agent read visitor messages — flip ✓ to ✓✓ on all visitor bubbles
          markAllVisitorMessagesRead();
          break;
        }
        case 'ping': {
          wsSend({ type: 'pong' });
          break;
        }
        case 'auth_error': {
          // W16: the backend rejected our widget_init session_token and is
          // about to close the socket with 4401. Without this case the close
          // is treated as a transient disconnect and the widget reconnects
          // forever (~1s cadence), never healing. Two situations:
          //   - the token we SENT was rejected and is still the one we hold →
          //     it is stale; retrying can never fix it. Reset immediately
          //     (rotates session_id + drops the token, same recovery as an
          //     HTTP 401).
          //   - we sent NO token, or another one has arrived since (the
          //     first-heartbeat response, ours or another tab's, landed while
          //     widget_init was on its way) → the next backoff reconnect will
          //     carry it. Judging by the token held NOW started a needless new
          //     session (and a second "new chat" notification). Only reset
          //     after the 3rd consecutive rejection (token never arrived).
          // Other auth_error reasons (e.g. a transient Redis lookup failure
          // server-side) fall through to the normal backoff reconnect.
          if (event.reason === 'invalid session_token') {
            wsAuthFailStreak += 1;
            if ((initToken && initToken === getStoredSessionToken()) || wsAuthFailStreak >= 3) {
              wsAuthFailStreak = 0;
              resetLiveSessionForAuthFailure();
            }
          }
          break;
        }
      }
    });

    ws.addEventListener('close', () => {
      if (liveWs !== ws) return;
      wsConnecting = false;
      wsConnected = false;
      wsAuthenticated = false; // W2: WS is gone, upgrade polling cadence
      visitorIsTyping = false; // W11: reset typing state so next keystroke sends typing_start
      liveWs = null;
      // Fallback to faster polling while disconnected
      restartAgentPollingWithCurrentInterval();
      // Reconnect with exponential backoff only when live chat is active
      scheduleWsReconnect();
    });

    ws.addEventListener('error', () => {
      if (liveWs !== ws) return;
      wsConnecting = false;
      wsAuthenticated = false; // W2
      // close event will follow; nothing extra needed here
    });
  }

  function scheduleWsReconnect() {
    if (!liveSettings.show_request_button) return;
    if (!liveHeartbeatStarted) return; // no session yet
    if (wsReconnectTimer) return;
    // W3: whenever we schedule a reconnect, we no longer consider the WS
    // authenticated — safety-net polling must take over.
    wsAuthenticated = false;
    // W3: jittered backoff (±50%) to avoid thundering-herd reconnects
    // after a shared outage, with a cap raised from 10 s to 30 s.
    const base = wsReconnectDelay;
    const jittered = Math.floor(base * (0.5 + Math.random()));
    wsReconnectTimer = setTimeout(() => {
      wsReconnectTimer = null;
      wsReconnectDelay = Math.min(wsReconnectDelay * 2, 30000);
      connectLiveWs();
    }, jittered);
  }

  function wsSend(payload) {
    if (liveWs && liveWs.readyState === WebSocket.OPEN) {
      liveWs.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  // Task 3: Message acknowledgment — WS first, HTTP fallback
  function sendMessageAck(messageIds) {
    const sent = wsSend({ type: 'message_ack', session_id: sessionId, message_ids: messageIds });
    if (!sent) {
      // HTTP fallback when WS is closed
      const tok = getStoredSessionToken();
      const body = { message_ids: messageIds };
      if (tok) body.session_token = tok;
      fetch(`https://portal.ultimo-bots.com/api/live/ack/${sessionId}?bot_id=${encodeURIComponent(botId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }).then((res) => {
        if (res && res.status === 401) resetLiveSessionForAuthFailure();
      }).catch(() => { /* best-effort */ });
    }
  }

  // Handshake: tell the backend that the visitor has seen the agent-joined
  // notification so the portal's "Connecting..." state can unblock.
  //
  // We intentionally do NOT suppress duplicate sends across a session — each
  // fresh /live/join (including rejoins on the same session_id) needs a new
  // join_ack because the portal arms a new 10s timer. To avoid WS spam when
  // this is called from multiple sources in the same tick (widget_init_ack
  // + live_agent_joined + heartbeat), we debounce within a short window.
  let lastJoinAckAt = 0;
  const JOIN_ACK_DEBOUNCE_MS = 500;
  function sendJoinAck() {
    const now = Date.now();
    if (now - lastJoinAckAt < JOIN_ACK_DEBOUNCE_MS) return;
    lastJoinAckAt = now;
    joinAckSent = true;
    const payload = { type: 'join_ack', session_id: sessionId, bot_id: botId };
    if (wsSend(payload)) return;
    // WS not open — ensure a connect attempt is in flight and retry shortly
    connectLiveWs();
    let tries = 0;
    const retry = () => {
      tries += 1;
      if (wsSend(payload)) return;
      if (tries < 10) setTimeout(retry, 300);
    };
    setTimeout(retry, 300);
  }

  // ── Agent-connected bar (below header) ──
  function showAgentBar(agentName) {
    const bar = chatWindow.querySelector('.saicf-agent-bar');
    if (!bar) return;
    const nameEl = bar.querySelector('.saicf-agent-bar-name');
    if (nameEl) nameEl.textContent = agentName || 'Agent';
    bar.removeAttribute('hidden');
    bar.classList.add('is-visible');
    syncAiDisclosure();
  }

  function hideAgentBar() {
    const bar = chatWindow.querySelector('.saicf-agent-bar');
    if (!bar) return;
    bar.setAttribute('hidden', '');
    bar.classList.remove('is-visible');
    syncAiDisclosure();
  }

  // Mark the oldest N user bubbles that don't yet have a delivery tick with ✓.
  // This is an ordering heuristic (widget doesn't know DB ids) — in practice the
  // agent acks arrive in the same order as the visitor sends, so this is safe.
  function markVisitorMessagesDelivered(count) {
    if (!count || count < 1) count = 1;
    const bubbles = chatBody.querySelectorAll(
      '.saicf-message-row.user .saicf-widget-message:not([data-delivery])'
    );
    let applied = 0;
    for (let i = 0; i < bubbles.length && applied < count; i++) {
      applyDeliveryTick(bubbles[i], 'delivered');
      applied += 1;
    }
  }

  function markAllVisitorMessagesRead() {
    const bubbles = chatBody.querySelectorAll(
      '.saicf-message-row.user .saicf-widget-message'
    );
    bubbles.forEach(b => applyDeliveryTick(b, 'read'));
  }

  function applyDeliveryTick(bubble, state) {
    // state: 'delivered' | 'read'
    // Idempotent: never downgrade read → delivered
    const current = bubble.getAttribute('data-delivery');
    if (current === 'read' && state !== 'read') return;
    bubble.setAttribute('data-delivery', state);
    // Place the tick OUTSIDE the bubble as a sibling inside the row, so it
    // appears right-aligned directly below the user message.
    const row = bubble.closest('.saicf-message-row');
    const host = row || bubble.parentNode;
    let tick = host ? host.querySelector(':scope > .saicf-msg-tick') : null;
    // Clean up any legacy tick rendered inside the bubble itself.
    const legacyTick = bubble.querySelector(':scope > .saicf-msg-tick');
    if (legacyTick) legacyTick.remove();
    if (!tick) {
      tick = document.createElement('span');
      tick.className = 'saicf-msg-tick';
      if (host) host.appendChild(tick);
    }
    tick.textContent = state === 'read' ? '✓✓' : '✓';
    tick.classList.toggle('read', state === 'read');
  }

  // Agent typing indicator DOM helpers
  function showAgentTyping() {
    // Always (re)arm the safety auto-hide timer — covers dropped
    // `typing_stop` events (network hiccup, agent tab closed without
    // emitting stop, backend missed sending one). Keep this generous so
    // the indicator does not flicker during natural typing pauses, but
    // short enough that a stuck indicator clears itself within ~10s.
    if (agentTypingTimer) { clearTimeout(agentTypingTimer); }
    agentTypingTimer = setTimeout(() => { hideAgentTyping(); }, 10000);
    if (agentTypingRow && agentTypingRow.isConnected) return;
    agentTypingRow = document.createElement('div');
    agentTypingRow.className = 'saicf-agent-typing-row';
    agentTypingRow.innerHTML = '<div class="saicf-agent-typing-bubble"><span class="saicf-typing-dot"></span><span class="saicf-typing-dot"></span><span class="saicf-typing-dot"></span></div>';
    chatBody.insertBefore(agentTypingRow, bottomSpacerEl);
    scrollToBottom();
  }

  function hideAgentTyping() {
    if (agentTypingTimer) { clearTimeout(agentTypingTimer); agentTypingTimer = null; }
    if (agentTypingRow && agentTypingRow.isConnected) {
      agentTypingRow.remove();
    }
    agentTypingRow = null;
  }

  // ── Dynamic polling interval helper ──
  // W2: once the WS handshake completes (wsAuthenticated) the WS becomes
  // the primary delivery channel and the HTTP poll is just a safety net,
  // so run it every 30 s. Fall back to 5 s when the WS is merely connected
  // but not authenticated, and 2 s when WS is down entirely.
  function currentPollInterval() {
    if (wsAuthenticated) return 30000;
    if (wsConnected) return 5000;
    return 2000;
  }

  function restartAgentPollingWithCurrentInterval() {
    if (!agentPollInterval) return; // not polling — nothing to restart
    stopAgentPolling();
    startAgentPolling(false); // don't re-trigger WS connect during interval adjustment
  }

  // ── Live chat: Request Agent menu item ──
  const requestAgentBtn = chatWindow.querySelector('.saicf-menu-item--agent');
  // Inline CTA below the chat that mirrors the menu item — easier to
  // discover than the three-dots menu. Forwards clicks to the menu button
  // so all request / waiting / disconnect logic stays in one place.
  const requestAgentCtaBtn = chatWindow.querySelector('.saicf-live-cta-btn');
  const requestAgentCtaLabel = requestAgentCtaBtn?.querySelector('.saicf-live-cta-btn-label');
  if (requestAgentCtaBtn && requestAgentBtn) {
    requestAgentCtaBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (requestAgentCtaBtn.classList.contains('is-disabled')) return;
      requestAgentBtn.click();
    });
    // Mirror the menu button's text + disabled state so the CTA reflects
    // "Talk to a human" → "Waiting for agent…" → back to default automatically
    // without us having to touch every existing call site that mutates the
    // menu button.
    const ctaRow = requestAgentCtaBtn.closest('.saicf-live-cta-row');
    const syncCtaFromMenu = () => {
      if (!requestAgentCtaLabel) return;
      const menuLabel = (requestAgentBtn.textContent || '').trim();
      if (menuLabel) requestAgentCtaLabel.textContent = menuLabel;
      const disabled = requestAgentBtn.classList.contains('is-disabled');
      requestAgentCtaBtn.classList.toggle('is-disabled', disabled);
      requestAgentCtaBtn.disabled = disabled;
      // Hide the inline CTA whenever the menu action is in a non-default
      // state ("Waiting for agent…" or "Disconnect Agent"). The system
      // notice already shows a waiting animation, and disconnect stays
      // available in the three-dots menu — no need to waste chat-window
      // space on a redundant button.
      if (ctaRow) {
        const isDisconnect = liveSessionStatus === 'agent_joined';
        ctaRow.classList.toggle('hidden', isDisconnect || disabled);
      }
    };
    syncCtaFromMenu();
    const ctaObserver = new MutationObserver(syncCtaFromMenu);
    ctaObserver.observe(requestAgentBtn, {
      attributes: true,
      attributeFilter: ['class'],
      childList: true,
      characterData: true,
      subtree: true,
    });
  }
  if (requestAgentBtn) {
    requestAgentBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      toggleMenu(false);
      // If an agent is currently joined, this button acts as "Disconnect Agent".
      if (liveSessionStatus === 'agent_joined') {
        showDisconnectAgentConfirm();
        return;
      }
      if (agentRequestPending) return;
      primeArrivalChime();
      requestAgentBtn.classList.add('is-disabled');
      agentRequestPending = true;
      try {
        // Check if any agent is currently online before requesting
        const availRes = await fetch(`https://portal.ultimo-bots.com/api/live/agent_available/${botId}`);
        if (availRes.ok) {
          const availData = await availRes.json();
          if (!availData.available) {
            appendSystemNotice('No agent available. Please use the AI assistant.');
            requestAgentBtn.classList.remove('is-disabled');
            agentRequestPending = false;
            return;
          }
        }
        // Ensure a live session exists before requesting an agent
        if (!liveHeartbeatStarted) {
          liveHeartbeatStarted = true;
          await sendHeartbeat();
          startHeartbeat();
        }
        let res = await fetch(`https://portal.ultimo-bots.com/api/live/request_agent?bot_id=${encodeURIComponent(botId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: sessionId,
            bot_id: botId,
            session_token: getStoredSessionToken(),
          }),
        });
        // Defensive: if the stored session is stale/ended (e.g. the previous
        // tab's beforeunload disconnected it), regenerate a fresh session
        // and retry once. Also clear the stale token so the next heartbeat
        // mints a fresh one bound to the new session_id.
        if (res.status === 400 || res.status === 401) {
          setStoredSessionToken(null);
          // The old session's ids go with it, so the new one gets its own resume secret.
          convRemove(CONV_AGENT_MSG_KEY);
          convRemove(CONV_RESUME_KEY);
          lastAgentMessageId = 0;
          sessionId = generateSessionId();
          convSet(CONV_SESSION_KEY, sessionId);
          try { await sendHeartbeat(); } catch { /* non-fatal */ }
          res = await fetch(`https://portal.ultimo-bots.com/api/live/request_agent?bot_id=${encodeURIComponent(botId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              session_id: sessionId,
              bot_id: botId,
              session_token: getStoredSessionToken(),
            }),
          });
        }
        if (res.ok) {
          showWaitingForAgentNotice();
        } else {
          requestAgentBtn.classList.remove('is-disabled');
          agentRequestPending = false;
        }
      } catch (err) {
        console.error('Request agent failed:', err);
        requestAgentBtn.classList.remove('is-disabled');
        agentRequestPending = false;
      }
    });
  }

  // ── Live chat: Render "waiting for agent" UI (shared by menu-button click
  // and AI-tool-triggered `live_agent_requested` WS event) ──
  // After a reload or in another tab the visitor is still waiting for an
  // agent: show the waiting notice again and watch for the join.
  function restoreWaitingForAgent() {
    if (liveSessionStatus !== 'active') return;
    showWaitingForAgentNotice();
    startAgentPolling();
  }

  function showWaitingForAgentNotice() {
    // Idempotent: if a waiting notice is already on screen, do nothing.
    if (chatBody.querySelector('.saicf-cancel-request')) return;
    liveSessionStatus = 'agent_requested';
    agentRequestPending = true;
    // Kill AI-mode spacer (it pins the last user message near the top which
    // would push the waiting notice out of view while the bot's "typing…"
    // loading row is still on screen). In live mode we scroll-to-bottom
    // instead, like the agent_joined branch does.
    if (bottomSpacerEl) bottomSpacerEl.style.height = '0px';
    spacerActive = false;
    pendingUserScroll = false;
    if (requestAgentBtn) {
      const svgMarkup = requestAgentBtn.querySelector('svg')?.outerHTML || '';
      requestAgentBtn.innerHTML = svgMarkup + ' Waiting for agent…';
      requestAgentBtn.classList.add('is-disabled');
    }
    const waitingNotice = appendSystemNotice('You requested a live agent. Please wait', {
      waiting: true,
      onCancel: async (notice) => {
        try {
          const tok = getStoredSessionToken();
          const cancelBody = { session_id: sessionId };
          if (tok) cancelBody.session_token = tok;
          const cancelRes = await fetch(`https://portal.ultimo-bots.com/api/live/cancel_request?bot_id=${encodeURIComponent(botId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cancelBody),
          });
          if (cancelRes && cancelRes.status === 401) {
            resetLiveSessionForAuthFailure();
          }
        } catch {}
        notice.remove();
        gameCenter.teardown();
        liveSessionStatus = 'active';
        agentRequestPending = false;
        stopAgentPolling();
        if (requestAgentBtn) {
          const svgMarkup = requestAgentBtn.querySelector('svg')?.outerHTML || '';
          requestAgentBtn.innerHTML = svgMarkup + ` ${liveSettings.request_button_text || 'Talk to a human'}`;
          requestAgentBtn.classList.remove('is-disabled');
        }
        appendSystemNotice('Agent request cancelled.');
      },
    });
    // If a bot "typing…" loading indicator is still on screen (e.g. the
    // live_agent_requested event arrived while generate_response was still
    // streaming), make sure it renders *below* the waiting-for-agent notice
    // rather than above it. The loading row was appended earlier so it sits
    // higher in the DOM; move it to just after the notice.
    const loadingRow = chatBody.querySelector('.saicf-loading-row');
    if (loadingRow && waitingNotice && waitingNotice.parentNode === chatBody) {
      chatBody.insertBefore(loadingRow, waitingNotice.nextSibling);
    }
    scrollToBottomHard();
    startAgentPolling();
    // A request made before the visitor typed anything left no stored
    // conversation: the next page of the site and the other tabs would then
    // neither show the wait nor learn that the agent joined. The waiting
    // notice itself is not stored, see saveChatHistory().
    try { saveChatHistory(); } catch {}
    // Offer a game, but not right away — see DEFAULT_OFFER_DELAY_MS.
    gameCenter.armOffer(waitingNotice);
  }

  // ── Live chat: Confirm disconnecting from a joined agent. Reuses the same
  // confirm modal styles as the clear-chat dialog. Only disconnects the live
  // agent (session stays alive, chat history is kept). ──
  function showDisconnectAgentConfirm() {
    if (chatWindow.querySelector('.saicf-confirm-overlay')) return;
    const overlay = document.createElement('div');
    overlay.className = 'saicf-confirm-overlay';
    overlay.innerHTML = `
      <div class="saicf-confirm-box">
        <p>Disconnect from the live agent? Your chat will be kept.</p>
        <div class="saicf-confirm-actions">
          <button class="saicf-confirm-cancel">Cancel</button>
          <button class="saicf-confirm-ok">Disconnect</button>
        </div>
      </div>
    `;
    overlay.querySelector('.saicf-confirm-cancel').addEventListener('click', () => overlay.remove());
    overlay.querySelector('.saicf-confirm-ok').addEventListener('click', async () => {
      overlay.remove();
      try {
        const tok = getStoredSessionToken();
        const cancelBody = { session_id: sessionId };
        if (tok) cancelBody.session_token = tok;
        const cancelRes = await fetch(`https://portal.ultimo-bots.com/api/live/cancel_request?bot_id=${encodeURIComponent(botId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cancelBody),
        });
        if (cancelRes && cancelRes.status === 401) {
          resetLiveSessionForAuthFailure();
        }
      } catch { /* non-fatal — WS event will still arrive once backend processes */ }
      // Optimistic local transition. If the backend WS `live_agent_left`
      // event arrives afterwards, setLiveSessionStatusFn is a no-op (state
      // already 'active').
      if (liveSessionStatus === 'agent_joined') {
        setLiveSessionStatusFn('active');
      }
    });
    chatWindow.appendChild(overlay);
  }

  // ── Live chat: System notice helper ──
  function appendSystemNotice(text, { waiting = false, onCancel = null } = {}) {
    const notice = document.createElement('div');
    notice.className = 'saicf-system-notice';
    const span = document.createElement('span');
    span.className = 'saicf-system-notice-text';
    span.textContent = text;
    if (waiting) {
      for (let i = 0; i < 3; i++) {
        const dot = document.createElement('span');
        dot.className = 'saicf-waiting-dot';
        span.appendChild(dot);
      }
    }
    notice.appendChild(span);
    if (onCancel) {
      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'saicf-cancel-request';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => onCancel(notice));
      // Inside the grey pill, on its own centred line below the text + dots.
      // The text and dots move into an inner row first, otherwise the pill's
      // column direction would stack each dot onto its own line.
      const line = document.createElement('span');
      line.className = 'saicf-notice-line';
      while (span.firstChild) line.appendChild(span.firstChild);
      span.appendChild(line);
      span.classList.add('has-action');
      span.appendChild(cancelBtn);
    }
    chatBody.insertBefore(notice, bottomSpacerEl);
    scrollToBottom();
    return notice;
  }

  // ── Live chat: Centralized status transition (W6) ──
  function setLiveSessionStatusFn(newStatus) {
    // Any exit from the queue kills the game, before the early-return guard
    // below and before any branch. This is the single choke point all three
    // "agent is here" signals funnel through (WS `live_agent_joined`,
    // `widget_init_ack`, and the polling fallback), so one call covers them
    // all. The game vanishing IS the arrival notification — do not soften it
    // into a dismissible banner over the board.
    if (newStatus !== 'agent_requested') gameCenter.teardown();

    // Handshake: regardless of whether we're transitioning or already in
    // agent_joined state, every "agent joined" signal from the backend is a
    // reason to re-ack the portal. This makes leave→rejoin cycles robust
    // even when our local status is stale.
    if (newStatus === 'agent_joined') {
      sendJoinAck();
    }
    if (newStatus === liveSessionStatus) return;
    const prev = liveSessionStatus;
    liveSessionStatus = newStatus;

    if (newStatus === 'agent_joined' && prev !== 'agent_joined') {
      // Remove the waiting notice with cancel button
      const waitingCancel = chatBody.querySelector('.saicf-cancel-request');
      if (waitingCancel) waitingCancel.closest('.saicf-system-notice')?.remove();

      // Immediately kill AI-mode spacer so live scroll-to-bottom works
      if (bottomSpacerEl) bottomSpacerEl.style.height = '0px';
      spacerActive = false;
      pendingUserScroll = false;

      const agentName = effectiveAgentDisplayName('A live agent');
      // Guard: if the agent_joined signal arrives before welcome messages
      // have been rendered (e.g. widget_init_ack on a restored session while
      // the history/welcome render is still pending), the system notice
      // would appear above the welcome message. Render welcome first.
      //
      // BUT: if sessionStorage already has saved chat history, don't inject
      // welcome messages — the eager loadChatHistory() at module init will
      // restore them. Injecting welcome here would cause the later history
      // restore to be skipped (empty-chatBody guard) and the real chat log
      // would be lost after a refresh while an agent is joined.
      if (
        chatBody.querySelectorAll('.saicf-message-row').length === 0 &&
        !convGet(CONV_HISTORY_KEY) &&
        Array.isArray(welcomeMessages) && welcomeMessages.length
      ) {
        welcomeMessages.forEach(msg => appendMessage(msg, 'bot', { skipSave: true }));
      }
      // Skip re-appending the join notice only if the most recent system
      // notice in the conversation is already a "has joined" line. This
      // prevents `widget_init_ack` replays (page reloads) from pushing a fresh
      // join notice to the bottom, while still allowing a real leave → rejoin
      // cycle to show a new join notice after the "has left" line that came
      // before it. Any name counts: a second tab of the same conversation may
      // have shown the join under the bot-level fallback name.
      const joinNoticeText = `${agentName} has joined the chat.`;
      const allNotices = chatBody.querySelectorAll('.saicf-system-notice .saicf-system-notice-text');
      const lastNotice = allNotices.length ? allNotices[allNotices.length - 1] : null;
      const alreadyShown = !!lastNotice && lastNotice.textContent.endsWith(' has joined the chat.');
      if (!alreadyShown) {
        appendSystemNotice(joinNoticeText);
        // Persist the new notice so a future reload doesn't duplicate it.
        try { saveChatHistory(); } catch {}
      }
      // Every tab of the conversation announces a join the visitor waited for,
      // also when another tab wrote the notice first: the visitor may be
      // looking at this one.
      if (!alreadyShown || prev === 'agent_requested') announceAgentArrival(joinNoticeText);
      showAgentBar(agentName);
      scrollToBottomHard();
      startAgentPolling();
      // Handshake: tell the portal we saw the agent join (unblocks Connecting…)
      sendJoinAck();
      if (requestAgentBtn) {
        const svgMarkup = requestAgentBtn.querySelector('svg')?.outerHTML || '';
        requestAgentBtn.innerHTML = svgMarkup + ' Disconnect Agent';
        requestAgentBtn.classList.remove('is-disabled');
      }
    } else if (newStatus === 'active' && prev === 'agent_joined') {
      const agentName = effectiveAgentDisplayName('The live agent');
      appendSystemNotice(`${agentName} has left the chat.`);
      try { saveChatHistory(); } catch {}
      hideAgentBar();
      scrollToBottomHard();
      stopAgentPolling();
      agentRequestPending = false;
      // Reset per-session agent name so the next join starts clean.
      currentAgentDisplayName = null;
      // Reset handshake so the next join triggers a fresh ack
      joinAckSent = false;
      if (requestAgentBtn) {
        const svgMarkup = requestAgentBtn.querySelector('svg')?.outerHTML || '';
        requestAgentBtn.innerHTML = svgMarkup + ` ${liveSettings.request_button_text || 'Talk to a human'}`;
        requestAgentBtn.classList.remove('is-disabled');
      }
    } else if (newStatus === 'active' && prev === 'agent_requested') {
      // Agent request timed out (or was reverted server-side). No agent
      // ever joined, so don't render "X has left the chat". Instead remove
      // the waiting notice, inform the visitor, and surface the configured
      // offline_message as a bot fallback if one is set.
      const waitingCancel = chatBody.querySelector('.saicf-cancel-request');
      if (waitingCancel) waitingCancel.closest('.saicf-system-notice')?.remove();
      appendSystemNotice('No agent responded in time. Your request was cancelled.');
      const offlineMsg = (liveSettings && liveSettings.offline_message) || '';
      if (offlineMsg) {
        appendMessage(offlineMsg, 'bot');
      }
      stopAgentPolling();
      agentRequestPending = false;
      if (requestAgentBtn) {
        const svgMarkup = requestAgentBtn.querySelector('svg')?.outerHTML || '';
        requestAgentBtn.innerHTML = svgMarkup + ` ${liveSettings.request_button_text || 'Talk to a human'}`;
        requestAgentBtn.classList.remove('is-disabled');
      }
    }
  }

  // ── Live chat: make sure the visitor notices that the agent is here ──
  // While waiting they may be playing a game (it closes, see above), have the
  // chat minimised, or be in another tab. Each of these gets its own signal:
  // the notice is highlighted, a closed chat gets the badge and a pop-up, a
  // hidden tab gets a blinking title, and a chat out of sight a short chime.
  // When the join was announced: another tab that stores the conversation
  // makes this one redraw it, and the highlight must survive that.
  let arrivalAnnouncedAt = 0;
  function markArrivalNotice() {
    const notices = chatBody.querySelectorAll('.saicf-system-notice');
    const joinNotice = notices.length ? notices[notices.length - 1] : null;
    if (joinNotice && joinNotice.textContent.endsWith(' has joined the chat.')) {
      joinNotice.classList.add('is-arrival');
    }
  }
  function announceAgentArrival(text) {
    arrivalAnnouncedAt = Date.now();
    markArrivalNotice();
    const chatOpen = chatWindow.classList.contains('show');
    if (!chatOpen) {
      unreadAgentCount += 1;
      updateUnreadBadge();
      showAgentMessagePopUp(text);
    }
    if (document.hidden) flashTitle(text);
    if (!chatOpen || document.hidden) playArrivalChime();
  }

  // The page's own title comes back as soon as the tab is visible again.
  let titleFlashTimer = null;
  let titleFlashText = '';
  let titleFlashOriginal = '';
  function flashTitle(text) {
    titleFlashText = `\u{1F4AC} ${text}`;
    if (titleFlashTimer) return;
    titleFlashOriginal = document.title;
    let on = false;
    const tick = () => {
      // The page changed its own title meanwhile: restore that one later.
      if (document.title !== titleFlashText && document.title !== titleFlashOriginal) {
        titleFlashOriginal = document.title;
      }
      on = !on;
      document.title = on ? titleFlashText : titleFlashOriginal;
    };
    tick();
    titleFlashTimer = setInterval(tick, 1200);
  }
  function stopTitleFlash() {
    if (!titleFlashTimer) return;
    clearInterval(titleFlashTimer);
    titleFlashTimer = null;
    if (document.title === titleFlashText) document.title = titleFlashOriginal;
  }

  // Browsers only let a page play sound after the visitor interacted with it.
  // The audio context is therefore made on a tap while they wait, and reused
  // when the agent arrives.
  let arrivalAudio = null;
  function primeArrivalChime() {
    if (!arrivalAudio) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try { arrivalAudio = new Ctx(); } catch { arrivalAudio = null; return; }
    }
    if (arrivalAudio.state === 'suspended') arrivalAudio.resume().catch(() => {});
  }
  function playArrivalChime() {
    const chimeKey = `ultimo_live_chime-${botId}`;
    const chimedJustNow = () => {
      try { return Date.now() - (Number(localStorage.getItem(chimeKey)) || 0) < 5000; } catch { return false; }
    };
    if (chimedJustNow()) return;
    primeArrivalChime();
    const ctx = arrivalAudio;
    if (!ctx) return;
    const play = () => {
      if (chimedJustNow()) return;
      try { localStorage.setItem(chimeKey, String(Date.now())); } catch { /* chime anyway */ }
      try {
        const t = ctx.currentTime;
        [[659.25, 0], [880, 0.15]].forEach(([freq, at]) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, t + at);
          gain.gain.exponentialRampToValueAtTime(0.12, t + at + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.5);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t + at);
          osc.stop(t + at + 0.55);
        });
      } catch { /* no sound is fine */ }
    };
    if (ctx.state === 'running') play();
    else ctx.resume().then(() => { if (ctx.state === 'running') play(); }).catch(() => {});
  }
  chatWindow.addEventListener('pointerdown', () => {
    if (liveSessionStatus === 'agent_requested') primeArrivalChime();
  }, { passive: true });

  // "Powered by Ultimo Bots": mouse (any button, so "open in new tab" too), touch and keyboard all start here.
  const armPoweredBy = (e) => {
    const a = e.target && e.target.closest && e.target.closest('a.saicf-powered-by-text');
    if (a && a.getAttribute('href') === POWERED_BY_HOME) a.setAttribute('href', poweredByTrack);
  };
  ['mousedown', 'touchstart', 'keydown'].forEach((type) => chatWindow.addEventListener(type, armPoweredBy, { passive: true }));

  // ── Live chat: Heartbeat ──
  function startHeartbeat() {
    if (heartbeatInterval) return;
    // Open the live WS proactively. The backend uses it to push `live_agent_joined`
    // the instant the portal agent clicks Join. Without this, a visitor who never
    // clicked "Talk to human" only learns about an agent join via the 15s heartbeat
    // poll — causing the portal's "Connecting…" state to stall for ~15s on first join.
    try { connectLiveWs(); } catch (_) { /* best-effort */ }
    sendHeartbeat(); // fire immediately
    heartbeatInterval = setInterval(sendHeartbeat, 15000);
  }

  function stopHeartbeat() {
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
  }

  // W4: slow heartbeat while the tab is hidden: the session stays alive (the
  // server ends active sessions after 150 s without a beat) and the inbox
  // shows the visitor as "in the background". 60 s is plenty without
  // draining the battery.
  function startSlowHiddenHeartbeat() {
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
    // Do NOT fire immediately — the tab just went hidden and the last
    // foreground beat is still fresh. Let the interval take the next one.
    heartbeatInterval = setInterval(sendHeartbeat, 60000);
  }

  async function sendHeartbeat() {
    try {
      const storedToken = getStoredSessionToken();
      const body = {
        session_id: sessionId,
        bot_id: botId,
        visitor_name: 'Website Visitor',
        page_url: window.location.href,
        visibility: document.visibilityState === 'hidden' ? 'hidden' : 'visible',
      };
      if (storedToken) body.session_token = storedToken;
      if (convShared && !convGet(CONV_RESUME_KEY)) body.want_resume_secret = true;
      const res = await fetch(`https://portal.ultimo-bots.com/api/live/heartbeat?bot_id=${encodeURIComponent(botId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      // W6: 401 → drop local state and let the widget re-bootstrap.
      if (res.status === 401) {
        resetLiveSessionForAuthFailure();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        // W6: persist the server-minted session_token on first receipt.
        if (data && data.session_token) {
          setStoredSessionToken(data.session_token);
        }
        if (data && data.resume_secret) convSet(CONV_RESUME_KEY, data.resume_secret);
        if (data.agent_display_name) currentAgentDisplayName = data.agent_display_name;
        if (data.session_status === 'agent_joined' || data.session_status === 'active') {
          setLiveSessionStatusFn(data.session_status);
        } else if (data.session_status === 'agent_requested') {
          restoreWaitingForAgent();
        }
        convTouch();
        // If agent joined and polling isn't running, start it immediately
        if (data.session_status === 'agent_joined' && !agentPollInterval) {
          startAgentPolling();
        }
      }
    } catch (err) {
      // Heartbeat is best-effort; don't break the widget
    }
  }

  // ── Live chat: Agent message polling ──
  async function startAgentPolling(connectWs = true) {
    if (agentPollInterval) return;

    // Connect WS immediately so real-time events arrive ASAP
    if (connectWs) connectLiveWs();

    // If lastAgentMessageId is 0 (first join of this conversation), seed it
    // with the latest message ID so we don't re-display old messages. After a
    // reload or in another tab it is remembered, so agent messages sent in
    // between are fetched and shown instead of skipped.
    if (lastAgentMessageId === 0) {
      try {
        const tok = getStoredSessionToken();
        const seedUrl = `https://portal.ultimo-bots.com/api/live/messages/${sessionId}?after_id=0&bot_id=${encodeURIComponent(botId)}` +
          (tok ? `&session_token=${encodeURIComponent(tok)}` : '');
        const seedRes = await fetch(seedUrl);
        if (seedRes.status === 401) {
          resetLiveSessionForAuthFailure();
          return;
        }
        if (seedRes.ok) {
          const seedData = await seedRes.json();
          const msgs = seedData.messages || [];
          if (msgs.length > 0) {
            noteAgentMessageId(msgs[msgs.length - 1].id || 0);
          }
          // Check status from seed response — agent may have joined during fetch
          if (seedData.status && seedData.status !== liveSessionStatus) {
            setLiveSessionStatusFn(seedData.status);
          }
        }
      } catch (_) { /* best-effort */ }
    }

    // Guard again — seed await may have allowed another caller to start polling
    if (agentPollInterval) return;

    pollAgentMessages(); // fire immediately
    agentPollInterval = setInterval(pollAgentMessages, currentPollInterval());
  }

  function stopAgentPolling() {
    if (agentPollInterval) {
      clearInterval(agentPollInterval);
      agentPollInterval = null;
    }
  }

  async function pollAgentMessages() {
    try {
      const tok = getStoredSessionToken();
      const url = `https://portal.ultimo-bots.com/api/live/messages/${sessionId}?after_id=${lastAgentMessageId}&bot_id=${encodeURIComponent(botId)}` +
        (tok ? `&session_token=${encodeURIComponent(tok)}` : '');
      const res = await fetch(url);
      if (res.status === 401) {
        resetLiveSessionForAuthFailure();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();

      if (data.agent_display_name) currentAgentDisplayName = data.agent_display_name;
      if (data.status === 'agent_joined' || data.status === 'active') {
        const prevPollStatus = liveSessionStatus;
        setLiveSessionStatusFn(data.status);
        if (data.status === 'active' && (prevPollStatus === 'agent_joined' || prevPollStatus === 'agent_requested')) {
          // Agent left — already handled by setLiveSessionStatusFn; stop polling
          return;
        }
      }

      const messages = data.messages || [];
      for (const msg of messages) {
        if (msg.id && msg.id <= lastAgentMessageId) continue; // skip already-seen
        noteAgentMessageId(msg.id);
        if (msg.type === 'agent' && msg.content) {
          appendMessage(msg.content, 'agent');
        }
      }
    } catch (err) {
      // Polling errors are non-fatal
    }
  }

  // Start heartbeat on reload only if user already has an active conversation.
  // Heartbeat drives session creation in the portal and is what powers the
  // "new visitor" / "new message" notifications — it must run regardless of
  // whether any agent is currently online — we always want to track sessions.
  if (!convResumeOnly && convGet(CONV_HISTORY_KEY)) {
    liveHeartbeatStarted = true;
    // Eagerly restore chat history BEFORE opening the WS. Otherwise the
    // backend's `widget_init_ack` (session_status='agent_joined') can arrive
    // while chatBody is still empty and the agent-joined transition in
    // setLiveSessionStatusFn would inject welcome messages on top of an
    // empty body — which then blocks a later loadChatHistory() call because
    // the "is chatBody empty?" guard no longer matches.
    loadChatHistory().catch(() => { /* non-fatal */ });
    startHeartbeat();
  }
  if (convResumeOnly) {
    // Back after more than 30 minutes: the old chat continues only if the team
    // has replied since; otherwise this visit starts a new one.
    resumeConversation(true);
  } else if (liveHeartbeatStarted) {
    // Replies the team wrote while every tab of the site was closed.
    resumeConversation(false);
  }

  // ── Replies written while the visitor was away ──
  // The team can answer an ended chat for 30 days. The widget fetches those
  // replies with the conversation's resume secret and shows them like any agent
  // message, with the unread badge and pop-up while the chat is closed.
  async function resumeConversation(afterBreak) {
    const secret = convGet(CONV_RESUME_KEY);
    let replies = [];
    if (secret) {
      try {
        const res = await fetch(`https://portal.ultimo-bots.com/api/live/resume?bot_id=${encodeURIComponent(botId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sessionId, bot_id: botId, resume_secret: secret, after_id: lastAgentMessageId }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.session_token) setStoredSessionToken(data.session_token);
          replies = (data.messages || []).filter((m) => m.id > lastAgentMessageId && m.content);
        } else if (res.status === 401 || res.status === 410) {
          convRemove(CONV_RESUME_KEY);
        }
      } catch { /* offline: the next visit tries again */ }
    }
    if (afterBreak) {
      if (!replies.length) {
        startNewConversation();
        return;
      }
      liveHeartbeatStarted = true;
      loadChatHistory().catch(() => { /* non-fatal */ });
      startHeartbeat();
    }
    if (!replies.length) return;
    replies.forEach((m) => {
      if (m.id <= lastAgentMessageId) return;
      noteAgentMessageId(m.id);
      appendMessage(m.content, 'agent');
    });
    sendMessageAck(replies.map((m) => m.id));
    if (!chatWindow.classList.contains('show')) {
      unreadAgentCount += replies.length;
      updateUnreadBadge();
      showAgentMessagePopUp(replies[replies.length - 1].content);
    }
  }

  // After a break with no reply from the team, this visit starts a new chat.
  function startNewConversation() {
    [CONV_HISTORY_KEY, CONV_TOKEN_KEY, CONV_AGENT_MSG_KEY, CONV_RESUME_KEY].forEach(convRemove);
    lastAgentMessageId = 0;
    sessionId = generateSessionId();
    convSet(CONV_SESSION_KEY, sessionId);
  }

  // ── Other tabs of this site ──
  // They share the conversation. When one starts a new conversation (clear
  // chat, token reset), follow it; when one adds messages (e.g. an AI
  // answer), show them here too once this tab is not in the middle of a reply.
  let historySyncPending = false;
  let historySyncTimer = null;
  function renderStoredConversation() {
    clearChatBody();
    if (convGet(CONV_HISTORY_KEY)) {
      loadChatHistory()
        .then(() => { if (Date.now() - arrivalAnnouncedAt < 15000) markArrivalNotice(); })
        .catch(() => { /* non-fatal */ });
    } else if (Array.isArray(welcomeMessages) && welcomeMessages.length) {
      welcomeMessages.forEach(msg => appendMessage(msg, 'bot', { skipSave: true }));
    }
    // The waiting notice is not stored (it has a Cancel button): show it again.
    if (liveSessionStatus === 'agent_requested') showWaitingForAgentNotice();
  }
  function adoptConversation(newSessionId) {
    gameCenter.teardown();
    stopHeartbeat();
    stopAgentPolling();
    hideAgentTyping();
    const oldWs = liveWs;
    liveWs = null;
    if (oldWs) { try { oldWs.close(); } catch { /* non-fatal */ } }
    wsConnected = false;
    wsConnecting = false;
    wsAuthenticated = false;
    visitorIsTyping = false;
    if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
    liveSessionStatus = 'active';
    agentRequestPending = false;
    joinAckSent = false;
    currentAgentDisplayName = null;
    hideAgentBar();
    if (requestAgentBtn) {
      const svgMarkup = requestAgentBtn.querySelector('svg')?.outerHTML || '';
      requestAgentBtn.innerHTML = svgMarkup + ` ${liveSettings.request_button_text || 'Talk to a human'}`;
      requestAgentBtn.classList.remove('is-disabled');
    }
    sessionId = newSessionId;
    lastAgentMessageId = Number(convGet(CONV_AGENT_MSG_KEY)) || 0;
    liveHeartbeatStarted = false;
    renderStoredConversation();
    if (convGet(CONV_HISTORY_KEY)) {
      liveHeartbeatStarted = true;
      startHeartbeat();
    }
  }
  function syncConversationFromOtherTab() {
    const storedSession = convGet(CONV_SESSION_KEY);
    if (storedSession && storedSession !== sessionId) {
      adoptConversation(storedSession);
      return;
    }
    if (isBusy || streamingBotRow) {
      historySyncPending = true;
      if (!historySyncTimer) {
        historySyncTimer = setTimeout(() => {
          historySyncTimer = null;
          syncConversationFromOtherTab();
        }, 1500);
      }
      return;
    }
    historySyncPending = false;
    lastAgentMessageId = Math.max(lastAgentMessageId, Number(convGet(CONV_AGENT_MSG_KEY)) || 0);
    renderStoredConversation();
    scrollToBottomHard();
    // A tab opened before the chat began joins it now (WS for agent events,
    // heartbeat that also restores a pending agent request).
    if (!liveHeartbeatStarted && convGet(CONV_HISTORY_KEY)) {
      liveHeartbeatStarted = true;
      startHeartbeat();
    }
  }
  window.addEventListener('storage', (event) => {
    if (!convShared || event.storageArea !== convStore) return;
    if (event.key !== CONV_SESSION_KEY && event.key !== CONV_HISTORY_KEY) return;
    syncConversationFromOtherTab();
  });

  // ── Graceful handling on tab close / refresh / navigation ──
  // We intentionally do NOT send /api/live/disconnect here. A `beforeunload`
  // can mean "refresh", "same-tab navigation" or "tab closed" — we can't tell
  // them apart reliably. Forcing the session to `ended` immediately kicks the
  // connected agent out on every F5, which is user-hostile.
  //
  // Instead we let the backend's heartbeat-timeout mechanism decide:
  //   - Refresh: heartbeat resumes within ~1–2s → session stays alive.
  //   - Real close: heartbeat stops → `cleanup_stale` ends the session after
  //     the configured timeout → portal sees it vanish naturally.
  // Explicit disconnects (Clear chat) still call /api/live/disconnect.
  //
  // pagehide, not beforeunload: beforeunload also fires for a download link
  // or a cancelled "leave this page?" dialog, and the heartbeat then stayed dead.
  window.addEventListener('pagehide', () => {
    stopHeartbeat();
    if (liveHeartbeatStarted) {
      // Close WS cleanly so backend onclose fires; session row is untouched.
      if (liveWs && liveWs.readyState === WebSocket.OPEN) {
        try { liveWs.close(); } catch { /* non-fatal */ }
      }
    }
  });
  // Back from the back/forward cache: the page did not reload, so resume.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && liveHeartbeatStarted) startHeartbeat();
  });

  // ── Pause/resume on tab visibility change ──
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      // W1: also pause the safety-net agent poll while hidden — otherwise a
      // backgrounded tab keeps hammering /api/live/messages every 2–5 s.
      stopAgentPolling();
      // W4: keep a slow 60 s heartbeat in every mode and report the hidden
      // tab at once, so the inbox shows "in the background" instead of
      // "connection lost" and the chat does not end while the visitor reads
      // another tab.
      if (liveHeartbeatStarted) {
        sendHeartbeat();
        startSlowHiddenHeartbeat();
      }
    } else {
      stopTitleFlash();
      // W4: restore the normal 15 s cadence on return to foreground,
      // regardless of whether we were on the slow path or stopped.
      if (historySyncPending) syncConversationFromOtherTab();
      if (liveHeartbeatStarted) {
        if (heartbeatInterval) {
          clearInterval(heartbeatInterval);
          heartbeatInterval = null;
        }
        startHeartbeat();
      }
      // W3: don't bypass the jittered backoff on focus — funnel through
      // scheduleWsReconnect so a thundering-herd on shared outages is
      // naturally staggered. Skip if a connect is already in flight.
      if (
        liveHeartbeatStarted &&
        (!liveWs || liveWs.readyState === WebSocket.CLOSED)
      ) {
        scheduleWsReconnect();
      }
      // W15: restart polling if agent session is active
      if (liveSessionStatus === 'agent_requested' || liveSessionStatus === 'agent_joined') {
        startAgentPolling(false); // has its own guard, safe to call
      }
    }
  });

  chatWidgetIcon.addEventListener('click', async () => {
    // Desktop: the launcher stays visible while the chat is open and
    // acts as the close button (it shows the chevron face then).
    if (chatWindow.classList.contains('show')) {
      closeChat();
      return;
    }
    await openChatWindow();
  });

  // Opens the chat window (the launcher, the unread pop-ups and the message field next to the launcher use it).
  async function openChatWindow() {
    // Only load chat history if pre-chat is completed or not required
    if (!requirePreChat || preChatCompleted) {
      if (chatBody.querySelectorAll('.saicf-message-row').length === 0) {
        await loadChatHistory();
        if (chatBody.querySelectorAll('.saicf-message-row').length === 0) {
          await ensureMarked();
          welcomeMessages.forEach(msg => appendMessage(msg, 'bot', { skipSave: true }));
        }
      }
    }
    chatWindow.classList.remove('hidden');
    forceReflow(chatWindow);
    chatWindow.classList.add('show');
    gameCenter.setWindowOpen(true);
    chatOverlay.classList.remove('hidden');
    if (window.matchMedia('(max-width: 768px)').matches) {
      // Mobile: fullscreen window, launcher hidden underneath.
      chatWidgetIcon.classList.add('hidden');
      document.body.classList.add('no-scroll');
    } else {
      // Desktop: window opens above the launcher, which flips to a
      // close chevron and acts as the close button.
      chatWidgetIcon.classList.add('saicf-icon-open');
    }
    widgetOpenedOnce = true;
    markPopUpSeen();
    hidePopUp();
    clearUnreadAgentMessages();
    // Ensure the newest message (e.g. an agent reply that arrived while the
    // widget was minimized) is visible on first view.
    requestAnimationFrame(() => scrollToBottom());
  }

  closeChatBtn.addEventListener('click', () => {
    closeChat();
  });

  // ───────── Message field next to the closed widget (widget_configurations.teaser_input) ─────────
  // A white field beside the launcher; its corners follow the launcher's corner setting (widget_border_radius, in %
  // of the height: 50 = pill, 0 = square). Phones get it too, like text.com: it comes in once the visitor scrolls a
  // bit or after 15 s, the text is 16 px so iOS does not zoom into the page on a tap, it rides above the keyboard
  // while focused, and on screens up to 600 px it fills the row from the left edge to the launcher (same margin on
  // both sides). Screens under 320 px wide do not get it. Desktop sizes follow text.com's field (60 px high,
  // 228 px wide, 8 px from the launcher). While the chat is closed it types the agent's
  // predefined questions into its placeholder, one after another (requestAnimationFrame, no timers that drift).
  // A click into it hides the launcher and the field grows into the launcher's place; the questions show as cards
  // above it. A card, or a typed message with Enter / the arrow, opens the chat and sends it like a message typed in
  // the chat (with the pre-chat form on, the message waits for the form). Leaving the field empty (Esc, a click
  // elsewhere, the X above the top card) shrinks it back and the launcher returns. The X above the small field
  // shows on hover, or permanently on devices without hover. It hides the field until the page reloads.
  // With the field on, the attention setting (pop_up_messages) no longer
  // pops the welcome messages up: after the delay the launcher gets the red unread badge instead (showWelcomeBadge,
  // from showPopUpSequentially; Robert 2026-12-08). Real messages from the team still show as cards, above the row of
  // field and launcher.
  (function setUpTeaser() {
    if (widgetConfig.teaser_input !== true) return;
    // the X no longer hides the field for good: drop the old mark (used 2026-12-07 until 2026-12-08)
    try { localStorage.removeItem(`ultimo_teaser_dismissed-${botId}`); } catch { /* storage blocked */ }

    const tText = TEASER_TEXT[String(resolveVisitorLanguage())] || TEASER_TEXT.en;
    const ownPlaceholder = String(widgetConfig.input_placeholder || '').trim();
    const placeholder = ownPlaceholder && ownPlaceholder !== 'Type your message...' ? ownPlaceholder : tText.placeholder;
    const questions = (hasRealQuestions ? predefinedQuestions : [])
      .filter((q) => typeof q === 'string' && q.trim())
      .map((q) => q.trim())
      .slice(0, 3);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const phoneWidth = window.matchMedia('(max-width: 768px)');

    const teaser = document.createElement('div');
    teaser.className = 'saicf-teaser hidden';
    if (horizontalAlignment === 'left') teaser.classList.add('align-left');
    if (verticalAlignment === 'elevated') teaser.classList.add('elevated');
    // corners like the launcher's (% of the height); the portal preview sets the same property while a slider moves
    const teaserRadius = Number(widgetBorderRadius);
    popUpContainer.classList.add('with-field');
    teaser.style.setProperty('--saicf-teaser-r', String(Number.isFinite(teaserRadius) ? Math.min(50, Math.max(0, teaserRadius)) : 50));
    teaser.innerHTML = `
      <div class="saicf-teaser-zone" aria-hidden="true"></div>
      <button type="button" class="saicf-teaser-hide"><svg viewBox="0 0 12 12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M3 3l6 6M9 3 3 9"/></svg></button>
      <div class="saicf-teaser-cards"></div>
      <form class="saicf-teaser-field" novalidate>
        <input class="saicf-teaser-input" type="text" autocomplete="off" maxlength="2000">
        <span class="saicf-teaser-ph" aria-hidden="true"><span class="saicf-teaser-ph-text"></span></span>
        <button type="submit" class="saicf-teaser-send"><svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M10 16.5v-13M4.5 9 10 3.5 15.5 9"/></svg></button>
      </form>`;
    const hideBtn = teaser.querySelector('.saicf-teaser-hide');
    const cards = teaser.querySelector('.saicf-teaser-cards');
    const form = teaser.querySelector('.saicf-teaser-field');
    const input = teaser.querySelector('.saicf-teaser-input');
    const ph = teaser.querySelector('.saicf-teaser-ph');
    const phText = teaser.querySelector('.saicf-teaser-ph-text');
    const sendBtn = teaser.querySelector('.saicf-teaser-send');
    hideBtn.setAttribute('aria-label', tText.hide);
    hideBtn.title = tText.hide;
    sendBtn.setAttribute('aria-label', tText.send);
    input.setAttribute('aria-label', placeholder);
    questions.forEach((q) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'saicf-teaser-card';
      card.textContent = q;
      card.addEventListener('click', () => submit(q));
      cards.appendChild(card);
    });

    // The box spans field + gap + launcher (the width the field grows to); only its children take clicks, so the
    // launcher underneath stays clickable while the field is small.
    const style = document.createElement('style');
    style.textContent = `
      .saicf-teaser {
        position: fixed;
        right: 20px;
        bottom: calc(20px + (var(--widget-size) - 60px) / 2 + var(--saicf-teaser-kb, 0px));
        width: calc(236px + var(--widget-size));
        max-width: calc(100vw - 40px);
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        z-index: 999997;
        pointer-events: none;
        font-family: var(--saicf-font-family, "DM Sans", sans-serif);
        animation: saicf-teaser-in .3s ease-out both;
      }
      .saicf-teaser.hidden { display: none; }
      .saicf-teaser.align-left { left: 25px; right: auto; align-items: flex-end; }
      .saicf-teaser.elevated { bottom: calc(70px + (var(--widget-size) - 60px) / 2 + var(--saicf-teaser-kb, 0px)); }
      @keyframes saicf-teaser-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
      .saicf-teaser-field {
        position: relative;
        flex: none;
        width: 228px;
        max-width: 100%;
        height: 60px;
        margin: 0;
        padding: 0;
        border-radius: calc(var(--saicf-teaser-r, 50) * .6px);
        background: #fff;
        box-shadow: rgba(0, 0, 0, .125) 0 .362176px .941657px -1px, rgba(0, 0, 0, .18) 0 3px 7.8px -2px;
        cursor: text;
        pointer-events: auto;
        transition: width .5s cubic-bezier(.22, 1, .36, 1);
      }
      .saicf-teaser.expanded .saicf-teaser-field { width: 100%; }
      .saicf-teaser-input {
        display: block;
        width: 100%;
        height: 100%;
        margin: 0;
        padding: 1px 54px 1px 18px;
        border: 1px solid rgb(227, 227, 227);
        border-radius: calc(var(--saicf-teaser-r, 50) * .6px);
        outline: 0;
        background: #fff;
        box-shadow: none;
        color: #111;
        font: 400 14px/1.4 var(--saicf-font-family, "DM Sans", sans-serif);
        transition: border-color .3s cubic-bezier(.33, 0, .67, 1);
      }
      /* focused: a soft grey edge (was near black), still about 3:1 against white */
      .saicf-teaser-input:focus { border-color: rgb(145, 145, 152); }
      .saicf-teaser-input::placeholder { color: rgb(110, 110, 110); opacity: 1; }
      .saicf-teaser-ph {
        position: absolute;
        left: 19px;
        right: 54px;
        top: 0;
        bottom: 0;
        display: flex;
        align-items: center;
        overflow: hidden;
        white-space: nowrap;
        pointer-events: none;
        color: rgb(110, 110, 110);
        font: 400 14px/1.4 var(--saicf-font-family, "DM Sans", sans-serif);
        -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent);
        mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent);
      }
      .saicf-teaser-ph.off { visibility: hidden; }
      .saicf-teaser-ph.caret .saicf-teaser-ph-text::after {
        content: '';
        display: inline-block;
        width: 1px;
        height: 1.15em;
        margin-left: 1px;
        vertical-align: -0.2em;
        background: currentColor;
        animation: saicf-teaser-caret 1s steps(1) infinite;
      }
      .saicf-teaser-ph.caret.busy .saicf-teaser-ph-text::after { animation: none; }
      @keyframes saicf-teaser-caret { 50% { opacity: 0; } }
      .saicf-teaser-send {
        position: absolute;
        top: 10px;
        right: 10px;
        width: 40px;
        height: 40px;
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: calc(var(--saicf-teaser-r, 50) * .4px);
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgb(227, 227, 227);
        color: rgb(87, 87, 87);
        cursor: pointer;
        transition: background-color .2s ease, color .2s ease, transform .25s cubic-bezier(.14, 0, 0, 1);
      }
      .saicf-teaser-send svg { width: 20px; height: 20px; display: block; flex: none; }
      .saicf-teaser-send:active { transform: scale(.92); }
      .saicf-teaser-send.ready { background: ${themeColor}; color: ${headerFontColor}; }
      .saicf-teaser-send.ready:hover { background: ${hoverColor}; }
      .saicf-teaser-cards {
        display: none;
        flex-direction: column;
        gap: 8px; /* one rhythm: between the cards, cards to field and X to the top card are all 8 px */
        width: 100%;
        margin-bottom: 8px;
      }
      .saicf-teaser.open .saicf-teaser-cards { display: flex; }
      /* team messages (live chat) while the chat is closed: above the row of field and launcher, edge to edge with it */
      .saicf-pop-up-container.with-field { width: calc(236px + var(--widget-size)); max-width: calc(100vw - 40px); }
      .saicf-pop-up-container.with-field.under-field { visibility: hidden; pointer-events: none; }
      .saicf-teaser-card {
        display: block;
        width: 100%;
        margin: 0;
        padding: 10px 18px;
        border: 1px solid rgba(0, 0, 0, .06);
        border-radius: min(22px, calc(var(--saicf-teaser-r, 50) * .6px));
        background: #fff;
        box-shadow: rgba(0, 0, 0, .16) 0 1px 3px -1px, rgba(0, 0, 0, .14) 0 4px 12px -3px, rgba(0, 0, 0, .08) 0 12px 32px -6px;
        color: #111;
        text-align: left;
        font: 400 14px/1.5 var(--saicf-font-family, "DM Sans", sans-serif);
        cursor: pointer;
        pointer-events: auto;
        animation: saicf-teaser-card-in .22s ease-out both;
        transition: background-color .15s ease;
      }
      .saicf-teaser-card:nth-child(1) { animation-delay: .06s; }
      .saicf-teaser-card:nth-child(2) { animation-delay: .1s; }
      .saicf-teaser-card:nth-child(3) { animation-delay: .14s; }
      @keyframes saicf-teaser-card-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
      .saicf-teaser-card:hover, .saicf-teaser-card:focus-visible { background: #f5f5f5; outline: none; }
      /* One hover region from the field (and the cards, when open) up to the X: the zone fills the gaps, it takes
         the pointer only while the box is already hovered, so the page above stays clickable otherwise. */
      .saicf-teaser-zone {
        position: absolute;
        left: 0;
        top: -32px;
        bottom: 0;
        width: 228px;
        max-width: 100%;
        pointer-events: none;
        transition: width .5s cubic-bezier(.22, 1, .36, 1);
      }
      .saicf-teaser.align-left .saicf-teaser-zone { left: auto; right: 0; }
      .saicf-teaser.expanded .saicf-teaser-zone { width: 100%; }
      .saicf-teaser.open:hover .saicf-teaser-zone { pointer-events: auto; }
      .saicf-teaser-cards, .saicf-teaser-field { position: relative; z-index: 1; }
      /* Keep the visible X 8 px above the field or the top card, independent of the button's hit area. */
      .saicf-teaser-hide {
        position: absolute;
        bottom: calc(100% + 8px);
        left: 0;
        z-index: 2;
        width: 24px;
        height: 24px;
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: transparent;
        color: rgb(110, 110, 110);
        cursor: pointer;
        opacity: 0;
        visibility: hidden;
        pointer-events: auto;
      }
      /* Animate only the icon so a quick tap on the bottom edge cannot land on the rising first card. */
      .saicf-teaser.open .saicf-teaser-hide svg { animation: saicf-teaser-x-up .22s ease-out .06s both; }
      @keyframes saicf-teaser-x-up { from { transform: translateY(8px); } to { transform: none; } }
      .saicf-teaser.align-left .saicf-teaser-hide { left: auto; right: 0; }
      .saicf-teaser-hide svg {
        display: block;
        flex: none;
        width: 24px;
        height: 24px;
        padding: 6px;
        border-radius: calc(var(--saicf-teaser-r, 50) * .24px);
        background: rgb(240, 240, 240);
        transition: background-color .15s ease;
      }
      .saicf-teaser.open .saicf-teaser-hide {
        opacity: 1;
        visibility: visible;
        transition: opacity 80ms linear;
      }
      @media (hover: hover) {
        .saicf-teaser-hide:hover { color: #111; }
        .saicf-teaser-hide:hover svg { background: rgb(227, 227, 227); }
        .saicf-teaser:not(.expanded):hover .saicf-teaser-zone { pointer-events: auto; }
        .saicf-teaser:not(.expanded):hover .saicf-teaser-hide { opacity: 1; visibility: visible; }
      }
      @media (hover: none) {
        /* Leave 4px between targets so touch adjustment cannot redirect an edge tap to the first question. */
        .saicf-teaser-hide {
          opacity: 1;
          visibility: visible;
          width: 44px;
          height: 44px;
          bottom: calc(100% + 4px);
          margin: 0 -10px;
          padding: 16px 10px 4px;
        }
      }
      @media (hover: none) and (min-width: 320px) {
        /* Fit the 44px button between the centred field and a team reply, splitting the usual 8px gap. */
        .saicf-pop-up-container.with-field:has(~ .saicf-teaser:not(.waiting, .hidden)) {
          margin-bottom: calc(44px + (60px - var(--widget-size)) / 2);
        }
      }
      /* A soft shade behind field and cards while the questions are open, so white cards read on a white page.
         Desktop: a glow from the launcher's corner; phones: rising from the bottom edge. A tap on it closes the
         questions like any click outside (it takes the tap, so no link of the page underneath fires). */
      .saicf-teaser-scrim {
        position: fixed;
        inset: 0;
        z-index: 999996;
        background: radial-gradient(640px 560px at 100% 100%, rgba(0, 0, 0, .16), rgba(0, 0, 0, .07) 45%, rgba(0, 0, 0, 0) 78%);
        opacity: 0;
        pointer-events: none;
        transition: opacity .3s ease-out;
      }
      .saicf-teaser-scrim.align-left { background: radial-gradient(640px 560px at 0 100%, rgba(0, 0, 0, .16), rgba(0, 0, 0, .07) 45%, rgba(0, 0, 0, 0) 78%); }
      .saicf-teaser-scrim.on { opacity: 1; pointer-events: auto; }
      .saicf-chat-widget-icon {
        transition: opacity .3s ease-out, transform .5s cubic-bezier(.22, 1, .36, 1);
      }
      .saicf-chat-widget-icon.saicf-launcher-tucked {
        opacity: 0;
        transform: scale(.5);
        pointer-events: none;
      }
      .saicf-teaser.waiting { display: none; }
      @media (max-width: 768px) {
        /* 16 px: iOS zooms the page into any focused field with smaller text */
        .saicf-teaser-input, .saicf-teaser-ph { font-size: 16px; }
      }
      @media (max-width: 600px) {
        /* phones: the field fills the row, from the same margin on the left as the launcher has on the right */
        .saicf-teaser { left: 20px; right: 20px; width: auto; max-width: none; }
        .saicf-teaser.align-left { left: 25px; right: 25px; }
        .saicf-teaser-field, .saicf-teaser-zone { width: calc(100% - var(--widget-size) - 8px); }
        /* team messages above the row: from the left margin to the right one, like the field and launcher */
        .saicf-pop-up-container.with-field { left: 20px !important; right: 20px !important; width: auto; max-width: none; }
        .saicf-pop-up-container.with-field.align-left { left: 25px !important; right: 25px !important; }
        .saicf-teaser-scrim, .saicf-teaser-scrim.align-left { background: linear-gradient(to top, rgba(0, 0, 0, .18), rgba(0, 0, 0, .08) 40%, rgba(0, 0, 0, 0) 75%); }
      }
      @media (max-width: 319px) { .saicf-teaser { display: none !important; } }
      @media (prefers-reduced-motion: reduce) {
        .saicf-teaser, .saicf-teaser-card, .saicf-teaser.open .saicf-teaser-hide svg { animation: none; }
        .saicf-teaser-field, .saicf-teaser-zone, .saicf-chat-widget-icon, .saicf-teaser-scrim { transition: none; }
      }
    `;
    shadowRoot.appendChild(style);
    const scrim = document.createElement('div');
    scrim.className = 'saicf-teaser-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    if (horizontalAlignment === 'left') scrim.classList.add('align-left');
    widgetRoot.appendChild(scrim);
    widgetRoot.appendChild(teaser);

    // Phones: like text.com the field comes in once the visitor scrolls a bit (a third of the screen) or after 15 s,
    // so it does not sit on the first view of the page.
    if (phoneWidth.matches) {
      teaser.classList.add('waiting');
      const startY = window.scrollY;
      let waitTimer = 0;
      const arrive = () => {
        window.removeEventListener('scroll', onWaitScroll);
        clearTimeout(waitTimer);
        teaser.classList.remove('waiting');
      };
      const onWaitScroll = () => {
        if (Math.abs(window.scrollY - startY) > window.innerHeight / 3) arrive();
      };
      window.addEventListener('scroll', onWaitScroll, { passive: true });
      waitTimer = setTimeout(arrive, 15000);
    }

    // Phones: while the field is focused, lift it above the on-screen keyboard (same measure as the chat window).
    const teaserVP = window.visualViewport;
    function liftAboveKeyboard() {
      if (!teaserVP || !phoneWidth.matches || shadowRoot.activeElement !== input) {
        teaser.style.removeProperty('--saicf-teaser-kb');
        return;
      }
      const kb = Math.max(0, window.innerHeight - teaserVP.height - teaserVP.offsetTop);
      teaser.style.setProperty('--saicf-teaser-kb', kb + 'px');
    }
    if (teaserVP) {
      // listen to the viewport only while the field is focused (keyboard up), not during every page scroll
      input.addEventListener('focus', () => {
        teaserVP.addEventListener('resize', liftAboveKeyboard);
        teaserVP.addEventListener('scroll', liftAboveKeyboard);
        [300, 800].forEach((ms) => setTimeout(liftAboveKeyboard, ms));
      });
      input.addEventListener('blur', () => {
        teaserVP.removeEventListener('resize', liftAboveKeyboard);
        teaserVP.removeEventListener('scroll', liftAboveKeyboard);
        setTimeout(liftAboveKeyboard, 0);
      });
    }

    // ── the questions typed into the placeholder ──
    // Like text.com: ~35 ms per character with an uneven rhythm, the full question stays ~2 s with a blinking
    // caret, then it is taken back one character per frame and the next question starts.
    // Between two steps the loop sleeps in a timer (no frame callback while a question stands for 2 s), so an idle
    // page costs next to nothing; each step itself is drawn in the next frame.
    let frame = 0;
    let sleep = 0;
    let index = 0;
    function stopTyping() {
      if (frame) cancelAnimationFrame(frame);
      clearTimeout(sleep);
      frame = 0;
      sleep = 0;
      ph.classList.remove('caret', 'busy');
    }
    function startTyping() {
      if (frame) return;
      ph.classList.remove('off');
      if (!questions.length) { phText.textContent = placeholder; return; }
      if (reducedMotion.matches) {
        // no typing: the first question stands still
        phText.textContent = questions[index % questions.length];
        return;
      }
      let q = questions[index % questions.length];
      let shown = 0;
      let phase = 'wait';
      let nextAt = performance.now() + 400;
      phText.textContent = '';
      ph.classList.add('caret');
      const step = () => 20 + Math.random() * 30;
      const tick = (now) => {
        frame = -1; // running (stopTyping clears the timer)
        if (now < nextAt - 4) {
          const wait = nextAt - now;
          if (wait > 24) sleep = setTimeout(() => { frame = requestAnimationFrame(tick); }, wait - 12);
          else frame = requestAnimationFrame(tick);
          return;
        }
        frame = requestAnimationFrame(tick);
        if (phase === 'wait') {
          phase = 'type';
          ph.classList.add('busy');
        }
        if (phase === 'type') {
          shown += 1;
          phText.textContent = q.slice(0, shown);
          if (shown >= q.length) {
            phase = 'hold';
            ph.classList.remove('busy');
            nextAt = now + 2000;
          } else {
            nextAt = now + step();
          }
        } else if (phase === 'hold') {
          phase = 'erase';
          ph.classList.add('busy');
        } else if (phase === 'erase') {
          shown = Math.max(0, shown - 1);
          phText.textContent = q.slice(0, shown);
          if (!shown) {
            index += 1;
            q = questions[index % questions.length];
            phase = 'wait';
            ph.classList.remove('busy');
            nextAt = now + 250;
          } else {
            nextAt = now + 14;
          }
        }
      };
      frame = requestAnimationFrame(tick);
    }

    // ── states ──
    let dismissed = false; // Only for this page, including after opening and closing the chat.
    const isOpen = () => teaser.classList.contains('expanded');
    function expand() {
      if (isOpen()) return;
      stopTyping();
      ph.classList.add('off');
      input.placeholder = placeholder;
      teaser.classList.add('expanded');
      chatWidgetIcon.classList.add('saicf-launcher-tucked');
      popUpContainer.classList.add('under-field');
      if (questions.length) { teaser.classList.add('open'); scrim.classList.add('on'); }
      // agent messages that wait in a pop-up stay above the launcher; anything else there closes (counts as seen)
      if (!popUpContainer.classList.contains('hidden') && !popUpContainer.querySelector('.saicf-agent-pop-up')) {
        hidePopUp();
        widgetOpenedOnce = true;
        markPopUpSeen();
      }
    }
    function collapse() {
      teaser.classList.remove('open', 'expanded');
      scrim.classList.remove('on');
      chatWidgetIcon.classList.remove('saicf-launcher-tucked');
      popUpContainer.classList.remove('under-field');
    }
    function rest() {
      // small again; the typing comes back unless the visitor left text in the field
      collapse();
      if (input.value.trim()) return;
      input.value = '';
      input.placeholder = '';
      startTyping();
    }
    function sync() {
      const show = !dismissed && !chatWindow.classList.contains('show');
      teaser.classList.toggle('hidden', !show);
      if (!show) { collapse(); stopTyping(); return; }
      if (shadowRoot.activeElement && teaser.contains(shadowRoot.activeElement)) return;
      rest();
    }

    input.addEventListener('focus', expand);
    input.addEventListener('click', expand);
    input.addEventListener('input', () => {
      sendBtn.classList.toggle('ready', !!input.value.trim());
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); input.blur(); rest(); }
    });
    teaser.addEventListener('focusout', (e) => {
      // to somewhere outside the field and its cards (a click on the page is handled below)
      if (e.relatedTarget && !teaser.contains(e.relatedTarget)) rest();
    });
    document.addEventListener('pointerdown', (e) => {
      if (teaser.classList.contains('hidden')) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (path.includes(form) || path.includes(cards) || path.includes(hideBtn)) return;
      if (isOpen() || (shadowRoot.activeElement === input)) { input.blur(); rest(); }
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) { input.blur(); rest(); }
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit(input.value);
    });
    form.addEventListener('click', (e) => {
      if (e.target === form || e.target === ph || ph.contains(e.target)) input.focus();
    });
    hideBtn.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the field from blurring first
    hideBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const closingQuestions = teaser.classList.contains('open');
      input.blur();
      if (closingQuestions) {
        rest();
      } else {
        dismissed = true;
        popUpContainer.classList.remove('with-field');
        sync();
      }
    });

    async function submit(text) {
      const message = String(text || '').trim();
      if (!message) { input.focus(); return; }
      input.value = '';
      sendBtn.classList.remove('ready');
      input.blur();
      collapse();
      if (requirePreChat && !preChatCompleted) {
        // the chat opens on the form; the message is sent once the form is done (submitPreChatForm)
        teaserPendingMessage = message;
        await openChatWindow();
        return;
      }
      await openChatWindow();
      chatInput.value = message;
      resizeTextarea(chatInput);
      if (!isBusy) sendMessage(); // an answer still coming in: the message waits in the chat's own field
    }

    new MutationObserver(sync).observe(chatWindow, { attributes: true, attributeFilter: ['class'] });
    sync();
  })();

  sendMessageBtn.addEventListener('click', () => {
    if (isBusy) return;
    sendMessage();
  });

  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isBusy) return;
      sendMessage();
    }
  });

  chatInput.addEventListener('input', () => {
    resizeTextarea(chatInput);
    // Visitor typing indicator — only send when live agent is active
    if (liveSessionStatus === 'agent_requested' || liveSessionStatus === 'agent_joined') {
      const hasText = chatInput.value.trim().length > 0;
      if (hasText && !visitorIsTyping) {
        visitorIsTyping = true;
        wsSend({ type: 'typing_start', session_id: sessionId });
      } else if (!hasText && visitorIsTyping) {
        visitorIsTyping = false;
        wsSend({ type: 'typing_stop', session_id: sessionId });
      }
    }
  });

  function resizeTextarea(el) {
    el.style.height = 'auto';
    const lineHeight = 24;
    const maxLines = 5;
    const padding = 20;
    const maxHeight = (lineHeight * maxLines) + padding;
    const minHeight = lineHeight + padding;
    const newHeight = el.value ? Math.min(el.scrollHeight, maxHeight) : minHeight;
    el.style.height = newHeight + 'px';
    if (el.scrollHeight > maxHeight) {
      el.classList.add('has-overflow');
    } else {
      el.classList.remove('has-overflow');
    }
  }

  popUpCloseBtn.addEventListener('click', e => {
    e.stopPropagation();
    hidePopUp();
    widgetOpenedOnce = true;
    markPopUpSeen();
  });

  function showPopUpSequentially() {
    if (widgetOpenedOnce || popUpSeen) return;
    // with the message field next to the launcher (teaser_input) the welcome messages wait behind the red badge
    if (teaserReplacesPopUps()) { showWelcomeBadge(); return; }
    const msgs = popUpContainer.querySelectorAll('.saicf-pop-up-message');
    if (!msgs.length) return;
    popUpContainer.classList.remove('hidden');

    msgs.forEach((msg, i) => {
      setTimeout(() => {
        msg.classList.add('show');
        if (i === 0) {
          popUpCloseBtn.classList.add('show');
        }
      }, i * 1200);
    });
  }

  // Keep welcome messages behind the badge even after the visitor dismisses the field.
  function teaserReplacesPopUps() {
    if (widgetConfig.teaser_input !== true) return false;
    if (window.matchMedia('(max-width: 319px)').matches) return false;
    return true;
  }

  function hidePopUp() {
    popUpContainer.classList.add('hidden');
    popUpContainer.querySelectorAll('.saicf-pop-up-message')
                  .forEach(m => m.classList.remove('show'));
    popUpCloseBtn.classList.remove('show');
  }

  // ───────── Unread-agent-message handling ─────────
  // When the chat window is minimized/closed and a live agent sends a message,
  // we surface it both as an attention pop-up (reusing the pop-up container
  // styling) and as a red unread-count badge on the minimized icon.
  // Unread replies, team and AI together (one counter, so nothing is counted twice): answers that arrive while the chat
  // is closed. Kept per tab for the session (sessionStorage saicf-unread-{botId}), so a page change or reload keeps the
  // badge until the chat is opened; the conversation itself is kept by the widget anyway.
  const UNREAD_KEY = `saicf-unread-${botId}`;
  let unreadAgentCount = 0;
  try { unreadAgentCount = Math.max(0, parseInt(sessionStorage.getItem(UNREAD_KEY), 10) || 0); } catch (_e) { /* storage blocked */ }
  // Message field on + attention setting on: the welcome messages wait as unread ones (the badge counts them, normally
  // 1); opening the chat shows them as its first messages and clears the count (clearUnreadAgentMessages).
  let welcomeUnread = 0;

  function updateUnreadBadge() {
    try {
      if (unreadAgentCount > 0) sessionStorage.setItem(UNREAD_KEY, String(unreadAgentCount));
      else sessionStorage.removeItem(UNREAD_KEY);
    } catch (_e) { /* storage blocked */ }
    const total = unreadAgentCount + welcomeUnread;
    if (total > 0) {
      unreadText = total > 9 ? '9+' : String(total);
      const wasHidden = unreadBadge.classList.contains('hidden');
      if (wasHidden) unreadBadge.classList.remove('hidden');
      layoutUnreadBadge();
      if (wasHidden) {
        unreadBadge.classList.remove('pop');
        forceReflow(unreadBadge);
        unreadBadge.classList.add('pop');
      }
    } else {
      unreadBadge.classList.add('hidden');
    }
  }

  function showWelcomeBadge() {
    if (widgetOpenedOnce || popUpSeen) return;
    const n = welcomeMessages.filter((m) => String(m ?? '').trim()).length;
    if (!n) return; // no welcome message, nothing waits
    welcomeUnread = n;
    updateUnreadBadge();
  }

  function showAgentMessagePopUp(content) {
    // Cap the visible stack so it doesn't grow unbounded on long silences.
    const MAX_AGENT_POPUPS = 3;
    const existing = popUpContainer.querySelectorAll('.saicf-agent-pop-up');
    if (existing.length >= MAX_AGENT_POPUPS) {
      existing[0].remove();
    }

    // Collapse any non-agent welcome pop-up messages. They still occupy
    // layout space even when not `.show` (opacity:0, not display:none), which
    // pushed the close button visually far above the agent messages.
    popUpContainer
      .querySelectorAll('.saicf-pop-up-message:not(.saicf-agent-pop-up)')
      .forEach(n => { n.style.display = 'none'; });

    const msgEl = document.createElement('div');
    msgEl.className = 'saicf-pop-up-message saicf-agent-pop-up';
    // Truncate long agent messages in the pop-up preview so the widget
    // doesn't show a wall of text. The full message is already appended to
    // the chat body, so the visitor sees everything once they open the chat.
    const AGENT_POPUP_MAX_CHARS = 80;
    const preview = content.length > AGENT_POPUP_MAX_CHARS
      ? content.slice(0, AGENT_POPUP_MAX_CHARS).trimEnd() + '…'
      : content;
    // Use textContent to avoid injecting raw HTML from agent input.
    msgEl.textContent = preview;
    msgEl.addEventListener('click', () => {
      // Delegate to the existing icon click handler, which loads history,
      // opens the chat, and clears the unread state.
      chatWidgetIcon.click();
    });
    popUpContainer.appendChild(msgEl);
    popUpContainer.classList.remove('hidden');
    popUpCloseBtn.classList.add('show');
    // Animate in on next frame.
    requestAnimationFrame(() => msgEl.classList.add('show'));
  }

  function clearUnreadAgentMessages() {
    unreadAgentCount = 0;
    welcomeUnread = 0;
    updateUnreadBadge();
    popUpContainer.querySelectorAll('.saicf-agent-pop-up').forEach(n => n.remove());
    // If nothing else is left in the pop-up container, collapse it.
    if (popUpContainer.querySelectorAll('.saicf-pop-up-message').length === 0) {
      popUpContainer.classList.add('hidden');
      popUpCloseBtn.classList.remove('show');
    }
  }

  if (popUpMessages) {
    setTimeout(showPopUpSequentially, popUpDelaySeconds * 1000);
  }
  // replies that arrived on an earlier page of this visit and were not read yet
  if (unreadAgentCount > 0) setTimeout(() => { if (!chatWindow.classList.contains('show')) updateUnreadBadge(); else clearUnreadAgentMessages(); }, 400);

  function forceReflow(element) {
    void element.offsetHeight;
  }

  function closeChat() {
    voiceCancel(); // never keep the microphone open behind a closed chat
    chatWindow.classList.remove('show');
    gameCenter.setWindowOpen(false);
    chatWidgetIcon.classList.remove('hidden');
    chatWidgetIcon.classList.remove('saicf-icon-open');
    chatOverlay.classList.add('hidden');
    if (window.matchMedia('(max-width: 768px)').matches) {
      document.body.classList.remove('no-scroll');
    }
    // Drop the keyboard-fit vars: if the chat is closed while the
    // keyboard is open, the closing resize event is ignored (no .show)
    // and a stale shrunken height would stick until the next reopen.
    clearViewportFit();
    setTimeout(() => chatWindow.classList.add('hidden'), 300);
  }

  function generateSessionId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
      // Fallback for very old browsers: 128 bits of randomness hex-encoded
      const buf = new Uint8Array(16);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      // Absolute last resort (should never hit in a modern browser)
      return 'sid-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    }
  }

  // "&page_url=…&page_title=…" for the AI answer, or '' (switch off). Read at send time, so a single-page site
  // (Wix, Webflow, Shopify themes with page transitions) always reports the page the visitor is on now.
  function pageContextParams() {
    if (!pageContextOn) return '';
    try {
      const url = (window.location.origin + window.location.pathname).slice(0, 500);
      if (!/^https?:\/\//i.test(url)) return '';
      let title = document.title || '';
      if (titleFlashText && title === titleFlashText) title = titleFlashOriginal || ''; // our unread blink
      title = title.replace(/\s+/g, ' ').trim().slice(0, 150);
      return `&page_url=${encodeURIComponent(url)}&page_title=${encodeURIComponent(title)}`;
    } catch {
      return '';
    }
  }

  async function sendMessage() {
    if (isBusy) return;

    const message = chatInput.value.trim();
    // files waiting above the field (chat_attachments): sent with the message, also without words
    if (filesOn && pendingFiles.some((f) => f.status === 'uploading')) return;
    const sendFiles = filesOn ? pendingFiles.filter((f) => f.status === 'ready' && f.id) : [];
    if (!message && !sendFiles.length) return;
    const fileParam = sendFiles.length
      ? `&attachments=${encodeURIComponent(sendFiles.map((f) => f.id).join(','))}` : '';

    // Start live session heartbeat on first user message. Heartbeat is the
    // sole trigger for portal-side "new visitor" notifications, so we start
    // it independently of agent online presence.
    if (!liveHeartbeatStarted) {
      liveHeartbeatStarted = true;
      startHeartbeat();
    } else if (!heartbeatInterval) {
      // A heartbeat that stopped on its own (e.g. pagehide followed by no unload) resumes.
      startHeartbeat();
    }

    // Set up scroll positioning flags
    pendingUserScroll = true;
    isStreamingState = true;
    userScrolledAway = false;

    const userRow = appendMessage(message, 'user', { skipScroll: true, skipSave: sendFiles.length > 0 });
    if (sendFiles.length) {
      attachSentFiles(userRow, sendFiles);
      clearPendingFiles();
      saveChatHistory();
    }
    chatInput.value = '';
    resizeTextarea(chatInput);
    // Stop visitor typing indicator when message is sent
    if (visitorIsTyping) {
      visitorIsTyping = false;
      if (visitorTypingTimer) { clearTimeout(visitorTypingTimer); visitorTypingTimer = null; }
      wsSend({ type: 'typing_stop', session_id: sessionId });
    }

    // During agent_requested or agent_joined: forward to backend so the
    // visitor message is persisted to chat_history and pushed to the portal
    // via the live WS channel. The backend (generate_response) detects the
    // live session state, saves the user_input, publishes a
    // `live_visitor_message` event, and skips AI generation. Without this
    // call the message would only live in widget localStorage and the agent
    // would never see it after joining.
    if (liveSessionStatus === 'agent_requested' || liveSessionStatus === 'agent_joined') {
      const url =
        `https://portal.ultimo-bots.com/api/chatbot_response?` +
        `user_input=${encodeURIComponent(message)}` +
        `&session_id=${sessionId}&bot_id=${botId}&language=english${fileParam}`;
      fetch(url).catch(() => {}); // fire-and-forget
      saveChatHistory();
      scrollToBottom();
      isStreamingState = false;
      pendingUserScroll = false;
      return;
    }

    // Safety net: if we reach the AI path, no live agent is connected. Make
    // sure the "<agent> is connected" bar isn't lingering from a stale state
    // (e.g. missed `live_agent_left` during a WS disconnect).
    hideAgentBar();

    setBusy(true);
    // Activity timeline replaces the loading dots on the AI path: avatar +
    // "Analyzing your question…" from the very first frame after send.
    // Bots configured with loading_indicator='dots' keep the legacy three
    // bouncing dots instead; the backend's `status` SSE events are then
    // dropped by statusUpsertStep (no timeline mounted).
    if (useLegacyLoadingDots) {
      setLoading(true);
    } else {
      statusTimelineShow();
    }

    // Trigger positioning after DOM is updated
    doPositioning();

    let currentBotMessage = '';
    let currentBotProducts = null;
    // Smooth character-reveal of the answer (ported from the portal chat
    // modal): the fade-out buffers ~0.5s of text and SSE arrives in bursts —
    // the reveal loop types the buffer a few characters per tick instead,
    // so the answer always starts at its first word and streams smoothly.
    let displayedLen = 0;
    let answerDone = false;
    let revealTimer = null;
    let revealActive = false;
    resetStreamingBotMessage();

    const stopReveal = () => {
      if (revealTimer) { clearInterval(revealTimer); revealTimer = null; }
      revealActive = false;
    };

    const url =
      `https://portal.ultimo-bots.com/api/chatbot_response?` +
      `user_input=${encodeURIComponent(message)}` +
      `&session_id=${sessionId}&bot_id=${botId}&language=english${fileParam}${pageContextParams()}`;

    const finish = () => {
      setLoading(false);
      setBusy(false);
      stopReveal();
      statusTimelineRemove();
      isStreamingState = false;
      saveChatHistory();
      resetStreamingBotMessage();
      recalcSpacer();
      updateScrollDownVisibility();
      // Hand the cursor straight back to the visitor: the input was disabled
      // while the assistant answered, so it lost focus. preventScroll keeps
      // the browser from scrolling the input into view (which would move the
      // message list). Desktop only — on mobile this would pop the on-screen
      // keyboard open unasked and cover half the conversation.
      if (!isMobile && !chatInput.disabled) {
        try { chatInput.focus({ preventScroll: true }); } catch { chatInput.focus(); }
      }
    };

    // Error messages for different error types
    const ERROR_MESSAGES = {
      rate_limit: 'Too many requests. Please wait a moment before trying again.',
      timeout: 'Sorry, the server took too long to respond. Please try again.',
      internal_error: 'Something went wrong. Please try again later.',
      validation_error: 'There was a problem with your request. Please try again.',
      bot_not_found: 'This chatbot is currently unavailable.',
      default: 'An unexpected error occurred. Please try again.'
    };

    return new Promise((resolve) => {
      const es = new EventSource(url);
      let firstChunk = true;
      let hasError = false;
      let finalized = false;

      const finalizeReply = () => {
        if (finalized) return;
        finalized = true;
        stopReveal();
        if (currentBotMessage) {
          updateStreamingBotMessage(currentBotMessage);
        } else if (streamingBotRow && currentBotProducts) {
          // Products-only reply: drop the empty text bubble, keep the gallery.
          const emptyBubble = streamingBotRow.querySelector('.widget-bot-message');
          if (emptyBubble && !emptyBubble.textContent.trim()) emptyBubble.remove();
        } else {
          // No bot content — remove streaming placeholder without creating an empty bubble
          resetStreamingBotMessage();
        }
        // An AI answer that arrives while the chat is closed counts as unread: the launcher badge goes up by one
        // (no preview card; cards are for messages from the team).
        if ((currentBotMessage || currentBotProducts) && !chatWindow.classList.contains('show')) {
          unreadAgentCount += 1;
          updateUnreadBadge();
        }
        finish();
        resolve();
      };

      const startReveal = () => {
        if (revealTimer) clearInterval(revealTimer);
        revealActive = true;
        revealTimer = setInterval(() => {
          if (displayedLen < currentBotMessage.length) {
            const backlog = currentBotMessage.length - displayedLen;
            displayedLen = Math.min(
              currentBotMessage.length,
              displayedLen + Math.max(1, Math.ceil(backlog / 25))
            );
            updateStreamingBotMessage(currentBotMessage.slice(0, displayedLen));
          } else if (answerDone) {
            finalizeReply();
          }
        }, 30);
      };

      es.onmessage = ({ data: chunk }) => {
        if (chunk === 'end of response') return;
        if (firstChunk) {
          // If smooth scroll is still animating, snap to final position
          // BEFORE any DOM mutations. A shrinking/growing scrollHeight
          // mid-animation causes the browser to clamp scrollTop
          // synchronously — disrupting the animation and shifting the
          // user message down. By snapping first, we own the scrollTop
          // value and recalcSpacer can re-anchor correctly. (This also
          // retires the smooth-scroll-in-flight flag, so the scroll-down
          // arrow logic runs live during the whole answer.)
          if (programmaticScroll && !userScrolledAway) {
            programmaticScroll = false;
            smoothScrollTarget = null;
            const allUserMsgs = chatBody.querySelectorAll('.saicf-message-row.user');
            const lastUserMsg = allUserMsgs[allUserMsgs.length - 1];
            if (lastUserMsg) {
              ignoreScrollEvents = true;
              chatBody.scrollTop = lastUserMsg.offsetTop - TOP_MARGIN;
              requestAnimationFrame(() => { ignoreScrollEvents = false; });
            }
          } else if (programmaticScroll) {
            // User scrolled away — just cancel the smooth scroll,
            // don't snap them back to the user message.
            programmaticScroll = false;
            smoothScrollTarget = null;
          }
          firstChunk = false;
          // Legacy dots: drop them right here (as before the timeline);
          // statusTimelineCollapse below then runs its callback synchronously
          // because no timeline is mounted, and the answer starts typing.
          if (useLegacyLoadingDots) setLoading(false);
          // The answer is starting: fade the timeline out (text keeps
          // buffering meanwhile), then swap in the answer typing from its
          // first characters. One element owns the stage at a time — the
          // no-flicker contract from the portal chat modal.
          statusTimelineCollapse(() => {
            displayedLen = Math.min(2, currentBotMessage.length);
            updateStreamingBotMessage(currentBotMessage.slice(0, displayedLen));
            if (currentBotProducts) attachProductsToStreamingRow(currentBotProducts);
            startReveal();
          });
        }
        currentBotMessage += chunk.replace(/<newline>/g, '\n');
        // While the timeline fades and while the reveal loop is typing, the
        // buffer is the single source of truth — no direct rendering here.
      };

      // Agent activity timeline: server-localized steps for what the agent is
      // doing right now ({key, label, phase, detail?, transient?}) — rendered
      // only while we are still waiting for the answer.
      es.addEventListener('status', ({ data }) => {
        if (!firstChunk) return;
        try {
          const step = JSON.parse(data)?.status;
          statusUpsertStep(step);
        } catch (err) {
          console.warn('Could not parse status event:', err);
        }
      });

      // Structured product cards ride a dedicated SSE event so the text stream
      // stays pure markdown. They normally arrive after the answer text; attach
      // them to the current bot reply so the gallery renders under the text.
      es.addEventListener('products', ({ data }) => {
        try {
          const parsed = JSON.parse(data);
          if (Array.isArray(parsed.products) && parsed.products.length > 0) {
            currentBotProducts = parsed.products;
            // During the fade-out the timeline still owns the stage — the
            // collapse callback attaches the gallery right after the swap.
            if (!statusCollapsing) attachProductsToStreamingRow(currentBotProducts);
          }
        } catch (err) {
          console.warn('Could not parse products event:', err);
        }
      });

      es.addEventListener('end', () => {
        es.close();
        if (hasError) return; // the error path already finalized
        answerDone = true;
        // A running fade-out/reveal finishes typing the buffer first
        // (finalizeReply fires from the reveal tick once caught up);
        // finalize immediately only when nothing is animating.
        if (!statusCollapsing && !revealActive) {
          finalizeReply();
        }
      });

      es.addEventListener('error', (e) => {
        hasError = true;
        es.close();
        stopReveal();
        statusTimelineRemove();
        // Show whatever partial answer was buffered before the error, then
        // the error bubble under it.
        if (currentBotMessage) updateStreamingBotMessage(currentBotMessage);
        resetStreamingBotMessage();

        // Parse the error data (now sent as JSON)
        let errorType = 'default';
        let errorMessage = ERROR_MESSAGES.default;

        try {
          if (e?.data) {
            // Handle legacy format (plain string)
            if (e.data === 'Timeout while generating response') {
              errorType = 'timeout';
            } else if (e.data === 'Internal server error') {
              errorType = 'internal_error';
            } else {
              // Try to parse as JSON (new format)
              const errorData = JSON.parse(e.data);
              errorType = errorData.type || 'default';
            }
            errorMessage = ERROR_MESSAGES[errorType] || ERROR_MESSAGES.default;
          }
        } catch (parseError) {
          // If JSON parsing fails, use default error message
          console.warn('Could not parse error data:', e?.data);
        }

        appendMessage(errorMessage, 'bot');
        finish();
        resolve();
      });

      // Handle EventSource connection errors (network issues, etc.)
      es.onerror = (e) => {
        // Only handle if not already handled by 'error' event listener
        if (hasError) return;

        // EventSource will auto-reconnect by default - we don't want that for errors
        if (es.readyState === EventSource.CLOSED) {
          hasError = true;
          resetStreamingBotMessage();
          appendMessage(ERROR_MESSAGES.default, 'bot');
          finish();
          resolve();
        } else if (es.readyState === EventSource.CONNECTING) {
          // Connection lost, close and show error
          hasError = true;
          es.close();
          resetStreamingBotMessage();
          appendMessage('Connection lost. Please try again.', 'bot');
          finish();
          resolve();
        }
      };
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // In-chat product gallery (vanilla port of the portal's ProductCarousel.js).
  // Reads the card shape produced by the backend
  // (src/controller/products.py _product_card_from_product): title, price,
  // currency, image_url, url, availability, attributes — and never assumes any
  // specific attribute keys, so it works for any kind of product.
  // ─────────────────────────────────────────────────────────────────────────

  const PC_ICON_CHEVRON_LEFT =
    '<svg viewBox="0 0 320 512" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M9.4 233.4c-12.5 12.5-12.5 32.8 0 45.3l192 192c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L77.3 256 246.6 86.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0l-192 192z"/></svg>';
  const PC_ICON_CHEVRON_RIGHT =
    '<svg viewBox="0 0 320 512" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M310.6 233.4c12.5 12.5 12.5 32.8 0 45.3l-192 192c-12.5 12.5-32.8 12.5-45.3 0s-12.5-32.8 0-45.3L242.7 256 73.4 86.6c-12.5-12.5-12.5-32.8 0-45.3s32.8-12.5 45.3 0l192 192z"/></svg>';
  const PC_ICON_BOX =
    '<svg viewBox="0 0 448 512" width="30" height="30" aria-hidden="true"><path fill="currentColor" d="M50.7 58.5 0 160l208 0 0-128L93.7 32C75.5 32 58.9 42.3 50.7 58.5zM240 32l0 128 208 0L397.3 58.5C389.1 42.3 372.5 32 354.3 32L240 32zM448 192L0 192 0 416c0 35.3 28.7 64 64 64l320 0c35.3 0 64-28.7 64-64l0-224z"/></svg>';
  const PC_ICON_EXTLINK =
    '<svg viewBox="0 0 512 512" width="9" height="9" aria-hidden="true"><path fill="currentColor" d="M352 0c-12.9 0-24.6 7.8-29.6 19.8s-2.2 25.7 6.9 34.9L370.7 96 201.4 265.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L416 141.3l41.4 41.4c9.2 9.2 22.9 11.9 34.9 6.9s19.8-16.6 19.8-29.6l0-128c0-17.7-14.3-32-32-32L352 0zM80 32C35.8 32 0 67.8 0 112L0 432c0 44.2 35.8 80 80 80l320 0c44.2 0 80-35.8 80-80l0-112c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 112c0 8.8-7.2 16-16 16L80 448c-8.8 0-16-7.2-16-16l0-320c0-8.8 7.2-16 16-16l112 0c17.7 0 32-14.3 32-32s-14.3-32-32-32L80 32z"/></svg>';

  function pcFormatPrice(price, currency) {
    if (price === null || price === undefined || price === '') return null;
    const num = typeof price === 'number' ? price : parseFloat(price);
    if (Number.isNaN(num)) return null;
    const hasCents = Math.abs(num % 1) > 0.001;
    const formatted = num.toLocaleString(undefined, {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    });
    return currency ? `${formatted} ${currency}` : formatted;
  }

  // "storage_gb" -> "storage", "frame_size_cm" -> "frame size".
  function pcPrettifyKey(k) {
    return String(k)
      .replace(/_(gb|tb|mb|mah|kg|g|cm|mm|inch|in|km|l|ml|ohm|bar|w|hz|mp|px)$/i, '')
      .replace(/_/g, ' ')
      .trim();
  }

  // A short, generic spec line: the first few attributes that aren't the brand
  // (shown separately) or redundant with the title.
  function pcBuildSpecs(attributes) {
    if (!attributes || typeof attributes !== 'object') return [];
    const skip = new Set(['brand', 'title', 'name', 'product_name']);
    return Object.entries(attributes)
      .filter(([k, v]) => !skip.has(String(k).toLowerCase()) && v !== null && v !== '' && v !== undefined)
      .slice(0, 3)
      .map(([k, v]) => `${pcPrettifyKey(k)} ${v}`.trim());
  }

  const PC_AVAILABILITY = {
    in_stock: 'In stock',
    out_of_stock: 'Out of stock',
    partially_out_of_stock: 'Limited availability',
    backorder: 'On backorder',
    on_backorder: 'On backorder',
  };

  // Map a raw availability enum to a friendly badge label; humanize anything
  // unrecognized so the badge never shows a raw machine enum.
  function pcFormatAvailability(value) {
    if (value === null || value === undefined || value === '') return null;
    const norm = String(value).trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (PC_AVAILABILITY[norm]) return PC_AVAILABILITY[norm];
    return String(value)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .trim();
  }

  /**********************************************************
   * Variant picker + storefront add-to-cart ("Select options",
   * the Chatbase pattern). Only cards that carry a `variants`
   * array get the button — the backend attaches it exclusively
   * for Shopify-mirrored catalogs, so on every other platform
   * the gallery renders exactly as before. The widget runs
   * inline on the host page (Shadow DOM, no iframe), so on a
   * Shopify storefront POST /cart/add.js is same-origin and
   * fills the shopper's REAL cart. Deliberately widget-only:
   * the hosted chat page has no storefront cart (see
   * ultimo-bots-frontend — no counterpart there by design).
   **********************************************************/

  const PC_ICON_CLOSE =
    '<svg viewBox="0 0 384 512" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M342.6 150.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L192 210.7 86.6 105.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3L146.7 256 41.4 361.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L192 301.3 297.4 406.6c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L237.3 256 342.6 150.6z"/></svg>';
  // Ring spinner for the add-to-cart busy state: an SVG arc with round caps
  // (self-contained, currentColor, rotated by .ub-pc-btn-spin).
  const PC_ICON_SPINNER =
    '<svg class="ub-pc-btn-spin" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="3" ' +
    'stroke-linecap="round" stroke-dasharray="46 62.8"/></svg>';

  // Plus glyph on the sheet CTA ("+ Add to cart", the reference pattern).
  const PC_ICON_PLUS =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" ' +
    'stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

  // A variant id is only ever used if it is purely numeric — it gets embedded
  // into /cart/add.js payloads and cart permalink URLs.
  function pcValidVariants(product) {
    if (!Array.isArray(product && product.variants)) return [];
    return product.variants.filter(
      (v) => v && typeof v === 'object' && /^\d+$/.test(String(v.id || ''))
    );
  }

  // Ordered option names across all variants (first-seen order), and the
  // deduped value list per name. Variants without options (Shopify's single
  // "Default Title") yield no selectable fields.
  function pcOptionModel(variants) {
    const names = [];
    const values = {};
    variants.forEach((v) => {
      Object.entries(v.options || {}).forEach(([name, value]) => {
        if (value === null || value === undefined || value === '') return;
        if (!values[name]) {
          names.push(name);
          values[name] = [];
        }
        const s = String(value);
        if (!values[name].includes(s)) values[name].push(s);
      });
    });
    return { names, values };
  }

  // The variant matching a full selection {optionName: value}, exact on every
  // selected name (case-insensitive on the value), or null.
  function pcResolveVariant(variants, selection) {
    const want = Object.entries(selection).map(([k, v]) => [k, String(v).toLowerCase()]);
    return (
      variants.find((v) => {
        const opts = v.options || {};
        return want.every(([k, val]) => String(opts[k] || '').toLowerCase() === val);
      }) || null
    );
  }

  /* Theme cart-UI sync. The drawer + header badge are THEME-rendered HTML that
   * only the theme's own add flow repaints — a widget-side /cart/add.js fills
   * the real cart but leaves that UI stale until the next navigation. Two tiers:
   *   1. Native (Dawn-family themes): a <cart-drawer> custom element exposes
   *      getSectionsToRender() / renderContents(). Request exactly those section
   *      ids in the add call (Shopify returns the freshly rendered HTML inline)
   *      and hand the response to the theme — it repaints badge + drawer and
   *      opens the drawer, identical to its own add-to-cart UX.
   *   2. Generic fallback: read /cart.js item_count and update the common badge
   *      elements. Best-effort BY DESIGN: an unknown theme simply keeps the old
   *      behaviour (server cart correct, UI catches up on navigation) — never
   *      worse than before. */
  function pcThemeCartDrawer() {
    const el = document.querySelector('cart-drawer');
    return el &&
      typeof el.getSectionsToRender === 'function' &&
      typeof el.renderContents === 'function'
      ? el
      : null;
  }

  function pcThemeCartSections(drawer) {
    if (!drawer) return null;
    try {
      const ids = drawer.getSectionsToRender().map((s) => s && s.id).filter(Boolean);
      return ids.length ? ids : null;
    } catch {
      return null;
    }
  }

  function pcUpdateCartBadges() {
    fetch('/cart.js', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((cart) => {
        if (!cart || typeof cart.item_count !== 'number') return;
        const count = String(cart.item_count);
        [
          '[data-cart-count]',
          '.cart-count-bubble span[aria-hidden="true"]',
          '.cart-count',
          '#CartCount',
        ].forEach((sel) => {
          document.querySelectorAll(sel).forEach((el) => {
            try {
              if (el.hasAttribute('data-cart-count')) el.setAttribute('data-cart-count', count);
              el.textContent = count;
            } catch { /* one odd element must not stop the rest */ }
          });
        });
      })
      .catch(() => {});
  }

  /* Horizon-family themes (Shopify's post-2025 defaults) have no <cart-drawer>
   * element — their components listen on document for the STANDARD storefront
   * event 'shopify:cart:lines-update' (see Shopify/horizon + the public
   * cdn.shopify.com/storefront/standard-events.js): the header badge reads
   * `(await event.promise).cart?.totalQuantity ?? detail?.itemCount`, the cart
   * items component re-fetches its own section HTML when the event carries no
   * `detail.sections`, and the drawer auto-opens on action==='add'. Dispatching
   * a hand-rolled compatible event therefore gives the theme's native post-add
   * UX. Harmless no-op on themes that don't listen. */
  function pcDispatchStandardCartEvent(variantId) {
    try {
      const ev = new Event('shopify:cart:lines-update', { bubbles: true, cancelable: true });
      ev.action = 'add';
      ev.context = 'ultimo-bots-widget';
      ev.lines = [
        { merchandiseId: `gid://shopify/ProductVariant/${String(variantId)}`, quantity: 1 },
      ];
      ev.promise = fetch('/cart.js', { headers: { Accept: 'application/json' } })
        .then((r) => {
          if (!r.ok) throw new Error('cart read failed');
          return r.json();
        })
        .then((cart) => ({ cart: null, detail: { itemCount: cart.item_count } }))
        .catch(() => {
          // Reject as AbortError: Horizon's listeners treat that as "ignore
          // quietly" — anything else would flash the badge to 0 / console-warn.
          const err = new Error('cart read failed');
          err.name = 'AbortError';
          throw err;
        });
      document.dispatchEvent(ev);
    } catch { /* an exotic Event implementation must never break the add flow */ }
  }

  function pcSyncThemeCart(drawer, addData, variantId) {
    try {
      if (drawer && addData && addData.sections) {
        drawer.renderContents(addData);
        return;
      }
    } catch { /* unexpected theme markup — fall through to the generic tiers */ }
    pcDispatchStandardCartEvent(variantId);
    pcUpdateCartBadges();
  }

  /* Add one variant to the storefront cart. Resolves to:
   *   { ok: true }                     — in the cart (same-origin AJAX Cart API)
   *   { ok: false, message }          — a Shopify storefront answered with an
   *                                     error (e.g. just sold out): show it,
   *                                     do NOT open another surface
   *   { ok: false, fallback: true }   — no Shopify cart here (widget embedded
   *                                     on a non-Shopify page): the caller
   *                                     opens the checkout permalink instead */
  async function pcAddToCart(variantId) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    const drawer = pcThemeCartDrawer();
    const sections = pcThemeCartSections(drawer);
    const payload = { items: [{ id: Number(variantId), quantity: 1 }] };
    if (sections) {
      payload.sections = sections;
      payload.sections_url = window.location.pathname;
    }
    try {
      const resp = await fetch('/cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined,
      });
      if (resp.ok) {
        let data = null;
        try { data = await resp.json(); } catch { /* sync falls back to badges */ }
        pcSyncThemeCart(drawer, data, variantId);
        return { ok: true };
      }
      let data = null;
      try { data = await resp.json(); } catch { /* non-JSON -> not a cart API */ }
      if (data && (data.description || data.message)) {
        // A real Shopify cart rejected the add (sold out, limits, ...).
        return { ok: false, message: String(data.description || data.message).slice(0, 200) };
      }
      return { ok: false, fallback: true };   // 404/HTML: no storefront cart here
    } catch (err) {
      if (err && err.name === 'AbortError') {
        // The request may still land server-side — never auto-open a checkout
        // permalink here (it REPLACES the cart and could race the slow add).
        return { ok: false, message: 'The cart is not responding right now. Please try again.' };
      }
      return { ok: false, fallback: true };   // network error: no storefront cart here
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // The buy-anywhere fallback: Shopify's cart permalink on the store's own
  // domain (taken from the product URL). Opens the checkout in a new tab.
  function pcCheckoutPermalink(product, variantId) {
    try {
      const origin = new URL(product.url || product.product_url).origin;
      return `${origin}/cart/${variantId}:1`;
    } catch {
      return null;
    }
  }

  function pcCloseVariantSheet() {
    const open = chatWindow.querySelector('.ub-pc-sheet-overlay');
    if (open) open.remove();
  }

  // The bottom sheet: one select per option, live price/availability, add to
  // cart. Appended INSIDE the chat window (Shadow-DOM convention: never
  // document.body). All data lands in the DOM via textContent — card fields
  // come from the backend but are treated as untrusted anyway.
  function pcOpenVariantSheet(product) {
    const variants = pcValidVariants(product);
    if (variants.length === 0) return;
    pcCloseVariantSheet();

    const overlay = document.createElement('div');
    overlay.className = 'ub-pc-sheet-overlay';

    const sheet = document.createElement('div');
    sheet.className = 'ub-pc-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');

    const head = document.createElement('div');
    head.className = 'ub-pc-sheet-head';
    const title = document.createElement('div');
    title.className = 'ub-pc-sheet-title';
    title.textContent = product.title || 'Select options';
    head.appendChild(title);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ub-pc-sheet-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = PC_ICON_CLOSE;
    head.appendChild(closeBtn);
    sheet.appendChild(head);

    const model = pcOptionModel(variants);
    const selection = {};
    const selects = [];
    model.names.forEach((name) => {
      const field = document.createElement('div');
      field.className = 'ub-pc-sheet-field';
      const label = document.createElement('label');
      label.className = 'ub-pc-sheet-label';
      label.textContent = name;
      field.appendChild(label);
      const select = document.createElement('select');
      select.className = 'ub-pc-sheet-select';
      select.setAttribute('aria-label', name);
      model.values[name].forEach((value) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = value;
        select.appendChild(opt);
      });
      selection[name] = model.values[name][0];
      select.addEventListener('change', () => {
        selection[name] = select.value;
        refresh();
      });
      field.appendChild(select);
      selects.push(select);
      sheet.appendChild(field);
    });

    // Footer panel (reference layout): total row + status + CTA share one soft
    // grey container, so price and button read as a single aligned unit.
    const panel = document.createElement('div');
    panel.className = 'ub-pc-sheet-panel';
    sheet.appendChild(panel);

    const row = document.createElement('div');
    row.className = 'ub-pc-sheet-row';
    const totalLabel = document.createElement('span');
    totalLabel.className = 'ub-pc-sheet-total-label';
    totalLabel.textContent = 'Total amount';
    const priceEl = document.createElement('span');
    priceEl.className = 'ub-pc-sheet-price';
    row.appendChild(totalLabel);
    row.appendChild(priceEl);
    panel.appendChild(row);

    const status = document.createElement('div');
    status.className = 'ub-pc-sheet-status';
    panel.appendChild(status);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'ub-pc-sheet-add';
    panel.appendChild(addBtn);

    const setAddLabel = (text, { spinner = false, cart = true } = {}) => {
      addBtn.textContent = '';
      if (spinner) {
        const spin = document.createElement('span');
        spin.innerHTML = PC_ICON_SPINNER;
        spin.setAttribute('aria-hidden', 'true');
        addBtn.appendChild(spin);
      } else if (cart) {
        const ic = document.createElement('span');
        ic.innerHTML = PC_ICON_PLUS;
        ic.setAttribute('aria-hidden', 'true');
        addBtn.appendChild(ic);
      }
      addBtn.appendChild(document.createTextNode(text));
    };

    let resolved = null;
    // Function declaration (hoisted) — the option <select> change handlers above
    // close over it before this line runs; they only fire on user interaction, so
    // the binding is always defined by then, but hoisting removes any doubt.
    function refresh() {
      resolved = pcResolveVariant(variants, selection);
      const price = resolved && resolved.price !== undefined && resolved.price !== null
        ? resolved.price
        : product.price;
      priceEl.textContent = pcFormatPrice(price, product.currency) || '';
      status.classList.remove('ub-pc-sheet-status-ok');
      if (!resolved) {
        status.textContent = 'This combination is not available.';
        setAddLabel('Add to cart');
        addBtn.disabled = true;
      } else if (resolved.available === false) {
        status.textContent = 'Out of stock in this option.';
        setAddLabel('Out of stock', { cart: false });
        addBtn.disabled = true;
      } else {
        status.textContent = '';
        setAddLabel('Add to cart');
        addBtn.disabled = false;
      }
    }
    refresh();

    let busy = false;
    addBtn.addEventListener('click', async () => {
      if (busy || !resolved || resolved.available === false) return;
      busy = true;
      addBtn.disabled = true;
      selects.forEach((s) => { s.disabled = true; });
      setAddLabel('Adding to cart', { spinner: true });
      const result = await pcAddToCart(resolved.id);
      busy = false;
      selects.forEach((s) => { s.disabled = false; });
      if (result.ok) {
        // Back to the normal, clickable state — the shopper may add more; the
        // status line + theme drawer/badge carry the success feedback.
        setAddLabel('Add to cart');
        addBtn.disabled = false;
        status.classList.add('ub-pc-sheet-status-ok');
        status.textContent = 'It is waiting in your cart.';
        if (!sheet.querySelector('.ub-pc-sheet-cart-link')) {
          const cartLink = document.createElement('a');
          cartLink.className = 'ub-pc-sheet-cart-link';
          cartLink.href = `${window.location.origin}/cart`;
          cartLink.textContent = 'View cart';
          panel.appendChild(cartLink);
        }
        return;
      }
      if (result.fallback) {
        const permalink = pcCheckoutPermalink(product, resolved.id);
        if (permalink) {
          window.open(permalink, '_blank', 'noopener,noreferrer');
          status.classList.add('ub-pc-sheet-status-ok');
          status.textContent = 'Checkout opened in a new tab.';
          setAddLabel('Open checkout again');
          addBtn.disabled = false;
          return;
        }
        status.textContent = 'Could not add this to the cart. Please open the product page.';
        setAddLabel('Add to cart');
        addBtn.disabled = false;
        return;
      }
      status.textContent = result.message || 'Could not add this to the cart. Please try again.';
      setAddLabel('Add to cart');
      addBtn.disabled = false;
    });

    function close() {
      overlay.remove();
      chatWindow.removeEventListener('keydown', onKeydown, true);
    }
    function onKeydown(e) {
      if (e.key === 'Escape') close();
    }
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
    chatWindow.addEventListener('keydown', onKeydown, true);

    overlay.appendChild(sheet);
    chatWindow.appendChild(overlay);
    if (selects.length > 0) selects[0].focus();
    else addBtn.focus();
    // Lets a caller surface a message in the freshly-opened sheet (the
    // direct-add path forwarding a storefront rejection).
    return { showMessage: (text) => { status.textContent = text; } };
  }

  // Single-variant products skip the sheet: one click adds straight to the
  // cart, with the same fallback rules. Busy = a ring spinner in the button;
  // afterwards the button returns to its normal clickable state (repeat adds
  // are allowed — the theme's drawer/badge carry the success feedback).
  async function pcDirectAdd(product, variant, btn) {
    if (btn.dataset.busy === '1') return;
    btn.dataset.busy = '1';
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add('ub-pc-buy-busy');
    btn.setAttribute('aria-busy', 'true');
    btn.innerHTML = PC_ICON_SPINNER;
    const result = await pcAddToCart(variant.id);
    delete btn.dataset.busy;
    btn.classList.remove('ub-pc-buy-busy');
    btn.removeAttribute('aria-busy');
    btn.innerHTML = original;
    btn.disabled = false;
    if (result.ok) return;
    if (result.fallback) {
      const permalink = pcCheckoutPermalink(product, variant.id);
      if (permalink) window.open(permalink, '_blank', 'noopener,noreferrer');
      return;
    }
    // A real storefront said no (e.g. sold out) — surface it where the shopper
    // can read it: the sheet has room for the message.
    const sheetApi = pcOpenVariantSheet(product);
    if (sheetApi && result.message) sheetApi.showMessage(result.message);
  }

  function pcBuildCard(product) {
    const href = product.url || product.product_url || null;
    const card = document.createElement(href ? 'a' : 'div');
    card.className = `ub-pc-card${href ? ' ub-pc-card-link' : ''}`;
    if (href) {
      card.href = href;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';
    }

    const imgWrap = document.createElement('div');
    imgWrap.className = 'ub-pc-img';
    if (product.image_url) {
      const img = document.createElement('img');
      img.src = product.image_url;
      img.alt = product.title || '';
      img.loading = 'lazy';
      img.addEventListener('error', () => {
        if (img.parentNode === imgWrap) {
          const fb = document.createElement('div');
          fb.className = 'ub-pc-img-fallback';
          fb.innerHTML = PC_ICON_BOX;
          imgWrap.replaceChild(fb, img);
        }
      });
      imgWrap.appendChild(img);
    } else {
      const fb = document.createElement('div');
      fb.className = 'ub-pc-img-fallback';
      fb.innerHTML = PC_ICON_BOX;
      imgWrap.appendChild(fb);
    }
    const availability = pcFormatAvailability(product.availability);
    if (availability) {
      const badge = document.createElement('span');
      badge.className = 'ub-pc-badge';
      badge.textContent = availability;
      imgWrap.appendChild(badge);
    }
    card.appendChild(imgWrap);

    const body = document.createElement('div');
    body.className = 'ub-pc-body';

    const brand = product.attributes && product.attributes.brand;
    if (brand) {
      const b = document.createElement('span');
      b.className = 'ub-pc-brand';
      b.textContent = brand;
      body.appendChild(b);
    }

    const title = document.createElement('span');
    title.className = 'ub-pc-title';
    title.textContent = product.title || 'Product';
    body.appendChild(title);

    const specs = pcBuildSpecs(product.attributes);
    if (specs.length > 0) {
      const s = document.createElement('span');
      s.className = 'ub-pc-specs';
      s.textContent = specs.join(' · ');
      body.appendChild(s);
    }

    const foot = document.createElement('div');
    foot.className = 'ub-pc-foot';
    const price = pcFormatPrice(product.price, product.currency);
    if (price) {
      const p = document.createElement('span');
      p.className = 'ub-pc-price';
      p.textContent = price;
      foot.appendChild(p);
    }
    if (href) {
      const cta = document.createElement('span');
      cta.className = 'ub-pc-cta';
      cta.appendChild(document.createTextNode('View'));
      const ic = document.createElement('span');
      ic.className = 'ub-pc-cta-ic';
      ic.innerHTML = PC_ICON_EXTLINK;
      cta.appendChild(ic);
      foot.appendChild(cta);
    }
    body.appendChild(foot);

    // Shopify-mirrored products carry variants -> the buy button (multiple
    // variants open the option sheet, a single variant adds directly). The
    // card stays a link to the product page; the button intercepts its click.
    const variants = pcValidVariants(product);
    if (variants.length > 0) {
      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'ub-pc-buy-btn';
      buyBtn.textContent = variants.length > 1 ? 'Select options' : 'Add to cart';
      buyBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (variants.length > 1) pcOpenVariantSheet(product);
        else pcDirectAdd(product, variants[0], buyBtn);
      });
      body.appendChild(buyBtn);
    }
    card.appendChild(body);

    return card;
  }

  function buildProductCarousel(products) {
    if (!Array.isArray(products) || products.length === 0) return null;

    const root = document.createElement('div');
    root.className = 'ub-pc';

    const leftBtn = document.createElement('button');
    leftBtn.type = 'button';
    leftBtn.className = 'ub-pc-arrow ub-pc-arrow-l ub-pc-arrow-off';
    leftBtn.setAttribute('aria-label', 'Scroll left');
    leftBtn.innerHTML = PC_ICON_CHEVRON_LEFT;

    const track = document.createElement('div');
    track.className = 'ub-pc-track';
    products.forEach((p) => track.appendChild(pcBuildCard(p)));

    const rightBtn = document.createElement('button');
    rightBtn.type = 'button';
    rightBtn.className = 'ub-pc-arrow ub-pc-arrow-r ub-pc-arrow-off';
    rightBtn.setAttribute('aria-label', 'Scroll right');
    rightBtn.innerHTML = PC_ICON_CHEVRON_RIGHT;

    const refresh = () => {
      const canLeft = track.scrollLeft > 4;
      const canRight = track.scrollLeft + track.clientWidth < track.scrollWidth - 4;
      leftBtn.classList.toggle('ub-pc-arrow-off', !canLeft);
      rightBtn.classList.toggle('ub-pc-arrow-off', !canRight);
    };
    const scroll = (dir) => {
      const amount = Math.max(track.clientWidth * 0.8, 220);
      track.scrollBy({ left: dir * amount, behavior: 'smooth' });
    };

    leftBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); scroll(-1); });
    rightBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); scroll(1); });
    track.addEventListener('scroll', refresh, { passive: true });
    // Re-evaluate once laid out and again as images settle (width can change).
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(refresh);
    setTimeout(refresh, 300);
    track.querySelectorAll('img').forEach((img) => img.addEventListener('load', refresh));

    root.appendChild(leftBtn);
    root.appendChild(track);
    root.appendChild(rightBtn);
    return root;
  }

  // Attach (or replace) the product gallery on a bot message row, beneath the
  // text bubble. Stores the raw cards on the row so saveChatHistory can persist
  // them and a reload can rebuild the gallery.
  function attachProductsToRow(row, products) {
    if (!row || !Array.isArray(products) || products.length === 0) return;
    const existing = row.querySelector('.ub-pc-inline');
    if (existing) existing.remove();
    const carousel = buildProductCarousel(products);
    if (!carousel) return;
    const inline = document.createElement('div');
    inline.className = 'ub-pc-inline';
    if (row.querySelector('.saicf-message-avatar')) {
      inline.classList.add('ub-pc-inline--indent');
    }
    inline.appendChild(carousel);
    try { row.dataset.products = JSON.stringify(products); } catch {}
    row.appendChild(inline);
  }

  function createMessageRow(text, sender, options = {}) {
    const row = document.createElement('div');
    row.className = `saicf-message-row ${sender}`;
    row.dataset.sender = sender;

    if (sender === 'agent' && agentAvatar) {
      const avatarEl = document.createElement('div');
      avatarEl.className = 'saicf-message-avatar';
      avatarEl.style.backgroundImage = `url("${agentAvatar}")`;
      row.appendChild(avatarEl);
    } else if (sender === 'bot' && avatar) {
      const avatarEl = document.createElement('div');
      avatarEl.className = 'saicf-message-avatar';
      avatarEl.style.backgroundImage = `url("${avatar}")`;
      row.appendChild(avatarEl);
    }

    const bubble = document.createElement('div');
    bubble.className = `saicf-widget-message widget-${sender}-message`;
    if (typeof marked !== 'undefined') {
      bubble.innerHTML = sanitizedMarkdown(text);
    } else {
      bubble.textContent = text;
    }
    row.appendChild(bubble);


    return row;
  }

  function appendMessage(text, sender, options = {}) {
    const row = createMessageRow(text, sender, options);
    chatBody.insertBefore(row, bottomSpacerEl);
    if (!options.skipScroll) {
      scrollToBottom();
    }
    if (!options.skipSave) {
      saveChatHistory();
    }
    return row;
  }

  function resetStreamingBotMessage() {
    streamingBotRow = null;
    streamingBotBubble = null;
  }

  function ensureStreamingBotBubble() {
    if (!streamingBotBubble || !streamingBotBubble.isConnected) {
      streamingBotRow = appendMessage('', 'bot', { skipScroll: true, skipSave: true });
      streamingBotBubble = streamingBotRow
        ? streamingBotRow.querySelector('.widget-bot-message')
        : null;
    }
    return streamingBotBubble;
  }

  function updateStreamingBotMessage(text) {
    const bubble = ensureStreamingBotBubble();
    if (!bubble) return;
    if (typeof marked !== 'undefined') {
      bubble.innerHTML = sanitizedMarkdown(text);
    } else {
      bubble.textContent = text;
    }
    // Shrink spacer as bot response grows + re-anchor scroll.
    // recalcSpacer is a no-op when scrollTop is already correct
    // (lastUserMsg.offsetTop is constant), so no jitter.
    if (spacerActive && !programmaticScroll && !userScrolledAway) {
      recalcSpacer();
    }
    updateScrollDownVisibility();
  }

  // Render the product gallery (from the `products` SSE event) beneath the
  // in-flight bot reply. Ensures a bot row exists even if the gallery arrives
  // before any text chunk.
  function attachProductsToStreamingRow(products) {
    ensureStreamingBotBubble();
    if (!streamingBotRow) return;
    attachProductsToRow(streamingBotRow, products);
    if (spacerActive && !programmaticScroll && !userScrolledAway) {
      recalcSpacer();
    }
    updateScrollDownVisibility();
  }

  function scrollToBottom() {
    chatBody.scrollTop = chatBody.scrollHeight;
  }

  // Aggressive scroll-to-bottom that survives layout shifts happening just
  // after a DOM change (e.g. the agent bar toggling visibility shrinks/grows
  // chatBody.clientHeight, image loads, spacer recalc). It re-pins the
  // scroll position across the next couple of frames and a short window so
  // the visitor definitely ends up at the bottom.
  function scrollToBottomHard() {
    chatBody.scrollTop = chatBody.scrollHeight;
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        chatBody.scrollTop = chatBody.scrollHeight;
        requestAnimationFrame(() => {
          chatBody.scrollTop = chatBody.scrollHeight;
        });
      });
    }
    setTimeout(() => { chatBody.scrollTop = chatBody.scrollHeight; }, 120);
    setTimeout(() => { chatBody.scrollTop = chatBody.scrollHeight; }, 360);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Agent activity timeline (SSE `status` events) — vanilla port of the
  // portal chat modal's Perplexity-style timeline. Protocol per event:
  // {key, label, phase: active|done, detail?, transient?}. All steps PERSIST
  // (only the LAST row pulses, earlier rows check off in place); a mid-list
  // transient filler is never re-activated; a new step replaces a trailing
  // transient. The composed search query (`detail`) types out live. On answer
  // start the bubble fades as one piece, folds while invisible, and the
  // buffered answer is typed from its first word (see sendMessage).
  // ─────────────────────────────────────────────────────────────────────────
  const STATUS_ANALYZING_LABELS = {
    en: 'Analyzing your question…', de: 'Analysiere deine Frage…',
    fr: 'Analyse de votre question…', es: 'Analizando tu pregunta…',
    it: 'Analizza la tua domanda…', pt: 'Analisando sua pergunta…',
    nl: 'Analyseert je vraag…', pl: 'Analizuje twoje pytanie…',
  };
  // Local placeholder shown the instant the visitor sends (the server's own
  // "analyzing" event upserts it ~0.5s later, localized by the model's
  // language signal). Browser language is the best first guess we have.
  function statusAnalyzingLabel() {
    const lang = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return STATUS_ANALYZING_LABELS[lang] || STATUS_ANALYZING_LABELS.en;
  }

  const STATUS_CHECK_SVG =
    '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">' +
    '<path d="M2 6.2 4.8 9 10 3.4" fill="none" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function statusTimelineShow() {
    statusTimelineRemove(); // fresh reply -> fresh timeline
    statusRowEl = document.createElement('div');
    statusRowEl.className = 'saicf-status-row';
    if (avatar) {
      // Same avatar markup as a bot message row — the answer that replaces
      // this block mounts an identical avatar in the identical position,
      // so the hand-off leaves the avatar visually untouched.
      const avatarEl = document.createElement('div');
      avatarEl.className = 'saicf-message-avatar';
      avatarEl.style.backgroundImage = `url("${avatar}")`;
      statusRowEl.appendChild(avatarEl);
    }
    statusListEl = document.createElement('div');
    statusListEl.className = 'saicf-status-timeline';
    statusRowEl.appendChild(statusListEl);
    chatBody.insertBefore(statusRowEl, bottomSpacerEl);
    statusUpsertStep({ key: 'analyzing', label: statusAnalyzingLabel(), phase: 'active', transient: true });
    if (!pendingUserScroll) scrollToBottom();
  }

  function statusBuildRow(step) {
    const row = document.createElement('div');
    row.className = 'saicf-status-step';
    if (step.transient) row.dataset.transient = '1';
    const icon = document.createElement('span');
    icon.className = 'saicf-status-icon';
    const label = document.createElement('span');
    label.className = 'saicf-status-label';
    label.textContent = step.label || '';
    const detail = document.createElement('span');
    detail.className = 'saicf-status-detail';
    row.appendChild(icon);
    row.appendChild(label);
    row.appendChild(detail);
    return row;
  }

  // Exactly ONE row pulses — the last; every earlier row carries the check.
  function statusRefreshStates() {
    const rows = Array.from(statusStepEls.values());
    rows.forEach((row, i) => {
      const active = i === rows.length - 1 && !statusCollapsing;
      row.classList.toggle('active', active);
      row.classList.toggle('done', !active);
      const icon = row.querySelector('.saicf-status-icon');
      if (!icon) return;
      if (active && !icon.querySelector('.saicf-status-pulse')) {
        icon.innerHTML = '<span class="saicf-status-pulse"></span>';
      } else if (!active && !icon.querySelector('svg')) {
        icon.innerHTML = STATUS_CHECK_SVG;
      }
    });
  }

  // Typewriter for the newest step's detail (the agent's composed search
  // query) — a few characters per tick, so the visitor watches their words
  // become a research query. One active typewriter at a time is plenty.
  function statusTypeDetail(row, detail) {
    const el = row.querySelector('.saicf-status-detail');
    if (!el || el.dataset.full === detail) return;
    el.dataset.full = detail;
    if (statusDetailTimer) { clearInterval(statusDetailTimer); statusDetailTimer = null; }
    let shown = 0;
    statusDetailTimer = setInterval(() => {
      shown += 2;
      el.textContent = '“' + detail.slice(0, shown) + '”';
      if (shown >= detail.length) { clearInterval(statusDetailTimer); statusDetailTimer = null; }
    }, 24);
  }

  function statusUpsertStep(step) {
    if (!statusListEl || statusCollapsing || !step || !step.key || !step.label) return;
    let row = statusStepEls.get(step.key);
    const rows = Array.from(statusStepEls.values());
    if (row) {
      // A transient filler that already sits mid-list stays history — the
      // timeline only ever moves forward.
      if (step.transient && row !== rows[rows.length - 1]) return;
      const label = row.querySelector('.saicf-status-label');
      if (label) label.textContent = step.label;
    } else {
      // EVERY step persists — including the "Analyzing…" / "Processing…"
      // fillers: the timeline only ever grows downward, and a finished step
      // keeps its place and gets the green check (statusRefreshStates).
      row = statusBuildRow(step);
      statusStepEls.set(step.key, row);
      statusListEl.appendChild(row);
    }
    statusRefreshStates();
    if (step.detail) statusTypeDetail(row, step.detail);
    // Each 26px increment is absorbed by the spacer in the same tick — the
    // no-jump contract. Deliberately ALSO while the send smooth-scroll is in
    // flight: recalcSpacer skips its scrollTop anchor in that state and only
    // resizes the spacer, keeping scrollHeight constant so the animation's
    // target stays valid and the scrollbar never moves.
    if (spacerActive) recalcSpacer();
    updateScrollDownVisibility();
  }

  // Fade the bubble out (one piece), fold it while invisible, then hand the
  // stage to the buffered answer. The bottom spacer is pre-grown by the
  // block's exact height so scrollHeight can never SHRINK mid-transition —
  // a shrinking scrollHeight clamps scrollTop frame by frame and the whole
  // chat trembles (same contract as the portal chat modal).
  function statusTimelineCollapse(onDone) {
    if (!statusRowEl || !statusListEl) { onDone(); return; }
    const blockH = statusRowEl.offsetHeight;
    const current = parseFloat(bottomSpacerEl.style.height || '0') || 0;
    bottomSpacerEl.style.height = (current + blockH) + 'px';
    spacerActive = true;
    statusCollapsing = true;
    statusRefreshStates();
    statusListEl.classList.add('collapsing');
    if (statusCollapseTimer) clearTimeout(statusCollapseTimer);
    // Timer must outlast the CSS fade+fold (ends ~440ms).
    statusCollapseTimer = setTimeout(() => {
      statusTimelineRemove();
      onDone();
    }, 460);
  }

  function statusTimelineRemove() {
    if (statusCollapseTimer) { clearTimeout(statusCollapseTimer); statusCollapseTimer = null; }
    if (statusDetailTimer) { clearInterval(statusDetailTimer); statusDetailTimer = null; }
    if (statusRowEl) statusRowEl.remove();
    statusRowEl = null;
    statusListEl = null;
    statusStepEls = new Map();
    statusCollapsing = false;
  }

  function setLoading(isLoading) {
    const existing = chatBody.querySelector('.saicf-loading-row');
    if (isLoading) {
      if (existing) return;
      const row = document.createElement('div');
      row.className = 'saicf-loading-row';
      row.innerHTML = '<div class="saicf-loading-dots"><div></div><div></div><div></div></div>';
      chatBody.insertBefore(row, bottomSpacerEl);
      // Only auto-scroll if doPositioning won't handle it
      if (!pendingUserScroll) scrollToBottom();
    } else if (existing) {
      existing.remove();
      if (spacerActive) recalcSpacer();
    }
  }

  function saveChatHistory() {
    // Walk chatBody in document order so message rows AND system notices
    // (e.g. "<agent> has joined the chat.") are saved in the same sequence
    // they were rendered. Without saving notices, a widget reload would
    // restore only the messages and the next `widget_init_ack` would
    // re-append the join notice at the bottom — making it look like the
    // agent re-joined just now.
    const items = [];
    Array.from(chatBody.children).forEach(el => {
      if (!el || !el.classList) return;
      if (el.classList.contains('saicf-loading-row')) return;
      if (el.classList.contains('saicf-message-row')) {
        const bubble = el.querySelector('.saicf-widget-message');
        const item = {
          kind: 'message',
          text: bubble ? bubble.innerHTML : '',
          sender: el.dataset.sender,
        };
        // Persist the product gallery (if any) so it survives a reload.
        if (el.dataset.products) {
          try { item.products = JSON.parse(el.dataset.products); } catch {}
        }
        items.push(item);
      } else if (el.classList.contains('saicf-system-notice')) {
        // Skip ephemeral "waiting for agent" notices — they have a Cancel
        // button and shouldn't survive a reload (the request itself was
        // either accepted, cancelled, or timed out by then).
        if (el.querySelector('.saicf-cancel-request')) return;
        const span = el.querySelector('.saicf-system-notice-text');
        items.push({
          kind: 'notice',
          text: span ? span.textContent : el.textContent,
        });
      }
    });
    try {
      convStore.setItem(CONV_HISTORY_KEY, JSON.stringify(items));
      convTouch();
    } catch (err) {
      // Quota/serialisation failure must never break the send flow — the live
      // DOM is correct either way; only reload-persistence degrades.
      console.warn('Could not persist chat history:', err);
    }
  }

  async function loadChatHistory() {
    const saved = convGet(CONV_HISTORY_KEY);
    if (!saved) {
      return;
    }

    // Note: marked is NOT needed here — saved messages already contain
    // pre-rendered HTML from the original send path. Keeping this fully
    // synchronous ensures that when we call loadChatHistory() at module
    // init, the DOM is populated before the WS `widget_init_ack` can arrive
    // and trigger the agent_joined welcome-inject path.

    let items;
    try {
      items = JSON.parse(saved);
      if (!Array.isArray(items)) throw new Error('saved history is not an array');
    } catch (error) {
      console.error('Failed to load chat history:', error);
      convRemove(CONV_HISTORY_KEY);
      return;
    }

    // Each item renders inside its own try/catch: one broken entry must skip
    // ONLY itself — the old whole-restore catch cleared sessionStorage and
    // silently dropped every message after the broken one.
    items.forEach((item) => {
      try {
        // Backwards compat: older saves stored bare {text, sender} objects
        // without a `kind` field — treat those as messages.
        const kind = item.kind || (item.sender ? 'message' : null);
        if (kind === 'notice') {
          const notice = document.createElement('div');
          notice.className = 'saicf-system-notice';
          const span = document.createElement('span');
          span.className = 'saicf-system-notice-text';
          span.textContent = item.text || '';
          notice.appendChild(span);
          chatBody.insertBefore(notice, bottomSpacerEl);
          return;
        }
        if (kind !== 'message') return;

        const msg = item;
        const row = document.createElement('div');
        row.className = `saicf-message-row ${msg.sender}`;
        row.dataset.sender = msg.sender;

        if (msg.sender === 'agent' && agentAvatar) {
          const avatarEl = document.createElement('div');
          avatarEl.className = 'saicf-message-avatar';
          avatarEl.style.backgroundImage = `url("${agentAvatar}")`;
          row.appendChild(avatarEl);
        } else if (msg.sender === 'bot' && avatar) {
          const avatarEl = document.createElement('div');
          avatarEl.className = 'saicf-message-avatar';
          avatarEl.style.backgroundImage = `url("${avatar}")`;
          row.appendChild(avatarEl);
        }

        const hasProducts = Array.isArray(msg.products) && msg.products.length > 0;

        // Set the HTML directly - it's already processed. W5: run it
        // through DOMPurify as a second line of defence in case a prior
        // session was saved before the sanitiser was in place, or
        // sessionStorage has been tampered with. If DOMPurify hasn't
        // finished its dynamic import yet, degrade to textContent rather
        // than assigning raw HTML (that would re-open the XSS hole).
        if (msg.text) {
          const bubble = document.createElement('div');
          bubble.className = `saicf-widget-message widget-${msg.sender}-message`;
          if (typeof DOMPurify !== 'undefined') {
            bubble.innerHTML = DOMPurify.sanitize(msg.text, { ADD_ATTR: ['target', 'rel'] });
          } else {
            bubble.textContent = msg.text;
          }
          row.appendChild(bubble);
        } else if (!hasProducts) {
          // Empty text and no gallery — keep the legacy placeholder bubble.
          const bubble = document.createElement('div');
          bubble.className = `saicf-widget-message widget-${msg.sender}-message`;
          bubble.textContent = '(empty message)';
          row.appendChild(bubble);
        }
        // else: products-only reply, no text bubble — just the gallery below.

        if (hasProducts) {
          // DEFERRED by a tick: the eager module-init restore runs BEFORE the
          // product-carousel constants further down this file are initialized
          // (const temporal dead zone) — attaching synchronously here threw a
          // ReferenceError that used to wipe the whole saved history. One tick
          // later module evaluation has finished and the gallery builds fine.
          const products = msg.products;
          setTimeout(() => {
            try { attachProductsToRow(row, products); } catch (err) {
              console.warn('Could not restore a product gallery:', err);
            }
          }, 0);
        }

        chatBody.insertBefore(row, bottomSpacerEl);
      } catch (err) {
        console.warn('Skipping one saved chat item:', err);
      }
    });

    scrollToBottom();
  }
}
