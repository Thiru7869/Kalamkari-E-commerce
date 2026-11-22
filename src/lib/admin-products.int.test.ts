import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState, TestRedirect } from '@/test/state';
import { makeOrder, makeProduct, makeUser } from '@/test/fixtures';
import {
  createProduct,
  moveProductImageAction,
  removeProductImageAction,
  saveProductImageAlt,
  updateProduct,
} from '@/app/actions/admin-products';
import { setProductStatus } from '@/app/actions/admin';
import { POST as uploadRoute } from '@/app/admin/products/[id]/images/route';
import { GET as mediaRoute } from '@/app/media/product/[id]/route';
import { initialFormState } from '@/lib/form-state';
import { customerListWhere, orderListWhere } from '@/lib/admin-queries';
import { adminListHref, pageWindow } from '@/lib/admin-list';
import { getProducts } from '@/lib/queries';
import { mediaIdOf, PRODUCT_IMAGE_LIMITS } from '@/lib/product-images';
import { toList } from '@/lib/serialize';

/**
 * Product admin against a real Postgres: create, edit, archive, photographs,
 * authorisation, the stock guard, and the list queries.
 */

const tag = () => randomBytes(4).toString('hex');

async function asAdmin() {
  const admin = await makeUser('ADMIN');
  testState.session = { user: { id: admin.id, role: 'ADMIN' } };
  return admin;
}
async function asCustomer() {
  const user = await makeUser('CUSTOMER');
  testState.session = { user: { id: user.id, role: 'CUSTOMER' } };
  return user;
}

/** A valid 1×1-ish PNG header, enough for sniffing and storage. */
function pngBytes(width = 800, height = 1000, extra = 0) {
  const out = new Uint8Array(33 + extra);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 0);
  const view = new DataView(out.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return out;
}

const upload = (productId: string, bytes: Uint8Array, name = 'photo.png', type = 'image/png', alt = '') => {
  const body = new FormData();
  body.set('file', new File([new Uint8Array(bytes)], name, { type }));
  if (alt) body.set('alt', alt);
  return uploadRoute(new Request(`http://localhost/admin/products/${productId}/images`, { method: 'POST', body }), {
    params: Promise.resolve({ id: productId }),
  });
};

let reference: { categoryId: string; fabricId: string; motifIds: string[]; dyeName: string; otherDyeName: string };
async function refs() {
  if (reference) return reference;
  const t = tag();
  const category = await prisma.category.create({
    data: { slug: `adm-${t}`, name: 'Admin test', tagline: 't', description: 'd', heroImage: '/x.jpg' },
  });
  const fabric = await prisma.fabric.create({
    data: { slug: `fab-${t}`, name: 'Test cloth', family: 'cotton', description: 'd', careNote: 'c' },
  });
  const motifs = await Promise.all(
    [1, 2].map((n) => prisma.motif.create({ data: { slug: `mot-${t}-${n}`, name: `Motif ${t} ${n}`, story: 's' } })),
  );
  const dye = await prisma.dye.create({ data: { slug: `dye-${t}-a`, name: `Zed${t} red`, source: 's', hex: '#aa0000' } });
  const other = await prisma.dye.create({ data: { slug: `dye-${t}-b`, name: `Zed${t} blue`, source: 's', hex: '#0000aa' } });
  reference = {
    categoryId: category.id,
    fabricId: fabric.id,
    motifIds: motifs.map((m) => m.id),
    dyeName: dye.name,
    otherDyeName: other.name,
  };
  return reference;
}

async function productForm(over: Record<string, string | string[]> = {}) {
  const r = await refs();
  const t = tag();
  const fields: Record<string, string | string[]> = {
    name: `Painted panel ${t}`,
    slug: `painted-panel-${t}`,
    summary: 'A hand-drawn panel of the forest exile.',
    description: 'Drawn freehand with a bamboo pen over many weeks, in natural dyes.',
    categoryId: r.categoryId,
    fabricId: r.fabricId,
    price: '48500',
    stock: '1',
    status: 'DRAFT',
    naturalDyes: `${r.dyeName}\n${r.otherDyeName}, second dip`,
    motifIds: [r.motifIds[0]],
    ...over,
  };
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (Array.isArray(v)) v.forEach((x) => form.append(k, x));
    else form.set(k, v);
  }
  return form;
}

async function create(over: Record<string, string | string[]> = {}) {
  await asAdmin();
  try {
    await createProduct(initialFormState, await productForm(over));
  } catch (e) {
    if (e instanceof TestRedirect) {
      const id = /products\/([^/]+)\/edit/.exec(e.url)![1];
      return prisma.product.findUniqueOrThrow({ where: { id } });
    }
    throw e;
  }
  throw new Error('expected a redirect');
}

describe('authorisation: nothing is read or written without an admin session', () => {
  it('refuses anonymous and CUSTOMER callers on every product action', async () => {
    const product = await makeProduct();
    const before = await prisma.product.count();

    for (const as of [() => (testState.session = null), asCustomer]) {
      await as();
      const form = await productForm();

      expect(await createProduct(initialFormState, form)).toMatchObject({ status: 'error', message: 'Not authorised.' });
      expect(await updateProduct(product.id, initialFormState, form)).toMatchObject({ status: 'error' });
      expect(await moveProductImageAction(product.id, '/x', 'up')).toEqual({ ok: false, error: 'Not authorised.' });
      expect(await removeProductImageAction(product.id, '/x')).toEqual({ ok: false, error: 'Not authorised.' });
      expect(await saveProductImageAlt(product.id, 'abc', 'x')).toEqual({ ok: false, error: 'Not authorised.' });
      expect(await setProductStatus(product.id, 'ARCHIVED')).toEqual({ ok: false, error: 'Not authorised.' });

      const response = await upload(product.id, pngBytes());
      expect(response.status).toBe(403);
    }

    expect(await prisma.product.count()).toBe(before);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).status).toBe('ACTIVE');
    expect(await prisma.productImage.count({ where: { productId: product.id } })).toBe(0);
  });
});

describe('create', () => {
  it('creates a draft with its motifs and dyes written from the same input, price in paise', async () => {
    const r = await refs();
    const product = await create();

    expect(product.status).toBe('DRAFT');
    expect(product.price).toBe(4_850_000);
    expect(product.images).toBe('');
    expect(toList(product.naturalDyes)).toEqual([r.dyeName, `${r.otherDyeName}, second dip`]);

    const dyeRows = await prisma.productDye.findMany({ where: { productId: product.id }, include: { dye: true } });
    expect(dyeRows.map((d) => d.dye.name).sort()).toEqual([r.dyeName, r.otherDyeName].sort());
    const motifRows = await prisma.productMotif.findMany({ where: { productId: product.id } });
    expect(motifRows.map((m) => m.motifId)).toEqual([r.motifIds[0]]);
  });

  it('refuses an unrecognised dye by name and creates nothing', async () => {
    await asAdmin();
    const before = await prisma.product.count();
    const state = await createProduct(initialFormState, await productForm({ naturalDyes: 'Turmeric glow' }));
    expect(state.status).toBe('error');
    expect(state.errors?.naturalDyes).toContain('Turmeric glow');
    expect(await prisma.product.count()).toBe(before);
  });

  it('refuses a duplicate slug as a field error', async () => {
    const first = await create();
    const state = await createProduct(initialFormState, await productForm({ slug: first.slug }));
    expect(state.errors?.slug).toBeDefined();
  });

  it.each([['12.5'], ['0'], ['-100'], ['abc'], ['']])('refuses price %j', async (price) => {
    await asAdmin();
    const state = await createProduct(initialFormState, await productForm({ price }));
    expect(state.errors?.price).toBeDefined();
  });

  it('refuses to create a live piece, which could have no photograph', async () => {
    await asAdmin();
    const state = await createProduct(initialFormState, await productForm({ status: 'ACTIVE' }));
    expect(state.errors?.status).toBeDefined();
  });

  it('refuses a category that does not exist', async () => {
    await asAdmin();
    const state = await createProduct(initialFormState, await productForm({ categoryId: 'nope' }));
    expect(state.errors?.categoryId).toBeDefined();
  });
});

describe('edit', () => {
  it('replaces motifs and dyes together with the sentence, and never changes the slug', async () => {
    const r = await refs();
    const product = await create();
    const state = await updateProduct(
      product.id,
      initialFormState,
      await productForm({
        slug: 'attempted-new-slug',
        name: 'Renamed',
        naturalDyes: `${r.otherDyeName}`,
        motifIds: [r.motifIds[1]],
        expectedStock: '1',
        price: '51000',
      }),
    );
    expect(state).toMatchObject({ status: 'success' });

    const after = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
      include: { dyes: { include: { dye: true } }, motifs: true },
    });
    expect(after.slug).toBe(product.slug);
    expect(after.name).toBe('Renamed');
    expect(after.price).toBe(5_100_000);
    expect(toList(after.naturalDyes)).toEqual([r.otherDyeName]);
    expect(after.dyes.map((d) => d.dye.name)).toEqual([r.otherDyeName]);
    expect(after.motifs.map((m) => m.motifId)).toEqual([r.motifIds[1]]);
  });

  it('will not make a piece live while it has no photograph', async () => {
    const product = await create();
    const state = await updateProduct(
      product.id,
      initialFormState,
      await productForm({ status: 'ACTIVE', expectedStock: '1' }),
    );
    expect(state.errors?.status).toBeDefined();
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).status).toBe('DRAFT');
  });

  it('does not put a sold piece back on sale when the stock field was not touched', async () => {
    const product = await create();
    // The form was opened with stock 1; a sale takes it to 0 before the save.
    await prisma.product.update({ where: { id: product.id }, data: { stock: 0 } });

    const state = await updateProduct(
      product.id,
      initialFormState,
      await productForm({ name: 'Edited while selling', stock: '1', expectedStock: '1' }),
    );
    expect(state.status).toBe('success');
    const after = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(after.name).toBe('Edited while selling');
    expect(after.stock).toBe(0);
  });

  it('refuses a stock change made on a stale form and saves nothing', async () => {
    const product = await create();
    await prisma.product.update({ where: { id: product.id }, data: { stock: 0 } });

    const state = await updateProduct(
      product.id,
      initialFormState,
      await productForm({ name: 'Should not be saved', stock: '5', expectedStock: '1' }),
    );
    expect(state.status).toBe('error');
    expect(state.message).toMatch(/stock changed/i);
    const after = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(after.stock).toBe(0);
    expect(after.name).not.toBe('Should not be saved');
  });

  it('applies a deliberate stock change', async () => {
    const product = await create();
    await updateProduct(product.id, initialFormState, await productForm({ stock: '3', expectedStock: '1' }));
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock).toBe(3);
  });

  it('rejects negative stock before it reaches the database', async () => {
    const product = await create();
    const state = await updateProduct(product.id, initialFormState, await productForm({ stock: '-1', expectedStock: '1' }));
    expect(state.errors?.stock).toBeDefined();
  });

  it('answers a missing piece without throwing', async () => {
    await asAdmin();
    const state = await updateProduct('does-not-exist', initialFormState, await productForm({ expectedStock: '1' }));
    expect(state.status).toBe('error');
  });
});

describe('photographs', () => {
  it('stores an upload, lists it on the piece and serves the exact bytes, cached for a day and then revalidated', async () => {
    const product = await create();
    const bytes = pngBytes(900, 1200, 100);
    const response = await upload(product.id, bytes, 'front.png', 'image/png', 'The full saree, laid flat');
    expect(response.status).toBe(201);
    const { id, url } = (await response.json()) as { id: string; url: string };

    expect(mediaIdOf(url)).toBe(id);
    const row = await prisma.productImage.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ mimeType: 'image/png', width: 900, height: 1200, size: bytes.byteLength, alt: 'The full saree, laid flat' });
    expect(toList((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).images)).toEqual([url]);

    const served = await mediaRoute(new Request(`http://localhost${url}`), { params: Promise.resolve({ id }) });
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('image/png');
    expect(served.headers.get('cache-control')).toBe('public, max-age=86400, must-revalidate');
    expect(served.headers.get('cache-control')).not.toContain('immutable'); // a removed photograph must not outlive its removal by a year
    expect(served.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(bytes);

    const revalidated = await mediaRoute(
      new Request(`http://localhost${url}`, { headers: { 'if-none-match': served.headers.get('etag')! } }),
      { params: Promise.resolve({ id }) },
    );
    expect(revalidated.status).toBe(304);
  });

  it('stops serving a removed photograph: a cache revalidating it is told 404, never 304', async () => {
    const product = await create();
    const response = await upload(product.id, pngBytes(900, 1200, 100));
    const { id, url } = (await response.json()) as { id: string; url: string };
    const ask = (headers: Record<string, string> = {}) =>
      mediaRoute(new Request(`http://localhost${url}`, { headers }), { params: Promise.resolve({ id }) });

    const first = await ask();
    const etag = first.headers.get('etag')!;
    expect((await ask({ 'if-none-match': etag })).status).toBe(304); // unchanged: cheap

    // A second photograph, so the first can be removed (a piece keeps at least one).
    await upload(product.id, pngBytes(800, 1000, 50), 'second.png');
    expect(await removeProductImageAction(product.id, url)).toMatchObject({ ok: true });

    const gone = await ask({ 'if-none-match': etag });
    expect(gone.status).toBe(404);
    expect(gone.headers.get('cache-control')).not.toContain('immutable');
    expect((await ask()).status).toBe(404);
  });

  it('answers 404 for an unknown id and for path-like ids', async () => {
    for (const id of ['cmnotarealid0000000000000', '..%2F..%2Fetc%2Fpasswd', 'x', '../secret']) {
      const response = await mediaRoute(new Request('http://localhost/media/product/x'), { params: Promise.resolve({ id }) });
      expect(response.status).toBe(404);
    }
  });

  it('refuses HTML, SVG and a renamed script, whatever the browser claimed', async () => {
    const product = await create();
    const enc = (s: string) => new TextEncoder().encode(s);
    const cases: [Uint8Array, string, string][] = [
      [enc('<script>alert(1)</script>'), 'x.png', 'image/png'],
      [enc('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'x.svg', 'image/svg+xml'],
      [enc('MZ\x90\x00 not an image'), 'photo.jpg', 'image/jpeg'],
    ];
    for (const [bytes, name, type] of cases) {
      const response = await upload(product.id, bytes, name, type);
      expect(response.status).toBe(415);
    }
    expect(await prisma.productImage.count({ where: { productId: product.id } })).toBe(0);
  });

  it('refuses an oversized file and an upload to a missing piece', async () => {
    const product = await create();
    const big = pngBytes(800, 1000, PRODUCT_IMAGE_LIMITS.maxBytes);
    expect((await upload(product.id, big)).status).toBe(413);
    expect((await upload('missing-product', pngBytes())).status).toBe(404);
    expect(await prisma.productImage.count({ where: { productId: product.id } })).toBe(0);
  });

  it('stops at the per-piece limit, counting legacy paths too', async () => {
    const product = await create();
    await prisma.product.update({ where: { id: product.id }, data: { images: '/images/placeholder-cloth.jpg' } });
    for (let i = 1; i < PRODUCT_IMAGE_LIMITS.maxPerProduct; i++) {
      expect((await upload(product.id, pngBytes(800, 1000 + i))).status).toBe(201);
    }
    expect((await upload(product.id, pngBytes())).status).toBe(409);
    expect(toList((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).images)).toHaveLength(
      PRODUCT_IMAGE_LIMITS.maxPerProduct,
    );
  });

  it('keeps every photograph when uploads race, with distinct positions and a consistent list', async () => {
    const product = await create();
    const responses = await Promise.all(Array.from({ length: 5 }, (_, i) => upload(product.id, pngBytes(800, 1000 + i))));
    expect(responses.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);

    const list = toList((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).images);
    const rows = await prisma.productImage.findMany({ where: { productId: product.id }, orderBy: { position: 'asc' } });
    expect(list).toHaveLength(5);
    expect(new Set(list).size).toBe(5);
    expect(rows.map((r) => r.position)).toEqual([0, 1, 2, 3, 4]);
    expect(rows.map((r) => `/media/product/${r.id}`)).toEqual(list);
  });

  it('reorders, makes primary, and keeps legacy paths in the list', async () => {
    const product = await create();
    await prisma.product.update({ where: { id: product.id }, data: { images: '/images/placeholder-cloth.jpg' } });
    const a = (await (await upload(product.id, pngBytes(800, 1001))).json()) as { url: string };
    const b = (await (await upload(product.id, pngBytes(800, 1002))).json()) as { url: string };
    const order = async () => toList((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).images);

    expect(await order()).toEqual(['/images/placeholder-cloth.jpg', a.url, b.url]);
    await asAdmin();
    expect(await moveProductImageAction(product.id, b.url, 'first')).toMatchObject({ ok: true });
    expect(await order()).toEqual([b.url, '/images/placeholder-cloth.jpg', a.url]);
    await moveProductImageAction(product.id, b.url, 'down');
    expect(await order()).toEqual(['/images/placeholder-cloth.jpg', b.url, a.url]);
    await moveProductImageAction(product.id, '/images/placeholder-cloth.jpg', 'up'); // already first: no-op
    expect(await order()).toEqual(['/images/placeholder-cloth.jpg', b.url, a.url]);

    const rows = await prisma.productImage.findMany({ where: { productId: product.id } });
    expect(Object.fromEntries(rows.map((r) => [`/media/product/${r.id}`, r.position]))).toEqual({
      [b.url]: 1,
      [a.url]: 2,
    });
    expect(await moveProductImageAction(product.id, '/not/on/this/piece.jpg', 'up')).toMatchObject({ ok: false });
  });

  it('deletes a stored photograph and its row, but refuses the last one on a live piece', async () => {
    const product = await create();
    const a = (await (await upload(product.id, pngBytes(800, 1001))).json()) as { id: string; url: string };
    const b = (await (await upload(product.id, pngBytes(800, 1002))).json()) as { id: string; url: string };
    await prisma.product.update({ where: { id: product.id }, data: { status: 'ACTIVE' } });
    await asAdmin();

    expect(await removeProductImageAction(product.id, a.url)).toMatchObject({ ok: true });
    expect(await prisma.productImage.findUnique({ where: { id: a.id } })).toBeNull();
    expect(toList((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).images)).toEqual([b.url]);

    const refused = await removeProductImageAction(product.id, b.url);
    expect(refused).toMatchObject({ ok: false });
    expect(await prisma.productImage.findUnique({ where: { id: b.id } })).not.toBeNull();
  });

  it('keeps a photograph that a past order recorded', async () => {
    const product = await create();
    const a = (await (await upload(product.id, pngBytes(800, 1001))).json()) as { id: string; url: string };
    await upload(product.id, pngBytes(800, 1002));
    await makeOrder({ lines: [{ productId: product.id, quantity: 1 }] });
    await prisma.orderItem.updateMany({ where: { productId: product.id }, data: { image: a.url } });

    await asAdmin();
    const result = await removeProductImageAction(product.id, a.url);
    expect(result).toMatchObject({ ok: false });
    expect(await prisma.productImage.findUnique({ where: { id: a.id } })).not.toBeNull();
  });

  it('edits alt text, and refuses an image id that belongs to another piece', async () => {
    const mine = await create();
    const theirs = await create();
    const own = (await (await upload(mine.id, pngBytes(800, 1001))).json()) as { id: string };
    const foreign = (await (await upload(theirs.id, pngBytes(800, 1002), 'a.png', 'image/png', 'original')).json()) as { id: string };

    await asAdmin();
    expect(await saveProductImageAlt(mine.id, own.id, '  A detail   of the border ')).toMatchObject({ ok: true });
    expect((await prisma.productImage.findUniqueOrThrow({ where: { id: own.id } })).alt).toBe('A detail of the border');

    // IDOR: my product id with their image id must not change their row.
    expect(await saveProductImageAlt(mine.id, foreign.id, 'hijacked')).toMatchObject({ ok: false });
    expect((await prisma.productImage.findUniqueOrThrow({ where: { id: foreign.id } })).alt).toBe('original');

    expect(await saveProductImageAlt(mine.id, own.id, 'x'.repeat(PRODUCT_IMAGE_LIMITS.maxAltLength + 1))).toMatchObject({ ok: false });
  });

  it('cascades: a deleted piece takes its photographs with it', async () => {
    const product = await create();
    const a = (await (await upload(product.id, pngBytes())).json()) as { id: string };
    await prisma.product.delete({ where: { id: product.id } });
    expect(await prisma.productImage.findUnique({ where: { id: a.id } })).toBeNull();
  });
});

describe('visibility', () => {
  it('a draft or archived piece is not in the shop grid, and archiving keeps the row and its history', async () => {
    const r = await refs();
    const product = await create();
    const up = (await (await upload(product.id, pngBytes())).json()) as { url: string };
    await asAdmin();
    expect(await setProductStatus(product.id, 'ACTIVE')).toMatchObject({ ok: true });

    const cat = await prisma.category.findUniqueOrThrow({ where: { id: r.categoryId } });
    const grid = async () => (await getProducts({ category: cat.slug, inStockOnly: true, page: 1 })).items.map((p) => p.id);
    expect(await grid()).toContain(product.id);

    await makeOrder({ lines: [{ productId: product.id, quantity: 1 }] });
    expect(await setProductStatus(product.id, 'ARCHIVED')).toMatchObject({ ok: true });
    expect(await grid()).not.toContain(product.id);
    expect(await prisma.product.findUnique({ where: { id: product.id } })).not.toBeNull();
    expect(await prisma.orderItem.count({ where: { productId: product.id } })).toBe(1);
    expect(up.url).toContain('/media/product/');
  });

  it('refuses to make a piece with no photograph live from the inline control', async () => {
    const product = await create();
    expect(await setProductStatus(product.id, 'ACTIVE')).toMatchObject({ ok: false });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).status).toBe('DRAFT');
  });
});

describe('admin lists', () => {
  it('searches orders by number and email, case-insensitively, and combines with status', async () => {
    const a = await makeOrder({ status: 'CONFIRMED' });
    const b = await makeOrder({ status: 'SHIPPED' });

    const byNumber = await prisma.order.findMany({ where: orderListWhere({ q: a.number.toLowerCase() }) });
    expect(byNumber.map((o) => o.id)).toContain(a.id);
    expect(byNumber.map((o) => o.id)).not.toContain(b.id);

    const byEmail = await prisma.order.findMany({ where: orderListWhere({ q: b.email.toUpperCase() }) });
    expect(byEmail.map((o) => o.id)).toEqual([b.id]);

    const combined = await prisma.order.findMany({ where: orderListWhere({ q: a.number, status: 'SHIPPED' }) });
    expect(combined).toEqual([]);
  });

  it('paginates orders without overlap or gaps', async () => {
    const t = tag();
    const created = [];
    for (let i = 0; i < 7; i++) created.push(await makeOrder());
    await prisma.order.updateMany({
      where: { id: { in: created.map((o) => o.id) } },
      data: { email: `page-${t}@example.test` },
    });

    const where = orderListWhere({ q: `page-${t}` });
    const total = await prisma.order.count({ where });
    expect(total).toBe(7);

    const seen: string[] = [];
    const size = 3;
    for (let page = 1; page <= pageWindow(1, total, size).pages; page++) {
      const w = pageWindow(page, total, size);
      const rows = await prisma.order.findMany({
        where,
        orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
        skip: w.skip,
        take: w.take,
      });
      seen.push(...rows.map((r) => r.id));
    }
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
    expect(pageWindow(9, total, size)).toMatchObject({ page: 3, outOfRange: true });
    expect(adminListHref('/admin/orders', { q: `page-${t}`, page: 3 })).toContain('page=3');
  });

  it('searches customers by name or email, case-insensitively', async () => {
    const t = tag();
    const user = await prisma.user.create({ data: { email: `Find.Me-${t}@example.test`, name: `Searchable ${t}` } });
    const byEmail = await prisma.user.findMany({ where: customerListWhere(`find.me-${t}`) });
    const byName = await prisma.user.findMany({ where: customerListWhere(`SEARCHABLE ${t}`) });
    expect(byEmail.map((u) => u.id)).toEqual([user.id]);
    expect(byName.map((u) => u.id)).toEqual([user.id]);
    expect(await prisma.user.findMany({ where: customerListWhere('') })).not.toHaveLength(0);
  });
});

describe('integrity', () => {
  it('the database itself refuses an empty photograph and a negative position', async () => {
    const product = await makeProduct();
    const base = { productId: product.id, mimeType: 'image/png', data: new Uint8Array([1]) };
    await expect(prisma.productImage.create({ data: { ...base, position: 0, size: 0 } })).rejects.toThrow();
    await expect(prisma.productImage.create({ data: { ...base, position: -1, size: 1 } })).rejects.toThrow();
  });

  it('the database refuses negative stock', async () => {
    const product = await makeProduct();
    await expect(prisma.product.update({ where: { id: product.id }, data: { stock: -1 } })).rejects.toThrow();
  });
});
