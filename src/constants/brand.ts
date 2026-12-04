export const APP_NAME = 'Papeles';

export const SLOGAN = 'Vos papiers voyagent avec ceux qui partent.';

export const PITCH = 'Des voyageurs bénévoles emportent vos documents entre l’Europe et l’Afrique.';

// Version web (page de suivi du destinataire, liens partagés)
export const WEB_URL = 'https://papeles--test.expo.app';
export const trackUrl = (token: string) => `${WEB_URL}/suivi.html?t=${token}`;
