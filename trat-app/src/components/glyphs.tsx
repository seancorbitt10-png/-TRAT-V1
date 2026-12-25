// The menu's own icons, drawn after Sean's picture: 24 by 24, a 2.1 line, round ends.
import type { ReactNode } from 'react';

export type IconProps = { size?: number; className?: string };
const make = (body: ReactNode, sw = 2.1) => ({ size = 24, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden focusable="false">{body}</svg>
);
export const HomeIcon = make(<><path d="M10.6 1.7a2.2 2.2 0 0 1 2.8 0l7.7 6a2.7 2.7 0 0 1 1 2.1V19.3a3.2 3.2 0 0 1-3.2 3.2H5.1a3.2 3.2 0 0 1-3.2-3.2V9.8a2.7 2.7 0 0 1 1-2.1z" /><path d="M8.9 18.6v-3.4a3.1 3.1 0 0 1 6.2 0v3.4" /></>);
export const StoreIcon = make(<><path d="M10.3 1.6H7a4 4 0 0 0-3.8 2.7L1.9 8a2.6 2.6 0 0 0 1 2.9V18.6a3.8 3.8 0 0 0 3.8 3.8h10.6a3.8 3.8 0 0 0 3.8-3.8V10.9a2.6 2.6 0 0 0 1-2.9l-1.3-3.7A4 4 0 0 0 17 1.6h-3.3" /><path d="M5.3 9.1h13.4M9.2 18.3l1.5-3.7a1.45 1.45 0 0 1 2.6 0l1.5 3.7" /></>);
export const SearchIcon = make(<><circle cx="10.8" cy="10.8" r="8.9" /><path d="m17.4 17.4 4.9 4.9M7 11.3a4 4 0 0 1 3.6-4" /></>);
export const PersonIcon = make(<><circle cx="12" cy="6.9" r="5.4" /><path d="M8.3 11.5C4.6 12.3 1.8 15 1.8 18.3c0 2.7 1.9 4.2 4.4 4.2h11.6c2.5 0 4.4-1.5 4.4-4.2 0-3.3-2.8-6-6.5-6.8" /></>);
export const LeadsIcon = make(<><rect x="1.7" y="2.3" width="20.6" height="19.8" rx="4.4" /><path d="M2 13.4h4.5a1.7 1.7 0 0 1 1.500.9l.5 1a1.7 1.7 0 0 0 1.500.9h4a1.7 1.7 0 0 0 1.5-.9l.5-1a1.7 1.7 0 0 1 1.5-.9H22" /></>);
export const ChartIcon = make(<><path d="M1.9 1.6v17a3.7 3.7 0 0 0 3.7 3.7h14.2a2.4 2.4 0 0 0 2.4-2.4" /><path d="M7.6 12.2v5.3M12.8 4.5v13M18 9v8.5" /></>, 2.3);
export const ShieldIcon = make(<><path d="M12 1.5c2.6 1.9 5.6 2.9 9 3v6.6c0 5.4-3.6 9.5-9 11.4-5.4-1.9-9-6-9-11.4V4.5c3.4-.1 6.4-1.1 9-3z" /><path d="m8.3 12 2.7 2.7 4.8-5" /></>);
export const GearIcon = make(<><path d="M9.79 1.12Q12.00 0.35 14.21 1.12C15.79 1.94 14.63 3.6 15.34 3.97Q16.27 4.6 17.29 5.09C17.96 5.52 18.82 3.69 20.32 4.65Q22.09 6.17 22.52 8.47C22.61 10.25 20.59 10.08 20.63 10.87Q20.55 12.00 20.63 13.13C20.59 13.92 22.61 13.75 22.52 15.53Q22.09 17.82 20.32 19.35C18.82 20.31 17.96 18.48 17.29 18.91Q16.28 19.4 15.34 20.03C14.63 20.4 15.79 22.06 14.21 22.88Q12.00 23.65 9.79 22.88C8.21 22.06 9.37 20.4 8.66 20.03Q7.73 19.4 6.71 18.91C6.04 18.48 5.18 20.31 3.68 19.35Q1.91 17.83 1.48 15.53C1.39 13.75 3.41 13.92 3.37 13.13Q3.45 12.00 3.37 10.87C3.41 10.08 1.39 10.25 1.48 8.47Q1.91 6.17 3.68 4.65C5.18 3.69 6.04 5.52 6.71 5.09Q7.73 4.6 8.66 3.97C9.37 3.6 8.21 1.94 9.79 1.12Z" /><circle cx="12" cy="12" r="3.9" /></>, 2.2);
export const BellIcon = make(<><path d="M12 2.1a7 7 0 0 0-7 7v3.7l-2 3.6a1.4 1.4 0 0 0 1.2 2.1h15.6a1.4 1.4 0 0 0 1.2-2.1l-2-3.6V9.1a7 7 0 0 0-7-7z" /><path d="M9.2 20.8a3 3 0 0 0 5.6 0" /></>);
export const CalendarIcon = make(<><rect x="1.7" y="3.8" width="20.6" height="18.5" rx="3.6" /><path d="M7 1.3v4.5M17 1.3v4.5M5.8 10h12.4M6 15h3.2" /></>);
export const LineIcon = make(<path d="M1.8 20.5h18.8M1.8 19.6l6.9-7.4 4.3 3.7 9-9.9" />, 2.2);
export const CandlesIcon = make(<><rect x="2" y="5" width="5" height="14" rx="1.6" /><rect x="9.5" y="8" width="5" height="6" rx="1.2" /><rect x="17" y="4" width="5" height="13" rx="1.6" /><path d="M4.5 2v3M4.5 19v3M12 3v5M12 14v4M19.5 2v2M19.5 17v4" /></>);
export const BarIcon = make(<><rect x="2" y="13" width="4.6" height="8.5" rx="2.2" /><rect x="9.7" y="2.5" width="4.6" height="19" rx="2.2" /><rect x="17.4" y="9" width="4.6" height="12.5" rx="2.2" /></>);
export const ClipIcon = make(<path d="m21.6 11.3-9.3 9.3a5.9 5.9 0 0 1-8.4-8.4l9.3-9.3a4 4 0 0 1 5.6 5.6l-9 9a1.95 1.95 0 0 1-2.8-2.8l7.7-7.7" transform="translate(-.6 .2) scale(1.04)" />, 2.3);
export const MicIcon = make(<><rect x="8.3" y="1" width="7.4" height="12.6" rx="3.7" /><path d="M4 10.4a8 8 0 0 0 16 0M12 18.5v4M8 22.7h8" /></>);
export const SendIcon = make(<path d="M3.2 3.9 6.7 12l-3.5 8.1a1 1 0 0 0 1.4 1.3L21.3 13a1.1 1.1 0 0 0 0-2L4.6 2.6a1 1 0 0 0-1.4 1.3zM6.7 12h9" />, 2.7);
export const SparkIcon = ({ size = 30, className }: IconProps) => <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden focusable="false"><path fill="currentColor" d="M12 .4c.5 0 .8.300.9.800.8 6 2.6 8.7 9.6 9.900.5.100.8.400.8.9s-.3.8-.8.9c-7 1.2-8.8 3.9-9.6 9.9-.1.5-.4.8-.9.8s-.8-.3-.9-.8c-.8-6-2.6-8.7-9.6-9.9C1 12.800.7 12.500.7 12s.3-.8.8-.9c7-1.2 8.8-3.9 9.6-9.900.1-.5.4-.8.9-.8z" /></svg>;
export const Triangle = ({ size = 18, down = false, className }: IconProps & { down?: boolean }) => <svg width={size} height={(size * 15) / 18} viewBox="0 0 18 15" className={className} style={down ? { transform: 'rotate(180deg)' } : undefined} aria-hidden focusable="false"><path fill="currentColor" d="M8.200.7a1 1 0 0 1 1.6 0l7.7 12.8a1 1 0 0 1-.8 1.5H1.3a1 1 0 0 1-.8-1.5z" /></svg>;
