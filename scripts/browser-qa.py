"""Manual browser QA harness; set CHROME_BIN, optional SEI_TEST_MODEL (local test model, not bundled)."""
import os,sys,subprocess,time,json,pathlib
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parent.parent
chrome=os.environ.get("CHROME_BIN")
p=subprocess.Popen(["node","scripts/server.mjs"],cwd=root,env={**os.environ,"XAI_API_KEY":"","PORT":"4197"},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
evidence={}
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=chrome,headless=True,args=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
  page=browser.new_page(viewport={"width":1366,"height":1050},device_scale_factor=1)
  errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
  time.sleep(.4)
  page.goto("http://127.0.0.1:4197/",wait_until="networkidle")
  page.locator("#modelLabel").get_by_text("NEUTRAL TEST AVATAR").wait_for()
  assert page.locator("#renderError").is_hidden(), page.locator("#renderError").inner_text()
  page.locator("#voice").uncheck()
  page.locator('[data-emotion="happy"]').click()
  assert page.locator("#emotionLabel").inner_text()=="HAPPY"
  page.locator("#message").fill("안녕")
  page.locator("#send").click()
  page.locator("#conversation").get_by_text("안녕하세요! 저는 세이",exact=False).wait_for()
  assert page.locator("#state").inner_text()=="SPEAKING"
  page.locator("#stop").click()
  assert page.locator("#state").inner_text()=="IDLE"
  page.screenshot(path=str(root/"docs/studio-preview.png"),full_page=True)
  evidence["proxy_conversation"]="PASS"
  # Local model import rejects malformed, keeps current proxy.
  page.locator("#modelFile").set_input_files({"name":"bad.glb","mimeType":"application/octet-stream","buffer":b"bad"})
  page.locator("#modelError").get_by_text("Expected a GLB",exact=False).wait_for()
  assert page.locator("#modelLabel").inner_text()=="NEUTRAL TEST AVATAR"
  evidence["malformed_model"]="PASS"
  model=os.environ.get("SEI_TEST_MODEL")
  if model:
   page.locator("#modelFile").set_input_files(model)
   page.locator("#modelName").get_by_text(pathlib.Path(model).name,exact=True).wait_for(timeout=30000)
   assert page.locator("#modelType").get_by_text("GLB",exact=False).count()
   assert page.locator("#modelError").inner_text()==""
   page.screenshot(path=str(root/"docs/local-import-preview.png"),full_page=True)
   evidence["local_glb_import"]="PASS"
   page.locator("#resetAvatar").click()
   assert page.locator("#modelLabel").inner_text()=="NEUTRAL TEST AVATAR"
  page.locator("#provider").select_option("grok")
  page.locator("#message").fill("test")
  page.locator("#send").click()
  page.locator("#conversation").get_by_text("Grok is disabled",exact=False).wait_for()
  evidence["grok_disabled_guard"]="PASS"
  assert not errors,errors
  mobile=browser.new_page(viewport={"width":390,"height":844},device_scale_factor=1,is_mobile=True,has_touch=True)
  mobile.goto((root/"dist/Sei-Avatar-SDK-v0.1.html").as_uri(),wait_until="load")
  assert mobile.locator("#renderError").is_hidden()
  mobile.locator("#voice").uncheck();mobile.locator("#message").fill("hello");mobile.locator("#send").click()
  mobile.locator("#conversation").get_by_text("Hello! This is the SDK",exact=False).wait_for()
  assert mobile.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
  mobile.screenshot(path=str(root/"docs/studio-mobile.png"),full_page=True)
  evidence["standalone_390px"]="PASS"
  browser.close()
finally:
 p.terminate();p.wait(timeout=10)
print(json.dumps(evidence,indent=2))
