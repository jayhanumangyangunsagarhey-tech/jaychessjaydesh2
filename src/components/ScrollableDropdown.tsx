import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface ScrollableDropdownOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  group?: string;
  swatch?: string;
}

export interface ScrollableDropdownProps {
  options: ScrollableDropdownOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  triggerTitle?: string;
  leadingIcon?: React.ReactNode;
  variant?: 'duo' | 'compact' | 'dark' | 'underline' | 'editorial';
  showSelectedSublabel?: boolean;
  triggerRowLayout?: 'stacked' | 'inline';
  menuWidth?: 'match' | 'wide';
  maxHeightClass?: string;
  className?: string;
  buttonClassName?: string;
  disabled?: boolean;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

export const ScrollableDropdown: React.FC<ScrollableDropdownProps> = ({
  options,
  value,
  onChange,
  ariaLabel,
  placeholder = 'Select an option',
  triggerTitle,
  leadingIcon,
  variant = 'duo',
  showSelectedSublabel = true,
  triggerRowLayout = 'stacked',
  menuWidth = 'match',
  maxHeightClass = 'max-h-64',
  className = '',
  buttonClassName = '',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const activeOptionRef = useRef<HTMLButtonElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const groupedOptions = useMemo(() => {
    const sections: Array<{ group: string | null; items: ScrollableDropdownOption[] }> = [];
    const indexByGroup = new Map<string, number>();

    for (const opt of options) {
      const groupKey = opt.group ?? '';
      const existingIdx = indexByGroup.get(groupKey);
      if (existingIdx !== undefined) {
        sections[existingIdx].items.push(opt);
      } else {
        indexByGroup.set(groupKey, sections.length);
        sections.push({ group: opt.group ?? null, items: [opt] });
      }
    }

    return sections;
  }, [options]);

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const minMenuWidth = menuWidth === 'wide' ? Math.max(rect.width, 250) : rect.width;
    const maxAllowedWidth = Math.min(minMenuWidth, window.innerWidth - 16);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < 230 && spaceAbove > spaceBelow;

    let left = rect.left;
    if (left + maxAllowedWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - maxAllowedWidth - 8);
    }

    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left,
      width: maxAllowedWidth,
      openUpward,
    });
  }, [menuWidth]);

  useEffect(() => {
    if (!open) return;
    updateCoords();

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updateCoords();
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updateCoords]);

  useEffect(() => {
    if (open && activeOptionRef.current) {
      activeOptionRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [open]);

  const baseTriggerClasses =
    variant === 'editorial'
      ? 'w-full px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#191C20] hover:bg-white dark:hover:bg-[#23272C] border border-[#E2E8F0] dark:border-[#2E3238] hover:border-[#CBD5E1] dark:hover:border-[#475569] text-[12.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-emerald-500/45 flex items-center justify-between gap-2 text-left cursor-pointer transition-[background-color,border-color] duration-150'
      : variant === 'underline'
        ? 'w-full border-b border-[#D6DCE2] focus:border-[#4D5A56] py-1.5 text-sm font-bold text-[#1E293B] bg-transparent outline-none transition-colors flex items-center justify-between gap-2 text-left cursor-pointer'
        : variant === 'dark'
          ? 'w-full px-3 py-2 rounded-lg bg-[#121419] border border-white/[0.12] hover:border-white/25 text-xs font-medium text-white focus:outline-none focus:border-white/30 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors'
          : variant === 'compact'
            ? 'w-full bg-[#F4F6F8] dark:bg-[#131F24] hover:border-[#1CB0F6]/70 border-2 border-[#DCE2E8] dark:border-[#2A3F4B] rounded-xl px-2.5 py-1.5 text-xs font-extrabold text-[#1E293B] dark:text-[#F1F5F9] focus:outline-none focus:border-[#1CB0F6] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors'
            : 'duo-btn duo-btn-slate w-full px-3.5 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 cursor-pointer';

  const isForceDarkMenu = variant === 'dark';
  const isEditorial = variant === 'editorial';

  const menuClasses = isForceDarkMenu
    ? 'bg-[#171A21] border border-white/15 text-white shadow-2xl'
    : isEditorial
      ? 'bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] text-[#0F172A] dark:text-[#F1F5F9] shadow-[0_12px_32px_-8px_rgba(15,23,42,0.16)]'
      : variant === 'underline'
        ? 'bg-white border-2 border-[#DCE2E8] text-[#1E293B] shadow-2xl'
        : 'bg-white dark:bg-[#182630] border-2 border-[#DCE2E8] dark:border-[#293B47] text-[#1E293B] dark:text-[#F1F5F9] shadow-2xl';

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || triggerTitle || placeholder}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        className={`${baseTriggerClasses} ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${buttonClassName}`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {leadingIcon && <span className="shrink-0">{leadingIcon}</span>}
          {selectedOption?.swatch && (
            <span
              className="w-3.5 h-3.5 rounded-sm border border-black/15 shrink-0"
              style={{ backgroundColor: selectedOption.swatch }}
              aria-hidden="true"
            />
          )}
          {triggerRowLayout === 'inline' ? (
            <div className="flex items-center justify-between gap-2 min-w-0 flex-1">
              <span className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap shrink-0">
                {triggerTitle || placeholder}
              </span>
              <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                {selectedOption ? selectedOption.label : placeholder}
              </span>
            </div>
          ) : (
            <div className="min-w-0 flex-1">
              {triggerTitle && (
                <div className="text-[10.5px] font-bold text-[#64748B] dark:text-[#94A3B8] leading-tight">
                  {triggerTitle}
                </div>
              )}
              <div
                className={`truncate leading-tight ${
                  isEditorial
                    ? 'font-medium text-xs'
                    : 'font-display font-extrabold text-xs sm:text-[12.5px]'
                }`}
              >
                {selectedOption ? selectedOption.label : placeholder}
              </div>
              {showSelectedSublabel && triggerTitle && selectedOption?.sublabel && (
                <div className="text-[10.5px] font-mono font-bold text-[#1CB0F6] truncate mt-0.5">
                  {selectedOption.sublabel}
                </div>
              )}
            </div>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
            variant === 'underline'
              ? 'text-[#64748B]'
              : variant === 'dark'
                ? 'text-slate-400'
                : 'text-[#64748B] dark:text-[#94A3B8]'
          } ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel || triggerTitle || 'Options'}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
              zIndex: 9999,
            }}
            className={`rounded-2xl overflow-hidden ${menuClasses}`}
          >
            <div
              className={`${maxHeightClass} overflow-y-auto overscroll-contain p-1.5 space-y-1 [scrollbar-width:thin]`}
            >
              {groupedOptions.map((section) => (
                <div key={section.group ?? '__default'} className="space-y-0.5">
                  {section.group && (
                    <div
                      className={`sticky top-0 z-10 px-2.5 py-1 text-[10px] font-display font-black uppercase tracking-wider ${
                        isForceDarkMenu
                          ? 'bg-[#171A21] text-slate-400'
                          : variant === 'underline'
                            ? 'bg-white text-[#64748B]'
                            : 'bg-white dark:bg-[#182630] text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      {section.group}
                    </div>
                  )}

                  {section.items.map((opt) => {
                    const active = opt.value === value;
                    const itemStyle = active
                      ? isForceDarkMenu
                        ? 'bg-[#1CB0F6]/20 text-white border-[#1CB0F6]/50'
                        : isEditorial
                          ? 'bg-[rgba(16,185,129,0.08)] dark:bg-[rgba(16,185,129,0.14)] text-[#0F172A] dark:text-white border-[#10B981]/40'
                          : variant === 'underline'
                            ? 'bg-[#E8F7FE] text-[#0E7EB5] border-[#1CB0F6]/50'
                            : 'bg-[#E8F7FE] dark:bg-[#1CB0F6]/20 text-[#0E7EB5] dark:text-white border-[#1CB0F6]/55'
                      : isForceDarkMenu
                        ? 'border-transparent text-slate-200 hover:bg-white/[0.06]'
                        : isEditorial
                          ? 'border-transparent text-[#0F172A] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#2A2E35]'
                          : variant === 'underline'
                            ? 'border-transparent text-[#1E293B] hover:bg-[#F4F6F8]'
                            : 'border-transparent text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#F4F6F8] dark:hover:bg-[#223440]';

                    return (
                      <button
                        key={opt.value}
                        ref={active ? activeOptionRef : undefined}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${itemStyle}`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {opt.swatch && (
                            <span
                              className="w-3.5 h-3.5 rounded-sm border border-black/15 shrink-0"
                              style={{ backgroundColor: opt.swatch }}
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-display font-extrabold truncate">
                              {opt.label}
                            </div>
                            {opt.sublabel && (
                              <div
                                className={`text-[10.5px] font-mono font-bold truncate ${
                                  isForceDarkMenu
                                    ? 'text-slate-400'
                                    : 'text-[#64748B] dark:text-[#94A3B8]'
                                }`}
                              >
                                {opt.sublabel}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {opt.badge && (
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono tabular-nums ${
                                isEditorial
                                  ? active
                                    ? 'bg-emerald-500/10 text-[#047857] dark:text-[#34D399] font-semibold'
                                    : 'bg-[#F1F5F9] dark:bg-[#191C20] text-[#475569] dark:text-[#94A3B8] font-medium'
                                  : isForceDarkMenu
                                    ? 'bg-white/10 text-slate-200 font-black'
                                    : variant === 'underline'
                                      ? 'bg-[#F1F5F9] text-[#475569] font-black'
                                      : 'bg-[#F1F5F9] dark:bg-[#101920] text-[#475569] dark:text-[#CBD5E1] font-black'
                              }`}
                            >
                              {opt.badge}
                            </span>
                          )}
                          {active && (
                            <Check
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isEditorial ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#1CB0F6]'
                              }`}
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
