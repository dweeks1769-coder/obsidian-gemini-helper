"""The safety net. Before an update goes out, this compares what changed since the last one with what Darren asked for.

Anything that isn't on the list in ".github/ASKED FOR.md" stops the update, so it never reaches his phone.
Darren, Wednesday, Dec 30, 2026, 7:47 AM: "Yes. Yes."

    python3 .github/safety_net.py [version]      (the version in manifest.json, unless one is given)

It looks at files, and at the words and symbols on the screen. It can't tell whether a listed change was done
well, and it can't tell whether the words quoted after "Asked:" are really his. Those still need a person.
"""
import collections, json, pathlib, re, subprocess, sys

LIST = ".github/ASKED FOR.md"
STRING = re.compile(r'"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\\n]|\\.)*)`')
ICON = re.compile(r'(?:setIcon\([^,()]*(?:\([^()]*\))?[^,()]*,\s*|\bicon:\s*|addRibbonIcon\(\s*)"([^"\n]+)"')

def git(*args):
    return subprocess.run(["git", "-c", "core.quotepath=off", *args], capture_output=True, text=True, check=True).stdout

def seen(code):
    """The words and symbols in the code that could show on the screen."""
    code = re.sub(r"/\*.*?\*/", "", code, flags=re.S)
    code = re.sub(r"(?m)^\s*//.*$|^\s*import .*$|^\s*(?:export .* )?from .*$", "", code)
    found = collections.Counter("icon " + name for name in ICON.findall(code))
    for double, tick in STRING.findall(code):
        text = (double or tick).strip()
        if re.search(r"[^\x00-\x7f]", text) or re.match(r"[A-Z][a-z]", text) or re.search(r"[A-Za-z]{2,} [A-Za-z]{2,}", text):
            found[text] += 1
    return found

def on_screen(commit):
    total = collections.Counter()
    for path in git("ls-tree", "-r", "--name-only", "-z", commit, "--", "src").split("\0"):
        if re.search(r"\.tsx?$", path) and ".test." not in path:
            total += seen(git("show", f"{commit}:{path}"))
    return total

def only_version(before, path):
    drop = lambda text: re.sub(r'"version":\s*"[^"]*"', "", text)
    return drop(git("show", f"{before}:{path}")) == drop(git("show", f"HEAD:{path}"))

def changes(before):
    """Everything that's different, one line each."""
    rows = []
    fields = git("diff", "--name-status", "--no-renames", "-z", before, "HEAD").split("\0")
    for status, path in zip(fields[::2], fields[1::2]):
        # The built copy of the styles, the tests, and this list itself. None of them can change his screen alone.
        if path in ("styles.css", "versions.json", LIST) or ".test." in path:
            continue
        if path == "manifest.json" and status == "M" and only_version(before, path):
            continue
        rows.append(f"{'gone file' if status == 'D' else 'file'} {path}")
    old, new = on_screen(before), on_screen("HEAD")
    rows += [f"gone {text}" for text in old - new] + [f"new {text}" for text in new - old]
    return rows

def allowed(note, version):
    """The lines listed for this version. A line only counts under an "Asked:" line with Darren's own words."""
    part = re.search(rf"(?ms)^## {re.escape(version)}[ \t]*$(.*?)(?=^## |\Z)", note)
    listed, asked = set(), False
    for line in part[1].splitlines() if part else []:
        if line.startswith("Asked:"):
            asked = bool(re.search(r'"[^"]+".*from Darren', line))
        elif line.startswith("- ") and asked:
            listed.add(line[2:].strip())
    return bool(part), listed

def main(version=None):
    version = version or json.loads(pathlib.Path("manifest.json").read_text(encoding="utf-8"))["version"]
    if git("tag", "--list", version).strip():
        print(f"{version} is already out. Nothing goes to the phone, so nothing to check.")
        return 0
    before = git("describe", "--tags", "--abbrev=0", "HEAD").strip()
    found, listed = allowed(pathlib.Path(LIST).read_text(encoding="utf-8"), version)
    extra = [row for row in dict.fromkeys(changes(before)) if row not in listed]
    if found and not extra:
        print(f"✅ {version}: everything that changed since {before} is on the list.")
        return 0
    print(f"🛑 HELD: {version} isn't going out.")
    if not found:
        print(f'There is no "## {version}" part in "{LIST}".')
    print(f"{len(extra)} change(s) since {before} that Darren didn't ask for, as far as the list says:")
    print(*[f"- {row}" for row in extra], sep="\n")
    return 1

if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:2]))
