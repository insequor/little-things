let pending = 0;
let overlay;
let message;
let cancelButton;
let cancelCurrent;

function createOverlay() {
  overlay = document.createElement('dialog');
  overlay.className = 'busy-overlay';
  overlay.setAttribute('aria-labelledby', 'busy-message');

  message = document.createElement('p');
  message.id = 'busy-message';

  const bar = document.createElement('div');
  bar.className = 'busy-bar';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-labelledby', 'busy-message');
  bar.append(document.createElement('span'));

  cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = 'button button-quiet';
  cancelButton.textContent = 'Cancel';
  cancelButton.addEventListener('click', () => cancelCurrent?.());

  overlay.append(message, bar, cancelButton);
  // Escape or a mobile back gesture must not dismiss the overlay while work is pending.
  overlay.addEventListener('cancel', (event) => event.preventDefault());
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') event.preventDefault();
  });
  overlay.addEventListener('close', () => {
    if (pending && !overlay.open) overlay.showModal();
  });
  document.body.append(overlay);
}

function showOverlay(text) {
  if (!overlay) createOverlay();
  pending += 1;
  message.textContent = text;
  cancelButton.hidden = true;
  if (!overlay.open) overlay.showModal();
}

function hideOverlay() {
  pending = Math.max(0, pending - 1);
  if (!pending) overlay.close();
}

// Pass cancelMessage only for work that can safely be abandoned, such as waiting on a sign-in popup.
export async function runBusy(text, task, { cancelMessage } = {}) {
  showOverlay(text);
  try {
    if (!cancelMessage) return await task();
    const cancelled = new Promise((_resolve, reject) => {
      cancelCurrent = () => reject(Object.assign(new Error(cancelMessage), { cancelled: true }));
    });
    cancelButton.hidden = false;
    return await Promise.race([task(), cancelled]);
  } finally {
    if (cancelMessage) cancelCurrent = undefined;
    hideOverlay();
  }
}

// The overlay is deliberately left open until the next page replaces this one.
export function navigate(url) {
  showOverlay('Opening…');
  window.location.href = url;
}

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href]');
  if (!link || event.defaultPrevented || event.button !== 0) return;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (link.target || link.hasAttribute('download') || link.origin !== window.location.origin || link.hash) return;
  showOverlay('Opening…');
});

// A page restored by the back button still has the overlay it left with.
window.addEventListener('pageshow', (event) => {
  if (!event.persisted || !overlay) return;
  pending = 0;
  overlay.close();
});
