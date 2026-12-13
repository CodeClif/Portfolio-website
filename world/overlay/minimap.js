// A see-through round map in the bottom left, like in driving games. Up on the map is up on
// the screen, the arrow is the car, and the dots are the places to visit. Tap it for the big map.
import { Game } from './Game.js'

const SIZE = 132 // on screen, in CSS pixels
const RANGE = 34 // world units from the centre to the edge

export class Minimap
{
    constructor(places)
    {
        this.game = Game.getInstance()
        this.places = places
        const player0 = this.game.player.position
        this.terrain = this.game.terrain.size

        const root = document.createElement('button')
        root.type = 'button'
        root.className = 'minimap'
        root.setAttribute('aria-label', 'Open the map')
        root.innerHTML = '<div class="minimap-layer"><img alt="" draggable="false"></div><div class="minimap-dots"></div><div class="minimap-car"></div>'
        this.game.domElement.append(root)
        root.addEventListener('click', () => this.game.modals.open('map'))

        this.root = root
        this.layer = root.querySelector('.minimap-layer')
        this.image = root.querySelector('img')
        this.car = root.querySelector('.minimap-car')
        this.dots = places.map((place) =>
        {
            const dot = document.createElement('div')
            dot.className = 'minimap-dot'
            dot.innerHTML = `<span>${place.name}</span>`
            root.querySelector('.minimap-dots').append(dot)
            return dot
        })

        this.imageUrl = null
        this.v0 = player0.clone()
        this.v1 = player0.clone()
        const scale = SIZE / 2 / RANGE // CSS pixels per world unit
        this.image.style.width = this.image.style.height = `${this.terrain * scale}px`
        this.scale = scale

        this.game.ticker.events.on('tick', () => this.update(), 12)
    }

    update()
    {
        const night = this.game.dayCycles.intervalEvents.get('night')?.inInterval
        const url = night ? 'ui/map/map-night.webp' : 'ui/map/map-day.webp'
        if(url !== this.imageUrl)
        {
            this.imageUrl = url
            this.image.src = url
        }

        // turn the map so that its directions match the screen's
        const camera = this.game.view.camera
        const player = this.game.player.position
        const w = this.game.viewport.width, h = this.game.viewport.height
        const at = (dx, dz) =>
        {
            const a = this.v0.copy(player).project(camera)
            const b = this.v1.set(player.x + dx, player.y, player.z + dz).project(camera)
            return Math.atan2(- (b.y - a.y) * h, (b.x - a.x) * w)
        }
        const alongX = at(4, 0), alongZ = at(0, 4) - Math.PI / 2
        const turn = Math.atan2(Math.sin(alongX) + Math.sin(alongZ), Math.cos(alongX) + Math.cos(alongZ))
        const cos = Math.cos(turn), sin = Math.sin(turn)

        const half = this.terrain / 2, s = this.scale
        // map image: x right = world x, y down = world z
        this.layer.style.transform = `rotate(${turn}rad) translate(${(- player.x - half) * s}px, ${(- player.z - half) * s}px)`

        const vehicle = this.game.physicalVehicle
        const ax = vehicle.forward.x, az = vehicle.forward.z
        this.car.style.transform = `translate(-50%, -50%) rotate(${Math.atan2(ax * sin + az * cos, ax * cos - az * sin) + Math.PI / 2}rad)`

        const edge = SIZE / 2 - 9
        this.places.forEach((place, i) =>
        {
            let dx = (place.x - player.x) * s, dz = (place.z - player.z) * s
            let x = dx * cos - dz * sin, y = dx * sin + dz * cos
            const far = Math.hypot(x, y)
            const out = far > edge
            if(out) { x *= edge / far; y *= edge / far }
            const dot = this.dots[i]
            dot.style.transform = `translate(${x}px, ${y}px)`
            dot.classList.toggle('is-far', out)
        })
    }
}

export const minimapStyle = `
    .minimap { position: absolute; z-index: 3; left: 14px; bottom: calc(14px + env(safe-area-inset-bottom)); width: ${SIZE}px; height: ${SIZE}px; padding: 0; border: 2px solid rgba(255,255,255,.55); border-radius: 50%; overflow: hidden; background: rgba(20,14,30,.25); cursor: pointer; -webkit-mask-image: -webkit-radial-gradient(white, black); transition: opacity .4s; }
    .minimap-layer { position: absolute; left: 50%; top: 50%; width: 0; height: 0; transform-origin: 0 0; }
    .minimap-layer img { position: absolute; left: 0; top: 0; max-width: none; opacity: .72; pointer-events: none; }
    .minimap-dots { position: absolute; left: 50%; top: 50%; }
    .minimap-dot { position: absolute; left: -5px; top: -5px; width: 10px; height: 10px; border-radius: 50%; background: #ffd23f; box-shadow: 0 0 0 2px rgba(0,0,0,.45); }
    .minimap-dot span { position: absolute; left: 13px; top: -4px; font: 700 10px/1 Nunito, sans-serif; color: #fff; white-space: nowrap; text-shadow: 0 1px 3px #000; }
    .minimap-dot.is-far { width: 8px; height: 8px; left: -4px; top: -4px; opacity: .8; }
    .minimap-dot.is-far span { display: none; }
    .minimap-car { position: absolute; left: 50%; top: 50%; width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-bottom: 16px solid #fff; filter: drop-shadow(0 0 2px #000); }
    html.input-filter-menu .minimap, html.input-filter-modal .minimap, html.input-filter-intro .minimap, html.input-filter-cinematic .minimap { opacity: 0; pointer-events: none; }
    body .map-trigger { display: none !important; }
`
