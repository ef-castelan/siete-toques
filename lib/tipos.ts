// Contrato compartido entre la pantalla (app/page.tsx) y la ruta de IA (app/api/analizar/route.ts).

// Configuración comercial en 3 pasos: quién eres, qué ofreces, qué buscas.
export type Perfil = {
  mi_nombre: string; // paso 1: nombre del usuario (firma los mensajes)
  mi_empresa: string; // paso 1
  mi_rol: string; // paso 1
  que_vendo: string; // paso 2: qué ofrece y su propuesta de valor
  cliente_ideal: string; // paso 3: qué tipo de empresa/industria busca
  decisor: string; // paso 3: con qué puesto necesita hablar (p. ej. Compras, Dirección comercial)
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

export type Canal = "whatsapp" | "llamada" | "correo" | "linkedin" | "presencial";

export type Toque = {
  numero: number; // 1..7
  canal: Canal; // multicanal: WhatsApp, llamada (con guion), correo, LinkedIn o en persona (café, evento)
  fecha: string; // YYYY-MM-DD, día hábil en México
  objetivo: string; // p. ej. "Agradecer y retomar la plática"
  mensaje: string; // texto listo para enviar; en llamada es el guion corto; en presencial, la invitación
  asunto?: string; // solo correo
};

export type Analisis = {
  nombre: string;
  empresa: string;
  puesto: string;
  telefono: string | null; // solo dígitos con lada de país (52...), si aparece en la tarjeta o el texto
  fit: number; // 0 a 100: ranking global de la oportunidad
  fit_empresa: number; // 0 a 100: qué tanto la EMPRESA encaja con la propuesta de valor del usuario
  fit_contacto: number; // 0 a 100: qué tanto ESTA PERSONA sirve (¿decide, influye o no?)
  fit_razon: string; // una frase: si vale la pena priorizar y por qué
  recomendacion: string; // decisión accionable, p. ej. "No decide: pídele que te presente a la directora de compras"
  ganchos: string[]; // datos relacionales para conectar: "Tiene un hijo", "Va a ir a pescar", "Le gusta el fútbol americano"
  trato: "tu" | "usted";
  resumen: string; // quién es y qué hace la empresa, 1 o 2 frases
  fuentes: { titulo: string; url: string }[];
  toques: Toque[]; // exactamente 7
  modo: "ia" | "plantilla";
};
