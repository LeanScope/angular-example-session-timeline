import { TestBed } from '@angular/core/testing';
import { BrandService } from './brand.service';

describe('BrandService.wear', () => {
  /** The served brand packs; anything else gets the host's SPA fallback (index.html, 200). */
  const PACKS = ['mindline', 'centigrade'];

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const id = url.match(/^brands\/([^/]+)\/brand\.json$/)?.[1];
        return id && PACKS.includes(id)
          ? new Response(JSON.stringify({ name: id }), { status: 200 })
          : new Response('<!doctype html><html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
      }),
    );
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  function brand() {
    const service = TestBed.inject(BrandService);
    const apply = vi.spyOn(service, 'apply').mockResolvedValue();
    return { service, apply };
  }

  it('puts on the brand pack of the session theme’s name', async () => {
    const { service, apply } = brand();
    await service.wear('Mindline');
    expect(apply).toHaveBeenCalledWith('mindline');
  });

  it('keeps the brand for no theme (`default`), an unknown name or a name that is no id', async () => {
    const { service, apply } = brand();
    await service.wear('default');
    await service.wear('politics');
    await service.wear('../etc');
    expect(apply).not.toHaveBeenCalled();
  });
});
