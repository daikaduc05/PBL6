# ruff: noqa: E501 - long lines are SQL statements and Vietnamese lesson text
"""Run from the repository root to regenerate the printable study guide."""

import json
from collections import defaultdict
from pathlib import Path

from ingest_dataset import add_roadmaps, read_xlsx, records, uid


def main():
    root = Path(__file__).resolve().parents[2]
    lessons = records(read_xlsx(root / "Dataset_EnglishSelfStudy.xlsx"), "lessons", 7)
    start = len(lessons)
    cats, quizzes, questions, options = [], [], [], []
    add_roadmaps(cats, lessons, quizzes, questions, options)
    answers = {}
    choices = defaultdict(list)
    for key, choice, correct in options:
        choices[key].append(choice)
        if correct == "TRUE":
            answers[key] = choice
    guide = [
        """# Giáo án tự học TOEIC và IELTS

- TOEIC đi từ 450 qua 700 đến 900.
- IELTS đi từ Beginner qua 5.5 đến 7.0+.

Các mốc điểm định hướng độ khó. Quiz kiểm tra kiến thức từng bài, không quy đổi sang điểm thi.

Mỗi chặng học trong sáu tuần. Học ba bài liên tiếp mỗi tuần vào thứ Hai, Tư và Sáu. Bài 18 là bài ôn tập tổng hợp. Chủ nhật làm lại câu sai và xem lại bản ghi âm hoặc bài viết. Với bài nói, kiểm tra độ rõ, cách nối ý và ví dụ cụ thể. Với bài viết, kiểm tra yêu cầu đề, bằng chứng và lỗi ngữ pháp.

Cuối chặng, thử làm lại cả 108 câu sau 48 giờ. Gợi ý chuyển chặng khi đạt ít nhất 90 câu và hoàn thành các bài thực hành. Nếu chưa đạt, ôn lại những bài có từ hai lỗi trở lên."""
    ]
    courses = []
    for slug, name, parent, _ in cats:
        if not parent:
            continue
        units = sorted(
            (code, title) for code, category, title, *_ in lessons[start:] if category == slug
        )
        courses.append(
            dict(
                slug=slug,
                name=name,
                track=parent,
                level=next(row[4].lower() for row in lessons if row[1] == slug),
                lessons=[
                    dict(id=uid("lesson", code), title=title.split(" · ", 2)[2])
                    for code, title in units
                ],
            )
        )
        guide.append(f"## {name}")
        key_list = []
        for code, category, title, body, *_ in lessons[start:]:
            if category != slug:
                continue
            guide.extend(["### " + title, body.replace("## ", "#### "), "#### Quiz"])
            for key, quiz, prompt, _ in questions:
                if quiz == code:
                    prompt = prompt.split("\n\n")[-1].replace("Trong đoạn trên", "Trong đoạn mẫu")
                    guide.append(f"- {prompt}\n  " + " · ".join(choices[key]))
                    key_list.append(answers[key])
        guide.append("### Đáp án " + name)
        for i in range(0, len(key_list), 6):
            guide.append(f"- Bài {i // 6 + 1:02} — " + " · ".join(key_list[i : i + 6]))
    (root / "Frontend/src/lib/courses.json").write_text(
        json.dumps(courses, ensure_ascii=False, indent=2) + "\n"
    )
    (root / "Backend" / "db" / "Giao_an_TOEIC_IELTS.md").write_text("\n\n".join(guide) + "\n")


if __name__ == "__main__":
    main()
