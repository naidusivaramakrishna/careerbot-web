"""Capture what careerbot-api's real PDF and DOCX download prints for the export parity cases.

Usage:  python scripts/capture_export_parity_contract.py <path to a careerbot-api checkout>          # capture and write
        python scripts/capture_export_parity_contract.py <path to a careerbot-api checkout> --check  # read-only drift check

Reads src/tests/mocks/resume/fixtures/export_parity_contract.json, renders every case with the backend's own
generate_pdf and generate_docx, and writes the result back into each case as `download`:
  dates         every "Mon YYYY" or "Mon YYYY - Mon YYYY|Present" the document prints (dashes normalised to "-")
  technologies  which of the two stack names used by the cases the document prints
The PDF and the DOCX must agree; the script stops if they do not. The test
src/tests/unit/features/resume-builder-enhancer/exportParityContract.test.tsx then holds the builder preview to the
same values, so a change on either side that makes the preview and the download disagree fails a test.
"""
import hashlib
import io
import json
import re
import subprocess
import sys
from pathlib import Path

FIXTURE = Path(__file__).resolve().parents[1] / "src/tests/mocks/resume/fixtures/export_parity_contract.json"
STACK_NAMES = ("ParserStackAlpha", "UserStackBeta")
_DATE = r"(?:[A-Z][a-z]{2} \d{4}|\d{4}|Present|Current)"
DATE_RE = re.compile(_DATE + r"(?:\s*[-–—]\s*" + _DATE + r")?")


def features(text: str) -> dict:
    dates = [re.sub(r"\s*[-–—]\s*", " - ", m) for m in DATE_RE.findall(text)]
    return {"dates": dates, "technologies": [name for name in STACK_NAMES if name in text]}


def contents_hash(data: dict) -> str:
    """Checksum of what the fixture claims: the backend provenance and every case's entry and captured download.
    The test recomputes it with the same canonical form (sorted keys, no spaces), so a value edited by hand, such as
    a download that was changed to make a preview test pass or an on_develop2 flag flipped, no longer matches."""
    covered = {"backend": data["backend"],
               "cases": [{k: c[k] for k in ("id", "section", "entry", "download")} for c in data["cases"]]}
    text = json.dumps(covered, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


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
    args = [a for a in sys.argv[1:] if a != "--check"]
    check = "--check" in sys.argv[1:]
    if len(args) != 1:
        sys.exit(__doc__)
    backend = Path(args[0]).resolve()
    try:  # fail before any work if the readers are missing
        import docx  # noqa: F401
        import pypdf  # noqa: F401
    except ImportError as exc:
        sys.exit(f"python-docx and pypdf are needed to read the exports back: {exc}")
    sys.path.insert(0, str(backend))
    from app.shared.utils.exporters import generate_docx, generate_pdf  # noqa: E402
    from app.services.resume_export_service.service import ResumeExportService  # noqa: E402

    # Production never hands a saved entry to the renderers as it is stored: ResumeExportService runs every job and
    # internship through _normalize_experience first (it maps start_date to startDate, and so on). Do the same here, so the
    # fixture describes what a user really downloads. (_normalize_experience does not use the service's own state.)
    normalise = ResumeExportService.__new__(ResumeExportService)._normalize_experience

    # What the fixture claims about its source: a clean checkout whose commit is on the backend's integration branch.
    # A capture from a dirty tree or from a branch that was never merged would bake behaviour nobody ships into the test.
    dirty = bool(git(backend, "status", "--porcelain", "--untracked-files=no"))
    git(backend, "fetch", "origin", "develop2")
    probe = subprocess.run(["git", "-C", str(backend), "merge-base", "--is-ancestor", "HEAD", "origin/develop2"])
    on_develop2 = probe.returncode == 0

    data = json.loads(FIXTURE.read_text(encoding="utf-8"))
    drift = []
    for case in data["cases"]:
        entry = normalise([{**case["entry"], "description": "Built things."}])[0]
        resume = {"personalInfo": {"fullname": "Asha Rao", "email": "asha@example.com"}, case["section"]: [entry]}
        from_docx = features(docx_text(generate_docx(resume)))
        from_pdf = features(pdf_text(generate_pdf(resume)))
        if from_docx != from_pdf:
            sys.exit(f"{case['id']}: the DOCX and the PDF print different things: {from_docx} vs {from_pdf}")
        if check and case.get("download") != from_docx:
            drift.append(f"  {case['id']}: committed {case.get('download')} but this backend prints {from_docx}")
        case["download"] = from_docx

    if check:  # read-only: report whether the committed fixture still describes this backend; write nothing
        branch, commit = git(backend, "rev-parse", "--abbrev-ref", "HEAD"), git(backend, "rev-parse", "--short", "HEAD")
        if drift:
            print(f"DRIFT: {len(drift)} of {len(data['cases'])} cases differ from the backend at {branch} @ {commit}:")
            print("\n".join(drift))
            sys.exit(1)
        print(f"OK: all {len(data['cases'])} committed cases match the backend at {branch} @ {commit} "
              f"(clean={not dirty}, on develop2={on_develop2}).")
        if dirty or not on_develop2:
            print("NOTE: this checkout is dirty or not on develop2, so it cannot be used to refresh the fixture's provenance.")
        return

    branch = git(backend, "rev-parse", "--abbrev-ref", "HEAD")
    if branch == "HEAD" and git(backend, "rev-parse", "HEAD") == git(backend, "rev-parse", "origin/develop2"):
        branch = "develop2"  # a detached checkout of exactly the tip of develop2 is develop2, not an unnamed "HEAD"
    data["backend"] = {
        "repo": "careerbot-api",
        "branch": branch,
        "commit": git(backend, "rev-parse", "--short", "HEAD"),
        "dirty": dirty,
        "on_develop2": on_develop2,
        "template": "default (no template passed to generate_pdf / generate_docx)",
    }
    data["integrity"] = {"sha256": contents_hash(data), "covers": "backend and cases (id, section, entry, download)"}
    if dirty or not on_develop2:
        print("WARNING: dirty=%s on_develop2=%s. The fixture now says so, and exportParityContract.test.tsx fails on a "
              "fixture that was not captured from a clean checkout of the backend's develop2 (merge the backend change "
              "first, then capture again)." % (dirty, on_develop2))
    FIXTURE.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"captured {len(data['cases'])} cases from {data['backend']['branch']} @ {data['backend']['commit']}")


if __name__ == "__main__":
    main()
