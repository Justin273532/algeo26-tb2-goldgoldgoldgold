const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

export const LogoMark = () => (
  <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
    <rect width="32" height="32" rx="2" fill="#006ddd" />
    <circle cx="16" cy="16" r="9" fill="none" stroke="#fff" strokeWidth="2" />
    <circle cx="13" cy="14.5" r="1.3" fill="#fff" />
    <circle cx="19" cy="14.5" r="1.3" fill="#fff" />
    <path d="M12.8 18.6q3.2 2.4 6.4 0" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const UploadIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" {...base}>
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v4.5h16V15" />
  </svg>
);

export const ChevronLeft = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" {...base} strokeWidth="2">
    <path d="M15 6l-6 6 6 6" />
  </svg>
);

export const ChevronRight = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" {...base} strokeWidth="2">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

export const ArrowRight = () => (
  <svg viewBox="0 0 44 16" width="44" height="16" {...base} strokeWidth="1.6">
    <path d="M1 8h41M35 2l7 6-7 6" />
  </svg>
);

export const MenuIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" {...base} strokeWidth="2">
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const SunIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" {...base} strokeWidth="2">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
  </svg>
);

export const MoonIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" {...base} strokeWidth="2">
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
  </svg>
);

export const CloseIcon =({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...base} strokeWidth="2.2">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
