/* ── SVG Icons for the admin dashboard ── */
export const Icon = ({ d, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
export const IconHome     = ({ size }) => <Icon size={size} d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1V10.5Z" />;
export const IconFolder   = ({ size }) => <Icon size={size} d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />;
export const IconTag      = ({ size }) => <Icon size={size} d="M20 13 11 22a2 2 0 0 1-2.8 0L2 15.8a2 2 0 0 1 0-2.8L11 4h9v9ZM16 8h.01" />;
export const IconStar     = ({ size }) => <Icon size={size} d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9L12 2.5Z" />;
export const IconCart     = ({ size }) => <Icon size={size} d="M3 3h2l2.4 12.4a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 7H6M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm10 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />;
export const IconCog      = ({ size }) => <Icon size={size} d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8-3.5a8 8 0 0 0-.2-1.8l2-1.5-2-3.4-2.3.9a8 8 0 0 0-3.1-1.8L14 2h-4l-.4 2.4a8 8 0 0 0-3.1 1.8L4.2 5.3 2.2 8.7l2 1.5A8 8 0 0 0 4 12c0 .6.1 1.2.2 1.8l-2 1.5 2 3.4 2.3-.9a8 8 0 0 0 3.1 1.8L10 22h4l.4-2.4a8 8 0 0 0 3.1-1.8l2.3.9 2-3.4-2-1.5c.1-.6.2-1.2.2-1.8Z" />;
export const IconBox      = ({ size }) => <Icon size={size} d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z M3.3 7 12 12l8.7-5M12 22V12" />;
export const IconPlus     = ({ size }) => <Icon size={size} d="M12 5v14M5 12h14" />;
export const IconDownload = ({ size }) => <Icon size={size} d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />;
export const IconTicket   = ({ size }) => <Icon size={size} d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V9Z M9 7v10" />;
export const IconUsers    = ({ size }) => <Icon size={size} d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8" />;
export const IconBell     = ({ size }) => <Icon size={size} d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 0 0-5-5.9V4a1 1 0 1 0-2 0v1.1A6 6 0 0 0 6 11v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0" />;
export const IconStore    = ({ size }) => <Icon size={size} d="M3 9 4 4h16l1 5M4 9v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M9 21v-6h6v6" />;
export const IconTruck    = ({ size }) => <Icon size={size} d="M1 3h15v13H1V3Zm15 5h4l3 3v5h-7V8ZM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm13 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />;
export const IconPin      = ({ size }) => <Icon size={size} d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0ZM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />;
export const IconReceipt  = ({ size }) => <Icon size={size} d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z M8 7h8M8 11h8M8 15h5" />;
export const IconShare    = ({ size }) => <Icon size={size} d="M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm2.6-4.5 6.8-3.9M8.6 13.4l6.8 3.9" />;
export const IconChart    = ({ size }) => <Icon size={size} d="M3 3v18h18M7 16V10M12 16V7M17 16v-4" />;
export const IconMail     = ({ size }) => <Icon size={size} d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 0 9 7 9-7" />;
export const IconDisk     = ({ size }) => <Icon size={size} d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z M17 21v-8H7v8M7 3v5h8" />;
export const IconLock     = ({ size }) => <Icon size={size} d="M5 11h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0V7a5 5 0 0 1 10 0v4" />;
export const IconAlert    = ({ size }) => <Icon size={size} d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9v4M12 17h.01" />;
