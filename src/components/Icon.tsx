// Íconos de Lucide (https://lucide.dev), licencia ISC, © Lucide Icons and Contributors.
// "paw" es "Pets" de Google (https://fonts.google.com/icons), licencia Apache 2.0.
// "dog" está trazado a partir de una imagen que eligió el desarrollador (origen y licencia sin confirmar).
// Para sumar uno: copiar el contenido de su SVG en PATHS.
const PATHS = {
  calendar: <><path d="M8 2v3" /><path d="M16 2v3" /><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18" /><path d="M8 13h.01" /><path d="M12 13h.01" /><path d="M16 13h.01" /><path d="M8 17h.01" /><path d="M12 17h.01" /><path d="M16 17h.01" /></>,
  dog: <path fill="currentColor" stroke="none" d="M18.69 1.5L18.97 1.56L19.22 1.81L19.39 2.14L19.44 2.69L19.28 3.47L19.92 4L21.31 5.44L21.86 5.67L22.58 5.72L22.81 5.83L23 6.08L22.94 6.81L22.61 7.53L21.92 8.11L21.14 8.28L20.58 8.22L19.92 8L19.47 7.72L19.19 7.72L18.42 8.33L18.19 8.39L16.53 7.5L15.92 7.06L15.06 6.25L17.22 3.53L17.67 2.86L18.11 1.86ZM1.42 5.11L1.75 5.17L2 5.47L2.28 6.42L2.5 7.64L2.67 8.14L3.03 8.56L11.03 8.61L12.42 8.22L14.42 7L15.25 7.78L16.19 8.44L17.78 9.19L17.89 10.19L17.89 12.03L17.11 15.53L16.89 17.19L16.89 19.97L16.94 20.19L17.25 20.5L17.81 20.67L18.06 21.03L18.06 21.36L17.75 21.72L16.86 21.83L16.36 21.78L15.97 21.61L15.72 21.36L15.56 21.03L15.36 16.22L15.22 16.53L14.72 18.81L14.61 19.92L14.72 20.14L15.33 20.64L15.44 20.86L15.44 21.14L15.19 21.5L14.86 21.67L13.97 21.67L13.31 21.39L13 20.86L13 20.08L13.11 19.69L13.22 17.97L13.5 16.08L13.5 15.69L13.28 15.08L10.03 14.11L8.14 13.28L7.03 13.44L6.78 13.64L6.5 15.69L5.5 18.19L5.56 19.08L6.44 20.92L6.5 21.42L6.33 21.86L5.92 22L4.92 21.61L4.5 21.25L4.33 20.97L3.89 19.75L3.67 18.75L3.67 17.14L3.58 17.11L3.44 17.25L3.28 17.75L3.11 19.86L3.17 20.31L3.67 21.69L3.72 22.08L3.42 22.39L2.81 22.5L2.19 22.28L1.89 21.97L1.5 21.25L1.11 19.64L1.11 18.75L1.22 18.03L1.94 16.19L1.94 15.53L1.56 14.42L1.22 12.69L1.22 11.69L1.33 11.08L1.67 10.25L2.06 9.69L1.67 9.14L1.44 8.58L1 6.47L1 5.42L1.14 5.17Z" />,
  paw: <g fill="currentColor" stroke="none"><circle cx="4.5" cy="9.5" r="2.5" /><circle cx="9" cy="5.5" r="2.5" /><circle cx="15" cy="5.5" r="2.5" /><circle cx="19.5" cy="9.5" r="2.5" /><path d="M17.34 14.86c-.87-1.02-1.6-1.89-2.48-2.91-.46-.54-1.05-1.08-1.75-1.32-.11-.04-.22-.07-.33-.09-.25-.04-.52-.04-.78-.04s-.53 0-.79.05c-.11.02-.22.05-.33.09-.7.24-1.28.78-1.75 1.32-.87 1.02-1.6 1.89-2.48 2.91-1.31 1.31-2.92 2.76-2.62 4.79.29 1.02 1.02 2.03 2.33 2.32.73.15 3.06-.44 5.54-.44h.18c2.48 0 4.81.58 5.54.44 1.31-.29 2.04-1.31 2.33-2.32.31-2.04-1.3-3.49-2.61-4.8z" /></g>,
  wallet: <><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></>,
  menu: <><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></>,
  close: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  bell: <><path d="M10.268 21a2 2 0 0 0 3.464 0" /><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" /></>,
  edit: <><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" /></>,
  camera: <><path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z" /><circle cx="12" cy="13" r="3" /></>,
  image: <><rect width="18" height="18" x="3" y="3" rx="2" ry="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  down: <><path d="m6 9 6 6 6-6" /></>,
  left: <><path d="m15 18-6-6 6-6" /></>,
  right: <><path d="m9 18 6-6-6-6" /></>,
  check: <><path d="M20 6 9 17l-5-5" /></>,
  done: <><circle cx="12" cy="12" r="10" /><path d="m16 9-5.5 5.5L8 12" /></>,
  up: <><path d="M16 7h6v6" /><path d="m22 7-8.5 8.5-5-5L2 17" /></>,
  fall: <><path d="M16 17h6v-6" /><path d="m22 17-8.5-8.5-5 5L2 7" /></>,
  download: <><path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /></>,
  copy: <><rect width="14" height="14" x="8" y="8" rx="2" ry="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>,
  refresh: <><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></>,
  alert: <><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2" ry="2" /><path d="M12 18h.01" /></>,
};
export type IconName = keyof typeof PATHS;

/** Ícono decorativo: toma el color del texto. El tamaño se cambia con className (por defecto, 20 px). */
export default function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>{PATHS[name]}</svg>
  );
}
