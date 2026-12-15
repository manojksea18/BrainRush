import { Award, Brain, CalendarCheck, CalendarHeart, Flame, Footprints, Gem, Globe, LayoutGrid, Repeat, Sparkles, Star, Sun, Trophy, Zap } from "lucide-react";

const ICONS = { footprints: Footprints, repeat: Repeat, gem: Gem, sparkles: Sparkles, flame: Flame, zap: Zap, "calendar-check": CalendarCheck, "calendar-heart": CalendarHeart, star: Star, brain: Brain, trophy: Trophy, "layout-grid": LayoutGrid, sun: Sun, globe: Globe };

export function AchievementIcon({ name, className }) {
  const Icon = ICONS[name] ?? Award;
  return <Icon className={className} aria-hidden />;
}
