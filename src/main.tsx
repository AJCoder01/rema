import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './tokens.css';
import './styles.css';
import App from './App';
import { WorkspaceProvider } from './workspace';

createRoot(document.getElementById('root')!).render(
  <WorkspaceProvider>
    <App />
  </WorkspaceProvider>,
);
