"""Turn a clean copy of brunosimon/folio-2025 into Clif's world.
Usage: python3 -I port.py <copy-of-upstream> <overlay-folder>   (edits the copy in place)"""
import re, shutil, sys
from pathlib import Path

root, overlay = Path(sys.argv[1]), Path(sys.argv[2])
src, static = root / 'sources', root / 'static'

def sub(path, old, new, count=1):
    p = src / path
    s = p.read_text()
    assert old in s, (path, old)
    p.write_text(s.replace(old, new, count))

for name in ('social.js', 'projects.js', 'consoleLog.js'):
    shutil.copy(overlay / name, src / 'data' / name)
shutil.copy(overlay / 'personalize.js', src / 'Game/World/personalize.js')

areas = 'Game/World/Areas/Areas.js'
sub(areas, "import { Game } from '../../Game.js'", "import { Game } from '../../Game.js'\nimport { personalize } from '../personalize.js'")
for name in ('career', 'lab', 'timeMachine'):  # his life story and his experiments
    s = (src / areas).read_text()
    (src / areas).write_text(re.sub(rf"\n\s*\[ '{name}', \w+ \],", '', s))
sub(areas, "if(child.name.startsWith(name))\n                    this[name] = new AreaClass(child)",
    "if(child.name.startsWith(name))\n                {\n                    personalize(child)\n                    this[name] = new AreaClass(child)\n                }")

social = 'Game/World/Areas/SocialArea.js'
sub(social, "        this.setFans()\n        this.setOnlyFans()\n        this.setStatue()", "        this.statue = { down: true }\n        this.fans = { visibleCount: 0, instancedGroup: {}, objects: [] }")
sub(social, "const angle = i * Math.PI / (socialData.length - 1)", "const angle = link.slot * Math.PI / 7")

projects = 'Game/World/Areas/ProjectsArea.js'
sub(projects, "getLoader('textureKtx')", "getLoader('texture')")
sub(projects, "resource.texture = loadedTexture\n", "loadedTexture.flipY = false\n                        loadedTexture.colorSpace = THREE.SRGBColorSpace\n                        resource.texture = loadedTexture\n")

# his sound recordings are not copied, so audio stays off
sub('Game/Audio.js', "    init()\n    {\n", "    init()\n    {\n        return\n")
sub('Game/Audio.js', "preload: options.preload ?? true,", "preload: false,")

s = (src / 'Game/Game.js').read_text()
(src / 'Game/Game.js').write_text(re.sub(r"\n\s*\[ '(career|timeMachine)\w*Texture',.*", '', s))
sub('Game/Title.js', "'Bruno' +", "'Clif' +")

html = (src / 'index.html').read_text()
html = html.replace("<title>Bruno's</title>", '<title>Clif Code</title>')
html = re.sub(r'\n\s*<meta (name|property|itemprop)="(twitter|og|image|name|description)[^>]*>', '', html)
html = re.sub(r'\n\s*<link rel="(icon|apple-touch-icon|shortcut icon|manifest|mask-icon)"[^>]*>', '', html)
# his visitor analytics must not run here
html, n = re.subn(r'\n\s*<script[^>]*googletagmanager.*?</script>\s*<script>.*?gtag\(.*?</script>', '', html, flags=re.S)
assert n == 1 and 'gtag' not in html and 'googletagmanager' not in html
html = html.replace('content="Bruno\'s"', 'content="Clif Code"')
html = html.replace("<head>", '<head>\n    <meta name="description" content="Drive round Clif\'s work in Ghana.">\n    <link rel="icon" href="../favicon.svg">', 1)
home = '''<div class="title">Clif's world</div>
                                <p class="text">Akwaaba! I'm <strong>Clif</strong>, and I build things for the web in Ghana.</p>
                                <p class="text">Drive around to find my work.</p>
                                <p class="text">The world is built on <a href="https://github.com/brunosimon/folio-2025" target="_blank" rel="noreferrer">Bruno Simon's open-source folio</a> (MIT licence).</p>'''
html, n = re.subn(r'<div class="title">Bruno\'s Home</div>.*?(?=\n\s*</div>)', lambda m: home, html, flags=re.S)
assert n == 1
credit = '''<div class="title">Credits</div>
                                <p class="text">This world, its cars and its scenery are by <strong>Bruno Simon</strong>, from <a href="https://github.com/brunosimon/folio-2025" target="_blank" rel="noreferrer">folio-2025</a>, used under the <a href="../world/LICENSE.txt" target="_blank">MIT licence</a>.</p>
                                <p class="text">I swapped in my name, projects and links. Built with Three.js and Rapier.</p>'''
html, n = re.subn(r'<div class="title">Behind the scene</div>.*?— Bruno\s*</p>', lambda m: credit, html, flags=re.S)
assert n == 1
# tabs that need his server
html = html.replace('</head>', '    <style>.js-navigation-item[data-name="circuit"], .js-navigation-item[data-name="whispers"] { display: none !important; }\n    html, body, body * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }</style>\n</head>')
(src / 'index.html').write_text(html)

# files that are not needed, or are not ours to reuse
for name in ('sounds', 'lab', 'career', 'timeMachine', 'social', 'favicons', 'projects'):
    shutil.rmtree(static / name, ignore_errors=True)
shutil.copytree(overlay / 'images', static / 'projects/images')
for p in static.rglob('*.glb'):
    if not p.name.endswith('-compressed.glb'):
        p.unlink()
for p in static.rglob('*.png'):
    if p.with_suffix('.ktx').exists():
        p.unlink()
shutil.copy(root / 'license.md', static / 'LICENSE.txt')
(root / '.env').write_text('VITE_COMPRESSED=1\nVITE_WHISPERS_COUNT=30\n')

# smaller: keep one copy of each picture and only the decoder that is used
for p in (static / 'ui').rglob('*.png'):
    if p.with_suffix('.webp').exists():
        p.unlink()
shutil.rmtree(static / 'draco/gltf', ignore_errors=True)
(static / 'draco/draco_encoder.js').unlink(missing_ok=True)
p = src / 'index.html'
p.write_text(re.sub(r'https://discord\.com/[^"]*', 'https://github.com/CodeClif', p.read_text()))

# no map pins for the areas that were left out
p = src / 'Game/Map.js'
s, n = re.subn(r"\n\s*\{ name: '(Career|Lab|Time Machine)',.*", '', p.read_text())
assert n == 3
p.write_text(s)

# a second car, unlocked by playing
shutil.copy(overlay / 'garage.js', src / 'Game/Garage.js')
sub('Game/Game.js', "import ", "import { Garage } from './Garage.js'\nimport ")
sub('Game/Game.js', "this.overlay = new Overlay()\n", "this.overlay = new Overlay()\n        this.garage = new Garage()\n")

# keep the world on the phone after the first visit
shutil.copy(overlay / 'offline.js', src / 'offline.js')
sub('index.js', "import ", "import './offline.js'\nimport ")

# few files: the free IPFS host counts each one, so the world must stay small to live on the site.
# The flags belong to the leaderboard, which is hidden here.
sub('Game/InputFlag.js', "for(const _country of countriesData)", "for(const _country of [])")
p = src / 'index.html'
s, n = re.subn(r' src="ui/flags/fr\.webp"', '', p.read_text())
assert n == 2
p.write_text(s)
shutil.rmtree(static / 'ui/flags')
# phones only need the woff2 fonts
p = src / 'style/fonts.styl'
s, n = re.subn(r",\n\s*url\('[^']*\.woff'\) format\('woff'\),\n\s*url\('[^']*\.ttf'\) format\('truetype'\)", '', p.read_text())
assert n >= 3
p.write_text(s)
assert not re.search(r"\.(woff|ttf|eot)'", s)
for pattern in ('fonts/*.eot', 'fonts/*.woff', 'fonts/*.ttf', '*/README.md'):
    for f in static.glob(pattern):
        f.unlink()

# a tappable link while a social point is open (the diamond alone was easy to miss on a phone)
shutil.copy(overlay / 'linkPill.js', src / 'Game/linkPill.js')
sub(social, "import { Area } from './Area.js'", "import { Area } from './Area.js'\nimport { linkPill } from '../../linkPill.js'")
p = src / social
s = p.read_text()
start, end = s.index("                () =>\n                {\n                    this.game.inputs.interactiveButtons.addItems"), s.index("            i++")
s = s[:start] + """                () => { if(link.url) linkPill.show(link.name, link.url) },
                () => { linkPill.hide(link.url) },
                () => { linkPill.hide(link.url) }
            )
            
""" + s[end:]
p.write_text(s)

# headlights at night
shutil.copy(overlay / 'headlights.js', src / 'Game/Headlights.js')
sub('Game/Game.js', "import ", "import { Headlights } from './Headlights.js'\nimport ")
sub('Game/Game.js', "this.garage = new Garage()\n", "this.garage = new Garage()\n        this.headlights = new Headlights()\n")

# the map button sits bottom left, under the thumb
p = src / 'index.html'
p.write_text(p.read_text().replace('</head>', '''    <style>
        body .map-trigger { right: auto; left: 0; top: auto; bottom: calc(16px + env(safe-area-inset-bottom)); }
        html.input-filter-menu body .map-trigger .button-inner, html.input-filter-modal body .map-trigger .button-inner,
        html.input-filter-intro body .map-trigger .button-inner, html.input-filter-cinematic body .map-trigger .button-inner { transform: translateX(-100%); }
    </style>
</head>''', 1))
