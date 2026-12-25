import { useId } from 'react';

/** The "$" from Sean's logo file, traced as four clean shapes. Drawn on a 475 by 703 box. */
export const MARK = {
  w: 475.5,
  h: 703,
  d: 'M214 0H313V86.5L215.500 207.800H176C157 207.800 136 222 136 242C136 262 146 267 164 281L309 410.300H172C86 410.300 16 341 16 258C16 170 111 93 201 93H214Z M331 93H463L389.500 208H244Z M208 282H324C421 282 475.500 355 475.500 435C475.500 528 401 601 307 601H292V703H191V604.300L295.500 480.200H320C339 480.200 362.300 465 362.300 439C362.300 428 356 420 345 409Z M71 480H271L167 601H0Z',
};
/** TRAT, in the wide heavy letters of the picture, as one shape, so no second font has to load. */
const WORD = { w: 2876, h: 700, d: 'M219 700V157H4V0H631V157H417V700ZM733 700V0H1046Q1199 0 1282 69Q1364 139 1364 259Q1364 338 1326 396Q1288 453 1219 484Q1149 514 1053 514H843L931 431V700ZM1166 700 992 445H1203L1378 700ZM931 452 843 361H1041Q1103 361 1134 334Q1164 307 1164 259Q1164 210 1134 183Q1103 156 1041 156H843L931 65ZM1417 700 1726 0H1921L2231 700H2025L1783 97H1861L1619 700ZM1586 564 1637 418H1979L2030 564ZM2464 700V157H2249V0H2876V157H2662V700Z' };

/** The purple "$" followed by TRAT in white. size is the height of the "$"; the letters are a little over half as tall. */
export function Logo({ size = 64 }: { size?: number }) {
  const id = useId();
  const k = (size * 0.517) / WORD.h;
  return (
    <span className="inline-flex items-center leading-none" style={{ gap: size * 0.07 }} role="img" aria-label="$TRAT">
      <svg aria-hidden width={(size * MARK.w) / MARK.h} height={size} viewBox={`0 0 ${MARK.w} ${MARK.h}`} className="flex-none">
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8238fa" /><stop offset="1" stopColor="#7a2ef2" /></linearGradient></defs>
        <path d={MARK.d} fill={`url(#${id})`} />
      </svg>
      <svg aria-hidden width={WORD.w * k} height={WORD.h * k} viewBox={`0 0 ${WORD.w} ${WORD.h}`} className="flex-none" style={{ marginTop: size * 0.03 }}><path d={WORD.d} fill="#fff" /></svg>
    </span>
  );
}
