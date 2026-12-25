import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FirebaseProvider } from './components/FirebaseProvider.tsx';
import { SiteConfigProvider } from './components/SiteConfigProvider.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <FirebaseProvider>
      <SiteConfigProvider>
        <App />
      </SiteConfigProvider>
    </FirebaseProvider>
  </ErrorBoundary>,
);
