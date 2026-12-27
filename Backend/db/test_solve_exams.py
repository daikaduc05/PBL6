from solve_exams import solve

DRAFT = ["P|One / Two", "U|Pick|a|b|c|d", "# Part 2", "U|Pick|a|b|c|d"]


def test_agreement_becomes_a_question_with_the_answer_first():
    seen = []

    def answer(prompt, passage, choices):
        seen.append(passage)
        return choices.index("c"), "vì | c\nđúng"

    lines, unsure = solve(DRAFT, answer, runs=3)
    assert lines[1] == "Q|Pick|c|a|b|d|vì / c đúng"
    assert unsure == []
    assert seen == ["One\nTwo"] * 3 + [""] * 3


def test_always_picking_the_first_choice_is_not_agreement():
    lines, unsure = solve(DRAFT, lambda *_: (0, "note"), runs=3)
    assert lines == DRAFT
    assert unsure == [2, 4]
