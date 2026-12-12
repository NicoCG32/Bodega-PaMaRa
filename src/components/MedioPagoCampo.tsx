import type { MedioPago } from "@/lib/registro";
import { campoRegistro } from "@/lib/registro-ui";
export function MedioPagoCampo({
  value,
  onChange,
  label = "Medio del pago",
}: {
  value: MedioPago;
  onChange: (medio: MedioPago) => void;
  label?: string;
}) {
  return (
    <label className="block font-semibold">
      {label}
      <select
        className={campoRegistro}
        value={value}
        onChange={(e) => onChange(e.target.value as MedioPago)}
      >
        <option value="sin_indicar">Por confirmar</option>
        <option value="efectivo">Efectivo</option>
        <option value="transferencia">Transferencia</option>
      </select>
    </label>
  );
}
