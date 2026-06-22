import { Theme } from '@/src/theme/theme';
import { createContext } from 'react';
import { useColorScheme } from 'react-native';

const lightTheme = {
  ...Theme,
  colors: { ...Theme.colors, ...Theme.colors.light },
};

const darkTheme = {
  ...Theme,
  colors: { ...Theme.colors, ...Theme.colors.dark },
};

export type AppTheme = typeof lightTheme;

const ThemeContext = createContext<AppTheme>(lightTheme);

export const ThemeProvider = ( {children}: { children: React.ReactNode}) => {
  const colorScheme = useColorScheme();
  
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;

  return (
    <ThemeContext.Provider value={theme}>
      {children}
    </ThemeContext.Provider>
  );
}