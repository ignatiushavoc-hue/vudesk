import { ArrowLeft } from 'lucide-react'

export type LegalPage = 'privacy' | 'terms' | 'copyright'

const titles: Record<LegalPage, string> = {
  privacy: 'Privacy Policy',
  terms: 'Terms of Service',
  copyright: 'Copyright & content reports',
}

export default function LegalPageView({ page, onBack }: { page: LegalPage; onBack: () => void }) {
  return <article className="legal-page">
    <button type="button" className="legal-back" onClick={onBack}><ArrowLeft size={16}/> Back to VUDesk</button>
    <header><p className="legal-kicker">VUDesk · Draft for review</p><h1>{titles[page]}</h1><p className="legal-updated">Draft prepared 20 December 2026 · Not yet approved for publication</p></header>
    {page === 'privacy' ? <Privacy/> : page === 'terms' ? <Terms/> : <Copyright/>}
  </article>
}

function Privacy() {
  return <>
    <div className="legal-callout"><strong>Publication blocker</strong><p>Before this policy is treated as final, the operator must add its legal name, a working privacy contact address, confirm retention periods, and verify the current processor and analytics inventory. Do not publish this draft as a completed legal review.</p></div>
    <h2>1. Who operates VUDesk</h2>
    <p>VUDesk is an independent platform for the IMVU creative community. It helps adults discover creative job opportunities, present portfolios, apply for listings and communicate with other members. VUDesk is not affiliated with or endorsed by IMVU.</p>
    <p><strong>Data controller/operator:</strong> [INSERT THE FULL LEGAL NAME OF THE PERSON OR ENTITY OPERATING VUDESK].</p>
    <p><strong>Privacy contact:</strong> vudesk.contact@gmail.com (privacy contact). The operator's business/postal address, where required, must still be added before launch. These details must be completed before launch.</p>
    <h2>2. Information we handle</h2>
    <ul>
      <li><strong>Account information:</strong> email address, display name, IMVU username, authentication identifiers and account settings.</li>
      <li><strong>Age eligibility information:</strong> date of birth supplied at registration, used to apply VUDesk's adults-only eligibility rule. It is private account information and is not displayed on public profiles. A supplied date of birth is self-reported; it is not independent identity or age verification.</li>
      <li><strong>Profile and portfolio information:</strong> biography, specialties, services, avatar/profile images and work samples a member chooses to publish.</li>
      <li><strong>Marketplace activity:</strong> job listings, applications, application materials, decisions and related timestamps.</li>
      <li><strong>Communications and safety records:</strong> messages, blocks, reports, moderation actions and records needed to investigate abuse or enforce platform rules.</li>
      <li><strong>Legal acceptance records:</strong> the version of the Terms of Service and Privacy Policy acknowledged at signup, and the timestamp recorded by the account system.</li>
      <li><strong>Technical information:</strong> information processed by the hosting, authentication, database, storage and security services used to operate the platform. The exact logs and retention periods must be confirmed with each provider before publication.</li>
    </ul>
    <h2>3. Why information is used</h2>
    <p>Information is used to create and secure accounts, enforce the 18+ eligibility rule, publish profiles and listings, deliver applications and messages, operate moderation and reporting, prevent fraud and abuse, respond to support requests, maintain platform security and meet applicable legal obligations.</p>
    <p>We should only collect information that is reasonably needed for these purposes. Do not put private contact details or a date of birth in a public profile or portfolio.</p>
    <h2>4. Service providers and international processing</h2>
    <p>VUDesk is built using Supabase for authentication, database and file storage, and Cloudflare for hosting and delivery. These providers may process information to provide their services. The operator must confirm the current service configuration, subprocessors, applicable contract terms, hosting regions and international-transfer safeguards before this policy is finalized.</p>
    <h2>5. Public information and messages</h2>
    <p>Profiles, portfolios and job listings are intended to be discoverable according to the visibility settings and features shown in the product. Members should not upload information they do not have permission to share. Messages and applications are not public profile content, but may be accessed by their participants and by authorized personnel where necessary for safety, support or legal compliance.</p>
    <h2>6. Retention and deletion</h2>
    <p>We retain information for as long as needed to operate the service, comply with law, resolve disputes, enforce platform rules and protect users. Exact retention periods for account data, messages, reports, backups and security logs must be set and documented by the operator; this draft does not promise immediate erasure from backups or records that must lawfully be retained.</p>
    <p>Members can use the account-deletion process provided in VUDesk. Some information may be retained in limited form where necessary for security, fraud prevention, dispute handling or legal obligations. The deletion workflow and retention schedule must be verified together before launch.</p>
    <h2>7. Your choices and rights</h2>
    <p>Depending on the law that applies, you may have rights to request access, correction, deletion, restriction, objection or a copy of personal information, and to complain to the relevant data-protection authority. Contact the operator using the privacy contact details above once they have been completed.</p>
    <h2>8. Security</h2>
    <p>VUDesk uses access controls and technical safeguards, including Supabase authentication, database permissions and storage policies. No internet service can promise absolute security. If a personal-data incident occurs, the operator will assess it and take steps required by applicable law.</p>
    <h2>9. Cookies and local storage</h2>
    <p>The application may use browser storage for functional preferences such as the selected appearance theme. The operator must inventory the deployed site, hosting configuration and any third-party scripts before making a definitive statement about cookies, analytics or tracking. Non-essential tracking must not be enabled without the consent required by applicable law.</p>
    <h2>10. Changes</h2>
    <p>We may update this policy when the service or legal requirements change. Material changes should be communicated through the platform, with the effective date updated.</p>
  </>
}

function Terms() {
  return <>
    <div className="legal-callout"><strong>Publication blocker</strong><p>Complete the operator identity, contact details, governing-law/jurisdiction review and any paid-feature terms before asking users to accept these Terms. This draft is not a substitute for advice from a qualified lawyer.</p></div>
    <h2>1. What VUDesk is</h2>
    <p>VUDesk is an independent discovery and introduction platform for adults in the IMVU creative community. Members can discover creative job listings, publish portfolios, apply for opportunities and communicate with other members.</p>
    <p>VUDesk is not a dating service, employer, recruitment agency, agent, contracting party or guarantor of any project. VUDesk is not affiliated with IMVU.</p>
    <h2>2. Adults only</h2>
    <p>You must be at least 18 years old to create an account and use account features, including posting jobs, applying, messaging and managing a creator profile. You must provide accurate registration information. VUDesk's date-of-birth check is based on information you supply and is not a claim that your identity or age has been independently verified.</p>
    <h2>3. Accounts and conduct</h2>
    <p>Keep your login credentials secure and provide accurate information. You are responsible for activity under your account. Do not impersonate others, misrepresent your skills or authority, harass members, distribute malware, scrape or disrupt the service, evade moderation, or use VUDesk for unlawful or deceptive activity.</p>
    <h2>4. Listings, applications and project agreements</h2>
    <p>Members are responsible for the accuracy and legality of listings, applications, portfolios and messages they submit. A listing or application does not create an employment relationship or guarantee that a project will proceed. Members decide independently whether to work together and should agree on scope, deadlines, deliverables, ownership, revisions and payment terms before starting work.</p>
    <h2>5. Payments and project outcomes</h2>
    <p>VUDesk does not hold funds, provide escrow, process payment for creative work, collect commission on external project payments, guarantee payment, guarantee delivery, supervise project work or resolve private payment disputes. Any project payment or contract is arranged directly between the members. Do not send money or sensitive information to someone you have not independently assessed.</p>
    <h2>6. User content and intellectual property</h2>
    <p>You retain rights you hold in content you upload. You give VUDesk permission to host, store, reproduce, display and technically process that content only as reasonably necessary to operate, secure and promote the features you choose to use. You must have the rights and permissions needed to upload and share it. Do not upload stolen, infringing, deceptive, unlawful or non-consensual content.</p>
    <p>VUDesk may restrict access to content or accounts where a report, legal requirement or reasonable safety concern warrants review. See the Copyright & Content Reports page for the reporting process.</p>
    <h2>7. Third-party services and links</h2>
    <p>Members may share external websites or contact details. VUDesk does not control third-party services and is not responsible for their content, terms, security or availability. Use them at your own risk.</p>
    <h2>8. Moderation and availability</h2>
    <p>VUDesk may review reports, remove or restrict content, limit features or suspend accounts to protect the community, enforce these Terms or comply with law. We may change or discontinue features. We do not promise uninterrupted or error-free availability.</p>
    <h2>9. Disclaimers and liability</h2>
    <p>To the extent permitted by applicable law, VUDesk is provided on an as-available basis. We do not guarantee the identity, competence, conduct or reliability of members, the accuracy of listings, the quality or completion of work, or the outcome of any arrangement. Nothing in these Terms excludes liability that cannot lawfully be excluded or limits statutory consumer or data-protection rights.</p>
    <h2>10. Suspension and termination</h2>
    <p>You may stop using VUDesk and request account deletion through the available account controls. We may suspend or terminate access for serious or repeated violations, security risks or legal requirements. Certain records may be retained where legally permitted or required.</p>
    <h2>11. Changes and contact</h2>
    <p>We may update these Terms as the platform changes. Continued use after an updated effective date may constitute acceptance only where permitted by applicable law and after any required notice or consent. Operator: [INSERT LEGAL NAME]. Contact: vudesk.contact@gmail.com. Governing law and dispute venue: [COMPLETE AFTER LEGAL REVIEW].</p>
  </>
}

function Copyright() {
  return <>
    <div className="legal-callout"><strong>Important before public launch</strong><p>The in-app report form already includes “Stolen or infringing work”. The operator must still publish a monitored copyright contact and have a process for formal notices, counter-notices where applicable, repeat infringement and response deadlines. Do not claim to be a registered DMCA agent unless that is true.</p></div>
    <h2>1. Respect creators' work</h2>
    <p>Do not upload, display or distribute another person's artwork, textures, clothing, graphics, portfolio images or other protected material unless you own it or have permission or another lawful basis to use it. Giving credit does not automatically give you permission.</p>
    <h2>2. Report content inside VUDesk</h2>
    <ol>
      <li>Open the listing, creator profile or application containing the material.</li>
      <li>Use its Report action.</li>
      <li>Select “Stolen or infringing work”.</li>
      <li>Explain what work is affected, why you believe it infringes your rights, and where your original work can be viewed. Include relevant context in the details field.</li>
    </ol>
    <p>Reports are sent to the moderation team for review. A report is not an automatic finding of infringement and does not guarantee removal.</p>
    <h2>3. Formal copyright notices</h2>
    <p>A formal notice should identify the copyrighted work, identify the exact VUDesk material and its location, provide the reporting person's contact information, explain their ownership or authority to act, include a good-faith statement and a statement that the notice is accurate and authorized, and include the signature required by applicable law.</p>
    <p>Send formal notices to: vudesk.contact@gmail.com. The operator must verify this address and publish a postal address and any designated-agent information required for the jurisdictions in which it operates. Until then, this draft does not provide a complete formal-notice channel.</p>
    <h2>4. Review and action</h2>
    <p>VUDesk may request more information, restrict access to disputed material while reviewing a credible notice, notify the uploader where appropriate, restore material if a report is unsupported, and take action against repeat or deliberate infringement. We will follow applicable law and avoid treating an unverified accusation as proof.</p>
    <h2>5. Counter-notices and disputes</h2>
    <p>If your content was restricted because of a copyright complaint and you believe this was a mistake, use the contact channel shown in the notice you receive. Any formal counter-notice process, deadlines and restoration rules must be handled under the law applicable to the specific claim. The operator must obtain legal review of this process before launch.</p>
    <h2>6. False or abusive reports</h2>
    <p>Do not submit knowingly false, misleading or bad-faith copyright reports. Abuse of the reporting process may result in moderation action. This does not prevent good-faith reporting where you are uncertain and explain the basis for your concern.</p>
  </>
}
