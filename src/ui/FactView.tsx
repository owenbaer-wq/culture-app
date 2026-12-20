import type { Card } from '../data/types'
import { useContent, useNav } from '../app'
import { flagUrl } from '../data/load'
import MiniMap from '../map/MiniMap'

const CAT_LABEL: Record<string, string> = {
  history: 'History',
  culture: 'Culture',
  'language-religion': 'Language & religion',
  economy: 'Economy',
  relationships: 'Relationships',
  surprising: 'Surprising',
  geography: 'Geography',
}

export function courseTitle(content: ReturnType<typeof useContent>, card: Card) {
  const k = content.cardUnit.get(card.id)
  const u = k ? content.units.get(k) : undefined
  return content.courses.find((c) => c.id === u?.courseId)?.title || ''
}

export default function FactView({ card, index, total, storyLink = true }: { card: Card; index?: number; total?: number; storyLink?: boolean }) {
  const content = useContent()
  const iso = card.tags.find((t) => t.startsWith('country:'))?.slice(8)
  const isCountryUnit = card.topic === 'countries' && iso
  const country = iso ? content.byIso.get(iso) : undefined
  const course = courseTitle(content, card)
  const nav = useNav()
  const uk = content.cardUnit.get(card.id)
  const hasReading = storyLink && !!(uk && content.units.get(uk)?.reading)
  return (
    <div className={'fact cat-' + (card.category || card.topic)}>
      <div className="fact-top">
        <div className="fact-meta">
          <span className="chip">{isCountryUnit ? course : course || card.topic}</span>
          {card.category && <span className="chip soft">{CAT_LABEL[card.category] || card.category}</span>}
        </div>
        {isCountryUnit && country && <img className="fact-flag" src={flagUrl(country)} alt={`Flag of ${country.name}`} />}
      </div>
      <div className="fact-unit">{card.unit_title}</div>
      <h1 className="fact-title">{card.title}</h1>
      {card.image && (
        <figure className="fact-img">
          <img src={card.image} alt={card.title} loading="lazy" />
          {card.image_credit && <figcaption>{card.image_credit}</figcaption>}
        </figure>
      )}
      <p className="fact-body">{card.body}</p>
      {card.as_of && <div className="asof">As of {card.as_of}</div>}
      {card.confidence === 'check' && <div className="check-note">Marked for checking: this fact may be imprecise.</div>}
      {isCountryUnit && iso && (
        <div className="fact-map">
          <MiniMap iso={iso} size={132} />
        </div>
      )}
      <div className="fact-foot">
        {index != null && total != null && (
          <span>
            {index} / {total}
          </span>
        )}
        {hasReading && (
          <button className="link" onClick={() => nav.push({ name: 'reading', key: uk! })}>
            📖 Read the story
          </button>
        )}
        {card.source && /^https?:/.test(card.source) && (
          <a href={card.source.split(' ; ')[0].trim()} target="_blank" rel="noreferrer">
            Source
          </a>
        )}
      </div>
    </div>
  )
}
