import type { ReactNode, SVGProps } from 'react';

const Icon = ({ children, ...p }: SVGProps<SVGSVGElement> & { children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    {children}
  </svg>
);
export const IconInfo = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5M12 7.6v.1" />
  </Icon>
);
export const IconGear = () => (
  <Icon>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
  </Icon>
);
export const IconUndo = () => (
  <Icon>
    <path d="M4 9h10a5 5 0 0 1 0 10H9" />
    <path d="M8 5 4 9l4 4" />
  </Icon>
);
export const IconRetry = () => (
  <Icon>
    <path d="M20 12a8 8 0 1 1-2.3-5.6" />
    <path d="M20 4v4h-4" />
  </Icon>
);
export const IconRack = () => (
  <Icon>
    <path d="M12 4 21 20H3z" />
    <circle cx="12" cy="11" r="1.4" />
    <circle cx="9.4" cy="16" r="1.4" />
    <circle cx="14.6" cy="16" r="1.4" />
  </Icon>
);
export const IconPlay = () => (
  <Icon>
    <path d="M7 5v14l11-7z" />
  </Icon>
);
export const IconLock = ({ open }: { open: boolean }) => (
  <Icon>
    <rect x="5" y="11" width="14" height="9" rx="1.5" />
    <path d={open ? 'M8 11V8a4 4 0 0 1 7.6-1.7' : 'M8 11V8a4 4 0 0 1 8 0v3'} />
  </Icon>
);
export const IconClose = () => (
  <Icon>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);
export const IconMenu = () => (
  <Icon>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Icon>
);
export const IconKeys = () => (
  <Icon>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8" />
  </Icon>
);
export const IconCamera = () => (
  <Icon>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </Icon>
);

import { ballColor } from '../scene/textures';

export function BallIcon({ id, size = 20, dim = false }: { id: number; size?: number; dim?: boolean }) {
  const c = ballColor(id);
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      role="img"
      aria-label={id === 0 ? 'cue ball' : `${id} ball`}
      style={{ opacity: dim ? 0.25 : 1 }}
    >
      <circle cx="10" cy="10" r="9.4" fill={id > 8 || id === 0 ? '#f4efe2' : c} />
      {id > 8 && <path d="M1.4 6.2h17.2a9.4 9.4 0 0 1 0 7.6H1.4a9.4 9.4 0 0 1 0-7.6z" fill={c} />}
      {id > 0 && <circle cx="10" cy="10" r="4.6" fill="#f4efe2" />}
      {id > 0 && (
        <text
          x="10"
          y="12.6"
          textAnchor="middle"
          fontSize="7"
          fontWeight="700"
          fill="#15120f"
          fontFamily="Inter, sans-serif"
        >
          {id}
        </text>
      )}
      {id === 8 && <circle cx="10" cy="10" r="9.2" fill="none" stroke="#6b6257" strokeWidth=".7" />}
    </svg>
  );
}
export const IconReset = () => (
  <Icon>
    <path d="M5 5v14" />
    <path d="M20 12H9" />
    <path d="M13 8l-4 4 4 4" />
  </Icon>
);
