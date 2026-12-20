import type { UserProfile } from '../types';

export interface ProfileGateStatus {
  isComplete: boolean;
  completionPct: number;
  missingFields: string[];
}

/**
 * Evalua si el contribuyente diligencio los datos minimos requeridos
 * antes de usar el tablero, alertas y DIDU IA.
 * Nota Play Store: siempre permitir acceder a Cerrar sesion, Privacidad y Soporte.
 */
export function evaluateProfileGate(user: Partial<UserProfile> | null | undefined): ProfileGateStatus {
  if (!user) {
    return {
      isComplete: false,
      completionPct: 0,
      missingFields: ['Nombre completo', 'Cédula / NIT', 'Últimos 2 dígitos', 'WhatsApp', 'Ciudad'],
    };
  }

  const missingFields: string[] = [];
  const name = (user.displayName || `${user.firstName || ''} ${user.lastName || ''}`).trim();
  const docNum = (user.documentNumber || '').replace(/[^0-9]/g, '');
  const digits = (user.lastNitDigits || '').replace(/[^0-9]/g, '') || (docNum.length >= 2 ? docNum.slice(-2) : '');
  const wa = (user.whatsapp || user.phone || '').replace(/[^0-9]/g, '');
  const city = (user.city || '').trim();
  const taxpayerType = (user.taxpayerType || '').trim();

  if (name.length < 3) missingFields.push('Nombre completo');
  if (docNum.length < 5) missingFields.push('Cédula / NIT');
  if (digits.length !== 2) missingFields.push('Últimos 2 dígitos');
  if (wa.length < 10) missingFields.push('WhatsApp / Celular');
  if (city.length < 2) missingFields.push('Ciudad');
  if (!taxpayerType) missingFields.push('Tipo de contribuyente');

  const totalChecks = 6;
  const passed = totalChecks - missingFields.length;
  const completionPct = Math.round((passed / totalChecks) * 100);

  return {
    isComplete: missingFields.length === 0,
    completionPct,
    missingFields,
  };
}