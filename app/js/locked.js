export const lockedId = 'es-ar';

export async function deckKey(password, salt) {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// The first 16 bytes are the salt and the next 12 are the GCM nonce.
export async function decryptDeck(bytes, password) {
  const key = await deckKey(password, bytes.slice(0, 16));
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(16, 28) }, key, bytes.slice(28));
  return JSON.parse(new TextDecoder().decode(plain));
}

export function requestDeck(onReady) {
  const dialog = document.createElement('dialog');
  dialog.className = 'unlock';
  dialog.lang = 'es';
  dialog.setAttribute('aria-labelledby', 'unlock-title');
  dialog.innerHTML = `
    <form class="stack">
      <h2 id="unlock-title">Español (Argentina)</h2>
      <label for="password">Contraseña de la baraja</label>
      <input id="password" type="password" autocomplete="off" required autofocus>
      <span role="alert"></span>
      <button class="btn big">Jugar</button>
      <button type="button" class="btn quiet">Cancelar</button>
    </form>`;
  const form = dialog.querySelector('form');
  const input = form.querySelector('input');
  const submit = form.querySelector('button');
  const error = form.querySelector('[role=alert]');
  form.querySelector('[type=button]').onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    error.textContent = '';
    const password = input.value;
    input.value = '';
    let deck;
    try {
      const response = await fetch('js/decks/es-ar.bin');
      if (!response.ok) throw new Error('Unavailable');
      deck = await decryptDeck(await response.arrayBuffer(), password);
    } catch (err) {
      error.textContent = err.name === 'OperationError'
        ? 'Contraseña incorrecta.' : 'No se pudo abrir la baraja.';
      submit.disabled = false;
      input.focus();
      return;
    }
    if (!dialog.open) return;
    dialog.close();
    onReady(deck);
  };
  document.body.append(dialog);
  dialog.showModal();
}
