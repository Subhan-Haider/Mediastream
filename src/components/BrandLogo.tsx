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
  return (
    <span
      className={`sr-brand-logo-container ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', ...style }}
      onClick={onClick}
      title={title}
    >
      <img
        src="/mediastream-mark.png"
        width={size}
        height={size}
        alt={showText ? '' : title}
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
        <img
          src="/mediastream-wordmark.png"
          className={`sr-brand-wordmark ${textClassName}`}
          width={640}
          height={88}
          style={{ width: Math.round(size * 4.45) }}
          alt={title}
        />
      )}
    </span>
  );
};
