/** The ridge behind the greeting stays inside the mascot's column, even with a long name. */
export function Range({ night }: { night: boolean }) {
  return (
    <svg data-range="" viewBox="0 0 440 220" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[46%] text-secondary [mask-image:linear-gradient(to_right,transparent,#000_45%)] sm:block">
      <circle cx="302" cy="110" r="108" fill="var(--fill-primary)" opacity=".15" />
      <circle cx="302" cy="110" r="87" fill="var(--fill-primary)" opacity=".45" />
      <circle cx="302" cy="110" r="77" fill="var(--fill-secondary)" />
      <path d="M0 131Q64 113 129 128L199 76L264 133L313 103L368 125L428 64L440 73V220H0Z" fill="var(--fill-primary)" />
      <path d="m164 102 35-26 33 29-26-12-8 6-7-7zm236-10 28-28 12 9v13l-15-7z" fill="var(--color-base-100)" opacity=".68" />
      <path d="M0 126Q120 77 211 154T440 112V220H0Z" fill="currentColor" opacity=".38" />
      <path d="M0 182Q92 144 220 177T440 146V220H0Z" fill="var(--color-base-100)" opacity=".55" />
      <path d="M0 222Q152 145 318 189Q375 206 440 168V220Z" fill="currentColor" opacity=".33" />
      <path d="M56 220Q115 177 244 194Q351 210 370 220" fill="var(--fill-secondary)" />
      {[[108, 166, .66], [136, 180, 1], [164, 171, .55], [401, 180, .9], [425, 178, 1.4]].map(([x, y, scale]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`} fill="currentColor" opacity=".7">
          <path d="M-2 3V-12H-18L-8-28H-14L-5-43H-10L0-66L10-43H5L14-28H8L18-12H2V3Z"/>
        </g>
      ))}
      {night ? <path fill="currentColor" d="m163 41 3 9 8 3-8 3-3 9-3-9-8-3 8-3zm38-20 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" /> :
        <path d="M104 69q7-2 12 6 3-9 11-10m7-17q8 0 12 7 4-9 14-9m13-13q6 0 9 5 3-7 9-7" stroke="currentColor" strokeLinecap="round" strokeWidth="2.4" fill="none" />}
    </svg>
  );
}
