"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Analisis, Imagen, Perfil } from "@/lib/tipos";

type ToqueDB = {
  id: string;
  contacto_id: string;
  numero: number;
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
  created_at: string;
  toques: ToqueDB[];
};

type Vista = "portada" | "perfil" | "nuevo" | "hoy" | "contactos";

const PERFIL_VACIO: Perfil = {
  mi_nombre: "",
  mi_empresa: "",
  mi_rol: "",
  que_vendo: "",
  cliente_ideal: "",
  decisor: "",
};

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
  "Escuchando tu encuentro",
  "Leyendo la tarjeta",
  "Investigando a la empresa",
  "Comparando con lo que vendes",
  "¿Decide o influye?",
  "Escribiendo tus 7 toques",
];

function Logo({ grande = false }: { grande?: boolean }) {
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

function EnVivo({ total }: { total: number | null }) {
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

export default function App() {
  const [listo, setListo] = useState(false);
  const [vista, setVista] = useState<Vista>("portada");
  const [perfil, setPerfil] = useState<Perfil>(PERFIL_VACIO);
  const [contactos, setContactos] = useState<ContactoDB[]>([]);
  const [total, setTotal] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    const { data } = await supabase
      .from("contactos")
      .select("*, toques(*)")
      .order("created_at", { ascending: false });
    if (data) setContactos(data as ContactoDB[]);
  }, []);

  useEffect(() => {
    (async () => {
      const guardado = localStorage.getItem("perfil-nexo");
      const p = guardado ? { ...PERFIL_VACIO, ...(JSON.parse(guardado) as Partial<Perfil>) } : null;
      if (p) setPerfil(p);
      const { data } = await supabase.auth.getSession();
      if (!data.session) await supabase.auth.signInAnonymously();
      await cargar();
      setVista(p?.que_vendo ? "nuevo" : "portada");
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
    return () => {
      supabase.removeChannel(canal);
    };
  }, [cargar]);

  const pendientesHoy = contactos
    .flatMap((c) => c.toques.map((t) => ({ ...t, contacto: c })))
    .filter((t) => !t.hecho && t.fecha <= hoyISO())
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || b.contacto.fit - a.contacto.fit);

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
          <Portada total={total} onEmpezar={() => setVista("perfil")} />
        ) : vista === "perfil" ? (
          <VistaPerfil
            perfil={perfil}
            onGuardar={(p) => {
              setPerfil(p);
              localStorage.setItem("perfil-nexo", JSON.stringify(p));
              setVista("nuevo");
            }}
          />
        ) : (
          <>
            <header className="flex items-center justify-between pb-4 pt-6">
              <Logo />
              <button
                onClick={() => setVista("perfil")}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-sm"
                aria-label="Mi perfil"
              >
                {(perfil.mi_nombre || "Yo").slice(0, 1).toUpperCase()}
              </button>
            </header>
            {vista === "nuevo" ? (
              <VistaNuevo perfil={perfil} total={total} onGuardado={cargar} />
            ) : vista === "hoy" ? (
              <VistaHoy pendientes={pendientesHoy} onCambio={cargar} />
            ) : (
              <VistaContactos contactos={contactos} />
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

function Portada({ total, onEmpezar }: { total: number | null; onEmpezar: () => void }) {
  return (
    <section className="flex flex-1 flex-col justify-between pb-6 pt-10 md:justify-center md:gap-10">
      <div className="space-y-8 md:grid md:grid-cols-2 md:items-center md:gap-12 md:space-y-0">
        <div className="space-y-8">
        <Logo />
        <div className="space-y-4">
          <EnVivo total={total} />
          <h1 className="text-[2.6rem] font-semibold leading-[1.05] tracking-tight md:text-6xl">
            Nunca vuelvas a perder una{" "}
            <span className={TEXTO_GRADIENTE}>oportunidad</span>.
          </h1>
          <p className="text-lg text-zinc-400">
            Sales del evento con 30 tarjetas y ninguna idea de quién era quién. Nexo recuerda por ti,
            te dice a quién priorizar y qué mandarle.
          </p>
        </div>
        </div>
        <div className="space-y-2">
          {[
            ["📇", "Foto a la tarjeta o cuéntale tu encuentro con la voz"],
            ["🔎", "Investiga a la persona y a su empresa, y califica la oportunidad"],
            ["💬", "Te arma 7 toques por WhatsApp que no suenan a plantilla"],
          ].map(([i, t]) => (
            <div key={t} className={`${TARJETA} flex items-center gap-3 px-4 py-3 text-sm text-zinc-300`}>
              <span className="text-lg">{i}</span>
              {t}
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3 pt-8 md:mx-auto md:w-full md:max-w-sm md:pt-0">
        <button
          onClick={onEmpezar}
          className="w-full rounded-full bg-white py-4 text-base font-semibold text-black shadow-[0_0_40px_rgba(167,139,250,0.35)]"
        >
          Empezar · 30 segundos
        </button>
        <p className="text-center text-xs text-zinc-500">Sin registro. Tus contactos son solo tuyos.</p>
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
  perfil,
  total,
  onGuardado,
}: {
  perfil: Perfil;
  total: number | null;
  onGuardado: () => Promise<void>;
}) {
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState<{ img: Imagen; preview: string } | null>(null);
  const [investigar, setInvestigar] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [paso, setPaso] = useState(0);
  const [segundos, setSegundos] = useState(0);
  const [resultado, setResultado] = useState<(Analisis & { segundos: number }) | null>(null);
  const [error, setError] = useState("");
  const inputFoto = useRef<HTMLInputElement>(null);
  const [escuchando, setEscuchando] = useState(false);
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
    if (!SR) {
      setError("Tu navegador no deja dictar aquí: usa el micrófono 🎙️ de tu teclado");
      return;
    }
    const r = new SR();
    r.lang = "es-MX";
    r.continuous = true;
    r.interimResults = false;
    const base = texto ? texto.trim() + " " : "";
    let acumulado = "";
    r.onresult = (e) => {
      for (let n = e.resultIndex; n < e.results.length; n++) {
        if (e.results[n].isFinal) acumulado += e.results[n][0].transcript + " ";
      }
      setTexto(base + acumulado);
    };
    r.onend = () => setEscuchando(false);
    r.onerror = () => setEscuchando(false);
    reconocedor.current = r;
    setError("");
    r.start();
    setEscuchando(true);
  }

  async function elegirFoto(file?: File) {
    if (!file) return;
    const img = await comprimir(file);
    setFoto({ img, preview: `data:${img.media_type};base64,${img.data}` });
  }

  async function analizar() {
    reconocedor.current?.stop();
    setCargando(true);
    setError("");
    setResultado(null);
    setPaso(0);
    const inicio = Date.now();
    const timer = setInterval(() => {
      const s = Math.floor((Date.now() - inicio) / 1000);
      setSegundos(s);
      setPaso(Math.min(PASOS.length - 1, Math.floor(s / 3)));
    }, 300);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/analizar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ texto, imagen: foto?.img, perfil, investigar, hoy: hoyISO() }),
      });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      const a = (await res.json()) as Analisis;
      const lim = (n: number | undefined) => Math.max(0, Math.min(100, Math.round(n ?? a.fit)));
      const { data: c, error: e1 } = await supabase
        .from("contactos")
        .insert({
          nombre: a.nombre,
          empresa: a.empresa,
          puesto: a.puesto,
          telefono: a.telefono,
          notas: texto,
          fit: lim(a.fit),
          fit_empresa: lim(a.fit_empresa),
          fit_contacto: lim(a.fit_contacto),
          fit_razon: a.fit_razon,
          recomendacion: a.recomendacion ?? "",
          ganchos: a.ganchos ?? [],
          trato: a.trato,
          resumen: a.resumen,
          fuentes: a.fuentes,
          modo: a.modo,
        })
        .select("id")
        .single();
      if (e1 || !c) throw new Error(e1?.message ?? "No se pudo guardar");
      await supabase.from("toques").insert(
        a.toques.map((t) => ({
          contacto_id: c.id,
          numero: t.numero,
          fecha: t.fecha,
          objetivo: t.objetivo,
          mensaje: t.mensaje,
        })),
      );
      setResultado({ ...a, segundos: Math.round((Date.now() - inicio) / 1000) });
      setTexto("");
      setFoto(null);
      onGuardado();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo falló");
    } finally {
      clearInterval(timer);
      setCargando(false);
    }
  }

  if (resultado) {
    return (
      <section className="space-y-4 md:mx-auto md:max-w-2xl">
        <Tarjeta a={resultado} segundos={resultado.segundos} />
        <button onClick={() => setResultado(null)} className="w-full rounded-full bg-white py-4 font-semibold text-black">
          ＋ Capturar a alguien más
        </button>
      </section>
    );
  }

  if (cargando) {
    return (
      <section className="flex flex-1 flex-col items-center justify-center gap-8 py-16 md:mx-auto">
        <div className="relative h-36 w-36">
          <div className={`absolute inset-0 animate-spin rounded-full ${GRADIENTE} opacity-80 blur-md`} />
          <div className="absolute inset-2 flex items-center justify-center rounded-full bg-[#07070b] text-3xl font-semibold">
            {segundos}s
          </div>
        </div>
        <div className="space-y-2 text-center">
          {PASOS.map((p, n) => (
            <p
              key={p}
              className={`text-sm transition ${n < paso ? "text-zinc-500 line-through" : n === paso ? "font-medium text-white" : "text-zinc-700"}`}
            >
              {n < paso ? "✓ " : ""}
              {p}
            </p>
          ))}
        </div>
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
          Cuéntamelo como a un amigo: quién es, de qué hablaron y lo personal. Así tus mensajes no
          suenan a plantilla.
        </p>
      </div>

      <div className="flex flex-col items-center gap-3 py-2">
        <button
          onClick={hablar}
          aria-label="Hablar"
          className={`relative flex h-28 w-28 items-center justify-center rounded-full text-4xl transition ${
            escuchando ? "bg-rose-500 text-white" : "bg-white text-black"
          }`}
        >
          {escuchando && <span className="absolute inset-0 animate-ping rounded-full bg-rose-500/50" />}
          <span className="relative">{escuchando ? "■" : "🎙️"}</span>
        </button>
        <p className="text-xs text-zinc-500">{escuchando ? "Te escucho… toca para terminar" : "Toca y habla"}</p>
      </div>

      <textarea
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
        disabled={!texto.trim() && !foto}
        onClick={analizar}
        className={`w-full rounded-full py-4 text-base font-semibold text-black transition disabled:opacity-30 ${GRADIENTE}`}
      >
        Analizar y guardar
      </button>
      {error && <p className="text-center text-sm text-rose-400">{error}</p>}
    </section>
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
  const pr = prioridad(a.fit);
  const toques = [...a.toques].sort((x, y) => x.numero - y.numero);
  const siguiente = toques.find((t) => !("hecho" in t) || !t.hecho) ?? toques[0];
  return (
    <article className="space-y-3">
      {segundos !== undefined && (
        <p className="text-center text-xs text-emerald-300">
          ✓ Guardado en {segundos} s{"modo" in a && a.modo === "plantilla" ? " · sin IA" : ""}
        </p>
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

        {a.recomendacion && (
          <div className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/[0.07] p-3 text-sm text-amber-100">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">🧭 Qué hacer</p>
            <p className="mt-1">{a.recomendacion}</p>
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

      {siguiente && (
        <div className="rounded-3xl bg-linear-to-br from-violet-500/20 via-fuchsia-500/10 to-cyan-400/10 p-[1px]">
          <div className="rounded-3xl bg-[#0d0d14] p-5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
              Tu siguiente paso · {fechaBonita(siguiente.fecha)}
            </p>
            <p className="mt-1 font-medium">{siguiente.objetivo}</p>
            <p className="mt-3 whitespace-pre-line rounded-2xl bg-white/[0.05] p-3 text-sm text-zinc-200">
              {siguiente.mensaje}
            </p>
            <a
              href={linkWhatsApp(a.telefono, siguiente.mensaje)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 block rounded-full bg-[#25D366] py-3.5 text-center font-semibold text-black"
            >
              Abrir en WhatsApp
            </a>
          </div>
        </div>
      )}

      <details className={`${TARJETA} p-5`}>
        <summary className="cursor-pointer font-medium">Tu journey de 7 toques</summary>
        <ol className="mt-4 space-y-4 border-l border-white/10 pl-4">
          {toques.map((t) => (
            <li key={t.numero} className="relative">
              <span className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ${GRADIENTE}`} />
              <p className="text-[11px] text-zinc-500">
                Toque {t.numero} · {fechaBonita(t.fecha)}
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
  onCambio,
}: {
  pendientes: (ToqueDB & { contacto: ContactoDB })[];
  onCambio: () => Promise<void>;
}) {
  return (
    <section className="space-y-4">
      <h2 className="text-3xl font-semibold tracking-tight">
        Hoy te <span className={TEXTO_GRADIENTE}>toca</span>
      </h2>
      {!pendientes.length ? (
        <p className={`${TARJETA} p-6 text-center text-sm text-zinc-400`}>
          Hoy no te toca nadie. Captura a quien conociste y aquí verás cuándo escribirle.
        </p>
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
              Toque {t.numero} de 7 · {t.objetivo}
            </p>
            <p className="mt-3 whitespace-pre-line text-sm text-zinc-300">{t.mensaje}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <a
                href={linkWhatsApp(t.contacto.telefono, t.mensaje)}
                target="_blank"
                rel="noreferrer"
                className="rounded-full bg-[#25D366] py-2.5 text-center text-sm font-semibold text-black"
              >
                WhatsApp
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

function VistaContactos({ contactos }: { contactos: ContactoDB[] }) {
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
            <p className="truncate font-medium">{c.nombre || "Sin nombre"}</p>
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
