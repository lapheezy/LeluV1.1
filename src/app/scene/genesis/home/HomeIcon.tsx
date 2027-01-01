/**
 * LÉLU HOME — the small icon component used by the spatial bar and the Home.
 * Kept out of HomeModules.tsx so the bar does not statically pull the Home's
 * live hooks (executive runtime, persistence, proactive core) into the
 * interface chunk.
 */
import type { CSSProperties, ReactNode } from "react";
import {
  Activity, AppWindow, Aperture, BarChart3, Bell, BookOpen, Box, Brain, Check, ChevronDown, ChevronRight, ChevronUp,
  Circle, CircleAlert, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudOff, CloudRain, CloudSnow, CloudSun, Code2,
  Compass, Copy, Crown, Eye, EyeOff, FileText, Film, Fingerprint, Flower2, Folder, Gauge, Globe2, GripVertical, History,
  Home, Layers, Layers3, LayoutGrid, Lightbulb, Lock, LockOpen, MapPin, Maximize2, Menu, MessageCircle, Minimize2, Minus,
  Monitor, Moon, Navigation, Newspaper, Orbit, PanelBottom, PenLine, Pencil, Pin, Plus, Redo2, RotateCcw, ScrollText,
  Search, Settings, Settings2, Smartphone, Sparkles, Sun, Tablet, Undo2, UserRound, Workflow, X,
  Wand2, Palette, Type, Shuffle, Combine, GitMerge, BookMarked, NotebookPen, Flame, Droplets, Snowflake, Save, Trash2, Star,
} from "lucide-react";

const HOME_ICONS = {
  Activity, AppWindow, Aperture, BarChart3, Bell, BookOpen, Box, Brain, Check, ChevronDown, ChevronRight, ChevronUp,
  Circle, CircleAlert, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudOff, CloudRain, CloudSnow, CloudSun, Code2,
  Compass, Copy, Crown, Eye, EyeOff, FileText, Film, Fingerprint, Flower2, Folder, Gauge, Globe2, GripVertical, History,
  Home, Layers, Layers3, LayoutGrid, Lightbulb, Lock, LockOpen, MapPin, Maximize2, Menu, MessageCircle, Minimize2, Minus,
  Monitor, Moon, Navigation, Newspaper, Orbit, PanelBottom, PenLine, Pencil, Pin, Plus, Redo2, RotateCcw, ScrollText,
  Search, Settings, Settings2, Smartphone, Sparkles, Sun, Tablet, Undo2, UserRound, Workflow, X,
  Wand2, Palette, Type, Shuffle, Combine, GitMerge, BookMarked, NotebookPen, Flame, Droplets, Snowflake, Save, Trash2, Star,
} as const;

type IconName = keyof typeof HOME_ICONS;

export function HomeIcon({ name, size = 20, style }: { name: string; size?: number; style?: CSSProperties }) {
  const Icon = (HOME_ICONS[name as IconName] ?? Circle) as unknown as (props: { size?: number; style?: CSSProperties; strokeWidth?: number; "aria-hidden"?: boolean }) => ReactNode;
  return <Icon size={size} style={style} strokeWidth={1.7} aria-hidden />;
}
