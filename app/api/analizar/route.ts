import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import type { Analisis, Canal, Entrada, Toque } from "@/lib/tipos";
import { fechasToques, OFFSETS_DEFAULT } from "@/lib/fechas";
import { analisisPlantilla, extraerTelefono } from "@/lib/plantillas";

export const maxDuration = 60;

const MODELO = "claude-sonnet-5-5";
// Modo rápido (sin investigar): Sonnet 5.5 con effort "low". Para probar Haiku 5.5 sin tocar código:
// MODELO_RAPIDO=claude-haiku-5-5 en Vercel.
const MODELO_RAPIDO = process.env.MODELO_RAPIDO || MODELO;
const CANALES: Canal[] = ["whatsapp", "llamada", "correo", "linkedin", "presencial"];

const SISTEMA = `Eres un asistente de seguimiento comercial para vendedores en México.
El usuario conoció a alguien en un evento. Con su dictado (y la foto de la tarjeta, si viene) identifica a la persona, califica la oportunidad contra el perfil del usuario y arma un journey estratégico de 7 toques multicanal.

Calificación (enteros 0-100):
- fit_empresa: qué tanto la EMPRESA encaja con la propuesta de valor y el cliente ideal del usuario. Si investigaste en la web, cruza eso con lo dictado.
- fit_contacto: qué tanto ESTA PERSONA le sirve al usuario. Compara su puesto contra el "decisor" que busca el usuario: alto si decide, medio si influye, bajo si no decide ni influye.
- fit: ranking global de la oportunidad (combina ambos).
- fit_razon: UNA frase que diga si vale la pena priorizar a esta persona y por qué.
- recomendacion: UNA decisión accionable. Ejemplos: "La empresa encaja al 95%, pero ella no decide: pídele que te presente al director de compras" o "Investiga en LinkedIn quién lleva el área comercial".

ganchos: de 0 a 5 datos relacionales cortos que salgan del dictado (tiene un hijo, va a ir a pescar, le gusta el fútbol americano, le va al América...). NUNCA los inventes; si no hay, arreglo vacío.

Journey ESTRATÉGICO (cada toque mueve la venta; ninguno es solo cortesía):
Los 7 toques siguen esta secuencia comercial y "objetivo" la nombra en pocas palabras, con su "para qué":
1. Siguiente paso: acción concreta que avanza (agendar llamada o demo, o pedir la presentación con el decisor).
2. Aportar valor: un dato, caso o idea útil sobre SU dolor específico (no sobre el producto en general).
3. Descubrir: llamada con 2 o 3 preguntas de calificación (dolor, urgencia, presupuesto o proceso de compra, quién decide).
4. Acceso al decisor: si no decide, conseguir la presentación; si decide, involucrar al área que opera (multi-hilo).
5. Prueba: caso de éxito, demo o piloto pequeño.
6. Propuesta: siguiente paso formal (propuesta, cotización o piloto con fecha).
7. Cierre o ruptura: pregunta directa que obligue a un sí o un no, con amabilidad.
Los ganchos personales y las fechas (fiestas, regreso de enero) se usan para ABRIR el mensaje con calidez, pero todo toque termina con una pregunta o propuesta que avanza la etapa. Prohibido un toque cuyo único fin sea felicitar o "mantener la cercanía". No inventes hechos (inauguraciones, premios, noticias) que no estén en el dictado, la tarjeta o las fuentes.

Dictado: viene de reconocimiento de voz y suele equivocarse en nombres propios (por ejemplo, escribe "agüita" en lugar del nombre de la empresa). Si hay foto de tarjeta, la tarjeta manda para nombre, empresa y puesto. Si una palabra suena a nombre de empresa mal transcrito, corrígela con la tarjeta o con la búsqueda web; si no puedes confirmarla, deja la mejor lectura sin inventar.

Canales (multicanal): el journey de 7 toques combina canales según la persona, el momento y el calendario de México. WhatsApp es el canal principal, pero usa entre 3 y 4 canales distintos en los 7 toques. canal es uno de: "whatsapp", "llamada", "correo", "linkedin", "presencial".
- llamada: mensaje = guion corto (qué decir y qué preguntar, p. ej. "Pregúntale cómo le fue en X y quién lleva compras").
- correo: formal, para mandar algo que pueda reenviar al decisor; llena asunto. En los demás canales asunto = "".
- linkedin: nota corta para conectar.
- presencial: invitación lista para mandar (café, evento o demo).

Mensajes (lo más importante):
- NADA genéricos. Prohibido: "me quedé pensando en lo que hablamos", "fue un gusto conocerte", "espero que estés bien", "retomando nuestra conversación" y cualquier frase de plantilla.
- Cada mensaje conecta con algo concreto: un gancho personal ("¿cómo te fue en la pesca?"), un detalle de su empresa o algo útil para él. Reparte los ganchos a lo largo de los 7 toques sin repetirlos.
- Que suene como lo escribiría un mexicano por WhatsApp a alguien que acaba de conocer: corto (1 a 3 líneas) y humano. Máximo 1 emoji por mensaje (mejor ninguno). Nada de vendedor agresivo.
- Toque 1 = el siguiente paso, alineado con la recomendacion: muy concreto y personalizado (menciona algo específico de lo que hablaron y propone una acción clara). Firma el toque 1 con el nombre del usuario si lo tienes; los demás sin firma.
- Si la persona no decide, el journey busca que te presente con quien sí decide.
- trato: "usted" si es director, dueño, gerente o si no está claro; "tu" solo para pares jóvenes o de startups. Todos los mensajes usan ese trato.
- Calendario: estamos en diciembre (posadas, vacaciones; la gente regresa la segunda semana de enero). "dia" es el número de días naturales desde hoy; usa algo parecido a 1, 3, 7, 14, 21, 35, 60 y ajusta el tono a la fecha.

Datos:
- telefono: solo dígitos; si es de México, con 52 al inicio. null si no aparece.
- resumen: quién es y qué hace su empresa, 1 o 2 frases.
- Si un dato no aparece, usa "" (o null en telefono). No inventes.`;

const ESQUEMA = {
  type: "object",
  properties: {
    nombre: { type: "string" },
    empresa: { type: "string" },
    puesto: { type: "string" },
    telefono: { anyOf: [{ type: "string" }, { type: "null" }] },
    fit: { type: "integer" },
    fit_empresa: { type: "integer" },
    fit_contacto: { type: "integer" },
    fit_razon: { type: "string" },
    recomendacion: { type: "string" },
    ganchos: { type: "array", items: { type: "string" } },
    trato: { type: "string", enum: ["tu", "usted"] },
    resumen: { type: "string" },
    toques: {
      type: "array",
      items: {
        type: "object",
        properties: {
          numero: { type: "integer" },
          canal: { type: "string", enum: ["whatsapp", "llamada", "correo", "linkedin", "presencial"] },
          asunto: { type: "string" },
          dia: { type: "integer" },
          objetivo: { type: "string" },
          mensaje: { type: "string" },
        },
        required: ["numero", "canal", "asunto", "dia", "objetivo", "mensaje"],
        additionalProperties: false,
      },
    },
  },
  required: [
    "nombre", "empresa", "puesto", "telefono", "fit", "fit_empresa", "fit_contacto",
    "fit_razon", "recomendacion", "ganchos", "trato", "resumen", "toques",
  ],
  additionalProperties: false,
} as const;

type Crudo = {
  nombre?: string;
  empresa?: string;
  puesto?: string;
  telefono?: string | null;
  fit?: number;
  fit_empresa?: number;
  fit_contacto?: number;
  fit_razon?: string;
  recomendacion?: string;
  ganchos?: string[];
  trato?: string;
  resumen?: string;
  toques?: { numero?: number; canal?: string; asunto?: string; dia?: number; objetivo?: string; mensaje?: string }[];
};

async function usuarioValido(req: Request): Promise<boolean> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const { data, error } = await supabase.auth.getUser(token);
    return !error && !!data.user;
  } catch {
    return false;
  }
}

function extraerJSON(texto: string): Crudo {
  const ini = texto.indexOf("{");
  const fin = texto.lastIndexOf("}");
  if (ini < 0 || fin <= ini) throw new Error("Sin JSON en la respuesta");
  return JSON.parse(texto.slice(ini, fin + 1));
}

function armar(entrada: Entrada, c: Crudo, fuentes: Analisis["fuentes"]): Analisis {
  const plantilla = analisisPlantilla(entrada);
  const crudos = (c.toques ?? []).filter((t) => t && typeof t.mensaje === "string" && t.mensaje.trim());
  // Siempre 7: si faltan, se completan con la plantilla
  const dias: number[] = [];
  const items: Omit<Toque, "numero" | "fecha">[] = [];
  for (let i = 0; i < 7; i++) {
    const t = crudos[i];
    const d = Number(t?.dia);
    dias.push(Number.isFinite(d) && d > 0 ? d : OFFSETS_DEFAULT[i]);
    if (!t) {
      const { numero: _n, fecha: _f, ...resto } = plantilla.toques[i];
      items.push(resto);
      continue;
    }
    const canal: Canal = CANALES.includes(t.canal as Canal) ? (t.canal as Canal) : "whatsapp";
    items.push({
      canal,
      objetivo: t.objetivo?.trim() || plantilla.toques[i].objetivo,
      mensaje: t.mensaje?.trim() || plantilla.toques[i].mensaje,
      ...(canal === "correo" ? { asunto: t.asunto?.trim() || "Seguimiento" } : {}),
    });
  }
  const fechas = fechasToques(entrada.hoy, dias);
  const toques: Toque[] = items.map((t, i) => ({ numero: i + 1, fecha: fechas[i], ...t }));

  const tel = c.telefono ? extraerTelefono(String(c.telefono)) ?? String(c.telefono).replace(/\D/g, "") : null;
  const pct = (n: unknown, def: number) => {
    const v = Number(n);
    return Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : def;
  };
  const fit = pct(c.fit, 50);

  return {
    nombre: c.nombre?.trim() || plantilla.nombre,
    empresa: c.empresa?.trim() ?? "",
    puesto: c.puesto?.trim() ?? "",
    telefono: tel || null,
    fit,
    fit_empresa: pct(c.fit_empresa, fit),
    fit_contacto: pct(c.fit_contacto, fit),
    fit_razon: c.fit_razon?.trim() || "",
    recomendacion: c.recomendacion?.trim() || "",
    ganchos: Array.isArray(c.ganchos)
      ? c.ganchos.filter((g) => typeof g === "string" && g.trim()).map((g) => g.trim()).slice(0, 5)
      : [],
    trato: c.trato === "tu" ? "tu" : "usted",
    resumen: c.resumen?.trim() || "",
    fuentes,
    toques,
    modo: "ia",
  };
}

async function analizarConIA(entrada: Entrada): Promise<Analisis> {
  const client = new Anthropic({ timeout: entrada.investigar ? 45_000 : 25_000, maxRetries: 1 });

  const p = entrada.perfil;
  const contenido: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (entrada.imagen?.data) {
    contenido.push({
      type: "image",
      source: { type: "base64", media_type: entrada.imagen.media_type, data: entrada.imagen.data },
    });
  }
  contenido.push({
    type: "text",
    text: `Hoy es ${entrada.hoy}.

Mi perfil:
- Quién soy: ${p.mi_nombre || "(sin llenar)"}
- Mi empresa: ${p.mi_empresa || "(sin llenar)"}
- Mi rol: ${p.mi_rol || "(sin llenar)"}
- Qué ofrezco / propuesta de valor: ${p.que_vendo || "(sin llenar)"}
- Mi cliente ideal: ${p.cliente_ideal || "(sin llenar)"}
- Con qué puesto necesito hablar (decisor): ${p.decisor || "(sin llenar)"}

Mis notas de la persona que conocí:
${entrada.texto || "(sin notas; usa la tarjeta)"}
${entrada.imagen ? "\nLa imagen es la foto de su tarjeta de presentación." : ""}
${
  entrada.investigar
    ? `\nInvestiga en la web a la persona y a su empresa (máximo 3 búsquedas). Busca primero el sitio oficial de la empresa, su perfil de LinkedIn y noticias recientes (expansión, inversiones, cambios de directivos, nuevos proyectos), y luego a la persona en LinkedIn. Usa fuentes de negocio; ignora tesis, tareas escolares y documentos genéricos. Usa lo que encuentres para afinar fit_empresa y para que algún toque mencione un dato real y reciente de la empresa. Si hay homónimos, usa solo lo que las fuentes dejen claro que es esta persona; si no estás seguro, dilo en el resumen.
Al final responde SOLO con un objeto JSON con estas claves: nombre, empresa, puesto, telefono (string o null), fit, fit_empresa, fit_contacto (enteros 0-100), fit_razon, recomendacion, ganchos (arreglo de strings), trato ("tu" o "usted"), resumen, toques (arreglo de 7 objetos {numero, canal, asunto, dia, objetivo, mensaje}). Sin texto fuera del JSON.`
    : ""
}`,
  });

  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: contenido }];
  const base = {
    model: MODELO,
    max_tokens: 4000,
    system: SISTEMA,
    // Sin thinking extendido (lo más rápido en Sonnet 5.5)
    thinking: { type: "between_tools" as const },
    // Si Sonnet 5.5 rechaza por política, el servidor reintenta con otro modelo
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default" as const,
  };

  let resp: Anthropic.Beta.BetaMessage;
  if (entrada.investigar) {
    const tools: Anthropic.Beta.BetaToolUnion[] = [
      {
        type: "web_search_20260318",
        name: "web_search",
        max_uses: 3,
        user_location: { type: "approximate", country: "MX" },
      },
    ];
    resp = await client.beta.messages.create({ ...base, messages, tools, output_config: { effort: "medium" } });
    let container = resp.container?.id;
    // Búsqueda del lado del servidor: si se pausa, se reanuda (máx. 2 veces)
    for (let i = 0; i < 2 && resp.stop_reason === "pause_turn"; i++) {
      messages.push({ role: "assistant", content: resp.content as Anthropic.Beta.BetaContentBlockParam[] });
      resp = await client.beta.messages.create({
        ...base,
        messages,
        tools,
        output_config: { effort: "medium" },
        ...(container ? { container } : {}),
      });
      container = resp.container?.id ?? container;
    }
  } else {
    const formato = { type: "json_schema" as const, schema: ESQUEMA };
    if (MODELO_RAPIDO.startsWith("claude-haiku")) {
      // Haiku 5.5: sin between_tools ni fallbacks del servidor; thinking "disabled" se acepta en effort low
      resp = await client.beta.messages.create({
        model: MODELO_RAPIDO,
        max_tokens: base.max_tokens,
        system: SISTEMA,
        thinking: { type: "disabled" },
        messages,
        output_config: { effort: "low", format: formato },
      });
    } else {
      resp = await client.beta.messages.create({
        ...base,
        model: MODELO_RAPIDO,
        messages,
        output_config: { effort: "low", format: formato },
      });
    }
  }

  if (resp.stop_reason === "refusal" || resp.stop_reason === "pause_turn") {
    throw new Error(`stop_reason ${resp.stop_reason}`);
  }

  // Texto final = bloques de texto después del último resultado de búsqueda
  let ultimoResultado = -1;
  resp.content.forEach((b, i) => {
    if (b.type === "web_search_tool_result") ultimoResultado = i;
  });
  const texto = resp.content
    .slice(ultimoResultado + 1)
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("");
  const crudo = extraerJSON(texto);

  // Fuentes: primero lo citado; si no hubo citas, los resultados de búsqueda
  const fuentes = new Map<string, string>();
  for (const b of resp.content) {
    if (b.type === "text") {
      for (const c of b.citations ?? []) {
        if (c.type === "web_search_result_location" && c.url) fuentes.set(c.url, c.title || c.url);
      }
    }
  }
  if (fuentes.size === 0) {
    for (const b of resp.content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) {
          if (r.type === "web_search_result" && r.url) fuentes.set(r.url, r.title || r.url);
        }
      }
    }
  }
  const listaFuentes = entrada.investigar
    ? [...fuentes].slice(0, 6).map(([url, titulo]) => ({ titulo, url }))
    : [];

  return armar(entrada, crudo, listaFuentes);
}

export async function POST(req: Request) {
  if (!(await usuarioValido(req))) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }

  let entrada: Entrada;
  try {
    entrada = (await req.json()) as Entrada;
  } catch {
    return Response.json({ error: "Body inválido" }, { status: 400 });
  }
  if (!entrada.hoy || !/^\d{4}-\d{2}-\d{2}$/.test(entrada.hoy)) {
    entrada.hoy = new Date().toISOString().slice(0, 10);
  }
  entrada.texto = entrada.texto ?? "";
  entrada.perfil = {
    mi_nombre: "", mi_empresa: "", mi_rol: "", que_vendo: "", cliente_ideal: "", decisor: "",
    ...((entrada.perfil ?? {}) as Partial<Entrada["perfil"]>),
  };

  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json(analisisPlantilla(entrada));
  }
  try {
    return Response.json(await analizarConIA(entrada));
  } catch (e) {
    console.error("[analizar] IA falló, uso plantilla:", e);
    return Response.json(analisisPlantilla(entrada));
  }
}
