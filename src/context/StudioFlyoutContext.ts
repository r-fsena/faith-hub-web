import { createContext, useContext, type ButtonHTMLAttributes } from 'react';

export interface StudioFlyoutControls {
  navRef: (nav: HTMLElement | null) => void;
  buttonProps: (tab: string, label: string) => ButtonHTMLAttributes<HTMLButtonElement>;
}
export const StudioFlyoutContext = createContext<StudioFlyoutControls | null>(null);
export const useStudioFlyout = () => useContext(StudioFlyoutContext);
