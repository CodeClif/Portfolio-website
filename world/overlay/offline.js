// Ask the service worker to save whatever this visit has loaded.
if('serviceWorker' in navigator)
{
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((registration) =>
    {
        const save = () => registration.active?.postMessage({ keep: [ location.origin + location.pathname, ...performance.getEntriesByType('resource').map((entry) => entry.name) ] })
        for(const seconds of [ 15, 45, 120 ]) setTimeout(save, seconds * 1000)
    }).catch(() => {})
}
