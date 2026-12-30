/** Fits inside the dialog on a 320px wide screen. */
export const GOOGLE_BUTTON_WIDTH = 240;

const STYLES = `
dialog[data-ferome-google-signin] {
  box-sizing: border-box; width: 360px; max-width: calc(100vw - 32px);
  max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px);
  margin: auto; padding: 20px; overflow: auto; border: 0; border-radius: 16px;
  background: #fff; color: #1f1f1f; color-scheme: light;
  font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  box-shadow: 0 16px 48px rgba(0, 0, 0, .3);
}
dialog[data-ferome-google-signin]::backdrop { background: rgba(0, 0, 0, .5); }
dialog[data-ferome-google-signin] h2 { margin: 0; font-size: 18px; font-weight: 600; }
dialog[data-ferome-google-signin] p { margin: 4px 0 20px; font-size: 14px; color: #5f6368; }
dialog[data-ferome-google-signin] [data-google-button] {
  display: flex; align-items: center; justify-content: center; min-height: 44px;
}
dialog[data-ferome-google-signin] button {
  display: block; min-width: 88px; min-height: 44px; margin: 12px auto 0; padding: 0 16px;
  border: 0; border-radius: 8px; background: none; color: #1f1f1f; font: inherit; cursor: pointer;
}
dialog[data-ferome-google-signin] button:hover { background: #f1f3f4; }
dialog[data-ferome-google-signin] button:focus-visible { outline: 2px solid #0b57d0; outline-offset: -2px; }
`;

export interface SignInModal {
  /** Where Google's official button is rendered. */
  buttonContainer: HTMLElement;
  setStatus(text: string): void;
  focusCancel(): void;
  close(): void;
}

let lastClick: { control: Element | null; at: number } | null = null;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    ({ target }) => {
      const control = target instanceof Element ? target.closest('button, a, input, [tabindex]') : null;
      lastClick = { control, at: Date.now() };
    },
    true,
  );
}

/**
 * The control that started the sign-in. It has often lost focus by now: apps
 * disable it while signing in, and Safari does not focus buttons on click.
 */
function findOpener(): Element | null {
  const active = document.activeElement;
  if (active && active !== document.body) return active;
  return lastClick && Date.now() - lastClick.at < 1000 ? lastClick.control : null;
}

function focusGuard(onFocus: () => void): HTMLElement {
  const guard = document.createElement('span');
  guard.tabIndex = 0;
  guard.setAttribute('aria-hidden', 'true');
  guard.addEventListener('focus', onFocus);
  return guard;
}

/**
 * Apps often disable their button while signing in, and a disabled button cannot
 * take focus. Keep trying briefly, but never take focus from something else.
 */
function restoreFocus(target: Element | null) {
  if (!(target instanceof HTMLElement) || target === document.body) return;
  let attemptsLeft = 20;
  const attempt = () => {
    const active = document.activeElement;
    if (!target.isConnected || (active && active !== document.body)) return;
    target.focus();
    if (document.activeElement !== target && attemptsLeft-- > 0) setTimeout(attempt, 25);
  };
  attempt();
}

/**
 * Opens the dialog. A native modal <dialog> sits above everything on the page,
 * including React Native modals, and makes the page behind it inert.
 */
export function openSignInModal(onCancel: () => void): SignInModal {
  const opener = findOpener();
  const dialog = document.createElement('dialog');
  dialog.setAttribute('data-ferome-google-signin', '');
  dialog.setAttribute('aria-labelledby', 'ferome-google-signin-title');

  const style = document.createElement('style');
  style.textContent = STYLES;
  const title = document.createElement('h2');
  title.id = 'ferome-google-signin-title';
  title.textContent = 'Sign in with Google';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const buttonContainer = document.createElement('div');
  buttonContainer.setAttribute('data-google-button', '');
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', onCancel);

  const focusCancel = () => cancel.focus();
  const focusFirst = () => {
    const first = buttonContainer.querySelector<HTMLElement>('iframe, [role="button"], button, [tabindex="0"]');
    (first ?? cancel).focus();
    // Google keeps an unfocusable button behind its iframe.
    if (!dialog.contains(document.activeElement) || document.activeElement === endGuard) focusCancel();
  };
  const startGuard = focusGuard(focusCancel);
  const endGuard = focusGuard(focusFirst);

  dialog.append(style, startGuard, title, status, buttonContainer, cancel, endGuard);
  // Escape fires "cancel". Closing is left to the caller so there is one path.
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    onCancel();
  });
  // Browsers may force the dialog closed after repeated Escape presses.
  dialog.addEventListener('close', onCancel);

  document.body.appendChild(dialog);
  dialog.showModal();
  focusCancel();

  return {
    buttonContainer,
    setStatus: (text) => {
      status.textContent = text;
    },
    focusCancel,
    close: () => {
      dialog.removeEventListener('close', onCancel);
      dialog.close();
      dialog.remove();
      restoreFocus(opener);
    },
  };
}
