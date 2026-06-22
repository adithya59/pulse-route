export const Theme = {
  colors: {
    primary: '#2563EB', // Blue
    success: '#16A34A', // Green
    warning: '#CA8A04', // Yellow
    error: '#DC2626',   // Red

    // Adaptive surface design
    light: {
      background: '#F8FAFC',
      card: '#FFFFFF',
      border: '#E2E8F0',
      text: '#0F172A',
      textMuted: '#64748B',
    },
    dark: {
      background: '#0F172A',
      card: '#1E293B',
      border: '#334155',
      text: '#F8FAFC',
      textMuted: '#94A3B8',
    },
  },

  // 8-point grid spacing constants
  spacing: {
    xs: 8,
    sm: 16,
    md: 24,
    lg: 32,
  },

  // Typography hierarchy
  typography: {
    header: {
      fontSize: 24,
      fontWeight: '700' as const,
    },
    subhead: {
      fontSize: 16,
      fontWeight: '600' as const,
    },
    body: {
      fontSize: 14,
      lineHeight: 20, // 140% of font size (14 * 1.4 = 19.6 ~ 20)
      fontWeight: '400' as const,
    },
    caption: {
      fontSize: 12,
      fontWeight: '500' as const,
    },
  },
};