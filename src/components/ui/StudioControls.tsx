import type { CSSProperties } from 'react';

export interface StudioSliderProps {
  label: string;
  value: number;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  defaultValue?: number;
  highlightRange?: [number, number];
  hint?: string;
  disabled?: boolean;
}

/**
 * Minimal studio range slider with filled track, tabular-nums readout,
 * and optional double-click reset to a default value.
 */
export function StudioSlider({
  label,
  value,
  valueDisplay,
  min,
  max,
  step,
  onChange,
  defaultValue,
  highlightRange,
  hint,
  disabled = false,
}: StudioSliderProps) {
  const span = max - min;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;
  const canReset =
    defaultValue !== undefined && Math.abs(value - defaultValue) > step * 0.25;

  const leftPct =
    highlightRange && span > 0
      ? Math.min(100, Math.max(0, ((highlightRange[0] - min) / span) * 100))
      : 0;
  const widthPct =
    highlightRange && span > 0
      ? Math.min(100 - leftPct, Math.max(0, ((highlightRange[1] - highlightRange[0]) / span) * 100))
      : 0;

  const handleReset = () => {
    if (!disabled && defaultValue !== undefined) {
      onChange(defaultValue);
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onDoubleClick={handleReset}
          disabled={disabled || defaultValue === undefined}
          title={
            defaultValue !== undefined
              ? 'Varsayılana dönmek için çift tıklayın'
              : undefined
          }
          className="flex items-center gap-1.5 text-left font-medium text-zinc-300 transition hover:text-zinc-100 disabled:cursor-default disabled:hover:text-zinc-300"
        >
          <span>{label}</span>
          {canReset && (
            <span
              className="h-1 w-1 rounded-full bg-zinc-400"
              aria-hidden="true"
            />
          )}
        </button>
        <span
          onDoubleClick={handleReset}
          title={
            defaultValue !== undefined
              ? 'Varsayılana dönmek için çift tıklayın'
              : undefined
          }
          className="font-mono text-[11px] tabular-nums text-zinc-400 select-none"
        >
          {valueDisplay}
        </span>
      </div>

      <div className="relative flex items-center">
        {highlightRange && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-[5px] -translate-y-1/2 rounded-full bg-white/[0.08]"
            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
          />
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{ '--slider-pct': `${pct}%` } as CSSProperties}
          className="studio-slider relative z-10"
        />
      </div>

      {hint && (
        <p className="text-[10px] text-zinc-500">{hint}</p>
      )}
    </div>
  );
}

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (id: T) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

/**
 * Recessed pill bar for mutually exclusive studio options.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  size = 'sm',
}: SegmentedControlProps<T>) {
  const padClass = size === 'sm' ? 'py-1 text-[11px]' : 'py-1.5 text-xs';

  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-white/[0.06] bg-white/[0.04] p-0.5">
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.id)}
            className={`flex-1 rounded-md px-2 font-medium transition ${padClass} ${
              active
                ? 'bg-white/[0.12] text-zinc-100 shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200'
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export interface ToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/**
 * Clean studio toggle row with animated neutral pill switch.
 */
export function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: ToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-left transition hover:border-white/[0.12] hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-zinc-200">{label}</div>
        {description && (
          <div className="mt-0.5 text-[11px] text-zinc-500">{description}</div>
        )}
      </div>

      <span
        aria-hidden="true"
        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-zinc-100' : 'bg-white/[0.12]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
            checked
              ? 'translate-x-[15px] bg-zinc-950'
              : 'translate-x-[2px] bg-zinc-400'
          }`}
        />
      </span>
    </button>
  );
}

export interface ColorSwatchRowProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  ariaLabel: string;
}

/**
 * Compact color row displaying hex code and a clean square swatch trigger.
 */
export function ColorSwatchRow({
  label,
  value,
  onChange,
  ariaLabel,
}: ColorSwatchRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="font-medium text-zinc-300">{label}</span>
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] uppercase tabular-nums text-zinc-400">
          {value}
        </span>
        <label
          className="relative h-6 w-6 cursor-pointer overflow-hidden rounded-md border border-white/15 shadow-inner transition hover:border-white/30"
          style={{ backgroundColor: value }}
          aria-label={ariaLabel}
        >
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label={ariaLabel}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}
