import type { ComponentType } from 'react';

let activeTheme: string = 'light';

export const Uniwind = {
  setTheme: jest.fn((nextTheme: string) => {
    activeTheme = nextTheme;
  }),
  updateInsets: jest.fn(),
  get currentTheme(): string {
    return activeTheme;
  },
};

export function useUniwind() {
  return {
    theme: activeTheme,
    hasAdaptiveThemes: true,
  };
}

export function withUniwind<P extends object>(Component: ComponentType<P>): ComponentType<P> {
  return Component;
}
