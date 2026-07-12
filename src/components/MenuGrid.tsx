import React from 'react';
import { MenuItem } from '../types';

interface MenuGridProps {
  items: MenuItem[];
}

/**
 * Lưới chức năng – phiên bản hiện đại:
 * - Ô icon 48px, nền pastel bo tròn theo màu chức năng (item.color, ví dụ 'bg-blue-100').
 * - Icon dùng chính tông màu đó ở sắc độ 600.
 * - Bo góc lớn, đổ bóng nhẹ, có phản hồi khi chạm (active:scale-95).
 * - 3 cột trên điện thoại, giãn dần trên máy tính bảng / desktop.
 * KHÔNG đổi cấu trúc dữ liệu MenuItem, nên App.tsx giữ nguyên menuItems.
 */
const MenuGrid: React.FC<MenuGridProps> = ({ items }) => {
  return (
    <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
      {items.map((item) => {
        const iconColor = item.color.replace('bg-', 'text-').replace('100', '600');
        const iconColorStyle = item.iconColor ? (item.iconColor.startsWith('#') ? { color: item.iconColor } : undefined) : undefined;
        const iconColorClass = item.iconColor && !item.iconColor.startsWith('#') ? item.iconColor : (!item.iconColor ? iconColor : '');
        
        const textColorStyle = item.textColor ? (item.textColor.startsWith('#') ? { color: item.textColor } : undefined) : undefined;
        const textColorClass = item.textColor && !item.textColor.startsWith('#') ? item.textColor : 'text-slate-700';

        return (
          <button
            key={item.id}
            onClick={item.action}
            className="flex flex-col items-center justify-center gap-2.5 p-3.5 pt-4 bg-white rounded-[20px] shadow-[0_4px_16px_-12px_rgba(15,35,24,0.3)] border border-slate-100 active:scale-[0.93] transition-transform duration-150 hover:shadow-md hover:border-slate-200"
          >
            <div className={`w-12 h-12 rounded-[15px] flex items-center justify-center ${item.color} transition-transform duration-150 group-active:scale-110`}>
              <span className={iconColorClass} style={iconColorStyle}>{item.icon}</span>
            </div>
            <span className={`text-xs font-semibold text-center leading-tight text-pretty ${textColorClass}`} style={textColorStyle}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export default MenuGrid;
