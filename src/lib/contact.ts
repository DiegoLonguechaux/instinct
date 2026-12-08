import { z } from 'zod';

// Partagé entre le formulaire (limites des champs) et la route d'envoi.
export const CONTACT_LIMITS = { name: 80, email: 200, subject: 150, message: 5000 };

// Les champs courts finissent dans l'objet ou l'en-tête du mail : pas de retour à la ligne.
const singleLine = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} requis.`)
    .max(max, `${label} trop long.`)
    .transform((value) => value.replace(/\s+/g, ' '));

export const contactSchema = z.object({
  firstName: singleLine('Prénom', CONTACT_LIMITS.name),
  lastName: singleLine('Nom', CONTACT_LIMITS.name),
  email: z.string().trim().max(CONTACT_LIMITS.email, 'Email trop long.').pipe(z.email('Adresse email invalide.')),
  subject: singleLine('Sujet', CONTACT_LIMITS.subject),
  message: z.string().trim().min(1, 'Message requis.').max(CONTACT_LIMITS.message, 'Message trop long.'),
});

export type ContactMessage = z.infer<typeof contactSchema>;
