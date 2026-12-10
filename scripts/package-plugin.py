"""Build a WordPress-installable plugin ZIP using only the Python standard library."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
target = root / "dist" / "pattern-ledger.zip"
target.parent.mkdir(exist_ok=True)
with ZipFile(target, "w", compression=ZIP_DEFLATED) as archive:
    for source in sorted((root / "pattern-ledger").rglob("*")):
        if source.is_file():
            archive.write(source, source.relative_to(root))
    archive.write(root / "LICENSE", "pattern-ledger/LICENSE")
print(target)
