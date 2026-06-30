from pathlib import Path
from PIL import Image
import re

root = Path(__file__).resolve().parent
logo = root / 'logo' / 'logo.jpeg'
if not logo.exists():
    raise FileNotFoundError(f"Logo not found at {logo}")

with Image.open(logo) as im:
    im = im.convert('RGBA')
    sizes = [(16, 16), (32, 32), (48, 48), (64, 64)]
    icons = [im.resize(s, Image.LANCZOS) for s in sizes]
    favicon = root / 'favicon.ico'
    icons[0].save(favicon, format='ICO', sizes=sizes)
    print(f'Generated {favicon} ({favicon.stat().st_size} bytes)')

link_block = (
    '  <link rel="icon" href="favicon.ico" sizes="32x32 16x16" type="image/x-icon" />\n'
    '  <link rel="shortcut icon" href="favicon.ico" type="image/x-icon" />\n'
)

html_files = sorted(root.glob('*.html'))
updated = []
for path in html_files:
    text = path.read_text(encoding='utf-8')
    if re.search(r'rel=["\"]icon["\"]|rel=\'icon\'', text, flags=re.IGNORECASE):
        continue

    title_match = re.search(r'(</title>\s*)', text, flags=re.IGNORECASE)
    if title_match:
        insert_at = title_match.end()
        new_text = text[:insert_at] + '\n' + link_block + text[insert_at:]
        path.write_text(new_text, encoding='utf-8')
        updated.append(path.name)
        continue

    head_match = re.search(r'<head[^>]*>\s*', text, flags=re.IGNORECASE)
    if head_match:
        insert_at = head_match.end()
        new_text = text[:insert_at] + '\n' + link_block + text[insert_at:]
        path.write_text(new_text, encoding='utf-8')
        updated.append(path.name)
        continue

    print(f'No head/title found in {path.name}')

print('Updated files:', ', '.join(updated))
