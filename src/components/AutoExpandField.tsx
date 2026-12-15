import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface AutoExpandFieldProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'rows'> {
  collapsedRows?: number;
  allowNewlines?: boolean;
}

function getVerticalPaddingClass(className: string, collapsedRows: number): string {
  if (collapsedRows > 1) return '';
  if (className.includes('h-9 sm:h-10')) return 'py-[7px] sm:py-[9px] leading-5';
  if (className.includes('h-10')) return 'py-[9px] leading-5';
  if (className.includes('h-9')) return 'py-[7px] leading-5';
  if (className.includes('h-8')) return 'py-[5px] leading-5';
  return 'py-2 leading-5';
}

export const AutoExpandField = React.forwardRef<HTMLTextAreaElement, AutoExpandFieldProps>(
  function AutoExpandField(
    {
      className = '',
      collapsedRows = 1,
      allowNewlines = false,
      value,
      defaultValue,
      style,
      onFocus,
      onBlur,
      onKeyDown,
      onChange,
      ...rest
    },
    forwardedRef
  ) {
    const innerRef = useRef<HTMLTextAreaElement | null>(null);
    const baseHeightRef = useRef<number>(0);
    const [isFocused, setIsFocused] = useState(false);

    const setRefs = useCallback(
      (node: HTMLTextAreaElement | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const syncExpandedHeight = useCallback(() => {
      const el = innerRef.current;
      if (!el) return;
      if (!isFocused) {
        el.style.height = '';
        el.scrollTop = 0;
        el.scrollLeft = 0;
        baseHeightRef.current = el.offsetHeight;
        return;
      }
      const minHeight = baseHeightRef.current || (collapsedRows > 1 ? 60 : 36);
      el.style.height = 'auto';
      const border = el.offsetHeight - el.clientHeight;
      const nextHeight = Math.max(minHeight, el.scrollHeight + border);
      el.style.height = `${nextHeight}px`;
    }, [collapsedRows, isFocused]);

    useLayoutEffect(() => {
      syncExpandedHeight();
    }, [syncExpandedHeight, value, defaultValue]);

    useLayoutEffect(() => {
      if (!isFocused) return;
      const handleResize = () => syncExpandedHeight();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }, [isFocused, syncExpandedHeight]);

    const paddingClass = getVerticalPaddingClass(className, collapsedRows);

    const collapsedStyle: React.CSSProperties =
      collapsedRows === 1
        ? {
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            resize: 'none',
          }
        : {
            whiteSpace: 'pre-wrap',
            overflowWrap: 'break-word',
            overflow: 'hidden',
            resize: 'none',
          };

    const expandedStyle: React.CSSProperties = {
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
      overflowY: 'hidden',
      resize: 'none',
    };

    return (
      <textarea
        ref={setRefs}
        rows={collapsedRows}
        value={value}
        defaultValue={defaultValue}
        enterKeyHint={allowNewlines ? 'enter' : 'done'}
        onFocus={(e) => {
          if (innerRef.current && !isFocused) {
            baseHeightRef.current = innerRef.current.offsetHeight;
          }
          setIsFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (!allowNewlines && e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
          onKeyDown?.(e);
        }}
        onChange={(e) => {
          onChange?.(e);
          if (isFocused) {
            requestAnimationFrame(syncExpandedHeight);
          }
        }}
        className={`min-w-0 ${paddingClass} ${className}`}
        style={{
          ...(isFocused ? expandedStyle : collapsedStyle),
          ...style,
        }}
        {...rest}
      />
    );
  }
);
