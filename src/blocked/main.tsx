import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { BlockedPage } from './BlockedPage';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <BlockedPage />
    </StrictMode>,
  );
}
