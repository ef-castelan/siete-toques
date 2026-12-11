// Fechas de los toques: días naturales desde "hoy" y, si caen en fin de semana
// o festivo/día muerto en México, se recorren al siguiente día hábil.
// Todo se calcula en UTC a mediodía para no depender de la zona horaria.

export const OFFSETS_DEFAULT = [1, 3, 7, 14, 21, 35, 60];

const DIA_MS = 24 * 60 * 60 * 1000;

function aFecha(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12));
}

function aTexto(f: Date): string {
  const y = f.getUTCFullYear();
  const m = String(f.getUTCMonth() + 1).padStart(2, "0");
  const d = String(f.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// n-ésimo lunes de un mes (mes 0-11)
function nLunes(y: number, mes: number, n: number): number {
  const primero = new Date(Date.UTC(y, mes, 1, 12)).getUTCDay(); // 0 dom .. 6 sáb
  const primerLunes = 1 + ((8 - primero) % 7);
  return primerLunes + (n - 1) * 7;
}

// Domingo de Pascua (algoritmo gregoriano anónimo)
function pascua(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, mes - 1, dia, 12));
}

const cacheFestivos = new Map<number, Set<string>>();

function festivos(y: number): Set<string> {
  const guardado = cacheFestivos.get(y);
  if (guardado) return guardado;
  const p = (mes: number, dia: number) => aTexto(new Date(Date.UTC(y, mes, dia, 12)));
  const s = new Set<string>([
    p(0, 1), // Año nuevo
    p(1, nLunes(y, 1, 1)), // Constitución: primer lunes de febrero
    p(2, nLunes(y, 2, 3)), // Juárez: tercer lunes de marzo
    p(4, 1), // Día del trabajo
    p(8, 16), // Independencia
    p(10, nLunes(y, 10, 3)), // Revolución: tercer lunes de noviembre
    p(11, 12), // Guadalupe (día muerto)
    p(11, 24),
    p(11, 25),
    p(11, 31),
  ]);
  const domingoPascua = pascua(y).getTime();
  s.add(aTexto(new Date(domingoPascua - 3 * DIA_MS))); // Jueves santo
  s.add(aTexto(new Date(domingoPascua - 2 * DIA_MS))); // Viernes santo
  cacheFestivos.set(y, s);
  return s;
}

export function esHabil(f: Date): boolean {
  const dow = f.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return !festivos(f.getUTCFullYear()).has(aTexto(f));
}

function siguienteHabil(f: Date): Date {
  let x = f;
  while (!esHabil(x)) x = new Date(x.getTime() + DIA_MS);
  return x;
}

export function fechasToques(hoy: string, offsets: number[] = OFFSETS_DEFAULT): string[] {
  const base = aFecha(hoy);
  let anterior = base.getTime();
  return offsets.map((off) => {
    let f = siguienteHabil(new Date(base.getTime() + Math.max(1, Math.round(off)) * DIA_MS));
    // Nunca dos toques el mismo día ni fuera de orden
    if (f.getTime() <= anterior) f = siguienteHabil(new Date(anterior + DIA_MS));
    anterior = f.getTime();
    return aTexto(f);
  });
}
