import { getTypeDyes } from '@/lib/queries';
import { homeColours } from '@/content/home';
import { DyePots } from '@/components/types/dye-pots';
import { toPotStories } from '@/components/types/pot-stories';

/**
 * The home page's colours section: the same `DyePots` the type pages use, over
 * the whole store, so the two look and behave alike. With no category, each
 * "See the N in this colour" link filters the whole shop.
 *
 * Only what can be bought is offered: `getTypeDyes` returns dyes with at least
 * one piece on sale.
 */
export async function ShopByColour() {
  const pots = toPotStories(await getTypeDyes());
  if (pots.length < 2) return null;

  return <DyePots id="home-colours" pots={pots} eyebrow={homeColours.eyebrow} title={homeColours.title} lead={homeColours.lead} />;
}
