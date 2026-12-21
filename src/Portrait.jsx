import gryffindor from './assets/gryffindor.webp'
import hufflepuff from './assets/hufflepuff.webp'
import ravenclaw from './assets/ravenclaw.webp'
import slytherin from './assets/slytherin.webp'

export const CRESTS = { gryffindor, slytherin, ravenclaw, hufflepuff }

export default function Portrait({ person }) {
  if (person.crest) return <img className="portrait" src={CRESTS[person.crest].src} alt="" />
  return <span className={`portrait seal seal-${person.id % 4}`} aria-hidden="true">{[...person.name][0].toUpperCase()}</span>
}
