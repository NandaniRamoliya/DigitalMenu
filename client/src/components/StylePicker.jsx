export const STYLES = [
  {
    id: 'simple',
    name: 'Simple',
    tag: 'Fast & clean',
    desc: 'Text-only list with prices. Loads instantly on any phone, no dish photos needed.',
    preview: (
      <div className="sp sp-simple">
        <b>STARTERS</b>
        <i><span>Paneer Tikka</span><span>220</span></i>
        <i><span>Spring Roll</span><span>180</span></i>
        <b>MAINS</b>
        <i><span>Dal Makhani</span><span>240</span></i>
      </div>
    ),
  },
  {
    id: '2d',
    name: '2D Attractive',
    tag: 'Most popular',
    desc: 'Colourful cards with dish photos, category tabs, search, veg filter and offer badges.',
    preview: (
      <div className="sp sp-2d">
        <div className="sp-chips"><span /><span /><span /></div>
        <div className="sp-cards"><span /><span /><span /><span /></div>
      </div>
    ),
  },
  {
    id: '3d',
    name: '3D & 360°',
    tag: 'Premium',
    desc: 'Immersive dark menu with 3D dish cards and a 360° viewer — spin dishes from photos, a video or a 3D model.',
    preview: (
      <div className="sp sp-3d">
        <div className="sp-plate"><span /></div>
        <div className="sp-orbit">↻ 360°</div>
      </div>
    ),
  },
];

export default function StylePicker({ value, onChange }) {
  return (
    <div className="style-picker">
      {STYLES.map((s) => (
        <button type="button" key={s.id} className={`style-option ${value === s.id ? 'active' : ''}`} onClick={() => onChange(s.id)}>
          {s.preview}
          <div className="style-meta">
            <div className="row between"><strong>{s.name}</strong><span className="pill soft">{s.tag}</span></div>
            <p className="muted small">{s.desc}</p>
          </div>
        </button>
      ))}
    </div>
  );
}
