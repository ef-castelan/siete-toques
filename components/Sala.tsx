"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "@/lib/supabase";
import { Logo, Pulso, type Actividad } from "@/components/App";

const URL_APP = "https://nexo-relacional.vercel.app";

export default function Sala() {
  const [total, setTotal] = useState(0);
  const [enLinea, setEnLinea] = useState(1);
  const [actividad, setActividad] = useState<Actividad[]>([]);

  useEffect(() => {
    supabase
      .from("contador")
      .select("total")
      .eq("id", 1)
      .single()
      .then(({ data }) => data && setTotal(data.total));
    supabase
      .from("actividad")
      .select("*")
      .order("id", { ascending: false })
      .limit(6)
      .then(({ data }) => data && setActividad(data as Actividad[]));
    const canal = supabase
      .channel("sala-proyector")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "contador" }, (p) =>
        setTotal((p.new as { total: number }).total),
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "actividad" }, (p) =>
        setActividad((prev) => [p.new as Actividad, ...prev].slice(0, 6)),
      )
      .subscribe();
    const sala = supabase.channel("sala-nexo", { config: { presence: { key: crypto.randomUUID() } } });
    sala
      .on("presence", { event: "sync" }, () =>
        setEnLinea(Math.max(0, Object.keys(sala.presenceState()).length - 1)),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
      supabase.removeChannel(sala);
    };
  }, []);

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#07070b] text-zinc-100">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[700px] w-[700px] -translate-x-1/2 rounded-full bg-violet-600/25 blur-[140px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[500px] w-[500px] rounded-full bg-cyan-500/15 blur-[120px]" />
      <div className="relative mx-auto grid min-h-dvh max-w-6xl items-center gap-12 px-10 py-10 md:grid-cols-2">
        <div className="space-y-8">
          <Logo grande />
          <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
            Escanea y registra a quien tienes{" "}
            <span className="bg-linear-to-r from-violet-400 via-fuchsia-400 to-cyan-300 bg-clip-text text-transparent">
              al lado
            </span>
            .
          </h1>
          <p className="text-xl text-zinc-400">
            Cuéntale a Nexo con quién hablaste: en segundos sabes si vale la pena y qué hacer después.
          </p>
          <div className="flex gap-10">
            <div>
              <p className="text-7xl font-semibold tabular-nums">{total}</p>
              <p className="text-sm uppercase tracking-wider text-zinc-500">conexiones registradas</p>
            </div>
            <div>
              <p className="text-7xl font-semibold tabular-nums text-emerald-300">{enLinea}</p>
              <p className="text-sm uppercase tracking-wider text-zinc-500">personas conectando</p>
            </div>
          </div>
          <Pulso enLinea={enLinea} actividad={actividad} />
        </div>
        <div className="flex flex-col items-center gap-5">
          <div className="rounded-[2.5rem] bg-white p-8 shadow-[0_0_80px_rgba(167,139,250,0.45)]">
            <QRCodeSVG value={URL_APP} size={360} level="M" />
          </div>
          <p className="text-2xl font-medium tracking-tight">nexo-relacional.vercel.app</p>
        </div>
      </div>
    </div>
  );
}
