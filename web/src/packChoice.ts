// Which pack the header shows. Plain TypeScript (no JSX) so tests can import it directly.

/**
 * The pack to show for an id: the id itself while the pack list is still loading, the id once the list
 * confirms it, and no pack when the list lacks it. A missing pack (an old bookmark, a removed folder)
 * must not get a nav whose links all fail, or a switcher that names some other pack.
 */
export function knownPack(packIds: string[] | undefined, id: string | null | undefined): string {
  if (!id) return "";
  if (!packIds) return id;
  return packIds.includes(id) ? id : "";
}
