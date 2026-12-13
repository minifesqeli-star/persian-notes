/* App-wide icon defaults, kept OUT of the icon catalogue.
 *
 * `@/components/icons` imports every Solar glyph the app can draw, so
 * importing the provider from there dragged the whole set into the entry
 * chunk (≈400 kB parsed before the first paint). The provider only needs the
 * Solar context, so it lives here and `main.tsx` imports it directly. */
import type { ReactNode } from 'react';
import { SolarProvider } from '@solar-icons/react/lib/SolarProvider';

/**
 * Size 22px is the app default; the duotone body sits at 0.6 on the light
 * shell (the dark shell uses the solid cut, which ignores both values).
 */
export function IconProvider({ children }: { children: ReactNode }) {
  return (
    <SolarProvider size={22} strokeWidth={2} secondaryOpacity={0.6}>
      {children}
    </SolarProvider>
  );
}
