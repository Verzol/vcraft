'use client';

import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { Input, type InputProps } from '@/components/arc/input/input';

/** Arc `Input` with a show/hide button (UC-04 Data Fields: "Có nút xem/ẩn"). */
export const PasswordField = forwardRef<HTMLInputElement, Omit<InputProps, 'type'>>(
  function PasswordField({ className, ...props }, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <Input
          {...props}
          ref={ref}
          type={visible ? 'text' : 'password'}
          className={['pr-11', className].filter(Boolean).join(' ')}
        />
        {/* Sits on the input row: below the label (text-sm line + space-2), same height as the control. */}
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={visible}
          className="absolute right-1 top-[calc(var(--text-sm)*var(--leading-body)+var(--space-2))] flex h-[var(--control-height-md)] w-10 cursor-pointer items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {visible ? <EyeOff size={18} strokeWidth={1.6} /> : <Eye size={18} strokeWidth={1.6} />}
        </button>
      </div>
    );
  },
);
