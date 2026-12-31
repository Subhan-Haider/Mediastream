import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './cast.css';
import './premium.css';

const analyticsUrl = import.meta.env.VITE_ANALYTICS_SCRIPT_URL;
if (analyticsUrl) {
  const script = document.createElement('script');
  script.src = analyticsUrl;
  script.async = true;
  document.head.appendChild(script);
}

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
