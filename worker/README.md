# Thông báo Pocket Space

Trên iPhone chạy iOS 16.4 trở lên, mở Pocket Space từ biểu tượng trên Màn hình chính. Vào **Menu → Thông báo**, chọn hồ sơ nhận trên máy này rồi bấm **Bật thông báo**. Mỗi máy có giờ nhắc và hồ sơ độc lập với nhân vật đang xem. Thông báo tin nhắn mặc định ẩn nội dung. Phòng chung chỉ chọn hồ sơ, không xác thực danh tính.

- Khi đã nối máy chủ, **Tạo thông báo ngay** gửi qua Web Push. **Thử sau 1 phút** chờ lần quét đầu tiên sau 60 giây. Có thể khóa máy để kiểm tra. Hai phép thử bỏ qua giờ yên lặng.
- Cả hai nút thử chỉ hoạt động khi đã cấu hình Cloudflare Worker và đăng ký thiết bị thành công. Không có cơ chế gửi thử cục bộ.
- Khi gửi tin thành công, ứng dụng báo mã người nhận cho Worker. Worker kiểm tra tin chưa đọc trên Firestore. Nhịp quét mỗi phút dự phòng nếu mất kết nối. Nhấn thông báo mở đúng hồ sơ và cuộc trò chuyện.
- Worker sử dụng giờ Hà Nội. D1 lưu đăng ký thiết bị, tùy chọn, lịch thử và các mốc chống gửi trùng. Không lưu nội dung tin nhắn hay ghi chú vào D1. Khi tắt thông báo trong ứng dụng, Worker xóa đăng ký máy đó.

## Thời tiết trước giờ đi làm

Trong **Menu → Thông báo → Nhắc thông minh**, bật **Thời tiết trước giờ đi làm**, chọn từ một đến ba giờ bắt đầu mỗi ngày rồi lưu. Mục này mặc định tắt. Ví dụ, với ca 13h, thiết bị nhận lời nhắc lúc 12h theo giờ Việt Nam. Bản xem trước trong cài đặt dùng số liệu minh họa. Chạm lời nhắc thật để mở bảng thời tiết.

Worker chỉ lấy dự báo Hà Nội từ [Open-Meteo](https://open-meteo.com/en/docs) và [CAMS qua Open-Meteo](https://open-meteo.com/en/docs/air-quality-api) khi đến giờ nhắc. Gợi ý trang phục dựa vào nhiệt độ cảm nhận, gió, mưa và UV. Ca chiều có thể kèm dự báo lúc 19h nếu trời trở lạnh. Khi bụi mịn ở mức đỏ, lời nhắc gợi ý cân nhắc [khẩu trang lọc hạt vừa khít](https://www.who.int/news-room/questions-and-answers/item/air-pollution-personal-interventions-and-risk-communication). Nếu thiếu PM2.5 thì bỏ phần bụi mịn.

Giờ yên lặng vẫn áp dụng. Lời nhắc thời tiết thay cho nhắc đổi hoạt động trùng giờ. Nếu thiếu nhiệt độ, Worker thử lại trong hai phút rồi giữ lời nhắc đổi hoạt động nếu đến hạn. Mỗi máy giữ lịch riêng. D1 chỉ bổ sung giờ đi làm vào tùy chọn và mốc nhắc gần nhất vào lịch sử gửi.

## Triển khai

Chạy tại thư mục gốc bằng PowerShell với Node 24. Máy triển khai cần giữ khóa VAPID gốc trong thư mục **worker/.secrets** nằm ngoài Git. Không chạy lại bước tạo khóa cho bản đang sử dụng. Với dự án mới hoàn toàn, chạy `node worker/init-keys.mjs` một lần rồi đặt khóa công khai trong `game/pushConfig.js` và `worker/wrangler.jsonc`. Tuyệt đối không đưa tệp vapid.json lên Pages.

```powershell
npm ci
npm ci --prefix worker --ignore-scripts
node --test
node --test worker/check.mjs
./worker/deploy.ps1 -DryRun
npm exec --yes --package=wrangler@4.177.0 -- wrangler login --device --browser=false --scopes account:read user:read workers_scripts:write d1:write
./worker/deploy.ps1
```

Bước cuối sử dụng D1 pocket-space-notifications, tạo các bảng nếu thiếu, triển khai Worker và kiểm tra /health trước khi ghi URL vào client và đóng gói lại. Sau đó kiểm tra thay đổi, đẩy bản build lên GitHub Pages và mở lại ứng dụng. Giữ nguyên địa chỉ Pages và manifest để cập nhật trên biểu tượng đã cài. Nếu chưa đăng ký tên miền workers.dev thì cần kích hoạt tên miền đó trong Cloudflare Workers.

Chỉ kiểm tra hiển thị trên máy hoặc câu trả lời thành công của dịch vụ đẩy chưa đủ để xác nhận nhận tin ngoài ứng dụng. Để kiểm tra phiên bản thật, hẹn thử, khóa màn hình rồi xác nhận thông báo đến. Cuối cùng gửi một tin từ máy còn lại ngoài giờ yên lặng và chạm vào thông báo.
