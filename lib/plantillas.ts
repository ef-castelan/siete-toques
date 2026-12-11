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
  const perfil = entrada.perfil ?? ({} as Entrada["perfil"]);
  const vendo = perfil.que_vendo?.trim() || "lo que hacemos";
  const yo = perfil.mi_nombre?.trim() || "";
  const miEmpresa = perfil.mi_empresa?.trim() || "";
  const presentacion = yo ? `Soy ${yo}${miEmpresa ? `, de ${miEmpresa}` : ""}.` : miEmpresa ? `Le escribo de ${miEmpresa}.` : "";
  const firma = yo ? `\n${yo}` : "";

  const base: Omit<Toque, "fecha">[] = [
    {
      numero: 1,
      objetivo: "Proponer el siguiente paso",
      mensaje: `${saludo}. ${presentacion} Como le comenté, nos dedicamos a ${vendo}. ¿Le late una llamada de 20 minutos esta semana para ver si aplica en su caso?${firma}`.replace(/\s+\./g, ".").replace(/  +/g, " "),
    },
    {
      numero: 2,
      objetivo: "Compartir algo útil",
      mensaje: `${saludo}, le paso un dato práctico sobre ${vendo} que les puede servir para planear el próximo año. ¿Se lo mando por aquí o por correo?`,
    },
    {
      numero: 3,
      objetivo: "Llamada antes de vacaciones",
      mensaje: `${saludo}, antes de que todo se detenga por las fiestas: ¿tiene 15 minutos el jueves o el viernes? Le enseño en concreto cómo funciona ${vendo}.`,
    },
    {
      numero: 4,
      objetivo: "Felicitar las fiestas",
      mensaje: `${saludo}, felices fiestas a usted y a su familia. Que descanse mucho; le busco en enero.`,
    },
    {
      numero: 5,
      objetivo: "Arranque de año",
      mensaje: `${saludo}, feliz año. Enero es buen momento para revisar ${vendo}. ¿Le acomoda una llamada la próxima semana?`,
    },
    {
      numero: 6,
      objetivo: "Caso de éxito",
      mensaje: `${saludo}, un cliente de un giro parecido al suyo empezó con ${vendo} y le dio buenos resultados. Si quiere, le cuento en 15 minutos cómo lo hicieron.`,
    },
    {
      numero: 7,
      objetivo: "Cierre amable",
      mensaje: `${saludo}, no le quiero saturar. Si más adelante le hace sentido ${vendo}, o conoce a alguien a quien le sirva, aquí estoy.`,
    },
  ];
  const fechas = fechasToques(entrada.hoy, OFFSETS_DEFAULT);

  return {
    nombre,
    empresa: extraerEmpresa(texto),
    puesto: "",
    telefono: extraerTelefono(texto),
    fit: 50,
    fit_empresa: 50,
    fit_contacto: 50,
    fit_razon: "Sin IA: completa tu perfil y activa la IA para calcular el fit",
    recomendacion: "Activa la IA para saber si esta persona decide o te debe presentar a alguien",
    ganchos: [],
    trato: "usted",
    resumen: texto.trim().slice(0, 200) || "Sin información suficiente.",
    fuentes: [],
    toques: base.map((t, i) => ({ ...t, fecha: fechas[i] })),
    modo: "plantilla",
  };
}
