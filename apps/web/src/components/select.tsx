'use client';

import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from './icons';

type OptionProps = { value: string | number; children: ReactNode; disabled?: boolean };
function optionText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) =>
      isValidElement<{ children?: ReactNode }>(child)
        ? optionText(child.props.children)
        : String(child),
    )
    .join('');
}

/** Select-only combobox: focus stays on the trigger, options render above clipping containers. */
export function Select({
  label,
  value,
  onChange,
  disabled = false,
  children,
}: {
  label?: string;
  value: string | number;
  onChange: (value: string) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const options = Children.toArray(children)
    .filter(isValidElement<OptionProps>)
    .map((child) => ({
      value: String(child.props.value),
      label: optionText(child.props.children),
      disabled: !!child.props.disabled,
    }));
  const selected = Math.max(
    0,
    options.findIndex((option) => option.value === String(value)),
  );
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selected);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 240 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef({ text: '', time: 0 });
  const id = useId();
  const isOpen = open && !disabled;
  // Keep menus inside the modal's top layer and focus boundary.
  const portalRoot = isOpen ? (trigger.current?.closest('dialog') ?? document.body) : null;
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  useLayoutEffect(() => {
    if (!isOpen) return;
    function place() {
      const rect = trigger.current!.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const width = Math.min(Math.max(rect.width, 240), viewportWidth - 24);
      const desired = Math.min(
        menu.current ? menu.current.scrollHeight + 2 : options.length * 46 + 14,
        260,
      );
      const below = window.innerHeight - rect.bottom - 16;
      const above = rect.top - 16;
      const up = below < desired && above > below;
      const maxHeight = Math.max(60, Math.min(desired, up ? above : below));
      setPosition({
        top: up ? rect.top - maxHeight - 6 : rect.bottom + 6,
        left: Math.max(12, Math.min(rect.left, viewportWidth - width - 12)),
        width,
        maxHeight,
      });
    }
    place();
    function outside(event: Event) {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !menu.current?.contains(event.target as Node)
      )
        setOpen(false);
    }
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [isOpen, options.length, position.width]);
  useEffect(() => {
    if (isOpen)
      menu.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, isOpen]);
  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    setOpen(false);
    trigger.current?.focus();
    if (option.value !== String(value)) onChange(option.value);
  }
  return (
    <span className="custom-select">
      <button
        ref={trigger}
        id={id}
        type="button"
        className="select-trigger"
        role="combobox"
        aria-label={label}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id + '-list' : undefined}
        aria-activedescendant={isOpen ? id + '-option-' + active : undefined}
        onClick={() => {
          setActive(selected);
          setOpen(!isOpen);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Tab') {
            setOpen(false);
            return;
          }
          if (event.key === 'Escape' && isOpen) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            return;
          }
          if (['Enter', ' '].includes(event.key)) {
            event.preventDefault();
            if (isOpen) choose(active);
            else {
              setActive(selected);
              setOpen(true);
            }
            return;
          }
          if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            const enabled = options
              .map((option, index) => (option.disabled ? -1 : index))
              .filter((index) => index >= 0);
            if (!enabled.length) return;
            const current = enabled.indexOf(active);
            setActive(
              event.key === 'Home'
                ? enabled[0]
                : event.key === 'End'
                  ? enabled[enabled.length - 1]
                  : !isOpen
                    ? selected
                    : enabled[
                        (current + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) %
                          enabled.length
                      ],
            );
            setOpen(true);
            return;
          }
          if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            const now = Date.now();
            search.current = {
              text:
                (now - search.current.time < 700 ? search.current.text : '') +
                event.key.toLocaleLowerCase(),
              time: now,
            };
            const match = options.findIndex(
              (option) =>
                !option.disabled &&
                option.label.toLocaleLowerCase().startsWith(search.current.text),
            );
            if (match >= 0) {
              setActive(match);
              setOpen(true);
            }
          }
        }}
      >
        <span>{options[selected]?.label}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {portalRoot &&
        createPortal(
          <div
            ref={menu}
            id={id + '-list'}
            role="listbox"
            aria-labelledby={id}
            className="select-options"
            style={position}
            onPointerDown={(event) => event.preventDefault()}
          >
            {options.map((option, index) => (
              <div
                key={option.value}
                id={id + '-option-' + index}
                role="option"
                aria-selected={option.value === String(value)}
                aria-disabled={option.disabled || undefined}
                data-active={active === index}
                onPointerMove={() => {
                  if (!option.disabled) setActive(index);
                }}
                onClick={() => choose(index)}
              >
                <span>{option.label}</span>
                {option.value === String(value) && <Check size={17} aria-hidden="true" />}
              </div>
            ))}
          </div>,
          portalRoot,
        )}
    </span>
  );
}
