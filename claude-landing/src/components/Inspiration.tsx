import { inspirationRows } from '../data'

export default function Inspiration() {
  return (
    <section className="section inspiration">
      <div className="inspiration__intro">
        <h2 className="heading">
          A Little <span className="accent">Inspiration</span> Never Hurts
        </h2>
        <p className="section__lead">
          Take a look at what creators are making.
          <br />
          You might find your next favourite style, a fresh idea or the person you&rsquo;ve been
          looking for.
        </p>
      </div>

      <div className="gallery" aria-label="Creator work">
        {inspirationRows.map((row, rowIndex) => (
          <div className={`gallery__row gallery__row--${rowIndex + 1}`} key={rowIndex}>
            {row.map((src) => (
              <img key={src} src={src} alt="" loading="lazy" />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
