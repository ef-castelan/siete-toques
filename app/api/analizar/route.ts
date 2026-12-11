import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import type { Analisis, Entrada, Toque } from "@/lib/tipos";
import { fechasToques, OFFSETS_DEFAULT } from "@/lib/fechas";
import { analisisPlantilla, extraerTelefono } from "@/lib/plantillas";

export const maxDuration = 60;

const MODELO = "claude-sonnet-5-5";

const SISTEMA = `Eres un asistente de seguimiento comercial para vendedores en México.
El usuario conoció a alguien en un evento. Con sus notas (y la foto de la tarjeta, si viene) identifica a la persona y arma 7 toques de seguimiento por WhatsApp.

Reglas:
- Español de México natural. Mensajes cortos (2 a 4 líneas), cálidos, sin sonar a robot ni a vendedor agresivo. Máximo 1 emoji por mensaje (mejor ninguno).
- trato: "usted" si es director, dueño, gerente o si no está claro; "tu" solo para pares jóvenes o de startups. Todos los mensajes usan ese trato.
- Toque 1 = el siguiente paso: muy concreto y personalizado. Menciona algo específico de lo que hablaron y propone una acción clara (p. ej., una llamada de 20 min el jueves, mandarle X que le prometió).
- Los demás toques varían el objetivo: aportar algo útil, proponer café o llamada, caso de éxito, seguimiento, cierre amable.
- Calendario: estamos en diciembre (posadas, vacaciones, la gente regresa la segunda semana de enero). "dia" es el número de días naturales desde hoy; usa algo parecido a 1, 3, 7, 14, 21, 35, 60 y ajusta el tono (felicitar fiestas, retomar en enero).
- fit 0-100: qué tanto encaja esta persona como CLIENTE del usuario, según "qué vendo" y "cliente ideal". fit_razon: UNA frase que diga si vale la pena priorizar a esta persona y por qué.
- telefono: solo dígitos; si es de México, con 52 al inicio (sin el 1 de celulares antiguos). null si no aparece.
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
    fit_razon: { type: "string" },
    trato: { type: "string", enum: ["tu", "usted"] },
    resumen: { type: "string" },
    toques: {
      type: "array",
      items: {
        type: "object",
        properties: {
          numero: { type: "integer" },
          dia: { type: "integer" },
          objetivo: { type: "string" },
          mensaje: { type: "string" },
        },
        required: ["numero", "dia", "objetivo", "mensaje"],
        additionalProperties: false,
      },
    },
  },
  required: ["nombre", "empresa", "puesto", "telefono", "fit", "fit_razon", "trato", "resumen", "toques"],
  additionalProperties: false,
} as const;

type Crudo = {
  nombre?: string;
  empresa?: string;
  puesto?: string;
  telefono?: string | null;
  fit?: number;
  fit_razon?: string;
  trato?: string;
  resumen?: string;
  toques?: { numero?: number; dia?: number; objetivo?: string; mensaje?: string }[];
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
  const items: { objetivo: string; mensaje: string }[] = [];
  for (let i = 0; i < 7; i++) {
    const t = crudos[i];
    const d = Number(t?.dia);
    dias.push(Number.isFinite(d) && d > 0 ? d : OFFSETS_DEFAULT[i]);
    items.push({
      objetivo: t?.objetivo?.trim() || plantilla.toques[i].objetivo,
      mensaje: t?.mensaje?.trim() || plantilla.toques[i].mensaje,
    });
  }
  const fechas = fechasToques(entrada.hoy, dias);
  const toques: Toque[] = items.map((t, i) => ({ numero: i + 1, fecha: fechas[i], ...t }));

  const tel = c.telefono ? extraerTelefono(String(c.telefono)) ?? String(c.telefono).replace(/\D/g, "") : null;
  const fit = Math.max(0, Math.min(100, Math.round(Number(c.fit) || 0)));

  return {
    nombre: c.nombre?.trim() || plantilla.nombre,
    empresa: c.empresa?.trim() ?? "",
    puesto: c.puesto?.trim() ?? "",
    telefono: tel || null,
    fit,
    fit_razon: c.fit_razon?.trim() || "",
    trato: c.trato === "tu" ? "tu" : "usted",
    resumen: c.resumen?.trim() || "",
    fuentes,
    toques,
    modo: "ia",
  };
}

async function analizarConIA(entrada: Entrada): Promise<Analisis> {
  const client = new Anthropic({ timeout: entrada.investigar ? 45_000 : 25_000, maxRetries: 1 });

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
- Qué vendo: ${entrada.perfil?.que_vendo || "(sin llenar)"}
- Mi cliente ideal: ${entrada.perfil?.cliente_ideal || "(sin llenar)"}

Mis notas de la persona que conocí:
${entrada.texto || "(sin notas; usa la tarjeta)"}
${entrada.imagen ? "\nLa imagen es la foto de su tarjeta de presentación." : ""}
${
  entrada.investigar
    ? `\nInvestiga en la web a la persona y a su empresa (máximo 3 búsquedas). Si hay homónimos, usa solo lo que las fuentes dejen claro que es esta persona; si no estás seguro, dilo en el resumen.
Al final responde SOLO con un objeto JSON con estas claves: nombre, empresa, puesto, telefono (string o null), fit (entero 0-100), fit_razon, trato ("tu" o "usted"), resumen, toques (arreglo de 7 objetos {numero, dia, objetivo, mensaje}). Sin texto fuera del JSON.`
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
    resp = await client.beta.messages.create({
      ...base,
      messages,
      output_config: { effort: "medium", format: { type: "json_schema", schema: ESQUEMA } },
    });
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
  entrada.perfil = entrada.perfil ?? { que_vendo: "", cliente_ideal: "" };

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
