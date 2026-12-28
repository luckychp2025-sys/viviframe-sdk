"""Run after npm run build. Requires Python Playwright and Chromium (optional CHROME_BIN)."""
import json
import os
import pathlib
import struct
import subprocess
import time
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
ORIGIN = "http://127.0.0.1:4197"
OFFLINE = (ROOT / "dist/ViviFrame-Studio-v0.2.html").as_uri()


def static_glb():
    """A single triangle without face channels. No model files are required."""
    points = struct.pack("<9f", -1, 0, 0, 1, 0, 0, 0, 1, 0)
    doc = {
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}], "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
        "buffers": [{"byteLength": len(points)}],
        "bufferViews": [{"buffer": 0, "byteLength": len(points)}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3",
                       "min": [-1, 0, 0], "max": [1, 1, 0]}],
    }
    data = json.dumps(doc).encode()
    data += b" " * (-len(data) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28 + len(data) + len(points), len(data), b"JSON")
            + data + struct.pack("<I4s", len(points), b"BIN\0") + points)


def upload(page, selector, name, data):
    page.locator(selector).set_input_files({
        "name": name, "buffer": data, "mimeType": "application/octet-stream"
    })


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(page.locator("#renderError")).to_be_hidden()
    expect(page.locator("#canvas")).to_be_visible()


def task_flow(page):
    page.click('[data-panel="tasks"]')
    title = "<em>Sample</em>"
    page.fill("#taskTitle", title)
    page.click("#submitTask")
    expect(page.locator("#taskState")).to_have_text("Queued")
    expect(page.locator("#advanceTask")).to_have_text("Start simulation")
    page.click("#advanceTask")
    expect(page.locator("#state")).to_have_text("THINKING")
    page.click("#advanceTask")
    expect(page.locator("#taskState")).to_have_text("Awaiting review")
    expect(page.locator("#state")).to_have_text("LISTENING")
    expect(page.locator("#taskSummary")).to_contain_text(title)
    expect(page.locator("#taskSummary em")).to_have_count(0)
    expect(page.locator("#advanceTask")).to_have_text("Accept result")
    fits(page)
    page.click("#advanceTask")
    expect(page.locator("#taskState")).to_have_text("Completed")
    expect(page.locator('[data-emotion="happy"]')).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#failTask")).to_be_hidden()
    page.click("#advanceTask")
    page.click("#submitTask")
    page.click("#failTask")
    expect(page.locator("#taskState")).to_have_text("Failed")
    expect(page.locator('[data-emotion="sad"]')).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#failTask")).to_be_hidden()


def profile_flow(page):
    page.fill("#profileName", "<b>Mori</b>")
    page.select_option("#language", "ja")
    page.fill("#personality", "gentle")
    page.locator("#voice").check()
    page.locator("#emotionScale").evaluate("e => {e.value=.35; e.dispatchEvent(new Event('input',{bubbles:true}))}")
    page.click("#saveProfile")
    expect(page.locator("#profileStatus")).to_contain_text("saved")
    page.reload(wait_until="networkidle")
    expect(page.locator("#companionName")).to_have_text("<b>Mori</b>")
    expect(page.locator("#companionName b")).to_have_count(0)
    expect(page.locator("#scaleValue")).to_have_text("35%")
    expect(page.locator("#voice")).to_be_checked()
    expect(page.locator("#voiceStatus")).to_contain_text("unavailable")
    with page.expect_download() as download:
        page.click("#exportProfile")
    profile = json.loads(download.value.path().read_text())
    assert profile == {"version": 1, "name": "<b>Mori</b>", "personality": "gentle",
                       "language": "ja", "emotionScale": 0.35, "voiceEnabled": True}
    for data, message in [(b"{", "Invalid profile JSON"), (b"x" * 16385, "16 KB"),
                          (json.dumps({**profile, "apiKey": "discard"}).encode(), "extra fields")]:
        upload(page, "#profileFile", "bad.json", data)
        expect(page.locator("#profileStatus")).to_contain_text(message)
        expect(page.locator("#companionName")).to_have_text("<b>Mori</b>")
    profile.update(name="Nova", language="en")
    upload(page, "#profileFile", "good.json", json.dumps(profile).encode())
    expect(page.locator("#companionName")).to_have_text("Nova")
    return profile


def model_flow(page):
    page.click('[data-panel="avatar"]')
    upload(page, "#modelFile", "broken.glb", b"bad")
    expect(page.locator("#modelError")).to_contain_text("Expected a GLB")
    expect(page.locator("#modelLabel")).to_have_text("Neutral test avatar")
    upload(page, "#modelFile", "triangle.glb", static_glb())
    expect(page.locator("#modelLabel")).to_have_text("triangle.glb")
    expect(page.locator("#capNote")).to_contain_text("No supported facial motion")
    expect(page.locator('[data-emotion="happy"]')).to_be_disabled()
    if model := os.environ.get("SEI_TEST_MODEL"):
        page.locator("#modelFile").set_input_files(model)
        expect(page.locator("#modelName")).to_have_text(pathlib.Path(model).name, timeout=30000)
    page.click("#resetAvatar")
    expect(page.locator('[data-emotion="happy"]')).to_be_enabled()
    page.click('[data-emotion="happy"]')
    expect(page.locator("#emotionLabel")).to_have_text("HAPPY")


def desktop(browser, errors):
    page = browser.new_page(viewport={"width": 1366, "height": 900})
    page.set_default_timeout(10000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("Object.defineProperty(window,'speechSynthesis',{value:undefined})")
    requests = []
    page.on("request", lambda req: requests.append(req))
    page.goto(ORIGIN, wait_until="networkidle")
    fits(page)
    for origin, content_type in [("https://example.invalid", "application/json"),
                                 (ORIGIN, "text/plain"), (ORIGIN, "application/jsonx")]:
        deny = page.request.post(ORIGIN + "/api/reply", data="{}",
                                 headers={"Origin": origin, "Content-Type": content_type})
        assert deny.status == 403
    profile = profile_flow(page)
    model_flow(page)
    page.fill("#message", "hello from offline")
    page.click("#send")
    expect(page.locator("#conversation")).to_contain_text("Hello!")
    expect(page.locator("#state")).to_have_text("SPEAKING")
    page.click("#stop")
    expect(page.locator("#state")).to_have_text("IDLE")
    task_flow(page)
    assert all(req.url.startswith(ORIGIN + "/") and req.method == "GET" for req in requests)
    saved = page.evaluate("Object.entries(localStorage)")
    assert len(saved) == 1 and json.loads(saved[0][1]) == profile
    page.select_option("#provider", "grok")
    page.fill("#message", "only this")
    with page.expect_request(ORIGIN + "/api/reply") as pending:
        page.click("#send")
    expect(page.locator("#conversation")).to_contain_text("Grok is disabled")
    assert pending.value.post_data_json == {
        "message": "only this", "history": [],
        "profile": {"name": "Nova", "language": "en", "personality": "gentle"}
    }
    expect(page.locator("#conversation .bot")).to_have_count(0)
    page.reload(wait_until="networkidle")
    expect(page.locator("#provider")).to_have_value("mock")
    expect(page.locator("#companionName")).to_have_text("Nova")
    page.close()
    print("PASS desktop · profile round trip, safe imports, GLB, voice, sample chat, review, failure, disabled gateway")


def mobile(browser, errors):
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(10000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
    requests = []
    page.on("request", lambda req: requests.append(req.url))
    page.goto(OFFLINE, wait_until="networkidle")
    fits(page)
    page.fill("#message", "안녕")
    page.click("#send")
    expect(page.locator("#conversation")).to_contain_text("안녕하세요!")
    page.click("#stop")
    page.click('[data-panel="profile"]')
    page.fill("#profileName", "Mori")
    page.click("#saveProfile")
    expect(page.locator("#profileStatus")).to_contain_text("Storage unavailable")
    expect(page.locator("#companionName")).to_have_text("Mori")
    task_flow(page)
    page.click("#chatTab")
    page.select_option("#provider", "grok")
    page.fill("#message", "test")
    page.click("#send")
    expect(page.locator("#conversation")).to_contain_text("No request was sent")
    for width in [320, 850, 851, 1024]:
        page.set_viewport_size({"width": width, "height": 800})
        fits(page)
    assert requests == [OFFLINE], requests
    page.close()
    print("PASS mobile · standalone, no extra requests, storage blocked, review, failure, responsive resizing")


def main():
    server = subprocess.Popen(["node", "scripts/server.mjs"], cwd=ROOT,
                              env={**os.environ, "XAI_API_KEY": "", "PORT": "4197"})
    try:
        for _ in range(50):
            if server.poll() is not None:
                raise RuntimeError("Local QA server failed to start")
            try:
                with urlopen(ORIGIN, timeout=1):
                    break
            except OSError:
                time.sleep(0.1)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get("CHROME_BIN"), headless=True,
                                         args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            print("Chromium", browser.version)
            errors = []
            desktop(browser, errors)
            mobile(browser, errors)
            browser.close()
            assert not errors, errors
    finally:
        server.terminate()
        server.wait(timeout=10)


if __name__ == "__main__":
    main()
