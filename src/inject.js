// Small scripts Duet runs inside the claude.ai pages. claude.ai can change its
// page at any time, so every script falls back to something simple (whole-page
// text, the clipboard) rather than failing.

// Returns { title, url, transcript } for the conversation that is open.
const EXTRACT_CONVERSATION = `(() => {
  const pick = [
    ['User', '[data-testid="user-message"]'],
    ['Claude', '[data-testid="assistant-message"], .font-claude-response, .font-claude-message'],
  ];
  // Parts of a message row that are page controls, not what was said.
  const NOT_TEXT = '[data-testid="TurnStatus"], [data-testid="message-actions"], [data-testid="user-message-actions"], .cds-message-actions';
  const textOf = (el) => {
    let text = el.innerText || '';
    // innerText needs the live layout, so take the controls' text back out
    // rather than reading a detached clone (which would lose line breaks).
    el.querySelectorAll(NOT_TEXT).forEach((c) => {
      const t = (c.innerText || '').trim();
      if (!t) return;
      const i = text.lastIndexOf(t);
      if (i >= 0) text = text.slice(0, i) + text.slice(i + t.length);
    });
    return text.trim();
  };
  const all = [];
  for (const [who, sel] of pick) {
    document.querySelectorAll(sel).forEach((el) => all.push({ who, el }));
  }
  // Document order, and skip anything nested inside an element already taken.
  all.sort((x, y) => (x.el.compareDocumentPosition(y.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  const taken = [];
  const parts = [];
  for (const item of all) {
    if (taken.some((t) => t.contains(item.el))) continue;
    taken.push(item.el);
    const text = textOf(item.el);
    if (text) parts.push(item.who + ':\\n' + text);
  }
  let transcript = parts.join('\\n\\n');
  if (!transcript) {
    const main = document.querySelector('main') || document.body;
    transcript = (main.innerText || '').trim();
  }
  const title = (document.title || '').replace(/\\s*[-|]\\s*Claude\\s*$/i, '').trim();
  return { title, url: location.href, transcript };
})()`;

// Puts text into the message box. Returns true when it found the box.
function fillComposer(text) {
  return `(() => {
    const box = document.querySelector('[data-testid="chat-input"][contenteditable="true"]')
      || document.querySelector('div.ProseMirror[contenteditable="true"]')
      || document.querySelector('[contenteditable="true"][role="textbox"]')
      || document.querySelector('fieldset [contenteditable="true"]')
      || document.querySelector('textarea');
    if (!box) return false;
    box.focus();
    const text = ${JSON.stringify(text)};
    if (box.tagName === 'TEXTAREA') {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      set.call(box, text);
      box.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(box);
    sel.removeAllRanges();
    sel.addRange(range);
    // insertText keeps the editor's own state in step, unlike setting innerHTML.
    if (!document.execCommand('insertText', false, text)) {
      box.textContent = text;
      box.dispatchEvent(new InputEvent('input', { bubbles: true }));
    }
    return true;
  })()`;
}

const COMPOSER_READY = `!!(document.querySelector('[data-testid="chat-input"][contenteditable="true"]')
  || document.querySelector('div.ProseMirror[contenteditable="true"]')
  || document.querySelector('[contenteditable="true"][role="textbox"]')
  || document.querySelector('textarea'))`;

// Clicks the send button if there is one; returns true when clicked.
const CLICK_SEND = `(() => {
  // Only look near the message box: chat titles in the sidebar can contain
  // "Send" too (their "More options for …" buttons).
  const box = document.querySelector('[data-testid="chat-input"]') || document.querySelector('div.ProseMirror[contenteditable="true"]');
  const scope = (box && (box.closest('fieldset') || box.closest('form'))) || document;
  const b = document.querySelector('button[data-testid="chat-input-send"]')
    || scope.querySelector('button[aria-label="Send message"], button[aria-label="Send Message"]');
  if (b && !b.disabled) { b.click(); return true; }
  return false;
})()`;

const MAX_HANDOFF_CHARS = 80000;

function handoffPrompt({ title, transcript }) {
  let body = transcript || '';
  let cut = '';
  if (body.length > MAX_HANDOFF_CHARS) {
    // Keep the end of the conversation: it is what the next reply builds on.
    body = body.slice(body.length - MAX_HANDOFF_CHARS);
    cut = '\n[Earlier part of the conversation left out because it was very long.]\n';
  }
  return [
    `I'm continuing a conversation I started in another chat${title ? ` ("${title}")` : ''}.`,
    'Here is the transcript so far. Read it, then reply with a one-line summary of where we are and wait for my next message.',
    '',
    '<previous_conversation>',
    cut + body,
    '</previous_conversation>',
  ].join('\n');
}

module.exports = { EXTRACT_CONVERSATION, fillComposer, COMPOSER_READY, CLICK_SEND, handoffPrompt, MAX_HANDOFF_CHARS };
