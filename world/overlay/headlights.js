// A pool of warm light on the ground ahead of the car, only at night.
// It is a flat see-through shape rather than a real lamp, so it costs a phone very little.
import * as THREE from 'three/webgpu'
import { abs, color, float, mix, smoothstep, uniform, uv } from 'three/tsl'
import { Game } from './Game.js'

const LENGTH = 8
const WIDTH = 5.5

export class Headlights
{
    constructor()
    {
        this.game = Game.getInstance()
        this.strength = uniform(0)
        this.forward = new THREE.Vector3()

        const along = uv().x
        const across = abs(uv().y.sub(0.5)).mul(2)
        const spread = mix(float(0.28), float(1), along)
        const beam = smoothstep(spread.mul(0.35), spread, across).oneMinus()
            .mul(smoothstep(0, 0.12, along))
            .mul(smoothstep(0.35, 1, along).oneMinus())

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
        material.fog = false
        material.colorNode = color('#ffd08a')
        material.opacityNode = beam.mul(this.strength)

        const geometry = new THREE.PlaneGeometry(LENGTH, WIDTH)
        geometry.rotateX(- Math.PI / 2)
        geometry.translate(LENGTH / 2, 0, 0)

        this.mesh = new THREE.Mesh(geometry, material)
        this.mesh.visible = false
        this.game.scene.add(this.mesh)

        this.game.ticker.events.on('tick', () => this.update(), 9)
    }

    update()
    {
        const chassis = this.game.world.visualVehicle?.parts.chassis
        if(!chassis) return

        const night = this.game.dayCycles.intervalEvents.get('night')?.inInterval
        this.strength.value += ((night ? 0.75 : 0) - this.strength.value) * 0.05

        this.forward.set(1, 0, 0).applyQuaternion(chassis.quaternion)
        // not while flipped, jumping or in the water
        this.mesh.visible = this.strength.value > 0.01 && Math.abs(this.forward.y) < 0.4 && chassis.position.y > 0 && chassis.position.y < 2.5
        const yaw = Math.atan2(- this.forward.z, this.forward.x)
        this.mesh.rotation.y = yaw
        this.mesh.position.set(chassis.position.x + Math.cos(yaw) * 1.4, 0.2, chassis.position.z - Math.sin(yaw) * 1.4)
    }
}
