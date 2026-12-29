import React from 'react';

export const ButterflyLogo: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M32 30C27 17 15 11 9 16C4 20 7 31 19 35C11 37 9 46 15 51C21 56 29 49 32 37"
      stroke="url(#ella-bf-grad)"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M32 30C37 17 49 11 55 16C60 20 57 31 45 35C53 37 55 46 49 51C43 56 35 49 32 37"
      stroke="url(#ella-bf-grad)"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M32 25V41M32 25L27 18M32 25L37 18"
      stroke="rgba(255,255,255,0.85)"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M17 24C21 25 25 28 28 32M47 24C43 25 39 28 36 32"
      stroke="rgba(224,231,255,0.55)"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <defs>
      <linearGradient id="ella-bf-grad" x1="8" y1="14" x2="56" y2="52" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFFFF" />
        <stop offset="0.5" stopColor="#DBEAFE" />
        <stop offset="1" stopColor="#C4B5FD" />
      </linearGradient>
    </defs>
  </svg>
);
