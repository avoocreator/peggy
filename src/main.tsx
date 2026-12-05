import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { QuickCaptureApp } from './app/QuickCaptureApp';

// Window Quick Capture dibuka dengan ?w=capture
const isCapture = new URLSearchParams(location.search).get('w') === 'capture';
createRoot(document.getElementById('root')!).render(
  <StrictMode>{isCapture ? <QuickCaptureApp /> : <App />}</StrictMode>,
);
