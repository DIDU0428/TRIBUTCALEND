import type { NewsArticle } from '../types';

export const FREE_NEWS_LIMIT = 2;

/**
 * Determina qué noticias están bloqueadas según el plan del usuario.
 * Los usuarios gratuitos tienen acceso completo únicamente a las primeras 2 noticias
 * no marcadas como exclusivas Premium. Todas las demás se muestran bloqueadas.
 */
export function getNewsLockMap(
  articles: NewsArticle[],
  isPremium: boolean
): Record<string, boolean> {
  const lockMap: Record<string, boolean> = {};
  if (isPremium) {
    for (const article of articles) {
      lockMap[article.id] = false;
    }
    return lockMap;
  }

  let freeUnlockedCount = 0;
  for (const article of articles) {
    if (!article.isPremiumOnly && freeUnlockedCount < FREE_NEWS_LIMIT) {
      lockMap[article.id] = false;
      freeUnlockedCount += 1;
    } else {
      lockMap[article.id] = true;
    }
  }
  return lockMap;
}
