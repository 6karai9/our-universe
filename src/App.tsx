import { lazy, Suspense } from 'react';
import { Experience } from './components/canvas/Experience';
import { WelcomeOverlay } from './components/ui/WelcomeOverlay';
import { Navigation } from './components/ui/Navigation';
import { StarPopupCard } from './components/ui/StarPopupCard';
import { PrivacyShield } from './components/ui/PrivacyShield';
import { useUniverseStore } from './store/useUniverseStore';

const MemoryModal = lazy(() =>
  import('./components/ui/MemoryModal').then((m) => ({ default: m.MemoryModal })),
);
const SectionDrawer = lazy(() => import('./components/ui/SectionDrawer'));

export function App() {
  const selectedMemoryId = useUniverseStore((s) => s.selectedMemoryId);
  const activeSection = useUniverseStore((s) => s.activeSection);

  return (
    <main className="app-root">
      <Experience />
      <WelcomeOverlay />
      <Navigation />
      <StarPopupCard />
      <Suspense fallback={null}>
        {selectedMemoryId && <MemoryModal />}
        {activeSection !== 'universe' && <SectionDrawer />}
      </Suspense>
      <PrivacyShield />
    </main>
  );
}

export default App;
