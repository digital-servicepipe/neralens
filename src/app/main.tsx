import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { AuthGate } from './AuthGate';
import { ProcessingIndicator } from '../shared/ui/ProcessingIndicator';
import './styles.css';

const App = lazy(() => import('./App').then((module) => ({ default: module.App })));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthGate>
      <Suspense
        fallback={
          <main className="loading-screen" aria-live="polite" aria-label="Загрузка NeraLens">
            <ProcessingIndicator />
          </main>
        }
      >
        <App />
      </Suspense>
    </AuthGate>
  </React.StrictMode>,
);