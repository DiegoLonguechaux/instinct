import { contactSchema } from '@/lib/contact';
import { sendContactEmail } from '@/lib/mail/contact';
import { clientIp, formatRetry, rateLimit } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  // Champ piège invisible : seuls les robots le remplissent. On répond comme si
  // tout allait bien pour ne pas les inciter à contourner.
  if (body?.website) {
    return NextResponse.json({ ok: true });
  }

  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: body ? parsed.error.issues[0].message : 'Requête invalide.' },
      { status: 400 }
    );
  }

  try {
    const limit = await rateLimit(`contact:ip:${clientIp(request)}`, 5, 60 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { error: `Trop de messages envoyés. Réessayez dans ${formatRetry(limit.retryAfterSeconds)}.` },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    // Envoi attendu (pas de `after()`) : la personne doit savoir si son message est parti.
    await sendContactEmail(parsed.data);
  } catch (error) {
    console.error('Contact form error:', error);
    return NextResponse.json(
      { error: 'Votre message n’a pas pu être envoyé. Réessayez plus tard.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
