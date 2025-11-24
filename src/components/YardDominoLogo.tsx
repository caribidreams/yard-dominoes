import React from 'react';
import './YardDominoLogo.css';

interface YardDominoLogoProps {
  size?: number;
  className?: string;
}

export const YardDominoLogo: React.FC<YardDominoLogoProps> = ({ size = 48, className = '' }) => {
  return (
    <div className={`yard-domino-logo ${className}`} style={{ width: size, height: size }}>
      <div className="yard-domino-logo-circle">
        <div className="yard-domino-tile">
          {/* Left half - 5 pips */}
          <div className="yard-domino-face yard-domino-face-5">
            <div className="yard-domino-dot yard-domino-dot-top-left"></div>
            <div className="yard-domino-dot yard-domino-dot-top-right"></div>
            <div className="yard-domino-dot yard-domino-dot-center"></div>
            <div className="yard-domino-dot yard-domino-dot-bottom-left"></div>
            <div className="yard-domino-dot yard-domino-dot-bottom-right"></div>
          </div>
          {/* Divider */}
          <div className="yard-domino-divider"></div>
          {/* Right half - 3 pips */}
          <div className="yard-domino-face yard-domino-face-3">
            <div className="yard-domino-dot yard-domino-dot-top-right"></div>
            <div className="yard-domino-dot yard-domino-dot-center"></div>
            <div className="yard-domino-dot yard-domino-dot-bottom-left"></div>
          </div>
        </div>
      </div>
    </div>
  );
};

