import { createRoot } from 'react-dom/client';
import '@fontsource-variable/outfit';
import '@fontsource-variable/figtree';
import { applyThemeDom, readInitialTheme, ThemeProvider } from './components/Theme';
import { AuroraProvider } from './components/AuroraCanvas';
import './tokens.css';
import './styles.css';
import App from './App';
import { WorkspaceProvider } from './workspace';
import { MusicProvider } from './components/Music';

// Apply saved Light / Cool Midnight Slate theme synchronously before first React paint.
applyThemeDom(readInitialTheme());

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <AuroraProvider>
      <MusicProvider>
        <WorkspaceProvider>
          <App />
        </WorkspaceProvider>
      </MusicProvider>
    </AuroraProvider>
  </ThemeProvider>,
);
