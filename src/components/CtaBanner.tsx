import { ArrowRight } from 'lucide-react'
import Button from './Button'

export default function CtaBanner() {
  return (
    <section className="section cta">
      <div className="cta__box">
        <svg
          className="cta__art"
          viewBox="0 0 560 430"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          aria-hidden="true"
        >
          <path d="M120 430 V215 Q120 175 160 152 L470 -20" />
          <path d="M190 430 V230 Q190 198 218 182 L560 -10" />
          <path d="M215 200 L410 88 Q430 76 450 82 L560 148" />
          <path d="M240 232 L355 166 L560 288 V430" />
          <path d="M278 262 L330 232 Q352 220 372 232 L560 340" />
          <path d="M300 430 Q300 330 400 300 Q500 270 560 330" />
          <path d="M20 330 L210 430" />
        </svg>

        <div className="cta__content">
          <h2 className="heading">
            So, What Are We <span className="accent">Making?</span>
          </h2>
          <p className="section__lead">
            Find your next creative partner, put your skills out there or discover something new.
            <br />
            There&rsquo;s room for you here.
          </p>
          <div className="cta__actions">
            <Button icon={<ArrowRight size={15} strokeWidth={2.2} />}>Find Creators</Button>
            <Button variant="ghost">Explore Jobs</Button>
          </div>
        </div>
      </div>
    </section>
  )
}
