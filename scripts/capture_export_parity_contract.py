"""Capture what careerbot-api's real PDF and DOCX download prints for the export parity cases.

Usage:  python scripts/capture_export_parity_contract.py <path to a careerbot-api checkout>          # capture and write
        python scripts/capture_export_parity_contract.py <path to a careerbot-api checkout> --check  # compare, write nothing

Reads src/tests/mocks/resume/fixtures/export_parity_contract.json, renders every case the way the download endpoint
does (ResumeExportService._transform_parsed_to_pdf_format, then the backend's own generate_pdf and generate_docx), and
writes the result back into each case as `download`:
  dates         every "Mon YYYY" or "Mon YYYY - Mon YYYY|Present" the document prints (dashes normalised to "-")
  technologies  which of the two stack names used by the cases the document prints
The PDF and the DOCX must agree; the script stops if they do not.

What fails where. The test src/tests/unit/features/resume-builder-enhancer/exportParityContract.test.tsx holds the
builder preview to the committed values, so a PREVIEW change that disagrees with them fails that test in CI. A BACKEND
change fails nothing by itself: this repo cannot run careerbot-api and nothing captures the fixture again on its own.
It is found only when someone runs --check against a careerbot-api checkout (or captures again).

--check writes nothing: not the fixture, not the backend's files (no .pyc either). Like a capture, it runs
`git fetch origin develop2` in the backend checkout, which updates only the remote-tracking ref origin/develop2.
It prints the backend commit it checked and, if the checkout is behind origin/develop2, by how many commits.
Exit codes:
  0  every case matches, the fixture's own claims hold, and the checkout is a clean checkout of the develop2 tip
  1  a case differs, or the fixture's claims do not hold (checksum, recorded commit merged into develop2)
  2  every case matches, but the checkout is dirty, not merged into develop2, or behind origin/develop2 (an older
     develop2 commit: a later one may have changed the export), so this says nothing about develop2 as it is now
"Merged into develop2" (on_develop2) is all the provenance can record: it cannot tell whether that backend is deployed.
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
# The download endpoint runs a saved resume through this call before generate_pdf / generate_docx; so does the script.
DOWNLOAD_ENDPOINT = "app/modules/resume/routers/b2c_resume_export.py"
# A call on a line that is not a comment; any receiver name (export_service., service., ...).
DOWNLOAD_TRANSFORM = re.compile(r"^[^#\n]*\._transform_parsed_to_pdf_format\(", re.MULTILINE)
# A year is bounded by digits ("12345" holds none) and a word by the lower-case letters that would continue it
# ("Presentation" holds no "Present"). Not by \b: extracted text runs words together ("DeveloperOct 2023",
# "Oct 2023remote"), and \b would miss those dates. [0-9], not \d: Python's \d also matches non-ASCII digits, JS's not.
_DATE = r"(?:[A-Z][a-z]{2} [0-9]{4}(?![0-9])|(?<![0-9])[0-9]{4}(?![0-9])|Present(?![a-z])|Current(?![a-z]))"
# Spaces spelled out, not \s: Python and JS disagree on what \s matches (U+0085, U+FEFF).
_GAP = "[ \t\r\n\u00a0]*"
DATE_RE = re.compile(_DATE + "(?:" + _GAP + "[-–—]" + _GAP + _DATE + ")?")


def features(text: str) -> dict:
    dates = [re.sub(_GAP + "[-–—]" + _GAP, " - ", m) for m in DATE_RE.findall(text)]
    return {"dates": dates, "technologies": [name for name in STACK_NAMES if name in text]}


def contents_hash(data: dict) -> str:
    """Checksum of what the fixture claims: the backend provenance and every case's entry and captured download.
    The test recomputes it with the same canonical form (sorted keys, no spaces), so an accidental or partial hand edit,
    such as a download changed to make a preview test pass or an on_develop2 flag flipped, no longer matches. It is not
    a signature: someone who edits on purpose can recompute it. --check verifies the values against the backend."""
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


def merged_into_develop2(repo: Path, rev: str = "HEAD") -> bool:
    probe = subprocess.run(["git", "-C", str(repo), "merge-base", "--is-ancestor", rev, "origin/develop2"],
                           capture_output=True)
    return probe.returncode == 0


def commits_behind_develop2(repo: Path) -> int:
    """How many origin/develop2 commits the checkout does not have (0 at the tip). It reads the remote-tracking ref as it
    is and fetches nothing; main() fetches it first."""
    return int(git(repo, "rev-list", "--count", "HEAD..origin/develop2"))


def checked_line(head: str, dirty: bool, develop2_tip: str, behind: int) -> str:
    """The line --check prints about what it checked: the full commit, whether local changes were rendered with it, and
    how far it is behind origin/develop2."""
    changes = " plus local changes (dirty)" if dirty else ""
    return (f"CHECKED: backend commit {head}{changes}; origin/develop2 is at {develop2_tip}, "
            f"{behind} commit(s) the checkout does not have.")


def backend_branch(repo: Path) -> str:
    """The branch name both modes print and a capture records: a detached checkout of exactly the develop2 tip is
    develop2, not an unnamed "HEAD"."""
    branch = git(repo, "rev-parse", "--abbrev-ref", "HEAD")
    if branch == "HEAD" and git(repo, "rev-parse", "HEAD") == git(repo, "rev-parse", "origin/develop2"):
        return "develop2"
    return branch


def provenance_problems(repo: Path, data: dict) -> list:
    """What is wrong with the fixture's own claims, checked against the backend repository instead of read from the
    file: the checksum, and that the recorded commit exists and is merged into develop2."""
    problems = []
    if (data.get("integrity") or {}).get("sha256") != contents_hash(data):
        problems.append("the checksum does not match the contents (edited by hand?)")
    commit = str((data.get("backend") or {}).get("commit") or "")
    exists = bool(commit) and subprocess.run(["git", "-C", str(repo), "cat-file", "-e", commit + "^{commit}"],
                                             capture_output=True).returncode == 0
    if not exists:
        problems.append(f"the recorded backend commit {commit!r} is not in this checkout")
    elif not merged_into_develop2(repo, commit):
        problems.append(f"the recorded backend commit {commit} is not merged into origin/develop2")
    return problems


def check_exit_code(drift: list, problems: list, dirty: bool, on_develop2: bool, behind: int = 0) -> int:
    if drift or problems:
        return 1
    return 2 if dirty or not on_develop2 or behind else 0


def download_transform(repo: Path):
    """The backend function the download endpoint calls on a saved resume. The script stops if the endpoint no longer
    calls it, so the capture cannot quietly drift away from the real download path."""
    endpoint = repo / DOWNLOAD_ENDPOINT
    if not endpoint.is_file():
        sys.exit(f"{DOWNLOAD_ENDPOINT} does not exist in {repo}; the download endpoint moved, update DOWNLOAD_ENDPOINT.")
    if not DOWNLOAD_TRANSFORM.search(endpoint.read_text(encoding="utf-8")):
        sys.exit(f"{DOWNLOAD_ENDPOINT} no longer calls _transform_parsed_to_pdf_format; render the cases the way it now does.")
    from app.modules.resume.export.service import ResumeExportService  # noqa: E402

    try:
        service = ResumeExportService()
    except Exception as exc:  # the constructor sets up the export repository; the transform does not use it
        print(f"NOTE: ResumeExportService() failed ({exc!r}); using the transform without the constructor.")
        service = ResumeExportService.__new__(ResumeExportService)
    return service._transform_parsed_to_pdf_format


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
    sys.dont_write_bytecode = True  # importing the backend must not leave .pyc files in its checkout
    sys.path.insert(0, str(backend))
    from app.modules.resume.internal.exporters import generate_docx, generate_pdf  # noqa: E402

    # Production never hands a saved resume to the renderers as it is stored: the download endpoint runs it through
    # _transform_parsed_to_pdf_format first (which runs every job and internship through _normalize_experience: it maps
    # start_date to startDate, and so on). Do the same here, so the fixture describes what a user really downloads.
    transform = download_transform(backend)

    # What the fixture claims about its source: a clean checkout whose commit is merged into the backend's integration
    # branch (develop2). A capture from a dirty tree or from a branch that was never merged would bake behaviour nobody
    # ships into the test. Merged is all it can say: whether that backend is deployed is not visible from a checkout.
    dirty = bool(git(backend, "status", "--porcelain", "--untracked-files=no"))
    git(backend, "fetch", "origin", "develop2")
    on_develop2 = merged_into_develop2(backend)
    behind = commits_behind_develop2(backend)
    develop2_tip = git(backend, "rev-parse", "--short", "origin/develop2")

    data = json.loads(FIXTURE.read_text(encoding="utf-8"))
    problems = provenance_problems(backend, data) if check else []
    drift = []
    for case in data["cases"]:
        stored = {"personalInfo": {"fullname": "Asha Rao", "email": "asha@example.com"},
                  case["section"]: [{**case["entry"], "description": "Built things."}]}
        resume = transform(json.loads(json.dumps(stored)))  # a deep copy: the transform may change what it is given
        from_docx = features(docx_text(generate_docx(resume)))
        from_pdf = features(pdf_text(generate_pdf(resume)))
        if from_docx != from_pdf:
            sys.exit(f"{case['id']}: the DOCX and the PDF print different things: {from_docx} vs {from_pdf}")
        if check and case.get("download") != from_docx:
            drift.append(f"  {case['id']}: committed {case.get('download')} but this backend prints {from_docx}")
        case["download"] = from_docx

    if check:  # report whether the committed fixture still describes this backend; write nothing
        branch, commit = backend_branch(backend), git(backend, "rev-parse", "--short", "HEAD")
        head = git(backend, "rev-parse", "HEAD")
        if drift:
            print(f"DRIFT: {len(drift)} of {len(data['cases'])} cases differ from the backend at {branch} @ {commit}:")
            print("\n".join(drift))
        else:
            print(f"MATCH: all {len(data['cases'])} committed cases match the backend at {branch} @ {commit} "
                  f"(clean={not dirty}, merged into develop2={on_develop2}, behind origin/develop2={behind}).")
        print(checked_line(head, dirty, develop2_tip, behind))
        for problem in problems:
            print(f"PROVENANCE: {problem}")
        if dirty or not on_develop2 or behind:
            print("NOT VERIFIED: this checkout is dirty, not merged into develop2, or behind origin/develop2, so the "
                  "result says nothing about develop2 as it is now (and it cannot refresh the fixture's provenance).")
        sys.exit(check_exit_code(drift, problems, dirty, on_develop2, behind))

    data["backend"] = {
        "repo": "careerbot-api",
        "branch": backend_branch(backend),
        "commit": git(backend, "rev-parse", "HEAD"),  # the full SHA: a short one can become ambiguous
        "dirty": dirty,
        "on_develop2": on_develop2,
        "template": "default (no template passed to generate_pdf / generate_docx)",
        "rendered_via": f"ResumeExportService._transform_parsed_to_pdf_format, as {DOWNLOAD_ENDPOINT} calls it",
    }
    data["integrity"] = {"sha256": contents_hash(data), "covers": "backend and cases (id, section, entry, download)"}
    if dirty or not on_develop2:
        print("WARNING: dirty=%s on_develop2=%s. The fixture now says so, and exportParityContract.test.tsx fails on a "
              "fixture that was not captured from a clean checkout of the backend's develop2 (merge the backend change "
              "first, then capture again)." % (dirty, on_develop2))
    if behind:
        print(f"WARNING: this checkout is {behind} commit(s) behind origin/develop2 ({develop2_tip}): the fixture now "
              "describes an older develop2 commit.")
    FIXTURE.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"captured {len(data['cases'])} cases from {data['backend']['branch']} @ {data['backend']['commit']}")


if __name__ == "__main__":
    main()
