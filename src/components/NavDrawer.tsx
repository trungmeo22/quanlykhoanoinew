import React from 'react';

interface NavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
  /** Điều hướng khi chọn 1 mục (tuỳ chọn). key: 'dashboard' | 'productivity' | 'bug' */
  onNavigate?: (key: string) => void;
}

interface NavItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  bg: string;   // nền pastel
  fg: string;   // màu icon
  danger?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    bg: 'bg-green-100', fg: 'text-green-600',
    icon: (
      <svg className="w-5.5 h-5.5" width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 5a1 1 0 011-1h5v6H4V5zm0 8h6v6H5a1 1 0 01-1-1v-5zm9 0h6v5a1 1 0 01-1 1h-5v-6zm0-9h5a1 1 0 011 1v5h-6V4z" />
      </svg>
    ),
  },
  {
    key: 'productivity',
    label: 'Dashboard năng suất',
    bg: 'bg-sky-100', fg: 'text-sky-600',
    icon: (
      <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <path d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      </svg>
    ),
  },
  {
    key: 'bug',
    label: 'Báo cáo lỗi',
    bg: 'bg-amber-100', fg: 'text-amber-600',
    icon: (
      <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 9v2m0 4h.01M5.07 19h13.86a2 2 0 001.71-3l-6.93-12a2 2 0 00-3.42 0l-6.93 12a2 2 0 001.71 3z" />
      </svg>
    ),
  },
    {
    key: 'settings',
    label: 'Cài Đặt',
    bg: 'bg-violet-100', fg: 'text-violet-600',
    icon: (
      <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    key: 'logout',
    label: 'Đăng xuất',
    bg: 'bg-red-100', fg: 'text-red-500',
    danger: true,
    icon: (
      <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
      </svg>
    ),
  },
];

/**
 * Ngăn điều hướng trượt từ trái, animation mượt.
 * Mở/đóng điều khiển bằng prop isOpen (ví dụ state menuOpen trong App.tsx).
 */
const NavDrawer: React.FC<NavDrawerProps> = ({ isOpen, onClose, onLogout, onNavigate }) => {
  const handleClick = (item: NavItem) => {
    if (item.key === 'logout') {
      onClose();
      onLogout();
      return;
    }
    onNavigate?.(item.key);
    onClose();
  };

  return (
    <>
      {/* Lớp nền mờ (scrim) */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-[70] bg-[#0f2318]/40 backdrop-blur-[2px] transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Panel */}
      <div
        className={`fixed top-0 left-0 bottom-0 z-[80] w-[300px] max-w-[82%] bg-white dark:bg-gray-800 flex flex-col rounded-r-3xl overflow-hidden shadow-2xl transition-transform duration-[420ms] [transition-timing-function:cubic-bezier(.22,1,.36,1)] ${
          isOpen ? 'translate-x-0' : '-translate-x-[102%]'
        }`}
      >
        {/* Header xanh */}
        <div className="bg-gradient-to-br from-primary-500 to-primary-700 px-[18px] py-4 flex items-center justify-between flex-shrink-0 pt-safe">
          <div className="flex items-center gap-2.5">
            <div className="w-[42px] h-[42px] rounded-[13px] bg-white/20 flex items-center justify-center">
              <svg width="23" height="23" fill="none" stroke="#fff" viewBox="0 0 24 24" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12h4l2 5 4-12 2 7h6" />
              </svg>
            </div>
            <div>
              <div className="text-base font-extrabold text-white leading-tight">Khoa Nội Tổng Hợp</div>
              <div className="text-[11px] font-semibold text-white/85 mt-0.5">Điều hướng</div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-[34px] h-[34px] rounded-[11px] bg-white/20 flex items-center justify-center flex-shrink-0 active:scale-90 transition-transform"
            aria-label="Đóng"
          >
            <svg width="19" height="19" fill="none" stroke="#fff" viewBox="0 0 24 24" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Danh sách */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-3 py-3.5 pb-safe">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mx-2 mb-2.5">Điều hướng</div>
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              onClick={() => handleClick(item)}
              className="w-full flex items-center gap-3.5 px-2.5 py-2.5 rounded-2xl active:scale-[0.985] active:bg-slate-50 transition-all mb-0.5"
            >
              <div className={`w-[42px] h-[42px] rounded-xl flex items-center justify-center flex-shrink-0 ${item.bg} ${item.fg}`}>
                {item.icon}
              </div>
              <span className={`flex-1 text-left text-sm font-semibold ${item.danger ? 'text-red-500' : 'text-slate-700 dark:text-slate-300'}`}>
                {item.label}
              </span>
              <svg width="18" height="18" fill="none" stroke="#cbd5c4" viewBox="0 0 24 24" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </>
  );
};

export default NavDrawer;
