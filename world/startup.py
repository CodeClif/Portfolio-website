"""Promote the runtime and first scene over decorative fetches in the built World."""
import re

# Game.init() loads these four resources before it starts rendering.
FIRST_SCENE = {
    "respawns/respawnsReferences-compressed.glb",
    "behindTheScene/stars.ktx", "intro/sound.ktx", "palette.ktx",
}
DECODERS = {
    "draco/draco_wasm_wrapper.js", "draco/draco_decoder.wasm",
    "basis/basis_transcoder.js", "basis/basis_transcoder.wasm",
}

def prioritize_startup(dist):
    page = dist / "index.html"
    html = page.read_text()
    # Idempotent: the committed copy can be stamped again without repeating hints.
    html = re.sub(r"^  <!-- /?World startup -->\n", "", html, flags=re.M)
    html = re.sub(r'^  <link rel="(?:preload|modulepreload)" href="\./assets/rapier[^"]+"[^>]*>\n', "", html, flags=re.M)
    html = re.sub(r' fetchpriority="(?:high|low)"', "", html)
    script = re.compile(r'^  <script type="module" crossorigin src="\./assets/index-[^"]+"></script>\n', re.M)
    existing = script.search(html)
    if not existing:
        raise ValueError("World entry module not found")
    entry = existing.group().rstrip().replace(' crossorigin', ' fetchpriority="high" crossorigin')
    styles = re.compile(r'^  <link rel="stylesheet" crossorigin href="\./assets/index-[^"]+">\n', re.M)
    css = styles.search(html)
    if not css:
        raise ValueError("World stylesheet not found")
    style = css.group().rstrip()
    # Reinsert the entry and stylesheet ahead of model preloads.
    html = styles.sub("", script.sub("", html))

    def asset(pattern):
        files = sorted((dist / "assets").glob(pattern))
        if len(files) != 1:
            raise ValueError(f"Expected exactly one World asset for {pattern}, found {files}")
        return f"./assets/{files[0].name}"

    hints = re.compile(r'^    <link rel="preload" href="([^"]+)" as="fetch" crossorigin>\n', re.M)
    current = hints.findall(html)
    if not (FIRST_SCENE | DECODERS) <= {url.partition("?")[0] for url in current}:
        raise ValueError("World is missing a first-scene asset or decoder hint")

    def hint(url):
        priority = "high" if url.partition("?")[0] in FIRST_SCENE | DECODERS else "low"
        return f'    <link rel="preload" href="{url}" as="fetch" crossorigin fetchpriority="{priority}">'

    position = hints.search(html).start()
    result = "\n".join([
        "  <!-- World startup -->", entry, style,
        f'  <link rel="modulepreload" href="{asset("rapier-*.js")}" crossorigin>',
        f'  <link rel="preload" href="{asset("rapier_wasm3d_bg-*.wasm")}" as="fetch" crossorigin>',
        "  <!-- /World startup -->", "",
    ])
    html = html[:position] + result + html[position:]
    page.write_text(hints.sub(lambda m: hint(m.group(1)) + "\n", html))
