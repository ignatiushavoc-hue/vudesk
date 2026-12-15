import Navbar from './components/Navbar'
import Hero from './components/Hero'
import CategoryGrid from './components/CategoryGrid'
import Inspiration from './components/Inspiration'
import HowItWorks from './components/HowItWorks'
import CtaBanner from './components/CtaBanner'

export default function App() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <CategoryGrid />
        <Inspiration />
        <HowItWorks />
        <CtaBanner />
      </main>
    </>
  )
}
