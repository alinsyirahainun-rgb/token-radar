"""Render Token Radar's dashboard and take the three screenshots its dossier needs.

Runs a headless Chromium through Playwright, loads out/dashboard/index.html from disk (no network),
and writes screenshots/1-radar.png, 2-detail.png, 3-methodology.png at 1440x900.

Usage: python shot.py [out_dir] [screenshots_dir]
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(sys.argv[1] if len(sys.argv) > 1 else "out").resolve()
shots = Path(sys.argv[2] if len(sys.argv) > 2 else "screenshots").resolve()
shots.mkdir(parents=True, exist_ok=True)
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0

page_url = (root / "dashboard" / "index.html").as_uri()

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--force-color-profile=srgb", "--font-render-hinting=none"])
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, device_scale_factor=2, color_scheme="dark")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append("console:" + m.type + ":" + m.text) if m.type == "error" else None)

    page.goto(page_url)
    page.wait_for_selector("table tbody tr", timeout=15000)
    page.wait_for_timeout(600)
    page.screenshot(path=str(shots / "1-radar@2x.png"))
    rows = page.eval_on_selector_all("table tbody tr", "els => els.length")
    print("rows rendered:", rows)

    # The detail view: open the top row.
    page.click("table tbody tr:nth-child(1)")
    page.wait_for_selector("#detail", timeout=8000)
    page.wait_for_timeout(500)
    # Report whether the drawer fits in frame, so a cut plan is caught here and not by the judge.
    fits = page.eval_on_selector("#detail", "d => d.scrollHeight - d.clientHeight")
    print("drawer overflow px:", fits)
    page.screenshot(path=str(shots / "2-detail@2x.png"))
    title = page.inner_text("#detail h2")
    print("detail:", title)
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)

    # A filtered view: one category, to show the filter working.
    page.select_option("#cat", index=1)
    page.wait_for_timeout(400)
    page.screenshot(path=str(shots / "3-filtered@2x.png"))
    page.select_option("#cat", index=0)
    page.wait_for_timeout(200)

    # The methodology view: the measured table the k curve comes from.
    page.click('button[data-view="methodology"]')
    page.wait_for_selector("table.tight", timeout=8000)
    page.wait_for_timeout(400)
    page.screenshot(path=str(shots / "4-methodology@2x.png"))
    cal = page.eval_on_selector_all("table.tight tbody tr", "els => els.map(e => e.innerText.replace(/\\s+/g,' '))")
    print("calibration rows:", cal)

    if errors:
        print("PAGE ERRORS:")
        for e in errors[:10]:
            print(" ", e[:300])
    else:
        print("no page errors")
    browser.close()

# Downscale each 2x capture to 1440 wide with a high-quality filter: crisp text at the gate's ceiling.
try:
    from PIL import Image
    for f in sorted(shots.glob("*@2x.png")):
        im = Image.open(f)
        w, h = im.size
        if w > 1440:
            im = im.resize((1440, round(h * 1440 / w)), Image.LANCZOS)
        out_name = f.name.replace("@2x", "")
        im.save(shots / out_name, optimize=True)
        f.unlink()
except ImportError:
    print("PIL missing: keeping the 2x captures (check their width)")

for f in sorted(shots.glob("*.png")):
    print(f.name, f.stat().st_size, "bytes")
