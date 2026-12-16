"""node tests/browser/ux-run.mjs --themes. Data sintetis dan trafik loopback saja."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base = os.environ["PLATFORM_ORIGIN"]
assert urlparse(base).hostname == "127.0.0.1"
evidence = os.environ.get("EVIDENCE_DIR")
errors = []
expect.set_options(timeout=5000)


def device(width, height, mode="light", session="PLATFORM_SESSION"):
    ctx = browser.new_context(viewport={"width": width, "height": height},
                              reduced_motion="reduce", color_scheme="light")
    ctx.add_cookies([{"name": "fimo_session", "value": os.environ[session], "url": base},
                     {"name": "oms-theme", "value": mode, "url": base}])
    ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
    page = ctx.new_page()
    page.set_default_timeout(7000)
    page.on("pageerror", lambda e: errors.append((page.url, str(e)[:150])))
    page.on("response", lambda r: errors.append((r.url, r.status)) if r.status >= 500 else None)
    return page


def capture(page, name):
    if evidence:
        page.screenshot(path=str(Path(evidence) / (name + ".png")), animations="disabled")


def visit(page, route):
    response = page.goto(base + route)
    assert response.ok and urlparse(page.url).path == urlparse(route).path, (route, response.status)
    expect(page.locator("#main-content")).to_be_visible()
    page.evaluate("document.fonts.ready")
    expect(page.locator(".request-feedback[open],nextjs-portal")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (page.viewport_size, route)
    assert not errors, errors


def panel(page, menu=False):
    if menu:
        if page.viewport_size["width"] <= 860:
            page.locator(".nav-toggle").click()
        sidebar = page.locator("#staff-sidebar")
        if not sidebar.locator(".appearance-trigger").is_visible():
            sidebar.get_by_text("Pengaturan", exact=True).click()
        sidebar.locator(".appearance-trigger").click()
    else:
        page.locator(".account-btn").click()
        page.get_by_role("menuitem", name="Tampilan", exact=True).click()
    dialog = page.get_by_role("dialog", name="Tampilan FIMO")
    expect(dialog).to_be_visible()
    return dialog


def select(dialog, name):
    radio = dialog.get_by_role("radio", name=name, exact=True)
    radio.locator("..").click()
    expect(radio).to_be_checked()


def save(dialog):
    dialog.get_by_role("button", name="Simpan", exact=True).click()
    expect(dialog).to_have_count(0)


def check_style(page, style):
    expect(page.locator(".aurora-mist")).to_have_attribute("data-style", style)
    expect(page.locator(".classic-nav" if style == "classic" else ".fleet-tabs")).to_have_count(1)
    assert ("Urbanist" in page.locator("body").evaluate("b=>getComputedStyle(b).fontFamily")) == (style == "ux2")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    page = device(1440, 900, "dark")
    visit(page, "/workspace/applications")
    check_style(page, "ux2")
    dialog = panel(page, menu=True)
    capture(page, "settings-desktop-dark")
    select(dialog, "Klasik")
    select(dialog, "Polos")
    select(dialog, "Terang")
    check_style(page, "classic")
    expect(page.locator(".aurora-mist")).to_be_hidden()
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    capture(page, "settings-desktop-light")
    dialog.get_by_text("Batal").click()
    check_style(page, "ux2")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(page.locator(".aurora-mist")).to_be_visible()
    print("PASS preview and cancel", flush=True)

    visit(page, "/branding/documents")
    field = page.locator("#n_perihal")
    field.fill("Draf Uji")
    upload = page.locator('form:has(button:text("Unggah foto")) input[type=file]')
    upload.set_input_files({"name": "contoh.png", "mimeType": "image/png", "buffer": b"contoh"})
    dialog = panel(page)
    select(dialog, "Klasik")
    select(dialog, "Polos")
    select(dialog, "Ikuti sistem")
    save(dialog)
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    page.emulate_media(color_scheme="dark")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(field).to_have_value("Draf Uji")
    assert upload.evaluate("el=>el.files[0].name") == "contoh.png"
    page.reload()
    check_style(page, "classic")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(page.locator(".aurora-mist")).to_be_hidden()
    print("PASS save, draft, upload, device mode and reload", flush=True)
    page.context.close()

    page = device(390, 844, "light", "UX_SECOND")
    visit(page, "/branding/bookings")
    check_style(page, "classic")
    expect(page.locator(".aurora-mist")).to_be_hidden()
    expect(page.locator(".branding-transaction-table")).to_be_visible()
    dialog = panel(page, menu=True)
    capture(page, "settings-mobile-light")
    dialog.get_by_text("Kembalikan default").click()
    select(dialog, "Gelap")
    capture(page, "settings-mobile-dark")
    save(dialog)
    expect(page.locator(".campaign-card").first).to_be_visible()
    print("PASS second session, mobile settings, reset and branding", flush=True)
    page.context.close()

    page = device(1280, 800, session="UX_LIMITED")
    visit(page, "/home")
    check_style(page, "ux2")
    expect(page.locator('aside a[href="/admin/users"]')).to_have_count(0)
    dialog = panel(page, menu=True)
    select(dialog, "Klasik")
    save(dialog)
    expect(page.locator('aside a[href="/admin/users"]')).to_have_count(0)
    print("PASS nonadmin preferences", flush=True)
    page.context.close()
    assert not errors, errors
    browser.close()
