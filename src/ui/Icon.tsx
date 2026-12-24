// Lucide icons, Kiln's icon set: a 2px line in the current text color, sized by the text beside them (kn-icon).
// Always decorative: every icon sits next to words that say the same thing, or in a button whose aria-label says it.
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BookOpen,
  BookOpenText,
  CalendarDays,
  Camera,
  ChartLine,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  ClipboardList,
  CloudOff,
  Clock,
  Cloud,
  CloudSnow,
  Database,
  Eye,
  EyeClosed,
  Flag,
  Flame,
  GraduationCap,
  House,
  LogOut,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  PencilLine,
  Printer,
  Snowflake,
  Strikethrough,
  Sun,
  Timer,
  TriangleAlert,
  UserRound,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const ICONS = {
  home: House,
  check: Check,
  // a question not answered yet
  'not-yet': CircleDashed,
  cross: X,
  flag: Flag,
  alert: TriangleAlert,
  strike: Strikethrough,
  clock: Clock,
  timer: Timer,
  camera: Camera,
  printer: Printer,
  // a mock exam taken on screen, as against printed
  monitor: Monitor,
  practice: BookOpenText,
  mock: ClipboardList,
  study: BookOpen,
  // Stats: answers given, and days studied
  pencil: PencilLine,
  calendar: CalendarDays,
  // the Settings pages
  user: UserRound,
  graduation: GraduationCap,
  bell: Bell,
  cloud: Cloud,
  database: Database,
  stats: ChartLine,
  lightning: Zap,
  fire: Flame,
  caret: ChevronRight,
  'chevron-down': ChevronDown,
  'arrow-up': ArrowUp,
  'arrow-down': ArrowDown,
  // a quiz or exam's full screen button, and the way back
  'full-screen': Maximize,
  'exit-full-screen': Minimize,
  // the password field's show and hide button
  eye: Eye,
  'eye-closed': EyeClosed,
  'sign-out': LogOut,
  // the header's sync status, offline
  'cloud-off': CloudOff,
  // the theme toggle
  sun: Sun,
  moon: Moon,
  // the snow button: hide it, or bring it back
  snow: Snowflake,
  'no-snow': CloudSnow,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** `filled` fills the shape in (a streak kept today, a flag that is set). */
export function Icon({ name, filled }: { name: IconName; filled?: boolean }) {
  const Glyph = ICONS[name];
  return <Glyph className="kn-icon" aria-hidden="true" focusable="false" fill={filled ? 'currentColor' : 'none'} />;
}
