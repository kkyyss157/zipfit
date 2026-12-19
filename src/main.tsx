import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {AuthProvider} from './contexts/AuthContext.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {PrivacyPolicyPage} from './components/PrivacyPolicyModal.tsx';
import './index.css';

registerSW({immediate: true});

const isPrivacyRoute =
  window.location.pathname === '/privacy' ||
  window.location.pathname === '/privacy/';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isPrivacyRoute ? (
      <PrivacyPolicyPage />
    ) : (
      <AuthProvider>
        <App />
      </AuthProvider>
    )}
  </ErrorBoundary>
);
