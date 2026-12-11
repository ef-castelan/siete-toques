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
      canal: "whatsapp",
      objetivo: "Proponer el siguiente paso",
      mensaje: `${saludo}. ${presentacion} Como le comenté, nos dedicamos a ${vendo}. ¿Le late una llamada de 20 minutos esta semana para ver si aplica en su caso?${firma}`.replace(/\s+\./g, ".").replace(/  +/g, " "),
    },
    {
      numero: 2,
      canal: "linkedin",
      objetivo: "Conectar en LinkedIn",
      mensaje: `${saludo}, le mando invitación por aquí para seguir en contacto${miEmpresa ? ` (soy de ${miEmpresa})` : ""}. Comparto seguido cosas sobre ${vendo}.`,
    },
    {
      numero: 3,
      canal: "llamada",
      objetivo: "Llamada corta antes de vacaciones",
      mensaje: `Guion: preséntate en 1 frase y recuérdale dónde se conocieron. Pregúntale cómo resuelven hoy lo que cubre ${vendo} y quién decide esa compra. Cierra pidiendo 20 minutos en enero.`,
    },
    {
      numero: 4,
      canal: "whatsapp",
      objetivo: "Felicitar las fiestas",
      mensaje: `${saludo}, felices fiestas a usted y a su familia. Que descanse mucho; le busco en enero.`,
    },
    {
      numero: 5,
      canal: "correo",
      asunto: `Propuesta breve: ${vendo}`,
      objetivo: "Mandar algo para reenviar al decisor",
      mensaje: `${saludo}:\n\nLe comparto en una página qué hacemos${miEmpresa ? ` en ${miEmpresa}` : ""} con ${vendo} y qué resultados esperar. Si no es usted quien lo ve, le agradezco reenviarlo a la persona indicada.\n\nSaludos${yo ? `,\n${yo}` : "."}`,
    },
    {
      numero: 6,
      canal: "presencial",
      objetivo: "Invitar a un café o demo",
      mensaje: `${saludo}, ¿le invito un café la próxima semana? En 30 minutos le enseño en vivo cómo funciona ${vendo} con un caso parecido al suyo.`,
    },
    {
      numero: 7,
      canal: "whatsapp",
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
