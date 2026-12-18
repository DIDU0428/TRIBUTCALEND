import type {
  NewsArticle,
  NotificationItem,
  RecommendationItem,
} from '../types';

export const DEMO_LABEL = 'Dato demostrativo / Ejemplo de interfaz';

export const DEMO_NEWS: NewsArticle[] = [
  {
    id: 'news-1',
    category: 'Planeación fiscal',
    title: 'Cómo organizar tus soportes antes de iniciar tu declaración de renta',
    dateLabel: 'Guía práctica 2026',
    readTime: '3 min lectura',
    coverImageUrl: '/news/news-1.svg',
    mediaType: 'image',
    pocketImpact:
      'Tener tus certificados de ingresos (F220), extractos al 31 de diciembre y deducciones organizados evita inconsistencias frente a la exógena DIAN y maximiza tu ahorro legal.',
    summary:
      'Guía práctica sobre certificados de retención, extractos financieros y aportes a seguridad social para contribuyentes en Colombia.',
    content: [
      'Antes de preparar una declaración de renta en Colombia, resulta clave consolidar certificados laborales o de honorarios, extractos bancarios con saldos a corte de año, certificados de créditos hipotecarios y planillas de seguridad social.',
      'Mantener tus soportes clasificados mes a mes reduce inconsistencias frente a la información exógena reportada por terceros y facilita el análisis de deducciones permitidas con tu contador público.',
    ],
  },
  {
    id: 'news-2',
    category: 'Cédula general y deducciones',
    title: 'Claves para optimizar tu Declaración de Renta como Persona Natural',
    dateLabel: 'Análisis tributario',
    readTime: '4 min lectura',
    coverImageUrl: '/news/news-2.svg',
    mediaType: 'image',
    pocketImpact:
      'Aplicar correctamente dependientes (Art. 336-5 ET) y el 1% de compras con Factura Electrónica puede reducir legalmente tu impuesto neto.',
    summary:
      'Resumen práctico sobre cómo organizar tus ingresos y deducciones en el Régimen Ordinario para Personas Naturales.',
    content: [
      'En el Régimen Ordinario, las Personas Naturales depuran sus ingresos por cédulas (rentas de trabajo, capital, no laborales, pensiones y dividendos) aplicando exenciones y deducciones legales debidamente soportadas.',
      'Si tienes dudas sobre cómo aplicar tus beneficios tributarios según tu perfil en Colombia o el exterior, agenda una sesión personalizada con un Contador Certificado desde TRIBUTCALEND.',
    ],
  },
  {
    id: 'news-3',
    category: 'Cultura de cumplimiento',
    title: 'Errores frecuentes al consultar el vencimiento por últimos dígitos',
    dateLabel: 'Recomendación DIAN',
    readTime: '2 min lectura',
    coverImageUrl: '/news/news-3.svg',
    mediaType: 'image',
    pocketImpact:
      'Confundir el último dígito del NIT con el dígito de verificación o los 2 últimos dígitos de Renta te expone a una sanción mínima DIAN de 10 UVT ($524.000 COP en 2026).',
    summary:
      'Por qué es importante verificar si el calendario aplica sobre los dos últimos dígitos de la cédula o únicamente el último dígito del NIT.',
    content: [
      'En Colombia, la Declaración de Renta de Personas Naturales utiliza los dos últimos dígitos del NIT sin dígito de verificación, mientras que obligaciones periódicas como IVA o Retención en la Fuente usan únicamente el último dígito.',
      'TRIBUTCALEND calcula automáticamente ambos criterios según el tipo de contribuyente que configuraste en tu perfil.',
    ],
  },
];

export const INITIAL_RECOMMENDATIONS: RecommendationItem[] = [
  {
    id: 'rec-1',
    title: 'Completa tu perfil fiscal y últimos dígitos',
    detail: 'Confirma si aplicas para Renta, IVA, Retención en la Fuente o Exógena.',
    targetSection: 'configuracion',
    completed: false,
  },
  {
    id: 'rec-2',
    title: 'Abre tus Herramientas (5 calculadoras guiadas)',
    detail: 'Evalúa si debes declarar renta, residencia fiscal, dependientes, perfil y sanciones.',
    targetSection: 'inteligencia',
    completed: false,
  },
  {
    id: 'rec-3',
    title: 'Prepara tu Checklist Documentos (27 soportes)',
    detail: 'Revisa qué documento necesitas, dónde descargarlo y archiva tus declaraciones PDF/XML.',
    targetSection: 'documentos',
    completed: false,
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Motor tributario DIAN activo',
    description:
      'Tus fechas y alertas preventivas (desde 6 meses antes) se calculan según tus últimos dígitos.',
    timeLabel: 'Hoy',
    read: false,
    targetSection: 'calendario',
  },
  {
    id: 'notif-2',
    title: 'Checklist Documentos y Bóveda listos',
    description:
      'Consulta la guía de soportes por perfil o archiva tu Declaración de Renta PDF/XML en Mis Declaraciones.',
    timeLabel: 'Activo',
    read: false,
    targetSection: 'declaraciones',
  },
  {
    id: 'notif-3',
    title: 'Asistente Tributario DIDU disponible',
    description:
      'Resuelve tus dudas tributarias al instante o agenda tu Cita Única con un Contador Certificado.',
    timeLabel: 'DIDU',
    read: false,
    targetSection: 'asistente-ia',
  },
];
