import { useEffect, useState } from 'react'

const phrases = ['Find creative work.', 'Post a creative job.', 'Find creative work.']

export default function HeadlineTypewriter() {
  const [text, setText] = useState(phrases[0])
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number | undefined
    function start() {
      window.clearTimeout(timer)
      setText(phrases[0])
      if (preference.matches) return
      let phrase = 0
      let length = phrases[0].length
      let deleting = true
      function tick() {
        if (deleting) {
          length--
          setText(phrases[phrase].slice(0, length))
          if (length === 0) {
            phrase++
            deleting = false
          }
          timer = window.setTimeout(tick, 32)
        } else {
          length++
          setText(phrases[phrase].slice(0, length))
          if (length === phrases[phrase].length) {
            if (phrase === phrases.length - 1) return
            deleting = true
            timer = window.setTimeout(tick, 1300)
          } else timer = window.setTimeout(tick, 65)
        }
      }
      timer = window.setTimeout(tick, 1600)
    }
    start()
    preference.addEventListener('change', start)
    return () => { window.clearTimeout(timer); preference.removeEventListener('change', start) }
  }, [])
  return <em className="headline-typewriter">
    <span className="typewriter-reserve" aria-hidden="true">{phrases[1]}</span>
    <span className="typewriter-reserve" aria-hidden="true">{phrases[0]}</span>
    <span className="typewriter-text" aria-hidden="true">{text}<i className="typewriter-cursor"/></span>
    <span className="typewriter-accessible">{phrases[0]}</span>
  </em>
}
