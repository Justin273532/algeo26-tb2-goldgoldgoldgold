import { useRef, useState } from 'react';
import { UploadIcon } from './Icons.jsx';

export default function Dropzone({ multiple = false, onFiles, title, preview, disabled = false }) {
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);

  const pick = (list) => {
    const files = Array.from(list || []);
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };

  const open = () => !disabled && inputRef.current?.click();

  const state = disabled
    ? 'cursor-not-allowed opacity-60 border-ink-2 bg-soft'
    : over
      ? 'cursor-pointer border-dashed border-brand bg-brand-soft'
      : 'cursor-pointer border-ink-2 bg-soft hover:border-brand hover:bg-brand-soft';

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label={title}
      className={`flex min-h-60 items-center justify-center rounded-[2px] border p-6 text-center transition-colors ${state}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) pick(e.dataTransfer.files);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg"
        multiple={multiple}
        hidden
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = '';
        }}
      />
      {preview || (
        <div>
          <span className="mb-[18px] inline-flex text-brand">
            <UploadIcon />
          </span>
          <p className="text-[15.5px] font-medium">{title}</p>
          <p className="mt-1 text-[12.5px] text-ink-2">
            PNG/JPEG, maks. 5 MB{multiple ? ' per berkas' : ''}
          </p>
        </div>
      )}
    </div>
  );
}
