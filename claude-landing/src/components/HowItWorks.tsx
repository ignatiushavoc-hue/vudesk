import {
  ArrowUpRight,
  Compass,
  ImagePlus,
  MessageSquare,
  Send,
  UserCheck,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'

interface Panel {
  eyebrow: string
  title: string
  steps: { icon: LucideIcon; text: string }[]
  cta: string
}

const panels: Panel[] = [
  {
    eyebrow: 'For Clients',
    title: 'Looking For Someone?',
    steps: [
      { icon: Compass, text: 'Browse creators or explore available jobs.' },
      { icon: UserCheck, text: 'Find someone whose work you like.' },
      { icon: MessageSquare, text: 'Apply, connect and discuss your project.' },
    ],
    cta: 'Find A Creator',
  },
  {
    eyebrow: 'For Creators',
    title: 'Ready to show what you can do?',
    steps: [
      { icon: UserPlus, text: 'Create your profile' },
      { icon: ImagePlus, text: 'Add examples of your work.' },
      { icon: Send, text: 'Find projects and apply.' },
    ],
    cta: 'Join As A Creator',
  },
]

export default function HowItWorks() {
  return (
    <section className="section how" id="how-it-works">
      <h2 className="heading">
        Using VUDesk Is <span className="accent">Simple</span>
      </h2>
      <p className="section__lead">Less time chasing DMs. More time creating.</p>

      <div className="how__grid">
        {panels.map((panel) => (
          <article className="panel" key={panel.eyebrow}>
            <p className="panel__eyebrow">{panel.eyebrow}</p>
            <h3 className="panel__title">{panel.title}</h3>

            <ul className="panel__steps">
              {panel.steps.map(({ icon: Icon, text }) => (
                <li key={text}>
                  <span className="panel__icon">
                    <Icon size={26} strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  {text}
                </li>
              ))}
            </ul>

            <a className="btn btn--solid btn--block" href="#">
              {panel.cta}
              <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
            </a>
          </article>
        ))}
      </div>
    </section>
  )
}
