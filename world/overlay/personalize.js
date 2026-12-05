// Clif's changes to the 3D world: his name in blocks, and only the objects that belong here.
import * as THREE from 'three/webgpu'

const H = 1.45, T = 0.34
// each letter is a few bars: [left, bottom, width, height], x from the letter's left edge
const bar = (x, y, w, h) => [x, y, w, h]
const LETTERS = {
    C: { w: 1.1, bars: [bar(0, 0, T, H), bar(T, 0, 1.1 - T, T), bar(T, H - T, 1.1 - T, T)] },
    L: { w: 1.0, bars: [bar(0, 0, T, H), bar(T, 0, 1.0 - T, T)] },
    I: { w: T, bars: [bar(0, 0, T, H)] },
    F: { w: 1.0, bars: [bar(0, 0, T, H), bar(T, H - T, 1.0 - T, T), bar(T, 0.55, 0.5, T)] },
    O: { w: 1.2, bars: [bar(0, 0, T, H), bar(1.2 - T, 0, T, H), bar(T, 0, 1.2 - 2 * T, T), bar(T, H - T, 1.2 - 2 * T, T)] },
    D: { w: 1.15, bars: [bar(0, 0, T, H), bar(T, 0, 0.55, T), bar(T, H - T, 0.55, T), bar(1.15 - T, 0.18, T, H - 0.36)] },
    E: { w: 1.0, bars: [bar(0, 0, T, H), bar(T, 0, 1.0 - T, T), bar(T, H - T, 1.0 - T, T), bar(T, 0.55, 0.5, T)] }
}

function blocks(letter, uv)
{
    const { w, bars } = LETTERS[letter]
    const positions = [], normals = [], uvs = [], indices = []
    for(const [x, y, bw, bh] of bars)
    {
        const box = new THREE.BoxGeometry(bw, bh, 0.46)
        box.translate(x + bw / 2 - w / 2, y + bh / 2 - H / 2, 0)
        const start = positions.length / 3
        positions.push(...box.attributes.position.array)
        normals.push(...box.attributes.normal.array)
        for(let i = 0; i < box.attributes.position.count; i++) uvs.push(uv.x, uv.y)
        indices.push(...[...box.index.array].map((i) => i + start))
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(indices)
    return geometry
}

function spell(area)
{
    const slots = area.children.filter((c) => c.name.startsWith('refLettersPhysicalDynamic'))
        .sort((a, b) => a.position.x - b.position.x)
    if(slots.length < 10) return
    const word = [null, 'C', 'L', 'I', 'F', 'C', 'O', 'D', 'E', null]
    slots.forEach((slot, i) =>
    {
        if(!word[i]) { slot.removeFromParent(); return }
        let mesh = null, collider = null
        slot.traverse((o) =>
        {
            if(o.name.startsWith('cuboid')) collider = o
            else if(o.isMesh && !mesh) mesh = o
        })
        const source = mesh.geometry.attributes.uv
        const uv = new THREE.Vector2(source.getX(0), source.getY(0))
        mesh.geometry = blocks(word[i], uv)
        if(mesh !== slot) { mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.setScalar(1) }
        else slot.scale.setScalar(1)
        if(collider) { collider.position.set(0, 0, 0); collider.scale.set(LETTERS[word[i]].w, H, 0.44) }
    })
}

// things in the models that are about their original author
const NOT_MINE = {
    social: /^(onlyfans|discord|twitch|youtube|bluesky|linkedIn|mail|sudo|boy|baguira|refStatue|refOnlyFans|refFan)/i
}

export function personalize(area)
{
    if(area.name.startsWith('landing')) spell(area)
    for(const [name, pattern] of Object.entries(NOT_MINE))
        if(area.name.startsWith(name))
            for(const child of [...area.children])
                if(pattern.test(child.name)) child.removeFromParent()
}
