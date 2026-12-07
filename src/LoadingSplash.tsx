export default function LoadingSplash() {
  return (
    <main className="loading-splash" aria-label="Loading VUDesk" role="status">
      <div className="loading-splash-mark" aria-hidden="true">
        <svg viewBox="0 0 625 341" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="vudesk-logo-outline" x="-12%" y="-18%" width="124%" height="136%" colorInterpolationFilters="sRGB">
              <feMorphology in="SourceAlpha" operator="dilate" radius="3.2" result="expanded" />
              <feComposite in="expanded" in2="SourceAlpha" operator="out" result="outline" />
              <feFlood floodColor="#FF6A00" result="orange" />
              <feComposite in="orange" in2="outline" operator="in" />
            </filter>
          </defs>
          <image href="/assets/image logo.png" x="0" y="0" width="625" height="341" preserveAspectRatio="xMidYMid meet" filter="url(#vudesk-logo-outline)" />
        </svg>
      </div>
      <span className="loading-splash-label">Loading</span>
    </main>
  )
}
