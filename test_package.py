"""Check the release ZIP without overwriting a local build."""

from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile


class WebsitePackageTest(unittest.TestCase):
    def test_reproducible_archive(self):
        source = Path(__file__).resolve().parent
        with TemporaryDirectory() as directory:
            root = Path(directory)
            for name in ("package-site.py", "build-site.mjs", "build.mjs", "index.html",
                         "analyze.js", "app.js", "locale.js"):
                shutil.copyfile(source / name, root / name)
            for folder in ("docs", "site", "examples"):
                shutil.copytree(source / folder, root / folder)

            command = [sys.executable, "package-site.py"]
            subprocess.run(command, cwd=root, check=True)
            site = root / "site-dist"
            archive = root / "looplens-site.zip"
            original = archive.read_bytes()
            files = [p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()]
            with ZipFile(archive) as website:
                self.assertCountEqual(website.namelist(), files)
                for sample in (root / "examples").glob("*.jsonl"):
                    with self.subTest(sample=sample.name):
                        self.assertEqual(website.read("examples/" + sample.name), sample.read_bytes())
                for entry in website.infolist():
                    self.assertEqual(entry.date_time, (1980, 1, 1, 0, 0, 0))
                    self.assertEqual(entry.external_attr >> 16, 0o100644)
                    self.assertEqual(website.read(entry), (site / entry.filename).read_bytes())

            subprocess.run(command, cwd=root, check=True)
            self.assertEqual(archive.read_bytes(), original)


if __name__ == "__main__":
    unittest.main()
