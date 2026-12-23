import React from 'react';

interface IconProps {
  className?: string;
}

const baseProps = (className: string) => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true as const,
});

export const CodeLensLogo: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg {...baseProps(className)}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
    <path d="M9.5 9l-2 2 2 2" />
    <path d="M12.5 9l2 2-2 2" />
  </svg>
);

export const SparkFlowIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <rect x="3" y="4" width="7" height="5" rx="1" />
    <rect x="14" y="4" width="7" height="5" rx="1" />
    <rect x="8.5" y="15" width="7" height="5" rx="1" />
    <path d="M6.5 9v2.5h11V9" />
    <path d="M12 11.5V15" />
  </svg>
);

export const ShieldAuditIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
    <path d="M12 8.5v4" />
    <circle cx="12" cy="15.5" r="0.6" fill="currentColor" />
  </svg>
);

export const TranslateIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M4 7h12" />
    <path d="M13 4l3 3-3 3" />
    <path d="M20 17H8" />
    <path d="M11 14l-3 3 3 3" />
  </svg>
);

export const PlayIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <polygon points="7 5 19 12 7 19 7 5" />
  </svg>
);

export const PauseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <rect x="6" y="5" width="4" height="14" rx="0.5" />
    <rect x="14" y="5" width="4" height="14" rx="0.5" />
  </svg>
);

export const StopIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <rect x="6" y="6" width="12" height="12" rx="1.5" />
  </svg>
);

export const StepBackIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M6 6v12" />
    <polygon points="18 6 9 12 18 18 18 6" />
  </svg>
);

export const StepForwardIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M18 6v12" />
    <polygon points="6 6 15 12 6 18 6 6" />
  </svg>
);

export const CopyIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <rect x="9" y="9" width="11" height="11" rx="1.5" />
    <path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" />
  </svg>
);

export const DownloadIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M12 4v11" />
    <path d="M8 11l4 4 4-4" />
    <path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
  </svg>
);

export const CheckIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

export const SunIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

export const MoonIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);

export const KeyIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <circle cx="8.5" cy="14.5" r="4.5" />
    <path d="M11.8 11.2L20 3" />
    <path d="M17 6l2.5 2.5" />
    <path d="M14.5 8.5l2 2" />
  </svg>
);

export const UploadIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M12 15V4" />
    <path d="M8 8l4-4 4 4" />
    <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M4 7h16" />
    <path d="M9 7V4h6v3" />
    <path d="M6 7l1 13h10l1-13" />
  </svg>
);

export const WrenchIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M14.5 5.5a4 4 0 0 0-4.9 5.6L4.5 16.2a1.8 1.8 0 0 0 2.5 2.5l5.1-5.1a4 4 0 0 0 5.6-4.9l-2.4 2.4-2.2-2.2 2.4-2.4z" />
  </svg>
);

export const UndoIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M4 9h10a5 5 0 0 1 0 10h-2" />
    <path d="M8 5L4 9l4 4" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const ChevronDownIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const SearchIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <circle cx="11" cy="11" r="6" />
    <path d="M20 20l-4.2-4.2" />
  </svg>
);

export const RefreshIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M20 11a8 8 0 1 0-2.3 5.7" />
    <path d="M20 4v7h-7" />
  </svg>
);

export const AlertIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v4.5" />
    <circle cx="12" cy="16" r="0.6" fill="currentColor" />
  </svg>
);

export const InfoIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5" />
    <circle cx="12" cy="8" r="0.6" fill="currentColor" />
  </svg>
);

export const EyeIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
    <circle cx="12" cy="12" r="2.5" />
  </svg>
);

export const EyeOffIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg {...baseProps(className)}>
    <path d="M3 3l18 18" />
    <path d="M10.6 6.2A9.9 9.9 0 0 1 12 6c6 0 9.5 6 9.5 6a16.5 16.5 0 0 1-3.1 3.7" />
    <path d="M6.4 6.7A16.5 16.5 0 0 0 2.5 12s3.5 6 9.5 6a9.8 9.8 0 0 0 4.5-1.1" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);

export const SpinnerIcon: React.FC<IconProps> = ({ className = 'w-4 h-4 animate-spin' }) => (
  <svg {...baseProps(className)}>
    <path d="M12 3a9 9 0 1 0 9 9" />
  </svg>
);
