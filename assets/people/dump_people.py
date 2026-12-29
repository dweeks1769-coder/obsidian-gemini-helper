"""Reads the Rocketbox FBX files through read_people.html in a browser and saves them as JSON.
Usage: dump_people.py <address of read_people.html> <out folder>. The page needs the FBX files under /raw,
three.js 0.188.0 under /three and its example files under /js."""
import json, sys
from playwright.sync_api import sync_playwright

PEOPLE = ["Construction_Male_01", "Medical_Female_01", "Military_Male_01", "Male_Adult_03", "Female_Adult_04"]
# our name: (Rocketbox files played one after another, start, end, poses a second)
MOVES = {
    "idle": (["idle_neutral_01"], 0, 99, 15), "look": (["idle_look_around_01"], 0, 99, 15),
    "walk": (["walk_neutral_01"], 0, 99, 30), "run": (["run_neutral_01"], 0, 99, 30),
    "limp": (["walk_bruised"], 0, 99, 30), "crouch": (["crouch_in", "crouch_idle", "crouch_out"], 0, 99, 15),
    "sit": (["sit_chair_idle_neutral_01"], 10.67, 20.67, 15), "talk": (["gestic_talk_neutral_01"], 0, 10, 15),
    "listen": (["gestic_listen_neutral_01"], 0, 10, 15), "laugh": (["gestic_laugh_loud"], 0, 10, 15),
    "argue": (["gestic_talk_angry_01"], 19.67, 29.67, 15), "knock": (["knock_door"], 0, 99, 15),
    "left": (["turn_left_90"], 0, 99, 15), "right": (["turn_right_90"], 0, 99, 15),
}
# The women's differences: the men have no walk_injured, and her walk_bruised barely limps. The ten seconds picked
# out of the long recordings are the ones with the most going on that still end close to how they began.
OTHER = {("f", "limp"): (["walk_injured"], 0, 99, 30), ("f", "sit"): (["sit_chair_idle_neutral_01"], 17.67, 27.67, 15),
         ("f", "argue"): (["gestic_talk_angry_01"], 22, 32, 15)}


def main():
    page_url, out = sys.argv[1:3]
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        page = browser.new_page()
        page.goto(page_url)
        page.wait_for_function("window.ready", timeout=60000)
        for name in PEOPLE:
            json.dump(page.evaluate("n=>readPerson(n)", name), open(f"{out}/{name}.json", "w"))
        for who in "mf":
            moves = {}
            for name, usual in MOVES.items():
                files, start, end, fps = OTHER.get((who, name), usual)
                moves[name] = {"files": files, "start": start, "pieces": [page.evaluate("a=>readMove(...a)", [f"{who}_{f}.max.fbx", start, end, fps]) for f in files]}
            json.dump(moves, open(f"{out}/moves_{who}.json", "w"))
        browser.close()


main()
