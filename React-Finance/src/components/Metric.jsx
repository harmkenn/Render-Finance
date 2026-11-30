export function Metric({ label, value, tone = '', variant = 'intraday' }) {
  return (
    <div className={`${variant}-metric`}>
      <div className={`${variant}-label`}>{label}</div>
      <div className={`${variant}-value ${tone}`.trim()}>{value}</div>
    </div>
  );
}
