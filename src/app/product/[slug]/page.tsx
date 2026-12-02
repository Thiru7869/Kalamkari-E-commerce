import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRight, ShieldCheck, Truck } from 'lucide-react';
import { ProductGallery } from '@/components/shop/product-gallery';
import { AddToCart } from '@/components/shop/add-to-cart';
import { WishlistButton } from '@/components/shop/wishlist-button';
import { StickyPurchaseBar } from '@/components/shop/sticky-purchase-bar';
import { ProductCard, PRODUCT_GRID_GAP } from '@/components/shop/product-card';
import { RecordView } from '@/components/shop/record-view';
import { ReviewSection } from '@/components/shop/review-section';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { Badge } from '@/components/ui/badge';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';
import { getProductBySlug, getRelatedProducts, getReviewEligibility } from '@/lib/queries';
import { StarRating } from '@/components/shop/star-rating';
import { buyBox } from '@/content/product';
import { getWishlistIds } from '@/lib/cart';
import { prisma } from '@/lib/prisma';
import { toList, primaryImage } from '@/lib/serialize';
import { mediaIdOf } from '@/lib/product-images';
import { formatPrice, averageRating, absoluteUrl, cn } from '@/lib/utils';
import { site } from '@/content/site';
import { family, familyHref } from '@/content/family';

/** A family member's own page if the credited name is one of theirs, else the family page. */
function artistHref(name: string) {
  const member = family.find((m) => m.name === name);
  return member ? familyHref(member) : '/our-story';
}

type Params = Promise<{ slug: string }>;

export const revalidate = 300;

export async function generateStaticParams() {
  const products = await prisma.product.findMany({
    where: { status: 'ACTIVE' },
    select: { slug: true },
  });
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return {};

  const image = primaryImage(product.images);

  return {
    title: product.name,
    description: `${product.summary} Hand-painted in ${site.location.town} with natural dyes only.`,
    alternates: { canonical: `/product/${product.slug}` },
    openGraph: {
      type: 'website',
      title: product.name,
      description: product.summary,
      images: [{ url: image, width: 1200, height: 1600, alt: product.name }],
    },
  };
}

/**
 * Shipping and return terms for the Offer, from the same `site.shipping` values
 * the shipping page prints, so the two cannot disagree. Within India only: an
 * international address is quoted individually, which structured data cannot
 * express. Delivery days are read from `domesticDays` ("4–7 working days") and
 * left out if that text ever stops naming a range. Return fees and method are
 * not stated because the store decides them case by case.
 */
function productOfferPolicies(pricePaise: number) {
  const shippingPaise = pricePaise >= site.shipping.freeAbove ? 0 : site.shipping.flatRate;
  const days = /(\d+)\s*[–-]\s*(\d+)/.exec(site.shipping.domesticDays);
  return {
    shippingDetails: {
      '@type': 'OfferShippingDetails',
      shippingRate: { '@type': 'MonetaryAmount', value: formatSchemaAmount(shippingPaise), currency: 'INR' },
      shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
      ...(days
        ? {
            deliveryTime: {
              '@type': 'ShippingDeliveryTime',
              transitTime: {
                '@type': 'QuantitativeValue',
                minValue: Number(days[1]),
                maxValue: Number(days[2]),
                unitCode: 'DAY',
              },
            },
          }
        : {}),
    },
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'IN',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: site.shipping.returnWindowDays,
    },
  };
}

/** Paise to the decimal string schema.org expects, without float division. */
function formatSchemaAmount(paise: number): string {
  // String slicing rather than `/ 100`: CLAUDE.md keeps division in formatPrice.
  const digits = String(paise).padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product || product.status !== 'ACTIVE') notFound();

  const motifIds = product.motifs.map((m) => m.motifId);
  const [related, wishlistIds, reviewEligibility] = await Promise.all([
    getRelatedProducts(product.id, product.categoryId, motifIds, 12),
    getWishlistIds(),
    getReviewEligibility(product.id),
  ]);

  const images = toList(product.images);
  const altById = new Map(product.media.map((m) => [m.id, m.alt]));
  const imageAlts = images.map((url) => altById.get(mediaIdOf(url) ?? '') ?? '');
  const care = toList(product.careNotes);
  const rating = averageRating(product.ratingSum, product.ratingCount);
  const onSale = product.compareAtPrice != null && product.compareAtPrice > product.price;
  const soldOut = product.stock < 1;

  return (
    <>
      <div className="container pt-4 md:pt-5 lg:pt-3">
        <Breadcrumbs
          trail={[
            { label: 'Shop', href: '/shop' },
            { label: product.category.name, href: `/shop/${product.category.slug}` },
            { label: product.name },
          ]}
        />
      </div>

      <article className="container pb-10 pt-3 md:pb-16 lg:pt-2">
        {/* The first screen, as the big marketplaces lay it out: the photograph,
            what the piece is, and the buy box. Two columns from `lg` (the buy
            box under the details), three from `xl`. */}
        <div className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-x-8 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_15.5rem] xl:gap-x-9">
          <div className="lg:row-span-2 xl:row-span-1">
            <ProductGallery images={images} name={product.name} alts={imageAlts} fit />
          </div>

          {/* ---- What it is ---------------------------------------------------- */}
          <div className="mt-6 min-w-0 lg:mt-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {product.masterpiece && <Badge variant="gold">Signed piece</Badge>}
              {product.stock === 1 && !soldOut && <Badge variant="outline">One of one</Badge>}
              {soldOut && <Badge variant="muted">Sold</Badge>}
              <StarRating average={rating} count={product.ratingCount} />
            </div>

            <h1 className="mt-1 text-display-md leading-tight lg:text-[1.75rem] lg:leading-snug">{product.name}</h1>
            <p className="mt-1 text-muted-foreground">{product.summary}</p>

            <dl className="mt-4 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-y-2 border-t border-border pt-4 text-sm">
              {product.fabric && (
                <>
                  <dt className="text-muted-foreground">Cloth</dt>
                  <dd>{product.fabric.name}</dd>
                </>
              )}
              {product.dimensions && (
                <>
                  <dt className="text-muted-foreground">Size</dt>
                  <dd>{product.dimensions}</dd>
                </>
              )}
              {product.craftDays && (
                <>
                  <dt className="text-muted-foreground">Hand-work</dt>
                  <dd className="tabular">{product.craftDays} days</dd>
                </>
              )}
              {product.dyes.length > 0 && (
                <>
                  <dt className="text-muted-foreground">Colours</dt>
                  <dd>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1">
                      {product.dyes.map(({ dye }) => (
                        <li key={dye.id} className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-inset ring-foreground/20"
                            style={{ backgroundColor: dye.hex }}
                          />
                          {dye.name}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </>
              )}
              {product.artisan && (
                <>
                  <dt className="text-muted-foreground">Painted by</dt>
                  <dd>
                    <Link
                      href={artistHref(product.artisan)}
                      className="inline-flex items-center py-3 -my-3 underline-offset-4 hover:text-primary hover:underline"
                    >
                      {product.artisan}
                    </Link>
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Made</dt>
              <dd>
                Drawn freehand, in natural dyes. Never printed.{' '}
                <Link href="/our-story#hand-vs-printed-heading" className="whitespace-nowrap text-primary underline-offset-4 hover:underline">
                  How to tell
                </Link>
              </dd>
            </dl>
            <div className="mt-4 border-t border-border pt-4">
              <h2 className="text-sm font-semibold">About this piece</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground lg:line-clamp-4">
                {product.description.split('\n\n')[0]}
              </p>
            </div>
          </div>

          {/* ---- The buy box ------------------------------------------------- */}
          <aside
            aria-label="Buy this piece"
            className="relative mt-5 rounded-xl border border-border p-4 lg:mt-4 xl:sticky xl:top-28 xl:mt-0"
          >
            <div className="flex flex-wrap items-baseline gap-x-2 pr-12">
              <p className="tabular font-display text-3xl">{formatPrice(product.price)}</p>
              {onSale && (
                <p className="tabular text-base text-muted-foreground line-through">
                  {formatPrice(product.compareAtPrice!)}
                </p>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Inclusive of all taxes.{' '}
              {product.price >= site.shipping.freeAbove
                ? 'Free shipping.'
                : `Shipping ${formatPrice(site.shipping.flatRate)}.`}
            </p>

            {!soldOut && (
              <p className="mt-3 flex items-start gap-2 text-sm">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  Delivery usually {site.shipping.domesticDays} from dispatch
                </span>
              </p>
            )}

            <p
              className={cn(
                'mt-3 flex items-center gap-2 text-base font-medium',
                soldOut ? 'text-muted-foreground' : 'text-foreground',
              )}
            >
              <span
                aria-hidden="true"
                className={cn('h-2 w-2 rounded-full', soldOut ? 'bg-muted-foreground/60' : 'bg-primary')}
              />
              {soldOut ? 'Sold' : product.stock === 1 ? 'One of one — available' : 'Available'}
            </p>

            {/* `id="purchase"`: the sticky phone bar shows while this is off screen. */}
            <div id="purchase" className="mt-3">
              <AddToCart productId={product.id} stock={product.stock} className="w-full" />
            </div>
            {!soldOut && (
              <WishlistButton
                productId={product.id}
                initialWishlisted={wishlistIds.has(product.id)}
                className="absolute right-3 top-3 mt-0 h-10 w-10 justify-center rounded-full border border-border"
              />
            )}

            <dl className="mt-4 grid grid-cols-[5rem_minmax(0,1fr)] gap-y-1.5 border-t border-border pt-3 text-xs leading-snug">
              <dt className="text-muted-foreground">Ships from</dt>
              <dd>{buyBox.shipsFrom}</dd>
              <dt className="text-muted-foreground">Sold by</dt>
              <dd>{buyBox.soldBy}</dd>
              <dt className="text-muted-foreground">Returns</dt>
              <dd>{buyBox.returns}</dd>
              <dt className="text-muted-foreground">Payment</dt>
              <dd className="flex items-start gap-1">
                <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                {buyBox.payment}
              </dd>
            </dl>
            <Link
              href="/contact"
              className="mt-2 inline-flex min-h-[2.25rem] items-center text-xs text-primary underline-offset-4 hover:underline"
            >
              Ask us about this piece
            </Link>
          </aside>
        </div>

        {/* ---- The reading, in two columns so no side of the page is empty ---- */}
        <section className="mt-10 border-t border-border pt-8 lg:mt-12" aria-labelledby="details-heading">
          <h2 id="details-heading" className="text-display-sm">
            Product details
          </h2>
          <div className="mt-4 grid items-start gap-x-12 lg:grid-cols-2">
            <Accordion type="multiple" openOnHover className="border-t border-border">
            {product.description.split('\n\n').length > 1 && (
              <AccordionItem value="description">
                <AccordionTrigger>More about this piece</AccordionTrigger>
                <AccordionContent>
                  {product.description.split('\n\n').slice(1).map((para, i) => (
                    <p key={i} className={i > 0 ? 'mt-3' : undefined}>
                      {para}
                    </p>
                  ))}
                </AccordionContent>
              </AccordionItem>
            )}

            {product.motifs.length > 0 && (
              <AccordionItem value="motif">
                <AccordionTrigger>The story in the drawing</AccordionTrigger>
                <AccordionContent>
                  <ul className="flex flex-col gap-4">
                    {product.motifs.map(({ motif }) => (
                      <li key={motif.id}>
                        <h3 className="font-medium text-foreground">{motif.name}</h3>
                        <p className="mt-1">{motif.story}</p>
                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                          <Link
                            href={`/heritage/motifs/${motif.slug}`}
                            className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                          >
                            About {motif.name}
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                          <Link
                            href={`/shop?motif=${motif.slug}`}
                            className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                          >
                            See other {motif.name} pieces
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            )}

            {product.dyes.length > 0 && (
              <AccordionItem value="colours">
                <AccordionTrigger>Where the colours come from</AccordionTrigger>
                <AccordionContent>
                  <ul className="flex flex-col gap-4">
                    {product.dyes.map(({ dye }) => (
                      <li key={dye.id}>
                        <h3 className="font-medium text-foreground">{dye.name}</h3>
                        <p className="mt-1">{dye.source}</p>
                        <Link
                          href={`/shop?dye=${dye.slug}`}
                          className="mt-2 inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                        >
                          See other pieces in this colour
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/heritage/colours"
                    className="mt-4 inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                  >
                    All eight colours and their sources
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </AccordionContent>
              </AccordionItem>
            )}
            </Accordion>
            <Accordion type="multiple" openOnHover className="border-t border-border max-lg:border-t-0">
            {(care.length > 0 || product.fabric?.careNote) && (
                              <AccordionItem value="care">
                                <AccordionTrigger>Care &amp; washing</AccordionTrigger>
                                <AccordionContent>
                                  <ul className="flex list-disc flex-col gap-2 pl-4">
                                    {care.map((note) => (
                                      <li key={note}>{note}</li>
                                    ))}
                                    {product.fabric?.careNote && <li>{product.fabric.careNote}</li>}
                                  </ul>
                                  <Link
                                    href="/care"
                                    className="mt-4 inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                                  >
                                    Why naturally dyed cloth is cared for differently
                                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Link>
                                </AccordionContent>
                              </AccordionItem>
                            )}

                            {product.fabric && (
                              <AccordionItem value="fabric">
                                <AccordionTrigger>About {product.fabric.name}</AccordionTrigger>
                                <AccordionContent>
                                  <p>{product.fabric.description}</p>
                                </AccordionContent>
                              </AccordionItem>
                            )}

                            <AccordionItem value="shipping">
                              <AccordionTrigger>Shipping &amp; returns</AccordionTrigger>
                              <AccordionContent>
                                <p>
                                  Dispatched from {site.location.town}. Delivery across India usually{' '}
                                  {site.shipping.domesticDays} from dispatch. Free over{' '}
                                  {formatPrice(site.shipping.freeAbove)}; otherwise{' '}
                                  {formatPrice(site.shipping.flatRate)}.
                                </p>
                                <p className="mt-3">{site.shipping.note}</p>
                                <p className="mt-3">
                                  Small variations in line, colour depth and the border repeat are how
                                  hand painting is identified. They are not defects and are not grounds
                                  for return — but if a piece arrives damaged or is not what was
                                  described, write to us and we will make it right.
                                </p>
                                <p className="mt-3">
                                  Changed your mind? A piece can come back within{' '}
                                  {site.shipping.returnWindowDays} days of delivery if it is unworn,
                                  unwashed and undamaged.{' '}
                                  <Link href="/shipping" className="text-primary underline underline-offset-4">
                                    Full terms
                                  </Link>
                                  .
                                </p>
                              </AccordionContent>
                            </AccordionItem>
            </Accordion>
          </div>
        </section>
      </article>

      <StickyPurchaseBar
        productId={product.id}
        stock={product.stock}
        priceLabel={formatPrice(product.price)}
        compareLabel={onSale ? formatPrice(product.compareAtPrice!) : undefined}
      />

      {related.length > 0 && (
        <section className="border-t border-border section-y-sm" aria-labelledby="related-heading">
          <div className="container">
            <h2 id="related-heading" className="text-display-sm">
              {soldOut ? 'Similar pieces still available' : 'More like this'}
            </h2>
            {soldOut && (
              <p className="mt-2 text-sm text-muted-foreground">
                This piece has found a home.{' '}
                <Link href="/archive" className="text-primary underline underline-offset-4">
                  See the sold archive
                </Link>
                .
              </p>
            )}
            <ul className={cn('mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6', PRODUCT_GRID_GAP)}>
              {related.map((p) => (
                <li key={p.id} className="flex">
                  <ProductCard
                    product={p}
                    wishlisted={wishlistIds.has(p.id)}
                    className="w-full"
                    sizes="(min-width: 1024px) 16vw, (min-width: 640px) 33vw, 50vw"
                  />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Renders nothing. Records the view after paint, where a cookie may
          legally be set. */}
      <RecordView productId={product.id} />

      {/* Suppressed on its own page: the current piece is excluded, and with
          fewer than two others left the section does not render at all. */}
      {/* Reviews close the page; the stars under the name link here. */}
      <Suspense fallback={null}>
        <ReviewSection
          productId={product.id}
          reviews={product.reviews}
          rating={rating}
          count={product.ratingCount}
          canReview={reviewEligibility.canReview}
          ineligibleReason={reviewEligibility.reason}
        />
      </Suspense>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            description: product.summary,
            image: images.map((i) => absoluteUrl(i)),
            sku: product.slug,
            category: product.category.name,
            material: product.fabric?.name,
            brand: { '@type': 'Brand', name: site.name },
            offers: {
              '@type': 'Offer',
              url: absoluteUrl(`/product/${product.slug}`),
              priceCurrency: 'INR',
              price: (product.price / 100).toFixed(2),
              availability: soldOut
                ? 'https://schema.org/SoldOut'
                : 'https://schema.org/InStock',
              itemCondition: 'https://schema.org/NewCondition',
              seller: { '@type': 'Organization', name: site.name },
              ...productOfferPolicies(product.price),
            },
            ...(rating != null && product.ratingCount > 0
              ? {
                  aggregateRating: {
                    '@type': 'AggregateRating',
                    ratingValue: rating,
                    reviewCount: product.ratingCount,
                  },
                }
              : {}),
          }),
        }}
      />
    </>
  );
}
