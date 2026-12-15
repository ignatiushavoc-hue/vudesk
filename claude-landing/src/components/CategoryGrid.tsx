import { ArrowUpRight } from 'lucide-react'
import { categories } from '../data'

export default function CategoryGrid() {
  return (
    <section className="section categories">
      <h2 className="heading">
        Find Your Kind Of <span className="accent">Creative</span>
      </h2>
      <p className="section__lead">Start with the kind of work you&rsquo;re looking for.</p>

      <div className="categories__grid">
        {categories.map((label) => (
          <a className="category-card" href="#" key={label}>
            <span>{label}</span>
            <ArrowUpRight size={24} strokeWidth={1.8} aria-hidden="true" />
          </a>
        ))}
      </div>
    </section>
  )
}
