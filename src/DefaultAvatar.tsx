const palettes = [
  ['#50243d', '#b64e80', '#ff9bc5'],
  ['#352646', '#79508c', '#d2a2e4'],
  ['#512b36', '#b65c6b', '#ffb0a9'],
  ['#39283e', '#895577', '#e9a4c5'],
  ['#482d43', '#a34a75', '#ff91b8'],
  ['#302944', '#66558e', '#c6a9f1'],
]

export default function DefaultAvatar({ seed }: { seed: string }) {
  let hash = 2166136261
  for (const character of seed) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0
  const [base, mid, light] = palettes[hash % palettes.length]
  const variant = Math.floor(hash / palettes.length) % 3
  return <span className="default-avatar-art" aria-hidden="true">
    <svg viewBox="0 0 64 64" preserveAspectRatio="xMidYMid slice" focusable="false">
      <rect width="64" height="64" fill={base}/>
      {variant === 0 ? <>
        <path d="M-12 46 46-12h26L12 70H-12Z" fill={mid}/>
        <path d="M12 70 72 0v18L28 70Z" fill={light} opacity=".65"/>
      </> : variant === 1 ? <>
        <circle cx="51" cy="14" r="34" fill={mid}/>
        <circle cx="51" cy="14" r="20" fill="none" stroke={light} strokeWidth="7" opacity=".65"/>
      </> : <>
        <path d="M-8 12 30-8l42 44-36 36Z" fill={mid}/>
        <path d="m-8 40 36-18 36 42H42L22 40 0 54Z" fill={light} opacity=".6"/>
      </>}
    </svg>
  </span>
}
