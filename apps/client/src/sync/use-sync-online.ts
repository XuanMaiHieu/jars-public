/** Web: the server owns sync; the browser's own connectivity is not tracked here. */
export function useSyncOnline(): boolean {
  return true;
}
