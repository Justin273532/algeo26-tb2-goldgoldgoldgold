export default function StatRows({ rows }) {
  return (
    <dl className="border-t border-line-soft">
      {rows.map(([label, value]) => (
        <div
          key={typeof label === 'string' ? label : label.key}
          className="flex justify-between gap-4 border-b border-line-soft py-2.5 text-[15px]"
        >
          <dt className="text-ink-2">{label}</dt>
          <dd className="text-right font-mono font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
