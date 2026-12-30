"""Run with: python3 -m unittest discover -s .github -p "test_*.py"   (makes a throwaway repo)"""
import contextlib, io, os, pathlib, subprocess, sys, tempfile, unittest
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import safety_net as net

ASKED = 'Asked: "swap the eye" (from Darren, today)\n'

class Net(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(folder.name)
        subprocess.run(["git", "init", "-q"], check=True)
        self.save({"manifest.json": '{"version": "0.1.1"}', "src/ui/a.ts": 'setIcon(el, "eye");\nshow("Take a picture");\n', "src/ui/b.ts": "let x = 1;\n", net.LIST: "# ASKED FOR\n"})
        subprocess.run(["git", "tag", "0.1.1"], check=True)

    def save(self, files):
        for path, text in files.items():
            pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
            pathlib.Path(path).write_text(text, encoding="utf-8")
        subprocess.run(["git", "add", "-A"], check=True)
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"], check=True)

    def run_net(self, listed="", **files):
        self.save({"manifest.json": '{"version": "0.1.2"}', net.LIST: f"# ASKED FOR\n\n## 0.1.2\n{listed}", **files})
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = net.main()
        return code, out.getvalue()

    SWAP = {"src/ui/a.ts": 'setIcon(el, "camera");\nshow("Take a picture");\n'}

    def test_swapped_symbol_is_held_even_in_a_listed_file(self):
        code, out = self.run_net(ASKED + "- file src/ui/a.ts\n", **self.SWAP)
        self.assertEqual(code, 1)
        self.assertIn("- gone icon eye", out)
        self.assertIn("- new icon camera", out)

    def test_listed_change_goes_out(self):
        self.assertEqual(self.run_net(ASKED + "- file src/ui/a.ts\n- gone icon eye\n- new icon camera\n", **self.SWAP)[0], 0)

    def test_no_words_from_him_means_held(self):
        self.assertEqual(self.run_net("Asked: Claude thought so\n- file src/ui/a.ts\n- gone icon eye\n- new icon camera\n", **self.SWAP)[0], 1)

    def test_another_versions_list_does_not_count(self):
        self.assertEqual(self.run_net("\n## 0.1.3\n" + ASKED + "- file src/ui/b.ts\n", **{"src/ui/b.ts": "let x = 2;\n"})[0], 1)

    def test_extra_file_is_held(self):
        self.assertIn("- file src/ui/b.ts", self.run_net(ASKED, **{"src/ui/b.ts": "let x = 2;\n"})[1])

    def test_words_that_only_moved_are_fine(self):
        moved = {"src/ui/a.ts": 'setIcon(el, "eye");\n', "src/ui/b.ts": 'let x = 1;\nshow("Take a picture");\n'}
        self.assertEqual(self.run_net(ASKED + "- file src/ui/a.ts\n- file src/ui/b.ts\n", **moved)[0], 0)

    def test_deleted_file_is_held(self):
        os.remove("src/ui/b.ts")
        self.assertIn("- gone file src/ui/b.ts", self.run_net(ASKED)[1])

    def test_missing_part_is_held(self):
        self.save({"manifest.json": '{"version": "0.1.9"}'})
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(net.main(), 1)

    def test_version_already_out_is_left_alone(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(net.main(), 0)

if __name__ == "__main__":
    unittest.main()
