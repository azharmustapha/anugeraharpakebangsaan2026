/** Official artwork, served locally for navigation and ticket exports. */
export function BrandLogo() {
  // A native image keeps the local artwork available to ticket image exports.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="brand-mark arpa-brand-mark" src="/jata-negara.png" alt="Jata Negara Malaysia" width={76} height={60} />;
}
