import { memo } from 'react';
import './room.css';
import { type Speaking, Watson } from './watson';

/** What Dr. Watson is doing: waits for a question, looks for the answer or tells it. */
export type Mood = 'idle' | 'thinking' | 'speaking';

const BOOKS = [
  { x: 36, width: 20, height: 84, color: '#8a3b32' },
  { x: 59, width: 26, height: 96, color: '#c08b3e' },
  { x: 88, width: 16, height: 78, color: '#4e7a6c' },
  { x: 107, width: 22, height: 92, color: '#5b6e8c' },
  { x: 132, width: 28, height: 86, color: '#6e4a3a' },
  { x: 163, width: 18, height: 98, color: '#a9552f' },
  { x: 184, width: 24, height: 80, color: '#3f6b78' },
  { x: 211, width: 20, height: 94, color: '#b79a5b' },
  { x: 234, width: 26, height: 88, color: '#7a3e4e' },
];
const SHELF = 170;

/** The sitting room in Baker Street. The right half of the wall is left empty for the conversation. */
export function Room({ mood, mouth, lean }: { mood: Mood } & Speaking) {
  return (
    <svg
      viewBox="0 0 1280 800"
      role="img"
      aria-label="Dr. Watson sits in a red armchair by lamplight"
      className="block w-full"
      data-mood={mood}
    >
      <Background />
      <g transform="translate(98 312) scale(0.96)">
        <Watson mouth={mouth} lean={lean} />
      </g>
      <path
        d="M56 800V690C56 636 168 636 168 690V800ZM412 800V690C412 636 524 636 524 690V800Z"
        fill="#6e2723"
      />
    </svg>
  );
}

/** Drawn once: only Watson changes while he speaks. */
const Background = memo(function Background() {
  return (
    <>
      <rect width="1280" height="800" fill="#1c4238" />
      <circle cx="610" cy="590" r="470" fill="#255446" />
      <circle className="room-lamplight" cx="610" cy="590" r="290" fill="#316653" />
      <rect y="640" width="1280" height="160" fill="#122b25" />

      {BOOKS.map(({ x, width, height, color }) => (
        <rect key={x} x={x} y={SHELF - height} width={width} height={height} fill={color} />
      ))}
      <rect x="20" y={SHELF} width="260" height="12" fill="#6b4527" />

      <g transform="translate(435 -86)">
        <rect width="220" height="330" fill="#6b4527" />
        <rect x="14" width="192" height="316" fill="#16263f" />
        <circle cx="150" cy="90" r="26" fill="#f3e3b5" />
        <path
          d="M14 316V252H42V226H58V252L90 230L122 252V210H140V260L174 236L206 260V316Z"
          fill="#0c1729"
        />
        <path d="M110 0V316M14 160H206" stroke="#6b4527" strokeWidth="9" />
      </g>

      <path d="M92 800V420C92 270 160 222 290 222C420 222 488 270 488 420V800Z" fill="#7f2f2a" />
      <path d="M124 800V430C124 300 180 254 290 254C400 254 456 300 456 430V800Z" fill="#96403a" />
      <g fill="#6a2421">
        <circle cx="190" cy="350" r="6" />
        <circle cx="390" cy="350" r="6" />
        <circle cx="170" cy="440" r="6" />
        <circle cx="410" cy="440" r="6" />
      </g>

      <path d="M556 700H664V714H618V800H602V714H556Z" fill="#6b4527" />
      <path d="M600 700H620L616 640H604Z" fill="#b98a3a" />
      <path d="M560 640H660L636 566H584Z" fill="#f6cc6b" />
    </>
  );
});
