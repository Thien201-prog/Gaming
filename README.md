# Blog Cá Nhân Chuyên Về Game (VI / EN)

Mã nguồn đã được tách gọn theo cấu trúc thư mục rõ ràng để bạn dễ chỉnh sửa trực tiếp hoặc đưa vào **Antigravity / VS Code**.

## Cấu trúc thư mục

```text
game_journal_src/
├── index.html          # Khung giao diện HTML chính
├── styles.css          # CSS tùy chỉnh, màu sắc, kiểu chữ & nút chuyển VI/EN
├── js/
│   ├── data.js         # Nội dung bài viết, ghi chú nhanh & từ điển dịch VI / EN
│   └── app.js          # Logic lọc, tìm kiếm, lưu bài, modal & đổi ngôn ngữ
├── assets/             # Hình ảnh bài viết (article-01..06.jpg) & chân dung (portrait.jpg)
└── README.md
```

## Cách chạy trên máy

- Mở trực tiếp `index.html` bằng trình duyệt, hoặc dùng extension **Live Server** trong VS Code / Antigravity.

## Cách chỉnh sửa nhanh

- **Thêm / sửa bài viết & bản dịch tiếng Anh**: Chỉnh trong `js/data.js` (`ARTICLES`, `QUICK_NOTES`, `I18N`).
- **Thay ảnh**: Ghi đè tệp tương ứng trong `assets/` (ví dụ `assets/portrait.jpg`).
- **Chỉnh màu nền / font chữ**: Mở `styles.css` và cấu hình `tailwind.config` ở đầu `index.html`.
 
