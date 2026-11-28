import { Redirect } from 'expo-router';

import { ComponentGallery } from '@/features/dev/ComponentGallery';

/** Development builds only (SPEC §19.4 spirit: no dev tools in release APKs). */
export default function DevComponentsRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <ComponentGallery />;
}
