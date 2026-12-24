interface SwitchProps {
  checked: boolean
  label: string
  onChange: (checked: boolean) => void
}

function Switch({ checked, label, onChange }: SwitchProps) {
  return (
    <input
      className="switch"
      type="checkbox"
      role="switch"
      aria-label={label}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
  )
}

export default Switch
