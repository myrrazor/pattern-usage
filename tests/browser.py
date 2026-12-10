"""Run against the local fixture server. Set CHROMIUM_PATH for system Chromium."""
import argparse
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--screenshots", action="store_true")
args = parser.parse_args()
docs = Path(__file__).resolve().parents[1] / "docs"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 1380, "height": 960}, device_scale_factor=1)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(os.getenv("DEMO_URL", "http://127.0.0.1:4311"))
    expect(page.get_by_role("heading", name="Harbor safety notice")).to_be_visible()
    expect(page.get_by_role("button", name="All (7)", exact=True)).to_be_visible()
    page.get_by_role("button", name="Refresh index").click()
    page.get_by_text("Scan details", exact=True).click()
    expect(page.locator(".pl-scan-details")).to_contain_text("13 reused saved references. 0 needed parsing.")
    page.get_by_text("Before the first ferry", exact=True).click()
    route = page.locator("details[open] ol")
    expect(route.locator("li")).to_have_count(3)
    expect(route).to_contain_text("Field report footer")
    page.evaluate("document.fonts.ready")
    if args.screenshots:
        page.screenshot(path=docs / "pattern-ledger.png", full_page=True)
    page.locator(".pl-scan-details summary").click()
    page.get_by_role("button", name="Nested (3)").click()
    expect(page.locator(".pl-use")).to_have_count(3)
    page.get_by_role("button", name="Direct (4)").click()
    expect(page.locator(".pl-use")).to_have_count(4)
    page.get_by_role("button", name="All (7)").click()
    status = page.get_by_label("Filter usage by status")
    status.select_option("future")
    expect(page.get_by_role("button", name="Nested (1)")).to_be_visible()
    expect(page.locator(".pl-use")).to_have_count(1)
    expect(page.locator(".pl-use")).to_contain_text("The Sunday coast dispatch")
    with page.expect_download() as download_info:
        page.get_by_role("button", name="Export all 7 uses").click()
    download = download_info.value
    assert download.suggested_filename == "pattern-204-review.txt"
    assert Path(download.path()).read_text().count("[ ]") == 7
    page.get_by_role("button", name="Weekend briefing #213").click()
    expect(page.get_by_role("button", name="All (2)", exact=True)).to_be_visible()
    status.select_option("draft")
    page.get_by_role("button", name="Direct (1)").click()
    page.get_by_role("button", name="Refresh index").click()
    expect(page.get_by_role("heading", name="Weekend briefing")).to_be_visible()
    expect(status).to_have_value("draft")
    expect(page.get_by_role("button", name="Direct (1)")).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Harbor safety notice #204").click()
    page.set_viewport_size({"width": 390, "height": 844})
    status.select_option("future")
    page.get_by_text("The Sunday coast dispatch", exact=True).click()
    expect(page.locator("details[open] ol li")).to_have_count(4)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if args.screenshots:
        page.screenshot(path=docs / "pattern-ledger-mobile.png", full_page=True)
    # A failed second page must be retried without refetching the first.
    requests = []
    def fail_once(route):
        cursor = parse_qs(urlparse(route.request.url).query)["after"][0]
        requests.append(cursor)
        if len(requests) == 2:
            route.fulfill(status=503)
        else:
            route.continue_()
    page.route("**/api/documents?*", fail_once)
    page.get_by_role("button", name="Refresh index").click()
    expect(page.get_by_role("alert")).to_contain_text("5 records checked")
    page.get_by_role("button", name="Retry scan").click()
    expect(page.get_by_role("heading", name="Harbor safety notice")).to_be_visible()
    assert requests == ["0", "311", "311", "316"], requests
    expect(status).to_have_value("future")
    page.unroute("**/api/documents?*")
    # Exercise the 100-request pause and result paging through the normal controls.
    cursors = []
    def large_scan(route):
        cursor = int(parse_qs(urlparse(route.request.url).query)["after"][0])
        cursors.append(cursor)
        item = cursor + 1
        row = {"id": item, "type": "wp_block" if item == 1 else "post",
               "status": "publish", "title": f"Document {item:03}", "refs": [] if item == 1 else [1]}
        route.fulfill(json={"rows": [row], "next": item if item < 101 else None, "reused": 0, "skipped": 0})
    page.route("**/api/documents?*", large_scan)
    page.get_by_role("button", name="Refresh index").click()
    expect(page.get_by_role("button", name="Continue scan")).to_be_visible(timeout=20000)
    with page.expect_download() as partial:
        page.get_by_role("button", name="Export all 99 uses").click()
    assert "Scan is partial" in Path(partial.value.path()).read_text()
    page.get_by_role("button", name="Continue scan").click()
    expect(page.get_by_role("button", name="Export all 100 uses")).to_be_visible()
    assert cursors == list(range(101))
    expect(page.locator(".pl-use")).to_have_count(50)
    page.get_by_role("button", name="Next", exact=True).click()
    expect(page.locator(".pl-range")).to_have_text("51–100 of 100")
    expect(page.locator(".pl-use").last).to_contain_text("Document 101")
    page.get_by_role("button", name="Previous", exact=True).click()
    expect(page.locator(".pl-range")).to_have_text("1–50 of 100")
    page.unroute("**/api/documents?*")
    page.route("**/api/documents?*", lambda route: route.fulfill(status=403))
    page.get_by_role("button", name="Refresh index").click()
    expect(page.get_by_role("alert")).to_contain_text("Editor access required")
    expect(page.get_by_role("button", name="Export all 100 uses")).to_have_count(0)
    assert not errors, errors
    browser.close()
print("Browser checks passed: selection, paths, filtering, export, retry and mobile layout.")
