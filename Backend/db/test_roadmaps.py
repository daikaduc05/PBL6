import unittest
from collections import Counter
from pathlib import Path

from ingest_dataset import add_roadmaps, read_xlsx, records


class RoadmapTests(unittest.TestCase):
    def test_course_integrity(self):
        root = Path(__file__).resolve().parents[2]
        lessons = records(read_xlsx(root / "Dataset_EnglishSelfStudy.xlsx"), "lessons", 7)
        start = len(lessons)
        cats, quizzes, questions, options = [], [], [], []
        add_roadmaps(cats, lessons, quizzes, questions, options)
        added = lessons[start:]
        self.assertEqual(len(added), 108)
        self.assertEqual(Counter(row[1] for row in added), {c[0]: 18 for c in cats if c[2]})
        self.assertEqual(Counter(q[1] for q in quizzes), {r[0]: 1 for r in added})
        self.assertEqual(Counter(q[1] for q in questions), {z[0]: 6 for z in quizzes})
        self.assertEqual(len({q[2] for q in questions}), 648)
        self.assertEqual(Counter(o[0] for o in options), {q[0]: 3 for q in questions})
        self.assertEqual(
            Counter(o[0] for o in options if o[2] == "TRUE"), {q[0]: 1 for q in questions}
        )
        for key, _, prompt, _ in questions:
            if key.endswith("-2"):
                self.assertEqual(prompt.count("___"), 1)
        guide = Path(__file__).with_name("Giao_an_TOEIC_IELTS.md").read_text()
        for _, _, title, body, *_ in added:
            self.assertIn("### " + title, guide)
            self.assertIn(body.replace("## ", "#### "), guide)
