import { useId } from 'react'

/** Decorative print-inspired artwork for the public discovery pages. */
export default function DiscoveryArtwork({ creators }: { creators: boolean }) {
  const id = useId().replace(/:/g, '')
  return <div className="discovery-art" aria-hidden="true">
    <svg viewBox="0 0 420 250" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id={`${id}-grid`} width="18" height="18" patternUnits="userSpaceOnUse">
          <path d="M18 0H0V18" stroke="currentColor" strokeOpacity=".16" strokeWidth="1"/>
        </pattern>
        <pattern id={`${id}-lines`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0V5" stroke="#601038" strokeOpacity=".38" strokeWidth="1.5"/>
        </pattern>
        <clipPath id={`${id}-clip`}><rect x="16" y="33" width="174" height="91" rx="2"/></clipPath>
      </defs>
      <rect x="14" y="12" width="394" height="226" fill={`url(#${id}-grid)`}/>
      <path d="M23 24h12m-6-6v12M389 221h12m-6-6v12" stroke="currentColor" strokeOpacity=".55"/>
      <g transform="translate(91 56) rotate(-12 105 74)">
        <rect x="5" y="7" width="210" height="148" rx="5" fill="#100A10" fillOpacity=".32"/>
        <rect width="210" height="148" rx="5" fill="#FFF2F8" stroke="#2B1021" strokeWidth="1.5"/>
        <path d="M14 17h74m-74 5h42M14 130h182" stroke="#6D3752" strokeWidth="1.4"/>
        <circle cx="187" cy="18" r="6" stroke="#6D3752" strokeWidth="1.5"/>
        <path d="M23 110l29-54 29 54H23Z" fill="#F8ACD2" stroke="#6D3752" strokeWidth="1.5"/>
      </g>
      <g transform="translate(156 48) rotate(9 103 74)">
        <rect x="5" y="7" width="206" height="148" rx="5" fill="#100A10" fillOpacity=".4"/>
        <rect width="206" height="148" rx="5" fill="#FF2D91" stroke="#2B1021" strokeWidth="1.5"/>
        <path d="M16 17h56m-56 5h30M154 18h36M16 135h174" stroke="#601038" strokeWidth="1.5"/>
        <g clipPath={`url(#${id}-clip)`}>
          {creators ? <>
            <circle cx="103" cy="79" r="36" fill="#FF9BCA" stroke="#601038" strokeWidth="2"/>
            <circle cx="103" cy="79" r="25" stroke="#601038" strokeWidth="2"/>
            <circle cx="103" cy="79" r="13" fill={`url(#${id}-lines)`} stroke="#601038" strokeWidth="2"/>
            <path d="M103 36v86M60 79h86" stroke="#601038" strokeWidth="1"/>
          </> : <>
            <path d="M103 35 113 66 145 51 126 77 159 85 124 91 139 120 110 102 100 126 92 100 61 116 79 89 47 79 81 73 66 46 94 64Z" fill="#FFE5F2" stroke="#601038" strokeWidth="2" strokeLinejoin="round"/>
            <circle cx="103" cy="80" r="13" fill={`url(#${id}-lines)`} stroke="#601038" strokeWidth="1.5"/>
          </>}
          <path d="M16 39h20m-20 5h13m141 70h20m-13 5h13" stroke="#601038" strokeWidth="1.3"/>
        </g>
      </g>
      <g transform="translate(337 39) rotate(12)">
        <path d="M0-12 3-3 12 0 3 3 0 12-3 3-12 0-3-3Z" fill="#FF2D91" stroke="#601038" strokeWidth="1.2"/>
      </g>
    </svg>
  </div>
}
