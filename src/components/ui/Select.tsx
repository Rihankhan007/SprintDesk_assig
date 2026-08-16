import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { Field } from './Field';
import { describedBy } from './fieldStyles';
import { Icon } from './Icon';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  /** Optional secondary line, e.g. an assignee's role. */
  description?: string;
  /** Small leading colour swatch, used for priority/status options. */
  swatchClassName?: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  label: string;
  hideLabel?: boolean;
  value: T | null;
  options: ReadonlyArray<SelectOption<T>>;
  onChange: (value: T) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  containerClassName?: string;
  id?: string;
  name?: string;
}

/**
 * Custom listbox rather than a native `<select>`, so options can render
 * swatches and descriptions. It implements the ARIA combobox/listbox pattern:
 * roving `aria-activedescendant`, full keyboard support (arrows, Home/End,
 * Enter/Space, Escape, type-ahead) and a hidden native input so the value still
 * participates in form submission.
 */
export function Select<T extends string = string>({
  label,
  hideLabel,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  hint,
  error,
  required,
  disabled,
  className,
  containerClassName,
  id: providedId,
  name,
}: SelectProps<T>) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const listboxId = `${id}-listbox`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeAhead = useRef({ query: '', timer: 0 });

  const selectedIndex = useMemo(
    () => options.findIndex((option) => option.value === value),
    [options, value],
  );
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const openList = useCallback(() => {
    if (disabled) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled));
    setOpen(true);
  }, [disabled, options, selectedIndex]);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    setActiveIndex(-1);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const commit = useCallback(
    (index: number) => {
      const option = options[index];
      if (!option || option.disabled) return;
      onChange(option.value);
      close();
    },
    [close, onChange, options],
  );

  const moveActive = useCallback(
    (direction: 1 | -1) => {
      setActiveIndex((current) => {
        const total = options.length;
        if (total === 0) return -1;

        let next = current;
        for (let step = 0; step < total; step += 1) {
          next = (next + direction + total) % total;
          if (!options[next]?.disabled) return next;
        }
        return current;
      });
    },
    [options],
  );

  // Close on outside pointer down (not click, so it also handles drags).
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) close(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [close, open]);

  // Keep the active option in view during keyboard navigation.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    listRef.current
      ?.querySelector<HTMLLIElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const handleTypeAhead = useCallback(
    (character: string) => {
      window.clearTimeout(typeAhead.current.timer);
      typeAhead.current.query += character.toLowerCase();
      typeAhead.current.timer = window.setTimeout(() => {
        typeAhead.current.query = '';
      }, 600);

      const match = options.findIndex(
        (option) =>
          !option.disabled && option.label.toLowerCase().startsWith(typeAhead.current.query),
      );

      if (match >= 0) {
        setActiveIndex(match);
        if (!open) onChange(options[match]!.value);
      }
    },
    [onChange, open, options],
  );

  const onKeyDown = (event: React.KeyboardEvent) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!open) openList();
        else moveActive(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!open) openList();
        else moveActive(-1);
        break;
      case 'Home':
        if (open) {
          event.preventDefault();
          setActiveIndex(options.findIndex((option) => !option.disabled));
        }
        break;
      case 'End':
        if (open) {
          event.preventDefault();
          for (let index = options.length - 1; index >= 0; index -= 1) {
            if (!options[index]?.disabled) {
              setActiveIndex(index);
              break;
            }
          }
        }
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (open) commit(activeIndex);
        else openList();
        break;
      case 'Escape':
        if (open) {
          event.preventDefault();
          close();
        }
        break;
      case 'Tab':
        if (open) close(false);
        break;
      default:
        if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
          handleTypeAhead(event.key);
        }
    }
  };

  return (
    <Field
      id={id}
      label={label}
      hideLabel={hideLabel}
      hint={hint}
      error={error}
      required={required}
      className={containerClassName}
    >
      <div ref={containerRef} className="relative">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          aria-required={required || undefined}
          disabled={disabled}
          onClick={() => (open ? close() : openList())}
          onKeyDown={onKeyDown}
          className={cn(
            'flex h-10 w-full items-center gap-2 rounded-lg border bg-surface px-3 text-left text-sm',
            'transition-colors disabled:cursor-not-allowed disabled:bg-canvas disabled:text-fg-subtle',
            error ? 'border-danger' : 'border-border-strong',
            className,
          )}
        >
          {selected?.swatchClassName ? (
            <span
              className={cn('h-2 w-2 shrink-0 rounded-full', selected.swatchClassName)}
              aria-hidden="true"
            />
          ) : null}

          <span className={cn('flex-1 truncate', !selected && 'text-fg-subtle')}>
            {selected?.label ?? placeholder}
          </span>

          <Icon
            name="chevronDown"
            className={cn('text-base text-fg-subtle transition-transform', open && 'rotate-180')}
          />
        </button>

        {/* Keeps the value in the DOM for native form serialisation / autofill. */}
        {name ? <input type="hidden" name={name} value={value ?? ''} /> : null}

        {open ? (
          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-label={label}
            tabIndex={-1}
            className="scroll-thin absolute z-30 mt-1 max-h-60 w-full min-w-max overflow-y-auto rounded-lg border border-border bg-surface-raised p-1 shadow-popover animate-scale-in"
          >
            {options.map((option, index) => {
              const isSelected = option.value === value;
              const isActive = index === activeIndex;

              return (
                <li
                  key={option.value}
                  id={`${id}-option-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={option.disabled || undefined}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => commit(index)}
                  onMouseEnter={() => !option.disabled && setActiveIndex(index)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm',
                    isActive && 'bg-brand-50 text-brand-700',
                    option.disabled && 'cursor-not-allowed opacity-50',
                  )}
                >
                  {option.swatchClassName ? (
                    <span
                      className={cn('h-2 w-2 shrink-0 rounded-full', option.swatchClassName)}
                      aria-hidden="true"
                    />
                  ) : null}

                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{option.label}</span>
                    {option.description ? (
                      <span className="truncate text-xs text-fg-subtle">{option.description}</span>
                    ) : null}
                  </span>

                  {isSelected ? <Icon name="check" className="text-base text-brand-600" /> : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </Field>
  );
}
