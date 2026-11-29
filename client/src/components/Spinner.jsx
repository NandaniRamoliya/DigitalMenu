export default function Spinner({ full, label }) {
  const s = <div className="spinner-wrap"><div className="spinner" />{label && <span>{label}</span>}</div>;
  return full ? <div className="center-page">{s}</div> : s;
}
