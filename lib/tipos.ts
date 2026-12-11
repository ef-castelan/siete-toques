// Contrato compartido entre la pantalla (app/page.tsx) y la ruta de IA (app/api/analizar/route.ts).

export type Perfil = {
  que_vendo: string; // qué vende el usuario
  cliente_ideal: string; // a quién le vende
};

export type Imagen = {
  media_type: "image/jpeg" | "image/png" | "image/webp";
  data: string; // base64 sin el prefijo data:
};

export type Entrada = {
  texto: string; // dictado o notas libres: de qué hablaron, nombre, empresa...
  imagen?: Imagen; // foto de la tarjeta de presentación
  perfil: Perfil;
  investigar: boolean; // buscar en la web a la persona y la empresa
  hoy: string; // YYYY-MM-DD (fecha local del usuario)
};

export type Toque = {
  numero: number; // 1..7
  fecha: string; // YYYY-MM-DD, día hábil en México
  objetivo: string; // p. ej. "Agradecer y retomar la plática"
  mensaje: string; // texto listo para WhatsApp
};

export type Analisis = {
  nombre: string;
  empresa: string;
  puesto: string;
  telefono: string | null; // solo dígitos con lada de país (52...), si aparece en la tarjeta o el texto
  fit: number; // 0 a 100
  fit_razon: string; // una frase
  trato: "tu" | "usted";
  resumen: string; // quién es y qué hace la empresa, 1 o 2 frases
  fuentes: { titulo: string; url: string }[];
  toques: Toque[]; // exactamente 7
  modo: "ia" | "plantilla";
};
