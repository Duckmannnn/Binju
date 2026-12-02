# Binju

Bản xem trước giao diện cho nhật ký ghi lại những cuộc gặp với động vật. Thiết kế hướng tới cảm giác mộc mạc, ấm áp và nhẹ nhàng.

## Chạy thử

Mở `index.html` trong trình duyệt, hoặc chạy máy chủ tĩnh:

```sh
python3 -m http.server 8000
```

Sau đó mở `http://localhost:8000`. Giao diện đáp ứng màn hình điện thoại và máy tính.

## Bản đầu có gì

- Màn ghi nhận ở giữa; chạm nút chụp để chọn ảnh từ camera hoặc thư viện, đặt tên và lưu cuộc gặp.
- Vuốt xuống ở màn giữa hoặc chạm biểu tượng album để xem ảnh đã lưu.
- Vuốt ngang để sang nhật ký dạng lịch bên trái hoặc màn trò chuyện bên phải.
- Dữ liệu cuộc gặp lưu cục bộ trong trình duyệt bằng `localStorage`.

Đây là bản giao diện. Chat chỉ là bản xem trước cục bộ; bản đồ, tài khoản, xác minh ảnh và đồng bộ dữ liệu chưa được kết nối. Giao diện có thể làm nền để chuyển sang React Native + Expo khi xây ứng dụng điện thoại.
