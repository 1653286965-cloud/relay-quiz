#!/usr/bin/env python3
"""Extract the three learning modules from the reviewed DOCX files.

This is a build-time script. The PWA only ships the generated JSON files and
never parses DOCX files at runtime.

For chapter 1 and chapter 2 short answers, the concise teacher-standard DOCX
files are authoritative. The older chapter documents remain the source for
objective questions and fill-in answers only.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from docx import Document
from docx.text.paragraph import Paragraph

from build_ppt_references import build_references, render as render_ppt, render_coverage_report


PROJECT_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = PROJECT_DIR.parent
DATA_DIR = PROJECT_DIR / "src" / "data"
CLASSROOM_FILL_FILE = PROJECT_DIR / "scripts" / "content" / "classroom-fills.json"

SOURCES = [
    {
        "id": "chapter-01",
        "title": "第一章 概述",
        "shortTitle": "第一章概述",
        "description": "继电保护作用、四项基本要求、保护区重叠与体系构成",
        "file": "第一章概述100题复习解析.docx",
    },
    {
        "id": "chapter-02",
        "title": "第二章 电流保护",
        "shortTitle": "第二章电流保护",
        "description": "三段式电流保护、方向元件、零序保护与小电流接地",
        "file": "第二章电网的电流保护单选题40题解析.docx",
    },
    {
        "id": "chapter-04",
        "title": "第四章 纵联保护",
        "shortTitle": "第四章纵联保护",
        "description": "纵联保护原理、通信通道、闭锁式与允许式判据",
        "file": "第四章输电线路纵联保护专项测验解析.docx",
    },
    {
        "id": "chapter-05",
        "title": "第五章 自动重合闸",
        "shortTitle": "第五章自动重合闸",
        "description": "自动重合闸分类、前加速与后加速、单相重合与潜供电流",
        "file": "第五章输电线路自动重合闸专项测验解析.docx",
    },
    {
        "id": "midterm",
        "title": "期中测验",
        "shortTitle": "期中测验",
        "description": "概述、电流、距离、纵联与重合闸综合训练",
        "file": "继电保护原理期中测验解析.docx",
    },
]

EXPECTED = {
    "chapter-01": {"single": 40, "multiple": 10, "judgment": 30, "fill": 0, "short": 20},
    "chapter-02": {"single": 40, "multiple": 0, "judgment": 30, "fill": 25, "short": 10},
    "chapter-04": {"single": 8, "multiple": 0, "judgment": 5, "fill": 5, "short": 0},
    "chapter-05": {"single": 8, "multiple": 0, "judgment": 5, "fill": 5, "short": 0},
    "midterm": {"single": 10, "multiple": 0, "judgment": 3, "fill": 4, "short": 2},
}

SHORT_OVERRIDES = {
    "chapter-01": {
        "file": "第一章概述简答题满分答案81-100题.docx",
        "first": 81,
        "last": 100,
    },
    "chapter-02": {
        "file": "第二章电网的电流保护简答题满分答案.docx",
        "first": 1,
        "last": 10,
    },
}


def normalize(text: str) -> str:
    return re.sub(r"[\s\u00a0]+", " ", text).strip()


def extract_short_override(source_id: str) -> tuple[list[dict[str, Any]], bytes]:
    """Read one concise recitation DOCX produced from the backend standard answers."""
    config = SHORT_OVERRIDES[source_id]
    path = WORKSPACE_DIR / config["file"]
    raw = path.read_bytes()
    paragraphs = Document(path).paragraphs
    shorts: list[dict[str, Any]] = []
    pending: tuple[int, str] | None = None

    for paragraph in paragraphs:
        style_name = paragraph.style.name
        text = normalize(paragraph.text)
        if style_name == "背诵题目":
            if pending is not None:
                raise ValueError(f"{config['file']}: question {pending[0]} has no answer")
            match = re.match(r"^(\d+)[．.]\s*(.+)$", text)
            if not match:
                raise ValueError(f"{config['file']}: malformed short-answer prompt: {text[:80]}")
            pending = (int(match.group(1)), match.group(2).strip())
        elif style_name == "标准答案":
            if pending is None:
                raise ValueError(f"{config['file']}: standard answer has no prompt")
            original_no, stem = pending
            if not text or "评分建议" in text:
                raise ValueError(f"{config['file']}: short answer {original_no} is empty or contains scoring notes")
            shorts.append(
                {
                    "id": f"short:{source_id}:{original_no}",
                    "module": "short",
                    "sourceId": source_id,
                    "originalNo": original_no,
                    "prompt": stem,
                    "answerBlocks": [{"type": "paragraph", "text": text}],
                    "detailBlocks": [],
                }
            )
            pending = None

    if pending is not None:
        raise ValueError(f"{config['file']}: question {pending[0]} has no answer")
    expected_numbers = list(range(config["first"], config["last"] + 1))
    actual_numbers = [item["originalNo"] for item in shorts]
    if actual_numbers != expected_numbers:
        raise ValueError(
            f"{config['file']}: short-answer numbers {actual_numbers} != expected {expected_numbers}"
        )
    return shorts, raw


def clean_stem(text: str) -> tuple[int, str]:
    value = normalize(text)
    match = re.match(r"^(\d+)[．.]\s*(.+)$", value)
    if not match:
        raise ValueError(f"Question stem has no original number: {value[:80]}")
    return int(match.group(1)), match.group(2)


def source_stem(source_id: str, text: str) -> tuple[int, str]:
    """Return the printed question number, including the midterm's unnumbered figure prompt."""
    try:
        return clean_stem(text)
    except ValueError:
        value = normalize(text)
        if source_id == "midterm" and value.startswith("如图1所示单侧电源网络"):
            return 19, value
        raise


def strip_prefix(text: str, prefixes: tuple[str, ...]) -> str:
    value = normalize(text)
    for prefix in prefixes:
        if value.startswith(prefix):
            return value[len(prefix) :].strip()
    return value


def parse_answer_line(text: str) -> tuple[str, str]:
    value = text.strip()
    if not value.startswith("【答案】"):
        raise ValueError(f"Unexpected answer line: {value[:80]}")
    body = value.removeprefix("【答案】")
    parts = body.split("\u3000\u3000", 1)
    answer = parts[0].strip()
    location = ""
    if len(parts) == 2:
        location = re.sub(r"^【[^】]+】\s*", "", parts[1].strip())
    return answer, location


def following_blocks(paragraphs: list[Paragraph], start: int) -> list[Paragraph]:
    result: list[Paragraph] = []
    for paragraph in paragraphs[start + 1 :]:
        if paragraph.style.name in {"题干", "Heading 1", "Heading 2"}:
            break
        result.append(paragraph)
    return result


def option_from_text(text: str) -> dict[str, str]:
    value = normalize(text)
    match = re.match(r"^([A-D])[．.]\s*(.+)$", value)
    if not match:
        raise ValueError(f"Malformed option: {value[:80]}")
    return {"key": match.group(1), "text": match.group(2)}


def extract_fill(
    source_id: str, original_no: int, stem: str, answer: str, analysis: str, location: str
) -> dict[str, Any]:
    answers = [part.strip() for part in re.split(r"[；;]", answer) if part.strip()]
    blanks = stem.count("____")
    if blanks == 0 or blanks != len(answers):
        raise ValueError(f"{source_id} fill {original_no}: {blanks} blanks, {len(answers)} answers")
    prompt_parts = stem.split("____")
    if len(prompt_parts) != len(answers) + 1:
        raise ValueError(f"{source_id} fill {original_no}: cannot map blanks")
    return {
        "id": f"fill:{source_id}:{original_no}",
        "module": "fill",
        "sourceId": source_id,
        "originalNo": original_no,
        "prompt": stem,
        "promptParts": prompt_parts,
        "answers": answers,
        "analysis": analysis,
        "location": location,
    }


def extract_classroom_fills() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Read the manually reviewed fill questions transcribed from the classroom slide."""
    raw = CLASSROOM_FILL_FILE.read_bytes()
    payload = json.loads(raw.decode("utf-8"))
    if payload.get("schemaVersion") != 1:
        raise ValueError(f"{CLASSROOM_FILL_FILE}: unsupported schema version")
    source = payload["source"]
    fills: list[dict[str, Any]] = []
    for item in payload["items"]:
        original_no = int(item["originalNo"])
        stem = normalize(item["prompt"])
        answers = [str(answer).strip() for answer in item["answers"]]
        if not answers or any(not answer for answer in answers):
            raise ValueError(f"{source['id']} fill {original_no}: answers must not be empty")
        if stem.count("____") != len(answers):
            raise ValueError(f"{source['id']} fill {original_no}: blank and answer counts differ")
        analysis = normalize(item["analysis"])
        location = normalize(item["location"])
        if not analysis or not location:
            raise ValueError(f"{source['id']} fill {original_no}: analysis and location are required")
        fills.append(
            {
                "id": f"fill:{source['id']}:{original_no}",
                "module": "fill",
                "sourceId": source["id"],
                "originalNo": original_no,
                "prompt": stem,
                "promptParts": stem.split("____"),
                "answers": answers,
                "analysis": analysis,
                "location": location,
            }
        )
    actual_numbers = [item["originalNo"] for item in fills]
    if actual_numbers != [1, 2, 3, 4, 6, 7, 8, 9, 10]:
        raise ValueError(f"{source['id']}: unexpected question numbers {actual_numbers}")
    counts = {
        "objective": 0,
        "single": 0,
        "multiple": 0,
        "judgment": 0,
        "fill": len(fills),
        "short": 0,
    }
    manifest = {
        **source,
        "file": CLASSROOM_FILL_FILE.relative_to(PROJECT_DIR).as_posix(),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "counts": counts,
    }
    return fills, manifest


MIDTERM_SHORT_ANSWERS: dict[int, dict[str, Any]] = {
    18: {
        "answerBlocks": [
            {
                "type": "paragraph",
                "text": "定时限过电流保护既要躲过正常运行时的最大负荷，又要计及外部故障切除后电动机自启动造成的短时电流冲击；外部故障消失、电流回落后继电器还必须可靠返回。基本整定式为：",
            },
            {
                "type": "formula",
                "html": "I<sub>op</sub><sup>Ⅲ</sup> = (K<sub>rel</sub>K<sub>ss</sub> ÷ K<sub>re</sub>) · I<sub>L.max</sub>",
            },
            {
                "type": "paragraph",
                "label": "可靠系数 Krel",
                "text": "计及保护装置测量误差、互感器与继电器整定误差、计算误差以及负荷和运行方式波动。Krel＞1，用来使动作电流留有可靠裕度，保证保护不在正常最大负荷或整定边界附近误动；取值过大会降低灵敏度。",
            },
            {
                "type": "paragraph",
                "label": "自启动系数 Kss",
                "text": "外部短路使母线电压降低，电动机转速下降或停转；电压恢复后大量电动机同时自启动，短时电流可达到正常最大负荷电流的若干倍。Kss等于自启动冲击电流与稳态最大负荷电流之比，通常大于1，使保护躲过这一短时冲击，待启动结束、电流回落后可靠返回。",
            },
            {
                "type": "paragraph",
                "label": "返回系数 Kre",
                "text": "Kre等于返回电流与动作电流之比，恒小于1。为保证外部故障切除、电压恢复并经过自启动后，电流降到最大负荷时继电器已经可靠返回，必须满足Kre×Iop＞IL.max，因此Kre放在整定式分母中，使动作值相应提高。",
            },
            {
                "type": "paragraph",
                "label": "综合关系",
                "text": "分子中的Krel、Kss和分母中的Kre均使动作电流增大：三者分别保证留出可靠性裕度、躲过自启动冲击和动作后可靠返回。整定后还需按近后备和远后备范围校验灵敏系数。",
            },
        ],
        "detailBlocks": [],
    },
    19: {
        "answerBlocks": [
            {
                "type": "paragraph",
                "label": "故障电流路径",
                "text": "电源只接在A侧，短路电流由电源经A侧QF1、线路AB流向AB末端k点，不流过B侧QF2和线路BC。因此保护1能感受故障电流，保护2各段均无故障电流输入。",
            },
            {
                "type": "paragraph",
                "label": "保护1各段",
                "text": "Ⅰ段按躲过本线路末端最大三相短路电流整定，末端故障时Ⅰ段不启动；近末端短路电流远大于Ⅱ、Ⅲ段动作值，故Ⅱ段和Ⅲ段同时启动。",
            },
            {
                "type": "paragraph",
                "label": "最终动作",
                "text": "Ⅱ段只与下级Ⅰ段配合，延时短于作为后备的Ⅲ段。Ⅱ段先到时并出口，使QF1跳闸；故障电流消失后，尚未到时的Ⅲ段返回。",
            },
            {
                "type": "table",
                "headers": ["保护", "Ⅰ段", "Ⅱ段", "Ⅲ段", "最终动作"],
                "rows": [
                    ["保护1（A侧）", "不启动", "启动", "启动", "Ⅱ段延时到达后动作，跳开QF1"],
                    ["保护2（B侧）", "不启动", "不启动", "不启动", "故障在其背后，CT无故障电流，不动作"],
                ],
            },
            {
                "type": "paragraph",
                "label": "结论",
                "text": "保护1的Ⅱ段、Ⅲ段启动，Ⅰ段不启动；保护2各段均不启动。最终由保护1的Ⅱ段动作，跳开QF1。",
            },
        ],
        "detailBlocks": [],
    },
}


def extract_source(source: dict[str, str]) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    path = WORKSPACE_DIR / source["file"]
    raw = path.read_bytes()
    document = Document(path)
    paragraphs = document.paragraphs
    questions: list[dict[str, Any]] = []
    fills: list[dict[str, Any]] = []
    shorts: list[dict[str, Any]] = []
    short_source_meta: dict[str, str] = {}
    if source["id"] in SHORT_OVERRIDES:
        shorts, short_raw = extract_short_override(source["id"])
        short_source_meta = {
            "shortFile": SHORT_OVERRIDES[source["id"]]["file"],
            "shortSha256": hashlib.sha256(short_raw).hexdigest(),
        }
    seen_short_numbers: set[int] = set()

    for index, paragraph in enumerate(paragraphs):
        if paragraph.style.name != "题干" or not normalize(paragraph.text):
            continue
        original_no, stem = source_stem(source["id"], paragraph.text)
        blocks = following_blocks(paragraphs, index)
        options = [option_from_text(item.text) for item in blocks if item.style.name == "选项"]
        answer_lines = [item.text for item in blocks if item.style.name == "答案行"]
        analyses = [item.text for item in blocks if item.style.name == "解析正文"]

        if options and answer_lines and analyses:
            answer, location = parse_answer_line(answer_lines[0])
            if len(options) == 2:
                question_type = "judgment"
                if answer not in {"对", "错"}:
                    raise ValueError(f"Unexpected judgment answer: {source['id']} {original_no} {answer}")
                correct_keys = ["A" if answer == "对" else "B"]
            elif len(options) == 4:
                if re.search(r"[、，,]", answer):
                    question_type = "multiple"
                    correct_keys = [key.strip() for key in re.split(r"[、，,]", answer) if key.strip()]
                else:
                    question_type = "single"
                    correct_keys = [answer]
            else:
                raise ValueError(f"Unexpected option count: {source['id']} {original_no}")
            questions.append(
                {
                    "id": f"q:{source['id']}:{question_type}:{original_no}",
                    "sourceId": source["id"],
                    "originalNo": original_no,
                    "type": question_type,
                    "stem": stem,
                    "options": options,
                    "correctKeys": sorted(correct_keys),
                    "analysis": strip_prefix(analyses[0], ("解析：",)),
                    "location": location,
                }
            )
            continue

        if not options and answer_lines and analyses:
            answer, location = parse_answer_line(answer_lines[0])
            fills.append(
                extract_fill(
                    source["id"],
                    original_no,
                    stem,
                    answer,
                    strip_prefix(analyses[0], ("解析：",)),
                    location,
                )
            )
            continue

        if source["id"] == "chapter-01" and source["id"] not in SHORT_OVERRIDES:
            reference_paragraphs = [
                normalize(item.text)
                for item in blocks
                if item.style.name == "简答参考答案" and normalize(item.text)
            ]
            reminder_paragraphs = [
                normalize(item.text)
                for item in blocks
                if item.style.name == "失分提醒" and normalize(item.text)
            ]
            if reference_paragraphs:
                answer_blocks = [
                    {
                        "type": "paragraph",
                        "text": strip_prefix(item, ("【参考答案】",)),
                    }
                    for item in reference_paragraphs
                ]
                detail_blocks = [
                    {
                        "type": "paragraph",
                        "text": strip_prefix(item, ("【失分提醒】",)),
                    }
                    for item in reminder_paragraphs
                ]
                shorts.append(
                    {
                        "id": f"short:{source['id']}:{original_no}",
                        "module": "short",
                        "sourceId": source["id"],
                        "originalNo": original_no,
                        "prompt": stem,
                        "answerBlocks": answer_blocks,
                        "detailBlocks": detail_blocks,
                    }
                )
                seen_short_numbers.add(original_no)

    if source["id"] == "midterm":
        for original_no, content in MIDTERM_SHORT_ANSWERS.items():
            stem_paragraph = next(
                paragraph
                for paragraph in paragraphs
                if paragraph.style.name == "题干"
                and normalize(paragraph.text)
                and source_stem(source["id"], paragraph.text)[0] == original_no
            )
            _, stem = source_stem(source["id"], stem_paragraph.text)
            shorts.append(
                {
                    "id": f"short:{source['id']}:{original_no}",
                    "module": "short",
                    "sourceId": source["id"],
                    "originalNo": original_no,
                    "prompt": stem,
                    "answerBlocks": content["answerBlocks"],
                    "detailBlocks": content["detailBlocks"],
                }
            )

    counts = Counter(question["type"] for question in questions)
    actual = {
        "single": counts["single"],
        "multiple": counts["multiple"],
        "judgment": counts["judgment"],
        "fill": len(fills),
        "short": len(shorts),
    }
    if actual != EXPECTED[source["id"]]:
        raise ValueError(f"{source['id']} counts {actual} != {EXPECTED[source['id']]}")

    manifest = {
        "id": source["id"],
        "title": source["title"],
        "shortTitle": source["shortTitle"],
        "description": source["description"],
        "file": source["file"],
        "sha256": hashlib.sha256(raw).hexdigest(),
        "counts": {
            "objective": len(questions),
            "single": counts["single"],
            "multiple": counts["multiple"],
            "judgment": counts["judgment"],
            "fill": len(fills),
            "short": len(shorts),
        },
    }
    manifest.update(short_source_meta)
    return questions, fills, shorts, manifest


def build_content() -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    all_questions: list[dict[str, Any]] = []
    all_fills: list[dict[str, Any]] = []
    all_shorts: list[dict[str, Any]] = []
    manifests: list[dict[str, Any]] = []
    for source in SOURCES:
        questions, fills, shorts, manifest = extract_source(source)
        all_questions.extend(questions)
        all_fills.extend(fills)
        all_shorts.extend(shorts)
        manifests.append(manifest)

    classroom_fills, classroom_manifest = extract_classroom_fills()
    all_fills.extend(classroom_fills)
    manifests.append(classroom_manifest)

    if len(all_questions) != 189 or len(all_fills) != 48 or len(all_shorts) != 32:
        raise ValueError(
            f"Unexpected totals: objective={len(all_questions)}, fill={len(all_fills)}, short={len(all_shorts)}"
        )
    if sum(len(item["answers"]) for item in all_fills) != 61:
        raise ValueError("Unexpected fill blank total")
    ids = [item["id"] for item in [*all_questions, *all_fills, *all_shorts]]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate study item id")

    ppt_payload = build_references(all_questions, all_fills, all_shorts)
    references = ppt_payload["referencesByItem"]
    for item in [*all_questions, *all_fills, *all_shorts]:
        item["pptRefs"] = references.get(item["id"], [])

    questions_payload = {
        "schemaVersion": 1,
        "sources": manifests,
        "questions": all_questions,
    }
    study_payload = {
        "schemaVersion": 1,
        "sources": manifests,
        "fills": all_fills,
        "shorts": all_shorts,
    }
    return questions_payload, study_payload, ppt_payload


def render_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False, indent=2) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="verify generated files are current")
    args = parser.parse_args()
    questions_payload, study_payload, ppt_payload = build_content()
    rendered = {
        DATA_DIR / "questions.generated.json": render_json(questions_payload),
        DATA_DIR / "study.generated.json": render_json(study_payload),
        DATA_DIR / "ppt.generated.json": render_ppt(ppt_payload),
    }
    report_path = PROJECT_DIR / "docs" / "ppt-coverage.md"
    report_content = render_coverage_report(
        ppt_payload, questions_payload["questions"], study_payload["fills"], study_payload["shorts"]
    )
    if args.check:
        stale = [
            str(path.relative_to(PROJECT_DIR))
            for path, content in rendered.items()
            if not path.exists() or path.read_text(encoding="utf-8") != content
        ]
        if stale:
            print("Generated content is stale: " + ", ".join(stale), file=sys.stderr)
            return 1
        if not report_path.exists() or report_path.read_text(encoding="utf-8") != report_content:
            print("Coverage report is stale: docs/ppt-coverage.md", file=sys.stderr)
            return 1
        print(
            "Content check passed: 189 objective, 48 fill (61 blanks), 32 short; "
            f"PPT mapped {ppt_payload['coverage']['mapped']} of {ppt_payload['coverage']['total']}."
        )
        return 0

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    for path, content in rendered.items():
        path.write_text(content, encoding="utf-8", newline="\n")
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(report_content, encoding="utf-8", newline="\n")
    print(
        "Generated: 189 objective, 48 fill (61 blanks), 32 short; "
        f"PPT mapped {ppt_payload['coverage']['mapped']} of {ppt_payload['coverage']['total']}."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
