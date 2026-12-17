import React from 'react';
import { SilkPattern } from '../types/game';

interface SilkIconProps {
  primary: string;
  secondary: string;
  pattern: SilkPattern;
  size?: number;
  className?: string;
}

export const SilkIcon: React.FC<SilkIconProps> = ({
  primary,
  secondary,
  pattern,
  size = 28,
  className = '',
}) => {
  const clipId = React.useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          {/* Classic jockey racing jersey silhouette */}
          <path d="M12 5 L24 5 L32 12 L28 18 L24 15 L24 31 L12 31 L12 15 L8 18 L4 12 Z" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="36" height="36" fill={primary} />

        {pattern === 'stripes' && (
          <>
            <rect x="9" y="0" width="4" height="36" fill={secondary} />
            <rect x="16" y="0" width="4" height="36" fill={secondary} />
            <rect x="23" y="0" width="4" height="36" fill={secondary} />
          </>
        )}

        {pattern === 'hoops' && (
          <>
            <rect x="0" y="10" width="36" height="4" fill={secondary} />
            <rect x="0" y="18" width="36" height="4" fill={secondary} />
            <rect x="0" y="26" width="36" height="4" fill={secondary} />
          </>
        )}

        {pattern === 'sash' && (
          <polygon points="8,4 15,4 28,32 21,32" fill={secondary} />
        )}

        {pattern === 'diamonds' && (
          <>
            <polygon points="18,9 23,15 18,21 13,15" fill={secondary} />
            <polygon points="18,21 23,27 18,33 13,27" fill={secondary} />
          </>
        )}

        {pattern === 'chevron' && (
          <polygon points="8,13 18,22 28,13 28,19 18,28 8,19" fill={secondary} />
        )}

        {pattern === 'star' && (
          <polygon
            points="18,10 20,15.5 26,15.5 21,19 23,25 18,21.5 13,25 15,19 10,15.5 16,15.5"
            fill={secondary}
          />
        )}
      </g>

      <path
        d="M12 5 L24 5 L32 12 L28 18 L24 15 L24 31 L12 31 L12 15 L8 18 L4 12 Z"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
};
