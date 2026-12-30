import type { CSSProperties } from 'react';

const COAT = '#50647f';
const LAPEL = '#3c4d65';
const HAIR = '#7a4526';
const SKIN = '#edbe98';
const SHADE = '#d79f78';
const LID = '#7c4a2c';

export interface Speaking {
  /** How wide the mouth is open, from 0 to 1. */
  mouth: number;
  /** Which way the head is inclined; changes with every phrase. */
  lean: -1 | 0 | 1;
}

const move = (y: number): CSSProperties => ({ transform: `translateY(${y}px)` });

/**
 * Dr. Watson from the chest up, for a 400 x 520 area of the room.
 * `room.css` moves him according to the mood of the room; speech moves him from here.
 */
export function Watson({ mouth, lean }: Speaking) {
  const isWide = mouth > 0.7;
  return (
    <>
      <g className="watson-breath">
        <path
          d="M58 520C52 424 78 366 134 344L172 328H228L266 344C322 366 348 424 342 520Z"
          fill={COAT}
        />
        <path d="M160 330L200 520L240 330Z" fill="#f4efe6" />
        <path d="M150 388L200 470L250 388L258 520H142Z" fill="#8c6a3a" />
        <path
          d="M160 328L136 344L116 398L142 404L130 420L176 520H194C182 430 170 376 160 328ZM240 328L264 344L284 398L258 404L270 420L224 520H206C218 430 230 376 240 328Z"
          fill={LAPEL}
        />
      </g>

      <path d="M174 280H228L231 336L200 354L169 336Z" fill={SHADE} />
      <path d="M170 312L200 348L184 368L156 336ZM230 312L200 348L216 368L244 336Z" fill="#ffffff" />
      <path d="M188 352H212L220 392L200 418L180 392Z" fill="#2e6b5a" />

      <g className="watson-head" style={lean ? { rotate: `${lean * 1.5}deg` } : undefined}>
        <g className="watson-nod" style={move(isWide ? -3 : 0)}>
          <ellipse cx="127" cy="206" rx="14" ry="21" fill={SHADE} />
          <ellipse cx="273" cy="206" rx="14" ry="21" fill={SKIN} />
          <path
            d="M130 160C124 104 154 74 200 74C246 74 276 104 270 160C274 214 264 264 236 291C216 309 184 309 164 291C136 264 126 214 130 160Z"
            fill={SKIN}
          />
          <path
            d="M130 160C126 214 136 264 164 291C172 298 182 303 192 304C158 268 146 214 150 150Z"
            fill={SHADE}
          />
          <Hair />
          <Eyes />
          <g className="watson-brows">
            <path
              d="M154 184C162 173 178 172 190 179M246 184C238 173 222 172 210 179"
              fill="none"
              stroke={HAIR}
              strokeWidth="7"
              strokeLinecap="round"
              style={move(isWide ? -4 : 0)}
            />
          </g>
          <path
            d="M203 204C205 218 215 228 211 236C207 242 194 242 189 236"
            fill="none"
            stroke="#b87d55"
            strokeWidth="4"
            strokeLinecap="round"
          />

          {/* The mouth opens downwards from under the moustache. */}
          <g
            className="watson-mouth"
            style={{ transform: `translateY(262px) scaleY(${mouth}) translateY(-262px)` }}
          >
            <path d="M181 262C181 292 219 292 219 262Z" fill="#4d1917" />
            <path d="M189 279C194 272 206 272 211 279C205 286 195 286 189 279Z" fill="#c4604f" />
          </g>
          <path
            d="M188 272C194 277 206 277 212 272"
            fill="none"
            stroke="#9a5038"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity={mouth > 0.1 ? 0 : 1}
          />
          <g className="watson-mouth" style={move(-3 * mouth)}>
            <path
              d="M200 247C190 236 170 238 158 250C149 259 137 258 130 248C129 270 150 282 174 274C186 270 195 263 200 258C205 263 214 270 226 274C250 282 271 270 270 248C263 258 251 259 242 250C230 238 210 236 200 247Z"
              fill={HAIR}
            />
            <path
              d="M208 252C218 262 234 268 250 266"
              fill="none"
              stroke="#d08a4e"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        </g>
      </g>
    </>
  );
}

function Hair() {
  return (
    <>
      <path
        d="M130 158C126 192 130 224 146 246C150 220 147 192 149 158ZM270 158C274 192 270 224 254 246C250 220 253 192 251 158Z"
        fill={HAIR}
      />
      <path
        d="M124 190C108 112 144 58 206 58C262 58 292 112 276 190C270 176 266 150 254 130C226 136 188 126 170 106C162 128 140 146 136 162C133 172 130 180 124 190Z"
        fill={HAIR}
      />
      <path
        d="M186 104C206 84 240 86 260 120M200 78C222 74 246 82 260 98"
        fill="none"
        stroke="#c98146"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.7"
      />
    </>
  );
}

function Eyes() {
  return (
    <>
      <g className="watson-eyes-open">
        <ellipse cx="173" cy="202" rx="12.5" ry="9.5" fill="#ffffff" />
        <ellipse cx="227" cy="202" rx="12.5" ry="9.5" fill="#ffffff" />
        <g className="watson-gaze" fill="#26343a">
          <circle cx="175" cy="202" r="6.5" />
          <circle cx="229" cy="202" r="6.5" />
        </g>
        <path
          d="M158 200C163 189 183 188 188 200M212 200C217 188 237 189 242 200"
          fill="none"
          stroke={LID}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </g>
      <path
        className="watson-eyes-shut"
        d="M160 203C166 209 180 209 186 203M214 203C220 209 234 209 240 203"
        fill="none"
        stroke={LID}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  );
}
