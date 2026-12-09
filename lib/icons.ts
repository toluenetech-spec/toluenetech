import React from 'react';
import {
  Globe, Layout, PenTool, Code2, Layers, Video, BrainCircuit, Bot,
  Smartphone, Sparkles, Workflow, ShoppingCart, GraduationCap, Briefcase,
  BarChart3, Shield, MessageSquare, Search, FileText, Rocket, Zap,
  Cpu, Database, Cloud, HelpCircle, Code,
} from 'lucide-react';

/**
 * Map of icon names used by public-facing CMS content (services, solutions).
 * Only icons listed here can be resolved from CMS string names — keeping the
 * marketing-site bundle lean (avoids pulling in the full 800-icon lucide
 * namespace, which is ~150 KB gzipped). Admin UI uses lib/icons-admin which
 * has the full set.
 */
const PUBLIC_ICONS: Record<string, React.ElementType> = {
  Globe, Layout, PenTool, Code, Code2, Layers, Video,
  BrainCircuit, Bot, Smartphone, Sparkles, Workflow, ShoppingCart,
  GraduationCap, Briefcase, BarChart3, Shield, MessageSquare, Search,
  FileText, Rocket, Zap, Cpu, Database, Cloud, HelpCircle,
};

/** Resolve a Lucide icon by string name (from CMS) or pass through a component. */
export function resolveIcon(name?: string | React.ElementType): React.ElementType {
  if (typeof name !== 'string') return (name as React.ElementType) || HelpCircle;
  const pascal = name.split('-').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join('');
  return PUBLIC_ICONS[pascal] || PUBLIC_ICONS[name] || HelpCircle;
}

export const ICON_PICKER_OPTIONS = Object.keys(PUBLIC_ICONS);
