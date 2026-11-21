export default function PageHead({ title, lead, children }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div>
        <h1>{title}</h1>
        {lead && <p className="mt-3.5 max-w-[62ch] text-[17px] text-ink-2">{lead}</p>}
      </div>
      {children}
    </div>
  );
}
