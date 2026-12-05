// A real link at the bottom of the screen while a social point is open. Phones always follow a
// tapped link, and it is much easier to hit than the small diamond in the 3D view.
let pill = null

export const linkPill = {
    show(name, url)
    {
        if(!pill)
        {
            pill = document.createElement('a')
            pill.target = '_blank'
            pill.rel = 'noopener'
            pill.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(20px + env(safe-area-inset-bottom));z-index:8;padding:12px 24px;border-radius:99px;background:#fff;color:#1d1721;font:700 17px Nunito,system-ui,sans-serif;text-decoration:none;white-space:nowrap;box-shadow:0 6px 24px rgba(0,0,0,.35)'
        }
        pill.href = url
        pill.textContent = `Open ${name} ↗`
        document.body.append(pill)
    },
    hide(url)
    {
        if(pill?.getAttribute('href') === url) pill.remove()
    }
}
