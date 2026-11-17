"""Capture what careerbot-api's real PDF and DOCX download prints for the export parity cases.

Usage:  python scripts/capture_export_parity_contract.py <path to a careerbot-api checkout>

Reads src/tests/mocks/resume/fixtures/export_parity_contract.json, renders every case with the backend's own
generate_pdf and generate_docx, and writes the result back into each case as `download`:
  dates         every "Mon YYYY" or "Mon YYYY - Mon YYYY|Present" the document prints (dashes normalised to "-")
  technologies  which of the two stack names used by the cases the document prints
The PDF and the DOCX must agree; the script stops if they do not. The test
src/tests/unit/features/resume-builder-enhancer/exportParityContract.test.tsx then holds the builder preview to the
same values, so a change on either side that makes the preview and the download disagree fails a test.
"""
import io
import json
import re
import subprocess
import sys
from pathlib import Path

FIXTURE = Path(__file__).resolve().parents[1] / "src/tests/mocks/resume/fixtures/export_parity_contract.json"
STACK_NAMES = ("ParserStackAlpha", "UserStackBeta")
DATE_RE = re.compile(r"[A-Z][a-z]{2} \d{4}(?:\s*[-–—]\s*(?:[A-Z][a-z]{2} \d{4}|Present))?")


def features(text: str) -> dict:
    dates = [re.sub(r"\s*[-–—]\s*", " - ", m) for m in DATE_RE.findall(text)]
    return {"dates": dates, "technologies": [name for name in STACK_NAMES if name in text]}


def docx_text(blob: bytes) -> str:
    from docx import Document

    doc = Document(io.BytesIO(blob))
    parts = [p.text for p in doc.paragraphs]
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                parts.extend(p.text for p in cell.paragraphs)
    return "\n".join(parts)


def pdf_text(blob: bytes) -> str:
    from pypdf import PdfReader

    return "\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(blob)).pages)


def git(repo: Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, check=True).stdout.strip()


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    backend = Path(sys.argv[1]).resolve()
    sys.path.insert(0, str(backend))
    from app.shared.utils.exporters import generate_docx, generate_pdf  # noqa: E402

    data = json.loads(FIXTURE.read_text(encoding="utf-8"))
    for case in data["cases"]:
        entry = {**case["entry"], "description": "Built things."}
        resume = {"personalInfo": {"fullname": "Asha Rao", "email": "asha@example.com"}, case["section"]: [entry]}
        from_docx = features(docx_text(generate_docx(resume)))
        from_pdf = features(pdf_text(generate_pdf(resume)))
        if from_docx != from_pdf:
            sys.exit(f"{case['id']}: the DOCX and the PDF print different things: {from_docx} vs {from_pdf}")
        case["download"] = from_docx
    data["backend"] = {
        "repo": "careerbot-api",
        "branch": git(backend, "rev-parse", "--abbrev-ref", "HEAD"),
        "commit": git(backend, "rev-parse", "--short", "HEAD"),
        "template": "default (no template passed to generate_pdf / generate_docx)",
    }
    FIXTURE.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"captured {len(data['cases'])} cases from {data['backend']['branch']} @ {data['backend']['commit']}")


if __name__ == "__main__":
    main()
