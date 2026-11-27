const SHARED_EDIT_RETURN_KEY_PREFIX = 'photobooth-group-shared-edit-return:';
const SHARED_EDIT_RETURN_CHANGE_EVENT = 'photobooth:group-shared-edit-return-change';

function getStorageKey(accountId: string) {
  return `${SHARED_EDIT_RETURN_KEY_PREFIX}${accountId}`;
}

export function readSharedEditReturn(accountId: string): string | null {
  return window.localStorage.getItem(getStorageKey(accountId));
}

export function saveSharedEditReturn(accountId: string, roomCode: string): void {
  window.localStorage.setItem(getStorageKey(accountId), roomCode);
  window.dispatchEvent(new Event(SHARED_EDIT_RETURN_CHANGE_EVENT));
}

export function clearSharedEditReturn(accountId: string): void {
  window.localStorage.removeItem(getStorageKey(accountId));
  window.dispatchEvent(new Event(SHARED_EDIT_RETURN_CHANGE_EVENT));
}

export { SHARED_EDIT_RETURN_CHANGE_EVENT };

export function subscribeToSharedEditReturn(listener: () => void): () => void {
  window.addEventListener('storage', listener);
  window.addEventListener(SHARED_EDIT_RETURN_CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(SHARED_EDIT_RETURN_CHANGE_EVENT, listener);
  };
}
