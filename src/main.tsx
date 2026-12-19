import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BoardPreferencesProvider } from './context/BoardPreferencesContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <MotionConfig reducedMotion="user">
      <BoardPreferencesProvider>
        <App />
      </BoardPreferencesProvider>
    </MotionConfig>
  </ErrorBoundary>
);
