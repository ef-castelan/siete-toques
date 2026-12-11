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
  fit_razon: string;
  trato: "tu" | "usted";
  resumen: string;
  fuentes: { titulo: string; url: string }[];
  modo: string;
  created_at: string;
  toques: ToqueDB[];
};

type Vista = "nuevo" | "hoy" | "contactos" | "perfil";

const hoyISO = () => new Date().toLocaleDateString("en-CA");

function prioridad(fit: number) {
  if (fit >= 70) return { texto: "Prioridad alta", clase: "bg-green-700 text-white" };
  if (fit >= 40) return { texto: "Prioridad media", clase: "bg-amber-400 text-stone-900" };
  return { texto: "Prioridad baja", clase: "bg-stone-300 text-stone-700" };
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
  "Leyendo lo que dictaste…",
  "Entendiendo a la persona y su empresa…",
  "Comparando con lo que tú vendes…",
  "Calculando si vale la pena priorizarlo…",
  "Armando tu siguiente paso y tus 7 toques…",
];

export default function App() {
  const [listo, setListo] = useState(false);
  const [vista, setVista] = useState<Vista>("nuevo");
  const [perfil, setPerfil] = useState<Perfil>({ que_vendo: "", cliente_ideal: "" });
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
      const guardado = localStorage.getItem("perfil-7toques");
      const p = guardado ? (JSON.parse(guardado) as Perfil) : null;
      if (p) setPerfil(p);
      const { data } = await supabase.auth.getSession();
      if (!data.session) await supabase.auth.signInAnonymously();
      await cargar();
      setVista(p?.que_vendo ? "nuevo" : "perfil");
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

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-24">
      <header className="bg-green-900 px-5 pb-5 pt-6 text-amber-50">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">
            7 Toques<span className="text-green-400">.</span>
          </h1>
          {total !== null && (
            <span className="flex items-center gap-2 rounded-full bg-green-800 px-3 py-1 text-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-400" />
              </span>
              {total} contactos registrados en vivo
            </span>
          )}
        </div>
        <p className="mt-2 text-sm text-green-100">
          Del apretón de manos al cierre: registra a quien conociste en segundos y sabe qué hacer
          después.
        </p>
      </header>

      <main className="flex-1 px-4 pt-4">
        {!listo ? (
          <p className="py-20 text-center text-stone-500">Preparando tu espacio privado…</p>
        ) : vista === "perfil" ? (
          <VistaPerfil
            perfil={perfil}
            onGuardar={(p) => {
              setPerfil(p);
              localStorage.setItem("perfil-7toques", JSON.stringify(p));
              setVista("nuevo");
            }}
          />
        ) : vista === "nuevo" ? (
          <VistaNuevo perfil={perfil} onGuardado={cargar} irPerfil={() => setVista("perfil")} />
        ) : vista === "hoy" ? (
          <VistaHoy pendientes={pendientesHoy} onCambio={cargar} />
        ) : (
          <VistaContactos contactos={contactos} onCambio={cargar} />
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 border-t border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-md grid-cols-4 text-xs">
          {(
            [
              ["nuevo", "＋", "Nuevo"],
              ["hoy", "🔔", `Hoy${pendientesHoy.length ? ` (${pendientesHoy.length})` : ""}`],
              ["contactos", "👥", "Contactos"],
              ["perfil", "⚙️", "Mi perfil"],
            ] as [Vista, string, string][]
          ).map(([v, icono, texto]) => (
            <button
              key={v}
              onClick={() => setVista(v)}
              className={`flex flex-col items-center gap-0.5 py-3 ${
                vista === v ? "font-semibold text-green-800" : "text-stone-500"
              }`}
            >
              <span className="text-lg leading-none">{icono}</span>
              {texto}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function VistaPerfil({ perfil, onGuardar }: { perfil: Perfil; onGuardar: (p: Perfil) => void }) {
  const [p, setP] = useState(perfil);
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Primero, cuéntame de ti</h2>
        <p className="text-sm text-stone-600">
          Con esto filtro a cada contacto: qué tanto encaja contigo y si vale la pena priorizarlo.
        </p>
      </div>
      <label className="block">
        <span className="text-sm font-medium">¿Qué vendes o qué ofreces?</span>
        <textarea
          className="mt-1 w-full rounded-xl border border-stone-300 bg-white p-3 text-base"
          rows={3}
          placeholder="Ej. Software para concreteras que controla pedidos, pipas y cobranza."
          value={p.que_vendo}
          onChange={(e) => setP({ ...p, que_vendo: e.target.value })}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">¿Quién es tu cliente ideal? ¿Qué buscas en un evento?</span>
        <textarea
          className="mt-1 w-full rounded-xl border border-stone-300 bg-white p-3 text-base"
          rows={3}
          placeholder="Ej. Dueños y directores de concreteras medianas en México; también aliados que me presenten clientes."
          value={p.cliente_ideal}
          onChange={(e) => setP({ ...p, cliente_ideal: e.target.value })}
        />
      </label>
      <button
        disabled={!p.que_vendo.trim()}
        onClick={() => onGuardar(p)}
        className="w-full rounded-xl bg-green-800 py-3 font-semibold text-white disabled:opacity-40"
      >
        Guardar y registrar mi primer contacto
      </button>
      <p className="text-center text-xs text-stone-500">
        Tu perfil se queda en este teléfono. Tus contactos son privados: nadie más los ve.
      </p>
    </section>
  );
}

function VistaNuevo({
  perfil,
  onGuardado,
  irPerfil,
}: {
  perfil: Perfil;
  onGuardado: () => Promise<void>;
  irPerfil: () => void;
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

  async function elegirFoto(file?: File) {
    if (!file) return;
    const img = await comprimir(file);
    setFoto({ img, preview: `data:${img.media_type};base64,${img.data}` });
  }

  async function analizar() {
    setCargando(true);
    setError("");
    setResultado(null);
    setPaso(0);
    const inicio = Date.now();
    const timer = setInterval(() => {
      const s = Math.floor((Date.now() - inicio) / 1000);
      setSegundos(s);
      setPaso(Math.min(PASOS.length - 1, Math.floor(s / 3)));
    }, 500);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/analizar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({
          texto,
          imagen: foto?.img,
          perfil,
          investigar,
          hoy: hoyISO(),
        }),
      });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      const a = (await res.json()) as Analisis;
      const { data: c, error: e1 } = await supabase
        .from("contactos")
        .insert({
          nombre: a.nombre,
          empresa: a.empresa,
          puesto: a.puesto,
          telefono: a.telefono,
          notas: texto,
          fit: Math.max(0, Math.min(100, Math.round(a.fit))),
          fit_razon: a.fit_razon,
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
      <section className="space-y-4">
        <Tarjeta a={resultado} segundos={resultado.segundos} />
        <button
          onClick={() => setResultado(null)}
          className="w-full rounded-xl bg-green-800 py-3 font-semibold text-white"
        >
          ＋ Registrar a alguien más
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">¿A quién conociste?</h2>
        <p className="text-sm text-stone-600">
          Dicta con el micrófono de tu teclado 🎙️: quién es, dónde trabaja y de qué hablaron.
        </p>
      </div>
      <textarea
        className="w-full rounded-xl border border-stone-300 bg-white p-3 text-base"
        rows={5}
        placeholder="Ej. Conocí a Laura Méndez, directora de compras de Concretos del Bajío. Están cambiando su sistema de despacho y les urge controlar las pipas. Quedamos en platicar en enero."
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
      {foto ? (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto.preview} alt="Tarjeta" className="max-h-48 w-full rounded-xl object-cover" />
          <button
            onClick={() => setFoto(null)}
            className="absolute right-2 top-2 rounded-full bg-black/60 px-3 py-1 text-xs text-white"
          >
            Quitar
          </button>
        </div>
      ) : (
        <button
          onClick={() => inputFoto.current?.click()}
          className="w-full rounded-xl border-2 border-dashed border-stone-300 py-4 text-sm text-stone-600"
        >
          📇 Tomar foto de su tarjeta (opcional)
        </button>
      )}
      <label className="flex items-center gap-3 rounded-xl bg-white p-3 text-sm">
        <input
          type="checkbox"
          checked={investigar}
          onChange={(e) => setInvestigar(e.target.checked)}
          className="h-5 w-5 accent-green-800"
        />
        <span>
          <b>Investigar en la web</b> a la persona y su empresa (con fuentes)
        </span>
      </label>
      {!perfil.que_vendo && (
        <button onClick={irPerfil} className="w-full text-sm text-amber-700 underline">
          Completa tu perfil para que el % de fit sea preciso
        </button>
      )}
      <button
        disabled={cargando || (!texto.trim() && !foto)}
        onClick={analizar}
        className="w-full rounded-xl bg-green-800 py-4 text-lg font-semibold text-white disabled:opacity-40"
      >
        {cargando ? `${PASOS[paso]} ${segundos}s` : "Analizar y guardar"}
      </button>
      {error && <p className="text-center text-sm text-red-700">{error}. Intenta de nuevo.</p>}
    </section>
  );
}

function Tarjeta({ a, segundos }: { a: Analisis | ContactoDB; segundos?: number }) {
  const pr = prioridad(a.fit);
  const toques = [...a.toques].sort((x, y) => x.numero - y.numero);
  const siguiente = toques.find((t) => !("hecho" in t) || !t.hecho) ?? toques[0];
  return (
    <article className="space-y-4">
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold leading-tight">{a.nombre || "Sin nombre"}</h3>
            <p className="text-sm text-stone-600">
              {[a.puesto, a.empresa].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-green-800">{a.fit}%</div>
            <div className="text-[10px] uppercase tracking-wide text-stone-500">fit contigo</div>
          </div>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
          <div className="h-full rounded-full bg-green-700" style={{ width: `${a.fit}%` }} />
        </div>
        <span className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-semibold ${pr.clase}`}>
          {pr.texto}
        </span>
        <p className="mt-2 text-sm">
          <b>¿Por qué?</b> {a.fit_razon}
        </p>
        {a.resumen && <p className="mt-2 text-sm text-stone-600">{a.resumen}</p>}
        {a.fuentes?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {a.fuentes.slice(0, 4).map((f) => (
              <a
                key={f.url}
                href={f.url}
                target="_blank"
                rel="noreferrer"
                className="max-w-full truncate rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600 underline"
              >
                {f.titulo || new URL(f.url).hostname}
              </a>
            ))}
          </div>
        )}
        {segundos !== undefined && (
          <p className="mt-3 text-xs text-green-800">
            ✓ Registrado en {segundos} s{"modo" in a && a.modo === "plantilla" ? " (sin IA)" : ""}
          </p>
        )}
      </div>

      {siguiente && (
        <div className="rounded-2xl border-2 border-green-700 bg-green-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-green-800">
            Tu siguiente paso · {fechaBonita(siguiente.fecha)}
          </p>
          <p className="mt-1 font-semibold">{siguiente.objetivo}</p>
          <p className="mt-2 whitespace-pre-line rounded-xl bg-white p-3 text-sm">{siguiente.mensaje}</p>
          <a
            href={linkWhatsApp(a.telefono, siguiente.mensaje)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block rounded-xl bg-[#25D366] py-3 text-center font-semibold text-white"
          >
            Abrir en WhatsApp
          </a>
        </div>
      )}

      <details className="rounded-2xl bg-white p-4 shadow-sm">
        <summary className="cursor-pointer font-semibold">Ver los 7 toques</summary>
        <ol className="mt-3 space-y-3 border-l-2 border-green-200 pl-4">
          {toques.map((t) => (
            <li key={t.numero}>
              <p className="text-xs text-stone-500">
                Toque {t.numero} · {fechaBonita(t.fecha)}
              </p>
              <p className="text-sm font-medium">{t.objetivo}</p>
              <p className="whitespace-pre-line text-sm text-stone-600">{t.mensaje}</p>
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
  if (!pendientes.length)
    return (
      <p className="py-20 text-center text-stone-500">
        Hoy no te toca nadie. 🎉
        <br />
        Registra a quien conociste y aquí aparecerá cuándo escribirle.
      </p>
    );
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Hoy te toca</h2>
      {pendientes.map((t) => (
        <div key={t.id} className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="font-semibold">{t.contacto.nombre}</p>
            <span className={`rounded-full px-2 py-0.5 text-xs ${prioridad(t.contacto.fit).clase}`}>
              {t.contacto.fit}%
            </span>
          </div>
          <p className="text-xs text-stone-500">
            Toque {t.numero} de 7 · {t.objetivo}
          </p>
          <p className="mt-2 whitespace-pre-line text-sm">{t.mensaje}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a
              href={linkWhatsApp(t.contacto.telefono, t.mensaje)}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl bg-[#25D366] py-2 text-center text-sm font-semibold text-white"
            >
              WhatsApp
            </a>
            <button
              onClick={async () => {
                await supabase.from("toques").update({ hecho: true }).eq("id", t.id);
                onCambio();
              }}
              className="rounded-xl bg-stone-100 py-2 text-sm font-semibold"
            >
              ✓ Hecho
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}

function VistaContactos({
  contactos,
  onCambio,
}: {
  contactos: ContactoDB[];
  onCambio: () => Promise<void>;
}) {
  const [abierto, setAbierto] = useState<string | null>(null);
  void onCambio;
  if (!contactos.length)
    return <p className="py-20 text-center text-stone-500">Aún no registras a nadie.</p>;
  const orden = [...contactos].sort((a, b) => b.fit - a.fit);
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Tus contactos, por prioridad</h2>
      {orden.map((c) =>
        abierto === c.id ? (
          <div key={c.id}>
            <button onClick={() => setAbierto(null)} className="mb-2 text-sm text-green-800">
              ← Volver
            </button>
            <Tarjeta a={c} />
          </div>
        ) : (
          <button
            key={c.id}
            onClick={() => setAbierto(c.id)}
            className="flex w-full items-center justify-between rounded-2xl bg-white p-4 text-left shadow-sm"
          >
            <div>
              <p className="font-semibold">{c.nombre || "Sin nombre"}</p>
              <p className="text-xs text-stone-500">
                {[c.puesto, c.empresa].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {c.toques.filter((t) => t.hecho).length} de 7 toques hechos
              </p>
            </div>
            <span className={`rounded-full px-3 py-1 text-sm font-bold ${prioridad(c.fit).clase}`}>
              {c.fit}%
            </span>
          </button>
        ),
      )}
    </section>
  );
}
