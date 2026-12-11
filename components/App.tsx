"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "@/lib/supabase";
import type { Analisis, Canal, Imagen, Perfil } from "@/lib/tipos";

type ToqueDB = {
  id: string;
  contacto_id: string;
  numero: number;
  canal: Canal;
  asunto: string;
  fecha: string;
  objetivo: string;
  mensaje: string;
  hecho: boolean;
};

type ContactoDB = {
  id: string;
  nombre: string;
  empresa: string;
  puesto: string;
  telefono: string | null;
  notas: string;
  fit: number;
  fit_empresa: number;
  fit_contacto: number;
  fit_razon: string;
  recomendacion: string;
  ganchos: string[];
  trato: "tu" | "usted";
  resumen: string;
  fuentes: { titulo: string; url: string }[];
  modo: string;
  estado: "analizando" | "investigando" | "listo" | "error";
  created_at: string;
  toques: ToqueDB[];
};

type Captura = { texto: string; imagen?: Imagen; investigar: boolean };

type Vista = "portada" | "perfil" | "nuevo" | "hoy" | "contactos";

const PERFIL_VACIO: Perfil = {
  mi_nombre: "",
  mi_empresa: "",
  mi_rol: "",
  que_vendo: "",
  cliente_ideal: "",
  decisor: "",
};

const PERFIL_DEMO: Perfil = {
  mi_nombre: "Invitado",
  mi_empresa: "",
  mi_rol: "Ventas / BD",
  que_vendo: "Software / SaaS. Ayudo a concreteras a controlar pedidos, pipas y cobranza en tiempo real",
  cliente_ideal: "Busco: Clientes. Tipo de empresa: Medianas, Corporativos.",
  decisor: "Dueño / director general, Operaciones",
};

const EJEMPLO =
  "Conocí a Laura Méndez, gerente de compras de Cemex en Monterrey. Les urge controlar la logística de sus pipas de concreto; quien decide es el director de operaciones. Tiene un hijo de 8 años, este fin se va a pescar a Valle de Bravo y le va a los Steelers.";

const hoyISO = () => new Date().toLocaleDateString("en-CA");

const GRADIENTE = "bg-linear-to-r from-violet-400 via-fuchsia-400 to-cyan-300";
const TEXTO_GRADIENTE = `${GRADIENTE} bg-clip-text text-transparent`;
const TARJETA = "rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur";

function prioridad(fit: number) {
  if (fit >= 70) return { texto: "Prioridad alta", clase: "bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/40" };
  if (fit >= 40) return { texto: "Prioridad media", clase: "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/40" };
  return { texto: "Prioridad baja", clase: "bg-zinc-400/15 text-zinc-300 ring-1 ring-zinc-400/30" };
}

function linkWhatsApp(telefono: string | null, mensaje: string) {
  const num = (telefono ?? "").replace(/\D/g, "");
  return `https://wa.me/${num}?text=${encodeURIComponent(mensaje)}`;
}

const CANALES: Record<Canal, { icono: string; nombre: string }> = {
  whatsapp: { icono: "💬", nombre: "WhatsApp" },
  llamada: { icono: "📞", nombre: "Llamada" },
  correo: { icono: "✉️", nombre: "Correo" },
  linkedin: { icono: "🔗", nombre: "LinkedIn" },
  presencial: { icono: "☕", nombre: "En persona" },
};

function accion(
  t: { canal?: Canal; mensaje: string; asunto?: string; fecha: string; objetivo: string },
  c: { nombre: string; empresa: string; telefono: string | null },
) {
  const canal = t.canal ?? "whatsapp";
  const num = (c.telefono ?? "").replace(/\D/g, "");
  switch (canal) {
    case "llamada":
      return num
        ? { texto: "📞 Llamar", href: `tel:+${num}`, clase: "bg-sky-400 text-black" }
        : { texto: "📞 Mándale WhatsApp para agendar la llamada", href: linkWhatsApp(c.telefono, t.mensaje), clase: "bg-sky-400 text-black" };
    case "correo":
      return {
        texto: "✉️ Abrir correo",
        href: `mailto:?subject=${encodeURIComponent(t.asunto || t.objetivo)}&body=${encodeURIComponent(t.mensaje)}`,
        clase: "bg-amber-300 text-black",
      };
    case "linkedin":
      return {
        texto: "🔗 Abrir LinkedIn",
        href: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${c.nombre} ${c.empresa}`)}`,
        clase: "bg-[#0A66C2] text-white",
      };
    case "presencial": {
      const f = t.fecha.replaceAll("-", "");
      return {
        texto: "📅 Agendar",
        href: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${t.objetivo} · ${c.nombre}`)}&dates=${f}/${f}&details=${encodeURIComponent(t.mensaje)}`,
        clase: "bg-fuchsia-300 text-black",
      };
    }
    default:
      return { texto: "💬 Abrir en WhatsApp", href: linkWhatsApp(c.telefono, t.mensaje), clase: "bg-[#25D366] text-black" };
  }
}

function fechaBonita(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

async function comprimir(file: File): Promise<Imagen> {
  const bmp = await createImageBitmap(file);
  const escala = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.8);
  return { media_type: "image/jpeg", data: url.split(",")[1] };
}

const PASOS = [
  "Entendiendo tu encuentro",
  "Leyendo la tarjeta",
  "Comparando con lo que vendes",
  "¿Decide o influye?",
  "Escribiendo tu journey",
];

export function Logo({ grande = false }: { grande?: boolean }) {
  return (
    <span className={`flex items-center gap-2 font-semibold tracking-tight ${grande ? "text-4xl" : "text-xl"}`}>
      <svg viewBox="0 0 32 32" className={grande ? "h-10 w-10" : "h-6 w-6"}>
        <defs>
          <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#a78bfa" />
            <stop offset="0.5" stopColor="#e879f9" />
            <stop offset="1" stopColor="#67e8f9" />
          </linearGradient>
        </defs>
        <path d="M8 22 L16 10 L24 22" stroke="url(#g)" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="8" cy="22" r="4" fill="url(#g)" />
        <circle cx="16" cy="10" r="4" fill="url(#g)" />
        <circle cx="24" cy="22" r="4" fill="url(#g)" />
      </svg>
      <span>nexo</span>
    </span>
  );
}

export function EnVivo({ total }: { total: number | null }) {
  if (total === null) return null;
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
      </span>
      <b className="text-white">{total}</b> conexiones registradas en vivo
    </span>
  );
}

export type Actividad = { id: number; puesto: string; fit: number; created_at: string };

function hace(iso: string) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  return `hace ${Math.floor(s / 3600)} h`;
}

export function Pulso({ enLinea, actividad }: { enLinea: number; actividad: Actividad[] }) {
  return (
    <div className={`${TARJETA} p-4`}>
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Pulso de la sala</p>
        <span className="flex items-center gap-1.5 text-xs text-emerald-300">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          {enLinea} {enLinea === 1 ? "persona" : "personas"} conectando ahora
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {actividad.length === 0 && (
          <li className="text-sm text-zinc-500">Sé el primero en registrar una conexión hoy.</li>
        )}
        {actividad.slice(0, 5).map((a) => (
          <li key={a.id} className="entrar flex items-center justify-between gap-3 text-sm">
            <span className="truncate text-zinc-300">
              {a.fit >= 75 ? "🔥" : a.fit >= 40 ? "✨" : "🤝"} Alguien conectó con{" "}
              <b className="text-white">{a.puesto || "un contacto nuevo"}</b>
            </span>
            <span className="shrink-0 text-xs text-zinc-500">
              {a.fit}% · {hace(a.created_at)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Confeti() {
  const piezas = Array.from({ length: 36 }, (_, i) => i);
  return (
    <>
      {piezas.map((i) => (
        <span
          key={i}
          className="confeti block h-2 w-2 rounded-full"
          style={{
            left: `${(i * 37) % 100}%`,
            animationDelay: `${(i % 9) * 0.08}s`,
            background: ["#a78bfa", "#e879f9", "#67e8f9", "#34d399"][i % 4],
          }}
        />
      ))}
    </>
  );
}

export default function App() {
  const [listo, setListo] = useState(false);
  const [vista, setVistaInterna] = useState<Vista>("portada");
  const setVista = useCallback((v: Vista, reemplazar = false) => {
    setVistaInterna(v);
    if (reemplazar) history.replaceState({ vista: v }, "", `#${v}`);
    else history.pushState({ vista: v }, "", `#${v}`);
  }, []);
  useEffect(() => {
    const atras = (e: PopStateEvent) => {
      const v = (e.state?.vista as Vista | undefined) ?? "nuevo";
      setVistaInterna(v);
    };
    window.addEventListener("popstate", atras);
    return () => window.removeEventListener("popstate", atras);
  }, []);
  const [perfil, setPerfil] = useState<Perfil>(PERFIL_VACIO);
  const [contactos, setContactos] = useState<ContactoDB[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [enLinea, setEnLinea] = useState(1);
  const [ejemplo, setEjemplo] = useState(false);
  const [actividad, setActividad] = useState<Actividad[]>([]);

  const cargar = useCallback(async () => {
    const { data } = await supabase
      .from("contactos")
      .select("*, toques(*)")
      .order("created_at", { ascending: false });
    if (data) setContactos(data as ContactoDB[]);
  }, []);

  useEffect(() => {
    (async () => {
      const guardado = localStorage.getItem("perfil-nexo") ?? localStorage.getItem("perfil-7toques");
      let p = guardado ? { ...PERFIL_VACIO, ...(JSON.parse(guardado) as Partial<Perfil>) } : null;
      const { data } = await supabase.auth.getSession();
      if (!data.session) await supabase.auth.signInAnonymously();
      if (!p?.que_vendo) {
        const { data: fila } = await supabase.from("perfiles").select("datos").maybeSingle();
        if (fila?.datos) p = { ...PERFIL_VACIO, ...(fila.datos as Partial<Perfil>) };
      }
      if (p) {
        setPerfil(p);
        localStorage.setItem("perfil-nexo", JSON.stringify(p));
      }
      await cargar();
      setVista(p?.que_vendo ? "nuevo" : "portada", true);
      setListo(true);
    })();

    supabase
      .from("contador")
      .select("total")
      .eq("id", 1)
      .single()
      .then(({ data }) => data && setTotal(data.total));
    const canal = supabase
      .channel("contador")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "contador" },
        (p) => setTotal((p.new as { total: number }).total),
      )
      .subscribe();
    supabase
      .from("actividad")
      .select("*")
      .order("id", { ascending: false })
      .limit(6)
      .then(({ data }) => data && setActividad(data as Actividad[]));
    const feed = supabase
      .channel("actividad")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "actividad" }, (p) =>
        setActividad((prev) => [p.new as Actividad, ...prev].slice(0, 6)),
      )
      .subscribe();

    const sala = supabase.channel("sala-nexo", { config: { presence: { key: crypto.randomUUID() } } });
    sala
      .on("presence", { event: "sync" }, () => setEnLinea(Math.max(1, Object.keys(sala.presenceState()).length)))
      .subscribe(async (estado) => {
        if (estado === "SUBSCRIBED") await sala.track({ desde: new Date().toISOString() });
      });

    return () => {
      supabase.removeChannel(canal);
      supabase.removeChannel(feed);
      supabase.removeChannel(sala);
    };
  }, [cargar, setVista]);

  async function llamarIA(captura: Captura, investigar: boolean): Promise<Analisis> {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/analizar", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
      },
      body: JSON.stringify({ texto: captura.texto, imagen: captura.imagen, perfil, investigar, hoy: hoyISO() }),
    });
    if (!res.ok) throw new Error(`Error ${res.status}`);
    return (await res.json()) as Analisis;
  }

  async function guardarAnalisis(id: string, a: Analisis, estado: ContactoDB["estado"]) {
    const lim = (n: number | undefined) => Math.max(0, Math.min(100, Math.round(n ?? a.fit)));
    await supabase
      .from("contactos")
      .update({
        nombre: a.nombre,
        empresa: a.empresa,
        puesto: a.puesto,
        telefono: a.telefono,
        fit: lim(a.fit),
        fit_empresa: lim(a.fit_empresa),
        fit_contacto: lim(a.fit_contacto),
        fit_razon: a.fit_razon,
        recomendacion: a.recomendacion ?? "",
        ganchos: a.ganchos ?? [],
        trato: a.trato,
        resumen: a.resumen,
        fuentes: a.fuentes ?? [],
        modo: a.modo,
        estado,
      })
      .eq("id", id);
    await supabase.from("toques").delete().eq("contacto_id", id);
    await supabase.from("toques").insert(
      a.toques.map((t) => ({
        contacto_id: id,
        numero: t.numero,
        canal: t.canal ?? "whatsapp",
        asunto: t.asunto ?? "",
        fecha: t.fecha,
        objetivo: t.objetivo,
        mensaje: t.mensaje,
      })),
    );
  }

  // 1) Registra al instante. 2) Análisis rápido. 3) Investigación en segundo plano.
  async function capturar(captura: Captura): Promise<string> {
    const { data: c, error } = await supabase
      .from("contactos")
      .insert({ notas: captura.texto, estado: "analizando", nombre: "" })
      .select("id")
      .single();
    if (error || !c) throw new Error(error?.message ?? "No se pudo guardar");
    await cargar();
    (async () => {
      try {
        const rapido = await llamarIA(captura, false);
        await guardarAnalisis(c.id, rapido, captura.investigar ? "investigando" : "listo");
        await cargar();
        if (captura.investigar) {
          try {
            const completo = await llamarIA(captura, true);
            await guardarAnalisis(c.id, completo, "listo");
          } catch {
            await supabase.from("contactos").update({ estado: "listo" }).eq("id", c.id);
          }
          await cargar();
        }
      } catch {
        await supabase.from("contactos").update({ estado: "error" }).eq("id", c.id);
        await cargar();
      }
    })();
    return c.id;
  }

  const pendientesHoy = contactos
    .flatMap((c) => c.toques.map((t) => ({ ...t, contacto: c })))
    .filter((t) => !t.hecho && t.fecha <= hoyISO())
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || b.contacto.fit - a.contacto.fit);

  const proximos = contactos
    .flatMap((c) => c.toques.map((t) => ({ ...t, contacto: c })))
    .filter((t) => !t.hecho && t.fecha > hoyISO())
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .slice(0, 6);

  const conNav = vista === "nuevo" || vista === "hoy" || vista === "contactos";

  return (
    <div className="relative min-h-full flex-1 overflow-hidden bg-[#07070b] text-zinc-100">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-violet-600/25 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 top-60 h-[320px] w-[320px] rounded-full bg-cyan-500/15 blur-[100px]" />

      <div className={`relative mx-auto flex min-h-dvh w-full flex-col px-5 pb-28 ${conNav ? "max-w-md md:max-w-5xl md:px-10" : "max-w-md md:max-w-5xl md:px-10"}`}>
        {!listo ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4">
            <Logo grande />
            <p className="text-sm text-zinc-500">Preparando tu espacio privado…</p>
          </div>
        ) : vista === "portada" ? (
          <Portada
            total={total}
            pulso={<Pulso enLinea={enLinea} actividad={actividad} />}
            onEmpezar={() => setVista("perfil")}
            onProbar={() => {
              if (!perfil.que_vendo) setPerfil(PERFIL_DEMO);
              setEjemplo(true);
              setVista("nuevo");
            }}
          />
        ) : vista === "perfil" ? (
          <VistaPerfil
            perfil={perfil}
            onGuardar={(p) => {
              setPerfil(p);
              localStorage.setItem("perfil-nexo", JSON.stringify(p));
              supabase.from("perfiles").upsert({ datos: p, updated_at: new Date().toISOString() }).then(() => {});
              setVista("nuevo");
            }}
          />
        ) : (
          <>
            <header className="flex items-center justify-between pb-4 pt-6">
              <div className="flex items-center gap-3">
                <Logo />
                {perfil.mi_nombre && (
                  <span className="text-sm text-zinc-400">Hola, {perfil.mi_nombre.split(" ")[0]}</span>
                )}
              </div>
              <button
                onClick={() => setVista("perfil")}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-sm"
                aria-label="Mi perfil"
              >
                {(perfil.mi_nombre || "Yo").slice(0, 1).toUpperCase()}
              </button>
            </header>
            {vista === "nuevo" ? (
              <VistaNuevo
                ejemplo={ejemplo}
                total={total}
                contactos={contactos}
                onCapturar={capturar}
                pulso={<Pulso enLinea={enLinea} actividad={actividad} />}
              />
            ) : vista === "hoy" ? (
              <VistaHoy pendientes={pendientesHoy} proximos={proximos} onCambio={cargar} />
            ) : (
              <VistaContactos contactos={contactos} onCambio={cargar} />
            )}
          </>
        )}
      </div>

      {listo && conNav && (
        <nav className="fixed inset-x-0 bottom-4 z-20 mx-auto w-[calc(100%-2.5rem)] max-w-sm rounded-full border border-white/10 bg-zinc-900/80 p-1.5 backdrop-blur-xl">
          <div className="grid grid-cols-3 text-xs">
            {(
              [
                ["nuevo", "Capturar"],
                ["hoy", `Hoy${pendientesHoy.length ? ` · ${pendientesHoy.length}` : ""}`],
                ["contactos", "Mi red"],
              ] as [Vista, string][]
            ).map(([v, texto]) => (
              <button
                key={v}
                onClick={() => setVista(v)}
                className={`rounded-full py-2.5 font-medium transition ${
                  vista === v ? "bg-white text-black" : "text-zinc-400"
                }`}
              >
                {texto}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

function Portada({
  total,
  pulso,
  onEmpezar,
  onProbar,
}: {
  total: number | null;
  pulso: React.ReactNode;
  onEmpezar: () => void;
  onProbar: () => void;
}) {
  return (
    <section className="flex flex-1 flex-col justify-between pb-6 pt-10 md:justify-center md:gap-10">
      <div className="space-y-8 md:grid md:grid-cols-2 md:items-center md:gap-12 md:space-y-0">
        <div className="space-y-8">
        <Logo />
        <div className="space-y-4">
          <EnVivo total={total} />
          <p className="subir text-sm text-zinc-400">
            Sales del evento con 30 tarjetas… y una semana después ya no sabes quién era quién.
          </p>
          <h1 className="subir text-[2.6rem] font-semibold leading-[1.05] tracking-tight md:text-6xl">
            Nunca vuelvas a perder una{" "}
            <span className={TEXTO_GRADIENTE}>oportunidad</span>.
          </h1>
          <p className="subir d1 text-lg text-zinc-400">
            Cerrar una venta toma de 7 a 12 toques. Nexo recuerda por ti, te dice{" "}
            <b className="text-white">a quién priorizar</b> y te arma{" "}
            <b className="text-white">cada toque</b>, para que ninguna conexión se enfríe.
          </p>
        </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            ["🎙️", "Cuéntale", "a quién conociste, con tu voz"],
            ["🔎", "Te dice", "si vale la pena y si decide"],
            ["🚀", "Actúa", "su siguiente paso, listo"],
          ].map(([i, t, d], n) => (
            <div key={t} className={`subir d${n + 2} relative flex flex-col items-center gap-1 rounded-3xl border border-white/10 bg-white/[0.03] px-2 py-4 text-center`}>
              <span className={`absolute -top-2 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full text-[10px] font-bold text-black ${GRADIENTE}`}>
                {n + 1}
              </span>
              <span className="text-2xl">{i}</span>
              <span className="text-sm font-semibold">{t}</span>
              <span className="text-[11px] leading-tight text-zinc-500">{d}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3 pt-8 md:mx-auto md:w-full md:max-w-md md:pt-0">
        {pulso}
        <button
          onClick={onEmpezar}
          className="cta flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-base font-semibold text-black"
        >
          Empezar ahora <span className="text-lg">→</span>
        </button>
        <button
          onClick={onProbar}
          className="w-full rounded-full border border-white/15 bg-white/[0.03] py-3.5 text-sm font-medium text-zinc-200"
        >
          ✨ Probar con un ejemplo, sin configurar nada
        </button>
        <p className="text-center text-xs text-zinc-500">30 segundos · sin contraseña · tus contactos son solo tuyos</p>
        <p className="text-center text-[11px] text-zinc-600">📇 ¿Tienes su tarjeta? Tómale foto y Nexo corrige lo que el dictado escuche mal.</p>
        <div className="hidden items-center justify-center gap-4 pt-2 md:flex">
          <div className="rounded-2xl bg-white p-2">
            <QRCodeSVG value="https://nexo-relacional.vercel.app" size={88} />
          </div>
          <div className="text-sm text-zinc-400">
            <p className="font-medium text-white">Ábrelo en tu celular</p>
            <p>Escanea y captura a quien tienes al lado.</p>
            <a href="/sala" className="text-violet-300 underline">📺 Proyectar en la sala</a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Chips({
  opciones,
  elegidas,
  onCambio,
  multiple = true,
}: {
  opciones: string[];
  elegidas: string[];
  onCambio: (v: string[]) => void;
  multiple?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {opciones.map((o) => {
        const activa = elegidas.includes(o);
        return (
          <button
            key={o}
            onClick={() =>
              onCambio(
                multiple
                  ? activa
                    ? elegidas.filter((x) => x !== o)
                    : [...elegidas, o]
                  : activa
                    ? []
                    : [o],
              )
            }
            className={`rounded-full border px-3.5 py-2 text-sm transition ${
              activa
                ? "border-transparent bg-white font-medium text-black"
                : "border-white/15 bg-white/[0.03] text-zinc-300"
            }`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

const ROLES = ["Fundador o dueño", "Ventas / BD", "Director", "Consultor independiente", "Freelance", "Marketing"];
const GIROS = [
  "Software / SaaS",
  "Consultoría",
  "Servicios profesionales",
  "Construcción",
  "Industria / manufactura",
  "Marketing y publicidad",
  "Bienes raíces",
  "Finanzas y seguros",
  "Logística",
  "Salud",
  "Educación",
];
const BUSCO = ["Clientes", "Aliados / socios", "Inversión", "Proveedores", "Talento"];
const TAMANOS = ["Startups", "PyMEs", "Medianas", "Corporativos", "Gobierno"];
const DECISORES = [
  "Dueño / director general",
  "Compras",
  "Comercial / ventas",
  "Operaciones",
  "Finanzas",
  "Tecnología",
  "Marketing",
  "Recursos humanos",
];

function VistaPerfil({ perfil, onGuardar }: { perfil: Perfil; onGuardar: (p: Perfil) => void }) {
  const [paso, setPaso] = useState(0);
  const [nombre, setNombre] = useState(perfil.mi_nombre);
  const [empresa, setEmpresa] = useState(perfil.mi_empresa);
  const [rol, setRol] = useState<string[]>(perfil.mi_rol ? [perfil.mi_rol] : []);
  const [giros, setGiros] = useState<string[]>([]);
  const [frase, setFrase] = useState(perfil.que_vendo);
  const [busco, setBusco] = useState<string[]>(["Clientes"]);
  const [tamanos, setTamanos] = useState<string[]>([]);
  const [decisores, setDecisores] = useState<string[]>(
    perfil.decisor ? perfil.decisor.split(", ").filter((d) => DECISORES.includes(d)) : [],
  );

  const pasos = [
    { titulo: "¿Quién eres?", ayuda: "Para firmar tus mensajes y hablar como tú." },
    { titulo: "¿Qué ofreces?", ayuda: "Con esto califico a cada empresa que conozcas." },
    { titulo: "¿Qué buscas?", ayuda: "Para decirte a quién priorizar y con quién debes hablar." },
  ];
  const ultimo = paso === 2;
  const puedeSeguir =
    paso === 0 ? nombre.trim().length > 0 : paso === 1 ? giros.length > 0 || frase.trim().length > 0 : true;

  function terminar() {
    const queVendo = [giros.join(", "), frase.trim()].filter(Boolean).join(". ");
    onGuardar({
      mi_nombre: nombre.trim(),
      mi_empresa: empresa.trim(),
      mi_rol: rol[0] ?? "",
      que_vendo: queVendo,
      cliente_ideal: `Busco: ${busco.join(", ") || "clientes"}. Tipo de empresa: ${tamanos.join(", ") || "cualquiera"}.`,
      decisor: decisores.join(", "),
    });
  }

  const input = "w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-base text-white placeholder:text-zinc-500 outline-none focus:border-violet-400/60";

  return (
    <section className="flex flex-1 flex-col pb-6 pt-8 md:mx-auto md:w-full md:max-w-xl">
      <div className="flex items-center justify-between">
        <Logo />
        <span className="text-xs text-zinc-500">{paso + 1} de 3</span>
      </div>
      <div className="mt-5 flex gap-1.5">
        {pasos.map((_, n) => (
          <div key={n} className={`h-1 flex-1 rounded-full ${n <= paso ? GRADIENTE : "bg-white/10"}`} />
        ))}
      </div>
      <div className="mt-8 space-y-1">
        <h2 className="text-3xl font-semibold tracking-tight">{pasos[paso].titulo}</h2>
        <p className="text-zinc-400">{pasos[paso].ayuda}</p>
      </div>

      <div className="mt-6 flex-1 space-y-6">
        {paso === 0 && (
          <>
            <input className={input} placeholder="Tu nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <input className={input} placeholder="Tu empresa (opcional)" value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
            <div className="space-y-2">
              <p className="text-sm text-zinc-400">Tu rol</p>
              <Chips opciones={ROLES} elegidas={rol} onCambio={setRol} multiple={false} />
            </div>
          </>
        )}
        {paso === 1 && (
          <>
            <div className="space-y-2">
              <p className="text-sm text-zinc-400">Tu giro (toca uno o varios)</p>
              <Chips opciones={GIROS} elegidas={giros} onCambio={setGiros} />
            </div>
            <div className="space-y-2">
              <p className="text-sm text-zinc-400">En una frase: ¿qué problema resuelves?</p>
              <textarea
                className={input}
                rows={3}
                placeholder="Ej. Ayudo a concreteras a controlar pedidos, pipas y cobranza en tiempo real."
                value={frase}
                onChange={(e) => setFrase(e.target.value)}
              />
            </div>
          </>
        )}
        {paso === 2 && (
          <>
            <div className="space-y-2">
              <p className="text-sm text-zinc-400">En los eventos busco</p>
              <Chips opciones={BUSCO} elegidas={busco} onCambio={setBusco} />
            </div>
            <div className="space-y-2">
              <p className="text-sm text-zinc-400">Tipo de empresa</p>
              <Chips opciones={TAMANOS} elegidas={tamanos} onCambio={setTamanos} />
            </div>
            <div className="space-y-2">
              <p className="text-sm text-zinc-400">¿Quién decide la compra de lo que vendes?</p>
              <Chips opciones={DECISORES} elegidas={decisores} onCambio={setDecisores} />
            </div>
          </>
        )}
      </div>

      <div className="mt-8 flex gap-2">
        {paso > 0 && (
          <button onClick={() => setPaso(paso - 1)} className="rounded-full border border-white/15 px-6 py-4 font-medium">
            ←
          </button>
        )}
        <button
          disabled={!puedeSeguir}
          onClick={() => (ultimo ? terminar() : setPaso(paso + 1))}
          className="flex-1 rounded-full bg-white py-4 font-semibold text-black disabled:opacity-30"
        >
          {ultimo ? "Listo, a capturar" : "Siguiente"}
        </button>
      </div>
    </section>
  );
}

function VistaNuevo({
  total,
  contactos,
  onCapturar,
  pulso,
  ejemplo,
}: {
  ejemplo: boolean;
  total: number | null;
  contactos: ContactoDB[];
  onCapturar: (c: Captura) => Promise<string>;
  pulso: React.ReactNode;
}) {
  const [texto, setTexto] = useState(ejemplo ? EJEMPLO : "");
  const [foto, setFoto] = useState<{ img: Imagen; preview: string } | null>(null);
  const [investigar, setInvestigar] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [actual, setActual] = useState<{ id: string; ms: number; inicio: number } | null>(null);
  const [error, setError] = useState("");
  const inputFoto = useRef<HTMLInputElement>(null);
  const areaTexto = useRef<HTMLTextAreaElement>(null);
  const [escuchando, setEscuchando] = useState(false);
  const [aviso, setAviso] = useState("");
  const reconocedor = useRef<{ stop: () => void } | null>(null);

  function hablar() {
    if (escuchando) {
      reconocedor.current?.stop();
      return;
    }
    const w = window as unknown as Record<string, unknown>;
    const SR = (w.SpeechRecognition || w.webkitSpeechRecognition) as
      | (new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          start: () => void;
          stop: () => void;
          onresult: (e: { resultIndex: number; results: { isFinal: boolean; 0: { transcript: string } }[] }) => void;
          onend: () => void;
          onerror: () => void;
        })
      | undefined;
    const usarTeclado = () => {
      setEscuchando(false);
      setAviso("Toca el 🎤 de tu teclado y cuéntame tu encuentro.");
      areaTexto.current?.focus();
    };
    if (!SR) {
      usarTeclado();
      return;
    }
    const r = new SR();
    r.lang = "es-MX";
    r.continuous = !/iPhone|iPad|iPod/.test(navigator.userAgent);
    r.interimResults = false;
    const base = texto ? texto.trim() + " " : "";
    let acumulado = "";
    r.onresult = (e) => {
      for (let n = e.resultIndex; n < e.results.length; n++) {
        if (e.results[n].isFinal) acumulado += e.results[n][0].transcript + " ";
      }
      setTexto(base + acumulado);
    };
    let oyoAlgo = false;
    const onresultOriginal = r.onresult;
    r.onresult = (e) => {
      oyoAlgo = true;
      onresultOriginal(e);
    };
    r.onend = () => setEscuchando(false);
    r.onerror = () => (oyoAlgo ? setEscuchando(false) : usarTeclado());
    reconocedor.current = r;
    setError("");
    setAviso("");
    try {
      r.start();
      setEscuchando(true);
    } catch {
      usarTeclado();
    }
  }

  async function elegirFoto(file?: File) {
    if (!file) return;
    const img = await comprimir(file);
    setFoto({ img, preview: `data:${img.media_type};base64,${img.data}` });
  }

  async function guardar() {
    reconocedor.current?.stop();
    setGuardando(true);
    setError("");
    const inicio = Date.now();
    try {
      const id = await onCapturar({ texto, imagen: foto?.img, investigar });
      setActual({ id, ms: Date.now() - inicio, inicio });
      setTexto("");
      setFoto(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo falló");
    } finally {
      setGuardando(false);
    }
  }

  const contacto = actual ? contactos.find((c) => c.id === actual.id) : undefined;

  if (actual) {
    return (
      <section className="space-y-4 md:mx-auto md:max-w-2xl">
        <div className="flex items-center justify-between rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-200">
          <span>✓ Registrado en {(actual.ms / 1000).toFixed(1)} s</span>
          <button onClick={() => setActual(null)} className="font-semibold text-white">
            ＋ Siguiente
          </button>
        </div>
        {contacto && contacto.estado !== "analizando" && contacto.fit >= 75 && <Confeti key={contacto.id} />}
        {contacto && contacto.estado !== "analizando" && contacto.fit >= 75 && (
          <p className="entrar text-center text-lg font-semibold">
            🔥 ¡Oportunidad <span className={TEXTO_GRADIENTE}>caliente</span>!
          </p>
        )}
        {contacto && contacto.estado !== "analizando" ? (
          <Tarjeta a={contacto} />
        ) : (
          <Analizando inicio={actual.inicio} />
        )}
        <button onClick={() => setActual(null)} className="w-full rounded-full bg-white py-4 font-semibold text-black">
          ＋ Capturar a alguien más
        </button>
        <p className="text-center text-xs text-zinc-500">
          No esperes: Nexo sigue trabajando en segundo plano y lo verás en Mi red.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-5 md:mx-auto md:max-w-xl">
      <div className="space-y-2">
        <EnVivo total={total} />
        <h2 className="text-3xl font-semibold leading-tight tracking-tight">
          ¿A quién <span className={TEXTO_GRADIENTE}>conociste</span>?
        </h2>
        <p className="text-sm text-zinc-400">
          Quién es, de qué hablaron y lo personal. Si tienes su teléfono o correo, díctalo.{" "}
          {!texto && (
            <button onClick={() => setTexto(EJEMPLO)} className="text-violet-300 underline">
              ✨ Usar un ejemplo
            </button>
          )}
        </p>
      </div>

      <div className="flex flex-col items-center gap-3 py-2">
        <button
          onClick={hablar}
          aria-label="Hablar"
          style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" }}
          className={`relative flex h-28 w-28 select-none items-center justify-center rounded-full text-4xl transition ${
            escuchando ? "bg-rose-500 text-white" : "bg-white text-black"
          }`}
        >
          {escuchando && <span className="absolute inset-0 animate-ping rounded-full bg-rose-500/50" />}
          <span className="relative">{escuchando ? "■" : "🎙️"}</span>
        </button>
        <p className="text-xs text-zinc-500">{escuchando ? "Te escucho… toca para terminar" : "Toca y habla"}</p>
        {aviso && <p className="entrar text-center text-sm font-medium text-violet-200">{aviso}</p>}
      </div>

      <textarea
        ref={areaTexto}
        className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-4 text-base text-white placeholder:text-zinc-600 outline-none focus:border-violet-400/60"
        rows={4}
        placeholder="O escríbelo: «Conocí a Laura Méndez, gerente de compras de Concretos del Bajío. Les urge controlar sus pipas; decide el director de operaciones. Tiene un hijo de 8 años, el fin se va a pescar y le va a los Steelers.»"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />

      <input
        ref={inputFoto}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => elegirFoto(e.target.files?.[0])}
      />
      <div className="grid grid-cols-2 gap-2">
        {foto ? (
          <div className="relative overflow-hidden rounded-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={foto.preview} alt="Tarjeta" className="h-full max-h-28 w-full object-cover" />
            <button onClick={() => setFoto(null)} className="absolute right-1.5 top-1.5 rounded-full bg-black/70 px-2 py-0.5 text-xs">
              ✕
            </button>
          </div>
        ) : (
          <button
            onClick={() => inputFoto.current?.click()}
            className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-3 py-4 text-sm text-zinc-300"
          >
            📇 Foto de tarjeta
            <span className="block text-[11px] text-zinc-500">opcional</span>
          </button>
        )}
        <button
          onClick={() => setInvestigar(!investigar)}
          className={`rounded-2xl border px-3 py-4 text-sm transition ${
            investigar ? "border-violet-400/50 bg-violet-400/10 text-violet-200" : "border-white/10 bg-white/[0.02] text-zinc-400"
          }`}
        >
          🔎 Investigar en la web
          <span className="block text-[11px] opacity-70">{investigar ? "activado" : "desactivado"}</span>
        </button>
      </div>

      <button
        disabled={guardando || (!texto.trim() && !foto)}
        onClick={guardar}
        className={`w-full rounded-full py-4 text-base font-semibold text-black transition disabled:opacity-30 ${GRADIENTE} ${texto.trim() || foto ? "cta" : ""}`}
      >
        {guardando ? "Guardando…" : "Registrar →"}
      </button>
      {error && <p className="text-center text-sm text-rose-400">{error}</p>}
      {pulso}
    </section>
  );
}

function Analizando({ inicio }: { inicio: number }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS(Math.floor((Date.now() - inicio) / 1000)), 250);
    return () => clearInterval(t);
  }, [inicio]);
  const paso = Math.min(PASOS.length - 1, Math.floor(s / 1.5));
  return (
    <div className={`${TARJETA} flex flex-col items-center gap-6 p-8`}>
      <div className="relative h-28 w-28">
        <div className={`absolute inset-0 animate-spin rounded-full ${GRADIENTE} opacity-80 blur-md`} />
        <div className="absolute inset-2 flex items-center justify-center rounded-full bg-[#07070b] text-2xl font-semibold">
          {s}s
        </div>
      </div>
      <div className="space-y-1.5 text-center">
        {PASOS.map((p, n) => (
          <p
            key={p}
            className={`text-sm transition ${n < paso ? "text-zinc-500" : n === paso ? "font-medium text-white" : "text-zinc-700"}`}
          >
            {n < paso ? "✓ " : ""}
            {p}
          </p>
        ))}
      </div>
    </div>
  );
}

function Anillo({ valor }: { valor: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-24 w-24 shrink-0">
      <svg viewBox="0 0 80 80" className="h-24 w-24 -rotate-90">
        <defs>
          <linearGradient id="anillo" x1="0" x2="1">
            <stop offset="0" stopColor="#a78bfa" />
            <stop offset="1" stopColor="#67e8f9" />
          </linearGradient>
        </defs>
        <circle cx="40" cy="40" r={r} stroke="rgba(255,255,255,0.08)" strokeWidth="7" fill="none" />
        <circle
          cx="40"
          cy="40"
          r={r}
          stroke="url(#anillo)"
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - valor / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold">{valor}%</span>
        <span className="text-[9px] uppercase tracking-wider text-zinc-500">oportunidad</span>
      </div>
    </div>
  );
}

function Tarjeta({ a, segundos }: { a: Analisis | ContactoDB; segundos?: number }) {
  const estado = "estado" in a ? a.estado : "listo";
  const [tel, setTel] = useState("");
  const [telGuardado, setTelGuardado] = useState<string | null>(null);
  const telefono = telGuardado ?? a.telefono;
  a = { ...a, telefono } as typeof a;
  const pr = prioridad(a.fit);
  const toques = [...a.toques].sort((x, y) => x.numero - y.numero);
  const siguiente = toques.find((t) => !("hecho" in t) || !t.hecho) ?? toques[0];
  return (
    <article className="subir space-y-3">
      {segundos !== undefined && (
        <p className="text-center text-xs text-emerald-300">✓ Guardado en {segundos} s</p>
      )}
      {estado === "investigando" && (
        <div className="flex items-center gap-3 rounded-2xl border border-violet-400/30 bg-violet-400/10 px-4 py-3 text-sm text-violet-100">
          <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-violet-300 border-t-transparent" />
          Investigando a la persona y a su empresa en la web… se actualiza solo.
        </div>
      )}
      {estado === "error" && (
        <p className="rounded-2xl bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          No pude analizarlo. Tus notas quedaron guardadas.
        </p>
      )}
      {siguiente && (
        <div className="rounded-3xl bg-linear-to-br from-violet-500/20 via-fuchsia-500/10 to-cyan-400/10 p-[1px]">
          <div className="rounded-3xl bg-[#0d0d14] p-5">
            {a.recomendacion && (
              <p className="mb-3 text-base font-semibold leading-snug">🧭 {a.recomendacion}</p>
            )}
            <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
              Tu siguiente paso · {CANALES[siguiente.canal ?? "whatsapp"].icono}{" "}
              {CANALES[siguiente.canal ?? "whatsapp"].nombre} · {fechaBonita(siguiente.fecha)}
            </p>
            <p className="mt-1 font-medium">{siguiente.objetivo}</p>
            <p className="mt-3 whitespace-pre-line rounded-2xl bg-white/[0.05] p-3 text-sm text-zinc-200">
              {siguiente.mensaje}
            </p>
            {(() => {
              const ac = accion(siguiente, a);
              return (
                <a
                  href={ac.href}
                  target="_blank"
                  rel="noreferrer"
                  className={`mt-3 block rounded-full py-3.5 text-center font-semibold ${ac.clase}`}
                >
                  {ac.texto}
                </a>
              );
            })()}
          </div>
        </div>
      )}

      <div className={`${TARJETA} p-5`}>
        <div className="flex items-center gap-4">
          <Anillo valor={a.fit} />
          <div className="min-w-0">
            <h3 className="text-xl font-semibold leading-tight">{a.nombre || "Sin nombre"}</h3>
            <p className="text-sm text-zinc-400">{[a.puesto, a.empresa].filter(Boolean).join(" · ")}</p>
            <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-medium ${pr.clase}`}>
              {pr.texto}
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
          {(
            [
              ["Empresa", a.fit_empresa ?? a.fit, "encaja con lo que vendes"],
              ["Contacto", a.fit_contacto ?? a.fit, "¿decide o influye?"],
            ] as [string, number, string][]
          ).map(([t, v, d]) => (
            <div key={t} className="rounded-2xl bg-white/[0.04] p-3">
              <div className="flex justify-between font-medium">
                <span className="text-zinc-300">{t}</span>
                <span>{v}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className={`h-full rounded-full ${GRADIENTE}`} style={{ width: `${v}%` }} />
              </div>
              <div className="mt-1.5 text-[10px] text-zinc-500">{d}</div>
            </div>
          ))}
        </div>

        {a.fit_razon && <p className="mt-4 text-sm text-zinc-300">{a.fit_razon}</p>}

        {!telefono && "id" in a && estado !== "analizando" && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-dashed border-white/15 p-2">
            <span className="pl-2 text-sm">📱</span>
            <input
              inputMode="tel"
              placeholder="Agrega su teléfono"
              value={tel}
              onChange={(e) => setTel(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-500"
            />
            <button
              disabled={tel.replace(/\D/g, "").length < 10}
              onClick={async () => {
                const d = tel.replace(/\D/g, "");
                const num = d.length === 10 ? `52${d}` : d;
                await supabase.from("contactos").update({ telefono: num }).eq("id", (a as ContactoDB).id);
                setTelGuardado(num);
              }}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-30"
            >
              Guardar
            </button>
          </div>
        )}


        {a.ganchos?.length > 0 && (
          <div className="mt-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Para conectar, recuerda</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {a.ganchos.map((g) => (
                <span key={g} className="rounded-full bg-fuchsia-400/10 px-2.5 py-1 text-xs text-fuchsia-200 ring-1 ring-fuchsia-400/25">
                  {g}
                </span>
              ))}
            </div>
          </div>
        )}

        {a.resumen && <p className="mt-4 text-sm text-zinc-400">{a.resumen}</p>}
        {a.fuentes?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {a.fuentes.slice(0, 4).map((f) => {
              let host = f.url;
              try {
                host = new URL(f.url).hostname.replace("www.", "");
              } catch {}
              return (
                <a
                  key={f.url}
                  href={f.url}
                  target="_blank"
                  rel="noreferrer"
                  className="max-w-full truncate rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-zinc-400"
                >
                  ↗ {host}
                </a>
              );
            })}
          </div>
        )}
      </div>

      <details className={`${TARJETA} p-5`}>
        <summary className="cursor-pointer font-medium">
          Tu journey de 7 toques{" "}
          <span className="ml-1 text-sm">
            {[...new Set(toques.map((t) => t.canal ?? "whatsapp"))].map((c) => CANALES[c].icono).join(" ")}
          </span>
        </summary>
        <ol className="mt-4 space-y-4 border-l border-white/10 pl-4">
          {toques.map((t) => (
            <li key={t.numero} className="relative">
              <span className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ${GRADIENTE}`} />
              <p className="text-[11px] text-zinc-500">
                Toque {t.numero} · {CANALES[t.canal ?? "whatsapp"].icono} {CANALES[t.canal ?? "whatsapp"].nombre} ·{" "}
                {fechaBonita(t.fecha)}
              </p>
              <p className="text-sm font-medium">{t.objetivo}</p>
              <p className="mt-1 whitespace-pre-line text-sm text-zinc-400">{t.mensaje}</p>
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}

function VistaHoy({
  pendientes,
  proximos,
  onCambio,
}: {
  pendientes: (ToqueDB & { contacto: ContactoDB })[];
  proximos: (ToqueDB & { contacto: ContactoDB })[];
  onCambio: () => Promise<void>;
}) {
  return (
    <section className="space-y-4">
      <h2 className="text-3xl font-semibold tracking-tight">
        Hoy te <span className={TEXTO_GRADIENTE}>toca</span>
      </h2>
      {!pendientes.length ? (
        <div className="space-y-3">
          <p className={`${TARJETA} p-5 text-center text-sm text-zinc-400`}>
            Hoy no te toca nadie. Esto es lo que viene:
          </p>
          {proximos.length === 0 && (
            <p className="text-center text-sm text-zinc-500">Captura a quien conociste y aquí verás cuándo escribirle.</p>
          )}
          {proximos.map((t) => (
            <div key={t.id} className={`${TARJETA} subir flex items-center gap-4 p-4`}>
              <div className="w-14 shrink-0 text-center">
                <p className="text-[10px] uppercase tracking-wider text-violet-300">
                  {fechaBonita(t.fecha).split(" ")[0]}
                </p>
                <p className="text-xl font-semibold">{t.fecha.slice(8)}</p>
              </div>
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {CANALES[t.canal ?? "whatsapp"].icono} {t.contacto.nombre}
                </p>
                <p className="truncate text-xs text-zinc-500">
                  Toque {t.numero} · {t.objetivo}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
        {pendientes.map((t) => (
          <div key={t.id} className={`${TARJETA} p-5`}>
            <div className="flex items-center justify-between">
              <p className="font-medium">{t.contacto.nombre}</p>
              <span className={`rounded-full px-2.5 py-0.5 text-xs ${prioridad(t.contacto.fit).clase}`}>
                {t.contacto.fit}%
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              Toque {t.numero} de 7 · {CANALES[t.canal ?? "whatsapp"].icono} {CANALES[t.canal ?? "whatsapp"].nombre} · {t.objetivo}
            </p>
            <p className="mt-3 whitespace-pre-line text-sm text-zinc-300">{t.mensaje}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <a
                href={accion(t, t.contacto).href}
                target="_blank"
                rel="noreferrer"
                className={`truncate rounded-full px-2 py-2.5 text-center text-sm font-semibold ${accion(t, t.contacto).clase}`}
              >
                {accion(t, t.contacto).texto}
              </a>
              <button
                onClick={async () => {
                  await supabase.from("toques").update({ hecho: true }).eq("id", t.id);
                  onCambio();
                }}
                className="rounded-full border border-white/15 py-2.5 text-sm font-medium"
              >
                ✓ Hecho
              </button>
            </div>
          </div>
        ))}
        </div>
      )}
    </section>
  );
}

function VistaContactos({ contactos, onCambio }: { contactos: ContactoDB[]; onCambio: () => Promise<void> }) {
  useEffect(() => {
    if (!contactos.some((c) => c.estado === "analizando" || c.estado === "investigando")) return;
    const t = setInterval(onCambio, 3000);
    return () => clearInterval(t);
  }, [contactos, onCambio]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const elegido = contactos.find((c) => c.id === abierto);
  if (elegido)
    return (
      <section className="md:mx-auto md:max-w-2xl">
        <button onClick={() => setAbierto(null)} className="mb-3 text-sm text-violet-300">
          ← Mi red
        </button>
        <Tarjeta a={elegido} />
      </section>
    );
  const orden = [...contactos].sort((a, b) => b.fit - a.fit);
  const altas = contactos.filter((c) => c.fit >= 70).length;
  const decisores = contactos.filter((c) => (c.fit_contacto ?? c.fit) >= 70).length;
  const todos = contactos.flatMap((c) => c.toques);
  const hechos = todos.filter((t) => t.hecho).length;
  const hoy = hoyISO();
  const semana = new Date(Date.now() + 7 * 864e5).toLocaleDateString("en-CA");
  const estaSemana = todos.filter((t) => !t.hecho && t.fecha <= semana).length;
  const promedio = contactos.length
    ? Math.round(contactos.reduce((s, c) => s + c.fit, 0) / contactos.length)
    : 0;
  void hoy;
  const kpis: [string, string, string][] = [
    ["Conexiones", String(contactos.length), "capturadas"],
    ["Prioridad alta", String(altas), "oportunidad ≥ 70%"],
    ["Decisores", String(decisores), "pueden comprar"],
    ["Esta semana", String(estaSemana), `toques · ${hechos} hechos`],
  ];
  return (
    <section className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight">
            Mi <span className={TEXTO_GRADIENTE}>red</span>
          </h2>
          <p className="text-sm text-zinc-400">Ordenada por oportunidad: empieza por arriba.</p>
        </div>
        {contactos.length > 0 && (
          <div className="text-right">
            <p className="text-3xl font-semibold">{promedio}%</p>
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">calidad promedio</p>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        {kpis.map(([t, v, d]) => (
          <div key={t} className={`${TARJETA} p-4`}>
            <p className="text-[10px] uppercase tracking-wider text-zinc-500">{t}</p>
            <p className="mt-1 text-3xl font-semibold">{v}</p>
            <p className="text-[11px] text-zinc-500">{d}</p>
          </div>
        ))}
      </div>
      {!orden.length && (
        <p className={`${TARJETA} p-6 text-center text-sm text-zinc-400`}>Aún no capturas a nadie.</p>
      )}
      <div className="grid gap-2 md:grid-cols-2 md:gap-3">
      {orden.map((c) => (
        <button
          key={c.id}
          onClick={() => setAbierto(c.id)}
          className={`${TARJETA} flex w-full items-center justify-between gap-3 p-4 text-left transition hover:border-violet-400/40`}
        >
          <div className="min-w-0">
            <p className="truncate font-medium">
              {c.estado === "analizando" ? "Analizando…" : c.nombre || "Sin nombre"}
              {c.estado === "investigando" && <span className="ml-2 text-xs text-violet-300">🔎 investigando</span>}
            </p>
            <p className="truncate text-xs text-zinc-500">{[c.puesto, c.empresa].filter(Boolean).join(" · ")}</p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {c.toques.filter((t) => t.hecho).length} de 7 toques
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${prioridad(c.fit).clase}`}>
            {c.fit}%
          </span>
        </button>
      ))}
      </div>
    </section>
  );
}
