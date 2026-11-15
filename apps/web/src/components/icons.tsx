import type { SVGProps } from 'react';
import paths from '@/lib/icon-paths.json';

export type IconName = keyof typeof paths;
export type IconProps = Omit<SVGProps<SVGSVGElement>, 'name' | 'children'> & { size?: number };

/** One monochrome drawing system: 24 px grid, 1.65 px strokes, no decorative fills. */
export function Icon({
  name,
  size = 24,
  className = '',
  'aria-label': label,
  'aria-labelledby': labelledBy,
  ...props
}: IconProps & { name: IconName }) {
  const hasLabel = Boolean(label || labelledBy);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`q-icon ${className}`.trim()}
      aria-hidden={hasLabel ? undefined : true}
      aria-label={label}
      aria-labelledby={labelledBy}
      role={hasLabel ? 'img' : undefined}
      focusable="false"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}

function makeIcon(name: IconName) {
  function Symbol(props: IconProps) {
    return <Icon name={name} {...props} />;
  }
  Symbol.displayName = name;
  return Symbol;
}

export const ArrowRight = makeIcon('ArrowRight');
export const ArrowRightLeft = makeIcon('ArrowRightLeft');
export const ArrowUpRight = makeIcon('ArrowUpRight');
export const BookOpen = makeIcon('BookOpen');
export const Book = makeIcon('Book');
export const CalendarDays = makeIcon('CalendarDays');
export const Camera = makeIcon('Camera');
export const CameraOff = makeIcon('CameraOff');
export const Check = makeIcon('Check');
export const CheckCircle2 = makeIcon('CheckCircle2');
export const ChevronDown = makeIcon('ChevronDown');
export const ChevronLeft = makeIcon('ChevronLeft');
export const ChevronRight = makeIcon('ChevronRight');
export const CircleAlert = makeIcon('CircleAlert');
export const Clock3 = makeIcon('Clock3');
export const Copy = makeIcon('Copy');
export const Download = makeIcon('Download');
export const FilterX = makeIcon('FilterX');
export const Flame = makeIcon('Flame');
export const Gift = makeIcon('Gift');
export const Globe2 = makeIcon('Globe2');
export const Hand = makeIcon('Hand');
export const History = makeIcon('History');
export const Info = makeIcon('Info');
export const Keyboard = makeIcon('Keyboard');
export const ListChecks = makeIcon('ListChecks');
export const LockKeyhole = makeIcon('LockKeyhole');
export const LogOut = makeIcon('LogOut');
export const Maximize2 = makeIcon('Maximize2');
export const Medal = makeIcon('Medal');
export const MessageCircle = makeIcon('MessageCircle');
export const Messages = makeIcon('Messages');
export const Pencil = makeIcon('Pencil');
export const Play = makeIcon('Play');
export const Quote = makeIcon('Quote');
export const RotateCcw = makeIcon('RotateCcw');
export const Save = makeIcon('Save');
export const ScanLine = makeIcon('ScanLine');
export const Search = makeIcon('Search');
export const Settings2 = makeIcon('Settings2');
export const ShieldCheck = makeIcon('ShieldCheck');
export const Star = makeIcon('Star');
export const Sun = makeIcon('Sun');
export const Target = makeIcon('Target');
export const Text = makeIcon('Text');
export const Trash2 = makeIcon('Trash2');
export const Trophy = makeIcon('Trophy');
export const Undo2 = makeIcon('Undo2');
export const UserRound = makeIcon('UserRound');
export const VideoOff = makeIcon('VideoOff');
export const X = makeIcon('X');
