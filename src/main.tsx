import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { QuickCaptureApp } from './app/QuickCaptureApp';
import { DockApp } from './app/DockApp';

const w = new URLSearchParams(location.search).get('w');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {w === 'capture' ? <QuickCaptureApp />
      : w === 'dock' ? <DockApp />
      : <App />}
  </StrictMode>,
);
