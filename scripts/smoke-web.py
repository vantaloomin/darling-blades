"""Exercise a fresh production game after npm run build. See deploy.yml for setup.

Set CHROME to use an installed Chromium instead of Playwright's browser.
"""

import os
from pathlib import Path
from subprocess import PIPE, Popen

from playwright.sync_api import Browser, Page, TimeoutError as PlaywrightTimeout, sync_playwright


# Vite serves the existing dist with byte ranges. Let the OS choose an unused
# loopback port so this can never open a player's development save.
PREVIEW = """
import { preview } from 'vite';
const server = await preview({configFile: false, preview: {host: '127.0.0.1', port: 0}});
console.log(server.httpServer.address().port);
"""

# Locate controls by the text players see. Project their bounds through the
# scene camera and canvas so Playwright can use real browser clicks and taps.
BUTTON = """
({key, labels}) => {
    const game = window.__game;
    if (!game?.scene.isActive(key)) return false;
    const scene = game.scene.getScene(key);
    function find(container) {
        for (const child of container.list) {
            if (!child.visible) continue;
            if (child.type === 'Text' && labels.some(label =>
                label === child.text || (label === 'Face ' && child.text.startsWith(label)))) {
                // Menu controls have dedicated hit zones. On a tile, press
                // its visible label rather than an unrelated sibling zone.
                const target = key === 'MainMenu'
                    ? container.list.find(o => o.type === 'Zone' && o.input?.enabled)
                    : child;
                if (target) return {target, name: child.text};
            }
            if (child.type === 'Container') {
                const match = find(child);
                if (match) return match;
            }
        }
    }
    const result = find(scene.children);
    if (!result) return false;
    const {target, name} = result;
    const camera = scene.cameras.main;
    const canvas = game.canvas.getBoundingClientRect();
    const bounds = target.getBounds();
    const point = camera.matrix.transformPoint(bounds.centerX - camera.scrollX, bounds.centerY - camera.scrollY);
    const sx = canvas.width / game.canvas.width;
    const sy = canvas.height / game.canvas.height;
    const x = canvas.left + point.x * sx;
    const y = canvas.top + point.y * sy;
    const halfW = (target.input?.hitArea.width ?? bounds.width) * camera.zoomX * sx / 2;
    const halfH = (target.input?.hitArea.height ?? bounds.height) * camera.zoomY * sy / 2;
    if (x - halfW < 0 || x + halfW > innerWidth || y - halfH < 0 || y + halfH > innerHeight) {
        throw Error(name + ' outside viewport ' + JSON.stringify({x, y, halfW, halfH, innerWidth, innerHeight}));
    }
    return {name, x, y};
}
"""


def press(page: Page, key: str, *labels: str, touch: bool = False) -> str:
    try:
        control = page.wait_for_function(BUTTON, arg=dict(key=key, labels=labels), timeout=60000).json_value()
    except PlaywrightTimeout as exc:
        scenes = page.evaluate("window.__game?.scene.getScenes(true).map(s => s.scene.key)")
        raise AssertionError(f"Missing {labels} in {key}. Active scenes {scenes}") from exc
    # Phaser adds a new control to its hit-test list at the start of the next
    # frame. A press sent in the frame that created it lands on nothing.
    page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
    action = page.touchscreen.tap if touch else page.mouse.click
    print(f"Pressing {control['name']} in {key}", flush=True)
    action(control["x"], control["y"])
    return control["name"]


def practice(page: Page) -> None:
    press(page, "MainMenu", "Play")
    press(page, "Play", "Practice")
    press(page, "PracticePicker", "Face ")
    press(page, "Duel", "Heads")
    # Winning the toss lets us choose. On a loss the opponent decides.
    if press(page, "Duel", "Play First", "Keep") == "Play First":
        press(page, "Duel", "Keep")
    page.wait_for_function("""() => {
        const duel = window.__game.scene.getScene('Duel').duel;
        return duel?.awaiting.kind === 'main';
    }""", timeout=30000)


def storage_retry(page: Page) -> None:
    press(page, "Shop", "Claim free")
    page.wait_for_function("JSON.parse(localStorage.getItem('darlingblades.save.v1')).starterChosen")
    before = page.evaluate("JSON.parse(localStorage.getItem('darlingblades.save.v1'))")
    print("Checking a denied storage read and retry with the existing save", flush=True)
    page.add_init_script("""
        if (!sessionStorage.deniedOnce) {
            sessionStorage.deniedOnce = '1';
            Object.defineProperty(window, 'localStorage', {
                get() { throw new DOMException('Access denied', 'SecurityError'); }
            });
        }
    """)
    page.reload(wait_until="commit")
    dialog = page.get_by_role("alertdialog", name="Save storage unavailable")
    dialog.wait_for()
    page.wait_for_function("async () => !(await navigator.locks.query()).held.length")
    dialog.get_by_role("button", name="Try again").click()
    page.wait_for_function("window.__game?.scene.isActive('MainMenu')", timeout=60000)
    saved = page.evaluate("JSON.parse(localStorage.getItem('darlingblades.save.v1'))")
    if not saved["tutorialDone"] or saved["settings"]["shareAnonStats"] is not False:
        raise AssertionError("The storage retry lost the existing save")

    if not saved["activeDeckId"] or saved["activeDeckId"] != before["activeDeckId"] or saved["decks"] != before["decks"]:
        raise AssertionError("The starter deck did not survive the retry")


def failed_backup(page: Page) -> None:
    print("Checking recovery download when the backup cannot be written", flush=True)
    original = '{"version":38,"damaged":"é'
    page.evaluate("raw => sessionStorage.damaged = raw", original)
    page.add_init_script("""
        // Seed after pagehide flushes the live profile in the old document.
        localStorage.setItem('darlingblades.save.v1', sessionStorage.damaged);
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'darlingblades.save.unreadable') throw new DOMException('Full', 'QuotaExceededError');
            return write.call(this, key, value);
        };
    """)
    page.reload(wait_until="commit")
    dialog = page.get_by_role("alertdialog", name="Save backup failed")
    dialog.wait_for()
    page.wait_for_function("async () => !(await navigator.locks.query()).held.length")
    with page.expect_download() as download:
        dialog.get_by_role("button", name="Download original save").click()
    if download.value.path().read_bytes() != original.encode():
        raise AssertionError("Recovery download changed the original save")
    if page.evaluate("localStorage.getItem('darlingblades.save.v1')") != original:
        raise AssertionError("A failed backup replaced the original save")


def first_run(browser: Browser, origin: str, width: int, height: int, touch: bool) -> None:
    print(f"First run at {width}x{height} ({'touch' if touch else 'mouse'})", flush=True)
    with browser.new_context(viewport=dict(width=width, height=height),
                             has_touch=touch, is_mobile=touch, service_workers="block") as context:
        # Keep production stats and all other external requests off the network.
        context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        if not touch:
            # Simulate a stale deploy through the automatic reload. The manual
            # recovery button must boot the game after the chunk returns.
            print("Testing recovery from a missing game chunk", flush=True)
            page.route("**/assets/gameBoot-*.js", lambda r: r.fulfill(status=404), times=2)
        page.goto(origin, wait_until="commit")
        if not touch:
            dialog = page.get_by_role("alertdialog")
            dialog.get_by_role("button", name="Reload").click(timeout=10000)
        page.wait_for_function("window.__game?.scene.isActive('MainMenu')", timeout=60000)
        for label in ("On", "Continue", "Skip"):
            press(page, "MainMenu", label, touch=touch)
        page.wait_for_function("window.__game.scene.isActive('Shop')")
        saved = page.evaluate("JSON.parse(localStorage.getItem('darlingblades.save.v1'))")
        if not saved["tutorialDone"] or saved["settings"]["shareAnonStats"] is not False:
            raise AssertionError("Skipping the tutorial did not preserve the stats opt-out")
        if not touch:
            storage_retry(page)
            practice(page)
            failed_backup(page)
        if errors:
            raise AssertionError(errors)


def main() -> None:
    with Popen(["node", "--input-type=module", "-e", PREVIEW], cwd=Path(__file__).resolve().parents[1],
               stdout=PIPE, text=True) as server:
        try:
            origin = f"http://127.0.0.1:{int(server.stdout.readline())}/"
            with sync_playwright() as playwright:
                # Use the game's Canvas path on GPU-less CI hosts. Software
                # WebGL can stall on the Practice picker and duel textures.
                with playwright.chromium.launch(executable_path=os.getenv("CHROME"),
                                                args=["--disable-webgl"]) as browser:
                    first_run(browser, origin, 1280, 720, touch=False)
                    first_run(browser, origin, 780, 256, touch=True)
        finally:
            server.terminate()


if __name__ == "__main__":
    main()
