import { Input } from "./dads/Input";

type NumberFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  helperText?: string;
};

export function NumberField({ id, label, value, onChange, required, helperText }: NumberFieldProps) {
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="block font-bold">
        {label}
        {required && <span className="ml-2 text-sm text-danger">必須</span>}
      </label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        required={required}
        aria-required={required || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2"
      />
      {helperText && <p className="mt-1 text-sm text-muted">{helperText}</p>}
    </div>
  );
}
