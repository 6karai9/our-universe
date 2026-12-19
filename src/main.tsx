import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/universe.css';
import App from './App';
import { installSecurityShield } from './utils/securityShield';

installSecurityShield();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
