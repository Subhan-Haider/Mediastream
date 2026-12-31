import React from 'react';
import { Sun, Moon, Sparkles } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onResetToHome: () => void;
}

export const Header: React.FC<HeaderProps> = ({ theme, onToggleTheme, onResetToHome }) => {
  return (
    <header className="app-header">
      <div className="brand-section" onClick={onResetToHome}>
        <div>
          <h1 className="brand-title">
            <BrandLogo size={38} showText />
          </h1>
          <p className="brand-subtitle">Discover movies and TV shows</p>
        </div>
      </div>

      <div className="header-actions">
        <div className="engine-status-badge">
          <span className="pulse-dot"></span>
          <span>Browse titles</span>
        </div>

        <button
          type="button"
          className="theme-toggle-btn"
          onClick={onToggleTheme}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
        >
          {theme === 'dark' ? (
            <>
              <Sun size={16} color="#fbbf24" />
              <span>Light Mode</span>
            </>
          ) : (
            <>
              <Moon size={16} color="#0f172a" />
              <span>Dark Mode</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
