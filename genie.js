// DIR HELPER — Windows 11-style lightweight window restore/minimise motion.
// Shared by sidebar, popups, map and full analytics dashboard.
// Transform origin may be the centre of the actual clicked button.
function dhGenie(element, reverse = false, origin = '50% 50%') {
  const frames = [
    { offset: 0, opacity: 0, transform: 'translate3d(0,22px,0) scale(.86)',
      borderRadius: '18px' },
    { offset: .62, opacity: 1, transform: 'translate3d(0,-3px,0) scale(1.008)',
      borderRadius: '10px' },
    { offset: 1, opacity: 1, transform: 'translate3d(0,0,0) scale(1)',
      borderRadius: '0px' }
  ];
  element.style.transformOrigin = origin;
  const reduced = typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  return element.animate(frames, {
    duration: reduced ? 1 : reverse ? 270 : 420,
    direction: reverse ? 'reverse' : 'normal',
    easing: 'cubic-bezier(.18,.84,.24,1)',
    fill: 'both'
  });
}
