#!/usr/bin/env python3
"""Build verified PPT reference metadata from classroom PDF exports.

The source PDFs stay outside the web application. Only short, human-checked
page references and evidence phrases are bundled with the PWA.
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

from pypdf import PdfReader


PROJECT_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = PROJECT_DIR.parent
PPT_DIR = WORKSPACE_DIR / "PPT"
DATA_DIR = PROJECT_DIR / "src" / "data"
MAPPING_FILES = sorted((PROJECT_DIR / "scripts").glob("ppt_mappings*.tsv"))

PPT_SOURCES = [
    ("chapter-01", "第一章", "第一章.pdf"),
    ("chapter-02", "第二章", "第二章.pdf"),
    ("chapter-03", "第三章", "第三章.pdf"),
    ("chapter-04", "第四章", "第四章.pdf"),
    ("chapter-05", "第五章", "第五章.pdf"),
]


def normalized(value: str) -> str:
    return re.sub(r"[^0-9a-z\u4e00-\u9fff]+", "", value.lower())


def load_mappings() -> dict[str, list[dict[str, Any]]]:
    rows: dict[str, list[dict[str, Any]]] = {}
    for mapping_file in MAPPING_FILES:
        for line_number, raw in enumerate(mapping_file.read_text(encoding="utf-8").splitlines(), 1):
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) != 6:
                raise ValueError(f"{mapping_file.name}:{line_number}: expected six tab-separated columns")
            item_id, chapter_id, page_text, section, title, evidence = parts
            rows.setdefault(item_id, []).append(
                {
                    "chapterId": chapter_id,
                    "page": int(page_text),
                    "section": section.strip(),
                    "slideTitle": title.strip(),
                    "evidence": evidence.strip(),
                }
            )
    return rows


def build_references(
    questions: list[dict[str, Any]], fills: list[dict[str, Any]], shorts: list[dict[str, Any]]
) -> dict[str, Any]:
    sources: list[dict[str, Any]] = []
    pages_by_chapter: dict[str, dict[int, str]] = {}
    chapter_titles: dict[str, str] = {}
    for chapter_id, chapter_title, filename in PPT_SOURCES:
        path = PPT_DIR / filename
        if not path.exists():
            raise FileNotFoundError(f"Missing classroom PDF: {path}")
        raw = path.read_bytes()
        pages = list(PdfReader(path).pages)
        pages_by_chapter[chapter_id] = {
            number: normalized(page.extract_text() or "") for number, page in enumerate(pages, 1)
        }
        chapter_titles[chapter_id] = chapter_title
        sources.append(
            {
                "id": chapter_id,
                "title": chapter_title,
                "file": filename,
                "sha256": hashlib.sha256(raw).hexdigest(),
                "pageCount": len(pages),
            }
        )

    all_items = [*questions, *fills, *shorts]
    known_ids = {item["id"] for item in all_items}
    module_by_id = {
        **{item["id"]: "objective" for item in questions},
        **{item["id"]: "fill" for item in fills},
        **{item["id"]: "short" for item in shorts},
    }
    mappings = load_mappings()
    references_by_item: dict[str, list[dict[str, Any]]] = {}

    for item_id, refs in mappings.items():
        if item_id not in known_ids:
            raise ValueError(f"Mapping references unknown item id: {item_id}")
        seen_pages: set[tuple[str, int]] = set()
        verified: list[dict[str, Any]] = []
        for ref in refs:
            chapter_id = ref["chapterId"]
            page = ref["page"]
            if chapter_id not in pages_by_chapter:
                raise ValueError(f"{item_id}: unknown chapter {chapter_id}")
            if page not in pages_by_chapter[chapter_id]:
                raise ValueError(f"{item_id}: page {page} outside {chapter_id}")
            key = (chapter_id, page)
            if key in seen_pages:
                raise ValueError(f"{item_id}: duplicate page reference {key}")
            seen_pages.add(key)
            visual = ref["evidence"].startswith("[图]")
            evidence_text = ref["evidence"].removeprefix("[图]").strip()
            needle = normalized(evidence_text)
            if len(needle) < 4:
                raise ValueError(f"{item_id}: evidence phrase is too short")
            if not visual and needle not in pages_by_chapter[chapter_id][page]:
                raise ValueError(f"{item_id}: evidence not found on {chapter_title_id(chapter_id)} page {page}")
            if not ref["section"] or not ref["slideTitle"]:
                raise ValueError(f"{item_id}: section and slide title are required")
            verified.append({
                **ref,
                "evidence": evidence_text,
                "visual": visual,
                "chapterTitle": chapter_titles[chapter_id],
            })
        references_by_item[item_id] = verified

    by_module = Counter(module_by_id[item_id] for item_id in references_by_item)
    totals = {"objective": len(questions), "fill": len(fills), "short": len(shorts)}
    return {
        "schemaVersion": 1,
        "sources": sources,
        "referencesByItem": references_by_item,
        "coverage": {
            "total": len(all_items),
            "mapped": len(references_by_item),
            "unmapped": len(all_items) - len(references_by_item),
            "byModule": {
                module: {
                    "mapped": by_module[module],
                    "total": totals[module],
                    "unmapped": totals[module] - by_module[module],
                }
                for module in ("objective", "fill", "short")
            },
            "unmappedIds": sorted(known_ids - set(references_by_item)),
        },
    }


def chapter_title_id(chapter_id: str) -> str:
    return dict((item[0], item[1]) for item in PPT_SOURCES)[chapter_id]


def render(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False, indent=2) + "\n"


def render_coverage_report(
    payload: dict[str, Any], questions: list[dict[str, Any]], fills: list[dict[str, Any]], shorts: list[dict[str, Any]]
) -> str:
    names = {item["id"]: item.get("stem", item.get("prompt", item["id"])) for item in [*questions, *fills, *shorts]}
    module_names = {"objective": "客观题", "fill": "填空题", "short": "简答题"}
    lines = [
        "# PPT依据覆盖报告",
        "",
        "本报告由 `scripts/extract_content.py` 根据人工核对的映射自动生成。只记录页面明确写出或图示支持答案结论的直接依据；未命中题目保持空白，不把相关背景页当作答案来源。",
        "",
        "## 覆盖概览",
        "",
        "| 模块 | 已对应 | 总数 | 未对应 |",
        "| --- | ---: | ---: | ---: |",
    ]
    for module in ("objective", "fill", "short"):
        row = payload["coverage"]["byModule"][module]
        lines.append(f"| {module_names[module]} | {row['mapped']} | {row['total']} | {row['unmapped']} |")
    lines += ["", f"合计：{payload['coverage']['mapped']} / {payload['coverage']['total']} 条内容具有直接PPT依据。", "", "## 已对应题目", ""]
    module_by_item = {
        **{item["id"]: "objective" for item in questions},
        **{item["id"]: "fill" for item in fills},
        **{item["id"]: "short" for item in shorts},
    }
    for item_id, refs in payload["referencesByItem"].items():
        pages = "；".join(f"{ref['chapterTitle']}第{ref['page']}页·{ref['section']}" for ref in refs)
        lines.append(f"- `{item_id}`（{module_names[module_by_item[item_id]]}）：{names[item_id]} → {pages}")
    lines += ["", "## 暂未找到直接依据", "", "以下题目仍保留原有答案与解析：", ""]
    for item_id in payload["coverage"]["unmappedIds"]:
        lines.append(f"- `{item_id}`（{module_names[module_by_item[item_id]]}）：{names[item_id]}")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    questions = json.loads((DATA_DIR / "questions.generated.json").read_text(encoding="utf-8"))["questions"]
    study = json.loads((DATA_DIR / "study.generated.json").read_text(encoding="utf-8"))
    payload = build_references(questions, study["fills"], study["shorts"])
    target = DATA_DIR / "ppt.generated.json"
    if args.check:
        if not target.exists() or target.read_text(encoding="utf-8") != render(payload):
            print("ppt.generated.json is stale", file=sys.stderr)
            return 1
        print("PPT references verified:", payload["coverage"]["mapped"], "mapped of", payload["coverage"]["total"])
        return 0
    target.write_text(render(payload), encoding="utf-8", newline="\n")
    print("PPT references:", payload["coverage"]["mapped"], "mapped of", payload["coverage"]["total"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
