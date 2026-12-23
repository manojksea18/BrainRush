import { Award, Brain, CalendarCheck, CalendarHeart, Dices, Flame, Footprints, Gem, Globe, LayoutGrid, MountainSnow, Repeat, Sparkles, Star, Sun, Trophy, Wind, Zap } from "lucide-react";

const ICONS = { footprints: Footprints, repeat: Repeat, gem: Gem, sparkles: Sparkles, flame: Flame, zap: Zap, "calendar-check": CalendarCheck, "calendar-heart": CalendarHeart, star: Star, brain: Brain, trophy: Trophy, "layout-grid": LayoutGrid, sun: Sun, globe: Globe, wind: Wind, dices: Dices, "mountain-snow": MountainSnow };

export function AchievementIcon({ name, className }) {
  const Icon = ICONS[name] ?? Award;
  return <Icon className={className} aria-hidden />;
}
