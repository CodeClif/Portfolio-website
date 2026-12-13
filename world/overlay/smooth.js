// Keeps the world smooth on phones.
// 1. Before the world appears, it is drawn once with everything in it, so every shader is
//    prepared behind the loading ring instead of stalling the game the first time you see it.
// 2. The picture is drawn a bit softer when the phone can't keep up, and sharper again when it can.
import { Game } from './Game.js'

export function warmUp()
{
    const game = Game.getInstance()
    const changed = []
    game.scene.traverse((object) =>
    {
        if(object.visible === false && object.userData.preventPreRender === undefined)
        {
            object.visible = true
            changed.push([ object, 'visible', false ])
        }
        if(object.frustumCulled)
        {
            object.frustumCulled = false
            changed.push([ object, 'frustumCulled', true ])
        }
    })
    try
    {
        // a new frame number, or the passes think they have drawn this frame already and skip
        game.rendering.renderer._nodes.nodeFrame.frameId++
        game.rendering.postProcessing.render()
    }
    finally
    {
        for(const [ object, key, value ] of changed)
            object[key] = value
    }
}

export class Smooth
{
    constructor()
    {
        this.game = Game.getInstance()
        this.viewport = this.game.viewport
        this.top = this.viewport.pixelRatio
        this.lowest = Math.min(1, this.top)
        this.sum = 0
        this.count = 0
        this.calmSince = 0
        this.lastChange = 0

        this.game.ticker.events.on('tick', () => this.update(), 999)
    }

    update()
    {
        const now = this.game.ticker.elapsed
        // the first seconds include the reveal, which says nothing about the phone
        if(now < 6 || document.hidden)
            return

        this.sum += this.game.ticker.delta
        this.count++
        if(this.sum < 1)
            return

        const frame = this.sum / this.count
        this.sum = 0
        this.count = 0

        const ratio = this.viewport.pixelRatio
        if(frame > 1 / 45 && ratio > this.lowest && now - this.lastChange > 2)
        {
            this.set(Math.max(this.lowest, ratio - 0.25))
            this.calmSince = now
        }
        else if(frame < 1 / 57)
        {
            if(now - this.calmSince > 8 && ratio < this.top && now - this.lastChange > 8)
            {
                this.set(Math.min(this.top, ratio + 0.25))
                this.calmSince = now
            }
        }
        else
            this.calmSince = now
    }

    set(ratio)
    {
        this.lastChange = this.game.ticker.elapsed
        this.viewport.pixelRatioCap = ratio
        this.viewport.pixelRatio = ratio
        this.game.rendering.resize()
    }
}
