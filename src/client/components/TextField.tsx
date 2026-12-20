import { Input } from "./dads/Input";

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  helperText?: string;
};

export function TextField({ id, label, value, onChange, required, placeholder, helperText }: TextFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block font-bold">
        {label}
        {required && <span className="ml-2 text-sm text-danger">必須</span>}
      </label>
      <Input
        id={id}
        type="text"
        required={required}
        aria-required={required || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-2"
      />
      {helperText && <p className="mt-1 text-sm text-muted">{helperText}</p>}
    </div>
  );
}
