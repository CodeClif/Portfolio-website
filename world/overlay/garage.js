// A second car that opens after three achievements. The swap itself is the same one folio-2025 uses.
import { Game } from './Game.js'
import { VisualVehicle } from './World/VisualVehicle.js'

const NEED = 3

export class Garage
{
    constructor()
    {
        this.game = Game.getInstance()
        this.current = 'default'
        this.busy = false

        const rewards = document.querySelector('.rewards-container')
        if(!rewards) return
        this.button = document.createElement('button')
        this.button.type = 'button'
        this.button.style.cssText = 'display:block;margin:12px auto 0;padding:10px 18px;border:2px solid currentColor;border-radius:99px;background:none;color:inherit;font:inherit;cursor:pointer'
        rewards.append(this.button)
        this.button.addEventListener('click', () => this.use(this.current === 'default' ? 'oldSchool' : 'default'))
        setInterval(() => this.label(), 1000)
        this.label()

        let saved = null
        try { saved = localStorage.getItem('clif-car') } catch {}
        if(saved === 'oldSchool') this.game.ticker.wait(5, () => this.use(saved))
    }

    get open()
    {
        return this.game.achievements.globalProgress.achievedCount >= NEED
    }

    label()
    {
        this.button.disabled = !this.open || this.busy
        this.button.style.opacity = this.open ? 1 : 0.5
        this.button.textContent = !this.open ? `Second car: ${NEED} achievements` : this.current === 'default' ? 'Drive the old school car' : 'Drive the first car'
    }

    async use(name)
    {
        if(this.busy || !this.open || name === this.current || !this.game.world.visualVehicle) return
        this.busy = true
        try
        {
            const compressed = import.meta.env.VITE_COMPRESSED ? '-compressed' : ''
            const loaded = await this.game.resourcesLoader.load([ [ 'vehicle', `vehicle/${name}${compressed}.glb?car=${name}`, 'gltf' ] ])
            this.game.world.visualVehicle.destroy()
            this.game.resources.vehicle = loaded.vehicle
            this.game.world.visualVehicle = new VisualVehicle(loaded.vehicle.scene)
            this.current = name
            try { localStorage.setItem('clif-car', name) } catch {}
        }
        finally
        {
            this.busy = false
            this.label()
        }
    }
}
