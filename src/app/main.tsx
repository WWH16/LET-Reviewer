import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import '@fontsource-variable/instrument-sans/wght.css';
import '@fontsource/dm-mono/400.css';
import '../ui/app.css';
import { App } from './App';
import { StatusProvider } from '../ui/Status';
import { UpdateNotice } from './UpdateNotice';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <StatusProvider>
        <App />
        {/* Offline support and updates: registers the service worker, then offers each new version. */}
        <UpdateNotice />
      </StatusProvider>
    </HashRouter>
  </StrictMode>,
);
