// Version web : pas de push (les e-mails et la bannière en direct prennent le relais).
export async function registerForPush(): Promise<'ok' | 'refused' | 'unavailable'> {
  return 'unavailable';
}
export async function unregisterPush() {}
export function usePushNavigation(_enabled: boolean) {}
