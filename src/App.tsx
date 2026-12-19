import { Experience } from './components/canvas/Experience';
import { WelcomeOverlay } from './components/ui/WelcomeOverlay';
import { Navigation } from './components/ui/Navigation';
import { StarPopupCard } from './components/ui/StarPopupCard';
import { MemoryModal } from './components/ui/MemoryModal';
import { SectionDrawer } from './components/ui/SectionDrawer';

export function App() {
  return (
    <main className="app-root">
      <Experience />
      <WelcomeOverlay />
      <Navigation />
      <StarPopupCard />
      <MemoryModal />
      <SectionDrawer />
    </main>
  );
}

export default App;
