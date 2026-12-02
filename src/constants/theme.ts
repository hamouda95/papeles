export const colors = {
  primary: '#0F6E68',
  primarySoft: '#E3F1EF',
  accent: '#A3581A', // 5,3:1 sur blanc (WCAG AA)
  accentSoft: '#FBEFE2',
  text: '#16201F',
  textMuted: '#5E6B69',
  border: '#DDE3E2',
  background: '#F6F8F7',
  surface: '#FFFFFF',
  danger: '#B3261E',
  dangerSoft: '#FBE9E7',
  success: '#1E7A3C',
  successSoft: '#E6F4EA',
  warningSoft: '#FDF3E1',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };

// Ombres douces (iOS : shadow*, Android : elevation, web : boxShadow)
export const shadow = {
  card: {
    shadowColor: '#0B3B38',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  primary: {
    shadowColor: '#0F6E68',
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
};

// Dégradé de l'en-tête (accueil)
export const gradient = ['#0F6E68', '#107B73', '#138276'] as const; // texte blanc ≥ 4,7:1 partout
