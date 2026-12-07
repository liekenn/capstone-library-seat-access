import { Backpack, Ban, CalendarClock, CircleCheck, CircleHelp, Hourglass, User } from 'lucide-react';

export const STATUS_ICON = {
  AVAILABLE: CircleCheck,
  OCCUPIED: User,
  BELONGINGS_ONLY: Backpack,
  HELD: CalendarClock,
  TEMPORARILY_UNATTENDED: Hourglass,
  OUT_OF_SERVICE: Ban,
  UNKNOWN: CircleHelp,
};
