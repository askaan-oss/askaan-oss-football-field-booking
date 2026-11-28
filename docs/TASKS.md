# Master Project Roadmap & Task Execution Matrix (`TASKS.md`)
> **Hệ Thống Đặt Sân Bóng Đá Đa Nền Tảng (Football Field Booking System)**  
> **Quản trị viên**: Master Orchestrator Agent (Tech Lead & Project Director)  
> **Cập nhật lần cuối**: 19/11/2026 | **Trạng thái**: Đã hoàn tất Phase 18 - 21B & UI 3.0 Swiss (Web/Mobile), Sẵn sàng cho Phase 22 (Đóng gói Release & Bàn giao)
> 
> 📁 **Tài liệu tham chiếu kiến trúc, tri thức & lộ trình hoàn thiện:**
> - [project-knowledge/README.md](file:///d:/vsXanh/football-field-booking/project-knowledge/README.md): Kho tri thức tổng hợp Single-Source-of-Truth (Inventory, Backlog, Progress)
> - [docs/00-system-features-catalog.md](file:///d:/vsXanh/football-field-booking/docs/00-system-features-catalog.md): Danh mục toàn bộ chức năng hệ thống từ Web đến Mobile App
> - [docs/01-current-state-and-mvp.md](file:///d:/vsXanh/football-field-booking/docs/01-current-state-and-mvp.md): Hiện trạng & Phạm vi MVP bàn giao
> - [docs/02-architecture.md](file:///d:/vsXanh/football-field-booking/docs/02-architecture.md): Kiến trúc hệ thống & Lược đồ CSDL chuẩn hóa
> - [docs/03-roadmap-tasks.md](file:///d:/vsXanh/football-field-booking/docs/03-roadmap-tasks.md): Bản phân rã các task 2-4 giờ theo Agile
> - [docs/04-web-e2e-testing-checklist.md](file:///d:/vsXanh/football-field-booking/docs/04-web-e2e-testing-checklist.md): Kịch bản kiểm thử toàn diện trên trình duyệt Web thật

---

## BẢNG PHÂN BỔ AGENT CHUYÊN TRÁCH
- `[@architect]`: System Architect & Data Modeler
- `[@backend]`: Backend Core & Real-time Engineer
- `[@frontend]`: Web Client & Dashboard Specialist
- `[@mobile]`: Mobile Client & Offline-Sync Specialist
- `[@qa]`: Quality Assurance & Concurrency Test Engineer

---

## 🚀 PHASE 1: CHUẨN HÓA CORE BACKEND & DATABASE

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P1-01` | **Khảo sát & Kiểm toán CSDL MySQL** | `[@architect]` | `[DONE]` | Đã đánh 2 Composite Indexes (`idx_booking_date_status`, `idx_pitch_date_status`), giải phóng 100% Full Table Scan trong MySQL. |
| `TASK-P1-02` | **Nâng cấp Khóa Pessimistic Locking chống đặt trùng** | `[@backend]` | `[DONE]` | Đã thêm `FOR UPDATE` vào truy vấn xung đột `BR-BOOKING-04` tận dụng Gap Lock trên Composite Index của InnoDB. |
| `TASK-P1-03` | **Kiểm tra & Chuẩn hóa 5 Business Rules** | `[@backend]` | `[DONE]` | Đã hoàn thiện hàm `validateBookingRules` (`BR-BOOKING-01` -> `BR-BOOKING-05`). |
| `TASK-P1-04` | **Tối ưu hóa Thuật toán Tính tiền Đa ca (30p Block)** | `[@backend]` | `[DONE]` | Thuật toán tính tiền theo từng block 30 phút, cộng dồn ca chiều + ca tối và hệ số cuối tuần đã khớp giữa Backend & Mobile. |
| `TASK-P1-05` | **Viết Unit & Integration Test cho Core Booking API** | `[@qa]` | `[DONE]` | Đã viết `scripts/test_booking_rules.js` kiểm thử tự động toàn bộ 5 quy tắc và Transaction Lock (5/5 PASS). |

---

## ⚡ PHASE 2: REAL-TIME ENGINE (WEBSOCKET / SOCKET.IO)

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P2-01` | **Thiết kế Kiến trúc Room & Event Contract** | `[@architect]` | `[DONE]` | Đã đặc tả trong `CONTRACT.md` (Channel: `pitch_channel_{date}`). |
| `TASK-P2-02` | **Cài đặt Socket.io Server trên Node.js** | `[@backend]` | `[DONE]` | Tích hợp `socket.io` vào `server.js`, cấu hình CORS, xử lý phòng theo ngày (`pitch_channel_{date}`) và nhịp tim Heartbeat. |
| `TASK-P2-03` | **Phát sóng (Broadcast) Slot Events** | `[@backend]` | `[DONE]` | Tự động emit `booking_created`, `booking_cancelled`, `check_in_success`, `pitch_status_changed` ngay khi Transaction DB commit thành công. |
| `TASK-P2-04` | **Cơ chế Tạm giữ Slot (Hold Slot Engine - TTL 5p)** | `[@backend]` | `[DONE]` | Quản lý in-memory Map cho `hold_slot` (TTL 5 phút), tự động broadcast `slot_locked` (Vàng) và `slot_unlocked` (Xanh) khi hết hạn/hủy form/ngắt kết nối. Đã test tự động 5/5 PASS. |

---

## 💻 PHASE 3: WEB CLIENT INTEGRATION & DASHBOARD

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P3-01` | **Tích hợp Socket.io Client vào Web React** | `[@frontend]` | `[DONE]` | Cài đặt `socket.io-client`, tạo `SocketContext.jsx` quản lý kết nối, tự động lắng nghe (`booking_created`, `booking_cancelled`, `slot_locked`, `slot_unlocked`) và đổi màu slot trên lưới đặt sân tức thì không cần F5. |
| `TASK-P3-02` | **Hoàn thiện Bàn Lễ Tân Desk Booking Real-time** | `[@frontend]` | `[DONE]` | Nhân viên chọn giờ và đặt cho khách tại quầy (`/bookings/desk`), giữ chỗ `holdSlot`, ô giờ trên Web và Mobile tự động chuyển màu đỏ ngay tức khắc. |
| `TASK-P3-03` | **Module Quét Mã QR Check-in qua Web Camera** | `[@frontend]` | `[DONE]` | Tích hợp `html5-qrcode` qua modal camera scanner (`QrCameraScannerModal.jsx`), nhân viên quét trực tiếp mã QR trên điện thoại khách để kích hoạt `check_in_success`. |
| `TASK-P3-04` | **Tối ưu hóa Báo cáo Doanh thu & Tỷ lệ lấp đầy** | `[@frontend]` | `[DONE]` | Thêm biểu đồ thanh tiến trình trực quan hóa tỷ lệ lấp đầy sân (Occupancy Rate) theo 4 ca và khung giờ vàng, tự động cập nhật số liệu real-time. |

---

## 📱 PHASE 4: MOBILE CLIENT INTEGRATION (FLUTTER)

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P4-01` | **Hoàn thiện UI/UX & Đồng bộ Màu sắc Light Theme** | `[@mobile]` | `[DONE]` | Đã sửa thanh 14 ngày không còn overflow, hiển thị số ngày đen đậm rõ nét, sửa lỗi tính tiền vắt qua 2 ca, khử toàn bộ chữ trắng trên nền trắng. |
| `TASK-P4-02` | **Tích hợp Socket.io Client trên Flutter** | `[@mobile]` | `[DONE]` | Cài đặt `socket_io_client: ^3.0.2`, tạo `SocketService` kết nối tới `ApiConstants.hostUrl`, tự động subscribe/leave date và cập nhật ma trận slot thời gian thực. |
| `TASK-P4-03` | **Cơ chế Snapshot State Sync khi App Resumed** | `[@mobile]` | `[DONE]` | Tích hợp `WidgetsBindingObserver` tại `BookingScreen`, `TicketDetailScreen`, `MyBookingsScreen`: khi `resumed` tự động kéo lại ma trận slot và làm mới vé điện tử QR. |
| `TASK-P4-04` | **Lưu trữ Vé Điện Tử Offline (Local Caching)** | `[@mobile]` | `[DONE]` | Tích hợp `SharedPreferences` trong `BookingProvider` lưu cache JSON vé gần nhất; khi mất mạng/ngoại tuyến tại sân vẫn mở được mã QR check-in kèm banner thông báo. |

---

## 🧪 PHASE 5: CONCURRENCY, LOAD & CROSS-PLATFORM TESTING

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P5-01` | **Kịch bản Kiểm thử Đồng thời (Concurrency Simulation Script)** | `[@qa]` | `[DONE]` | Viết script Node.js bắn 20 - 50 request cùng lúc vào cùng 1 khung giờ của 1 sân để xác thực khóa chống đặt trùng (Chỉ 1 đơn được 201, còn lại 409). |
| `TASK-P5-02` | **Kiểm thử Đồng bộ Chéo Đa Nền Tảng (Cross-Platform Flow)** | `[@qa]` | `[DONE]` | Kiểm thử luồng: Khách đặt trên Mobile $\rightarrow$ Nhân viên duyệt trên Web $\rightarrow$ Quét QR tại quầy $\rightarrow$ Mobile cập nhật vé "Đang đá". |
| `TASK-P5-03` | **Kiểm thử Tải Stress Testing (Tối thiểu 100 CCU)** | `[@qa]` | `[DONE]` | Đo đạc thời gian phản hồi của API `check-availability` khi có nhiều thiết bị cùng truy vấn vào giờ cao điểm. |
| `TASK-P5-04` | **Nghiệm thu Tổng thể Hệ thống & Bàn giao Sản phẩm** | `[@architect]` | `[DONE]` | Rà soát toàn bộ tài liệu `CONTRACT.md`, đối chiếu tiêu chuẩn nghiệm thu và đóng dự án. |

---

## 🛠️ PHASE 6: SỬA LỖI & TỐI ƯU TRẢI NGHIỆM ĐẶT SÂN (BUG FIXES & UX)

> **Mục tiêu:** Xử lý triệt để 2 lỗi thực tế người dùng phát hiện, đảm bảo trạng thái giữ chỗ (màu vàng) không bị mất khi tải lại trang web, và tối ưu thao tác chọn / hủy slot đặt sân trên Mobile App.

| Mã Task | Tên Đầu Việc | Phụ Trách | Trạng Thái | Mô Tả Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P6-01` | **Sửa lỗi mất màu Vàng (giữ chỗ) khi F5 / Làm mới lại trang Web** | `[@backend]` `[@frontend]` | `[DONE]` | **Hiện tượng lỗi:** Khi khách bấm chọn slot trên App, slot đổi sang màu Vàng và bên Web cũng hiện màu Vàng. Nhưng khi người dùng bấm F5 làm mới lại trang Web thì slot lại biến mất màu Vàng và trở về màu Xanh (trong khi trên App thì vẫn giữ).<br><br>**Giải pháp:** Nâng cấp API kiểm tra lịch (`/api/bookings/check-availability`) ở Backend để lấy thêm danh sách các slot đang được giữ chỗ tạm thời (Hold Slots trong bộ nhớ). Khi Web tải lại trang, hệ thống sẽ tự động vẽ lại màu Vàng cho những slot đang có người giữ. |
| `TASK-P6-02` | **Giới hạn chỉ chọn 1 slot và cho phép bấm lại để Hủy slot trên Mobile App** | `[@mobile]` | `[DONE]` | **Hiện tượng lỗi:**<br>1. Trên App hiện tại khách có thể bấm chọn cùng lúc nhiều slot (quy định là chỉ được chọn 1 slot duy nhất).<br>2. Khi đã chọn 1 slot rồi thì bấm lại vào chính slot đó không hủy được.<br><br>**Giải pháp:**<br>1. Khống chế logic chọn slot: Khách **chỉ được chọn duy nhất 1 khung giờ** (nếu bấm chọn ô giờ mới thì tự động bỏ chọn ô giờ trước đó).<br>2. Bật tính năng hủy chọn: Khi bấm lại vào chính slot đang chọn, App sẽ **bỏ chọn (hủy)** và gửi tín hiệu nhả slot về lại màu Xanh cho mọi người khác. |
| `TASK-P6-03` | **Chống kẹt màu Vàng & Khóa nhấp liên tục khi chọn slot nhanh (Debounce & Auto-release)** | `[@mobile]` `[@backend]` | `[DONE]` | **Hiện tượng lỗi:** Khi người dùng bấm liên tục thật nhanh vào các ô giờ khác nhau, một số ô bị kẹt thành màu Vàng ("Đang giữ chỗ"), không thể bấm vào để hủy được nữa, và khi chuyển sang chọn ô khác thì các ô bị kẹt đó vẫn không chịu mất đi.<br><br>**Giải pháp:**<br>1. **Ở App (Mobile):** Thêm cơ chế chống bấm dồn dập (Debounce / Khóa tạm thời 300ms giữa các lần bấm) để đường truyền mạng gửi tuần tự, tránh xung đột lệnh giữ/nhả slot.<br>2. **Ở Server (Backend):** Khi một thiết bị gửi lệnh giữ slot mới (`hold_slot`), Backend sẽ tự động rà soát và **hủy ngay mọi slot cũ mà chính thiết bị đó đang giữ trước đó**, đảm bảo 1 thiết bị chỉ bao giờ có tối đa 1 slot giữ chỗ trong hệ thống, dẹp bỏ triệt để hiện tượng kẹt màu vàng. |

## 🐛 PHASE 7: LỖI KHUNG GIỜ – SLOT CHỈ CHIẾM 1 Ô (08/11/2026)

> **Mô tả vấn đề:** Khi người dùng chọn một khung giờ trên App hoặc Web, hệ thống chỉ giữ (hold) đúng **1 slot 30 phút** thay vì giữ toàn bộ khung giờ theo thời lượng trận đấu đã chọn (ví dụ: 60 phút = 2 slot, 90 phút = 3 slot, 120 phút = 4 slot). Lỗi này xảy ra ở cả hai phía App và Web.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Lỗi & Cách Sửa |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P7-01` | **Lỗi: Chọn khung giờ trên App chỉ giữ được 1 slot** | `[@mobile]` `[@backend]` | `[DONE]` | **Hiện tượng:** Trên App, khi người dùng chọn thời lượng 60 phút (hoặc 90p, 120p) rồi bấm vào một khung giờ, chỉ có **1 ô 30 phút** chuyển sang màu vàng (giữ chỗ). Đáng lẽ phải giữ 2 ô (nếu 60p), 3 ô (nếu 90p), hoặc 4 ô (nếu 120p).<br>**Cần sửa:** Khi gửi `hold_slot` lên server, phải truyền cả `startTime` lẫn `endTime` (dựa theo thời lượng đã chọn) để server giữ toàn bộ các slot trong khoảng đó, không chỉ 1 slot. |
| `TASK-P7-02` | **Lỗi: Chọn khung giờ trên Web cũng chỉ giữ được 1 slot** | `[@frontend]` `[@backend]` | `[DONE]` | **Hiện tượng:** Tương tự như App — trên giao diện Web, khi nhân viên hoặc khách chọn một khung giờ, chỉ có **1 ô** được tô vàng thay vì tô hết các ô theo thời lượng trận đấu.<br>**Cần sửa:** Web client cũng cần gửi `hold_slot` kèm đầy đủ `startTime` + `endTime`. Server cần broadcast `slot_locked` cho **tất cả các slot** nằm trong khoảng thời gian đó, để cả App lẫn Web đều hiển thị đúng số ô bị giữ. |


---

## 🐛 PHASE 8: SỬA LỖI MODAL BÀN LỄ TÂN (WEB ADMIN) & NHẢ SLOT KHI GIẢM THỜI LƯỢNG (08/11/2026)

> **Mô tả vấn đề:** Tiếp nhận phản hồi thực tế từ kiểm thử hệ thống:
> 1. **Giao diện Web Admin / Nhân viên:** Khi mở bảng "Đặt Sân Tại Quầy", người dùng không bấm tắt được bảng này. Đồng thời, khi đổi sang thời lượng thuê khác (ví dụ: từ 60 phút sang 90 phút hay 120 phút) thì toàn bộ trang web bị trắng màn hình (lỗi crash giao diện).
> 2. **Trải nghiệm Khách hàng (Web & App):** Khi khách hàng ban đầu tăng thời lượng thuê lên (ví dụ: từ 60 phút lên 90 phút, giữ 3 ô vàng), sau đó đổi ý giảm thời lượng xuống (ví dụ: về lại 60 phút, chỉ còn 2 ô), thì các ô giờ bị giảm đi ở phía sau vẫn bị kẹt màu vàng (không được nhả ra màu xanh để người khác đặt).

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Lỗi & Cách Sửa Chi Tiết |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P8-01` | **Sửa lỗi Modal "Đặt Sân Tại Quầy" không tắt được và Trắng trang khi đổi thời lượng (Web Admin)** | `[@frontend]` | `[DONE]` | **Hiện tượng lỗi:**<br>1. Khi nhân viên bấm mở popup "Đặt Sân Tại Quầy" trên trang Web Quản lý, sau đó bấm nút đóng (dấu `X` hoặc nút "Hủy") thì popup không biến mất.<br>2. Khi bấm vào danh sách chọn thời lượng thuê khác (ví dụ từ 60 phút sang 90 phút hay 120 phút), toàn bộ trang web lập tức biến thành màu trắng (React bị lỗi crash component).<br><br>**Cách sửa:**<br>- Soát lại hàm đóng modal (`handleCloseDeskBooking`) trong `StaffDashboard.jsx`: đảm bảo tham số truyền vào hàm nhả slot và hàm format thời gian luôn hợp lệ, không gây lỗi logic.<br>- Soát lại hàm đổi thời lượng (`handleDeskDurationChange`): xử lý an toàn phép tính giờ kết thúc (`calculateEndTime`) và giá tiền ước tính (`deskEstimated`), ngăn chặn giá trị null/undefined gây crash màn hình, giúp việc đổi thời lượng hiển thị mượt mà. |
| `TASK-P8-02` | **Sửa lỗi slot vẫn chiếm ô vàng khi khách hàng giảm thời lượng thuê xuống** | `[@backend]` `[@frontend]` `[@mobile]` | `[DONE]` | **Hiện tượng lỗi:**<br>Khi khách hàng A chọn khung giờ và tăng thời lượng lên (ví dụ 90 phút hoặc 120 phút), hệ thống giữ đúng 3 - 4 ô màu vàng. Tuy nhiên, khi khách hàng A đổi ý giảm thời lượng xuống lại (ví dụ từ 90 phút về 60 phút - chỉ còn 2 ô), thì ô thứ 3 (và thứ 4) trước đó vẫn bị chiếm màu vàng trên màn hình của mọi người, không tự động nhả về màu xanh.<br><br>**Cách sửa:**<br>- **Phía Server (Backend):** Khi nhận sự kiện `hold_slot` mới từ cùng 1 người dùng mà giờ kết thúc ngắn hơn giờ kết thúc cũ, Server sẽ tự động tính ra các khung giờ dôi dư bị cắt bớt và phát sóng sự kiện `slot_unlocked` cho các ô đó ngay lập tức.<br>- **Phía Client (Web & App):** Khi giảm thời lượng, giao diện tự động xóa các ô vượt quá thời lượng mới ra khỏi danh sách đang chọn, cập nhật màu slot tức thì, giải phóng hoàn toàn các ô trống cho khách hàng khác đặt. |


---

## ⚙️ PHASE 9: CẤU HÌNH BIẾN MÔI TRƯỜNG (.ENV) CHO FRONTEND WEB & MOBILE APP (10/11/2026)

> **Mục tiêu dễ hiểu:** Loại bỏ hoàn toàn việc "viết cứng" (hardcode) các đường link máy chủ, địa chỉ IP (như `localhost:5000`, `10.0.2.2:5000`, `192.168.x.x`) trực tiếp trong mã nguồn. Giúp đồng nghiệp và lập trình viên dễ dàng chuyển đổi môi trường chạy (máy tính cá nhân $\longleftrightarrow$ máy ảo Android $\longleftrightarrow$ điện thoại thật qua Wi-Fi $\longleftrightarrow$ máy chủ triển khai) chỉ bằng việc sửa 1 file cấu hình `.env` duy nhất mà không cần động chạm vào code.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P9-01` | **Cấu hình file `.env` cho Frontend Web (React.js + Vite)** | `[@frontend]` | `[DONE]` | **Vấn đề trước đây:**<br>Đường dẫn API backend (`http://localhost:5000/api`) và cổng kết nối Socket đang bị ghi cứng trong code Web. Khi đổi cổng hoặc đưa lên mạng thì phải vào từng file để sửa tay.<br><br>**Cách làm dễ hiểu:**<br>1. Tạo file cấu hình `frontend/.env` và file mẫu hướng dẫn `frontend/.env.example` chứa các biến môi trường chuẩn Vite (`VITE_API_BASE_URL`, `VITE_SOCKET_URL`).<br>2. Sửa file kết nối API (`axiosClient.js`) và Socket để lấy địa chỉ từ `import.meta.env.VITE_...`, kèm giá trị dự phòng tự động (fallback) nếu chưa có file `.env`.<br>3. Đưa file `frontend/.env` vào `.gitignore` để không bị lộ thông tin riêng tư lên GitHub. |
| `TASK-P9-02` | **Tích hợp `flutter_dotenv` và cấu hình `.env` cho Mobile App (Flutter)** | `[@mobile]` | `[DONE]` | **Vấn đề trước đây:**<br>Khi test ứng dụng điện thoại, mỗi loại thiết bị lại cần một đường link IP khác nhau (máy ảo Android dùng `10.0.2.2`, máy ảo iOS dùng `localhost`, điện thoại thật qua Wi-Fi dùng `192.168.x.x`). Mỗi lần đổi thiết bị lại phải vào sửa code trong `constants.dart`.<br><br>**Cách làm dễ hiểu:**<br>1. Cài đặt thư viện `flutter_dotenv` vào `mobile_app/pubspec.yaml` và khai báo nhận file `.env` làm tài nguyên ứng dụng (asset).<br>2. Tạo file `mobile_app/.env` và file mẫu `mobile_app/.env.example` cho phép bật/tắt chế độ máy ảo hoặc điện thoại thật chỉ bằng 1 dòng cấu hình.<br>3. Khởi tạo nạp `.env` trong `main.dart` và cập nhật `constants.dart` tự động chọn đúng link API theo file cấu hình.<br>4. Đưa file `mobile_app/.env` vào `.gitignore` để bảo mật. |


---

## 🔐 PHASE 10: HỢP NHẤT GIAO DIỆN ĐĂNG NHẬP (UNIVERSAL LOGIN CHO WEB & MOBILE) (10/11/2026)

> **Mục tiêu dễ hiểu:** Thay vì chia thành 2 nơi đăng nhập riêng biệt gây nhầm lẫn (`/customer/auth` cho khách và `/login` cho nhân viên/admin), Phase 10 sẽ **gộp toàn bộ thành 1 trang Đăng nhập thông minh duy nhất**. Người dùng chỉ cần nhập Số điện thoại hoặc Tên tài khoản + Mật khẩu, hệ thống sẽ tự động nhận diện vai trò và đưa vào đúng nơi:
> - **Khách hàng:** Tự động chuyển đến trang **Đặt Sân (`/booking`)** hoặc Lịch sử vé.
> - **Nhân viên trực sân:** Tự động chuyển đến **Bàn Lễ Tân (`/staff`)**.
> - **Chủ sân (Admin):** Tự động chuyển đến **Bảng Quản Trị Hệ Thống (`/admin`)**.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P10-01` | **Hợp nhất giao diện Đăng nhập thông minh (Universal Login) trên Web** | `[@frontend]` | `[DONE]` | **Vấn đề trước đây:**<br>Trên Web có 2 trang đăng nhập riêng biệt, khách hàng và nhân viên mới hay bị vào nhầm link của nhau.<br><br>**Cách làm dễ hiểu:**<br>1. Xây dựng lại trang đăng nhập duy nhất tại đường dẫn `/login` (tự động chuyển hướng link cũ `/customer/auth` về `/login` để không bị đứt liên kết cũ).<br>2. Thiết kế 2 Tab rõ ràng: Tab "Đăng nhập" (dùng chung cho cả Khách, Nhân viên, Admin) và Tab "Đăng ký" (dành riêng cho khách hàng mới tạo tài khoản).<br>3. Sau khi bấm Đăng nhập, hệ thống tự động kiểm tra quyền (`role`) để chuyển hướng chuẩn xác: Admin $\rightarrow$ `/admin`, Staff $\rightarrow$ `/staff`, Khách $\rightarrow$ `/booking`.<br>4. Đồng bộ tất cả nút "Đăng nhập" trên thanh menu (Header) ở mọi trang về đúng 1 cổng duy nhất này. |
| `TASK-P10-02` | **Đồng bộ chuyển hướng theo vai trò (Role-based Routing) trên Mobile App** | `[@mobile]` | `[DONE]` | **Vấn đề trước đây:**<br>Trên Mobile App đã có 1 khung đăng nhập, nhưng sau khi Admin hoặc Staff đăng nhập thành công thì vẫn bị đưa vào màn hình đặt sân của khách hàng thay vì vào màn hình quản lý sân.<br><br>**Cách làm dễ hiểu:**<br>1. Tại màn hình `login_screen.dart`, sau khi đăng nhập thành công, kiểm tra vai trò của tài khoản.<br>2. Nếu là Admin hoặc Nhân viên trực sân $\rightarrow$ Tự động chuyển vào màn hình Quản lý đặt sân của Mobile (`AdminDashboardScreen`).<br>3. Nếu là Khách hàng $\rightarrow$ Giữ nguyên đưa vào màn hình Đặt sân & Lịch sử vé (`MainTabScreen`). |


---

## ⏱️ PHASE 11: TÍNH NĂNG GIA HẠN TRẬN ĐẤU (EXTEND MATCH / ĐÁ THÊM GIỜ) (10/11/2026)

> **Mục tiêu dễ hiểu:** Xử lý tình huống thực tế khi một đội bóng đang đá nhưng muốn đá thêm hiệp phụ / đá tiếp (thêm 30 phút hoặc 60 phút):
> - **Nếu khung giờ tiếp theo của sân đó đang trống:** Hệ thống cho phép bấm 1 chạm để gia hạn ngay lập tức, tự động kéo dài giờ đá, cộng thêm tiền sân vào đơn và khóa ô giờ đó lại trên toàn hệ thống (Web & App) để người khác không đặt đè vào.
> - **Nếu khung giờ tiếp theo của sân đó đã có người đặt:** Hệ thống sẽ ngăn chặn không cho gia hạn trên sân đó, đồng thời tự động tìm và gợi ý xem các sân bên cạnh có sân nào đang trống cùng giờ không để nhân viên đề xuất cho đội bóng đổi sân đá tiếp.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P11-01` | **Xây dựng API Backend kiểm tra & Gia hạn giờ đá (`/api/bookings/:id/extend`)** | `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Viết API `POST /api/bookings/:id/extend` nhận số phút muốn đá thêm (30 phút hoặc 60 phút).<br>2. Kiểm tra xem khoảng thời gian cộng thêm trên sân đó có bị ai đặt trước hoặc đang giữ chỗ hay không (dùng khóa MySQL Transaction chống trùng giờ).<br>3. Nếu trống: Cập nhật giờ kết thúc mới (`end_time`), tự động tính thêm tiền theo biểu giá ca đó và cộng vào tổng tiền đơn đặt sân.<br>4. Nếu đã có người đặt: Trả về lỗi rõ ràng và kèm theo danh sách các sân khác đang trống cùng khung giờ để gợi ý đổi sân.<br>5. Phát sóng sự kiện Socket.io thời gian thực để Web và App lập tức tô màu đỏ các ô vừa gia hạn. |
| `TASK-P11-02` | **Giao diện nút "Gia Hạn Giờ Đá" trên Web Quản trị (Bàn Lễ Tân `StaffDashboard.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Tại Bàn Lễ Tân, trên các trận đấu đang đá (`in_progress`), bổ sung nút bấm nhanh **"⚡ Gia Hạn (+30p / +60p)"**.<br>2. Bấm vào sẽ hiện popup xem trước: giờ kết thúc mới và số tiền tạm tính thêm.<br>3. Bấm xác nhận: Hệ thống gọi API gia hạn, ma trận sân đổi màu ô tiếp theo sang màu Đỏ ngay lập tức mà không cần F5.<br>4. Nếu sân bị bận: Hiển thị thông báo *"Sân này khung giờ tiếp theo đã có khách đặt"* và liệt kê nhanh các sân khác đang trống. |
| `TASK-P11-03` | **Giao diện "Gia Hạn Giờ Đá" trên Mobile App (Chi tiết vé & Màn hình Quản lý)** | `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Trên màn hình vé của khách ([`ticket_detail_screen.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/screens/ticket_detail_screen.dart)) và màn hình Quản lý của nhân viên ([`admin_bookings_screen.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/screens/admin_bookings_screen.dart)), khi trận đấu đang diễn ra, hiển thị nút **"Gia Hạn Trận Đấu"**.<br>2. Cho phép người dùng chọn gia hạn thêm 30 phút hoặc 60 phút.<br>3. Hiển thị thông báo kết quả thành công hoặc gợi ý nếu khung giờ đó đã kín sân. |


---

## ⚡ PHASE 12: ĐỒNG BỘ ĐĂNG NHẬP NHANH THÔNG MINH TRÊN TRANG CHỦ (10/11/2026)

> **Mục tiêu dễ hiểu:** Khung đăng nhập nhanh tại trang chủ ([`HomePage.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/HomePage.jsx)) trước đây chỉ dành riêng cho khách hàng nhập số điện thoại, nếu nhân viên hoặc quản trị viên gõ tài khoản nội bộ vào thì sẽ bị lỗi. Phase 12 sẽ nâng cấp khung này thành **Khung Đăng Nhập Nhanh Thông Minh (Universal Quick Login)**:
> - Người dùng có thể nhập cả Số điện thoại khách hàng hoặc Tên tài khoản quản trị (`admin`, `staff`).
> - **Nếu là Khách hàng:** Đăng nhập thành công sẽ hiện thẻ chào mừng thân thiện kèm nút *"⚽ Đặt Sân Ngay"*.
> - **Nếu là Quản trị hoặc Nhân viên:** Hệ thống tự động nhận diện quyền hạn và đưa thẳng vào trang Quản trị ([`/admin`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/AdminDashboard.jsx) hoặc [`/staff`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/StaffDashboard.jsx)) ngay lập tức.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P12-01` | **Nâng cấp khung đăng nhập nhanh trên Trang Chủ thành Universal Quick Login (`HomePage.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Đổi nhãn ô nhập tại khung Banner trang chủ thành: *"Số điện thoại hoặc Tên tài khoản"* (gợi ý: `VD: 0987654321 hoặc admin...`).<br>2. Cập nhật hàm xử lý đăng nhập (`handleAuthSubmit`): gửi cả `phone` và `username` lên API đăng nhập thông minh `/api/auth/customer/login`.<br>3. Tự động phân luồng điều hướng: Admin $\rightarrow$ `/admin`, Staff $\rightarrow$ `/staff`, Khách hàng $\rightarrow$ Lưu phiên và hiển thị thẻ chào mừng đặt sân.<br>4. Đồng bộ lưu trữ phiên làm việc đầy đủ (`token`, `customer_token`, `user`, `customer_info`) vào LocalStorage để các trang khác tự động nhận diện. |

---

## 🔑 PHASE 13: TÍNH NĂNG QUÊN MẬT KHẨU & ĐẶT LẠI MẬT KHẨU BẰNG MÃ OTP (10/11/2026)

> **Mục tiêu dễ hiểu:** Giúp người dùng khi lỡ quên mật khẩu có thể tự lấy lại mật khẩu mới nhanh chóng thông qua quy trình xác thực mã OTP 3 bước bảo mật (hoặc được nhân viên Lễ tân hỗ trợ cấp lại tại quầy).
> - **Dành cho Khách hàng:** Nhập số điện thoại $\rightarrow$ Nhận mã xác thực OTP (chế độ Mock OTP an toàn, hiển thị mã tiện lợi khi demo đồ án mà không mất phí SMS) $\rightarrow$ Nhập mật khẩu mới $\rightarrow$ Đăng nhập thành công.  
> - **Dành cho Nhân viên / Admin:** Màn hình quên mật khẩu hiển thị thông báo hướng dẫn liên hệ Chủ sân / Quản trị viên cấp cao. Đồng thời trên trang Quản trị Lễ tân bổ sung nút bấm hỗ trợ đặt lại mật khẩu nhanh cho khách.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P13-01` | **Backend: Xây dựng bộ API Quên Mật Khẩu & Xác Thực OTP (`authController.js` & `authRoutes.js`)** | `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. API `POST /api/auth/forgot-password/send-otp`: Nhận `phone`, kiểm tra tài khoản tồn tại trong bảng `customers`, tạo mã OTP ngẫu nhiên 6 chữ số (hạn 5 phút), lưu bộ nhớ tạm và trả về mã OTP phục vụ môi trường Dev/Đồ án.<br>2. API `POST /api/auth/forgot-password/verify-otp`: Kiểm tra mã OTP khách nhập có trùng khớp và còn hạn hay không.<br>3. API `POST /api/auth/forgot-password/reset`: Nhận `phone`, `otp`, `new_password`, băm mật khẩu mới bằng `bcrypt` và cập nhật vào CSDL.<br>4. API `POST /api/auth/staff-reset-customer-password`: Cho phép Nhân viên lễ tân hoặc Admin chủ động đặt lại mật khẩu về mặc định cho khách hàng khi khách yêu cầu tại quầy. |
| `TASK-P13-02` | **Frontend Web: Giao diện Modal Quên Mật Khẩu & Đổi Mật Khẩu Mới (`LoginPage.jsx` & `HomePage.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Bổ sung nút bấm nhỏ *"Quên mật khẩu?"* dưới ô nhập mật khẩu trên cả trang đăng nhập chính [`LoginPage.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/LoginPage.jsx) và khung đăng nhập nhanh [`HomePage.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/HomePage.jsx).<br>2. Xây dựng Modal quy trình 3 bước trực quan: (1) Nhập số điện thoại $\rightarrow$ (2) Nhập mã xác nhận OTP (kèm nút Sao Chép/Điền Nhanh mã Demo) $\rightarrow$ (3) Nhập mật khẩu mới & xác nhận.<br>3. Tự động chuyển về trạng thái đăng nhập và thông báo chúc mừng khi hoàn tất. |
| `TASK-P13-03` | **Mobile App Flutter: Màn hình Quên Mật Khẩu Xác Thực OTP (`forgot_password_screen.dart`)** | `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Thêm dòng chữ *"Quên mật khẩu?"* trên màn hình đăng nhập Flutter [`login_screen.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/screens/login_screen.dart).<br>2. Tạo màn hình mới `forgot_password_screen.dart`: giao diện nhập SĐT, ô nhập mã OTP 6 ô tròn hiện đại, ô nhập mật khẩu mới.<br>3. Kết nối API backend để hoàn tất quá trình đổi mật khẩu trên điện thoại di động. |

---

## ⚡ PHASE 14: THAO TÁC NHANH GIA HẠN TRÊN TRANG ADMIN & TÙY CHỌN MỞ RỘNG GIỜ ĐÁ LINH HOẠT (10/11/2026)

> **Mục tiêu dễ hiểu:** 
> 1. **Thao tác nhanh trên Trang Quản Trị Admin ([`AdminDashboard.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/AdminDashboard.jsx)):** Bổ sung nút bấm **"⏱️ Gia Hạn"** trực tiếp ngay tại bảng danh sách đơn đặt và trong hộp thoại chi tiết đơn đối với các trận đấu đang diễn ra (`checked_in`), giúp Admin xử lý ngay mà không cần phải chuyển sang trang Bàn Lễ Tân.
> 2. **Nút Mở Rộng Thời Gian Đá (Custom Duration):** Hiện tại hệ thống chỉ mới có 2 nút gợi ý cố định là `+30 phút` và `+60 phút`. Phase này sẽ bổ sung thêm **"Nút Mở Rộng / Tùy Chọn Khác"** cho phép chọn thêm các mốc dài hơn (`+90 phút`, `+120 phút`) hoặc nhập số phút tùy thích (ví dụ khách muốn đá thêm 45 phút, 90 phút...), hệ thống sẽ tự động tính lại giờ kết thúc và tiền sân chính xác.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P14-01` | **Web Frontend: Thêm nút Gia Hạn thao tác nhanh trên Trang Quản Trị Admin (`AdminDashboard.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Tại bảng danh sách đơn đặt sân trên Admin (cột Thao tác nhanh) và trong modal chi tiết đơn, khi trận đấu đang diễn ra (`checked_in`), bổ sung nút bấm nổi bật **"⏱️ Gia Hạn"**.<br>2. Mở Modal Gia Hạn đồng bộ: hiển thị thông tin sân, giờ đang đá và giờ kết thúc mới dự kiến.<br>3. Khi xác nhận gia hạn: Tự động cập nhật lại danh sách đơn và thống kê doanh thu ngay lập tức mà không cần F5 lại trang. |
| `TASK-P14-02` | **Web Frontend: Bổ sung Nút Mở Rộng giờ đá ngoài gợi ý vào Modal Gia Hạn (`StaffDashboard.jsx` & `AdminDashboard.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Trong Modal Gia Hạn, bên cạnh 2 nút gợi ý `+30 phút` và `+60 phút`, bổ sung nút **"⏱️ Mở Rộng / Tùy Chọn Khác"**.<br>2. Cho phép người dùng bấm chọn nhanh `+90 phút (1.5 tiếng)`, `+120 phút (2 tiếng)` hoặc nhập số phút tùy chỉnh bất kỳ.<br>3. Tự động tính toán giờ kết thúc mới tương ứng, tạm tính số tiền phụ thu theo số phút và kiểm tra xung đột khung giờ kế tiếp. |
| `TASK-P14-03` | **Mobile App Flutter: Đồng bộ tùy chọn Mở Rộng giờ đá vào Dialog Gia Hạn (`ticket_detail_screen.dart` & `admin_bookings_screen.dart`)** | `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Trên màn hình quản lý đơn đặt của Mobile App, bổ sung các nút chọn mốc mở rộng `+90 phút`, `+120 phút` hoặc ô nhập thời gian tùy chọn.<br>2. Tự động hiển thị giờ kết thúc mới và gọi API gia hạn đồng bộ với Web. |

---

## 🥤 PHASE 15: ADMIN TỰ TẠO & QUẢN LÝ TIỆN ÍCH DỊCH VỤ ĐA DẠNG (F&B, DỤNG CỤ, Y TẾ, TRỌNG TÀI & LIVESTREAM) (10/11/2026)

> **Mục tiêu dễ hiểu:** Nâng cấp toàn diện Quầy Nước & Dịch Vụ của hệ thống, trao toàn quyền cho Admin tự tạo và quản lý mọi mặt hàng tiện ích thể thao với 4 nhóm danh mục thực tế:
> 1. 🎽 **Dụng cụ cho thuê (Rental):** Áo bib phân đội (tính theo trận), Bóng thi đấu số 4/số 5, Giày đá banh, Găng tay thủ môn.
> 2. 🥤 **Ăn uống & Giải khát (F&B):** Nước suối đóng chai (Aquafina/Lavie 500ml), Nước điện giải Revive chanh muối/Pocari, Nước tăng lực Redbull/Monster/Sting, Mì ly trứng xúc xích, Snack khoai tây.
> 3. 🩹 **Y tế & Chăm sóc sức khỏe (Medical):** Băng keo thể thao cuốn cơ/cổ chân (cuộn 3cm, 5cm), Chai xịt lạnh giảm đau tức thì, Túi chườm đá lạnh cấp tốc.
> 4. 🏆 **Dịch vụ nhân sự & Tổ chức giải đấu (Event & Media):** Thuê trọng tài bắt chính/bắt biên, Quay phát trực tiếp Livestream có Bình luận viên (BLV) + Video Highlight sau trận, Thợ chụp ảnh thể thao (Photo match), Gói tổ chức giải đấu trọn gói (Lịch thi đấu, Cúp vô địch, Cờ lưu niệm, Huy chương).
>
> 💡 **2 Tính năng trọng tâm được chọn (A & C):**
> - **[A] Admin tự do tạo mới không giới hạn:** Tự đặt tên món, đơn giá tùy ý, tự nhập đơn vị tính linh hoạt (`chai`, `lon`, `bộ/trận`, `quả/trận`, `cuộn`, `trận`, `giờ`, `gói`...) thuộc 4 nhóm danh mục chuẩn.
> - **[C] Quản lý Chỉnh sửa & Bật/Tắt (Tạm ngưng):** Admin có thể chỉnh sửa thông tin/giá tiền và bật/tắt trạng thái (Đang bán / Tạm ngưng khi hết hàng) mà không cần xóa dịch vụ khỏi CSDL.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P15-01` | **Backend & Database: Chuẩn hóa 4 phân loại danh mục, API Sửa & Bật/Tắt dịch vụ (`serviceController.js`)** | `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Chuẩn hóa 4 mã danh mục trong CSDL: `rental` (Cho thuê dụng cụ), `fnb` (Ăn uống giải khát), `medical` (Y tế phục hồi), `event` (Nhân sự & giải đấu).<br>2. Bổ sung API `PUT /api/services/:id`: Cho phép Admin cập nhật tên món, đơn giá, danh mục, đơn vị tính.<br>3. Bổ sung API `PATCH /api/services/:id/toggle-status`: Bật/Tắt trạng thái hoạt động (`is_active: 1` hoặc `0` - tạm ngưng khi hết hàng).<br>4. Viết hàm tự động nạp dữ liệu mẫu (Seed Data) các mặt hàng thực tế nếu CSDL chưa có. |
| `TASK-P15-02` | **Web Frontend Admin: Giao diện Tự Tạo, Chỉnh Sửa & Bật/Tắt Tiện Ích (`AdminDashboard.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Tại trang Admin, nâng cấp form tạo mới: Hỗ trợ tự do nhập tên, giá, đơn vị tính tùy ý (`chai`, `lon`, `bộ/trận`, `quả/trận`, `cuộn`, `trận/giờ`, `gói`...) và chọn 4 nhóm danh mục.<br>2. Bổ sung nút bấm **"✏️ Sửa"** (mở popup chỉnh sửa thông tin món) và nút gạt/bấm **"🟢 Đang Bán / ⏸️ Tạm Ngưng"** trực tiếp trên bảng quản lý.<br>3. Bổ sung bộ lọc danh sách theo danh mục để Admin quản lý kho dịch vụ ngăn nắp. |
| `TASK-P15-03` | **Web & Mobile: Bảng Giá 4 Tab trên Trang Chủ (`HomePage.jsx`) & Menu POS Quầy Lễ Tân (`StaffDashboard.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Trên Trang Chủ [`HomePage.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/HomePage.jsx): Nâng cấp Bảng Giá Tiện Ích thành **4 Tab lọc sinh động** có icon trực quan (chỉ hiển thị các món đang bật bán).<br>2. Trên Bàn Lễ Tân [`StaffDashboard.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/StaffDashboard.jsx): Quầy POS chia 4 tab để nhân viên thêm nhanh nước, áo bib, băng keo, trọng tài vào hóa đơn đơn ca đá của khách chỉ bằng 1 cú click.<br>3. Đồng bộ hiển thị đúng tên danh mục trên Mobile App Flutter. |

---

## 🛒 PHASE 16: TÍCH HỢP CHỌN TIỆN ÍCH & DỊCH VỤ TRỰC TIẾP KHI ĐẶT SÂN ONLINE (10/11/2026)

> **Mục tiêu dễ hiểu:** 
> Giải quyết triệt để vấn đề: Trước đây khi khách đặt sân chỉ có duy nhất ô văn bản "Ghi chú" tự do, khách không biết sân có những dịch vụ gì, giá bao nhiêu và không chọn được số lượng cụ thể. 
> Phase này nâng cấp form đặt sân online thành **bộ chọn tiện ích tương tác trực quan**:
> 1. **Khách hàng tự do chọn số lượng từng món** (`[-] [Số lượng] [+]`) theo 4 nhóm danh mục (Áo bib, bóng thuê, nước suối, Revive, băng keo, thuê trọng tài...).
> 2. **Hệ thống tự động cộng dồn tiền dịch vụ vào tổng hóa đơn đặt sân** theo thời gian thực (Live Price Calculation: `Tiền Sân + Tiền Dịch Vụ = Tổng Thanh Toán`).
> 3. **Backend Transaction tự động lưu danh sách món khách chọn vào đơn đặt sân** (`booking_services`), giúp Nhân viên và Admin thấy ngay để chuẩn bị chu đáo trước khi khách đến sân thi đấu.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P16-01` | **Backend: Nâng cấp API Đặt Sân Online nhận kèm danh sách Tiện Ích (`bookingController.js`)** | `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. API `POST /api/bookings/online` nhận thêm mảng `services: [{ service_id, quantity }]`.<br>2. Trong Transaction tạo đơn: Kiểm tra tính hợp lệ của các món tiện ích (đang mở bán, giá tiền).<br>3. Tự động chèn các món đã chọn vào bảng `booking_services` gắn với mã `booking_id` vừa tạo.<br>4. Trả về chi tiết tổng tiền sân, tổng tiền dịch vụ và tổng hóa đơn hoàn chỉnh. |
| `TASK-P16-02` | **Web Frontend: Bộ Chọn Tiện Ích Động & Tính Tổng Tiền Trên Modal Đặt Sân (`CustomerBookingPage.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Tải danh sách các dịch vụ đang mở bán (`is_active = 1`) theo 4 nhóm danh mục.<br>2. Thêm khu vực chọn món trực quan ngay trong hộp thoại Đặt Sân: Mỗi món có hình/icon, tên, đơn giá và cụm nút tăng/giảm số lượng `[-] [Số lượng] [+]`.<br>3. Tự động tính toán và hiển thị minh bạch bảng giá tạm tính: `Tiền sân + Tiền tiện ích đã chọn = Tổng cộng`.<br>4. Gửi kèm danh sách món đã chọn khi bấm nút "Xác Nhận Đặt Sân". |
| `TASK-P16-03` | **Mobile App & Hiển Thị Đơn: Đồng bộ chọn dịch vụ trên Flutter (`booking_screen.dart`) & Hiển thị trên Dashboard** | `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Trên Mobile App Flutter ([`booking_screen.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/screens/booking_screen.dart)): Bổ sung mục chọn dịch vụ đính kèm với bộ đếm số lượng tương tự bản Web.<br>2. Đồng bộ hiển thị: Khi Admin hoặc Nhân viên mở chi tiết đơn đặt mới trên Web/App, hệ thống hiển thị rõ ràng danh sách các món khách đã đặt trước để chuẩn bị sẵn sàng. |

---

## 🤝 PHASE 17: SÀN GHÉP TRẬN & TÌM BẠN ĐÁ BÓNG GIAO HỮU (CỘNG ĐỒNG BÓNG ĐÁ PHỦI) (11/11/2026)

> **Mục tiêu dễ hiểu:** 
> Xây dựng mạng xã hội thể thao thu nhỏ ngay trên hệ thống, giúp các đội bóng và người chơi cá nhân giải quyết triệt để bài toán: *"Có sân nhưng không có đối thủ đá cùng"* hoặc *"Đến giờ đá mà đội bị thiếu người / thiếu thủ môn"*.
>
> ⚽ **1. Phân loại 2 Luồng Kèo Chuẩn Bóng Đá Phủi:**
> - 📌 **Luồng 1 - Tìm Đối Thủ Giao Lưu (Đội vs Đội):** Đội bóng cần tìm đội bạn so tài. Hỗ trợ 4 kiểu cưa tiền sân thực tế: `Chia đôi (50/50)`, `Thua chịu toàn bộ (100%)`, `Thua chịu phần hơn (60/40)`, `Bao sân / Đá hữu nghị (Chủ nhà bao 100%)`. Kèm phân loại trình độ: *Vui vẻ/Dưỡng sinh (không xoạc)*, *Trung bình*, *Khá*, *Bán chuyên/Phủ bụi*.
> - 📌 **Luồng 2 - Tìm Người Đá Ghép / Tuyển Quân (Cá nhân vào đội):** Dành cho đội thiếu vị trí cụ thể (*Thủ môn, Trung vệ, Tiền đạo...*) hoặc cá nhân rảnh rỗi muốn tìm đội đá ké. Hình thức: Chia tiền đầu người hoặc Miễn phí.
>
> 📍 **2. Ba Vị Trí Kích Hoạt (Touchpoints) Thông Minh:**
> - **Vị trí A (Menu chính / Bottom Nav):** Nút **"🤝 Ghép Trận / Tìm Đối"** mở Bảng tin (Feed) lướt xem các kèo nóng hổi với bộ lọc nhanh theo Ngày đá, Tên sân, Trình độ và Kèo cưa tiền.
> - **Vị trí B (Gợi ý sau khi Đặt sân thành công):** Khách vừa đặt sân xong trên Web/App, hệ thống hiện ngay nút: *"Bạn chưa có đội đá cùng? Bấm để tạo kèo tìm đối cho ca này!"* $\rightarrow$ Tự động điền Tên sân, Ngày, Giờ, có gắn huy hiệu **"✅ Sân Đã Đặt Trước"** uy tín.
> - **Vị trí C (Tab Chi tiết sân bóng):** Xem nhanh các đội đang cần đối tại chính sân bóng đó để ghép ca đá tiện lợi.
>
> 📲 **3. Kết Nối Nhanh 1-Chạm & Quản Lý Kèo Tiện Lợi:**
> - Nút **"🟢 Nhắn Zalo"** (mở trực tiếp Zalo chat hoặc quét mã QR), **"🔵 Messenger"** và **"📞 Gọi Điện Thoại"** để 2 bên tự chốt kèo nhanh chóng ngoài đời.
> - Chủ bài đăng có nút **"🔒 Đã Tìm Thấy Đối / Đóng Kèo"** để bài chuyển sang màu xám mờ, tránh bị gọi làm phiền.
> - Hệ thống tự động ẩn các bài viết đã quá giờ đá (hết hạn) và chống spam (mỗi người tối đa 3 bài/ngày).

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P17-01` | **Backend & Database: Bảng CSDL Bài Đăng Ghép Trận & Bộ API Quản Lý Kèo (`matchmakingController.js` & `matchmakingRoutes.js`)** | `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Tạo bảng CSDL `match_posts`: Lưu thông tin người đăng (`customer_id`), liên kết đơn đặt sân (`booking_id`), loại kèo (`team_vs_team` / `need_players`), ngày giờ đá, hình thức cưa tiền sân, trình độ, vị trí cần tuyển, SĐT, link Zalo/FB, trạng thái (`open`, `matched`, `expired`).<br>2. API `GET /api/matchmaking`: Lấy danh sách các kèo đang mở (`status = 'open'`), hỗ trợ lọc theo ngày, sân, loại kèo, tự động đánh dấu hết hạn nếu giờ đá đã qua.<br>3. API `POST /api/matchmaking`: Khách hàng đăng tin mới (kiểm tra giới hạn tối đa 3 bài/ngày/người). Tự động lấy dữ liệu từ đơn đặt sân nếu có truyền `booking_id`.<br>4. API `PATCH /api/matchmaking/:id/close`: Cho phép chính chủ bài đăng bấm "Đã tìm thấy đối" để đóng bài viết.<br>5. API `DELETE /api/matchmaking/:id`: Cho phép chủ bài hoặc Admin xóa bài đăng. |
| `TASK-P17-02` | **Web Frontend: Bảng Tin Ghép Kèo, Thẻ Card 1-Chạm & Modal Đăng Tin Thông Minh (`MatchmakingPage.jsx`, `Navbar.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Thêm nút **"🤝 Ghép Trận"** trên thanh điều hướng [`Navbar.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/components/Navbar.jsx).<br>2. Xây dựng trang mới `MatchmakingPage.jsx`: Giao diện Bảng Tin đẹp mắt, thanh lọc tiện lợi (Tất cả, Tìm đối thủ, Tuyển quân, Hôm nay). Thẻ Card hiển thị đầy đủ thông tin: Sân bóng, Ngày giờ, Huy hiệu trình độ, Kèo cưa tiền, các nút hành động 1-chạm: `[Nhắn Zalo]`, `[Messenger]`, `[Gọi điện]`.<br>3. Popup Đăng Tin: Form dễ dùng với các lựa chọn chia tiền, chọn trình độ. Nút *"🔒 Đã tìm thấy đối"* dành riêng cho chủ bài đăng.<br>4. Tích hợp sau khi đặt sân thành công tại [`CustomerBookingPage.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/CustomerBookingPage.jsx): Bổ sung nút bấm gợi ý *"Tạo kèo tìm đối cho ca này"* tự động điền sẵn thông tin sân và giờ đá. |
| `TASK-P17-03` | **Mobile App Flutter: Tab Ghép Trận Mạng Xã Hội, Deep Link Mở Zalo/Call & Đăng Kèo Sau Khi Đặt Sân** | `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Thêm Tab **"Ghép Trận"** (`Icons.handshake`) vào thanh BottomNavigationBar trên [`main.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/main.dart).<br>2. Màn hình `matchmaking_screen.dart`: Lướt danh sách thẻ bài đăng mượt mà, phân loại màu sắc theo trình độ (Xanh: Vui vẻ, Vàng: Khá, Đỏ: Phủi/Gắt).<br>3. Tích hợp `url_launcher`: Bấm nút Gọi $\rightarrow$ mở bàn phím cuộc gọi `tel:`; Bấm nút Zalo $\rightarrow$ mở trực tiếp app Zalo tới số điện thoại của đội trưởng.<br>4. Đồng bộ Popup chúc mừng đặt sân thành công trên [`booking_screen.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/screens/booking_screen.dart): Bấm nút tạo kèo tìm đối nhanh cho ca đá vừa đặt. |

---

## 💳 PHASE 18: TÍCH HỢP THANH TOÁN VIETQR ĐỘNG & CHUẨN HÓA PHÂN QUYỀN THIẾT BỊ (SPRINT 1)

> **Mục tiêu dễ hiểu:** 
> 1. **Nâng cấp Thanh toán VietQR Động:** Khi khách hàng đặt sân online hoặc nhân viên tạo đơn tại quầy, trên vé điện tử sẽ tự động xuất hiện **Mã VietQR chuẩn ngân hàng** (tự động điền STK chủ sân, đúng số tiền cần thanh toán và cú pháp chuyển khoản `BOOKING <ID>`). Khách chỉ cần mở App ngân hàng quét là chuyển tiền tức thì mà không sợ gõ sai số tiền hay sai nội dung.
> 2. **Chuẩn hóa phân luồng Nhân viên (Staff) trên Mobile App:** Định vị rõ ràng: Nhân viên trực quầy lễ tân (Staff) làm việc cố định trên Web Staff Dashboard máy tính. Khi tài khoản Staff đăng nhập vào Mobile App, hệ thống sẽ hiện thông báo hướng dẫn sử dụng phiên bản Web kèm nút Đăng xuất an toàn, tránh xung đột quyền hạn trên điện thoại.
> 3. **Tinh chỉnh giao diện Mock OTP:** Hoàn thiện popup hiển thị mã OTP 6 số kèm nút bấm "Điền Nhanh Mã Demo" tiện lợi khi bảo vệ đồ án/demo mà không mất phí SMS.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P18-01` | **Web Frontend: Tích hợp Mã VietQR Động trên Vé Khách Hàng & Bàn Lễ Tân (`CustomerHistoryPage.jsx` & `StaffDashboard.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Xây dựng component `VietQRModal.jsx` tự động sinh mã VietQR chuẩn ngân hàng MBBank/ICB (`https://img.vietqr.io/image/...`).<br>2. Trên trang Vé của tôi ([`CustomerHistoryPage.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/CustomerHistoryPage.jsx)): Các đơn chưa thanh toán hiển thị nút "💳 Chuyển Khoản VietQR" mở popup quét mã thanh toán.<br>3. Trên Bàn Lễ Tân ([`StaffDashboard.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/pages/StaffDashboard.jsx)): Bổ sung nút "💳 Mã VietQR Thu Tiền" trong modal chi tiết đơn và nút "💳 QR" nhanh tại bảng danh sách để nhân viên đưa mã cho khách quét thanh toán tức thì. |
| `TASK-P18-02` | **Mobile App Flutter: Tích hợp Mã VietQR Động trên Màn hình Chi tiết vé (`ticket_detail_screen.dart`)** | `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Tại màn hình vé điện tử [`ticket_detail_screen.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/screens/ticket_detail_screen.dart), bổ sung nút bấm nổi bật "💳 THANH TOÁN VIETQR".<br>2. Bấm vào hiển thị BottomSheet chứa mã VietQR động tự sinh theo số tiền và mã vé `BOOKING_<ID>`.<br>3. Tích hợp nút sao chép số tài khoản, số tiền và nội dung chuyển khoản bằng `Clipboard` tiện lợi cho khách hàng. |
| `TASK-P18-03` | **Mobile App Flutter: Chuẩn hóa phân luồng Nhân viên Lễ tân (Staff) trên Mobile App (`login_screen.dart` & `main_tab_screen.dart`)** | `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Xây dựng màn hình chuyên nghiệp [`staff_notice_screen.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/screens/staff_notice_screen.dart): Khi tài khoản có role `staff` đăng nhập vào Mobile App, hiển thị thông báo hướng dẫn sử dụng Web Staff Dashboard kèm nút mở trình duyệt và nút đăng xuất.<br>2. Khắc phục triệt để lỗi xung đột tab tại `main_tab_screen.dart`, đảm bảo tài khoản `admin` vẫn mở khóa tab Quản trị và Quản lý đơn, còn tài khoản `customer` dùng đầy đủ các tab Khách hàng. |
| `TASK-P18-04` | **Web & Mobile: Tinh chỉnh giao diện Mock OTP & Trải nghiệm Demo Quên Mật Khẩu** | `[@frontend]` `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Hoàn thiện hộp Mock OTP 6 số nổi bật kèm nút bấm 1-chạm "⚡ Tự động điền mã này" trên Modal Web ([`ForgotPasswordModal.jsx`](file:///d:/vsXanh/football-field-booking/frontend/src/components/ForgotPasswordModal.jsx)) và Mobile ([`forgot_password_screen.dart`](file:///d:/vsXanh/football-field-booking/mobile_app/lib/screens/forgot_password_screen.dart)).<br>2. Quy trình 3 bước (SĐT -> OTP -> Đổi pass) vận hành mượt mà, sẵn sàng phục vụ trình chiếu đồ án/nghiệm thu không tốn phí SMS. |

---

## 🔐 PHASE 19: BẢO MẬT TÀI KHOẢN & ĐỔI MẬT KHẨU CHỦ ĐỘNG TRONG PHIÊN (SPRINT 2)

> **Mục tiêu dễ hiểu:** Bổ sung tính năng cho phép người dùng (cả Khách hàng, Nhân viên và Admin) khi đã đăng nhập vào hệ thống có thể chủ động đổi mật khẩu mới trong phần cài đặt tài khoản cá nhân.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P19-01` | **Backend: Xây dựng API Đổi Mật Khẩu Chủ Động (`POST /api/auth/change-password`)** | `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Viết API `POST /api/auth/change-password` bảo vệ bởi `verifyToken`.<br>2. Nhận `old_password` và `new_password`.<br>3. Kiểm tra mật khẩu cũ khớp với mã hash `bcrypt` trong bảng `users` hoặc `customers`.<br>4. Băm mật khẩu mới bằng `bcrypt` và cập nhật vào CSDL.<br>5. Bắt lỗi mật khẩu cũ không đúng hoặc mật khẩu mới quá ngắn (< 6 ký tự). |
| `TASK-P19-02` | **Web Frontend & Mobile App: Giao diện Modal Đổi Mật Khẩu trên Hồ Sơ Cá Nhân** | `[@frontend]` `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Trên thanh menu Web (`Navbar.jsx` / menu avatar) và tab Hồ sơ Mobile (`ProfileTab`), bổ sung nút bấm **"🔒 Đổi Mật Khẩu"**.<br>2. Mở hộp thoại nhập: Mật khẩu hiện tại, Mật khẩu mới, Xác nhận mật khẩu mới.<br>3. Bắt lỗi không trùng khớp ngay tại giao diện trước khi gửi lên máy chủ.<br>4. Thông báo thành công và giữ nguyên phiên đăng nhập. |

---

## 📷 PHASE 20: TÍCH HỢP CAMERA QR SCANNER TRÊN MOBILE ADMIN & TỐI ƯU GIAO DIỆN (SPRINT 3)

> **Mục tiêu dễ hiểu:** 
> 1. Trang bị cho Chủ sân tính năng mở Camera điện thoại để quét trực tiếp mã QR check-in trên vé của khách khi đi dạo quanh sân cỏ.
> 2. Rà soát tinh chỉnh giao diện, màu sắc Light Theme đồng bộ và khử toàn bộ lỗi hiển thị nhỏ.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P20-01` | **Mobile App Flutter: Tích hợp Trạm Quét Mã QR Check-in cho Admin (`admin_qr_scanner_screen.dart`)** | `[@mobile]` | `[PARTIAL]` | **Nghiệp vụ hiện trạng:**<br>1. Đã xây dựng màn hình `admin_qr_scanner_screen.dart` với khung ngắm tia laser, ô nhập mã vé thủ công `BOOKING_<ID>` và danh sách đơn `confirmed` bấm check-in nhanh.<br>2. *Lưu ý đồng bộ (19/11/2026):* Chưa cài package camera phần cứng `mobile_scanner` trong `mobile_app/pubspec.yaml` (cần chốt giữ chế độ hiện tại hay tích hợp camera thật trước khi build APK). |
| `TASK-P20-02` | **Web & Mobile: Tinh chỉnh giao diện, khử lỗi Overflow & Đồng bộ màu sắc** | `[@frontend]` `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Rà soát toàn bộ các màn hình trên máy ảo Android và các kích cỡ màn hình Web.<br>2. Khử triệt để các cảnh báo RenderFlex overflow (nếu có).<br>3. Đồng bộ bảng màu trạng thái đơn: Chờ duyệt (Cam), Đã duyệt (Xanh ngọc), Đang đá (Cyan), Hoàn tất (Xanh lá), Đã hủy (Đỏ mờ). |

---

## 🧪 PHASE 21: KIỂM THỬ TỰ ĐỘNG, RACE CONDITION & NGHIỆM THU E2E TOÀN HỆ THỐNG (SPRINT 4)

> **Mục tiêu dễ hiểu:** Thực hiện đợt kiểm thử chuyên sâu độc lập trước khi đóng gói: Chạy toàn bộ các test suite tự động kiểm tra 5 Business Rules, khóa bi quan chống race condition khi 30 người cùng đặt 1 sân, và đối soát danh mục 68 kịch bản theo checklist chuẩn `docs/04-web-e2e-testing-checklist.md`.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P21-01` | **QA & Backend: Chạy toàn diện bộ kịch bản kiểm thử tự động Backend & Concurrency Test** | `[@qa]` `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Chạy `scripts/test_booking_rules.js` (5/5 Business Rules đặt sân, chặn qua đêm, slot trưa).<br>2. Chạy `scripts/test_concurrency_race_condition.js` (Bắn đồng thời 30 request kiểm tra khóa bi quan `SELECT ... FOR UPDATE`).<br>3. Chạy `scripts/test_cross_platform_flow.js` (Đồng bộ chéo Web & Mobile, WebSocket real-time).<br>4. Đảm bảo 100% test case đạt trạng thái PASS, không có lỗi sập API hay deadlock CSDL. |
| `TASK-P21-02` | **QA & Fullstack: Đối soát kiểm thử E2E giao diện & Lập báo cáo nghiệm thu** | `[@qa]` `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Rà soát đối chiếu các luồng tương tác thực tế của Khách hàng, Lễ tân và Quản trị viên theo tài liệu `docs/04-web-e2e-testing-checklist.md`.<br>2. Xác minh tính toàn vẹn của dữ liệu: Tạo đơn $\rightarrow$ Duyệt $\rightarrow$ Quét QR Check-in $\rightarrow$ Gọi nước $\rightarrow$ Gia hạn $\rightarrow$ Hoàn tất $\rightarrow$ Doanh thu nhảy số.<br>3. Lập biên bản kiểm thử xác nhận chất lượng hệ thống đạt chuẩn xuất xưởng. |

---

## 🗺️ PHASE 21B: BẢN ĐỒ GHÉP TRẬN TƯƠNG TÁC (LEAFLET MAP), ADMIN CMS & QUYỀN QUẢN LÝ KÈO CHỦ ĐỘNG

> **Mục tiêu dễ hiểu:** Nâng cấp toàn diện tính năng Ghép trận & Tìm đối phong trào theo yêu cầu thực tế: Tích hợp Bản đồ số trực quan (OpenStreetMap / Leaflet), đơn giản hóa luồng đăng tin (không gò bó ngày giờ, chỉ cần chọn loại sân 5/7/11 và link Google Maps), xây dựng Tab Quản trị CMS cho Admin và khắc phục triệt để quyền xóa/khóa bài của chính chủ bài đăng.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P21B-01` | **Bản Đồ Ghép Trận Tương Tác OpenStreetMap & Leaflet (`MatchmakingMap.jsx`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Cài đặt thư viện bản đồ `leaflet`, xây dựng component `MatchmakingMap.jsx` ghim các Marker trực quan: 🟢 Xanh lá (Tìm đối thủ), 🟠 Vàng cam (Tuyển quân).<br>2. Hiển thị loại sân (`Sân 5`, `Sân 7`, `Sân 11`, `Futsal`) trên đầu ghim.<br>3. Popup khi bấm vào ghim: Hiển thị đầy đủ thông tin kèo cưa tiền, trình độ, địa chỉ, link Google Maps dẫn đường, nút gọi điện thoại và nhắn Zalo 1-chạm.<br>4. Thanh điều hướng cho phép chuyển đổi tức thì giữa **`[🗺️ Bản Đồ (Map)]`** và **`[📋 Danh Sách Thẻ]`**. |
| `TASK-P21B-02` | **Đơn Giản Hóa Luồng Đăng Kèo: Bỏ Ngày/Giờ Đá, Chọn Loại Sân (5/7/11), Tọa Độ Google Maps** | `[@backend]` `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Cập nhật CSDL `match_posts`: Thêm `pitch_type`, `google_maps_url`, `latitude`, `longitude`; cho phép `match_date` và `start_time` là `NULL` (không bắt buộc, không cần đặt sân trước).<br>2. Form đăng bài mới: Người đăng chỉ chọn loại sân (`Sân 5`, `Sân 7`, `Sân 11`, `Futsal`), nhập địa chỉ hoặc dán link Google Maps (có nút hỗ trợ "📍 Lấy GPS hiện tại"), giữ lại kèo cưa tiền (50/50, Thua trả hết...), trình độ, tên liên hệ, SĐT, Zalo, FB, lời nhắn.<br>3. Tự động trích xuất tọa độ GPS từ chuỗi link Google Maps để ghim chuẩn xác lên bản đồ. |
| `TASK-P21B-03` | **Tab Quản Trị Ghép Trận Tập Trung Cho Admin (`AdminDashboard.jsx`)** | `[@frontend]` `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Bổ sung Tab 7 **`🤝 Quản Lý Ghép Trận`** vào Web Admin Dashboard với 4 thẻ KPI thống kê: Tổng bài, Đang tìm đối, Đã ghép kèo, Hết hạn.<br>2. Bảng điều hành kiểm duyệt CMS: Tìm kiếm theo tên/SĐT/tiêu đề, lọc theo trạng thái và loại kèo.<br>3. Trang bị nút **`[🔒 Khóa Kèo]`** và **`[🗑️ Xóa Bài]`** cho Quản trị viên để chủ động dọn dẹp các bài đăng vi phạm hoặc spam toàn hệ thống. |
| `TASK-P21B-04` | **Sửa Lỗi Không Bấm Được Nút "Xóa Bài" & Cải Tiến Quyền Quản Lý Của Chủ Bài** | `[@frontend]` `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Sửa lỗi trong `ConfirmContext.jsx`: Bổ sung alias `showConfirm: confirm`, hỗ trợ linh hoạt cả truyền Object lẫn truyền chuỗi tham số, loại bỏ triệt để lỗi ngầm `TypeError: showConfirm is not a function`.<br>2. Backend: Sửa logic nhận diện chủ bài (`isOwner`) trong `closeMatchPost` và `deleteMatchPost`: cho phép khớp `Number(post.customer_id) === Number(req.user.id)` HOẶC khớp `req.user.phone === post.contact_phone`.<br>3. Frontend: Thêm khu vực riêng nổi bật **"⭐ KÈO DO BẠN ĐÃ ĐĂNG"** ở đầu trang; nút **`[🗑️ Xóa Bài Đăng]`** luôn sẵn sàng và bung rộng kể cả khi bài đã ở trạng thái "Đã tìm thấy đối". |
| `TASK-P21B-05` | **Chuẩn Hóa Kênh Liên Hệ: Chuyển Zalo Sang Copy SĐT 1-Chạm, Không Link & Loại Bỏ Facebook** | `[@frontend]` `[@mobile]` `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Loại bỏ toàn bộ trường và tính năng Facebook trên Web (form tạo bài, thẻ hiển thị, popup bản đồ, admin CMS) và Mobile App.<br>2. Thay thế liên kết Zalo bằng tính năng **Copy Số Điện Thoại Zalo**: Thẻ bài đăng và popup bản đồ có nút **`[📋 Copy SĐT Zalo]`** sao chép nhanh vào bộ nhớ tạm (kèm thông báo toast), không gắn link mở web Zalo để tránh lỗi điều hướng.<br>3. Form đăng kèo: Đổi trường nhập thành "Số điện thoại Zalo (tùy chọn)", loại bỏ ô nhập link Facebook. |
| `TASK-P21B-06` | **Ẩn Tên Ngân Hàng Thụ Hưởng & Xây Dựng Tab Cấu Hình Mã QR / Thanh Toán Cho Admin** | `[@frontend]` `[@backend]` `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Phần thanh toán khách hàng (Web `VietQRModal.jsx` & Mobile `ticket_detail_screen.dart`): Bỏ hiển thị tên ngân hàng cụ thể (không ghi MB, MBBank, VietinBank...). Chỉ hiển thị Số tài khoản, Tên chủ tài khoản, Số tiền, Cú pháp chuyển khoản và Mã QR.<br>2. CSDL & Backend: Tạo bảng `payment_settings` và bộ API (`GET /api/payment-settings`, `PUT /api/payment-settings`) cho phép cấu hình Tên chủ tài khoản, Số tài khoản, Mã ngân hàng backend (dùng để sinh mã VietQR chuẩn), Ảnh QR tĩnh tùy chỉnh và Lời dặn thanh toán.<br>3. Web Admin Dashboard: Thêm Tab 8 **`💳 Cấu Hình Thanh Toán`** cho phép Quản trị viên cập nhật thông tin tài khoản, dán URL/tải ảnh QR, xem trước giao diện thanh toán thời gian thực. |
| `TASK-P21B-07` | **Tải Ảnh Mã QR Trực Tiếp Từ Máy Tính (File Upload & Base64 Preview) Cho Admin** | `[@frontend]` `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Web Admin Tab 8: Bổ sung nút bấm **`📁 Chọn File Ảnh Từ Máy Tính`** (`<input type="file" accept="image/*">`), tự động đọc bằng `FileReader` ra Base64 và cập nhật xem trước ngay lập tức.<br>2. Hỗ trợ nút **`[❌ Xóa Ảnh / Dùng Lại QR Tự Động]`** nếu muốn hủy ảnh tùy chỉnh để quay về dùng mã VietQR tự sinh.<br>3. Backend CSDL: Cập nhật kiểu dữ liệu cột `qr_image_url` thành `LONGTEXT` để lưu trữ an toàn các file ảnh Base64 độ phân giải cao. |
| `TASK-P21B-08` | **Sửa Lỗi Tải Ảnh QR Không Lưu Được: Nâng Giới Hạn Payload Express (50MB) & Nén Ảnh Tự Động** | `[@backend]` `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Backend Express: Nâng giới hạn `express.json({ limit: '50mb' })` và `express.urlencoded({ limit: '50mb' })` để loại bỏ triệt để lỗi `413 Payload Too Large`.<br>2. Frontend: Tích hợp hàm nén ảnh canvas tự động (tối ưu mã QR chuẩn 600x600px dưới 100KB) giúp lưu siêu tốc và nhẹ database.<br>3. Xử lý lưu trữ an toàn trên cả file tĩnh và chuỗi Data URL. |
| `TASK-P21B-09` | **Cơ Chế Tự Động Ghi Nội Dung & Số Tiền Từng Đơn Vào Mã QR (Dynamic Content Template)** | `[@frontend]` `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Xây dựng cơ chế mã hóa nội dung chuyển khoản tự động vào mã QR theo từng đơn đặt sân: Khách dùng App ngân hàng quét mã là hệ thống tự điền chính xác 100% cả Số tiền lẫn Cú pháp nội dung (VD: `BOOKING 105`).<br>2. Tab 8 Admin: Bổ sung ô cấu hình **Mẫu Cú Pháp Nội Dung** (Transfer Content Template, mặc định: `BOOKING {id}` hoặc tùy biến `SB {id}`...), lưu vào bảng `payment_settings` (`content_template`).<br>3. Tự động nội suy các biến `{id}`, `{phone}`, `{pitch}` thành thông tin thực tế của đơn khi khách quét mã hoặc sao chép. |
| `TASK-P21B-10` | **Chuẩn Hóa Nhãn Thanh Toán Khách Hàng: Chỉ Hiển Thị "Chuyển Khoản", Loại Bỏ Nhãn "VietQR"** | `[@frontend]` `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Phía Khách hàng Web (`CustomerHistoryPage.jsx`): Đổi nhãn nút `💳 Chuyển Khoản VietQR` và `💳 Quét Mã VietQR` thành `💳 Chuyển Khoản` thanh lịch, đồng bộ.<br>2. Phía Mobile App (`ticket_detail_screen.dart`): Đổi nút `THANH TOÁN VIETQR` trên vé đặt sân thành `CHUYỂN KHOẢN`.<br>3. Phía Bàn Lễ tân (`StaffDashboard.jsx`): Đổi nhãn `💳 Mã VietQR Thu Tiền` thành `💳 Mã QR Chuyển Khoản` để khách thanh toán tại quầy có trải nghiệm đồng nhất.<br>4. Xác minh: Build Web 0 lỗi và 42/42 kịch bản kiểm thử tự động PASS 100%. |
 
---

## 📦 PHASE 22: DOCKER COMPOSE, ĐÓNG GÓI RELEASE & KỊCH BẢN BÀN GIAO NGHIỆM THU (SPRINT 5)

> **Mục tiêu dễ hiểu:** Bước về đích cuối cùng: Đóng gói toàn bộ hệ thống thành file chạy 1-click Docker, cấu hình build ứng dụng Android APK độc lập và soạn thảo kịch bản thuyết trình bảo vệ đồ án/nghiệm thu thực tế bàn giao cho chủ sân.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P22-01` | **Architect: Xây dựng cấu hình Docker Compose 1-Click Run cho Web + Backend + MySQL** | `[@architect]` | `[TODO]` | **Nghiệp vụ chi tiết:**<br>1. Viết `backend/Dockerfile` đóng gói môi trường Node.js.<br>2. Viết `frontend/Dockerfile` & `frontend/nginx.conf` đóng gói bản build React.<br>3. Viết `docker-compose.yml` kết nối container MySQL 8.0, Backend và Frontend Web.<br>4. Người tiếp nhận chỉ cần gõ `docker-compose up -d` là toàn bộ hệ thống tự động khởi chạy. |
| `TASK-P22-02` | **Mobile: Cấu hình và đóng gói ứng dụng di động Android Release APK (`app-release.apk`)** | `[@mobile]` | `[TODO]` | **Nghiệp vụ chi tiết:**<br>1. Tối ưu cấu hình build Android (`build.gradle`, ProGuard rules nếu có).<br>2. Cung cấp file đóng gói và hướng dẫn biên dịch `flutter build apk --release`.<br>3. Kiểm tra file `app-release.apk` sẵn sàng cài đặt trực tiếp lên điện thoại Android thật kết nối Backend qua Wi-Fi LAN. |
| `TASK-P22-03` | **Architect: Soạn thảo kịch bản Demo Nghiệm Thu Đồ Án & Tài Liệu Bàn Giao** | `[@architect]` | `[TODO]` | **Nghiệp vụ chi tiết:**<br>1. Tạo file `docs/05-demo-and-handover-script.md`.<br>2. Hướng dẫn chi tiết cách mở 2 cửa sổ song song (Khách hàng đặt sân trên Mobile $\longleftrightarrow$ Lễ tân duyệt đơn và quét QR trên Web).<br>3. Kịch bản thuyết trình các điểm mạnh công nghệ: Pessimistic Locking chống trùng giờ, WebSocket Socket.io thời gian thực, Quét mã QR Webcam, Sàn ghép kèo 1-chạm Zalo. |

---

## 📊 PHASE 22: THỐNG KÊ SỐ TRẬN KHÁCH HÀNG ĐÃ ĐÁ (WEB & MOBILE APP) (29/11/2026)

> **Mục tiêu dễ hiểu:** Bổ sung khu vực **Thống Kê Trận Đấu Cá Nhân** dành riêng cho Khách hàng trên cả **Web Client (React.js)** và **Mobile App (Flutter)**, giúp khách theo dõi tổng số trận đã đá, tần suất ra sân theo tháng/thời gian, các chỉ số hoạt động nổi bật và lịch sử chi tiết từng trận đã hoàn tất.
>
> 💡 **Quy trình triển khai 2 bước (Review First):**
> - **Bước 1 (Dựng UI Preview trước):** Thiết kế trước khung giao diện/layout màn hình thống kê (dữ liệu mẫu hoặc cấu trúc component hoàn chỉnh) để team duyệt bố cục trước khi nối toàn bộ luồng dữ liệu thật.
> - **Bước 2 (API & Tích hợp đồng bộ):** Xây dựng API tổng hợp dữ liệu từ bảng đơn đặt sân (`bookings`) và nối dữ liệu thật vào cả Web lẫn Mobile App.

| Mã Task | Tên Đầu Việc | Agent Phụ Trách | Trạng Thái | Mô Tả Nghiệp Vụ & Cách Thực Hiện Dễ Hiểu |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-P22-01` | **UI Preview: Dựng khung giao diện Thống Kê Số Trận Khách Hàng (Web & Mobile) để duyệt trước** | `[@frontend]` `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Thiết kế bố cục khu vực Thống kê trận đấu của khách hàng (KPI cards: Tổng số trận đã đá, Số trận tháng này, Tổng giờ ra sân / Sân hay đá nhất + Danh sách lịch sử các trận đã hoàn tất).<br>2. Dựng giao diện bản xem trước (UI Preview / Mock Layout) chuẩn hệ thống thiết kế UI 3.0 hiện tại trên cả Web và Mobile App để review layout trước khi ghép API thật. |
| `TASK-P22-02` | **Backend: Xây dựng API Thống Kê Số Trận Khách Hàng Đã Đá (`/api/customers/:id/match-stats`)** | `[@backend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Viết endpoint `GET /api/customers/:id/match-stats` (hoặc lấy theo token khách hàng đang đăng nhập) truy vấn các đơn đặt sân thuộc khách hàng có trạng thái đã hoàn tất / đã check-in (`completed` / `checked_in`).<br>2. Trả về JSON chuẩn hóa gồm các chỉ số tổng hợp (`totalMatches`, `matchesThisMonth`, `totalHoursPlayed`, `favoritePitch`, `lastMatchAt`) kèm danh sách chi tiết các trận đã đá, hỗ trợ lọc theo khoảng thời gian (`month`, `year`, `all`).<br>3. Đảm bảo không ảnh hưởng hiệu năng và tuân thủ các index hiện có của bảng `bookings`. |
| `TASK-P22-03` | **Web Frontend: Tích hợp API & Hoàn thiện trang/mục Thống Kê Trận Đấu Khách Hàng (`React.js`)** | `[@frontend]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Kết nối component thống kê khách hàng trên Web với API `/api/customers/:id/match-stats`.<br>2. Bổ sung bộ lọc thời gian, trạng thái Loading skeleton, trạng thái trống khi khách chưa đá trận nào (kèm nút CTA *"Đặt sân ngay"*), và xử lý lỗi gọi API mượt mà. |
| `TASK-P22-04` | **Mobile App Flutter: Tích hợp API & Đồng bộ màn hình Thống Kê Trận Đấu (`Flutter`)** | `[@mobile]` | `[DONE]` | **Nghiệp vụ chi tiết:**<br>1. Tích hợp gọi API thống kê số trận vào màn hình Tài khoản / Lịch sử trận đấu của khách hàng trên Flutter App.<br>2. Đồng bộ số liệu, biểu tượng, trạng thái Loading / Empty / Error và cơ chế làm mới dữ liệu khi `AppLifecycleState.resumed` khớp với Web Client. |


