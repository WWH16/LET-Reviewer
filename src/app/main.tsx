import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter, RouterProvider } from 'react-router-dom';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '../ui/app.css';
import { App } from './App';
import { StatusProvider } from '../ui/Status';
import { failureText } from '../db/saveError';
import { UpdateNotice } from './UpdateNotice';
import { TooltipLayer } from '../ui/Tooltip';
import { Empty } from '../ui/Empty';
import { btn } from '../ui/btn';

/** A screen that throws lands here, with a way out, instead of on the router's raw error. */
function Crashed() {
  return (
    <main id="main">
      <div className="kn-frame screen screen--narrow">
        <Empty icon="study" title="Something went wrong" text="This screen could not open. Reload the app, or go back to Home.">
          <button type="button" className={btn.primary} onClick={() => location.reload()}>
            Reload
          </button>
          <a className={btn.secondary} href="#/">
            Back to Home
          </a>
        </Empty>
      </div>
    </main>
  );
}

// A data router (one catch-all route around the app's own <Routes>), so a form can warn before she leaves it
// with unsaved changes (useBlocker, ui/LeaveGuard.tsx). URLs stay hash-based, as before.
const router = createHashRouter([
  {
    path: '*',
    errorElement: <Crashed />,
    element: (
      <StatusProvider failureText={failureText}>
        <App />
        {/* Offline support and updates: registers the service worker, then offers each new version. */}
        <UpdateNotice />
        <TooltipLayer />
      </StatusProvider>
    ),
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
