import type { SVGProps } from 'react';

/** Kemeja batik lengan panjang berkolar (motif bunga di badan), dilukis mengikut gaya ikon lucide (garisan, 24×24). */
export function LongSleeveShirt(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M9 3 5.2 4.4C4 4.9 3.4 5.8 3.3 7.1L2.5 19.4l2.8.4L6.5 10v11h11V10l1.2 9.8 2.8-.4-.8-12.3c-.1-1.3-.7-2.2-1.9-2.7L15 3" />
      <path d="M9 3l1 4 2-1.5L14 7l1-4" />
      <path d="M12 5.5V21" />
      <path d="M2.7 17.2l2.9.4M21.3 17.2l-2.9.4" />
      <path d="M9.25 11.6 10.4 13l-1.15 1.4L8.1 13zM14.75 15.6 15.9 17l-1.15 1.4L13.6 17z" />
      <path d="M14.75 12.5h.01M9.25 17.5h.01" />
    </svg>
  );
}
