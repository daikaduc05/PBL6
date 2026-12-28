# Rule: nguồn nào được dùng để làm đề

Áp dụng cho mọi bài đọc và câu hỏi đưa vào `Backend/db/exams`. App miễn phí hay
thu phí không làm thay đổi rule này.

1. **Chỉ lấy từ nguồn trong bảng dưới.** Muốn thêm nguồn thì mở PR sửa bảng, kèm
   link tới trang ghi rõ quyền dùng lại.
2. **Không lấy đề có sẵn** của ETS, IELTS/Cambridge, study4 hay trang luyện thi
   khác, kể cả khi viết lại từng câu, trừ khi có văn bản cho phép.
3. **Tôn trọng robots.txt**, gửi từng request một, cách nhau ít nhất 2 giây.
4. **Không lấy ảnh, audio, video.** Chúng thường có giấy phép riêng.
5. **Lưu nguồn gốc**: URL, giấy phép, ngày lấy. Đề phải ghi nguồn trong bài đọc.
6. **Câu hỏi do dự án tự soạn** từ bài đọc, không dùng quiz có sẵn của trang nguồn.
7. **Người duyệt trước khi import.** AI đồng ý với nhau vẫn có thể sai.

## Nguồn được dùng

| Nguồn | Quyền dùng lại | Điều kiện | Script |
|---|---|---|---|
| VOA Learning English | [Public domain, cho phép cả mục đích thương mại](https://learningenglish.voanews.com/p/6861.html) | Ghi nguồn `learningenglish.voanews.com`; bỏ bài của AP, Reuters, AFP | `fetch_voa.py` |

`fetch_voa.py` lọc chặt hơn điều kiện của VOA. Nó chỉ nhận bài có dòng ghi tác giả
ở cuối, và loại bài viết cho nơi khác, bài "adapted", hoặc bài có nhắc tên hãng
tin, báo khác ở bất cứ đâu. Chuyên mục American Stories không dùng, vì truyện gốc có
thể còn bản quyền.

## Đã xem, chưa dùng

| Nguồn | Lý do |
|---|---|
| Wikipedia / Simple Wikipedia | CC BY-SA: bài đã sửa phải giữ cùng giấy phép và ghi rõ là đã sửa; robots.txt chặn đường dẫn API |

## Cách chạy

```bash
python3 Backend/db/exam_pipeline/fetch_voa.py --limit 10   # tải bài vào articles/
python3 Backend/db/exam_pipeline/load_articles.py --apply  # lưu vào DB dạng bản nháp
OPENAI_API_KEY=... python3 Backend/db/exam_pipeline/write_questions.py \
    Backend/db/exam_pipeline/articles/<bài>.json --track ielts draft.txt
OPENAI_API_KEY=... python3 Backend/db/solve_exams.py draft.txt solved.txt
# đọc và sửa solved.txt, chép vào Backend/db/exams/, rồi:
python3 Backend/db/ingest_exams.py                         # chỉ kiểm tra
```
