// Modo sin IA: heurística simple + 7 mensajes de plantilla.
import type { Analisis, Entrada, Toque } from "./tipos";
import { fechasToques, OFFSETS_DEFAULT } from "./fechas";

const MAY = "A-ZÁÉÍÓÚÑÜ";
const MIN = "a-záéíóúñü";
const PALABRA = `[${MAY}][${MIN}]+`;

const NO_NOMBRE = new Set([
  "Hoy", "Ayer", "Hablamos", "Platicamos", "Conocí", "Conoci", "Me", "Le", "Lo", "La", "El",
  "Es", "Está", "Esta", "Trabaja", "Quedamos", "Tiene", "En", "De", "Del", "Con", "Muy",
]);

function extraerNombre(texto: string): string {
  const pistas = new RegExp(
    `(?:conoc[ií] a|se llama|me llamo|nombre(?: es)?:?|con)\\s+(${PALABRA}(?:\\s+${PALABRA}){0,2})`
  );
  const m = texto.match(pistas);
  if (m) return m[1];
  const varias = new RegExp(`(${PALABRA}(?:\\s+${PALABRA}){1,2})`, "g");
  for (const c of texto.match(varias) ?? []) {
    const partes = c.split(/\s+/).filter((p) => !NO_NOMBRE.has(p));
    if (partes.length >= 2) return partes.slice(0, 3).join(" ");
  }
  return "Tu contacto";
}

function extraerEmpresa(texto: string): string {
  const m = texto.match(
    new RegExp(`(?:empresa|trabaja en|director[a]? de|de la empresa|en)\\s+(${PALABRA}(?:\\s+${PALABRA}){0,2})`)
  );
  return m ? m[1] : "";
}

export function extraerTelefono(texto: string): string | null {
  const m = texto.match(/(\+?\d[\d\s().-]{8,}\d)/);
  if (!m) return null;
  const d = m[1].replace(/\D/g, "");
  if (d.length === 10) return "52" + d;
  if (d.length === 12 && d.startsWith("52")) return d;
  if (d.length === 13 && d.startsWith("521")) return "52" + d.slice(3);
  return d.length >= 10 ? d : null;
}

export function analisisPlantilla(entrada: Entrada): Analisis {
  const texto = entrada.texto ?? "";
  const nombre = extraerNombre(texto);
  const primerNombre = nombre === "Tu contacto" ? "" : nombre.split(" ")[0];
  const saludo = primerNombre ? `Hola, ${primerNombre}` : "Hola";
  const vendo = entrada.perfil?.que_vendo?.trim() || "lo que hacemos";

  const base: Omit<Toque, "fecha">[] = [
    {
      numero: 1,
      objetivo: "Agradecer y proponer el siguiente paso",
      mensaje: `${saludo}, gracias por la plática de ayer. Me quedé pensando en lo que me comentó. ¿Le parece si agendamos 20 minutos esta semana para ver si ${vendo} le puede servir?`,
    },
    {
      numero: 2,
      objetivo: "Compartir algo útil",
      mensaje: `${saludo}, le comparto una idea breve relacionada con lo que platicamos. Si le sirve, con gusto le mando más detalle.`,
    },
    {
      numero: 3,
      objetivo: "Proponer café o llamada",
      mensaje: `${saludo}, ¿cómo va su semana? Me encantaría invitarle un café o una llamada corta antes de las vacaciones para platicar de ${vendo}.`,
    },
    {
      numero: 4,
      objetivo: "Saludo de fin de año",
      mensaje: `${saludo}, le deseo unas muy felices fiestas. Quedo pendiente para retomar nuestra plática en enero.`,
    },
    {
      numero: 5,
      objetivo: "Retomar en enero",
      mensaje: `${saludo}, feliz año. ¿Le parece si retomamos lo que platicamos? Tengo un par de ideas que le pueden servir para arrancar el año.`,
    },
    {
      numero: 6,
      objetivo: "Caso de éxito",
      mensaje: `${saludo}, le comparto cómo un cliente parecido a ustedes aprovechó ${vendo}. Si le interesa, se lo explico en 15 minutos.`,
    },
    {
      numero: 7,
      objetivo: "Cierre amable",
      mensaje: `${saludo}, no quiero ser insistente. Si en algún momento le hace sentido ${vendo}, aquí estoy con gusto. ¡Mucho éxito!`,
    },
  ];
  const fechas = fechasToques(entrada.hoy, OFFSETS_DEFAULT);

  return {
    nombre,
    empresa: extraerEmpresa(texto),
    puesto: "",
    telefono: extraerTelefono(texto),
    fit: 50,
    fit_razon: "Sin IA: completa tu perfil y activa la IA para calcular el fit",
    trato: "usted",
    resumen: texto.trim().slice(0, 200) || "Sin información suficiente.",
    fuentes: [],
    toques: base.map((t, i) => ({ ...t, fecha: fechas[i] })),
    modo: "plantilla",
  };
}
