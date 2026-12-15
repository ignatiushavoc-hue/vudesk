export default function LoadingSplash() {
  return (
    <main className="loading-splash" aria-label="Loading VUDesk" role="status">
      <div className="loading-splash-mark" aria-hidden="true">
        <svg viewBox="0 0 625 341" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="vudesk-logo-outline" filterUnits="userSpaceOnUse" x="-16" y="-16" width="657" height="373" colorInterpolationFilters="sRGB">
              <feMorphology in="SourceAlpha" operator="dilate" radius="3" result="expandedAlpha" />
              <feComposite in="expandedAlpha" in2="SourceAlpha" operator="out" result="outlineShape" />
              <feFlood floodColor="#FF6A00" floodOpacity="1" result="outlineColour" />
              <feComposite in="outlineColour" in2="outlineShape" operator="in" result="orangeOutline" />
            </filter>
          </defs>
          <image href="/assets/image logo.png" x="0" y="0" width="625" height="341" preserveAspectRatio="none" filter="url(#vudesk-logo-outline)" />
        </svg>
      </div>
    </main>
  )
}
