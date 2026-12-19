const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
const S = ({ children, s = 20 }: { children: React.ReactNode; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}>{children}</svg>
export const I = {
  map: <S><path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z" /><path d="M9 4v13.5M15 6.5V20" /></S>,
  collection: <S><rect x="3.5" y="4.5" width="7" height="7" /><rect x="13.5" y="4.5" width="7" height="7" /><rect x="3.5" y="13.5" width="7" height="7" /><rect x="13.5" y="13.5" width="7" height="7" /></S>,
  camera: <S><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.4" /></S>,
  sound: <S><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></S>,
  mute: <S><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></S>,
  settings: <S><circle cx="12" cy="12" r="3" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /></S>,
  close: <S><path d="M6 6l12 12M18 6 6 18" /></S>,
  search: <S><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></S>,
  star: <S><path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.2 7.2 18.9l1-5.4-4-3.8 5.4-.7z" /></S>,
  pin: <S><path d="M12 21s6-5.6 6-10.5a6 6 0 0 0-12 0C6 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.2" /></S>,
  walk: <S><circle cx="13" cy="4.5" r="1.8" /><path d="m11 8.5-2.5 4 3 2v5M11 8.5l3.5 2 2 3M8.5 12.5l-2 4" /></S>,
  car: <S><path d="M4 15.5v-3l2-4.5h12l2 4.5v3zM4 15.5v2h3v-2M17 15.5v2h3v-2" /><circle cx="7.5" cy="13" r=".6" /><circle cx="16.5" cy="13" r=".6" /></S>,
  eye: <S><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></S>,
}
