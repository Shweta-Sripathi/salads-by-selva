import { MessageCircle } from 'lucide-react';

export default function FloatingWhatsApp({ phone = '919940464150' }: { phone?: string }) {
  const href = `https://wa.me/${phone}?text=${encodeURIComponent(
    'Hi Selva! I would like to know more about Salads by Selva bowls & meal plans.'
  )}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp with Salads by Selva"
      className="no-print fixed bottom-20 lg:bottom-6 right-5 z-40 group flex items-center gap-2.5 bg-[#25D366] hover:bg-[#1EB858] text-white px-4 py-3 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 active:scale-95"
    >
      <MessageCircle className="w-5 h-5 fill-white/15" />
      <span className="hidden sm:inline text-sm font-semibold">Chat on WhatsApp</span>
    </a>
  );
}
