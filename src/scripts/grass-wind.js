// Two things from the real world move the grass: how you hold your phone,
// and how windy it is in Accra right now.
const FORECAST = 'https://api.open-meteo.com/v1/forecast?latitude=5.6037&longitude=-0.187&current=wind_speed_10m';
const MAX_LEAN = 0.85;
const FULL_TILT_DEGREES = 25;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// km/h; null when the forecast can't be reached, so the usual breeze stays.
export async function readAccraWind() {
  try {
    const res = await fetch(FORECAST, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const speed = (await res.json())?.current?.wind_speed_10m;
    return Number.isFinite(speed) ? speed : null;
  } catch {
    return null;
  }
}

export const windStrength = (kmh) => clamp(0.8 + kmh / 8, 0.8, 3.2);

// Calls onTilt with -MAX_LEAN..MAX_LEAN as the phone tips left or right.
// iPhones only allow this after the visitor taps and says yes.
export function watchTilt(target, onTilt, onAnswer) {
  const Orientation = window.DeviceOrientationEvent;
  if (!Orientation || !matchMedia('(pointer: coarse)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let lean = 0;
  const listen = () => addEventListener('deviceorientation', (e) => {
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    const degrees = angle === 90 ? e.beta : angle === 270 || angle === -90 ? -e.beta : e.gamma;
    if (!Number.isFinite(degrees)) return;
    lean += (clamp(degrees / FULL_TILT_DEGREES, -1, 1) * MAX_LEAN - lean) * 0.15;
    onTilt(lean);
  });

  if (typeof Orientation.requestPermission !== 'function') return listen();
  target.addEventListener('click', () => {
    Orientation.requestPermission().then((answer) => {
      if (answer === 'granted') listen();
      onAnswer?.(answer === 'granted');
    }).catch(() => onAnswer?.(false));
  }, { once: true });
}
