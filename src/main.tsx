import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './contexts/AuthContext';
import { ReviewsProvider } from './contexts/ReviewsContext';
import { ContactMessagesProvider } from './contexts/ContactMessagesContext';
import { CartProvider } from './contexts/CartContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import GlobalNavigation from './components/GlobalNavigation';
import { GlobalToastHost } from './components/common/Toast';
import ErrorBoundary from './components/common/ErrorBoundary';
import './index.css';

function ThemedToastHost() {
  const { isFa } = useLanguage();
  return <GlobalToastHost isFa={isFa} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <ErrorBoundary section="AppRoot" fallbackTitle="خطا در بارگذاری برنامه" fallbackTitleEn="Failed to load application">
        <AuthProvider>
          <ReviewsProvider>
            <ContactMessagesProvider>
              <CartProvider>
                <App />
                <GlobalNavigation />
                <ThemedToastHost />
              </CartProvider>
            </ContactMessagesProvider>
          </ReviewsProvider>
        </AuthProvider>
      </ErrorBoundary>
    </LanguageProvider>
  </StrictMode>
);
