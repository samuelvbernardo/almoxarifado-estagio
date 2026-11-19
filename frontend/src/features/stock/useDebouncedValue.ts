import { useEffect, useState } from "react";

/** Devolve `value` só depois de `delay` ms sem mudar: evita uma consulta a cada tecla digitada. */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
