'use client';

import { inputClass, labelClass, shopButtonClass } from '@/components/shop/styles';
import { CONTACT_LIMITS } from '@/lib/contact';
import { cn } from '@/lib/utils';
import { useState } from 'react';

const EMPTY = { firstName: '', lastName: '', email: '', subject: '', message: '', website: '' };

export function ContactForm() {
  const [form, setForm] = useState(EMPTY);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [isSent, setIsSent] = useState(false);

  const field = (name: keyof typeof EMPTY) => ({
    id: name,
    name,
    value: form[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((previous) => ({ ...previous, [name]: event.target.value })),
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setIsSending(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? 'Votre message n’a pas pu être envoyé. Réessayez plus tard.');
        return;
      }
      setForm(EMPTY);
      setIsSent(true);
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setIsSending(false);
    }
  };

  if (isSent) {
    return (
      <div role="status" className="border border-instinct-purple p-6 text-center">
        <p>Merci, votre message a bien été envoyé. Nous vous répondrons par email.</p>
        <button
          type="button"
          onClick={() => setIsSent(false)}
          className="mt-4 cursor-pointer text-sm font-semibold tracking-widest text-instinct-purple uppercase underline"
        >
          Envoyer un autre message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="firstName" className={labelClass}>Prénom</label>
        <input {...field('firstName')} required maxLength={CONTACT_LIMITS.name} autoComplete="given-name" className={inputClass} />
      </div>
      <div>
        <label htmlFor="lastName" className={labelClass}>Nom</label>
        <input {...field('lastName')} required maxLength={CONTACT_LIMITS.name} autoComplete="family-name" className={inputClass} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="email" className={labelClass}>Email</label>
        <input {...field('email')} type="email" required maxLength={CONTACT_LIMITS.email} autoComplete="email" className={inputClass} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="subject" className={labelClass}>Sujet</label>
        <input {...field('subject')} required maxLength={CONTACT_LIMITS.subject} className={inputClass} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="message" className={labelClass}>Message</label>
        <textarea {...field('message')} required maxLength={CONTACT_LIMITS.message} rows={8} className={inputClass} />
      </div>

      {/* Champ piège anti-robots : hors écran, ignoré au clavier et par les lecteurs d'écran. */}
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label htmlFor="website">Site web</label>
        <input {...field('website')} tabIndex={-1} autoComplete="off" />
      </div>

      {error && <p role="alert" className="border border-red-400/60 p-3 text-sm text-red-300 sm:col-span-2">{error}</p>}

      <div className="sm:col-span-2">
        <button type="submit" disabled={isSending} className={cn(shopButtonClass, 'cursor-pointer')}>
          {isSending ? 'Envoi...' : 'Envoyer'}
        </button>
      </div>
    </form>
  );
}
