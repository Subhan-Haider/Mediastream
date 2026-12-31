import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './cast.css';
import './premium.css';
import './mobile.css';

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
