const lines = {
  sound:
    '<path d="M11 4 5.5 8.5H2v7h3.5L11 20Z" fill="currentColor"/><path d="M14.6 8a6 6 0 0 1 0 8M17.6 4.6a10 10 0 0 1 0 14.8"/>',
  mute: '<path d="M11 4 5.5 8.5H2v7h3.5L11 20Z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  gear: '<path d="m10 2 4 .03.62 2.37 1.87 1.08 2.35-.64 2 3.46-1.74 1.73v2.21l1.74 1.75-2 3.47-2.35-.64-1.87 1.09-.62 2.38h-4l-.62-2.38-1.89-1.09-2.36.64-2-3.47 1.75-1.75v-2.21L3.13 8.3l2-3.46 2.36.64L9.38 4.4Z" transform="translate(0 .9)"/><circle cx="12" cy="12" r="3.6"/>',
  cup: '<path d="M6 3h12v6c0 4-2.8 7.5-6 7.5S6 13 6 9ZM6 5H2v1.7C2 10 4 12 7 12m11-7h4v1.7c0 3.3-2 5.3-5 5.3M12 16.5V20m-5 1h10"/><path d="M12 6.5 13.65 9 12 11.5 10.35 9Z" fill="currentColor"/>',
  journal:
    '<path d="M12 6Q6 3 2 5v14q5-1.8 10 .8Q17 17.2 22 19V5q-4-2-10 1Zm0 0v13.8M5.4 9l3.4.65m-3.4 2.9 3.4.65"/><path d="m16.8 8 .8 2.7 1.6.9-1.6.8-.8 2.7-.85-2.7-1.55-.8 1.55-.9Z" fill="currentColor" stroke-width=".7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9a2.86 2.86 0 1 1 4 2.62c-.94.47-1.2 1.06-1.2 2.22"/><circle cx="12" cy="16.8" r=".49" fill="currentColor"/>',
  pause:
    '<rect x="6" y="4.5" width="3.8" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="14.2" y="4.5" width="3.8" height="15" rx="1" fill="currentColor" stroke="none"/>',
  play: '<path d="M5.8 3.9a1.3 1.3 0 0 1 2-1.1L21 10.9a1.32 1.32 0 0 1 0 2.2L7.8 21.2a1.3 1.3 0 0 1-2-1.1Z" fill="currentColor" stroke="none"/>',
  check: '<path d="m4 12 5 5L20 6" stroke-width="2.7"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  back: '<path d="m14.8 4.5-7.5 7.5 7.5 7.5" stroke-width="2.4"/>',
  next: '<path d="m9.2 4.5 7.5 7.5-7.5 7.5" stroke-width="2.4"/>',
  heart:
    '<path d="M12 21S2 15.13 2 8.8C2 3 9 1.8 12 6.5 15 1.8 22 3 22 8.8 22 15.1 12 21 12 21Z" fill="currentColor" stroke-width="1.15"/><path d="M5.4 8.8c0-1.2.85-2.1 2-2.1" stroke="white" stroke-width="1.3" opacity=".65"/>',
  dash: '<path d="M2.1 5.4Q9 7.1 13.1 12 9 16.9 2.1 18.6l5-6.6Zm8-3.2Q18 5.4 23 12 18 18.6 10.1 21.8L17 12Z" fill="currentColor" stroke="none"/>',
  skin: '<path d="M15.3 2.4c2.1 4.2 5.2 6.7 5.2 10.6A8.6 8.6 0 0 1 4 16.1C2.2 10.6 9.1 9.6 15.3 2.4Z"/><path d="M4.1 16Q6 18 10.8 12.2c2.8-3.4 6-4.3 8.8-3M8.9 20.9c4.3-1.5 4-7.8 11.5-7.9"/><path d="m6 1 1 2.8L9.4 5 7 6 6 8.7 5 6 2.55 5 5 3.8Z" stroke-width=".65" fill="currentColor"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  knot: '<path d="M3 16C9 23 21 18 21 10 21 .6 6 .3 6 10c0 6 9 8.4 10 2.8.5-3.7-6-4.6-6 1.6q0 5 10 7M2 12l1.8 5 5-.8"/>',
  shield:
    '<path d="m12 2 8.5 3-.4 6c-.3 5-3.6 8.8-8.1 11C7.5 19.8 4.2 16 3.9 11l-.4-6Z"/><path d="m12 7 3 4.4-3 4.4-3-4.4Z"/>',
  bite: '<path d="M20 7a10 10 0 0 0-18 5 10 10 0 0 0 18 5l-9-5Z"/><path d="M17 8.7 19 11l1-4m-3 8.3 2-2.3 1 4M7 8h1"/>',
  wave: '<path d="M2 9q2.5-3 5 0t5 0t5 0t5 0M2 14q2.5-3 5 0t5 0t5 0t5 0M2 19q2.5-3 5 0t5 0t5 0t5 0"/>',
  fin: '<path d="M2 19c9-1 8-12 17-16-3 5-3 10 3 16q-6-4-10 0t-10 0Z"/>',
  sonar: '<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="9"/><path d="m12 12 9-9"/>',
  star: '<path d="m12 1 2.9 7.8L22 12l-7.1 2.9L12 23l-3-8.1L2 12l7-3.2Z" fill="currentColor" stroke="none"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H5a2 2 0 0 0-2 2v10h2"/>',
  hand: '<path d="M7.5 14V5a1.65 1.65 0 1 1 3.3 0v7-2a1.55 1.55 0 0 1 3.1 0v2a1.6 1.6 0 0 1 3.2-.2v1.5c0-2.2 3.3-2.2 3.3 0v2.5c0 4-2.1 6-6.3 6h-1.7c-2.1 0-3.8-.9-5.3-2.6l-4.4-5.1C1.2 12 4 10.1 5.6 12Z"/>',
}
export const icon = (name) =>
  `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${lines[name]}</svg>`
