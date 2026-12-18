import { PHYSICAL_ORDER, PHYSICAL_LABEL } from '../../domain/constants.js';
import { SEAT_TYPES } from '../../data/areas.js';
import { FreshnessStamp } from './FreshnessStamp.jsx';
import { seatPhotoStyle } from '../../visuals/seatPhotos.js';

/** Counts by mutually exclusive physical state, with a proportional bar (Table 6.9 S1). */
export function AreaCard({ area, summary, now, selected, onSelect, heldAdvance, practiceMode = false }) {
  const total = area.count;
  const { counts } = summary;
  return (
    <div className={`area-card${selected ? ' selected' : ''}`} data-area={area.id} style={seatPhotoStyle(area.id)}>
      <div className="area-card-top">
        <span className="area-code">{area.id}</span>
        <span className="area-type">{SEAT_TYPES[area.seatType]?.label}</span>
      </div>
      <button type="button" className="area-name stretched" aria-pressed={selected} onClick={() => onSelect?.(area.id)}>
        {area.name}
      </button>
      <div className="area-big">
        <span className="num">{counts.AVAILABLE}</span>
        <span className="of">available of {total} positions</span>
      </div>
      <div className="stack-bar" aria-hidden="true">
        {PHYSICAL_ORDER.map((s) => counts[s] > 0 && <span key={s} data-status={s} style={{ flexGrow: counts[s] }} />)}
      </div>
      <ul className="count-list">
        {PHYSICAL_ORDER.filter((s) => s !== 'AVAILABLE').map((s) => (
          <li key={s} data-status={s}><i aria-hidden="true" />{counts[s]} {PHYSICAL_LABEL[s].toLowerCase()}</li>
        ))}
      </ul>
      <div className="area-foot">
        <span>Advance holds {heldAdvance} / {area.holdCap}</span>
      </div>
      <FreshnessStamp verifiedAt={summary.oldestVerifiedAt} now={now} prefix="Oldest status" practiceMode={practiceMode} />
    </div>
  );
}
