import type { ContactMessage } from '@/lib/contact';
import { renderEmail } from './layout';
import { sendMail } from './transport';

const CONTACT_RECIPIENT = 'contact@instinctofficial.fr';

export async function sendContactEmail({ firstName, lastName, email, subject, message }: ContactMessage) {
  const content = renderEmail({
    preheader: `${firstName} ${lastName} : ${subject}`,
    title: subject,
    // Un paragraphe par ligne pour conserver la mise en forme du message.
    paragraphs: message.split(/\r?\n/).filter((line) => line.trim()),
    summary: {
      rows: [
        { label: 'Prénom', value: firstName },
        { label: 'Nom', value: lastName },
        { label: 'Email', value: email },
      ],
    },
    footer: 'Formulaire de contact du site',
  });

  // "Répondre" dans la boîte mail écrit directement à la personne.
  await sendMail({ to: CONTACT_RECIPIENT, replyTo: email, subject: `[Contact] ${subject}`, ...content });
}
