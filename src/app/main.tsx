import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter, RouterProvider } from 'react-router-dom';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import '@fontsource-variable/instrument-sans/wght.css';
import '@fontsource/dm-mono/400.css';
import '../ui/app.css';
import { App } from './App';
import { StatusProvider } from '../ui/Status';
import { UpdateNotice } from './UpdateNotice';
import { TooltipLayer } from '../ui/Tooltip';

// A data router (one catch-all route around the app's own <Routes>), so a form can warn before she leaves it
// with unsaved changes (useBlocker, ui/LeaveGuard.tsx). URLs stay hash-based, as before.
const router = createHashRouter([
  {
    path: '*',
    element: (
      <StatusProvider>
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
