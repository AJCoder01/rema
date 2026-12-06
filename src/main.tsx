import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './tokens.css';
import './styles.css';
import App from './App';
import { WorkspaceProvider } from './workspace';
import { MusicProvider } from './components/Music';

createRoot(document.getElementById('root')!).render(
  <MusicProvider>
    <WorkspaceProvider>
      <App />
    </WorkspaceProvider>
  </MusicProvider>,
);
