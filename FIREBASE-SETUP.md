# Pocket Space 3D · Firestore và GitHub Pages

Game dùng một phòng chung trên dự án Firebase [lovvers-95674](https://console.firebase.google.com/project/lovvers-95674/overview). Mở [Pocket Space](https://vuongtranvt1331-design.github.io/Lovers/) rồi chọn **Tạm dừng → Đổi nhân vật** trên từng thiết bị. Cách chơi và cài lên iPhone có trong [README](./README.md).

**Phòng không yêu cầu đăng nhập.** Người có đường dẫn có thể chọn PPA hoặc TBV, đọc và thay đổi dữ liệu chung. Chọn hồ sơ chỉ xác định người thực hiện thao tác trong giao diện. [Quy tắc Firestore](./firestore.rules) kiểm tra cấu trúc và tính nhất quán của dữ liệu, không xác minh danh tính người chơi.

## Chạy thử cách ly dữ liệu thật

Tại thư mục chứa `firebase.json`, mở hai cửa sổ dòng lệnh. Cửa sổ đầu chạy [Firestore Emulator](https://firebase.google.com/docs/emulator-suite/connect_firestore) với Firebase CLI và Java tương thích.

```sh
firebase emulators:start --only firestore --project demo-pocket-space
```

Cửa sổ thứ hai phục vụ các tệp tĩnh.

```sh
python -m http.server 8765 --bind 127.0.0.1
```

Mở **[phòng giả lập](http://127.0.0.1:8765/?emulator=1)** trong hai cửa sổ trình duyệt. Game chỉ dùng trình giả lập tại `127.0.0.1:8080` khi chạy trên `localhost` hoặc `127.0.0.1` và có `?emulator=1`. Đường dẫn mặc định và tệp khởi chạy Windows kết nối phòng thật.

1. Chọn PPA ở cửa sổ thứ nhất, TBV ở cửa sổ thứ hai. Cho PPA làm việc ở nhà và TBV chọn **Nhà → Bàn chế tạo → Hàn xì chế tạo**. Kiểm tra cả hai cửa sổ thấy cùng hoạt động.
2. Thêm một ghi chú, mở cùng sổ ở máy kia và đánh dấu hoàn thành. Thử gửi tin nhắn và xác nhận bên kia nhận được.
3. Ngắt mạng một cửa sổ, đổi hoạt động rồi kết nối lại. Phiên hợp lệ được đồng bộ theo thời gian. Một phiên cũ không ghi đè phiên mới hoặc ngày đã chốt.

Trong bản mã nguồn, dùng Node.js 22 trở lên. Chạy `npm ci`, `npm run build` và `npm test` để kiểm tra logic, cảnh 3D và bộ nhớ đệm.

## Phát hành

1. Chạy `npm run build` rồi `npm test`. Công cụ cập nhật tên tài nguyên, phiên bản và danh sách lưu đệm theo nội dung. Đưa cả thay đổi trong `app/`, `index.html` và `sw.js` vào cùng lần phát hành. Có thể dùng `npm run pack` để xuất bản ZIP chạy độc lập với công cụ dựng.
2. Nếu thay đổi dữ liệu hoặc danh mục hoạt động, kiểm tra quy tắc tương ứng. Ví dụ, `home_welding` chỉ dành cho TBV. Dùng tài khoản quản trị dự án để [triển khai quy tắc Firestore](https://firebase.google.com/docs/firestore/security/get-started) trước khi phát hành giao diện. Lệnh này thay bộ quy tắc đang dùng. Nếu dự án có ứng dụng khác, hãy hợp nhất các quy tắc cần giữ trước khi chạy.

   ```sh
   firebase deploy --only firestore:rules --project lovvers-95674
   ```

3. Đưa mã đã kiểm tra vào nhánh xuất bản của [kho Lovers](https://github.com/vuongtranvt1331-design/Lovers). Với [GitHub Pages xuất bản từ nhánh](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), vào **Settings → Pages → Deploy from a branch** và chọn `main` cùng thư mục `/(root)`.
4. Khi Pages hoàn tất, đóng các cửa sổ game cũ trên cả hai máy rồi mở lại từ đường dẫn hoặc biểu tượng đã cài. Kiểm tra đúng hồ sơ và sổ ghi chú.

## Dữ liệu giữ nguyên trên Firestore

Cập nhật mã và quy tắc không cần xóa, nhập lại hay khởi tạo lại dữ liệu. Giữ nguyên dự án, tên tài liệu và ID hoạt động để tiếp tục dùng các phiên trước.

| Đường dẫn dưới `pocket_space/` | Nội dung |
| --- | --- |
| `plant_state` | Trạng thái cây, hai hồ sơ, tin gần đây và phiên bản đồng bộ trong cùng một bản chụp. |
| `user_ppa`, `user_tbv` | Trạng thái từng người, thời điểm bắt đầu, lượt thưởng và nước trong ngày. |
| `activity_history/logs` | Nhật ký tách theo ngày Việt Nam. Phiên qua nửa đêm được phân bổ vào từng ngày. |
| `live_interactions/events` | Tin nhắn và tương tác. |
| `notes_state/days/{owner}_{YYYY-MM-DD}` | Ghi chú theo chủ sổ và ngày, thứ tự và trạng thái hoàn thành. |
| `offline_activity/events` | Kết quả đồng bộ hoạt động ngoại tuyến. |
| `diagnostics/events` | Mã sự kiện, hồ sơ, thời điểm và mã lỗi đồng bộ. |

Hai bộ nhật ký cuối chỉ cho phép đọc bằng quyền quản trị. Khi chưa có mạng, thay đổi hoạt động được lưu tạm trên thiết bị. Hãy đợi đồng bộ trước khi xóa dữ liệu trình duyệt. Nếu thiết bị báo đầy bộ nhớ, giữ cửa sổ mở cho đến khi mạng trở lại.
