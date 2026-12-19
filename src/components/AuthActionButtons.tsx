import React from 'react';

interface AuthActionButtonsProps {
  onOpenLogin: () => void;
  onOpenSignup: () => void;
  compact?: boolean;
  fullWidth?: boolean;
}

export const AuthActionButtons: React.FC<AuthActionButtonsProps> = ({
  onOpenLogin,
  onOpenSignup,
  compact = false,
  fullWidth = false,
}) => {
  const sizeCls = compact
    ? 'px-3 py-1.5 text-xs rounded-xl'
    : 'px-5 py-2.5 text-sm rounded-2xl';

  return (
    <div className={`flex items-center gap-2 ${fullWidth ? 'w-full' : ''}`}>
      <button
        type="button"
        onClick={onOpenLogin}
        className={`${sizeCls} ${
          fullWidth ? 'flex-1' : ''
        } bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#191A2E] font-display font-black tracking-tight transition-colors cursor-pointer whitespace-nowrap`}
      >
        Log In
      </button>
      <button
        type="button"
        onClick={onOpenSignup}
        className={`${sizeCls} ${
          fullWidth ? 'flex-1' : ''
        } bg-[#191A2E] hover:bg-[#252745] text-[#F8FAFC] font-display font-black tracking-tight transition-colors cursor-pointer whitespace-nowrap shadow-sm`}
      >
        Sign Up
      </button>
    </div>
  );
};
