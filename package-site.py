"""Build an offline website ZIP with stable entry metadata."""

from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo


def main():
    root = Path(__file__).resolve().parent
    subprocess.run(["node", "build-site.mjs"], cwd=root, check=True)
    site = root / "site-dist"
    output = root / "looplens-site.zip"
    with TemporaryDirectory(dir=root) as temporary:
        archive = Path(temporary) / output.name
        with ZipFile(archive, "w") as website:
            for path in sorted(site.rglob("*")):
                if path.is_file():
                    entry = ZipInfo(path.relative_to(site).as_posix())
                    entry.create_system = 3  # Unix, independent of the build host.
                    entry.external_attr = 0o100644 << 16
                    website.writestr(entry, path.read_bytes())
        archive.replace(output)


if __name__ == "__main__":
    main()
