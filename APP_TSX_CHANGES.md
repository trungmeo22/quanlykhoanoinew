# Chỉnh sửa App.tsx (chỉ phần giao diện dashboard)

`App.tsx` rất dài (~2270 dòng) nên KHÔNG chép đè cả file. Chỉ áp 4 thay đổi nhỏ dưới đây.

---

## 1. Thêm import (đầu file, cạnh các import component khác)

```tsx
import NavDrawer from './components/NavDrawer';
```
Có thể xoá dòng `import FloatingAddButton from './components/FloatingAddButton';` (không dùng nữa).

## 2. Thêm state mở menu (trong `function App()`, cạnh các useState khác)

```tsx
const [menuOpen, setMenuOpen] = useState(false);
```

## 3. Thay TOÀN BỘ khối `<header>...</header>` hiện tại bằng khối sau

Header mới: nền xanh lá, nút Menu (chỉ icon) nằm BÊN TRÁI, tiêu đề "Khoa Nội Tổng Hợp".
Đã bỏ hiển thị tên user, chỉ báo online/offline, nút Làm mới và Đăng xuất khỏi header
(Làm mới + Đăng xuất giờ nằm trong menu / drawer).

```tsx
<header className="sticky top-0 z-30 bg-gradient-to-br from-primary-light to-primary-dark px-4 py-3 pt-safe shadow-md">
  <div className="flex items-center gap-3">
    {/* Nút Menu – chỉ icon, bên trái */}
    <button
      onClick={() => setMenuOpen(true)}
      className="w-11 h-11 flex-shrink-0 bg-white/20 text-white rounded-2xl flex items-center justify-center active:scale-90 transition-transform"
      aria-label="Menu"
    >
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.3} d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    </button>

    {/* Logo + tiêu đề */}
    <div className="flex items-center gap-2.5">
      <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
        <svg className="w-6 h-6" fill="none" stroke="#fff" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M3 12h4l2 5 4-12 2 7h6" />
        </svg>
      </div>
      <h1 className="text-lg font-extrabold text-white leading-tight">Khoa Nội<br/>Tổng Hợp</h1>
    </div>

    {/* Chỉ báo online/offline – tuỳ chọn, có thể bỏ */}
    <div className="ml-auto">
      {isOnline ? (
        <span className="flex items-center gap-1.5 bg-white/20 text-white px-3 py-1.5 rounded-xl text-xs font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" /> Online
        </span>
      ) : (
        <span className="flex items-center gap-1.5 bg-white/20 text-white/90 px-3 py-1.5 rounded-xl text-xs font-bold">
          <span className="w-2 h-2 rounded-full bg-amber-300" /> Offline
        </span>
      )}
    </div>
  </div>
</header>
```

> Ghi chú: header cũ dùng `handleRefresh` và `handleLogout`. Hai hàm này VẪN GIỮ NGUYÊN
> trong App.tsx – `handleLogout` được truyền vào `<NavDrawer>` ở bước 4; `handleRefresh`
> có thể gắn vào một mục trong drawer hoặc giữ để dùng nơi khác.

## 4. Bỏ nút nổi + gắn NavDrawer

Tìm và XOÁ dòng:

```tsx
<FloatingAddButton onClick={() => setActiveModal('MENU')} />
```

Ngay sau `</header>` (hoặc cạnh nơi vừa xoá FloatingAddButton, miễn là trong JSX gốc trả về),
thêm:

```tsx
<NavDrawer
  isOpen={menuOpen}
  onClose={() => setMenuOpen(false)}
  onLogout={handleLogout}
  onNavigate={(key) => {
    // TODO: điều hướng theo key: 'dashboard' | 'productivity' | 'bug'
    // ví dụ: if (key === 'productivity') setActiveModal(...)
  }}
/>
```

---

## Tệp kèm theo (thay thẳng vào repo)

- `index.html` → thay file gốc (đổi màu chủ đạo sang xanh lá + font Plus Jakarta Sans).
- `components/MenuGrid.tsx` → thay file gốc (ô icon pastel bo tròn, phản hồi chạm, 3 cột).
- `components/NavDrawer.tsx` → file MỚI.

Sau khi áp xong, `npm run dev` là chạy được ngay, không cần thêm thư viện.
