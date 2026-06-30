from pathlib import Path
import re

root = Path(r"C:\Users\ANALYST\Desktop\COMRADES")
logo_url = "./logo/logo.jpeg?v=2"

for path in root.rglob("*.html"):
    text = path.read_text(encoding="utf-8")
    original = text

    text = re.sub(r'<link rel="icon"[^>]*>', f'<link rel="icon" href="{logo_url}" type="image/jpeg" />', text, count=1)
    text = re.sub(r'<link rel="shortcut icon"[^>]*>', f'<link rel="shortcut icon" href="{logo_url}" type="image/jpeg" />', text, count=1)

    text = text.replace('href="favicon.ico"', f'href="{logo_url}"')
    text = text.replace('href="logo/logo.jpeg"', f'href="{logo_url}"')
    text = text.replace('href="./logo/logo.jpeg"', f'href="{logo_url}"')
    text = text.replace('src="logo/logo.jpeg"', f'src="{logo_url}"')
    text = text.replace('src="./logo/logo.jpeg"', f'src="{logo_url}"')
    text = text.replace('src="logo/logo.jpeg?v=2"', f'src="{logo_url}"')
    text = text.replace('src="./logo/logo.jpeg?v=2"', f'src="{logo_url}"')

    text = text.replace(
        '<div class="sidebar-logo-icon"><i class="fa-solid fa-people-group"></i></div>',
        f'<div class="sidebar-logo-icon"><img src="{logo_url}" alt="Chesikaki Comrades logo" onerror="this.onerror=null; this.src=\'./logo/logo.jpeg\';" /></div>'
    )
    text = text.replace(
        '<div class="nav-logo-icon"><img src="logo/logo.jpeg" alt="Chesikaki Comrades logo" /></div>',
        f'<div class="nav-logo-icon"><img src="{logo_url}" alt="Chesikaki Comrades logo" onerror="this.onerror=null; this.src=\'./logo/logo.jpeg\';" /></div>'
    )
    text = text.replace(
        '<div class="nav-logo-icon"><img src="./logo/logo.jpeg" alt="Chesikaki Comrades logo" /></div>',
        f'<div class="nav-logo-icon"><img src="{logo_url}" alt="Chesikaki Comrades logo" onerror="this.onerror=null; this.src=\'./logo/logo.jpeg\';" /></div>'
    )

    text = text.replace(
        '<img src="logo/logo.jpeg" alt="Chesikaki Comrades logo" />',
        f'<img src="{logo_url}" alt="Chesikaki Comrades logo" onerror="this.onerror=null; this.src=\'./logo/logo.jpeg\';" />'
    )
    text = text.replace(
        '<img src="./logo/logo.jpeg" alt="Chesikaki Comrades logo" />',
        f'<img src="{logo_url}" alt="Chesikaki Comrades logo" onerror="this.onerror=null; this.src=\'./logo/logo.jpeg\';" />'
    )

    if text != original:
        path.write_text(text, encoding="utf-8")
        print(path.name)
