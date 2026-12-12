import { PublicationType } from '../types/typesetting';

export interface SampleManuscriptPreset {
  type: PublicationType;
  seriesTitle: string;
  seriesSubline: string;
  brandName: string;
  bookTitle: string;
  subtitle: string;
  author: string;
  publishDate: string;
  publisher: string;
  content: string;
}

export const SAMPLE_MANUSCRIPTS: Record<PublicationType, SampleManuscriptPreset> = {
  'Giáo trình': {
    type: 'Giáo trình',
    seriesTitle: 'GIÁO TRÌNH KINH TẾ LƯỢNG ỨNG DỤNG',
    seriesSubline: 'Chuyên đề 01 · Mô hình hồi quy & Kiểm định chính sách',
    brandName: 'UEH PRESS · KHOA KINH TẾ',
    bookTitle: 'Mô hình hồi quy tuyến tính cổ điển và Ước lượng OLS',
    subtitle: 'Giáo trình chuyên sâu dành cho bậc đại học và sau đại học',
    author: 'Giảng viên: PGS.TS. Nguyễn Minh Hoàng',
    publishDate: 'Ngày 27 tháng 11 năm 2026',
    publisher: 'Nhà xuất bản Đại học Quốc gia',
    content: `Chương 1: Mô hình hồi quy tuyến tính cổ điển và Ước lượng OLS

[Tóm tắt]
Chuyên đề này hệ thống hóa nền tảng lý thuyết của **mô hình hồi quy tuyến tính cổ điển (CLRM)** dựa trên bộ **5 giả thiết Gauss-Markov** nhằm đảm bảo tính chất **BLUE**. Dữ liệu thực nghiệm từ **120 hộ gia đình** cho thấy khi thu nhập khả dụng tăng **1 triệu đồng**, chi tiêu bình quân tăng **620 nghìn đồng** (hệ số góc **0,62**, độ tin cậy **p < 0,001** qua **16 nhóm phân vị**).

1.1 Bản chất của phân tích hồi quy
Phân tích hồi quy nghiên cứu sự phụ thuộc của một biến (gọi là biến phụ thuộc hay biến được giải thích) vào một hay nhiều biến khác (gọi là các biến độc lập hay biến giải thích) nhằm mục đích ước lượng hoặc dự báo giá trị trung bình tổng thể của biến phụ thuộc trên cơ sở các giá trị đã biết của các biến giải thích.

1.1.1 Phân biệt quan hệ thống kê và quan hệ nhân quả
Trong kinh tế học thực nghiệm, ranh giới giữa mối quan hệ thống kê và quan hệ nhân quả đòi hỏi người nghiên cứu phải dựa vào nền tảng lý thuyết kinh tế vững chắc. Một phương trình hồi quy có hệ số xác định cao chưa chắc đã phản ánh đúng cơ chế tác động nhân quả nếu tồn tại biến bị bỏ sót hoặc hiện tượng nội sinh giữa các biến số vĩ mô.

[Khung lý thuyết: Giả thiết Gauss-Markov]
Trong mô hình hồi quy tuyến tính cổ điển (CLRM), nếu các giả thiết về **tính tuyến tính theo tham số**, lấy mẫu ngẫu nhiên, **không có đa cộng tuyến hoàn hảo**, kỳ vọng có điều kiện của sai số bằng không và **phương sai sai số không đổi** được thỏa mãn, thì ước lượng bình phương nhỏ nhất (OLS) là ước lượng tuyến tính không chệch tốt nhất (**BLUE**).

1.2 Ước lượng tham số và công thức chuẩn hóa
Xét hàm hồi quy mẫu (SRF) hai biến biểu diễn mối quan hệ giữa chi tiêu hộ gia đình và thu nhập khả dụng hàng tháng của người dân tại các đô thị lớn. Để thu được đường hồi quy khớp nhất với đám mây điểm quan sát, phương pháp bình phương nhỏ nhất tối thiểu hóa tổng bình phương các phần dư.

[Công thức: Ước lượng hệ số góc OLS | (1.1)]
β̂₂ = Σ(Xᵢ - X̄)(Yᵢ - Ȳ) / Σ(Xᵢ - X̄)²

Sau khi xác định được độ dốc của đường hồi quy, hệ số chặn được tính trực tiếp từ giá trị trung bình mẫu của hai biến nhằm đảm bảo đường hồi quy luôn đi qua điểm trọng tâm của tập dữ liệu.

[Ví dụ: Ước lượng hàm tiêu dùng hộ gia đình]
Khảo sát ngẫu nhiên **120 hộ gia đình** tại khu vực nội thành cho thấy thu nhập bình quân là **24,5 triệu đồng/tháng** và chi tiêu bình quân là **16,8 triệu đồng/tháng**. Với độ dốc ước lượng được là **0,62**, hệ số chặn đạt giá trị **1,61 triệu đồng**. Điều này hàm ý khi thu nhập khả dụng tăng thêm 1 triệu đồng, chi tiêu hộ gia đình tăng bình quân **620 nghìn đồng**.

[Hình: Phân bố điểm quan sát và đường hồi quy tuyến tính mẫu | Biểu đồ phân tán trục hoành biểu diễn thu nhập khả dụng (triệu đồng) và trục tung biểu diễn mức chi tiêu tương ứng cùng đường xu hướng OLS có độ dốc dương 0,62.]

1.3 Bảng tổng hợp dữ liệu thực nghiệm theo nhóm thu nhập
Để minh họa chi tiết quá trình kiểm định sai số chuẩn và đánh giá mức độ phân tán theo từng phân vị thu nhập, bảng số liệu dưới đây tổng hợp đầy đủ 16 nhóm quan sát chuẩn hóa từ cuộc điều tra mức sống dân cư.

[Bảng: Kết quả ước lượng và kiểm định theo phân vị thu nhập]
| Nhóm phân vị | Số quan sát | Thu nhập TB (tr.đ) | Chi tiêu TB (tr.đ) | Sai số chuẩn | Giá trị t | Mức ý nghĩa |
| Nhóm 01 (Thấp nhất) | 45 | 8,20 | 7,15 | 0,142 | 4,18 | p < 0,001 |
| Nhóm 02 | 48 | 10,50 | 8,62 | 0,138 | 4,45 | p < 0,001 |
| Nhóm 03 | 52 | 12,80 | 10,14 | 0,129 | 4,82 | p < 0,001 |
| Nhóm 04 | 50 | 14,60 | 11,30 | 0,124 | 5,01 | p < 0,001 |
| Nhóm 05 | 55 | 16,90 | 12,75 | 0,118 | 5,24 | p < 0,001 |
| Nhóm 06 | 58 | 19,20 | 14,18 | 0,115 | 5,46 | p < 0,001 |
| Nhóm 07 | 60 | 21,50 | 15,40 | 0,110 | 5,62 | p < 0,001 |
| Nhóm 08 | 62 | 23,80 | 16,55 | 0,108 | 5,78 | p < 0,001 |
| Nhóm 09 | 56 | 26,40 | 17,90 | 0,112 | 5,55 | p < 0,001 |
| Nhóm 10 | 54 | 29,10 | 19,25 | 0,116 | 5,32 | p < 0,001 |
| Nhóm 11 | 49 | 32,40 | 20,88 | 0,121 | 5,10 | p < 0,001 |
| Nhóm 12 | 46 | 36,00 | 22,60 | 0,127 | 4,89 | p < 0,001 |
| Nhóm 13 | 42 | 40,50 | 24,75 | 0,134 | 4,60 | p < 0,001 |
| Nhóm 14 | 38 | 45,80 | 27,10 | 0,141 | 4,32 | p < 0,001 |
| Nhóm 15 | 34 | 52,30 | 29,95 | 0,152 | 3,98 | p < 0,001 |
| Nhóm 16 (Cao nhất) | 30 | 64,00 | 35,20 | 0,168 | 3,64 | p < 0,001 |

1.4 Câu hỏi ôn tập và trắc nghiệm cuối chương
Sinh viên cần nắm vững các giả thiết Gauss-Markov trước khi chuyển sang phần hồi quy bội và kiểm định phương sai thay đổi.

Câu 1: Theo định lý Gauss-Markov, tính chất BLUE của ước lượng OLS đồng nghĩa với điều nào sau đây?
A. Ước lượng có phương sai nhỏ nhất trong mọi ước lượng bất kỳ kể cả phi tuyến.
B. Ước lượng tuyến tính, không chệch và có phương sai nhỏ nhất trong lớp các ước lượng tuyến tính không chệch.
C. Ước lượng luôn hội tụ về giá trị thực khi kích thước mẫu nhỏ hơn 30 quan sát.
D. Sai số ngẫu nhiên bắt buộc phải tuân theo phân phối chuẩn tắc tuyệt đối.

Câu 2: Hệ quả trực tiếp nào xảy ra khi mô hình hồi quy vi phạm giả thiết phương sai sai số đồng nhất?
A. Các hệ số ước lượng OLS bị chệch và không còn vững.
B. Công thức tính sai số chuẩn thông thường bị sai lệch khiến kiểm định t và F không còn đáng tin cậy.
C. Đường hồi quy mẫu không đi qua điểm trung bình của tổng thể dữ liệu.
D. Hệ số xác định R bình phương tự động giảm về giá trị âm.

Chương 2: Đa cộng tuyến và lựa chọn mô hình

[Tóm tắt]
Chương này phân tích hiện tượng **đa cộng tuyến** trong mô hình hồi quy bội thông qua chỉ số **VIF (ngưỡng cảnh báo > 10)** và đối chiếu các tiêu chí chọn mô hình gồm **R² hiệu chỉnh**, **AIC** và **BIC** trên **3 mô hình cạnh tranh**.

2.1 Nhận diện hiện tượng đa cộng tuyến
Đa cộng tuyến xuất hiện khi hai hay nhiều biến giải thích trong mô hình hồi quy bội có mối tương quan tuyến tính chặt chẽ với nhau. Trong thực tế nghiên cứu kinh tế xã hội, các biến số như thu nhập, trình độ học vấn và tài sản tích lũy thường biến động cùng chiều theo thời gian hoặc không gian khảo sát.

2.1.1 Chỉ số phóng đại phương sai (VIF)
[Ví dụ: Phân tích nhân tố phóng đại phương sai VIF]
Khi hồi quy biến chi tiêu quảng cáo theo doanh thu và quy mô nhân sự, hệ số phóng đại phương sai VIF của biến quy mô nhân sự đạt mức **14,6**. Mức giá trị vượt ngưỡng **10** cảnh báo tồn tại đa cộng tuyến nghiêm trọng làm phồng sai số chuẩn của hệ số hồi quy riêng phần.

[Khung lý thuyết: Nguyên tắc xử lý thận trọng]
Không nên vội vàng loại bỏ một biến giải thích chỉ vì chỉ số VIF cao nếu biến đó đóng vai trò cốt lõi trong lý thuyết kinh tế. Việc loại bỏ tùy tiện có thể dẫn đến sai lệch do thiếu biến quan trọng, gây hậu quả nghiêm trọng hơn nhiều so với đa cộng tuyến thuần túy.

2.2 Bảng đối chiếu tiêu chuẩn lựa chọn mô hình
Các nhà nghiên cứu thường sử dụng đồng thời nhiều tiêu chí thông tin để cân bằng giữa độ phù hợp của mô hình và mức độ tiết kiệm tham số.

[Bảng: Tiêu chí đánh giá mô hình hồi quy cạnh tranh]
| Mô hình | Số biến giải thích | R² hiệu chỉnh | Chỉ số AIC | Chỉ số BIC | Kết luận lựa chọn |
| Mô hình A (Cơ sở) | 3 | 0,684 | 412,5 | 424,1 | Thiếu biến kiểm soát |
| Mô hình B (Mở rộng) | 5 | 0,792 | 368,2 | 385,4 | Tối ưu về AIC và BIC |
| Mô hình C (Đầy đủ) | 9 | 0,796 | 374,8 | 402,9 | Quá khớp nhẹ |`,
  },
  'Sách kỹ năng': {
    type: 'Sách kỹ năng',
    seriesTitle: 'TỦ SÁCH PHÁT TRIỂN NĂNG LỰC TƯ DUY',
    seriesSubline: 'Ấn bản hiệu chỉnh lần thứ 2',
    brandName: 'TRI THỨC TRẺ',
    bookTitle: 'Nghệ thuật tập trung sâu trong kỷ nguyên phân tâm',
    subtitle: 'Phương pháp tái thiết lập nhịp làm việc bền vững',
    author: 'Trần Gia Bảo',
    publishDate: 'Tháng 11 năm 2026',
    publisher: 'Nhà xuất bản Tri Thức Trẻ',
    content: `[Tóm tắt]
Nghiên cứu thực nghiệm chỉ ra mỗi lần chuyển đổi ngữ cảnh đột ngột làm giảm **20–40%** hiệu suất xử lý thông tin sâu trong suốt **15–23 phút** tiếp theo. Chuyên đề trình bày **nghi thức 90 phút** và ma trận phân bổ khung giờ làm việc giúp bảo toàn năng lực nhận thức.

Chương 1: Cái giá vô hình của sự chú ý phân mảnh

1.1 Nghịch lý của phản hồi tức thì
Mỗi buổi sáng khi bước vào bàn làm việc, phần lớn chúng ta không bắt đầu bằng nhiệm vụ quan trọng nhất mà bắt đầu bằng việc kiểm tra hộp thư đến và các thông báo ngắn. Thói quen tưởng chừng vô hại này tạo ra một cái bẫy nhận thức tinh vi: cảm giác bận rộn liên tục khiến ta ngộ nhận rằng mình đang tạo ra giá trị thực sự.

Khi bạn chuyển sự chú ý từ bản thảo đang viết dở sang một tin nhắn vừa bật lên trên màn hình, bộ não không lập tức đóng hoàn toàn nhiệm vụ cũ. Một phần năng lực nhận thức vẫn bám lại ở công việc trước đó, tạo thành hiện tượng gọi là **dư chấn chú ý**.

[Khung lý thuyết: Quy luật dư chấn chú ý]
Theo các nghiên cứu tâm lý học nhận thức, mỗi lần chuyển đổi ngữ cảnh đột ngột làm giảm hiệu suất xử lý thông tin sâu từ **20 đến 40 phần trăm** trong khoảng thời gian từ **15 đến 23 phút** tiếp theo.

1.2 Thiết kế khối thời gian bảo vệ
Để bảo vệ năng lực tư duy sâu, người làm việc trí óc cần coi khoảng thời gian tĩnh lặng như một cuộc hẹn bất khả xâm phạm. Thay vì chờ đợi sự rảnh rỗi tự nhiên đến, hãy chủ động khóa cứng hai khung giờ cố định mỗi ngày trong lịch trình tuần.

[Ví dụ: Nghi thức khởi động khối tập trung 90 phút]
Một biên tập viên đặt quy tắc tắt toàn bộ thông báo từ **8 giờ 30 đến 10 giờ sáng**. Trên bàn làm việc chỉ giữ lại bản thảo giấy, bút mực và một ly nước lọc. Trong **5 phút đầu tiên**, anh đọc lại ba đoạn văn cuối cùng của ngày hôm trước để nối lại mạch tư duy trước khi viết tiếp.

[Hình: Đường cong hiệu suất nhận thức theo chu kỳ tập trung | Biểu đồ minh họa hai đường cong: đường nét liền tăng đều sau phút thứ 15 đạt đỉnh sâu ở phút 60-90; đường nét đứt bị gián đoạn mỗi 12 phút luôn nằm ở vùng hiệu suất thấp.]

Chương 2: Kiến trúc thói quen bền vững

2.1 Đơn giản hóa quyết định đầu ngày
Năng lượng ý chí là tài nguyên có giới hạn và suy giảm dần theo số lượng quyết định nhỏ nhặt ta phải đưa ra từ sáng đến tối. Việc chuẩn bị sẵn danh sách ba đầu việc cốt lõi từ cuối buổi chiều hôm trước giúp loại bỏ hoàn toàn sự chần chừ vào sáng hôm sau.

[Bảng: Ma trận phân loại công việc theo chiều sâu nhận thức]
| Nhóm công việc | Đặc trưng nhận thức | Khung giờ khuyến nghị | Yêu cầu môi trường |
| Sáng tạo & Viết sâu | Đòi hỏi tập trung tuyệt đối | 08:00 – 10:30 | Không thông báo, yên tĩnh |
| Phân tích dữ liệu | Tư duy logic liên tục | 10:30 – 12:00 | Tắt mạng xã hội |
| Họp & Phối hợp | Giao tiếp tương tác | 14:00 – 16:00 | Phòng họp hoặc trực tuyến |
| Xử lý thư từ & Hành chính | Thao tác lặp lại | 16:00 – 17:00 | Xử lý theo lô tập trung |`,
  },
  'Sách học thuật': {
    type: 'Sách học thuật',
    seriesTitle: 'CHUYÊN KHẢO KIẾN TRÚC & ĐÔ THỊ HỌC',
    seriesSubline: 'Nghiên cứu di sản vùng Đồng bằng sông Cửu Long',
    brandName: 'VIỆN NGHIÊN CỨU ĐÔ THỊ',
    bookTitle: 'Kiến trúc đô thị bản địa vùng đồng bằng sông Cửu Long',
    subtitle: 'Chuyên khảo hình thái học không gian cư trú và thích ứng thủy văn',
    author: 'TS.KTS. Lê Quang Huy',
    publishDate: 'Tháng 11 năm 2026',
    publisher: 'Nhà xuất bản Khoa học Xã hội',
    content: `[Tóm tắt]
Công trình khảo sát **84 công trình nhà ở truyền thống** tại **4 tỉnh** (An Giang, Đồng Tháp, Vĩnh Long, Cần Thơ), xác lập **4 nhóm hình thái mặt bằng** chủ đạo thích ứng theo mực nước lũ dao động từ **0,45m đến 2,40m** bằng vật liệu gỗ bản địa và cấu trúc sàn nâng.

Chương 1: Cơ sở địa hình và cấu trúc định cư ven sông

1.1 Thích ứng thủy văn trong hình thái nhà ở truyền thống
Hệ thống sông rạch chằng chịt của vùng châu thổ sông Cửu Long không chỉ đóng vai trò là mạng lưới giao thông thủy huyết mạch mà còn quy định trực tiếp cấu trúc mặt bằng và mặt cắt của các cụm cư trú bản địa. Khác với cấu trúc làng lũy tre khép kín ở Bắc Bộ, điểm cư trú tại đồng bằng Nam Bộ phát triển theo tuyến dọc theo giồng đất cao và bờ kinh xáng.

Sự biến đổi theo mùa của mực nước lũ hàng năm đòi hỏi cấu trúc sàn nhà và hệ khung cột gỗ phải đạt độ linh hoạt cao. Vật liệu bản địa như gỗ thao lao, tràm cừ và lá dừa nước vừa đáp ứng khả năng chịu ẩm dài ngày vừa dễ dàng thay thế theo chu kỳ sinh thái của vùng đất ngập nước.

[Khung lý thuyết: Nguyên lý "Sống chung với lũ" trong kiến trúc dân gian]
Kiến trúc dân gian châu thổ không xây dựng tường đê cứng để ngăn nước tuyệt đối, mà tổ chức hệ sàn cao độ biến thiên kết hợp **không gian đệm bán mở** nhằm điều hòa vi khí hậu và dẫn dòng chảy tự nhiên qua gầm sàn.

1.2 Phân loại hình thái mặt bằng theo trục tiếp cận
Qua khảo sát **84 công trình** nhà ở truyền thống tại bốn tỉnh An Giang, Đồng Tháp, Vĩnh Long và Cần Thơ, nghiên cứu xác lập bốn nhóm hình thái mặt bằng chủ đạo gắn với địa thế tiếp giáp mặt nước.

[Bảng: Thống kê đặc điểm hình thái nhà ở khảo sát tại 4 tỉnh]
| Loại hình mặt bằng | Tỷ lệ (%) | Cao độ sàn (m) | Vật liệu kết cấu chính | Trục tiếp cận chính |
| Nhà sàn cặp mé rạch | 34,5 | 1,80 – 2,40 | Cột tràm, ván gỗ sao | Mặt tiền hướng thủy |
| Nhà trệt nền đất giồng | 28,6 | 0,45 – 0,70 | Khung gỗ kèo đấm | Hướng lộ đất cao |
| Nhà chữ Đinh ba gian | 22,6 | 0,60 – 0,90 | Cột căm xe, mái ngói âm dương | Song trục thủy – bộ |
| Nhà nổi bè gỗ | 14,3 | Nổi theo mực nước | Phao gỗ dầu, khung nhẹ | Tiếp cận trực tiếp sông |

[Hình: Mặt cắt điển hình cấu trúc không gian đệm nhà sàn ven kinh | Bản vẽ mặt cắt kiến trúc thể hiện độ vươn mái hiên 1,6m, cao độ sàn vượt đỉnh lũ lịch sử năm 2000 và hướng thông gió đối lưu tự nhiên.]

Chương 2: Biến đổi không gian chuyển tiếp công cộng – riêng tư

2.1 Vai trò của hàng hiên và cầu bến
Trong cấu trúc nhà ở vùng sông nước, không gian hàng hiên không đơn thuần là bộ phận che nắng mưa mà vận hành như một phòng khách mở kết nối sinh hoạt gia đình với cộng đồng ghe xuồng qua lại. Chiều sâu hàng hiên dao động từ **1,4 đến 2,2 mét** tạo vùng bóng râm ổn định suốt buổi trưa nhiệt đới.`,
  },
  'Tiểu thuyết': {
    type: 'Tiểu thuyết',
    seriesTitle: 'TỦ SÁCH VĂN HỌC ĐƯƠNG ĐẠI',
    seriesSubline: 'Ấn bản sưu tầm bìa mềm',
    brandName: 'VĂN HỌC',
    bookTitle: 'Những mùa gió đi qua phố cũ',
    subtitle: 'Tiểu thuyết',
    author: 'Vũ Ngọc Lan',
    publishDate: 'Năm 2026',
    publisher: 'Nhà xuất bản Văn Học',
    content: `Chương 1: Buổi chiều ở ga xép cuối tuyến

Mưa tháng Mười bắt đầu rơi lất phất trên mái tôn rỉ sét của nhà ga nhỏ khi chuyến tàu hỗn hợp từ miền Trung vừa kịp kéo hồi còi dài báo hiệu sắp vào sân ga. Ánh đèn vàng vọt hắt xuống nền gạch ẩm ướt khiến những vệt nước loang lổ trông giống như những tấm bản đồ cũ bị thời gian làm nhòe mực.

Minh đứng tựa lưng vào cây cột gỗ sơn xanh đã bong tróc nhiều mảng, tay giữ chặt quai chiếc vali da sờn góc. Cậu không vội bước ra cửa ga. Mười hai năm rời khỏi thị trấn này, mùi bùn đất trộn lẫn mùi than đá ướt từ đầu máy tàu hỏa vẫn là thứ mùi đầu tiên ùa vào lồng ngực, vẹn nguyên như buổi sáng cậu lên đường năm mười tám tuổi.

Ngoài cổng sắt, vài chiếc xe kéo tay đang lặng lẽ đợi những vị khách muộn. Ông Bảy gác ghi bước ra từ phòng trực ban với chiếc đèn bão lắc lư trên tay, ánh mắt nheo lại sau cặp kính lão dày cộm khi nhận ra dáng người cao gầy quen thuộc đứng dưới mái hiên.

– Cháu về chuyến này ở lại luôn hay chỉ ghé qua vài ngày? – Ông Bảy hỏi, giọng khàn đục nhưng ấm áp lạ thường giữa tiếng mưa gõ đều trên tàu lá chuối sau nhà ga.

– Cháu chưa biết nữa ông ạ. Có lẽ cháu sẽ ở lại sửa sang căn nhà cũ của bà nội trước khi tính tiếp.

Đoạn đường từ ga về xóm Bến chạy men theo triền đê cũ, hai bên là những hàng xoan đã rụng gần hết lá. Căn nhà mái ngói nằm khuất sau khoảng sân rộng vẫn giữ nguyên cánh cổng gỗ lim khép hờ. Khi Minh đẩy cổng bước vào, tiếng bản lề kêu lên một tiếng ken két khô khốc, đánh thức đàn chim sẻ đang trú mưa dưới giàn hoa giấy rậm rạp.

Chương 2: Chiếc hòm gỗ trên gác xép

Buổi sáng đầu tiên ở lại thị trấn trôi qua trong sự tĩnh lặng hiếm hoi. Không còn tiếng còi xe hối hả từ đại lộ bên ngoài khung cửa sổ chung cư thành phố, chỉ có tiếng gió thổi qua kẽ ngói và tiếng rao hàng lảnh lót từ đầu ngõ vọng lại lúc mặt trời vừa lên quá ngọn cau.

Minh bắc chiếc thang tre lên căn gác xép nhỏ phía trên gian thờ. Bụi thời gian phủ lên mọi đồ vật một lớp màn xám mỏng, từ chiếc máy khâu đạp chân hiệu Singer cho đến chồng sách giáo khoa cũ được buộc ngay ngắn bằng dây lạt giang. Ở góc trong cùng, cạnh khung cửa chớp khép kín, một chiếc hòm gỗ hương nhỏ vẫn còn nguyên ổ khóa đồng đã xỉn màu.`,
  },
};

export const TOEIC_PART6_SAMPLE: SampleManuscriptPreset = {
  type: 'Giáo trình',
  seriesTitle: 'BỘ ĐỀ THI THỰC CHIẾN TOEIC READING · ETS 2026',
  seriesSubline: 'Part 6 · Text Completion (4 Passages · 16 Questions)',
  brandName: 'TOEIC 1012',
  bookTitle: 'TOEIC Part 6 — Đề luyện chuẩn ETS 2026 (Test 01)',
  subtitle: 'Biên soạn & trình bày chuẩn quy cách đề thi quốc tế ETS 2026',
  author: 'Biên soạn: Đội ngũ Học thuật TOEIC 1012',
  publishDate: 'Ấn bản 2026',
  publisher: 'TOEIC 1012 Academic Press',
  content: `[Part 6: TEST 01]

[Đoạn Part 6: 139-142 | e-mail]
To: Kay Berman <kberman@xmail.com>
From: Ali Chaleby <achaleby@ralenciadesign.com>
Date: August 21
Subject: Plans for living room
Attachment: Samples

Dear Ms. Berman,

My design team is in the process of [blank:139] the plans for your living room. Based on our last conversation, I have chosen different paints for the walls and borders. Please review the attached file and decide whether you like those new [blank:140]. [blank:141] If not, it is not too late to make a change. Please let [blank:142] know as soon as possible.

Kind regards,
Ali Chaleby

[Câu hỏi Part 6]
139. (A) finalizing
(B) finalize
(C) finalized
(D) finalizes

140. (A) organizations
(B) schedules
(C) colors
(D) times

141. (A) I have already begun drawing up plans for your kitchen.
(B) We are not planning to begin work for another two weeks.
(C) Your living room is particularly spacious and airy.
(D) We have not yet received your current payment.

142. (A) them
(B) ours
(C) his
(D) me

[Ngắt trang]

[Đoạn Part 6: 143-146 | product description]
[Web: Teksheen Supply >> Products >> Natural Hand Soap]
[Tiêu đề: Teksheen Botanical Moisturizing Hand Soap]

Our gentle plant-based formula is designed to keep your hands soft even after [blank:143] washing throughout the workday. Enriched with organic chamomile and oat extract, this soap cleanses thoroughly without leaving behind any [blank:144] residue. [blank:145] Order directly from our online catalog before Friday to receive complimentary [blank:146] on bulk office orders over $75.

[Câu hỏi Part 6]
143. (A) frequent
(B) frequently
(C) frequency
(D) frequented

144. (A) sticky
(B) annual
(C) distant
(D) crowded

145. (A) All bottles are made from 100 percent recycled glass and can be refilled easily.
(B) Our regional warehouse will remain closed during the national holiday next Monday.
(C) Customers may also book a guided factory tour at our Portland headquarters.
(D) The fragrance-free lotion was discontinued earlier this spring.

146. (A) shipping
(B) shipped
(C) shipment
(D) shipper`,
};

export const TOEIC_1012_FULL_SAMPLE: SampleManuscriptPreset = {
  type: 'Giáo trình',
  seriesTitle: 'GIÁO TRÌNH LUYỆN THI TOEIC 1012',
  seriesSubline: 'Nền trắng chữ đen · Chuẩn định dạng đề thi TOEIC (Part 1 – Part 7)',
  brandName: 'TOEIC 1012',
  bookTitle: 'GIÁO TRÌNH TOEIC 1012 — TRỌN BỘ ĐỊNH DẠNG PART 1 ĐẾN PART 7',
  subtitle: 'Trình bày tối giản nền trắng chữ đen · Khoảng trắng thoáng · Đáp án xếp dọc chuẩn in A4',
  author: 'Biên soạn: Đội ngũ Học thuật TOEIC 1012',
  publishDate: 'Ấn bản 2026',
  publisher: 'TOEIC 1012',
  content: `Chương 1: Phần Nghe Hiểu (Listening — Part 1 đến Part 4)

1.1 Part 1 — Mô tả tranh (Photographs)

[Hình: Ảnh minh họa Part 1 — Hai nhân viên văn phòng đang trao đổi tài liệu cạnh bàn họp]
Nhấp vào khung ảnh để tải ảnh thật của câu Part 1 (không chèn chữ đè lên ảnh).

1.
(A) They are shaking hands across the desk.
→ Sai — Bẫy hành động: không có động tác bắt tay (shaking hands).
(B) One of the employees is pointing at a document.
→ Đúng — Từ khóa: pointing at a document (chỉ vào tài liệu).
(C) A briefcase is being placed on the floor.
→ Sai — Không có cặp tài liệu đặt dưới sàn (placed on the floor).
(D) The chairs have been stacked against the wall.
→ Sai — Ghế đang đặt quanh bàn, không xếp chồng sát tường (stacked).

1.2 Part 2 — Hỏi – Đáp (Question – Response)

2. Where will the quarterly budget meeting take place?
Dịch: Cuộc họp ngân sách quý sẽ diễn ra ở đâu?
(A) Every Tuesday afternoon.
→ Sai — Bẫy thời gian cho câu hỏi Where (địa điểm).
(B) In Conference Room B on the third floor.
→ Đúng — Trả lời trực tiếp địa điểm (In Conference Room B).
(C) Yes, the budget was approved yesterday.
→ Sai — Bẫy lặp từ "budget" và câu hỏi Wh- không trả lời Yes/No.

3. Would you like me to review the client proposal before Friday?
Dịch: Bạn có muốn tôi xem lại bản đề xuất khách hàng trước thứ Sáu không?
(A) That would be very helpful, thank you.
→ Đúng — Cách chấp nhận lời đề nghị lịch sự tự nhiên.
(B) The view from the balcony is great.
→ Sai — Bẫy đồng âm: review / view.
(C) He proposed a new marketing schedule.
→ Sai — Bẫy biến thể từ: proposal / proposed.

[Ngắt trang]

1.3 Part 3 — Hội thoại ngắn (Conversations)

Man: Hi Rachel, did you hear that the supplier delayed our shipment of printer cartridges?
Woman: Really? That's a problem. We're printing the training manuals for Monday's workshop.
Man: I already called another vendor downtown. They can deliver ten boxes by tomorrow noon, though it costs slightly more.
Woman: Let's go with them. I'll email the accounting office right away to get approval for the extra fee.

32. What problem do the speakers discuss?
(A) A workshop has been postponed unexpectedly.
(B) A delivery of office supplies has been delayed.
(C) A printer in the main lobby is out of order.
(D) A training manual contains several errors.

33. What did the man already do?
(A) He contacted an alternative supplier.
(B) He printed the handouts at another branch.
(C) He submitted a refund request online.
(D) He rescheduled Monday's orientation session.

34. What will the woman do next?
(A) Pick up the boxes downtown.
(B) Call the original vendor to cancel.
(C) Contact the accounting department.
(D) Revise the workshop agenda.

1.4 Part 4 — Bài nói ngắn (Talks)

Good morning, everyone. Before we begin today's safety inspection at the Westside warehouse, I want to remind all team leads about the updated loading dock schedule. Starting next week, incoming freight trucks will arrive through Gate 3 instead of Gate 1 while the pavement near the north entrance is being resurfaced.

Please make sure every driver receives a laminated route map at the security desk. If any delivery is expected after 6:00 P.M., notify the evening supervisor before noon so that additional lighting can be arranged along the side lane.

71. Where is the announcement most likely being made?
(A) At a municipal bus terminal
(B) At a distribution warehouse
(C) At a highway construction site
(D) At a vehicle repair shop

72. Why will trucks use Gate 3 starting next week?
(A) Gate 1 is being repaired and resurfaced.
(B) Larger freight containers require wider lanes.
(C) Security inspections moved to the south building.
(D) Parking spaces near the main office are full.

73. What are listeners asked to do for deliveries after 6:00 P.M.?
(A) Submit a written permit to the city office
(B) Assign an extra driver to the loading dock
(C) Inform the evening supervisor before noon
(D) Keep the north entrance unlocked overnight

[Ngắt trang]

Chương 2: Phần Đọc Hiểu (Reading — Part 5 đến Part 7)

2.1 Part 5 — Hoàn thành câu (Incomplete Sentences)

101. All regional managers are required to submit their travel expense reports _______ the end of the month.
(A) prior to
(B) in spite of
(C) according to
(D) on behalf of

102. The customer service director praised the staff for handling the system outage in a remarkably _______ manner.
(A) profession
(B) professional
(C) professionally
(D) professionalism

103. Because the auditorium seats only two hundred guests, early registration is _______ recommended for all attendees.
(A) strong
(B) strength
(C) strongly
(D) strengthen

2.2 Part 6 — Hoàn thành đoạn văn (Text Completion)

[Đoạn Part 6: 131-134 | e-mail]
To: All Staff <staff@harborline.com>
From: Hannah Tran <htran@harborline.com>
Date: October 14
Subject: Updated Commuter Transit Benefit

Dear Colleagues,

Beginning November 1, Harborline Logistics will expand its commuter transit program to cover monthly rail passes in addition to local bus fares. Employees who wish to enroll must update their payroll profile [blank:131] October 25.

Once your request is verified, the monthly allowance will be credited directly to your transit card. [blank:132] Please note that unused balances will roll over automatically to the following month. For full eligibility details, consult the updated benefits [blank:133] on the company intranet, or contact Human Resources if you have any [blank:134] questions.

Best regards,
Hannah Tran

[Câu hỏi Part 6]
131. (A) by
(B) among
(C) since
(D) beside

132. (A) This adjustment eliminates the need to submit paper receipts each month.
(B) The parking garage will close early this Friday for routine cleaning.
(C) Our annual company picnic has been relocated to Riverside Park.
(D) All temporary badges must be returned to reception before 5:00 P.M.

133. (A) handbook
(B) applicant
(C) luggage
(D) warranty

134. (A) addition
(B) additional
(C) additionally
(D) added

[Ngắt trang]

2.3 Part 7 — Đọc hiểu đoạn kép (Double Passages)

[Đoạn Part 7: 176-180 | Email 1]
To: David Morales <dmorales@greenleafpress.com>
From: Claire Cho <ccho@metroprint.co>
Date: May 8
Subject: Order #4821 — TOEIC Practice Booklets

Dear Mr. Morales,

Thank you for placing your print order for 500 copies of the TOEIC Practice Booklets. Our production team has completed the interior layout proof on 80gsm uncoated white paper as requested. Delivery to your Main Street warehouse is currently scheduled for Tuesday, May 19, between 9:00 A.M. and 11:00 A.M.

Please confirm the final cover quantity by 3:00 P.M. tomorrow so we can begin binding on schedule.

Sincerely,
Claire Cho
Account Coordinator, MetroPrint Co.

[Đoạn Part 7: 176-180 | Email 2]
To: Claire Cho <ccho@metroprint.co>
From: David Morales <dmorales@greenleafpress.com>
Date: May 9
Subject: Re: Order #4821 — TOEIC Practice Booklets

Dear Ms. Cho,

The interior proof looks very clear and easy to read. Because two additional classes registered this morning, could we increase the order from 500 copies to 650 copies? We still need the first 500 copies on May 19, but the remaining 150 copies can be delivered on Friday, May 22.

Best regards,
David Morales

176. What is the purpose of the first e-mail?
(A) To apologize for a paper shortage
(B) To confirm production progress and delivery timing
(C) To request payment for an overdue invoice
(D) To advertise a new binding service

177. Why does Mr. Morales write to Ms. Cho on May 9?
(A) To change the delivery address
(B) To report a printing error on the cover
(C) To request an additional quantity of booklets
(D) To cancel the Tuesday morning shipment

178. When does Mr. Morales need the extra 150 copies?
(A) On May 8
(B) On May 9
(C) On May 19
(D) On May 22`,
};

export const TOEIC_PART7_SAMPLE: SampleManuscriptPreset = {
  type: 'Giáo trình',
  seriesTitle: 'ETS 2026 PRACTICE TESTS',
  seriesSubline: 'READING COMPREHENSION · PART 7',
  brandName: 'TOEIC® READING STUDIO',
  bookTitle: 'TOEIC Part 7 — Reading Comprehension (ETS 2026)',
  subtitle: 'Bộ đề mẫu chuẩn Single, Double & Triple Passages · 20+ Định dạng văn bản thực tế',
  author: 'Biên soạn chuẩn định dạng ETS 2026',
  publishDate: 'Xuất bản 2026',
  publisher: 'Ấn Bản Studio · Khổ A4',
  content: `[Part 7: TEST 01]

[Đoạn Part 7: 147-148 | coupon]
[Tiêu đề: HARBORVIEW ROASTERY & BAKERY]
[Phụ đề: 25% OFF ANY SPECIALTY COFFEE & PASTRY COMBO]

Present this coupon at any Harborview Roastery location before **July 31** to enjoy 25% off your morning combo purchase. Valid Monday through Friday between 6:30 A.M. and 11:00 A.M.

*Limit one coupon per customer per visit. Cannot be combined with loyalty rewards or seasonal promotions.*

[Câu hỏi Part 7]
147. What is offered by the coupon?
(A) A free pastry with every coffee purchase
(B) A discount on a combined coffee and pastry order
(C) A complimentary upgrade to a large beverage
(D) Reduced prices on weekend brunch platters

148. When can the coupon be used?
(A) On Saturday mornings
(B) During weekday mornings
(C) Any evening before July 31
(D) Only on a customer's first visit

[Đoạn Part 7: 149-150 | text-message chain]
[Tiêu đề: Wednesday, October 15]
Nadia Brooks (10:04 A.M.) | Hi Owen, did the technician finish calibrating the sound system in Auditorium A?
Owen Park (10:07 A.M.) | Almost—he found a loose cable near the podium and went to the supply room for a replacement.
Nadia Brooks (10:09 A.M.) | Thanks for the update. Our keynote speaker, Dr. Lin, arrives at 10:45 A.M. for a quick microphone check.
Owen Park (10:11 A.M.) | No problem. Everything will be ready by 10:30 A.M. I will text you once we run the final test.

[Câu hỏi Part 7]
149. What caused a slight delay in Auditorium A?
(A) The keynote speaker arrived late.
(B) A damaged cable needed to be replaced.
(C) The supply room was temporarily locked.
(D) The wrong microphones were delivered.

150. At 10:11 A.M., what does Mr. Park mean when he writes, "No problem"?
(A) He can greet Dr. Lin at the entrance.
(B) He has already completed the microphone test.
(C) The sound system will be ready before Dr. Lin arrives.
(D) Another auditorium is available for the lecture.

[Ngắt trang]

[Đoạn Part 7: 155-157 | article | 2cot]
[Tiêu đề: Westbridge Rail Introduces Quiet Commuter Cars]
[Phụ đề: New policy aims to improve passenger comfort on peak-hour express routes]
[Tác giả: By Samuel Ortega]

WESTBRIDGE — Starting Monday, November 3, Westbridge Regional Rail will designate the rear carriage of every morning and evening express train as a **Quiet Zone**. [ins:1] Inside these marked carriages, passengers are asked to silence mobile devices, refrain from phone calls, and keep conversations brief and quiet.

"Many of our daily riders spend forty minutes each way reading reports or preparing for meetings," said Transit Director Fiona Caldwell. [ins:2] "Creating a calm cabin environment was the top request in our annual commuter survey." Conductors will distribute informational bookmarks throughout the first week to help travelers adapt smoothly. [ins:3] If ridership feedback remains positive during the three-month trial, the authority plans to expand Quiet Zones to weekend intercity services next spring. [ins:4]

[Câu hỏi Part 7]
155. What is the main subject of the article?
(A) An increase in express train ticket prices
(B) The launch of designated quiet train carriages
(C) The renovation of Westbridge Central Station
(D) A reduction in weekend intercity train routes

156. How did Westbridge Rail learn that passengers wanted Quiet Zones?
(A) Through an annual rider survey
(B) From suggestions submitted by conductors
(C) During a public town-hall meeting
(D) By monitoring social media comments

157. In which of the positions marked [1], [2], [3], and [4] does the following sentence best belong?
"Passengers who wish to take calls may sit in any of the other four carriages."
(A) [1]
(B) [2]
(C) [3]
(D) [4]

[Ngắt trang]

[Cụm Part 7: 176-180 | Web page and e-mail]

[Đoạn Part 7: Web page]
[Web: https://www.verdanthostels.com/groups]
[Menu: Rooms | Group Bookings* | Dining | Tours | Contact]
[Tiêu đề: Verdant City Hostel — Group Packages]
[Phụ đề: Affordable, modern stays for university clubs and conference teams]

| Package Tier | Capacity | Nightly Rate | Included Amenities |
|---|---|---|---|
| ==Standard Dormitory Options== |
| Academic Six | Up to 6 guests | $210 | Breakfast, Wi-Fi, Lockers |
| Team Twelve | Up to 12 guests | $390 | Breakfast, Wi-Fi, Meeting Lounge |
| ==Private Studio Options== |
| Faculty Suite | Up to 4 guests | $280 | Breakfast, Private Bath, Work Desk |

*All group reservations of three or more nights receive a complimentary guided walking tour of the historic district.

[Đoạn Part 7: e-mail]
[Nhãn: *E-mail*]
To: Group Desk <groups@verdanthostels.com>
From: Kenji Takahashi <ktakahashi@pacificdesign.edu>
Date: August 19
Subject: Reservation Inquiry — Architecture Field Trip

Dear Verdant Group Desk,

I am organizing a three-night study trip for ten architecture students and two faculty advisors from September 18 to September 21. We would like to book one **Team Twelve** package for the students and one **Faculty Suite** for the advisors.

Could we also schedule our complimentary walking tour for the afternoon of September 19? We plan to visit the municipal museum in the morning and return by 1:30 P.M.

Sincerely,
[Chữ ký: Kenji Takahashi]
Kenji Takahashi
Department Coordinator, Pacific Design Institute

[Câu hỏi Part 7]
176. What is included in the Team Twelve package but NOT in the Academic Six package?
(A) Daily breakfast
(B) Wireless Internet access
(C) Access to a meeting lounge
(D) A private bathroom

177. Why does Mr. Takahashi qualify for a free guided walking tour?
(A) He is traveling with university faculty.
(B) His group is staying for at least three nights.
(C) He booked more than one month in advance.
(D) His department has stayed at the hostel before.

178. What is the nightly accommodation cost for Mr. Takahashi's entire group?
(A) $390
(B) $490
(C) $600
(D) $670

179. How many people in total are attending the field trip?
(A) 10
(B) 12
(C) 14
(D) 16

180. When does Mr. Takahashi want the walking tour to take place?
(A) On the evening of September 18
(B) On the morning of September 19
(C) On the afternoon of September 19
(D) On September 21 before departure

[Ngắt trang]

[Cụm Part 7: 186-190 | calendar, order form, and online review]

[Đoạn Part 7: calendar]
[Tiêu đề: Meadowbrook Print Studio — Production Schedule (June 9–12)]

| Time | Mon, June 9 | Tue, June 10 | Wed, June 11 | Thu, June 12 |
|---|---|---|---|---|
| 9:00 A.M. | Press Setup | Brochure Run #410 | Catalog Proofing | Express Flyers |
| 10:00 A.M. | ^ | ^ | Equipment Check | Poster Binding |
| 1:00 P.M. | Business Cards | Packaging Labels | Client Pickup | Delivery Dispatch |

[Đoạn Part 7: order form]
[Đầu 2 cột]
**Meadowbrook Print Studio**
780 Millbrook Road, Suite 4
||\n**Order #MP-410**
Submitted: June 6
[/Đầu 2 cột]

**Delivery Method:** [x] Studio Pickup   [ ] Local Courier

| Product Description | Quantity | Price |
|---|---|---|
| Tri-fold Color Brochures (Matte) | 1,000 | $240.00 |
| Custom Die-Cut Stickers | 500 | $75.00 |
| Subtotal | | $315.00 |
| Rush Processing Fee | | $35.00 |
| **TOTAL** | | **$350.00** |

[Đoạn Part 7: online review]
[Web: https://www.localprintreviews.com/meadowbrook]
[Sao: 4/5]
[Tiêu đề: Crisp color quality, slightly busy pickup counter]

We placed a rush order for tri-fold brochures and stickers ahead of our community art fair. The print colors came out vibrant and sharp, and everything was ready on Wednesday afternoon as promised. My only minor complaint is that the pickup desk had a fifteen-minute wait because only one staff member was on duty.

*— Reviewed by Hannah Cho on June 14*

[Câu hỏi Part 7]
186. According to the production schedule, how long is Brochure Run #410 scheduled to run?
(A) One hour
(B) Two hours
(C) Three hours
(D) Four hours

187. On what day were Ms. Cho's brochures printed?
(A) June 6
(B) June 9
(C) June 10
(D) June 11

188. How did Ms. Cho obtain her completed order?
(A) By local courier delivery
(B) By picking it up at the studio
(C) By postal express mail
(D) Through a coworker on Thursday

189. How much extra did Ms. Cho pay for expedited processing?
(A) $35.00
(B) $75.00
(C) $240.00
(D) $350.00

190. What aspect of Meadowbrook Print Studio did Ms. Cho criticize?
(A) The faded brochure colors
(B) A delay in the printing deadline
(C) A brief wait at the pickup counter
(D) An incorrect sticker quantity

[Kết thúc Part 7]`,
};


