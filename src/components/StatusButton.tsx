import React from 'react';
import { Check, ShoppingCart, CircleDashed, Sparkles } from 'lucide-react';
import { OwnershipStatus } from '../types/iracing';

interface StatusButtonProps {
  status: OwnershipStatus;
  isBase?: boolean;
  onClick?: () => void;
  compact?: boolean;
  title?: string;
}

export const StatusButton: React.FC<StatusButtonProps> = ({
  status,
  isBase = false,
  onClick,
  compact = false,
  title,
}) => {
  if (isBase) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 text-emerald-700 dark:text-emerald-400 ${
          compact ? 'text-xs' : 'text-xs px-2.5 py-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40'
        }`}
        title={title ?? 'Contenido base gratuito incluido en iRacing'}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Incluido</span>
      </span>
    );
  }

  const config: Record<
    OwnershipStatus,
    {
      label: string;
      shortLabel: string;
      icon: React.ReactNode;
      classes: string;
    }
  > = {
    owned: {
      label: 'En garaje',
      shortLabel: 'Garaje',
      icon: <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      classes:
        'bg-emerald-50 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70 dark:hover:bg-emerald-950/80',
    },
    planned: {
      label: 'En carrito',
      shortLabel: 'Carrito',
      icon: <ShoppingCart className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      classes:
        'bg-amber-50 text-amber-800 border-amber-200/80 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70 dark:hover:bg-amber-950/80',
    },
    missing: {
      label: 'Falta',
      shortLabel: 'Falta',
      icon: <CircleDashed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
      classes:
        'bg-rose-50 text-rose-800 border-rose-200/80 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70 dark:hover:bg-rose-950/70',
    },
  };

  const current = config[status];

  return (
    <button
      type="button"
      onClick={onClick}
      title={
        title ??
        'Haz clic para cambiar estado: Falta → En carrito → En garaje'
      }
      className={`inline-flex items-center justify-center gap-1.5 border rounded-md font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E12D39] ${
        compact ? 'px-2 py-1 text-xs min-h-[28px]' : 'px-2.5 py-1.5 text-xs min-h-[32px]'
      } ${current.classes}`}
    >
      {current.icon}
      <span>{compact ? current.shortLabel : current.label}</span>
    </button>
  );
};
