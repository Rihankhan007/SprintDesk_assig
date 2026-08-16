import { IconButton, type IconName } from '@/components/ui';
import { Icon } from '@/components/ui/Icon';
import { useThemeStore, type ThemeMode } from '@/store/theme';

const meta: Record<ThemeMode, { icon: IconName; label: string; next: string }> = {
  light: { icon: 'sun', label: 'Light theme', next: 'dark' },
  dark: { icon: 'moon', label: 'Dark theme', next: 'system' },
  system: { icon: 'monitor', label: 'System theme', next: 'light' },
};

export function ThemeToggle() {
  const mode = useThemeStore((state) => state.mode);
  const cycle = useThemeStore((state) => state.cycle);
  const current = meta[mode];

  return (
    <IconButton
      icon={current.icon}
      // Names both the current state and the outcome, so the control is
      // unambiguous when read out of context.
      label={`${current.label}. Switch to ${current.next} theme`}
      onClick={cycle}
    />
  );
}

/** Segmented variant used in the dashboard preferences card. */
export function ThemeModePicker() {
  const mode = useThemeStore((state) => state.mode);
  const setMode = useThemeStore((state) => state.setMode);

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className="inline-flex rounded-lg border border-border bg-canvas p-0.5"
    >
      {(Object.keys(meta) as ThemeMode[]).map((option) => {
        const isActive = option === mode;

        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setMode(option)}
            className={
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ' +
              (isActive ? 'bg-surface text-fg shadow-card' : 'text-fg-muted hover:text-fg')
            }
          >
            <Icon name={meta[option].icon} className="text-sm" />
            {option}
          </button>
        );
      })}
    </div>
  );
}
