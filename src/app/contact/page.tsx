import { ContactForm } from '@/components/contact/ContactForm';
import { ShopShell } from '@/components/shop/ShopShell';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contact | INSTINCT',
  description: 'Écrivez au groupe Instinct via le formulaire de contact.',
};
export const dynamic = 'force-dynamic';

export default function ContactPage() {
  return (
    <ShopShell background="merch">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-8 font-serif text-4xl uppercase sm:text-5xl">Contact</h1>
        <ContactForm />
      </div>
    </ShopShell>
  );
}
