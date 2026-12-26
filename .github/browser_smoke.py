"""CI-only new browser checks for the extracted Decision Studio."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tempfile
import threading
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT))) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    address = f"http://127.0.0.1:{server.server_port}/studio.html"
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width in (1280, 390):
            context = browser.new_context(viewport={"width": width, "height": 900}, accept_downloads=True)
            page = context.new_page()
            outside = []
            page.on("request", lambda req: outside.append(req.url) if urlsplit(req.url).scheme in ("http","https") and urlsplit(req.url).hostname != "127.0.0.1" else None)
            page.goto(address)
            expect(page.locator("#workspace")).to_be_visible()
            expect(page.locator("#net-a")).to_have_text("+$48.00")
            expect(page.locator("#net-b")).to_have_text("+$74.00")
            page.locator("#x8").fill("73")
            expect(page.locator("#verdict")).to_have_text("Draft leads by $0.40.")
            expect(page.locator("#json")).to_be_hidden()
            page.locator("#commit").click()
            expect(page.locator("#revision")).to_contain_text("Revision 2")
            expect(page.locator("#json")).to_be_visible()
            with tempfile.TemporaryDirectory() as d:
                def download(sel, name):
                    path = Path(d) / name
                    with page.expect_download() as event:
                        page.locator(sel).click()
                    event.value.save_as(path)
                    return path
                first = download("#json", "first.json")
                data = first.read_bytes()
                result = json.loads(data)
                assert result["payload"]["result"]["advantage"] == -40
                html = download("#report", "first.html").read_text()
                assert result["sha256"] in html and "Draft leads by $0.40." in html
                page.reload()
                expect(page.locator("#revision")).to_contain_text("Revision 2")
                expect(page.locator("#json")).to_be_visible()
                assert download("#json", "reload.json").read_bytes() == data
                page.locator("#x8").fill("74")
                expect(page.locator("#verdict")).to_have_text("Checked leads by $0.80.")
                page.locator("#commit").click()
                expect(page.locator("#revision")).to_contain_text("Revision 3")
                expect(page.locator("#json")).to_be_visible()
                page.locator("#open-file").set_input_files(str(first))
                expect(page.locator("#offer")).to_be_visible()
                page.locator("#accept").click()
                expect(page.locator("#revision")).to_contain_text("Revision 2")
                expect(page.locator("#json")).to_be_visible()
                assert download("#json", "reopen.json").read_bytes() == data
                result["payload"]["result"]["advantage"] = 999
                tamper = Path(d) / "tampered.json"
                tamper.write_text(json.dumps(result))
                page.locator("#open-file").set_input_files(str(tamper))
                expect(page.locator("#inspection")).to_contain_text("Invalid or incompatible")
                expect(page.locator("#offer")).to_be_hidden()
                page.locator("#x8").fill("")
                expect(page.locator("#incomplete")).to_be_visible()
                expect(page.locator("#json")).to_be_hidden()
                page.locator("#undo").click()
                expect(page.locator("#json")).to_be_visible()
            assert not outside, outside
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            print(f"{width}px: correction, first HTML/JSON, reload, reopen, tamper and incomplete guard PASS")
            context.close()
        browser.close()
    server.shutdown()
