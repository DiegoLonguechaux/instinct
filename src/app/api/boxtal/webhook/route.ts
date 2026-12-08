import { getTracking, isHandedOver, parseTracking } from '@/lib/boxtal';
import dbConnect from '@/lib/db';
import { sendOrderShippedEmail } from '@/lib/mail/orders';
import { transitionOrder } from '@/lib/orders';
import OrderModel from '@/models/Order';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { after, NextResponse } from 'next/server';

export const runtime = 'nodejs';

// Boxtal signe le corps brut en HMAC SHA-256 (en-tête x-bxt-signature) avec le
// secret choisi à l'abonnement. L'encodage n'étant pas documenté, on accepte
// hex, base64 et un éventuel préfixe "sha256=".
function isValidSignature(rawBody: string, header: string, secret: string) {
  const digest = createHmac('sha256', secret).update(rawBody).digest();
  const received = header.replace(/^sha256=/i, '').trim();
  const candidates = [digest.toString('hex'), digest.toString('base64')];

  return candidates.some((candidate) => {
    // Le hex est comparé sans tenir compte de la casse ; le base64 tel quel.
    const expected = Buffer.from(candidate);
    const actual = Buffer.from(candidate === candidates[0] ? received.toLowerCase() : received);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  });
}

function findShippingOrderId(payload: unknown): string {
  const read = (value: unknown): string => (typeof value === 'string' ? value : '');
  const root = (payload ?? {}) as Record<string, unknown>;
  const content = (root.content ?? root.payload ?? {}) as Record<string, unknown>;
  const order = (root.shippingOrder ?? content.shippingOrder ?? {}) as Record<string, unknown>;
  return read(root.shippingOrderId) || read(content.shippingOrderId) || read(order.id) || read(root.id);
}

/** Suivi contenu dans l'événement ; l'API n'est interrogée que s'il est incomplet. */
async function readTracking(payload: unknown, boxtalOrderId: string) {
  const trackings = (payload as { payload?: { trackings?: unknown } })?.payload?.trackings;
  const received = parseTracking(Array.isArray(trackings) ? trackings[0] : null);
  if (received.status && received.trackingUrl) {
    return received;
  }

  try {
    const fetched = await getTracking(boxtalOrderId);
    return {
      status: received.status || fetched.status,
      trackingNumber: received.trackingNumber || fetched.trackingNumber,
      trackingUrl: received.trackingUrl || fetched.trackingUrl,
    };
  } catch (error) {
    console.error('Boxtal tracking error:', error);
    return received;
  }
}

/**
 * Webhook Boxtal : DOCUMENT_CREATED (étiquette prête) et TRACKING_CHANGED
 * (suivi). Répond toujours 2xx rapidement (Boxtal rejoue sinon pendant 24 h),
 * y compris pour une commande inconnue.
 */
export async function POST(request: Request) {
  const secret = process.env.BOXTAL_WEBHOOK_SECRET;
  const signature = request.headers.get('x-bxt-signature');
  const rawBody = await request.text();

  if (!secret || !signature || !isValidSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: 'Signature invalide.' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: true });
  }

  const eventType = String((payload as { eventType?: string; type?: string })?.eventType ?? (payload as { type?: string })?.type ?? '');
  const boxtalOrderId = findShippingOrderId(payload);
  if (!boxtalOrderId) {
    return NextResponse.json({ ok: true });
  }

  try {
    await dbConnect();
    const order = await OrderModel.findOne({ 'shipment.boxtalOrderId': boxtalOrderId }).select('_id status').lean();
    if (!order) {
      return NextResponse.json({ ok: true });
    }

    // DOCUMENT_CREATED : rien à stocker, le lien du PDF est signé et redemandé à chaque clic.
    if (!eventType.includes('TRACKING')) {
      return NextResponse.json({ ok: true });
    }

    const { status, trackingNumber, trackingUrl } = await readTracking(payload, boxtalOrderId);
    // Permet de vérifier dans les logs les statuts réellement envoyés par Boxtal.
    console.info(`Boxtal tracking ${boxtalOrderId} : ${status || 'statut absent'}`);

    const set: Record<string, unknown> = {};
    if (trackingNumber) set['shipment.trackingNumber'] = trackingNumber;
    if (trackingUrl) set['shipment.trackingUrl'] = trackingUrl;
    if (Object.keys(set).length > 0) {
      await OrderModel.updateOne({ _id: order._id }, { $set: set });
    }

    // Colis pris en charge : la commande passe en expédiée et le client est prévenu.
    // La transition est atomique, le mail ne part donc qu'une fois (rejeu, bouton admin).
    if (isHandedOver(status)) {
      const shipped = await transitionOrder(order._id, ['paid', 'preparing'], 'shipped', {
        note: 'Colis pris en charge par le transporteur',
        by: 'boxtal',
        set: { 'shipment.shippedAt': new Date() },
      });
      if (shipped) {
        // Après la réponse : Boxtal n'attend que 2 s avant de rejouer l'événement.
        after(async () => {
          try {
            await sendOrderShippedEmail(shipped);
          } catch (mailError) {
            console.error('Shipped mail error:', mailError);
          }
        });
      }
    }

    if (status === 'DELIVERED') {
      await transitionOrder(order._id, ['shipped'], 'delivered', {
        note: 'Livraison confirmée par le transporteur',
        by: 'boxtal',
        set: { 'shipment.deliveredAt': new Date() },
      });
    }
  } catch (error) {
    console.error('Boxtal webhook error:', error);
    // 2xx quand même : une panne de lecture Boxtal ne doit pas déclencher 10 rejeux inutiles.
  }

  return NextResponse.json({ ok: true });
}
