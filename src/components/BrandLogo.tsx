import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  showText?: boolean;
  textClassName?: string;
  onClick?: () => void;
  title?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 34,
  className = '',
  style,
  showText = false,
  textClassName = '',
  onClick,
  title = 'Mediastream',
}) => {
  const imgSrc = size <= 34 ? '/logo-badge-64.png' : size <= 128 ? '/logo-badge-128.png' : '/logo-badge.png';

  return (
    <div
      className={`sr-brand-logo-container ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', ...style }}
      onClick={onClick}
      title={title}
    >
      <img
        src={imgSrc}
        width={size}
        height={size}
        alt={title}
        className="sr-brand-logo-img"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: `${Math.max(6, Math.round(size * 0.22))}px`,
          objectFit: 'contain',
          display: 'block',
          flexShrink: 0,
          filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.2))',
          transition: 'transform 0.25s ease, filter 0.25s ease',
        }}
      />

      {showText && (
        <span className={`sr-brand-logo-text ${textClassName}`}>
          <span className="brand-primary">Media</span>
          <span className="brand-accent">stream</span>
        </span>
      )}
    </div>
  );
};
